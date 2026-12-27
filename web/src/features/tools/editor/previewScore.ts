import { tr } from '../../../i18n';
// SPDX-License-Identifier: AGPL-3.0-only
// Projection and combo semantics: ChartMaker PreviewEngine and ScoreStats.
// The song clock (seconds), chart clock (480 PPQ), and scrolling distance are
// independent. Only the last one follows hi-speed events.
import { gridClock, meterGrid } from '../engine/timing';
import { pointsTrack } from './previewPoints';
import { scrollMap } from './audition';
import { bend } from './roll';
export { bend };
import { isGuide, type EditorChart, type Point } from './model';

const HALF_BEAT = 240;
const EPSILON = 1e-8;
export const hitDuration = 0.24;
// The longest impact lasts 0.03s before emission and 0.57s afterwards.
// Keep this window independent of the PERFECT label's much shorter pop.
export const effectDuration = 0.6;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (n: number, min = 0, max = 1) => Math.max(min, Math.min(n, max));

export const visibleDuration = (speed: number) =>
  0.35 + 3.65 * ((12 - clamp(speed, 1, 12)) / 11) ** 1.31;
export const approach = (distance: number) => 1.06 ** (-45 * distance);

export type TimedPoint = Point & { at: number; position: number; duration: number };
export type Key = { p: TimedPoint; hold: boolean; relay: boolean; authored?: Point };
export type Trail = {
  a: TimedPoint;
  b: TimedPoint;
  head: TimedPoint;
  guide: boolean;
  normal: boolean;
  index: number;
  segments: number;
};
type Link = { p: TimedPoint; left: number; right: number; mismatch: boolean };

function upperBound<T>(rows: T[], n: number, get: (r: T) => number) {
  let lo = 0,
    hi = rows.length;
  while (lo < hi) {
    const i = (lo + hi) >>> 1;
    if (get(rows[i]) <= n) lo = i + 1;
    else hi = i;
  }
  return lo;
}

// Each hold contributes a combo on the 240-tick lattice strictly between
// its endpoints. Use two slope changes per hold, never expand long sustains.
function sustainCounts(chart: EditorChart, criticalOnly = false) {
  const changes = new Map<number, number>();
  for (const note of chart.notes) {
    if (note.type !== 'hold' || isGuide(note)) continue;
    if (criticalOnly && !note.critical) continue;
    const start = Math.floor(note.tick / HALF_BEAT) + 1;
    const end = Math.ceil(note.end.tick / HALF_BEAT);
    if (start >= end) continue;
    changes.set(start, (changes.get(start) ?? 0) + 1);
    changes.set(end, (changes.get(end) ?? 0) - 1);
  }
  let previous = 0,
    count = 0,
    slope = 0,
    last = -Infinity;
  const ranges = [...changes.entries()]
    .sort(([a], [b]) => a - b)
    .map(([index, delta]) => {
      count += (index - previous) * slope;
      if (slope) last = index - 1;
      slope += delta;
      previous = index;
      return { index, count, slope, last };
    });
  return (tick: number) => {
    const n = Math.floor((tick + EPSILON) / HALF_BEAT);
    const row = ranges[upperBound(ranges, n, (r) => r.index) - 1];
    if (!row) return { count: 0, tick: -Infinity };
    return {
      count: row.count + (n - row.index + 1) * row.slope,
      tick: (row.slope ? n : row.last) * HALF_BEAT,
    };
  };
}

// Query by scroll coordinate, not song position. This also works while
// travelling backwards or holding a zero-speed section.
function windowIndex<T>(items: T[], bounds: (v: T) => [number, number]) {
  const rows = items
    .map((value) => {
      const [start, end] = bounds(value);
      return { start, end, value };
    })
    .sort((a, b) => a.start - b.start);
  let last = -Infinity;
  const ends = rows.map((r) => (last = Math.max(last, r.end)));
  return (pos: number, visit: (value: T) => void) => {
    const begin = upperBound(ends, pos - EPSILON, (v) => v);
    for (let i = begin; i < rows.length && rows[i].start <= pos + EPSILON; i++) {
      if (rows[i].end + EPSILON >= pos) visit(rows[i].value);
    }
  };
}

