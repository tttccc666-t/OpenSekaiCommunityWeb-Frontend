import { chartPoints, gridClock, type Attack, type Chart } from '../tools/engine/timing';

export type TimingSlice = {
  start: number;
  end: number;
  tested: number;
  matched: number;
  offsetMs: number;
  reliable: boolean;
};
export type Alignment = {
  segments?: TimingSlice[];
  outside?: number;
  attacks?: number;
  status: 'aligned' | 'offset' | 'drift' | 'outside' | 'uncertain';
  tested: number;
  matched: number;
  corrected: number;
  // Hits at the editor's narrow-window offset, if it offered one.
  alternative?: number;
  // Signed note time minus attack time, in ms. Positive means the note is late.
  offsetMs: number;
  endMs?: number;
};
export function needsReview(result: Alignment) {
  return result.status === 'offset' || result.status === 'drift' || result.status === 'outside';
}

const radius = 320,
  step = 4,
  tolerance = 28;
type Peak = { ms: number; hits: number; weight: number };
function lowerBound(data: number[], target: number) {
  let lo = 0,
    hi = data.length;
  while (lo < hi) {
    const m = (lo + hi) >>> 1;
    if (data[m] < target) lo = m + 1;
    else hi = m;
  }
  return lo;
}

// Vote only at real, distinct note heads. A chord counts once; a Guide, a
// hidden node or an empty beat is not evidence of a missed musical accent.
export function checkAlignment(
  chart: Chart,
  attacks: Attack[],
  duration: number,
  alternativeOffsetMs?: number,
): Alignment {
  const clock = gridClock(chart.bpms, chart.metadata.offset_ms);
  const points = chartPoints(chart)
    .map((t) => 1000 * clock.seconds(t))
    .filter(Number.isFinite);
  const notes: number[] = [];
  const stride = Math.max(1, Math.ceil(points.length / 3200));
  for (let i = 0; i < points.length; i += stride) {
    if (!notes.length || points[i] - notes[notes.length - 1] >= 65) notes.push(points[i]);
  }
  const events = attacks
    .filter(
      (h) =>
        Number.isFinite(h.time) &&
        h.time >= 0 &&
        h.time <= duration &&
        !h.decay &&
        h.strength >= 0.1,
    )
    .sort((a, b) => a.time - b.time);
  const times = events.map((e) => e.time * 1000);
  const count = notes.length;
  const outside = notes.filter((ms) => ms < -200 || ms > duration * 1000 + 200).length;
  const segments: TimingSlice[] = [];
  const result: Alignment = {
    segments,
    outside,
    attacks: times.length,
    status: 'uncertain',
    tested: count,
    matched: 0,
    corrected: 0,
    offsetMs: 0,
  };
  if (
    !Number.isFinite(duration) ||
    duration <= 0 ||
    count < 12 ||
    times.length < 8 ||
    notes[count - 1] - notes[0] < 4000
  )
    return result;

  // Nearest-neighbour scoring after a candidate correction. The 65ms spacing
  // above prevents the same attack from matching two notes within ±28ms.
  function score(window: number[], ms: number): Peak {
    let hits = 0,
      weight = 0;
    for (const note of window) {
      const target = note - ms;
      const at = lowerBound(times, target);
      const index =
        at > 0 && (at === times.length || target - times[at - 1] < times[at] - target)
          ? at - 1
          : at;
      const residual = Math.abs(target - times[index]);
      if (residual <= tolerance) {
        hits++;
        weight +=
          (0.5 + Math.min(0.8, events[index].strength)) * (1 - 0.55 * (residual / tolerance) ** 2);
      }
    }
    return { ms, hits, weight };
  }
  // Kernel-smoothed histogram, bounded even on high density charts. Prefer the
  // smaller change when repeating subdivisions yield near-equivalent peaks.
  function peak(window: number[], base = 0): Peak {
    const votes = new Float64Array((radius * 2) / step + 1);
    for (const note of window) {
      const center = note - base;
      for (
        let i = lowerBound(times, center - radius);
        i < events.length && times[i] <= center + radius;
        i++
      ) {
        const at = Math.round((center - times[i] + radius) / step);
        for (let j = Math.max(0, at - 5); j <= Math.min(votes.length - 1, at + 5); j++) {
          votes[j] += (0.5 + events[i].strength) * (1 - ((j - at) / 6) ** 2);
        }
      }
    }
    let win = 0,
      best = -1;
    for (let j = 0; j < votes.length; j++) {
      const ms = j * step - radius;
      const vote = votes[j] * (1 - (0.12 * Math.abs(ms)) / radius);
      if (vote > best) {
        best = vote;
        win = ms;
      }
    }
    return score(window, base + win);
  }
  const initial = score(notes, 0);
  result.matched = initial.hits;
  // The editor's ±120 ms worker can lock onto a neighboring subdivision.
  // Compare both candidates using the same notes, attacks and tolerance.
  if (alternativeOffsetMs !== undefined)
    result.alternative = score(notes, alternativeOffsetMs - chart.metadata.offset_ms).hits;
  let best = peak(notes);
  // Only consider a missing/double nine-second preroll when the beginning
  // actually suggests it. A quiet intro alone cannot outweigh an aligned chart.
  const gap = notes[0] - times[0];
  if (Math.abs(Math.abs(gap) - 9000) < 700 || outside >= Math.max(3, count * 0.05)) {
    const shifted = peak(notes, Math.sign(gap) * 9000);
    if (shifted.weight > best.weight * 1.3 && shifted.hits >= best.hits + count * 0.15)
      best = shifted;
  }
  result.offsetMs = best.ms;
  result.corrected = best.hits;

  const windows = Math.min(8, Math.floor(count / 12));
  const strong: Peak[] = [];
  for (let i = 0; i < windows; i++) {
    const slice = notes.slice(
      Math.floor((i * count) / windows),
      Math.floor(((i + 1) * count) / windows),
    );
    const part = peak(slice, Math.abs(best.ms) > radius ? Math.sign(best.ms) * 9000 : 0);
    const reliable = part.hits >= Math.max(6, slice.length * 0.4);
    segments.push({
      start: Math.round(slice[0]),
      end: Math.round(slice.at(-1)!),
      tested: slice.length,
      matched: score(slice, 0).hits,
      offsetMs: part.ms,
      reliable,
    });
    if (reliable) strong.push(part);
  }
  if (strong.length >= 4 && strong.length >= windows * 0.7) {
    const first = strong[0].ms,
      last = strong.at(-1)!.ms;
    const rising = Math.sign(last - first);
    const coherent = strong.every(
      ({ ms }, i) =>
        i === 0 ||
        ((ms - strong[i - 1].ms) * rising >= -16 && Math.abs(ms - strong[i - 1].ms) <= 135),
    );
    if (
      coherent &&
      Math.abs(last - first) >= 84 &&
      Math.abs(best.ms) <= radius &&
      strong.reduce((n, p) => n + p.hits, 0) >= initial.hits + count * 0.12
    )
      return { ...result, status: 'drift', offsetMs: first, endMs: last };
  }

  // Strong evidence must beat the unmodified chart across multiple parts.
  // Weak tracks, syncopation and half/double-tempo ambiguity are advisory only.
  const stable =
    windows < 2 ||
    Math.abs(best.ms) > radius ||
    strong.filter((p) => Math.abs(p.ms - best.ms) <= 36).length >= Math.ceil(windows / 2);
  if (
    stable &&
    Math.abs(best.ms) >= 48 &&
    best.hits >= Math.max(9, count * 0.38) &&
    best.hits - initial.hits >= Math.max(5, count * 0.14) &&
    best.weight > initial.weight * 1.45
  )
    return { ...result, status: 'offset' };
  if (outside >= Math.max(4, count * 0.1)) return { ...result, status: 'outside', offsetMs: 0 };
  return {
    ...result,
    status:
      initial.hits >= Math.max(8, count * 0.32) && initial.weight >= best.weight * 0.78
        ? 'aligned'
        : 'uncertain',
    offsetMs: 0,
  };
}
