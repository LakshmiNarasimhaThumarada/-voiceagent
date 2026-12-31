"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { FriendAvatar, type FriendMood } from "@/components/FriendAvatar";
import { useAuth } from "@/components/AuthProvider";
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
    label: "Java freshers",
    tool: "search_jobs",
    args: { q: "Java", freshers_only: true },
  },
  {
    label: "Remote Hyderabad",
    tool: "search_jobs",
    args: { work_mode: "remote", location: "Hyderabad" },
  },
  {
    label: "Above 5 LPA",
    tool: "search_jobs",
    args: { salary_min_lpa: 5 },
  },
  {
    label: "Govt closing soon",
    tool: "search_jobs",
    args: { sector: "government", closing_within_days: 7 },
  },
  {
    label: "Articles",
    tool: "read_article_or_exam",
    args: { kind: "article" },
  },
  {
    label: "1st job details",
    tool: "get_job_details",
    args: { job_ref: "1" },
  },
];

export function VoiceDock() {
  const router = useRouter();
  const pathname = usePathname();
  const { user: authUser, status: globalAuthStatus } = useAuth();

  const [open, setOpen] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const authState = globalAuthStatus === "loading" ? "checking" : globalAuthStatus;
  const userName = authUser?.full_name ?? null;
  const [greetedUser, setGreetedUser] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessionRole, setSessionRole] = useState<string>("guest");
  const [liveActive, setLiveActive] = useState(false);
  const [listening, setListening] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [typedCommand, setTypedCommand] = useState("");
  const [statusMessage, setStatusMessage] = useState("Tap me and say hi — I'm here to help!");
  const [isGreetingWave, setIsGreetingWave] = useState(false);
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

  const isSpeaking = statusMessage.includes("Speaking");
  const isThinking =
    statusMessage.includes("Thinking") ||
    statusMessage.includes("Transcribing") ||
    statusMessage.includes("Generating") ||
    statusMessage.includes("Running") ||
    statusMessage.includes("Connecting") ||
    statusMessage.includes("Catching") ||
    statusMessage.includes("One sec") ||
    statusMessage.includes("Let me check");
  const firstName = userName?.trim().split(" ")[0] ?? "";
  const avatarMood: FriendMood =
    authState !== "authenticated"
      ? "guest"
      : listening || liveActive
        ? "listening"
        : isSpeaking
          ? "speaking"
          : isThinking
            ? "thinking"
            : isGreetingWave
              ? "greeting"
              : "idle";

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

  // Sync local voice session state when shared AuthProvider user changes.
  useEffect(() => {
    if (authUser) {
      setSessionRole(authUser.role);
    } else if (globalAuthStatus === "guest") {
      setSessionId(null);
      setSessionRole("guest");
      setGreetedUser(null);
      setChatLog([]);
      setLastSummary(null);
      setReplyAudioUrl(null);
      wsRef.current?.close();
      wsRef.current = null;
    }
  }, [authUser, globalAuthStatus]);

  // Greet the logged-in user by name out loud the first time they open VoiceDock.
  useEffect(() => {
    if (open && authState === "authenticated" && userName && greetedUser !== userName) {
      const name = userName.trim().split(" ")[0];
      const greeting = `Hi ${name}! Welcome to VoicePilot. What jobs can I help you find today?`;
      setGreetedUser(userName);
      setLastSummary(greeting);
      setChatLog([{ role: "assistant", text: greeting }]);
      setIsGreetingWave(true);
      const waveTimer = window.setTimeout(() => setIsGreetingWave(false), 4200);
      if (voiceReplyEnabled) {
        speakBrowserText(greeting, setStatusMessage, setReplyAudioUrl);
      }
      return () => window.clearTimeout(waveTimer);
    }
  }, [open, authState, userName, greetedUser, voiceReplyEnabled]);

  // Brief friendly wave whenever the user opens the chat panel.
  useEffect(() => {
    if (!open || authState !== "authenticated") return;
    setIsGreetingWave(true);
    const timer = window.setTimeout(() => setIsGreetingWave(false), 3000);
    return () => window.clearTimeout(timer);
  }, [open, authState]);

  useEffect(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "ui.route_changed", payload: { route: pathname } }));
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
      setStatusMessage("Connecting live WebRTC...");
      const sid = await ensureSession();
      const intro = await fetchVoiceIntro().catch(() => null);
      if (intro) setLastSummary(intro.transcript);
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
    setTypedCommand("");
    try {
      setStatusMessage("Let me check that for you…");
      const sid = await ensureSession();
      const result = await sendVoiceUtterance(sid, cleaned, generationRef.current);
      const replyText = result.spoken_hint || result.result_summary;
      setLastSummary(replyText);
      setChatLog((prev) => [...prev.slice(-9), { role: "assistant", text: replyText }]);
      setStatusMessage(`${result.provider.toUpperCase()} · ${result.tool_name}`);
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
      setStatusMessage("I'm listening… tap me when you're done");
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
        setStatusMessage("Too short — hold on for 1–2 seconds before tapping to send.");
        return;
      }
      try {
        setStatusMessage("One sec, catching what you said…");
        const sid = await ensureSession();
        const result = await sendVoiceAudio(sid, wavBlob, generationRef.current);
        const replyText = result.spoken_hint || result.result_summary;
        setLastSummary(replyText);
        setChatLog((prev) => [
          ...prev.slice(-8),
          { role: "user", text: result.transcript },
          { role: "assistant", text: replyText },
        ]);
        setStatusMessage(`${result.provider.toUpperCase()} · ${result.tool_name}`);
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
    setStatusMessage("Tap me and say hi — I'm here to help!");
  }

  async function runSampleTool(tool: string, args: Record<string, unknown>) {
    unlockAudioPlayback();
    try {
      setStatusMessage("Running…");
      const sid = await ensureSession();
      const result = await executeVoiceTool(sid, tool, args, generationRef.current);
      const replyText = result.spoken_hint || result.result_summary;
      setLastSummary(replyText);
      setChatLog((prev) => [...prev.slice(-9), { role: "assistant", text: replyText }]);
      setStatusMessage(`${result.tool_name}`);
      result.ui_commands.forEach(handleCommand);
      if (voiceReplyEnabled && replyText) {
        speakBrowserText(replyText, setStatusMessage, setReplyAudioUrl);
      }
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Tool execution failed.");
    }
  }

  return (
    <div className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-3 px-4">
      {toast && (
        <div className="rounded-full border border-white/15 bg-slate-950/90 px-4 py-1.5 text-xs font-medium text-white shadow-2xl backdrop-blur-xl">
          {toast}
        </div>
      )}

      {open && (
        <div
          role="dialog"
          aria-label="VoicePilot Assistant"
          className="relative w-[92vw] max-w-md overflow-hidden rounded-[28px] border border-white/15 bg-slate-950/88 text-white shadow-[0_24px_80px_-12px_rgba(79,70,229,0.55)] backdrop-blur-2xl"
        >
          {/* Apple Intelligence-style glowing bottom rim */}
          <div
            className={`siri-edge-glow absolute inset-x-0 bottom-0 h-1 transition-opacity duration-300 ${
              listening || isSpeaking || liveActive ? "opacity-100" : "opacity-45"
            }`}
          />

          {/* Header bar */}
          <div className="flex items-center justify-between px-5 pt-4">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="friend-online-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
              </span>
              <div className="leading-tight">
                <span className="block text-xs font-semibold tracking-wide text-white">
                  {authState === "authenticated" && firstName
                    ? `Hey, ${firstName}!`
                    : "VoicePilot"}
                </span>
                <span className="block text-[10px] text-slate-300/90">
                  {listening
                    ? "Listening to you…"
                    : isSpeaking
                      ? "Talking with you"
                      : isThinking
                        ? "Thinking…"
                        : "Your friendly job buddy"}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {authState === "authenticated" && (
                <button
                  type="button"
                  onClick={() => {
                    setVoiceReplyEnabled((prev) => {
                      if (prev) stopBrowserSpeech();
                      return !prev;
                    });
                  }}
                  aria-label={voiceReplyEnabled ? "Mute AI voice" : "Unmute AI voice"}
                  className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-white/20"
                >
                  {voiceReplyEnabled ? "🔊" : "🔇"}
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close voice assistant"
                className="rounded-full bg-white/10 p-1.5 text-slate-300 transition hover:bg-white/20 hover:text-white"
              >
                <svg
                  className="h-3.5 w-3.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>

          {authState !== "authenticated" ? (
            <div className="px-6 pb-7 pt-5 text-center">
              <div className="mb-4 flex justify-center">
                <FriendAvatar mood="guest" size="lg" />
              </div>
              <h2 className="text-lg font-bold tracking-tight text-white">
                {authState === "checking" ? "One sec, checking in…" : "Hi! I’m your VoicePilot friend"}
              </h2>
              {authState === "guest" && (
                <>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                    Sign in and I&rsquo;ll greet you by name, chat with you out loud, and help
                    you find, compare, and apply for jobs together.
                  </p>
                  <div className="mt-5 flex justify-center gap-2.5">
                    <Link
                      href={`/login?next=${encodeURIComponent(pathname || "/")}`}
                      onClick={() => setOpen(false)}
                      className="rounded-full bg-gradient-to-r from-cyan-400 via-indigo-500 to-pink-500 px-5 py-2 text-xs font-bold text-white shadow-lg transition hover:opacity-90"
                    >
                      Sign in
                    </Link>
                    <Link
                      href={`/register?next=${encodeURIComponent(pathname || "/")}`}
                      onClick={() => setOpen(false)}
                      className="rounded-full border border-white/20 bg-white/10 px-5 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
                    >
                      Create Account
                    </Link>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="px-5 pb-5 pt-3">
              {/* Friendly Speech Bubble Captions */}
              <div className="max-h-36 min-h-[44px] space-y-2 overflow-y-auto px-1">
                {chatLog.length > 0 ? (
                  chatLog.slice(-4).map((entry, idx) => (
                    <div
                      key={idx}
                      className={`flex ${entry.role === "user" ? "justify-end" : "justify-start"}`}
                    >
                      <p
                        className={
                          entry.role === "user"
                            ? "max-w-[85%] rounded-2xl rounded-br-sm bg-cyan-500/20 px-3 py-1.5 text-xs font-medium text-cyan-100 ring-1 ring-cyan-400/30"
                            : "max-w-[90%] rounded-2xl rounded-bl-sm bg-white/10 px-3 py-1.5 text-[13px] font-medium leading-snug text-white ring-1 ring-white/15"
                        }
                      >
                        {entry.text}
                      </p>
                    </div>
                  ))
                ) : (
                  <p className="text-center text-sm font-medium text-slate-300">
                    Hey friend! Ask me to find jobs, open sections, or apply together.
                  </p>
                )}
              </div>

              {/* Center Interactive Friendly Person Avatar */}
              <div className="my-4 flex flex-col items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (listening || liveActive) {
                      void stopOrInterrupt();
                    } else {
                      void startBrowserVoice();
                    }
                  }}
                  aria-label={
                    listening
                      ? "Stop listening and send your message"
                      : "Tap your VoicePilot friend to talk"
                  }
                  className="group rounded-full transition-transform hover:scale-[1.03] active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-cyan-400/70"
                >
                  <FriendAvatar mood={avatarMood} level={micLevel} size="lg" />
                </button>

                {/* Live reactive sound bars while listening */}
                {listening && (
                  <span className="flex h-4 items-center gap-1" aria-hidden="true">
                    {[0.35, 0.7, 1, 0.7, 0.35].map((mult, idx) => (
                      <span
                        key={idx}
                        className="w-1 rounded-full bg-emerald-400 transition-all duration-75"
                        style={{
                          height: `${Math.max(5, Math.min(16, Math.round(micLevel * 0.42 * mult) + 5))}px`,
                        }}
                      />
                    ))}
                  </span>
                )}

                <p className="text-center text-[11px] font-medium text-slate-200/90">
                  {listening
                    ? `Listening (${recordSeconds}s) · ${micLevel > 5 ? "I hear you!" : "Go ahead, speak up"}`
                    : isSpeaking
                      ? "Talking to you… tap me to interrupt"
                      : statusMessage}
                </p>
              </div>

              {/* Inline Audio Player & Replay */}
              {replyAudioUrl && (
                <div className="mb-3 flex items-center gap-2">
                  <audio
                    controls
                    src={replyAudioUrl}
                    className="h-8 flex-1 opacity-90"
                    aria-label="AI voice reply player"
                  />
                  {lastSummary && (
                    <button
                      type="button"
                      onClick={() => {
                        unlockAudioPlayback();
                        speakBrowserText(lastSummary, setStatusMessage, setReplyAudioUrl);
                      }}
                      className="rounded-full bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-white/20"
                    >
                      ↻
                    </button>
                  )}
                </div>
              )}

              {externalLink && (
                <a
                  href={externalLink.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="mb-3 block rounded-full border border-emerald-400/40 bg-emerald-500/20 px-4 py-2 text-center text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30"
                >
                  {externalLink.label} ↗
                </a>
              )}

              {pendingConfirmation && (
                <div className="mb-3 rounded-2xl border border-amber-400/40 bg-amber-500/15 p-3 text-xs text-amber-100">
                  <p className="font-bold text-amber-200">Confirm Admin Action</p>
                  <p className="mt-1">{pendingConfirmation.summary_text}</p>
                  <div className="mt-2.5 flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await fetch(
                          `${API_BASE}/admin/confirmations/${pendingConfirmation.confirmation_id}/approve`,
                          { method: "POST", credentials: "include" }
                        );
                        setStatusMessage(res.ok ? "Approved & saved." : `Failed (${res.status})`);
                        setPendingConfirmation(null);
                      }}
                      className="flex-1 rounded-full bg-emerald-500 py-1.5 font-semibold text-white hover:bg-emerald-600"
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
                        setStatusMessage("Cancelled.");
                        setPendingConfirmation(null);
                      }}
                      className="flex-1 rounded-full bg-white/15 py-1.5 font-semibold text-white hover:bg-white/25"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              )}

              {/* Frosted Glass Input Pill */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runUtterance(typedCommand, true);
                }}
                className="flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5"
              >
                <input
                  type="text"
                  value={typedCommand}
                  onChange={(e) => setTypedCommand(e.target.value)}
                  placeholder="Type or tap me to talk…"
                  className="flex-1 bg-transparent px-1 text-xs text-white placeholder:text-slate-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-full bg-white/20 px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-white/30"
                >
                  Send
                </button>
              </form>

              {/* Subtle footer controls */}
              <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400">
                <button
                  type="button"
                  onClick={() => setShowShortcuts((prev) => !prev)}
                  className="hover:text-white"
                >
                  {showShortcuts ? "Hide commands" : "Quick commands"}
                </button>
                {!liveActive && !listening && (
                  <button
                    type="button"
                    onClick={startLiveVoice}
                    title="Optional OpenAI Realtime WebRTC (requires paid key)"
                    className="hover:text-cyan-300"
                  >
                    Live WebRTC
                  </button>
                )}
              </div>

              {showShortcuts && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {SAMPLE_TOOL_COMMANDS.map((cmd) => (
                    <button
                      key={cmd.label}
                      type="button"
                      onClick={() => void runSampleTool(cmd.tool, cmd.args)}
                      className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-white/20 hover:text-white"
                    >
                      {cmd.label}
                    </button>
                  ))}
                  {sessionRole === "admin" && (
                    <>
                      <button
                        type="button"
                        onClick={() => void runSampleTool("admin_list_pending_jobs", {})}
                        className="rounded-full border border-amber-400/40 bg-amber-500/20 px-3 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-500/30"
                      >
                        Pending jobs
                      </button>
                      <button
                        type="button"
                        onClick={() => void runSampleTool("admin_list_expiring_jobs", { days: 1 })}
                        className="rounded-full border border-amber-400/40 bg-amber-500/20 px-3 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-500/30"
                      >
                        Expiring tomorrow
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Floating Collapsed Friendly Companion Launcher */}
      {!open && (
        <button
          type="button"
          onClick={() => {
            unlockAudioPlayback();
            setOpen(true);
          }}
          aria-label="Talk to your VoicePilot friend"
          className="group flex items-center gap-2.5 rounded-full border border-white/20 bg-slate-950/90 p-1 pr-4 shadow-[0_12px_40px_rgba(99,102,241,0.5)] backdrop-blur-xl transition hover:scale-105 hover:border-indigo-300/40"
        >
          <FriendAvatar mood={liveActive ? "listening" : isSpeaking ? "speaking" : "idle"} level={micLevel} size="sm" />
          <span className="text-left leading-tight">
            <span className="block text-xs font-semibold tracking-wide text-white">
              {authState === "authenticated" && firstName
                ? `Hey ${firstName}, let’s talk`
                : "Meet VoicePilot"}
            </span>
            <span className="block text-[10px] text-emerald-300/90">
              {authState === "authenticated" ? "Online · Tap to chat" : "Your job buddy"}
            </span>
          </span>
        </button>
      )}
    </div>
  );
}
