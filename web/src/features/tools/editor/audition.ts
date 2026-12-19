// SPDX-License-Identifier: AGPL-3.0-only
import { gridClock } from '../engine/timing';
import type { EditorChart, Note, Point } from './model';

// Index once per chart revision. Preview tones are synthesized locally, not bundled game assets.
export function soundIndex(chart: EditorChart) {
  const clock = gridClock(chart.bpms, chart.metadata.offset_ms);
  const sounds: { at: number; pitch: number; gain: number; flick: boolean }[] = [];
  const volumes = chart.se_volumes ?? [];
  function insert(p: Point, weight = 1) {
    let lo = 0,
      hi = volumes.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (volumes[mid].tick <= p.tick) lo = mid + 1;
      else hi = mid;
    }
    const gain = weight * Math.min(1, Math.max(0, volumes[lo - 1]?.volume ?? 1));
    if (!gain) return;
    const flick = p.flick !== 'none';
    const pitch = (flick ? 970 : p.friction ? 510 : 710) * (p.critical ? 1.48 : 1);
    sounds.push({ at: clock.seconds(p.tick), pitch, gain, flick });
  }
  for (const n of chart.notes) {
    if (n.type !== 'hold') {
      insert(n);
      continue;
    }
    if (n.start_type === 'guide') continue;
    if (n.start_type === 'normal') insert(n);
    if (n.end.type === 'normal') insert(n.end, 0.85);
    for (const step of n.steps) if (step.type !== 'hidden') insert(step, 0.45);
  }
  sounds.sort((a, b) => a.at - b.at);
  return (from: number, until: number) => {
    let lo = 0,
      hi = sounds.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (sounds[mid].at < from) lo = mid + 1;
      else hi = mid;
    }
    let end = lo;
    while (end < sounds.length && sounds[end].at < until && end - lo < 32) end++;
    return sounds.slice(lo, end);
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
