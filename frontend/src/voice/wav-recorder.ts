/**
 * Pure Web Audio 16kHz mono 16-bit PCM WAV recorder with adaptive VAD
 * (Voice Activity Detection). Automatically detects when the user finishes
 * speaking and invokes `onAutoStop(wavBlob)` for true hands-free conversation.
 */

export interface WavRecorderHandle {
  stop: () => Blob;
  cancel: () => void;
}

export interface WavRecorderOptions {
  /** Automatically stop & submit once user pauses after speaking. */
  autoStopOnSilence?: boolean;
  /** Silence duration (ms) after speech ends before auto-submitting. */
  silenceMs?: number;
  /** Minimum continuous speech (ms) before silence detection arms. */
  minSpeechMs?: number;
  /** Safety cap (ms) so a noisy room never records forever. */
  maxDurationMs?: number;
  /** Base volume threshold (0-100) before adaptive noise floor multiplier. */
  speechThreshold?: number;
  /** Fired when user starts/stops actively speaking. */
  onSpeechStateChange?: (speaking: boolean) => void;
  /** Fired automatically when silence follows speech (or maxDurationMs hits). */
  onAutoStop?: (wavBlob: Blob) => void;
}

function encodeWav(
  samples: Float32Array[],
  inputSampleRate: number,
  targetSampleRate = 16000
): Blob {
  const totalLength = samples.reduce((sum, chunk) => sum + chunk.length, 0);
  const merged = new Float32Array(totalLength);
  let offset = 0;
  for (const chunk of samples) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }

  // Linear downsample to 16kHz mono (ideal for Groq Whisper, compact upload)
  const ratio = inputSampleRate / targetSampleRate;
  const newLength = Math.max(1, Math.round(merged.length / ratio));
  const downsampled = new Float32Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const srcIdx = Math.min(merged.length - 1, Math.floor(i * ratio));
    downsampled[i] = merged[srcIdx];
  }

  // Standard 44-byte RIFF/WAVE header + signed 16-bit PCM
  const dataBytes = downsampled.length * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  const writeStr = (pos: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(pos + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, targetSampleRate, true);
  view.setUint32(28, targetSampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataBytes, true);

  let pos = 44;
  for (let i = 0; i < downsampled.length; i++, pos += 2) {
    const s = Math.max(-1, Math.min(1, downsampled[i]));
    view.setInt16(pos, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }

  return new Blob([buffer], { type: "audio/wav" });
}

export async function startWavRecorder(
  onLevel: (percent: number) => void,
  options: WavRecorderOptions = {}
): Promise<WavRecorderHandle> {
  const {
    autoStopOnSilence = false,
    silenceMs = 850,
    minSpeechMs = 180,
    maxDurationMs = 18000,
    speechThreshold = 7,
    onSpeechStateChange,
    onAutoStop,
  } = options;

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });

  const AudioCtx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  if (audioCtx.state === "suspended") {
    await audioCtx.resume();
  }

  const source = audioCtx.createMediaStreamSource(stream);
  const processor = audioCtx.createScriptProcessor(4096, 1, 1);

  const chunks: Float32Array[] = [];
  let closed = false;
  const startedAt = Date.now();

  // Adaptive ambient noise calibration + VAD state
  let noiseSamples: number[] = [];
  let calibratedFloor = 0;
  let speechDetected = false;
  let speechRunStartAt = 0;
  let lastVoiceAt = 0;
  let currentlySpeaking = false;

  const cleanup = () => {
    if (closed) return;
    closed = true;
    processor.disconnect();
    source.disconnect();
    stream.getTracks().forEach((t) => t.stop());
    onLevel(0);
    onSpeechStateChange?.(false);
    void audioCtx.close().catch(() => undefined);
  };

  const finishAndEncode = (): Blob => {
    const sampleRate = audioCtx.sampleRate;
    cleanup();
    return encodeWav(chunks, sampleRate, 16000);
  };

  processor.onaudioprocess = (event) => {
    if (closed) return;
    const channelData = event.inputBuffer.getChannelData(0);
    chunks.push(new Float32Array(channelData));

    let sumSq = 0;
    for (let i = 0; i < channelData.length; i++) {
      sumSq += channelData[i] * channelData[i];
    }
    const rms = Math.sqrt(sumSq / channelData.length);
    const level = Math.min(100, Math.round(rms * 340));
    onLevel(level);

    if (!autoStopOnSilence) return;

    const now = Date.now();
    const elapsed = now - startedAt;

    // Sample initial ambient noise floor during the first ~450ms
    if (elapsed < 450) {
      noiseSamples.push(level);
      const sum = noiseSamples.reduce((a, b) => a + b, 0);
      calibratedFloor = sum / noiseSamples.length;
      return;
    }

    const dynamicThreshold = Math.max(speechThreshold, Math.min(24, calibratedFloor * 2.3 + 4));
    const isVoiceFrame = level >= dynamicThreshold;

    if (isVoiceFrame) {
      lastVoiceAt = now;
      if (speechRunStartAt === 0) {
        speechRunStartAt = now;
      }
      if (!speechDetected && now - speechRunStartAt >= minSpeechMs) {
        speechDetected = true;
      }
      if (!currentlySpeaking) {
        currentlySpeaking = true;
        onSpeechStateChange?.(true);
      }
    } else {
      speechRunStartAt = 0;
      if (currentlySpeaking && now - lastVoiceAt > 350) {
        currentlySpeaking = false;
        onSpeechStateChange?.(false);
      }
    }

    // Auto-stop after user finishes speaking and pauses
    if (speechDetected && now - lastVoiceAt >= silenceMs) {
      const wav = finishAndEncode();
      onAutoStop?.(wav);
      return;
    }

    // Safety cap for very long recordings / constant background noise
    if (elapsed >= maxDurationMs) {
      const wav = finishAndEncode();
      if (speechDetected) {
        onAutoStop?.(wav);
      }
    }
  };

  source.connect(processor);
  processor.connect(audioCtx.destination);

  return {
    stop: finishAndEncode,
    cancel: () => {
      chunks.length = 0;
      cleanup();
    },
  };
}
