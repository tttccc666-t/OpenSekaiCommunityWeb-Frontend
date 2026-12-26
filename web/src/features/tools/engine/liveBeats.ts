import { tr } from '../../../i18n';
// SPDX-License-Identifier: AGPL-3.0-only
// Work on the onset list from the spectral worker. One point is a musical
// boundary, not a note: moving it changes time on either side, never note ticks.
import { gridClock, meterGrid, type Attack, type Chart, type Meter, type Tempo } from './timing';

export type Beat = {
  tick: number;
  time: number;
  review?: boolean;
  inferred?: boolean;
  locked?: boolean;
  // Keep tempo events falling between beats when refining an existing chart.
  boundary?: boolean;
};
export type Precision = 'beat' | 'pair' | 'bar' | 'adaptive';
export type LiveMap = { points: Beat[]; precision: Precision; tolerance: number };
export const MAX_BEATS = 12000;
const ppq = 480;
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(x, hi));
const median = (a: number[]) => a.sort((l, r) => l - r)[a.length >> 1];
const power = (h: Attack) =>
  h.strength * (0.54 + 0.46 * (h.drum ?? 0.5)) * Math.sqrt(Math.max(0.001, h.level ?? 1));

function lowerBound(rows: { time: number }[], time: number) {
  let a = 0,
    b = rows.length;
  while (a < b) {
    const mid = (a + b) >>> 1;
    if (rows[mid].time < time) a = mid + 1;
    else b = mid;
  }
  return a;
}
export function nearest(rows: { time: number }[], time: number) {
  const i = lowerBound(rows, time);
  return i && (!rows[i] || time - rows[i - 1].time <= rows[i].time - time) ? i - 1 : i;
}
// Tempo boundaries and extrapolated guard points participate in the timing
// calculation, but must not become draggable or selectable at the playhead.
export function closestBeat(points: Beat[], time: number, duration: number) {
  const at = lowerBound(points, time);
  let a = at - 1,
    b = at;
  const hidden = (p: Beat) => p.boundary || p.time < 0 || p.time > duration;
  while (a >= 0 && hidden(points[a])) a--;
  while (b < points.length && hidden(points[b])) b++;
  if (b === points.length) return a;
  return a >= 0 && time - points[a].time <= points[b].time - time ? a : b;
}
function usable(hits: Attack[], duration: number) {
  const events: Attack[] = [];
  for (const h of hits) {
    if (h.decay || h.strength < 0.09 || !(h.time >= 0 && h.time <= duration)) continue;
    const prev = events.at(-1);
    if (prev && h.time - prev.time < 0.045) {
      if (power(h) > power(prev)) events[events.length - 1] = h;
    } else events.push(h);
  }
  return events;
}

// A coarse window can prefer a third harmonic on bare click tracks.
// Strong regular inter-onset intervals disambiguate it. Alternating quieter
// attacks are subdivisions, not a reason to double a pulse unconditionally.
function openingPeriod(hits: Attack[], seed: number, hint?: number) {
  if (hint) return 60 / hint;
  const events = hits.slice(0, 33);
  const gaps = events.slice(1).map((h, i) => h.time - events[i].time);
  const typical = median([...gaps]);
  const regular = gaps.filter((t) => Math.abs(t - typical) < typical * 0.12);
  if (typical < 0.17 || typical > 1.5 || regular.length < Math.max(3, 0.74 * gaps.length))
    return seed;
  const even = events.filter((_, i) => !(i % 2)).map(power);
  const odd = events.filter((_, i) => i % 2).map(power);
  const contrast =
    Math.min(median(even), median(odd)) / Math.max(0.0001, median(even), median(odd));
  const pulse = median(regular);
  if (pulse < 0.65 && (contrast < 0.55 || (contrast < 0.85 && Math.abs(seed / pulse - 2) < 0.18)))
    return pulse * 2;
  return pulse;
}

