import { tr } from '../../../i18n';
// SPDX-License-Identifier: AGPL-3.0-only
import { blankChart, readChart, writeMaker, writeSus, type Chart } from '../engine/timing';
import { readMmws, writeMmws } from '../engine/mmws';
import { asEditorChart, type EditorChart } from './model';

export type Project = { chart: Chart; audio: AudioBuffer | null; name: string };

export function emptyProject(): Project {
  return { chart: blankChart(), audio: null, name: '' };
}

// A timing preview can be a note-free analysis copy. Never import its notes,
// metadata or other events into the active document.
export function timingChange(source: EditorChart, preview: Chart, offsetOnly: boolean) {
  const bpms = offsetOnly ? source.bpms : preview.bpms;
  const offset = preview.metadata.offset_ms;
  if (
    offset === source.metadata.offset_ms &&
    bpms.length === source.bpms.length &&
    bpms.every((row, i) => row.tick === source.bpms[i].tick && row.bpm === source.bpms[i].bpm)
  )
    return null;
  return { ...source, bpms, metadata: { ...source.metadata, offset_ms: offset } };
}

export async function openChart(file: File) {
  const chart = /\.(?:unch)?mmws$/i.test(file.name)
    ? await readMmws(file)
    : (await readChart(file)).chart;
  return asEditorChart(chart);
}

export const formats = {
  'pjsk.json': tr('工程 JSON · 保留编辑数据'),
  get mmws() {
    return tr('MMWS · 桌面制谱器');
  },
  get sus() {
    return tr('SUS · 交换谱面');
  },
  get json() {
    return tr('Maker JSON · 不含音频偏移');
  },
};
export type Format = keyof typeof formats;
export function serialize(chart: EditorChart, format: Format) {
  if (format === 'mmws') return new Blob([writeMmws(chart)], { type: 'application/octet-stream' });
  if (format === 'sus') return new Blob([writeSus(chart)], { type: 'text/plain' });
  return new Blob(
    [format === 'json' ? writeMaker(chart) : JSON.stringify({ ...chart, version: 1 })],
    { type: 'application/json' },
  );
}

// Sample across the track once on import, never in the playback loop.
export function waveform(audio: AudioBuffer | null) {
  if (!audio) return '';
  const channels = Array.from({ length: Math.min(2, audio.numberOfChannels) }, (_, i) =>
    audio.getChannelData(i),
  );
  const peaks = Array.from({ length: 240 }, (_, i) => {
    // A peak-only envelope turns mastered audio into a solid bar. Use RMS across channels.
    const start = Math.floor((i * audio.length) / 240),
      end = Math.floor(((i + 1) * audio.length) / 240);
    let sum = 0,
      count = 0;
    const stride = Math.max(1, Math.floor((end - start) / 2048));
    for (const samples of channels) {
      for (let j = start; j < end; j += stride) {
        sum += samples[j] * samples[j];
        count++;
      }
    }
    return Math.sqrt(sum / Math.max(1, count));
  });
  const scale = 16 / Math.max(0.001, ...peaks);
  return peaks
    .map((a, i) => 'M' + (i * 3 + 1) + ' ' + (20 - 1 - a * scale) + 'V' + (21 + a * scale))
    .join('');
}
