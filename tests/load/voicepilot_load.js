import http from "k6/http";
import { check, sleep } from "k6";

// Run locally against Docker stack (never hits live OpenAI Realtime API):
//   k6 run tests/load/voicepilot_load.js

const BASE_URL = __ENV.API_BASE_URL || "http://localhost:8000/api/v1";

export const options = {
  stages: [
    { duration: "10s", target: 10 }, // Ramp to 10 concurrent sessions
    { duration: "30s", target: 15 }, // Hold above v1 target
    { duration: "10s", target: 0 },  // Graceful ramp-down
  ],
  thresholds: {
    http_req_failed: ["rate<0.01"], // <1% errors
    http_req_duration: ["p(95)<500"], // p95 < 500ms locally
  },
};

export default function () {
  // 1. Public search query
  const searchRes = http.get(`${BASE_URL}/jobs?q=Java&freshers_only=true`);
  check(searchRes, {
    "public jobs 200": (r) => r.status === 200,
    "returns items array": (r) => Array.isArray(r.json("items")),
  });

  // 2. Create isolated anonymous voice session
  const sessRes = http.post(`${BASE_URL}/voice/sessions`);
  check(sessRes, { "voice session created": (r) => r.status === 201 });
  const sid = sessRes.json("session_id");

  if (sid) {
    // 3. Execute LangGraph visitor search tool
    const toolRes = http.post(
      `${BASE_URL}/voice/sessions/${sid}/tools/search_jobs`,
      JSON.stringify({ arguments: { work_mode: "remote", location: "Hyderabad" }, generation_id: 0 }),
      { headers: { "Content-Type": "application/json" } }
    );
    check(toolRes, {
      "tool 200": (r) => r.status === 200,
      "tool completed": (r) => r.json("status") === "completed",
    });

    // 4. Barge-in cancel
    const cancelRes = http.post(
      `${BASE_URL}/voice/sessions/${sid}/cancel`,
      JSON.stringify({ reason: "k6_barge_in" }),
      { headers: { "Content-Type": "application/json" } }
    );
    check(cancelRes, { "cancel 200": (r) => r.status === 200 });

    // 5. Close session cleanly
    http.del(`${BASE_URL}/voice/sessions/${sid}`);
  }

  sleep(0.5);
}
