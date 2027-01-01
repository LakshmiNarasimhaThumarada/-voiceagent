"use client";

import type { UICommandEnvelope } from "@/commands/dispatcher";

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1";

function toWsUrl(sessionId: string): string {
  const apiUrl = new URL(API_BASE);
  const proto = apiUrl.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${apiUrl.host}/ws/sessions/${sessionId}`;
}

export interface VoiceSessionInfo {
  session_id: string;
  role: string;
  user_name?: string | null;
  welcome_message?: string | null;
  current_generation_id: number;
}

export interface ToolRunResponse {
  status: string;
  tool_name: string;
  generation_id: number;
  active_generation_id: number;
  spoken_hint: string;
  result_summary: string;
  data: Record<string, unknown>;
  ui_commands: UICommandEnvelope[];
}

export async function createVoiceSession(): Promise<VoiceSessionInfo> {
  const res = await fetch(`${API_BASE}/voice/sessions`, {
    method: "POST",
    credentials: "include",
  });
  if (!res.ok) {
    throw new Error(`Failed to create voice session (${res.status})`);
  }
  return (await res.json()) as VoiceSessionInfo;
}

export async function fetchVoiceIntro(): Promise<{ transcript: string; duration_seconds: number }> {
  const res = await fetch(`${API_BASE}/voice/intro`, { credentials: "include" });
  if (!res.ok) throw new Error("Failed to fetch intro");
  return (await res.json()) as { transcript: string; duration_seconds: number };
}

export async function executeVoiceTool(
  sessionId: string,
  toolName: string,
  args: Record<string, unknown>,
  generationId: number,
  callId?: string
): Promise<ToolRunResponse> {
  const res = await fetch(`${API_BASE}/voice/sessions/${sessionId}/tools/${toolName}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      arguments: args,
      generation_id: generationId,
      call_id: callId,
    }),
  });
  if (!res.ok) {
    throw new Error(`Tool ${toolName} failed (${res.status})`);
  }
  return (await res.json()) as ToolRunResponse;
}

export interface UtteranceResponse extends ToolRunResponse {
  transcript: string;
  provider: string;
}

export async function sendVoiceUtterance(
  sessionId: string,
  text: string,
  generationId: number
): Promise<UtteranceResponse> {
  const res = await fetch(`${API_BASE}/voice/sessions/${sessionId}/utterance`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, generation_id: generationId }),
  });
  if (!res.ok) {
    throw new Error(`Utterance failed (${res.status})`);
  }
  return (await res.json()) as UtteranceResponse;
}

export async function sendVoiceAudio(
  sessionId: string,
  audioBlob: Blob,
  generationId: number
): Promise<UtteranceResponse> {
  const form = new FormData();
  const ext = audioBlob.type.includes("wav")
    ? "wav"
    : audioBlob.type.includes("mp4")
      ? "m4a"
      : audioBlob.type.includes("ogg")
        ? "ogg"
        : "webm";
  form.append("file", audioBlob, `speech.${ext}`);
  form.append("generation_id", String(generationId));

  const res = await fetch(`${API_BASE}/voice/sessions/${sessionId}/audio-utterance`, {
    method: "POST",
    credentials: "include",
    body: form,
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(
      String((errBody as { detail?: string }).detail ?? `Audio upload failed (${res.status})`)
    );
  }
  return (await res.json()) as UtteranceResponse;
}

let activeAudioEl: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;

function getOrCreateAudioEl(): HTMLAudioElement {
  if (!activeAudioEl) {
    activeAudioEl = new Audio();
    activeAudioEl.preload = "auto";
    activeAudioEl.volume = 1.0;
  }
  return activeAudioEl;
}

/**
 * Unlocks audio playback synchronously inside a button click so Microsoft Edge / Chrome
 * allow playing the neural TTS MP3 even after async fetch() calls finish.
 */
export function unlockAudioPlayback(): void {
  if (typeof window === "undefined") return;
  try {
    const audio = getOrCreateAudioEl();
    // Tiny silent WAV data URI unlocks the element's autoplay gesture token.
    audio.src =
      "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA=";
    const p = audio.play();
    if (p && typeof p.catch === "function") {
      p.catch(() => undefined);
    }
  } catch {
    // Ignore
  }
}

function speakWithBrowserFallback(text: string, onEnded?: () => void): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    onEnded?.();
    return;
  }
  const synth = window.speechSynthesis;
  synth.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "en-IN";
  utterance.rate = 1.0;
  utterance.volume = 1.0;

  const voices = synth.getVoices();
  const preferred =
    voices.find((v) => v.lang.toLowerCase().startsWith("en-in") && v.name.includes("Natural")) ??
    voices.find((v) => v.lang.toLowerCase().startsWith("en-in")) ??
    voices.find((v) => v.lang.toLowerCase().startsWith("en-us") && v.name.includes("Natural")) ??
    voices.find((v) => v.lang.toLowerCase().startsWith("en"));
  if (preferred) {
    utterance.voice = preferred;
  }
  utterance.onend = () => onEnded?.();
  utterance.onerror = () => onEnded?.();

  window.setTimeout(() => {
    try {
      synth.speak(utterance);
    } catch {
      onEnded?.();
    }
  }, 50);
}