// Rank competing attacks inside a local phase window, without searching the
// entire recording for each beat. Treat close scores as an invitation to listen.
function nearPulse(hits: Attack[], at: number, span: number) {
  let best = 0,
    second = 0,
    pick: Attack | undefined;
  for (let i = lowerBound(hits, at - span); i < hits.length && hits[i].time <= at + span; i++) {
    const h = hits[i],
      delta = Math.abs(h.time - at) / span;
    const score =
      (0.3 + h.strength + Math.sqrt(power(h)) + 0.35 * (h.drum ?? 0)) * (1 - 0.65 * delta * delta);
    if (score > best) {
      second = best;
      best = score;
      pick = h;
    } else second = Math.max(second, score);
  }
  return {
    pick,
    review:
      !pick ||
      second > best * 0.85 ||
      pick.strength < 0.18 ||
      Math.abs(pick.time - at) > span * 0.8,
  };
}
function openingIndex(hits: Attack[], period: number, seedTime: number, beatsPerBar: number) {
  // Score distinct phases with several beats of evidence. For a pickup,
  // favour a recurring accent, but never drop a run of quiet opening beats.
  let first = 0,
    score = -Infinity;
  for (
    let i = 0;
    i < Math.min(24, hits.length) && hits[i].time < hits[0].time + period * beatsPerBar;
    i++
  ) {
    let value = 0;
    for (let j = 0; j < Math.min(12, hits.length); j++) {
      const pulse = nearPulse(hits, hits[i].time + j * period, Math.min(0.14, period * 0.21));
      if (pulse.pick) value += 0.4 + power(pulse.pick) * (j % beatsPerBar ? 1 : 1.75);
    }
    value += Math.abs(hits[i].time - seedTime) < 0.075 ? 0.24 : 0;
    value -= (0.16 * (hits[i].time - hits[0].time)) / period;
    if (value > score) {
      first = i;
      score = value;
    }
  }
  return first;
}

// A sustained change in spacing can outrun a narrow search window. Look
// ahead, rejecting isolated fills and weak offbeats; flag the transition.
function transition(hits: Attack[], time: number, period: number) {
  const i = lowerBound(hits, time + period * 0.34);
  if (i + 3 >= hits.length) return;
  const run = hits.slice(i, i + 4);
  const gaps = run.map((h, j) => h.time - (run[j - 1]?.time ?? time));
  const next = median([...gaps]),
    ratio = next / period;
  if (
    ratio < 0.43 ||
    ratio > 2.25 ||
    Math.abs(ratio - 1) < 0.18 ||
    next < 0.14 ||
    next > 1.6 ||
    gaps.some((d) => Math.abs(d - next) > 0.21 * next)
  )
    return;
  const weights = run.map(power);
  if (ratio < 0.7 && weights[0] + weights[2] < (weights[1] + weights[3]) * 0.78) return;
  return next;
}

function fillMissing(points: Beat[]) {
  // Bridge unsupported beats only between two real observations. Keep the
  // review flag so interpolated times are never presented as measurements.
  let start = 0;
  for (let i = 1; i < points.length; i++) {
    if (points[i].inferred) continue;
    const a = points[start],
      b = points[i];
    for (let j = start + 1; j < i; j++) {
      const p = points[j];
      p.time = a.time + ((p.tick - a.tick) / (b.tick - a.tick)) * (b.time - a.time);
    }
    start = i;
  }
}
function checkLength(size: number) {
  if (size > MAX_BEATS) throw Error(tr('拍点数量过多，请降低参考 BPM 或缩短音频。'));
}

