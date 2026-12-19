// SPDX-License-Identifier: AGPL-3.0-only
import { blankChart, readChart, writeMaker, writeSus, type Chart } from '../engine/timing';
import { readMmws, writeMmws } from '../engine/mmws';
import { asEditorChart, makeNote, type EditorChart, type Note } from './model';

export type Project = { chart: Chart; audio: AudioBuffer | null; name: string };

export function example(): Project {
  const chart = asEditorChart(blankChart('Pulse'));
  for (let bar = 0; bar < 12; bar++) {
    const t = bar * 1920;
    const notes: Note[] = [
      makeNote('hold', t + 120, 4, 2, t + 840, 0),
      makeNote('tap', t + 360, 10, 2),
      makeNote('tap', t + 720, 6, 2),
      makeNote('flick', t + 1200, 8, 2),
      makeNote('tap', t + 1560, 2, 2),
      { ...makeNote('tap', t + 1800, 6, 2), critical: true },
    ];
    if (bar % 2)
      notes.forEach((n) => {
        n.lane = 10 - n.lane;
        if (n.type === 'hold') n.end.lane = 10 - n.end.lane;
      });
    chart.notes.push(...notes);
  }
  const rate = 24000;
  const audio = new AudioBuffer({ sampleRate: rate, numberOfChannels: 1, length: rate * 24 });
  const data = audio.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const t = i / rate,
      beat = t % 0.5,
      x = t % 0.25;
    const f = [220, 261.63, 329.63, 392, 440, 392, 329.63, 261.63][Math.floor(t * 2) % 8];
    data[i] =
      0.42 * Math.exp(-beat * 22) * Math.sin(beat * (650 - 500 * beat)) +
      Math.min(1, x * 240) *
        Math.exp(-x * 14) *
        Math.sin(2 * Math.PI * x * f * (beat >= 0.25 ? 2 : 1)) *
        0.16;
  }
  return { chart, audio, name: 'Pulse.wav' };
}

export async function openChart(file: File) {
  const chart = /\.(?:unch)?mmws$/i.test(file.name)
    ? await readMmws(file)
    : (await readChart(file)).chart;
  return asEditorChart(chart);
}

export const formats = {
  'pjsk.json': '工程 JSON · 保留编辑数据',
  mmws: 'MMWS · 桌面制谱器',
  sus: 'SUS · 交换谱面',
  json: 'Maker JSON · 不含音频偏移',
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