// Move within the current meter. Truncated final grid cells end at the
// next bar line, not a rounded location in the following bar.
export function stepTick(
  meter: ReturnType<typeof meterGrid>,
  tick: number,
  step: number,
  direction: number,
) {
  const t = Math.max(0, tick);
  const bar = meter.atTick(Math.floor(t + EPSILON));
  const base = Math.floor(t + EPSILON) - bar.offset;
  const before = base + Math.floor((t - base + EPSILON) / step) * step;
  if (direction > 0) return Math.min(base + bar.length, before + step);
  if (t > before + EPSILON) return before;
  if (before > base || !base) return Math.max(0, before - step);
  const previous = meter.atTick(base - 1);
  return base - 1 - (previous.offset % step);
}

export function previewScore(chart: EditorChart, speed: number) {
  const clock = gridClock(chart.bpms, chart.metadata.offset_ms);
  const meter = meterGrid(chart.meters);
  const map = scrollMap(chart);
  const travel = visibleDuration(speed);
  const sustains = sustainCounts(chart);
  const keys: Key[] = [],
    trails: Trail[] = [];
  const together = new Map<number, Link>();
  function timed(p: Point, ratio: number): TimedPoint {
    const at = clock.seconds(p.tick);
    const position = map.scroll(at);
    return { ...p, speed: ratio, at, position, duration: travel / Math.abs(ratio) };
  }
  function key(p: TimedPoint, hold: boolean, relay = false, authored?: Point) {
    keys.push({ p, hold, relay, authored });
    if (relay) return;
    const center = p.lane + p.width / 2;
    const link = together.get(p.tick);
    if (!link) together.set(p.tick, { p, left: center, right: center, mismatch: false });
    else {
      link.left = Math.min(link.left, center);
      link.right = Math.max(link.right, center);
      if (Math.abs(link.p.speed - p.speed) > 0.0001) link.mismatch = true;
    }
  }
  for (const n of chart.notes) {
    const head = timed(n, n.speed);
    if (n.type !== 'hold') {
      key(head, false);
      continue;
    }
    const guide = isGuide(n);
    const normal = n.start_type === 'normal' && !guide;
    if (normal) key(head, true);
    const skipped: Point[] = [];
    let a = head;
    // Only curve anchors consume a slice of the Guide's continuous fade.
    const steps = guide ? n.steps.filter((p) => p.type !== 'skip') : n.steps;
    const parts = [...steps, n.end];
    for (const [index, step] of parts.entries()) {
      if (step.type === 'skip') {
        if (!guide) skipped.push(step);
        continue;
      }
      const b = timed(step, n.speed);
      trails.push({ a, b, head, guide, normal, index, segments: parts.length });
      for (const mid of skipped) {
        const p = timed(mid, n.speed);
        const t =
          b.position !== a.position
            ? (p.position - a.position) / (b.position - a.position)
            : (p.at - a.at) / (b.at - a.at || 1);
        key({ ...p, ...bend(a, b, clamp(t)) }, true, true, mid);
      }
      skipped.length = 0;
      if (!guide && step.type === 'normal') key(b, true, step !== n.end);
      a = b;
    }
  }
  keys.sort((a, b) => a.p.at - b.p.at);
  const maxTicks = chart.notes.reduce(
    (max, n) => Math.max(max, n.type === 'hold' ? n.end.tick : n.tick),
    1,
  );
  const holds = sustains(maxTicks).count;
  const comboCount = holds + keys.length;
  const critical = comboCount > 200000 ? sustainCounts(chart, true) : undefined;
  const totalWeight = (holds + (critical?.(maxTicks).count ?? 0)) / 10;
  const gauge = pointsTrack(keys, chart, comboCount);
  const origin = clock.seconds(0);
  const scrollRatio = Math.min(1, travel / (clock.seconds(maxTicks) - origin));
  const links = [...together.values()].filter((l) => l.left !== l.right && !l.mismatch);
  const keyBounds = ({ p }: { p: TimedPoint }): [number, number] => [
    p.position - p.duration,
    p.position,
  ];
  const visibleKeys = windowIndex(keys, keyBounds);
  const visibleLinks = windowIndex(links, keyBounds);
  const visibleTrails = windowIndex(trails, ({ a, b }) => [
    Math.min(a.position, b.position) - a.duration,
    Math.max(a.position, b.position),
  ]);

  // A reversed scroll section can carry the playhead past *both* ends
  // of a sustained note. Its anchor must stay under the finger.
  const activeTrails = chart.hi_speeds?.some((r) => r.speed < 0)
    ? windowIndex(trails, (t) => [t.a.at, t.b.at])
    : undefined;
  const timeOf = (k: Key) => k.p.at;
  function at(time: number) {
    const pos = map.scroll(time);
    // gridClock rounds for editing. A point half a tick ahead must not
    // advance the HUD, tempo, or the hold combo before the key reaches it.
    const nearest = clock.tick(time);
    const tick = clock.seconds(nearest) > time + EPSILON ? nearest - 1 : nearest;
    const played = upperBound(keys, time + EPSILON, timeOf);
    const lastKey = keys[played - 1]?.p.at ?? -Infinity;
    const sustain = sustains(tick);
    const last = Math.max(lastKey, clock.seconds(sustain.tick));
    const bar = meter.atTick(Math.max(0, Math.floor(tick + EPSILON)));
    const label =
      tick < -EPSILON
        ? tr('前奏')
        : tr('第') +
          ' ' +
          (bar.measure + 1) +
          ' ' +
          tr('小节 · 第') +
          ' ' +
          (Math.floor(bar.offset / bar.beatLength) + 1) +
          ' ' +
          tr('拍');
    const upcoming: Key[] = [],
      paths: Trail[] = [],
      chords: Link[] = [];
    visibleKeys(pos, (k) => {
      if (k.p.at + EPSILON >= time) upcoming.push(k);
    });
    visibleLinks(pos, (k) => {
      if (k.p.at + EPSILON >= time) chords.push(k);
    });
    visibleTrails(pos, (t) => {
      if (t.b.at + EPSILON >= time) paths.push(t);
    });
    activeTrails?.(time, (t) => {
      if (
        pos > Math.max(t.a.position, t.b.position) + EPSILON ||
        pos < Math.min(t.a.position, t.b.position) - t.a.duration - EPSILON
      )
        paths.push(t);
    });
    const distance = (p: TimedPoint) => clamp((p.position - pos) / p.duration);
    // Distant notes first so the imminent hit is never occluded.
    upcoming.sort((a, b) => distance(b.p) - distance(a.p));
    const recent = keys.slice(upperBound(keys, time - hitDuration, timeOf), played);
    const effects = keys.slice(upperBound(keys, time - effectDuration, timeOf), played);
    const current = <T extends { tick: number }>(rows: T[] | undefined) =>
      rows?.[upperBound(rows, tick + EPSILON, (r) => r.tick) - 1];
    const signature =
      chart.meters[Math.max(0, upperBound(chart.meters, bar.measure, (m) => m.measure) - 1)];
    const combo = played + sustain.count;
    return {
      gauge: gauge(
        played,
        combo,
        (sustain.count + (critical?.(tick).count ?? 0)) / 10,
        totalWeight,
      ),
      meter: signature.numerator + '/' + signature.denominator,
      bpm: current(chart.bpms)?.bpm ?? chart.bpms[0].bpm,
      hiSpeed: current(chart.hi_speeds)?.speed ?? 1,
      volume: current(chart.se_volumes)?.volume ?? 1,
      songTime: Math.max(0, time - origin),
      scaledTime: time < origin ? 0 : pos - origin,
      time,
      pos,
      distance,
      upcoming,
      paths,
      chords,
      recent,
      effects,
      label,
      played,
      total: keys.length,
      combo,
      since: time - last,
    };
  }
  return { at, maxTicks, scrollRatio, keys };
}

export type PreviewFrame = ReturnType<ReturnType<typeof previewScore>['at']> & {
  laneLights?: number[];
  held?: (head: TimedPoint) => boolean;
};