/**
 * Plays natural neural AI speech (MP3) synthesized by FastAPI (`edge-tts`).
 * Falls back cleanly to browser Web Speech synthesis if offline/unavailable.
 */
export function speakBrowserText(
  text: string,
  onStatus?: (msg: string) => void,
  onAudioUrl?: (url: string | null) => void,
  onEnded?: () => void
): void {
  if (typeof window === "undefined") return;
  const trimmed = text.trim().slice(0, 600);
  if (!trimmed) {
    onEnded?.();
    return;
  }

  stopBrowserSpeech();

  // Stream MP3 progressively so playback begins on the VERY FIRST frame (~350-600ms)
  // instead of waiting for 100% of the MP3 blob to finish downloading!
  const streamUrl = `${API_BASE}/voice/tts?text=${encodeURIComponent(trimmed)}&voice=en-IN-NeerjaNeural`;
  const audio = getOrCreateAudioEl();
  let fellBack = false;

  audio.crossOrigin = "use-credentials";
  audio.preload = "auto";
  audio.volume = 1.0;
  onAudioUrl?.(null);
  onStatus?.("Generating AI voice...");

  audio.onplaying = () => {
    onStatus?.("🔊 Speaking...");
  };
  audio.onended = () => {
    // Expose replay player only after playback finishes so the browser hits
    // the warm backend TTS cache instead of opening a duplicate edge-tts stream.
    onAudioUrl?.(streamUrl);
    onStatus?.("Finished speaking.");
    onEnded?.();
  };
  audio.onerror = () => {
    if (fellBack) return;
    fellBack = true;
    onStatus?.("Using browser voice fallback...");
    speakWithBrowserFallback(trimmed, onEnded);
  };

  audio.src = streamUrl;
  const playPromise = audio.play();
  if (playPromise && typeof playPromise.catch === "function") {
    playPromise.catch(() => {
      if (fellBack) return;
      onAudioUrl?.(streamUrl);
      onStatus?.("Autoplay blocked — press ▶ on the audio player below.");
    });
  }
}

export function stopBrowserSpeech(): void {
  if (typeof window === "undefined") return;
  if (activeAudioEl) {
    try {
      activeAudioEl.onplaying = null;
      activeAudioEl.onended = null;
      activeAudioEl.onerror = null;
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {
      // noop
    }
  }
  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl);
    activeAudioUrl = null;
  }
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

export async function cancelVoiceTurn(
  sessionId: string,
  reason = "user_barge_in"
): Promise<{ new_generation_id: number }> {
  const res = await fetch(`${API_BASE}/voice/sessions/${sessionId}/cancel`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason }),
  });
  if (!res.ok) {
    throw new Error(`Cancel failed (${res.status})`);
  }
  return (await res.json()) as { new_generation_id: number };
}

export function openSessionWebSocket(
  sessionId: string,
  onCommand: (cmd: UICommandEnvelope) => void
): WebSocket {
  const ws = new WebSocket(toWsUrl(sessionId));
  ws.onmessage = (event) => {
    try {
      const data = JSON.parse(String(event.data)) as UICommandEnvelope;
      if (data && typeof data.type === "string") {
        onCommand(data);
      }
    } catch {
      // Ignore malformed frame
    }
  };
  return ws;
}

