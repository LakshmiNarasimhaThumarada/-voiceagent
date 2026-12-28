"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  dispatchUICommand,
  type PendingConfirmationCard,
  type UICommandEnvelope,
} from "@/commands/dispatcher";
import {
  cancelVoiceTurn,
  connectRealtimeWebRTC,
  createVoiceSession,
  executeVoiceTool,
  fetchVoiceIntro,
  openSessionWebSocket,
  sendVoiceAudio,
  sendVoiceUtterance,
  speakBrowserText,
  stopBrowserSpeech,
  unlockAudioPlayback,
  type LiveVoiceConnection,
} from "@/voice/client";
import { startWavRecorder, type WavRecorderHandle } from "@/voice/wav-recorder";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1";

const SAMPLE_TOOL_COMMANDS: {
  label: string;
  tool: string;
  args: Record<string, unknown>;
}[] = [
  {
    label: "Find Java developer jobs for freshers",
    tool: "search_jobs",
    args: { q: "Java", freshers_only: true },
  },
  {
    label: "Remote jobs in Hyderabad",
    tool: "search_jobs",
    args: { work_mode: "remote", location: "Hyderabad" },
  },
  {
    label: "Salaries above 5 LPA",
    tool: "search_jobs",
    args: { salary_min_lpa: 5 },
  },
  {
    label: "Government jobs closing this week",
    tool: "search_jobs",
    args: { sector: "government", closing_within_days: 7 },
  },
  {
    label: "Open career articles",
    tool: "read_article_or_exam",
    args: { kind: "article" },
  },
  {
    label: "Explain the 1st job from last search",
    tool: "get_job_details",
    args: { job_ref: "1" },
  },
];