export function trackLive(hits: Attack[], duration: number, source: Chart, hint?: number) {
  const events = usable(hits, duration);
  if (events.length < 4) throw Error(tr('起音不足，可改用手动校准。'));
  const bars = meterGrid(source.meters),
    first = bars.atMeasure(0);
  const seed = ((60 / source.bpms[0].bpm) * first.beatLength) / ppq;
  let period = openingPeriod(
    events,
    clamp(seed, 0.18, 1.5),
    hint ? (hint * ppq) / first.beatLength : undefined,
  );
  const start = openingIndex(
    events,
    period,
    -source.metadata.offset_ms / 1000,
    clamp(Math.round(first.length / first.beatLength), 1, 12),
  );
  // Do not discard a pickup measure when a later accent wins the local
  // search. Trust the global downbeat only when both estimates agree in phase.
  const origin = -source.metadata.offset_ms / 1000;
  const lead = (events[start].time - origin) / period;
  const pickup =
    origin >= 0 && lead > 0.85 && lead <= 8.1 && Math.abs(lead - Math.round(lead)) < 0.11;
  let zero = pickup ? origin : events[start].time;
  // When the global estimate lands on a subdivision, verify a pickup by
  // looking back from the first reliable accent. Two distinct earlier
  // pulses are required; one isolated transient could just be handling noise.
  if (!pickup && start >= 2) {
    const count = Math.round(first.length / first.beatLength);
    const evidence = new Map<number, number>();
    for (const hit of events.slice(0, start)) {
      const t = zero - hit.time,
        n = Math.round(t / period);
      if (n > 0 && n <= count && Math.abs(t - n * period) < period * 0.12 && !evidence.has(n))
        evidence.set(n, t / n);
    }
    if (evidence.size >= 2) {
      const gap = evidence.get(Math.max(...evidence.keys()))!;
      const prior = zero - count * gap;
      if (prior >= -period * 0.12 && prior <= events[0].time + period * 0.12)
        zero = Math.max(0, prior);
    }
  }
  const points: Beat[] = [{ tick: 0, time: zero, review: zero !== events[start].time }];
  const initial = period;
  let missing = 0;
  while (points.length <= MAX_BEATS) {
    const prev = points.at(-1)!;
    let change = missing ? undefined : transition(events, prev.time, period);
    // A run of eighth notes in an already fast song is not sufficient to
    // switch to double time. Respect an explicit reference across fills.
    if (
      change &&
      (hint
        ? Math.abs(Math.log2(change / initial)) >= 0.48
        : change < 0.255 && change < period * 0.7)
    )
      change = undefined;
    if (change) period = change;
    const next = prev.time + period;
    const radius = period * (missing ? 0.31 : 0.235);
    if (next - radius > events.at(-1)!.time) break;
    const pulse = nearPulse(events, next, radius);
    // After a rest keep extrapolating rather than shifting the whole grid
    // onto a weak transient at the very edge of the widened search window.
    const pick =
      missing &&
      pulse.pick &&
      pulse.pick.strength < 0.18 &&
      Math.abs(pulse.pick.time - next) > period * 0.14
        ? undefined
        : pulse.pick;
    const time = pick?.time ?? next;
    if (time > duration) break;
    const tick = bars.beatAt(prev.tick).next;
    const dt = time - prev.time;
    const review = pulse.review || !pick;
    points.push({ tick, time, review: review || !!change, inferred: !pick });
    // Keep the phase at the selected attack. Smooth only the prediction,
    // never the measured interval saved for export.
    if (pick) period += (dt - period) * (review || missing ? 0.12 : 0.38);
    missing = pick ? 0 : missing + 1;
    const beat = bars.beatAt(tick);
    period = clamp((period * (beat.next - tick)) / (tick - prev.tick), 0.08, 3);
  }
  checkLength(points.length);
  if (points.length < 3) throw Error(tr('节拍证据不足，请调整参考 BPM 或手动跟拍。'));
  fillMissing(points);
  return points;
}

// When a project has notes the existing musical origin and meters are more
// trustworthy than an unconstrained phase estimate. Never consume an off-grid
// tempo event as a beat, or snap either neighbor across it.
export function refineGrid(hits: Attack[], duration: number, source: Chart) {
  const bars = meterGrid(source.meters),
    clock = gridClock(source.bpms, source.metadata.offset_ms);
  const events = usable(hits, duration);
  const points: Beat[] = [];
  let i = 1;
  for (let tick = 0; ; ) {
    checkLength(points.length + 1);
    const time = clock.seconds(tick);
    const next = bars.beatAt(tick).next;
    points.push({ tick, time });
    if (time >= duration && points.length >= 2) break;
    while (i < source.bpms.length && source.bpms[i].tick < next) {
      checkLength(points.length + 1);
      const at = source.bpms[i++].tick;
      if (at > tick) points.push({ tick: at, time: clock.seconds(at), boundary: true });
    }
    tick = next;
  }
  if (closestBeat(points, 0, duration) < 0)
    throw Error(tr('谱面拍线都在音频范围外，请先校准偏移或选择自动逐拍识别。'));
  return points.map((p, j) => {
    if (p.boundary || p.time < 0 || p.time >= duration) return p;
    const radius = Math.min(
      0.14,
      0.22 * Math.min(points[j + 1].time - p.time, j ? p.time - points[j - 1].time : Infinity),
    );
    const { pick, review } = nearPulse(events, p.time, radius);
    return { ...p, time: pick?.time ?? p.time, review, inferred: !pick };
  });
}

