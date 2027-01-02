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
  const [userSpeaking, setUserSpeaking] = useState(false);
  const [handsFreeMode, setHandsFreeMode] = useState(true);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [typedCommand, setTypedCommand] = useState("");
  const [statusMessage, setStatusMessage] = useState("Tap me and talk — I'll answer automatically!");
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
  const autoListenTimerRef = useRef<number | null>(null);
  const handsFreeRef = useRef<boolean>(true);
  const openRef = useRef<boolean>(false);
  const voiceReplyRef = useRef<boolean>(true);
  const startVoiceRef = useRef<() => Promise<void>>(async () => undefined);

  useEffect(() => {
    handsFreeRef.current = handsFreeMode;
  }, [handsFreeMode]);
  useEffect(() => {
    openRef.current = open;
  }, [open]);
  useEffect(() => {
    voiceReplyRef.current = voiceReplyEnabled;
  }, [voiceReplyEnabled]);

  const clearAutoListenTimer = useCallback(() => {
    if (autoListenTimerRef.current !== null) {
      window.clearTimeout(autoListenTimerRef.current);
      autoListenTimerRef.current = null;
    }
  }, []);

  const scheduleAutoListen = useCallback(
    (delayMs = 180) => {
      clearAutoListenTimer();
      if (!handsFreeRef.current || !openRef.current) return;
      autoListenTimerRef.current = window.setTimeout(() => {
        autoListenTimerRef.current = null;
        if (!handsFreeRef.current || !openRef.current || wavRecorderRef.current) return;
        void startVoiceRef.current();
      }, delayMs);
    },
    [clearAutoListenTimer]
  );

  const isStopPhrase = (text: string): boolean =>
    /\b(stop listening|pause listening|bye|goodbye|see you|shut up|be quiet|go to sleep)\b/i.test(
      text
    );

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
        speakBrowserText(greeting, setStatusMessage, setReplyAudioUrl, () => {
          scheduleAutoListen(400);
        });
      }
      return () => window.clearTimeout(waveTimer);
    }
  }, [open, authState, userName, greetedUser, voiceReplyEnabled, scheduleAutoListen]);

  // Brief friendly wave whenever the user opens the chat panel.
  useEffect(() => {
    if (!open) {
      clearAutoListenTimer();
      wavRecorderRef.current?.cancel();
      wavRecorderRef.current = null;
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setListening(false);
      setUserSpeaking(false);
      stopBrowserSpeech();
      return;
    }
    if (authState !== "authenticated") return;
    // Pre-warm the backend voice session & WebSocket immediately so the 1st turn is instant!
    if (!sessionId) {
      void ensureSession().catch(() => undefined);
    }
    setIsGreetingWave(true);
    const timer = window.setTimeout(() => setIsGreetingWave(false), 3000);
    return () => window.clearTimeout(timer);
  }, [open, authState, clearAutoListenTimer, sessionId]);

  useEffect(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "ui.route_changed", payload: { route: pathname } }));
    }
  }, [pathname]);

  useEffect(() => {
    return () => {
      clearAutoListenTimer();
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      wavRecorderRef.current?.cancel();
      rtcRef.current?.close();
      wsRef.current?.close();
    };
  }, [clearAutoListenTimer]);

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
    clearAutoListenTimer();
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

  async function sendAudioBlob(wavBlob: Blob) {
    if (wavBlob.size < 16000) {
      setStatusMessage("Didn't catch that — speak a bit louder or longer!");
      if (handsFreeRef.current && openRef.current) {
        scheduleAutoListen(500);
      }
      return;
    }
    try {
      setStatusMessage("One sec, catching what you said…");
      const sid = await ensureSession();
      const result = await sendVoiceAudio(sid, wavBlob, generationRef.current);
      const replyText = result.spoken_hint || result.result_summary;
      const shouldPauseAfter = isStopPhrase(result.transcript);
      setLastSummary(replyText);
      setChatLog((prev) => [
        ...prev.slice(-8),
        { role: "user", text: result.transcript },
        { role: "assistant", text: replyText },
      ]);
      setStatusMessage(`${result.provider.toUpperCase()} · ${result.tool_name}`);
      result.ui_commands.forEach(handleCommand);
      if (voiceReplyRef.current && replyText) {
        speakBrowserText(replyText, setStatusMessage, setReplyAudioUrl, () => {
          if (shouldPauseAfter) {
            setStatusMessage("Okay! Tap me anytime you want to chat again.");
          } else {
            scheduleAutoListen(340);
          }
        });
      } else if (!shouldPauseAfter) {
        scheduleAutoListen(400);
      }
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : "Could not transcribe voice recording."
      );
    }
  }

  async function startBrowserVoice() {
    if (typeof window === "undefined") return;
    clearAutoListenTimer();
    unlockAudioPlayback();
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatusMessage("Microphone recording is not supported in this browser.");
      return;
    }

    stopBrowserSpeech();
    setUserSpeaking(false);
    try {
      const handle = await startWavRecorder((level) => setMicLevel(level), {
        autoStopOnSilence: handsFreeRef.current,
        silenceMs: 850,
        minSpeechMs: 180,
        maxDurationMs: 18000,
        onSpeechStateChange: (active) => setUserSpeaking(active),
        onAutoStop: (wavBlob) => {
          if (timerRef.current !== null) {
            window.clearInterval(timerRef.current);
            timerRef.current = null;
          }
          wavRecorderRef.current = null;
          setListening(false);
          setUserSpeaking(false);
          setRecordSeconds(0);
          void sendAudioBlob(wavBlob);
        },
      });
      wavRecorderRef.current = handle;
      const startedAt = Date.now();
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds(Math.floor((Date.now() - startedAt) / 1000));
      }, 250);
      setListening(true);
      setStatusMessage(
        handsFreeRef.current
          ? "I'm all ears — just talk, I'll answer when you pause!"
          : "I'm listening… tap me when you're done"
      );
    } catch (err) {
      const name = err instanceof Error ? err.name : "UnknownError";
      const msg = err instanceof Error ? err.message : String(err);
      setStatusMessage(`Mic blocked (${name}: ${msg}).`);
    }
  }

  startVoiceRef.current = startBrowserVoice;

  async function stopOrInterrupt() {
    clearAutoListenTimer();
    stopBrowserSpeech();
    setUserSpeaking(false);
    if (wavRecorderRef.current) {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      const wavBlob = wavRecorderRef.current.stop();
      wavRecorderRef.current = null;
      setListening(false);
      setRecordSeconds(0);
      await sendAudioBlob(wavBlob);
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
    setStatusMessage("Tap me and talk — I'll answer automatically!");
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
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2 sm:bottom-5 sm:right-6">
      {toast && (
        <div className="pointer-events-auto rounded-full border border-white/60 bg-white/70 px-4 py-1.5 text-xs font-semibold text-slate-900 shadow-lg backdrop-blur-xl">
          {toast}
        </div>
      )}

      {open && (
        <div
          role="dialog"
          aria-label="VoicePilot Assistant"
          className="pointer-events-none relative flex w-[92vw] max-w-[360px] flex-col items-end gap-2 bg-transparent"
        >
          {/* Floating Translucent Micro-Toolbar Pill */}
          <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/60 bg-white/45 px-3 py-1.5 shadow-[0_8px_28px_rgba(15,23,42,0.12)] backdrop-blur-xl">
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="friend-online-ping absolute inline-flex h-full w-full rounded-full bg-amber-500" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-500" />
            </span>
            <span className="text-[11px] font-bold tracking-wide text-slate-900">
              {authState === "authenticated" && firstName
                ? `Hey, ${firstName}!`
                : "VoicePilot"}
            </span>

            <div className="ml-1 flex items-center gap-1">
              {authState === "authenticated" && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setHandsFreeMode((prev) => {
                        const next = !prev;
                        if (!next) {
                          clearAutoListenTimer();
                          setStatusMessage("Hands-free off — tap me to talk & send.");
                        } else {
                          setStatusMessage("Hands-free on — I'll answer when you pause!");
                        }
                        return next;
                      });
                    }}
                    title="Auto-detect when you stop speaking and auto-listen after each reply"
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide transition ${
                      handsFreeMode
                        ? "bg-amber-500/25 text-amber-900 ring-1 ring-amber-500/50 hover:bg-amber-500/35"
                        : "bg-slate-900/10 text-slate-700 hover:bg-slate-900/20"
                    }`}
                  >
                    {handsFreeMode ? "AUTO ON" : "AUTO OFF"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setVoiceReplyEnabled((prev) => {
                        if (prev) stopBrowserSpeech();
                        return !prev;
                      });
                    }}
                    aria-label={voiceReplyEnabled ? "Mute AI voice" : "Unmute AI voice"}
                    className="rounded-full bg-slate-900/10 px-1.5 py-0.5 text-[11px] text-slate-800 transition hover:bg-slate-900/20"
                  >
                    {voiceReplyEnabled ? "🔊" : "🔇"}
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close voice assistant"
                className="rounded-full bg-slate-900/10 p-1 text-slate-700 transition hover:bg-slate-900/20 hover:text-slate-950"
              >
                <svg
                  className="h-3 w-3"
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
            <div className="flex w-full flex-col items-end gap-2">
              {/* Transparent frosted speech card floating next to the mascot */}
              <div className="pointer-events-auto max-w-[300px] rounded-3xl rounded-br-md border border-white/65 bg-white/55 px-4 py-3 text-right shadow-[0_12px_36px_rgba(15,23,42,0.12)] backdrop-blur-xl">
                <h2 className="text-sm font-bold tracking-tight text-slate-900">
                  {authState === "checking"
                    ? "One sec, checking in…"
                    : "Hi! I’m your VoicePilot friend"}
                </h2>
                {authState === "guest" && (
                  <>
                    <p className="mt-1 text-xs leading-relaxed text-slate-700">
                      Sign in and I&rsquo;ll greet you by name, listen automatically, and help
                      you find, compare, and apply for jobs!
                    </p>
                    <div className="mt-3 flex justify-end gap-2">
                      <Link
                        href={`/register?next=${encodeURIComponent(pathname || "/")}`}
                        onClick={() => setOpen(false)}
                        className="rounded-full border border-white/70 bg-white/65 px-3.5 py-1.5 text-[11px] font-semibold text-slate-800 transition hover:bg-white/90"
                      >
                        Create Account
                      </Link>
                      <Link
                        href={`/login?next=${encodeURIComponent(pathname || "/")}`}
                        onClick={() => setOpen(false)}
                        className="rounded-full bg-gradient-to-r from-amber-400 via-orange-500 to-amber-500 px-4 py-1.5 text-[11px] font-bold text-slate-950 shadow-md transition hover:brightness-110"
                      >
                        Sign in
                      </Link>
                    </div>
                  </>
                )}
              </div>

              {/* Mascot floats COMPLETELY FREE with zero box behind it! */}
              <div className="pointer-events-auto pr-1">
                <FriendAvatar mood="guest" size="lg" />
              </div>
            </div>
          ) : (
            <div className="flex w-full flex-col items-end gap-2">
              {/* Floating Transparent Speech Bubbles (no opaque container!) */}
              <div className="pointer-events-auto flex max-h-40 w-full flex-col gap-1.5 overflow-y-auto px-1">
                {chatLog.length > 0 ? (
                  chatLog.slice(-3).map((entry, idx) => (
                    <div
                      key={idx}
                      className={`flex ${entry.role === "user" ? "justify-end" : "justify-start"}`}
                    >
                      <p
                        className={
                          entry.role === "user"
                            ? "max-w-[82%] rounded-2xl rounded-br-sm border border-amber-300/60 bg-amber-400/75 px-3 py-1.5 text-xs font-semibold text-slate-950 shadow-md backdrop-blur-md"
                            : "max-w-[88%] rounded-2xl rounded-bl-sm border border-white/75 bg-white/65 px-3.5 py-2 text-[13px] font-medium leading-snug text-slate-900 shadow-lg backdrop-blur-xl"
                        }
                      >
                        {entry.text}
                      </p>
                    </div>
                  ))
                ) : (
                  <p className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm border border-white/70 bg-white/60 px-3.5 py-2 text-right text-xs font-medium text-slate-800 shadow-md backdrop-blur-xl">
                    Hey friend! Just start speaking or tap me below.
                  </p>
                )}
              </div>

              {externalLink && (
                <a
                  href={externalLink.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="pointer-events-auto rounded-full border border-emerald-400/60 bg-emerald-500/80 px-4 py-1.5 text-xs font-semibold text-white shadow-lg backdrop-blur-md hover:bg-emerald-500"
                >
                  {externalLink.label} ↗
                </a>
              )}

              {pendingConfirmation && (
                <div className="pointer-events-auto w-full rounded-2xl border border-amber-400/60 bg-amber-50/85 p-3 text-xs text-slate-900 shadow-xl backdrop-blur-xl">
                  <p className="font-bold text-amber-900">Confirm Admin Action</p>
                  <p className="mt-1 text-slate-800">{pendingConfirmation.summary_text}</p>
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
                      className="flex-1 rounded-full bg-emerald-600 py-1.5 font-semibold text-white hover:bg-emerald-700"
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
                      className="flex-1 rounded-full bg-slate-900/10 py-1.5 font-semibold text-slate-800 hover:bg-slate-900/20"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              )}

              {/* FREE-FLOATING LIVING MASCOT — ZERO BOX BEHIND IT! */}
              <div className="pointer-events-auto flex flex-col items-center self-center">
                <button
                  type="button"
                  onClick={() => {
                    if (listening || liveActive) {
                      void stopOrInterrupt();
                    } else if (isSpeaking) {
                      clearAutoListenTimer();
                      stopBrowserSpeech();
                      void startBrowserVoice();
                    } else {
                      void startBrowserVoice();
                    }
                  }}
                  aria-label={
                    listening
                      ? "Stop listening and send your message now"
                      : isSpeaking
                        ? "Interrupt and speak now"
                        : "Tap VoicePilot to start talking hands-free"
                  }
                  className="group rounded-full bg-transparent transition-transform hover:scale-[1.04] active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                >
                  <FriendAvatar
                    mood={avatarMood}
                    level={micLevel}
                    userSpeaking={userSpeaking}
                    size="lg"
                  />
                </button>

                {/* Live sound bars + ultra-light status pill floating under boots */}
                <div className="-mt-1 flex items-center gap-1.5 rounded-full border border-white/60 bg-white/55 px-3 py-1 shadow-md backdrop-blur-xl">
                  {listening && (
                    <span className="flex h-3 items-center gap-0.5" aria-hidden="true">
                      {[0.4, 0.8, 1, 0.7].map((mult, idx) => (
                        <span
                          key={idx}
                          className={`w-1 rounded-full transition-all duration-75 ${
                            userSpeaking ? "bg-emerald-500" : "bg-amber-500/80"
                          }`}
                          style={{
                            height: `${Math.max(4, Math.min(12, Math.round(micLevel * 0.34 * mult) + 4))}px`,
                          }}
                        />
                      ))}
                    </span>
                  )}
                  <span className="text-[11px] font-semibold text-slate-800">
                    {listening
                      ? handsFreeMode
                        ? userSpeaking
                          ? `Hearing you (${recordSeconds}s) — pause to send`
                          : `Listening (${recordSeconds}s)… speak anytime`
                        : `Listening (${recordSeconds}s) — tap to send`
                      : isSpeaking
                        ? "Talking… tap me to interrupt"
                        : statusMessage}
                  </span>
                </div>
              </div>

              {/* Inline Audio Replay Pill (translucent glass) */}
              {replyAudioUrl && (
                <div className="pointer-events-auto flex w-full items-center gap-1.5 rounded-full border border-white/65 bg-white/50 px-2 py-1 shadow-md backdrop-blur-xl">
                  <audio
                    controls
                    crossOrigin="use-credentials"
                    src={replyAudioUrl}
                    className="h-7 flex-1"
                    aria-label="AI voice reply player"
                  />
                  {lastSummary && (
                    <button
                      type="button"
                      onClick={() => {
                        unlockAudioPlayback();
                        speakBrowserText(lastSummary, setStatusMessage, setReplyAudioUrl);
                      }}
                      className="rounded-full bg-slate-900/10 px-2 py-1 text-[11px] font-bold text-slate-800 hover:bg-slate-900/20"
                    >
                      ↻
                    </button>
                  )}
                </div>
              )}

              {/* Slim Crystal-Glass Input Capsule */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runUtterance(typedCommand, true);
                }}
                className="pointer-events-auto flex w-full items-center gap-1.5 rounded-full border border-white/70 bg-white/50 px-3 py-1.5 shadow-[0_8px_30px_rgba(15,23,42,0.12)] backdrop-blur-xl transition focus-within:bg-white/70 focus-within:ring-2 focus-within:ring-amber-400/60"
              >
                <input
                  type="text"
                  value={typedCommand}
                  onChange={(e) => setTypedCommand(e.target.value)}
                  placeholder="Type or just talk…"
                  className="flex-1 bg-transparent px-1 text-xs font-medium text-slate-900 placeholder:text-slate-600 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-3 py-1 text-[11px] font-bold text-slate-950 shadow-sm transition hover:brightness-110"
                >
                  Send
                </button>
              </form>

              {/* Subtle Transparent Footer Actions */}
              <div className="pointer-events-auto flex w-full items-center justify-between px-2 text-[10px] font-semibold">
                <button
                  type="button"
                  onClick={() => setShowShortcuts((prev) => !prev)}
                  className="rounded-full bg-white/45 px-2.5 py-0.5 text-slate-800 backdrop-blur-md transition hover:bg-white/75"
                >
                  {showShortcuts ? "Hide commands" : "Quick commands"}
                </button>
                {!liveActive && !listening && (
                  <button
                    type="button"
                    onClick={startLiveVoice}
                    title="Optional OpenAI Realtime WebRTC (requires paid key)"
                    className="rounded-full bg-white/45 px-2.5 py-0.5 text-slate-700 backdrop-blur-md transition hover:bg-white/75 hover:text-indigo-700"
                  >
                    Live WebRTC
                  </button>
                )}
              </div>

              {showShortcuts && (
                <div className="pointer-events-auto flex w-full flex-wrap justify-end gap-1.5">
                  {SAMPLE_TOOL_COMMANDS.map((cmd) => (
                    <button
                      key={cmd.label}
                      type="button"
                      onClick={() => void runSampleTool(cmd.tool, cmd.args)}
                      className="rounded-full border border-white/70 bg-white/55 px-2.5 py-1 text-[11px] font-semibold text-slate-800 shadow-sm backdrop-blur-md transition hover:bg-white/85"
                    >
                      {cmd.label}
                    </button>
                  ))}
                  {sessionRole === "admin" && (
                    <>
                      <button
                        type="button"
                        onClick={() => void runSampleTool("admin_list_pending_jobs", {})}
                        className="rounded-full border border-amber-500/50 bg-amber-300/60 px-2.5 py-1 text-[11px] font-semibold text-slate-900 backdrop-blur-md hover:bg-amber-300/85"
                      >
                        Pending jobs
                      </button>
                      <button
                        type="button"
                        onClick={() => void runSampleTool("admin_list_expiring_jobs", { days: 1 })}
                        className="rounded-full border border-amber-500/50 bg-amber-300/60 px-2.5 py-1 text-[11px] font-semibold text-slate-900 backdrop-blur-md hover:bg-amber-300/85"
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

      {/* Floating Full-Body Retro Mascot Launcher (waves right on the site!) */}
      {!open && (
        <button
          type="button"
          onClick={() => {
            unlockAudioPlayback();
            setOpen(true);
          }}
          aria-label="Talk to VoicePilot"
          className="pointer-events-auto group flex flex-col items-center focus:outline-none"
        >
          <span className="-mb-2 transition-transform duration-200 group-hover:-translate-y-1.5 group-hover:scale-105">
            <FriendAvatar
              mood={liveActive ? "listening" : isSpeaking ? "speaking" : "idle"}
              level={micLevel}
              size="sm"
            />
          </span>
          <span className="rounded-full border border-white/75 bg-white/55 px-3 py-1 text-[11px] font-bold tracking-wide text-slate-900 shadow-[0_8px_24px_rgba(249,115,22,0.28)] backdrop-blur-xl transition group-hover:bg-white/85">
            {authState === "authenticated" && firstName
              ? `Hey ${firstName}!`
              : "Tap to talk!"}
          </span>
        </button>
      )}
    </div>
  );
}