export function VoiceDock() {
  const router = useRouter();
  const pathname = usePathname();

  const [open, setOpen] = useState(false);
  const [authState, setAuthState] = useState<"checking" | "guest" | "authenticated">("checking");
  const [userName, setUserName] = useState<string | null>(null);
  const [greetedUser, setGreetedUser] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessionRole, setSessionRole] = useState<string>("guest");
  const [liveActive, setLiveActive] = useState(false);
  const [listening, setListening] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [typedCommand, setTypedCommand] = useState("");
  const [statusMessage, setStatusMessage] = useState("Ready — click Speak (Free) or type a command.");
  const [toast, setToast] = useState<string | null>(null);
  const [externalLink, setExternalLink] = useState<{ url: string; label: string } | null>(null);
  const [pendingConfirmation, setPendingConfirmation] =
    useState<PendingConfirmationCard | null>(null);
  const [lastSummary, setLastSummary] = useState<string | null>(null);
  const [replyAudioUrl, setReplyAudioUrl] = useState<string | null>(null);
  const [voiceReplyEnabled, setVoiceReplyEnabled] = useState(true);
  const [chatLog, setChatLog] = useState<{ role: "user" | "assistant"; text: string }[]>([]);

  const generationRef = useRef<number>(0);
  const wsRef = useRef<WebSocket | null>(null);
  const rtcRef = useRef<LiveVoiceConnection | null>(null);
  const wavRecorderRef = useRef<WavRecorderHandle | null>(null);
  const timerRef = useRef<number | null>(null);

  const handleCommand = useCallback(
    (cmd: UICommandEnvelope) => {
      dispatchUICommand(cmd, {
        navigate: (route) => router.push(route),
        showToast: (_lvl, message) => {
          setToast(message);
          window.setTimeout(() => setToast(null), 4500);
        },
        setExternalLink,
        setPendingConfirmation,
        setStatusMessage,
        getGenerationId: () => generationRef.current,
        setGenerationId: (gen) => {
          generationRef.current = gen;
        },
      });
    },
    [router]
  );

  // Re-check login state whenever route changes or dock opens.
  useEffect(() => {
    let active = true;
    fetch(`${API_BASE}/auth/me`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((user: { full_name?: string; role?: string } | null) => {
        if (!active) return;
        if (user?.full_name) {
          setAuthState("authenticated");
          setUserName(user.full_name);
          if (user.role) setSessionRole(user.role);
        } else {
          setAuthState("guest");
          setUserName(null);
          setSessionId(null);
          setSessionRole("guest");
          setGreetedUser(null);
          setChatLog([]);
          setLastSummary(null);
          setReplyAudioUrl(null);
          wsRef.current?.close();
          wsRef.current = null;
        }
      })
      .catch(() => {
        if (active) setAuthState("guest");
      });
    return () => {
      active = false;
    };
  }, [pathname, open]);

  // Greet the logged-in user by name out loud the first time they open VoiceDock!
  useEffect(() => {
    if (open && authState === "authenticated" && userName && greetedUser !== userName) {
      const firstName = userName.trim().split(" ")[0];
      const greeting = `Hi ${firstName}! Welcome to VoicePilot. What jobs can I help you find today?`;
      setGreetedUser(userName);
      setLastSummary(greeting);
      setChatLog([{ role: "assistant", text: greeting }]);
      if (voiceReplyEnabled) {
        speakBrowserText(greeting, setStatusMessage, setReplyAudioUrl);
      }
    }
  }, [open, authState, userName, greetedUser, voiceReplyEnabled]);

  // Sync manual clicks/navigation back to backend voice session context.
  useEffect(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: "ui.route_changed",
          payload: { route: pathname },
        })
      );
    }
  }, [pathname]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      wavRecorderRef.current?.cancel();
      rtcRef.current?.close();
      wsRef.current?.close();
    };
  }, []);

  async function ensureSession(): Promise<string> {
    if (sessionId) return sessionId;
    const info = await createVoiceSession();
    setSessionId(info.session_id);
    setSessionRole(info.role);
    generationRef.current = info.current_generation_id;
    wsRef.current?.close();
    wsRef.current = openSessionWebSocket(info.session_id, handleCommand);
    return info.session_id;
  }

  async function startLiveVoice() {
    try {
      setStatusMessage("Starting isolated voice session...");
      const sid = await ensureSession();
      const intro = await fetchVoiceIntro().catch(() => null);
      if (intro) {
        setLastSummary(intro.transcript);
      }
      const conn = await connectRealtimeWebRTC({
        sessionId: sid,
        getGenerationId: () => generationRef.current,
        onToolResult: (result) => {
          setLastSummary(result.spoken_hint || result.result_summary);
          result.ui_commands.forEach(handleCommand);
        },
        onTranscript: (role, text) => {
          if (role === "assistant") setLastSummary(text);
          if (wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(
              JSON.stringify({ type: "voice.transcript_final", payload: { role, text } })
            );
          }
        },
        onStatus: setStatusMessage,
        onBargeIn: async () => {
          const res = await cancelVoiceTurn(sid, "vad_barge_in").catch(() => null);
          if (res) generationRef.current = res.new_generation_id;
        },
      });
      rtcRef.current = conn;
      setLiveActive(true);
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : "Could not start live WebRTC voice."
      );
    }
  }

  async function runUtterance(text: string, speakReply = true) {
    const cleaned = text.trim();
    if (!cleaned) return;
    unlockAudioPlayback();
    setChatLog((prev) => [...prev.slice(-9), { role: "user", text: cleaned }]);
    try {
      setStatusMessage("Thinking...");
      const sid = await ensureSession();
      const result = await sendVoiceUtterance(sid, cleaned, generationRef.current);
      const replyText = result.spoken_hint || result.result_summary;
      setLastSummary(replyText);
      setChatLog((prev) => [...prev.slice(-9), { role: "assistant", text: replyText }]);
      setStatusMessage(`Done via ${result.provider.toUpperCase()} → ${result.tool_name}`);
      result.ui_commands.forEach(handleCommand);
      if (speakReply && voiceReplyEnabled && replyText) {
        speakBrowserText(replyText, setStatusMessage, setReplyAudioUrl);
      }
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Could not process voice command.");
    }
  }

  async function startBrowserVoice() {
    if (typeof window === "undefined") return;
    unlockAudioPlayback();
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatusMessage("Microphone recording is not supported in this browser.");
      return;
    }

    stopBrowserSpeech();
    try {
      const handle = await startWavRecorder((level) => setMicLevel(level));
      wavRecorderRef.current = handle;
      const startedAt = Date.now();
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds(Math.floor((Date.now() - startedAt) / 1000));
      }, 250);
      setListening(true);
      setStatusMessage("Recording... speak now, then click Stop & Send!");
    } catch (err) {
      const name = err instanceof Error ? err.name : "UnknownError";
      const msg = err instanceof Error ? err.message : String(err);
      setStatusMessage(`Mic blocked (${name}: ${msg}).`);
    }
  }

  async function stopOrInterrupt() {
    stopBrowserSpeech();
    if (wavRecorderRef.current) {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      const wavBlob = wavRecorderRef.current.stop();
      wavRecorderRef.current = null;
      setListening(false);
      setRecordSeconds(0);

      if (wavBlob.size < 16000) {
        setStatusMessage("Recording too short (<0.5s) — speak for 1–2 seconds before clicking Stop & Send.");
        return;
      }
      try {
        setStatusMessage("Transcribing with Groq Whisper...");
        const sid = await ensureSession();
        const result = await sendVoiceAudio(sid, wavBlob, generationRef.current);
        setTypedCommand(result.transcript);
        const replyText = result.spoken_hint || result.result_summary;
        setLastSummary(replyText);
        setChatLog((prev) => [
          ...prev.slice(-8),
          { role: "user", text: result.transcript },
          { role: "assistant", text: replyText },
        ]);
        setStatusMessage(`Done via ${result.provider.toUpperCase()} → ${result.tool_name}`);
        result.ui_commands.forEach(handleCommand);
        if (voiceReplyEnabled && replyText) {
          speakBrowserText(replyText, setStatusMessage, setReplyAudioUrl);
        }
      } catch (err) {
        setStatusMessage(
          err instanceof Error ? err.message : "Could not transcribe voice recording."
        );
      }
      return;
    }
    setListening(false);
    rtcRef.current?.interrupt();
    if (sessionId) {
      const res = await cancelVoiceTurn(sessionId, "manual_stop").catch(() => null);
      if (res) generationRef.current = res.new_generation_id;
    }
    if (liveActive) {
      rtcRef.current?.close();
      rtcRef.current = null;
      setLiveActive(false);
    }
    setStatusMessage("Interrupted and stopped.");
  }

  async function runSampleTool(tool: string, args: Record<string, unknown>) {
    try {
      setStatusMessage(`Running ${tool} via LangGraph...`);
      const sid = await ensureSession();
      const result = await executeVoiceTool(sid, tool, args, generationRef.current);
      setLastSummary(result.spoken_hint || result.result_summary);
      setStatusMessage(
        result.status === "completed" ? `Completed (${tool})` : `Status: ${result.status}`
      );
      result.ui_commands.forEach(handleCommand);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Tool execution failed.");
    }
  }

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {toast && (
        <div className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-medium text-white shadow-lg">
          {toast}
        </div>
      )}

      {open && (
        <div
          role="dialog"
          aria-label="VoicePilot Assistant"
          className="w-80 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl sm:w-96"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
                VoicePilot Assistant
              </p>
              <h2 className="text-sm font-bold text-slate-900">
                {authState !== "authenticated"
                  ? "Sign In Required"
                  : liveActive
                    ? `Live WebRTC · ${userName?.split(" ")[0] ?? "You"}`
                    : `Hi ${userName?.split(" ")[0] ?? "there"}!`}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close voice assistant panel"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {authState !== "authenticated" ? (
            <div className="mt-4 rounded-xl border border-indigo-100 bg-indigo-50/70 p-4 text-center">
              <p className="text-xs font-semibold text-indigo-950">
                {authState === "checking"
                  ? "Checking your login status..."
                  : "Please sign in first to talk with VoicePilot."}
              </p>
              {authState === "guest" && (
                <>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                    Once you sign in, VoicePilot will greet you by name and help you search,
                    compare, and open job details.
                  </p>
                  <div className="mt-4 flex flex-col gap-2">
                    <Link
                      href={`/login?next=${encodeURIComponent(pathname || "/")}`}
                      onClick={() => setOpen(false)}
                      className="focus-ring rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      Sign in
                    </Link>
                    <Link
                      href={`/register?next=${encodeURIComponent(pathname || "/")}`}
                      onClick={() => setOpen(false)}
                      className="focus-ring rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Create Free Account
                    </Link>
                  </div>
                </>
              )}
            </div>
          ) : (
            <>
          <p className="mt-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700">
            {statusMessage}
          </p>

          {listening && (
            <div className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2">
              <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-800">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
                  Listening live ({recordSeconds}s)
                </span>
                <span>{micLevel > 5 ? "Hearing you!" : "Speak louder..."}</span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-emerald-100">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-75"
                  style={{ width: `${Math.max(4, micLevel)}%` }}
                />
              </div>
            </div>
          )}

          <div className="mt-3 flex gap-2">
            {!listening && !liveActive ? (
              <button
                type="button"
                onClick={startBrowserVoice}
                className="focus-ring flex-1 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                Speak (Free · Groq/Gemini)
              </button>
            ) : (
              <button
                type="button"
                onClick={stopOrInterrupt}
                className="focus-ring flex-1 rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                {listening ? "Stop & Send" : "Stop / Interrupt"}
              </button>
            )}
            {!liveActive && !listening && (
              <button
                type="button"
                onClick={startLiveVoice}
                title="Requires paid OPENAI_API_KEY"
                className="focus-ring rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                WebRTC
              </button>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runUtterance(typedCommand, true);
            }}
            className="mt-2 flex gap-1.5"
          >
            <input
              type="text"
              value={typedCommand}
              onChange={(e) => setTypedCommand(e.target.value)}
              placeholder='Or type: "Java jobs for freshers"'
              className="focus-ring flex-1 rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="focus-ring rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-600"
            >
              Go
            </button>
          </form>

          {chatLog.length > 0 ? (
            <div className="mt-3 max-h-36 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-xs">
              {chatLog.map((entry, idx) => (
                <div
                  key={idx}
                  className={`rounded-lg px-2.5 py-1.5 leading-relaxed ${
                    entry.role === "user"
                      ? "ml-6 bg-indigo-600 text-white"
                      : "mr-6 bg-white text-slate-800 ring-1 ring-slate-200"
                  }`}
                >
                  <span className="mr-1 font-bold opacity-80">
                    {entry.role === "user" ? "You:" : "AI:"}
                  </span>
                  {entry.text}
                </div>
              ))}
            </div>
          ) : (
            lastSummary && (
              <p className="mt-3 rounded-xl border border-indigo-100 bg-indigo-50/70 p-2.5 text-xs leading-relaxed text-indigo-950">
                {lastSummary}
              </p>
            )
          )}

          <div className="mt-2 flex items-center justify-between text-[11px]">
            <button
              type="button"
              onClick={() => {
                setVoiceReplyEnabled((prev) => {
                  if (prev) stopBrowserSpeech();
                  return !prev;
                });
              }}
              className="font-semibold text-slate-600 hover:text-indigo-600"
            >
              {voiceReplyEnabled ? "🔊 AI Voice Reply: ON" : "🔇 AI Voice Reply: OFF"}
            </button>
            {lastSummary && (
              <button
                type="button"
                onClick={() => {
                  unlockAudioPlayback();
                  speakBrowserText(lastSummary, setStatusMessage, setReplyAudioUrl);
                }}
                className="font-semibold text-indigo-600 hover:text-indigo-700"
              >
                ↻ Replay reply
              </button>
            )}
          </div>

          {replyAudioUrl && (
            <audio
              controls
              src={replyAudioUrl}
              className="mt-2 h-8 w-full"
              aria-label="AI voice reply audio player"
            />
          )}

          {externalLink && (
            <a
              href={externalLink.url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="mt-2 block rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-center text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              {externalLink.label} ↗
            </a>
          )}

          {pendingConfirmation && (
            <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs">
              <p className="font-bold text-amber-900">2-Step Admin Confirmation</p>
              <p className="mt-1 text-amber-950">{pendingConfirmation.summary_text}</p>
              <div className="mt-2 grid gap-1.5 text-[11px]">
                {pendingConfirmation.before_snapshot && (
                  <div className="rounded bg-white px-2 py-1 text-slate-600 ring-1 ring-slate-200">
                    Before: {JSON.stringify(pendingConfirmation.before_snapshot)}
                  </div>
                )}
                <div className="rounded bg-white px-2 py-1 text-emerald-800 ring-1 ring-emerald-200">
                  After: {JSON.stringify(pendingConfirmation.after_payload)}
                </div>
              </div>
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch(
                      `${API_BASE}/admin/confirmations/${pendingConfirmation.confirmation_id}/approve`,
                      { method: "POST", credentials: "include" }
                    );
                    setStatusMessage(
                      res.ok ? "Change approved and committed." : `Approve failed (${res.status})`
                    );
                    setPendingConfirmation(null);
                  }}
                  className="flex-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-semibold text-white hover:bg-emerald-700"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(
                      `${API_BASE}/admin/confirmations/${pendingConfirmation.confirmation_id}/reject`,
                      { method: "POST", credentials: "include" }
                    );
                    setStatusMessage("Action rejected — nothing changed.");
                    setPendingConfirmation(null);
                  }}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Reject
                </button>
              </div>
            </div>
          )}

          {sessionRole === "admin" && (
            <>
              <p className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-amber-700">
                Admin Voice Tools
              </p>
              <div className="mt-1.5 flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => runSampleTool("admin_list_pending_jobs", {})}
                  className="focus-ring rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-1.5 text-left text-xs font-medium text-amber-900 hover:bg-amber-100"
                >
                  &ldquo;Show all pending job posts&rdquo;
                </button>
                <button
                  type="button"
                  onClick={() => runSampleTool("admin_list_expiring_jobs", { days: 1 })}
                  className="focus-ring rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-1.5 text-left text-xs font-medium text-amber-900 hover:bg-amber-100"
                >
                  &ldquo;Find jobs expiring tomorrow&rdquo;
                </button>
                <button
                  type="button"
                  onClick={() => runSampleTool("admin_get_traffic_stats", {})}
                  className="focus-ring rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-1.5 text-left text-xs font-medium text-amber-900 hover:bg-amber-100"
                >
                  &ldquo;Show website traffic statistics&rdquo;
                </button>
              </div>
            </>
          )}

          <p className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Test LangGraph Visitor Tools
          </p>
          <div className="mt-1.5 flex max-h-48 flex-col gap-1.5 overflow-y-auto">
            {SAMPLE_TOOL_COMMANDS.map((cmd) => (
              <button
                key={cmd.label}
                type="button"
                onClick={() => runSampleTool(cmd.tool, cmd.args)}
                className="focus-ring flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50/70 hover:text-indigo-700"
              >
                <span>&ldquo;{cmd.label}&rdquo;</span>
                <span aria-hidden="true">→</span>
              </button>
            ))}
          </div>
            </>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          unlockAudioPlayback();
          setOpen((prev) => !prev);
        }}
        className={`focus-ring inline-flex items-center gap-2 rounded-full px-4 py-3 text-sm font-semibold text-white shadow-lg transition ${
          liveActive ? "bg-rose-600 hover:bg-rose-700" : "bg-indigo-600 hover:bg-indigo-700"
        }`}
      >
        <svg
          className="h-4 w-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
          <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
          <line x1="12" x2="12" y1="19" y2="22" />
        </svg>
        {liveActive ? "Voice Live" : open ? "Hide Voice" : "Start Voice"}
      </button>
    </div>
  );
}
