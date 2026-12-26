/**
 * Pure Web Audio 16kHz mono 16-bit PCM WAV recorder.
 * Produces a 100% standards-compliant RIFF/WAVE file accepted by Groq Whisper,
 * OpenAI Whisper, and every browser (Edge, Chrome, Firefox, Safari) without WebM bugs.
 */

export interface WavRecorderHandle {
  stop: () => Blob;
  cancel: () => void;
}

function encodeWav(samples: Float32Array[], inputSampleRate: number, targetSampleRate = 16000): Blob {
  // Flatten recorded chunks
  const totalLength = samples.reduce((sum, chunk) => sum + chunk.length, 0);
  const merged = new Float32Array(totalLength);
  let offset = 0;
  for (const chunk of samples) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }

  // Downsample linearly to 16kHz mono (ideal for Whisper, tiny upload size!)
  const ratio = inputSampleRate / targetSampleRate;
  const newLength = Math.max(1, Math.round(merged.length / ratio));
  const downsampled = new Float32Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const srcIdx = Math.min(merged.length - 1, Math.floor(i * ratio));
    downsampled[i] = merged[srcIdx];
  }

  // Build 44-byte RIFF/WAVE header + 16-bit signed PCM payload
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
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, targetSampleRate, true);
  view.setUint32(28, targetSampleRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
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
  onLevel: (percent: number) => void
): Promise<WavRecorderHandle> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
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

  processor.onaudioprocess = (event) => {
    if (closed) return;
    const channelData = event.inputBuffer.getChannelData(0);
    chunks.push(new Float32Array(channelData));

    // RMS mic level for the live green meter
    let sumSq = 0;
    for (let i = 0; i < channelData.length; i++) {
      sumSq += channelData[i] * channelData[i];
    }
    const rms = Math.sqrt(sumSq / channelData.length);
    onLevel(Math.min(100, Math.round(rms * 320)));
  };

  source.connect(processor);
  processor.connect(audioCtx.destination);

  const cleanup = () => {
    if (closed) return;
    closed = true;
    processor.disconnect();
    source.disconnect();
    stream.getTracks().forEach((t) => t.stop());
    onLevel(0);
    void audioCtx.close().catch(() => undefined);
  };

  return {
    stop: () => {
      const sampleRate = audioCtx.sampleRate;
      cleanup();
      return encodeWav(chunks, sampleRate, 16000);
    },
    cancel: () => {
      chunks.length = 0;
      cleanup();
    },
  };
}
