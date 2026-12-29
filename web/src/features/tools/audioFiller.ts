import { tr } from '../../i18n';
// Only local files and decoded audio travel through this module; no upload endpoint.
type Progress = (fraction: number) => void;
export type AudioFormat = 'ogg' | 'wav';
const maxSamples = 720 * 48_000 * 2;
const block = 16384;

export function outputName(name: string, seconds: number, format: AudioFormat) {
  const stem = name.replace(/\.[^.]+$/, '') || 'audio';
  return stem + '_blank_' + String(seconds).replace('.', '-') + 's.' + format;
}

export function checkLength(frames: number, channels: number) {
  if (
    !Number.isSafeInteger(frames) ||
    frames <= 0 ||
    !Number.isSafeInteger(channels) ||
    channels < 1
  )
    throw new Error(tr('音轨为空或时长无效。'));
  if (frames * channels > maxSamples)
    throw new Error(tr('音轨过长，请先裁剪或减少补白时长（48 kHz 双声道最多 12 分钟）。'));
}

// Check container duration before asking the browser to expand an entire compressed song.
// A browser without metadata support may still decode the same stream via Web Audio.
async function inspectDuration(file: File, signal: AbortSignal) {
  const audio = new Audio();
  const url = URL.createObjectURL(file);
  try {
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timeout);
        signal.removeEventListener('abort', done);
        audio.onloadedmetadata = audio.onerror = null;
        resolve();
      };
      const timeout = setTimeout(done, 1800);
      signal.addEventListener('abort', done, { once: true });
      audio.preload = 'metadata';
      audio.onloadedmetadata = audio.onerror = done;
      audio.src = url;
    });
    signal.throwIfAborted();
    if (Number.isFinite(audio.duration) && audio.duration > 0)
      checkLength(Math.round(audio.duration * 48_000), 1);
  } finally {
    audio.removeAttribute('src');
    audio.load();
    URL.revokeObjectURL(url);
  }
}

export async function decodeMedia(
  file: File,
  signal: AbortSignal,
  progress: Progress,
  sampleRate = 48_000,
): Promise<AudioBuffer> {
  signal.throwIfAborted();
  if (!file.size) throw new Error(tr('文件为空，请重新选择。'));
  if (file.size > 200 * 1024 * 1024) throw new Error(tr('文件不能超过 200 MB。'));
  if (typeof OfflineAudioContext === 'undefined')
    throw new Error(tr('浏览器不支持 Web Audio，请尝试新版浏览器。'));
  progress(0);
  signal.throwIfAborted();
  await inspectDuration(file, signal);
  signal.throwIfAborted();
  progress(0.08);
  const bytes = await file.arrayBuffer();
  signal.throwIfAborted();
  progress(0.2);
  let buffer: AudioBuffer;
  try {
    // An offline context decodes before any play gesture and never opens the audio device.
    buffer = await new OfflineAudioContext(1, 1, sampleRate).decodeAudioData(bytes);
  } catch {
    signal.throwIfAborted();
    if (!file.type.startsWith('video/') && !/\.(?:mp4|mov|m4v|m4a|webm)$/i.test(file.name))
      throw new Error(tr('无法解码该音频，请检查文件或尝试 WAV、MP3 格式。'));
    const { decodeTrack } = await import('./audioFiller.video');
    signal.throwIfAborted();
    buffer = await decodeTrack(file, signal, (fraction) => progress(0.2 + fraction * 0.78));
  }
  signal.throwIfAborted();
  checkLength(buffer.length, buffer.numberOfChannels);
  progress(1);
  return buffer;
}

function wavHeader(channels: number, rate: number, frames: number) {
  const header = new DataView(new ArrayBuffer(44));
  const size = channels * frames * 2;
  const ascii = (start: number, value: string) => {
    for (let i = 0; i < value.length; i++) header.setUint8(start + i, value.charCodeAt(i));
  };
  ascii(0, 'RIFF');
  header.setUint32(4, 36 + size, true);
  ascii(8, 'WAVEfmt ');
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true);
  header.setUint16(22, channels, true);
  header.setUint32(24, rate, true);
  header.setUint32(28, rate * channels * 2, true);
  header.setUint16(32, channels * 2, true);
  header.setUint16(34, 16, true);
  ascii(36, 'data');
  header.setUint32(40, size, true);
  return header.buffer;
}

