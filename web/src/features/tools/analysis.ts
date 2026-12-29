import { tr } from '../../i18n';
import { chartPoints, gridClock, type Attack, type Chart, type Tempo } from './engine/timing';

export interface Analysis {
  attacks: Attack[];
  tempo?: { events: (Tempo & { review: boolean })[]; offset: number; downbeatReview?: boolean };
  fit?: { offset: number; matched: number; tested: number; median_abs_ms: number };
}

const stages: Record<string, [string, number, number]> = {
  onsets: [tr('提取起音'), 0.05, 0.6],
  tempo: [tr('估算 BPM'), 0.65, 0.27],
  grid: [tr('校准拍线'), 0.92, 0.08],
  match: [tr('匹配谱面'), 0.65, 0.15],
  offset: [tr('校准偏移'), 0.8, 0.2],
};

export async function analyze(
  buffer: AudioBuffer,
  chart: Chart,
  leading: number,
  kind: string,
  manual: boolean,
  signal: AbortSignal,
  update: (label: string, fraction: number) => void,
  fixedBpm: number | null = null,
  onsetsOnly = false,
): Promise<Analysis> {
  const stride = Math.max(1, Math.round(buffer.sampleRate / 16000));
  const count = Math.ceil(buffer.length / stride);
  const channels = Array.from(
    { length: Math.min(2, buffer.numberOfChannels) },
    () => new Float32Array(count),
  );
  // Transfer only downsampled copies: the original is used by playback and export.
  for (const [index, channel] of channels.entries()) {
    const original = buffer.getChannelData(index);
    for (let i = 0; i < count; i++) {
      if (i % 524288 === 0) {
        update(tr('准备音频'), (0.05 * (index + i / count)) / channels.length);
        await new Promise((resolve) => setTimeout(resolve, 0));
        signal.throwIfAborted();
      }
      const end = Math.min(original.length, (i + 1) * stride);
      let value = 0;
      for (let n = i * stride; n < end; n++) value += original[n];
      channel[i] = value / (end - i * stride);
    }
  }
  const offset = chart.metadata.offset_ms,
    clock = gridClock(chart.bpms, offset);
  const reference =
    !onsetsOnly && chart.notes.length
      ? {
          offset,
          ppq: 480,
          leading,
          unknown: kind === 'Maker JSON' && offset === 0,
          manual,
          points: chartPoints(chart).map((t) => [t, clock.seconds(t)]),
        }
      : null;
  const worker = new Worker(new URL('./engine/analysis.worker.js', import.meta.url), {
    type: 'module',
  });
  let cancel: () => void;
  try {
    return await new Promise<Analysis>((resolve, reject) => {
      cancel = () => reject(signal.reason);
      signal.addEventListener('abort', cancel, { once: true });
      worker.onmessage = ({ data }) => {
        if (data.error) return reject(new Error(data.error));
        if (!data.stage) return resolve(data);
        const [label, start, portion] = stages[data.stage] ?? [tr('分析节奏'), 0, 1];
        update(label, start + data.fraction * portion);
      };
      worker.onerror = worker.onmessageerror = () =>
        reject(new Error(tr('浏览器未能完成分析，可以手动跟拍。')));
      worker.postMessage(
        {
          channels,
          onsetsOnly,
          sampleRate: buffer.sampleRate / stride,
          duration: buffer.duration,
          reference,
          openingMeter: chart.meters[0],
          fixedBpm: reference ? null : fixedBpm,
        },
        channels.map((c) => c.buffer),
      );
    });
  } finally {
    worker.terminate();
    signal.removeEventListener('abort', cancel!);
  }
}

export function timecode(seconds: number, precise = false) {
  const ms = Math.round(seconds * 1000);
  const pair = (n: number) => String(n).padStart(2, '0');
  return (
    pair(Math.floor(ms / 60000)) +
    ':' +
    pair(Math.floor(ms / 1000) % 60) +
    (precise ? '.' + String(ms % 1000).padStart(3, '0') : '')
  );
}
export function tapBpm(times: number[]) {
  if (times.length < 4) return;
  const intervals = times
    .slice(1)
    .map((t, i) => t - times[i])
    .sort((a, b) => a - b);
  return Math.round(600000 / intervals[Math.floor(intervals.length / 2)]) / 10;
}
