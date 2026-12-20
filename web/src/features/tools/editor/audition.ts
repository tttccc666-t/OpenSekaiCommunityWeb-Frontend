// SPDX-License-Identifier: AGPL-3.0-only
import { gridClock } from '../engine/timing';
import type { EditorChart, Note, Point } from './model';
import { holdShape } from './roll';

export type HitKind = 'tap' | 'flick' | 'hold' | 'release' | 'step' | 'trace';
export interface HitCue {
  at: number;
  point: Point;
  projected?: Point;
  kind: HitKind;
  gain: number;
  flick: boolean;
}

// Editing and playback use exactly the same judgement points. In particular
// a guide and a hidden end are geometry, not a sound or flash.
function noteHits(
  n: Note,
  add: (p: Point, kind: HitKind, weight: number, projected?: Point) => void,
) {
  if (n.type !== 'hold') {
    add(n, 'tap', 1);
    return;
  }
  if (n.start_type === 'guide') return;
  if (n.start_type === 'normal') add(n, 'hold', 1);
  if (n.end.type === 'normal') add(n.end, 'release', 0.85);
  for (const [i, step] of n.steps.entries())
    if (step.type !== 'hidden')
      add(step, 'step', 0.45, step.type === 'skip' ? holdShape(n).points[i + 1] : undefined);
}

function cue(
  chart: EditorChart,
  p: Point,
  base: HitKind,
  weight: number,
  at: number,
  projected?: Point,
): HitCue {
  const volumes = chart.se_volumes ?? [];
  let lo = 0,
    hi = volumes.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (volumes[mid].tick <= p.tick) lo = mid + 1;
    else hi = mid;
  }
  const gain = weight * Math.min(1, Math.max(0, volumes[lo - 1]?.volume ?? 1));
  const flick = p.flick !== 'none';
  const kind = flick ? 'flick' : p.friction ? 'trace' : base;
  return { at, point: p, kind, gain, flick, projected };
}

// Do not rebuild the entire index on each tap or play both ends of a new hold.
export function editHit(chart: EditorChart, note: Note, point: Point) {
  let hit: HitCue | undefined;
  noteHits(note, (p, kind, weight, projected) => {
    if (p === point) hit = cue(chart, p, kind, weight, 0, projected);
  });
  return hit;
}

// Index once per chart revision. Preview tones are synthesized locally, not bundled game assets.
export function soundIndex(chart: EditorChart) {
  const clock = gridClock(chart.bpms, chart.metadata.offset_ms);
  const sounds: HitCue[] = [];
  function insert(p: Point, base: HitKind, weight: number, projected?: Point) {
    sounds.push(cue(chart, p, base, weight, clock.seconds(p.tick), projected));
  }
  for (const n of chart.notes) noteHits(n, insert);
  sounds.sort((a, b) => a.at - b.at);
  return (from: number, until: number, includeMuted = false) => {
    let lo = 0,
      hi = sounds.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (sounds[mid].at < from) lo = mid + 1;
      else hi = mid;
    }
    let end = lo;
    while (end < sounds.length && sounds[end].at < until && end - lo < 32) end++;
    const slice = sounds.slice(lo, end);
    return includeMuted ? slice : slice.filter((hit) => hit.gain > 0);
  };
}

// Sweep simultaneous holds into a bounded pair of sustained voices. An
// overlapping chord never multiplies the output level. Binary search makes
// resuming or seeking into the middle of a slide independent of earlier hits.
export function sustainIndex(chart: EditorChart) {
  const clock = gridClock(chart.bpms, chart.metadata.offset_ms);
  const changes: { tick: number; normal: number; gold: number; volume?: number }[] = [];
  for (const n of chart.notes) {
    if (n.type !== 'hold' || n.start_type !== 'normal') continue;
    const gold = Number(n.critical);
    changes.push(
      { tick: n.tick, normal: 1 - gold, gold },
      { tick: n.end.tick, normal: gold - 1, gold: -gold },
    );
  }
  if (changes.length)
    for (const se of chart.se_volumes ?? [])
      changes.push({ tick: se.tick, normal: 0, gold: 0, volume: se.volume });
  changes.sort((a, b) => a.tick - b.tick);
  let normal = 0,
    gold = 0,
    volume = 1;
  const levels = changes.map((c) => {
    normal += c.normal;
    gold += c.gold;
    if (c.volume !== undefined) volume = Math.min(1, Math.max(0, c.volume));
    return { at: clock.seconds(c.tick), normal: normal ? volume : 0, gold: gold ? volume : 0 };
  });
  return (at: number) => {
    let lo = 0,
      hi = levels.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (levels[mid].at <= at) lo = mid + 1;
      else hi = mid;
    }
    return levels[lo - 1];
  };
}

export function selectionRange(chart: EditorChart, selection: Note[], duration: number) {
  if (!selection.length || !duration) return;
  const clock = gridClock(chart.bpms, chart.metadata.offset_ms);
  const first = selection.reduce((t, n) => Math.min(t, n.tick), Infinity);
  const last = selection.reduce((t, n) => Math.max(t, n.type === 'hold' ? n.end.tick : n.tick), 0);
  const start = Math.max(0, clock.seconds(first) - 0.4);
  const end = Math.min(duration, clock.seconds(last) + 0.45);
  return end - start > 0.1 ? { start, end } : undefined;
}

// Integrate speed over song time. Beats and key positions must follow the same
// map, without bending the actual audio clock or changing hit times.
export function scrollMap(chart: EditorChart) {
  const clock = gridClock(chart.bpms, chart.metadata.offset_ms);
  const nodes: { at: number; speed: number; value: number; peak: number }[] = [];
  for (const row of chart.hi_speeds ?? []) {
    const at = clock.seconds(row.tick);
    const prev = nodes.at(-1);
    const value = prev ? prev.value + (at - prev.at) * prev.speed : at;
    nodes.push({ at, value, speed: row.speed, peak: Math.max(value, prev?.peak ?? -Infinity) });
  }
  function lower(column: 'at' | 'peak', value: number) {
    let low = 0,
      high = nodes.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (nodes[mid][column] < value) low = mid + 1;
      else high = mid;
    }
    return low;
  }
  function scroll(time: number) {
    const i = lower('at', time);
    if (!i) return time;
    const n = nodes[i - 1];
    return n.value + (time - n.at) * n.speed;
  }
  function first(distance: number) {
    const i = lower('peak', distance);
    if (!i) return distance;
    const n = nodes[i - 1];
    return n.speed > 0 ? n.at + (distance - n.value) / n.speed : n.at;
  }
  return { scroll, first };
}