export interface LiveVoiceConnection {
  close: () => void;
  interrupt: () => void;
}

/**
 * Establishes a direct browser <-> OpenAI Realtime GA WebRTC connection
 * using a short-lived backend-minted ephemeral secret (ek_...).
 * OPENAI_API_KEY never touches the browser.
 */
export async function connectRealtimeWebRTC(options: {
  sessionId: string;
  getGenerationId: () => number;
  onToolResult: (result: ToolRunResponse) => void;
  onTranscript: (role: "user" | "assistant", text: string) => void;
  onStatus: (status: string) => void;
  onBargeIn: () => void;
}): Promise<LiveVoiceConnection> {
  const tokenRes = await fetch(
    `${API_BASE}/voice/sessions/${options.sessionId}/realtime-token`,
    { method: "POST", credentials: "include" }
  );
  if (!tokenRes.ok) {
    const errBody = await tokenRes.json().catch(() => ({}));
    throw new Error(
      String((errBody as { detail?: string }).detail ?? `Token error (${tokenRes.status})`)
    );
  }
  const tokenData = (await tokenRes.json()) as {
    client_secret: string;
    webrtc_url: string;
    model: string;
  };

  const pc = new RTCPeerConnection();
  const audioEl = document.createElement("audio");
  audioEl.autoplay = true;
  pc.ontrack = (event) => {
    audioEl.srcObject = event.streams[0];
  };

  const mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  mediaStream.getTracks().forEach((track) => pc.addTrack(track, mediaStream));

  const dc = pc.createDataChannel("oai-events");
  dc.onmessage = async (event) => {
    try {
      const msg = JSON.parse(String(event.data)) as Record<string, unknown>;
      const type = String(msg.type ?? "");

      if (type === "input_audio_buffer.speech_started") {
        // Immediate client-side barge-in notification.
        options.onBargeIn();
        return;
      }

      if (type === "response.audio_transcript.done" && typeof msg.transcript === "string") {
        options.onTranscript("assistant", msg.transcript);
        return;
      }

      if (type === "response.function_call_arguments.done") {
        const toolName = String(msg.name ?? "");
        const callId = String(msg.call_id ?? "");
        const rawArgs = typeof msg.arguments === "string" ? msg.arguments : "{}";
        let parsedArgs: Record<string, unknown> = {};
        try {
          parsedArgs = JSON.parse(rawArgs) as Record<string, unknown>;
        } catch {
          parsedArgs = {};
        }

        options.onStatus(`Running ${toolName}...`);
        const toolResult = await executeVoiceTool(
          options.sessionId,
          toolName,
          parsedArgs,
          options.getGenerationId(),
          callId
        );
        options.onToolResult(toolResult);

        if (dc.readyState === "open" && callId) {
          dc.send(
            JSON.stringify({
              type: "conversation.item.create",
              item: {
                type: "function_call_output",
                call_id: callId,
                output: JSON.stringify({
                  status: toolResult.status,
                  summary: toolResult.result_summary,
                  spoken_hint: toolResult.spoken_hint,
                }),
              },
            })
          );
          dc.send(JSON.stringify({ type: "response.create" }));
        }
      }
    } catch {
      options.onStatus("Voice event error");
    }
  };

  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);

  const sdpRes = await fetch(`${tokenData.webrtc_url}?model=${encodeURIComponent(tokenData.model)}`, {
    method: "POST",
    body: offer.sdp,
    headers: {
      Authorization: `Bearer ${tokenData.client_secret}`,
      "Content-Type": "application/sdp",
    },
  });
  if (!sdpRes.ok) {
    mediaStream.getTracks().forEach((t) => t.stop());
    pc.close();
    throw new Error(`OpenAI WebRTC handshake failed (${sdpRes.status})`);
  }

  const answerSdp = await sdpRes.text();
  await pc.setRemoteDescription({ type: "answer", sdp: answerSdp });
  options.onStatus("Live voice connected — speak anytime");

  return {
    interrupt: () => {
      if (dc.readyState === "open") {
        dc.send(JSON.stringify({ type: "response.cancel" }));
      }
    },
    close: () => {
      try {
        dc.close();
      } catch {
        // noop
      }
      mediaStream.getTracks().forEach((t) => t.stop());
      pc.close();
      audioEl.srcObject = null;
    },
  };
}