async function wav(buffer: AudioBuffer, pad: number, signal: AbortSignal, progress: Progress) {
  const channels = buffer.numberOfChannels;
  const total = pad + buffer.length;
  const parts: BlobPart[] = [wavHeader(channels, buffer.sampleRate, total)];
  const planes = Array.from({ length: channels }, (_, index) => buffer.getChannelData(index));
  let started = performance.now();
  for (let frame = 0; frame < total; frame += block) {
    signal.throwIfAborted();
    const end = Math.min(total, frame + block);
    const pcm = new DataView(new ArrayBuffer((end - frame) * channels * 2));
    // ArrayBuffers start zeroed; encode only the source part of this block.
    for (let i = Math.max(pad, frame); i < end; i++) {
      for (let ch = 0; ch < channels; ch++) {
        const sample = Math.min(1, Math.max(-1, planes[ch][i - pad]));
        pcm.setInt16(
          ((i - frame) * channels + ch) * 2,
          sample * (sample < 0 ? 32768 : 32767),
          true,
        );
      }
    }
    parts.push(pcm.buffer);
    if (performance.now() - started >= 12) {
      progress(end / total);
      await new Promise((resolve) => setTimeout(resolve, 0));
      started = performance.now();
    }
  }
  signal.throwIfAborted();
  return new Blob(parts, { type: 'audio/wav' });
}

// Send one block at a time. Never transfer the original AudioBuffer or enqueue a whole song.
function ogg(
  buffer: AudioBuffer,
  pad: number,
  quality: number,
  signal: AbortSignal,
  progress: Progress,
) {
  const worker = new Worker(new URL('./audioFiller.worker.ts', import.meta.url), {
    type: 'module',
  });
  const error = new Error(tr('无法编码 OGG，请使用支持 WebAssembly 的浏览器，或导出 WAV。'));
  let sent = 0;
  const total = buffer.length + pad;
  let abort: () => void;
  return new Promise<Blob>((resolve, reject) => {
    abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
    worker.onerror = worker.onmessageerror = () => reject(error);
    worker.onmessage = ({ data }) => {
      if (signal.aborted) return;
      if (data instanceof Blob) return resolve(data);
      if (data !== 'ready') return reject(error);
      try {
        progress(sent / total);
        const length = Math.min(block, total - sent);
        const channels = Array.from({ length: buffer.numberOfChannels }, (_, index) => {
          const plane = new Float32Array(length);
          if (sent + length > pad)
            buffer.copyFromChannel(
              plane.subarray(Math.max(0, pad - sent)),
              index,
              Math.max(0, sent - pad),
            );
          return plane;
        });
        sent += length;
        worker.postMessage(
          { channels, done: sent === total },
          channels.map((ch) => ch.buffer),
        );
      } catch (err) {
        reject(err);
      }
    };
    worker.postMessage({
      sampleRate: buffer.sampleRate,
      channels: Math.min(buffer.numberOfChannels, 2),
      quality,
    });
  }).finally(() => {
    signal.removeEventListener('abort', abort);
    worker.terminate();
  });
}

export async function exportAudio(
  buffer: AudioBuffer,
  seconds: number,
  format: AudioFormat,
  quality: number,
  signal: AbortSignal,
  progress: Progress,
): Promise<Blob> {
  signal.throwIfAborted();
  if (!Number.isFinite(seconds) || seconds < 0 || seconds > 600)
    throw new Error(tr('补白时长须在 0 到 600 秒之间。'));
  if (format === 'ogg' && (!Number.isFinite(quality) || quality < 0 || quality > 1))
    throw new Error(tr('OGG 音质无效。'));
  const pad = Math.round(seconds * buffer.sampleRate);
  checkLength(pad + buffer.length, buffer.numberOfChannels);
  progress(0);
  signal.throwIfAborted();
  const blob =
    format === 'wav'
      ? await wav(buffer, pad, signal, progress)
      : await ogg(buffer, pad, quality, signal, progress);
  signal.throwIfAborted();
  progress(1);
  return blob;
}
