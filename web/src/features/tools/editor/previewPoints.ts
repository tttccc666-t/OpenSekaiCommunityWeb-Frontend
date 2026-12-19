// SPDX-License-Identifier: AGPL-3.0-only
// ChartMaker f139c0f: ScoreStats::calculateComboEvents and PreviewData::calculateDrawData.
// This is the editor's automatic display (team 300000, level 26), not a user result.
import type { EditorChart } from './model';
import type { Key } from './previewScore';

const levels = [
  [0, 0, 'd'],
  [22100, 746, 'c'],
  [442000, 990, 'b'],
  [928200, 1234, 'a'],
  [1149200, 1478, 's'],
  [1286100, 1650, 's'],
] as const;
export function scoreGauge(value: number) {
  let i = 0;
  while (i < levels.length - 2 && value >= levels[i + 1][0]) i++;
  const [from, left, rank] = levels[i],
    [to, right] = levels[i + 1];
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return { score: Math.round(value), rank, bar: (left + (right - left) * t) / 1650 };
}
const weight = ({ p, relay }: Key) =>
  (relay || p.friction || p.flick !== 'none' ? 0.1 : 1) * (p.critical ? 2 : 1);
const f = Math.fround;
// Above 1000 combo the multiplier has reached its cap. Merge only the
// first 1000 half-beats with the first 1000 keys, then keep a prefix of
// the difference from that cap. Runtime and storage never scale with ticks.
function initialPenalty(keys: Key[], chart: EditorChart) {
  const events = keys.slice(0, 1000).map((k) => ({ tick: k.p.tick, weight: weight(k) }));
  const holds = chart.notes
    .flatMap((n) =>
      n.type === 'hold' && n.start_type !== 'guide' && n.end.type !== 'guide'
        ? [
            {
              start: (Math.floor(n.tick / 240) + 1) * 240,
              end: n.end.tick,
              weight: n.critical ? 0.2 : 0.1,
            },
          ]
        : [],
    )
    .filter((n) => n.start < n.end)
    .sort((a, b) => a.start - b.start);
  let tick = 0,
    next = 0,
    remaining = 1000;
  let active: typeof holds = [];
  while (remaining && (active.length || next < holds.length)) {
    if (!active.length) tick = holds[next].start;
    while (next < holds.length && holds[next].start <= tick) active.push(holds[next++]);
    for (const n of active) {
      events.push({ tick, weight: n.weight });
      if (!--remaining) break;
    }
    tick += 240;
    active = active.filter((n) => tick < n.end);
  }
  events.sort((a, b) => a.tick - b.tick);
  const penalty = [0];
  for (let i = 0; i < 1000; i++)
    penalty.push(penalty[i] + (10 - Math.floor(i / 100)) * 0.01 * events[i].weight);
  return penalty;
}
export function pointsTrack(keys: Key[], chart: EditorChart, count: number) {
  // A hand-edited file can span billions of ticks. Do not expand arbitrarily
  // long holds for the score bar; use the compact event index for these.
  if (count > 200000) {
    const penalty = initialPenalty(keys, chart);
    const factors = new Float64Array(keys.length + 1);
    for (let i = 0; i < keys.length; i++) factors[i + 1] = factors[i] + weight(keys[i]);
    return (played: number, combo: number, sustainWeight: number, totalSustainWeight: number) => {
      const total = Math.max(1, factors[keys.length] + totalSustainWeight);
      const scaled = (factors[played] + sustainWeight) * 1.1 - penalty[Math.min(1000, combo)];
      return scoreGauge((300000 * 4 * 1.105 * scaled) / total);
    };
  }
  const events = keys.map((k) => ({ tick: k.p.tick, weight: f(weight(k)) }));
  for (const n of chart.notes) {
    if (n.type !== 'hold' || n.start_type === 'guide' || n.end.type === 'guide') continue;
    for (let tick = (Math.floor(n.tick / 240) + 1) * 240; tick < n.end.tick; tick += 240) {
      events.push({ tick, weight: f(n.critical ? 0.2 : 0.1) });
    }
  }
  events.sort((a, b) => a.tick - b.tick);
  let sum = 0;
  for (const event of events) sum = f(sum + event.weight);
  const base = f(300000 / Math.max(1, sum)) * 4;
  const points = new Float32Array(events.length + 1);
  let factor = 1;
  events.forEach((event, i) => {
    if (i && i % 100 === 0) factor = Math.min(f(1.1), f(factor + f(0.01)));
    const amount = f(f(f(base * event.weight) * f(1.105)) * factor);
    points[i + 1] = points[i] + amount;
  });
  return (_played: number, combo: number) => scoreGauge(points[combo] ?? 0);
}
