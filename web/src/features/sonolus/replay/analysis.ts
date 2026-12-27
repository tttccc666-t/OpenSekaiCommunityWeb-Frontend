// SPDX-License-Identifier: AGPL-3.0-only
import type { ReplayLevel } from './level';
import type { Hit } from './judgments';

const kinds = ['单点', '滑键', '描点', '长按起点', '尾判', '中继', '隐藏中继'] as const;
export function noteKind(type: string, hidden: boolean) {
  if (hidden) return '隐藏中继';
  if (type.includes('Head')) return '长按起点';
  if (type.includes('Tail')) return '尾判';
  if (type.includes('Tick')) return '中继';
  if (type.includes('Flick')) return '滑键';
  if (type.includes('Trace')) return '描点';
  return '单点';
}

const severity = [3, 0, 1, 2] as const;
const counts = () => [0, 0, 0, 0] as [number, number, number, number];
type Phrase = { start: number; end: number; counts: ReturnType<typeof counts> };

function timing(samples: number[]) {
  if (!samples.length) return null;
  const bins = Array<number>(7).fill(0);
  let early = 0,
    late = 0,
    sum = 0;
  for (const value of samples) {
    const abs = Math.abs(value);
    const band = abs <= 10 ? 0 : abs <= 30 ? 1 : abs <= 50 ? 2 : 3;
    bins[3 + Math.sign(value) * band]++;
    if (value < 0) early++;
    if (value > 0) late++;
    sum += value;
  }
  const n = samples.length;
  samples.sort((a, b) => a - b);
  const median = (samples[Math.floor((n - 1) / 2)] + samples[Math.floor(n / 2)]) / 2;
  const p90 = samples.map(Math.abs).sort((a, b) => a - b)[Math.ceil(0.9 * n) - 1];
  return {
    early,
    late,
    avg: Math.round(sum / n),
    median,
    p90,
    bins,
    peak: Math.max(...bins),
    total: n,
  };
}

// Build once per replay, never per frame. Rank ten-second windows by combo
// breaks, then MISS count, then GREAT. Keep simultaneous notes together.
export function analyzeReplay({
  hits,
  level,
  duration,
}: {
  hits: Hit[];
  level: Pick<ReplayLevel, 'events'>;
  duration: number;
}) {
  const grouped = kinds.map((kind) => ({
    kind,
    counts: counts(),
    total: 0,
    worst: undefined as Hit | undefined,
  }));
  const byKind = new Map(grouped.map((g) => [g.kind, g]));
  const phrases = new Map<number, Phrase>();
  const samples: number[] = [];
  for (const hit of hits) {
    const { result, delta } = hit;
    if (result && !hit.hidden && delta != null && Number.isFinite(delta)) samples.push(delta);

    const kind = noteKind(level.events.get(hit.entity)?.type ?? '', hit.hidden);
    const row = byKind.get(kind)!;
    row.total++;
    row.counts[result]++;
    if (result === 1) continue;
    if (!row.worst || severity[result] > severity[row.worst.result]) row.worst = hit;

    const start = Math.floor(Math.max(0, hit.time) / 10) * 10;
    let phrase = phrases.get(start);
    if (!phrase) {
      phrase = { start, end: Math.min(start + 10, duration), counts: counts() };
      phrases.set(start, phrase);
    }
    phrase.counts[result]++;
  }
  const practice = [...phrases.values()]
    .sort((a, b) => {
      const x = a.counts,
        y = b.counts;
      return y[0] + y[3] - (x[0] + x[3]) || y[0] - x[0] || y[2] - x[2] || a.start - b.start;
    })
    .slice(0, 3)
    .map((p) => ({ ...p, from: Math.max(0, p.start - 1), to: Math.min(duration, p.end + 0.5) }));
  return { rows: grouped.filter((row) => row.total), timing: timing(samples), practice };
}
export type ReplayAnalysis = ReturnType<typeof analyzeReplay>;