// The drag preview is sampled on pointermove; avoid cloning the entire song
// until pointerup commits one undoable change.
export function dragTime(points: Beat[], index: number, time: number, duration: number) {
  const p = points[index],
    a = points[index - 1],
    b = points[index + 1];
  if (!p || p.boundary || !Number.isFinite(time) || p.time > duration || p.time < 0) return;
  // Keep the grid strictly monotone; never displace adjacent manual anchors.
  const margin = (dt: number) =>
    Math.min((0.06 * dt) / ppq, 0.4 * (a && b ? b.time - a.time : Infinity));
  const min = a ? Math.max(0, a.time + margin(p.tick - a.tick)) : 0;
  const max = b ? Math.min(duration, b.time - margin(b.tick - p.tick)) : duration;
  if (min > max || min > p.time || max < p.time) return;
  return clamp(time, min, max);
}
export function moveBeat(points: Beat[], index: number, time: number, duration: number) {
  const at = dragTime(points, index, time, duration);
  if (at === undefined) return points;
  const copy = points.slice();
  copy[index] = { tick: points[index].tick, time: at, locked: true };
  return copy;
}

export function resnap(points: Beat[], hits: Attack[], duration: number) {
  const events = usable(hits, duration);
  return points.map((p, i) => {
    if (p.locked || p.boundary || p.time < 0 || p.time >= duration) return p;
    const room = Math.min(
      i ? p.time - points[i - 1].time : Infinity,
      points[i + 1] ? points[i + 1].time - p.time : Infinity,
    );
    const { pick, review } = nearPulse(events, p.time, Math.min(0.18, room * 0.29));
    return { ...p, time: pick?.time ?? p.time, review, inferred: !pick };
  });
}

// Simplify only within a measure. All precision modes must retain the exact
// measured time of a manual anchor, off-grid events, and the last beat.
function keyPoints({ points, precision, tolerance }: LiveMap, meters: Meter[]) {
  if (precision === 'beat') return points;
  const bars = meterGrid(meters),
    keys = [points[0]];
  function split(start: number, end: number) {
    const a = points[start],
      b = points[end];
    let error = tolerance / 1000,
      index = -1;
    for (let i = start + 1; i < end; i++) {
      const p = points[i],
        ideal = a.time + ((p.tick - a.tick) / (b.tick - a.tick)) * (b.time - a.time);
      const gap = Math.abs(ideal - p.time);
      if (gap > error) {
        index = i;
        error = gap;
      }
    }
    if (index !== -1) {
      split(start, index);
      keys.push(points[index]);
      split(index, end);
    }
  }
  let last = 0;
  for (let i = 1; i < points.length; i++) {
    const p = points[i],
      bar = bars.atTick(p.tick);
    if (
      !p.locked &&
      !p.boundary &&
      bar.offset &&
      i < points.length - 1 &&
      !(precision === 'pair' && bar.offset % (2 * bar.beatLength) === 0)
    )
      continue;
    if (precision === 'adaptive') split(last, i);
    keys.push(p);
    last = i;
  }
  return keys;
}

export function liveChart(source: Chart, map: LiveMap): Chart {
  if (map.points.length < 2) return source;
  const keys = keyPoints(map, source.meters),
    bpms: Tempo[] = [];
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1],
      b = keys[i];
    const bpm = +(((b.tick - a.tick) * 60) / (ppq * (b.time - a.time))).toFixed(8);
    if (!Number.isFinite(bpm) || bpm <= 0) throw Error(tr('相邻拍点间距异常，请重新校准。'));
    if (bpms.at(-1)?.bpm !== bpm) bpms.push({ tick: a.tick, bpm });
  }
  const end = keys.at(-1)!.tick;
  for (const row of source.bpms) {
    if (row.tick >= end) bpms.push(row);
  }
  return {
    ...source,
    bpms,
    metadata: { ...source.metadata, offset_ms: +(-1000 * keys[0].time).toFixed(6) },
  };
}
