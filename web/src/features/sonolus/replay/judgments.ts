// SPDX-License-Identifier: AGPL-3.0-only
import {
  effectDuration,
  hitDuration,
  type Key,
  type PreviewFrame,
} from '../../tools/editor/previewScore';
import type { IndexedPoint, ReplayLevel } from './level';
import type { Descriptor } from './contract';
import type { RecordedInput } from './feedback';

export const labels = ['MISS', 'PERFECT', 'GREAT', 'GOOD'] as const;
export const colors = ['#ff85aa', '#c198ff', '#7ef8ec', '#ffda6c'] as const;
export type Judgment = 0 | 1 | 2 | 3;
export interface Hit {
  id: number;
  entity: number;
  time: number;
  target: number;
  result: Judgment;
  delta: number | null;
  combo: number;
  hidden: boolean;
  played?: boolean;
}
export interface InputData extends RecordedInput {
  duration: number;
  inputOffset: number;
  playArea: { width: number; height: number };
  inputs: { entityIndex: number[]; judgment: Judgment[]; time: number[]; accuracy: number[] };
  touches: { l: number[]; x: number[]; y: number[]; t: number[] };
}
export function upper<T extends { time: number }>(a: T[], time: number) {
  let l = 0,
    r = a.length;
  while (l < r) {
    const i = (l + r) >>> 1;
    if (a[i].time <= time) l = i + 1;
    else r = i;
  }
  return l;
}
function checked(n: number) {
  if (!Number.isFinite(n)) throw Error('Invalid replay time');
  return n;
}

// Both indices and judgment times are accumulated across the whole stream.
// accuracy is already the engine's signed error, not a delta between notes.
// Misses contain the timeout boundary rather than a measured tap error.
export function judgments(input: InputData, level: ReplayLevel, score: Descriptor['score']) {
  const hits: Hit[] = [];
  const seq = input.inputs;
  const n = seq.judgment.length;
  if (!n || n > 100000 || ![seq.time, seq.accuracy, seq.entityIndex].every((a) => a.length === n))
    throw Error('Invalid inputs');
  const counts = [score.miss, score.perfect, score.great, score.good];
  let entity = 0,
    time = 0;
  for (let i = 0; i < n; i++) {
    entity += seq.entityIndex[i];
    time += checked(seq.time[i]);
    const result = seq.judgment[i];
    const info = level.events.get(entity);
    if (!info || !counts[result]) continue;
    counts[result]--;
    hits.push({
      id: i,
      entity,
      time,
      target: info.at,
      result,
      delta: result === 0 || info.hidden ? null : Math.round(1000 * checked(seq.accuracy[i])),
      hidden: info.hidden,
      played:
        input.entities?.[entity]?.data?.find((item) => item.name === 'played_hit_effects')
          ?.value !== 0,
      combo: 0,
    });
  }
  if (counts.some(Boolean)) throw Error('Level and replay inputs do not match');
  // The engine can report multiple judgments in one update. Preserve its
  // order for simultaneous touches and use the same prefix when scrubbing.
  hits.sort((a, b) => a.time - b.time || a.id - b.id);
  let combo = 0;
  for (const hit of hits) {
    combo = hit.result === 1 || hit.result === 2 ? combo + 1 : 0;
    hit.combo = combo;
  }
  return hits;
}

// Editor previews normally autoplay. Drive particles, combo and the visibility
// of early-hit keys from real judgments instead. Never fire a hit on timeout.
export function replayFrames(
  hits: Hit[],
  feedback?: (time: number) => Pick<PreviewFrame, 'held' | 'laneLights'>,
) {
  const byId = new Map(hits.map((h) => [h.entity, h]));
  const index = (k: Key) => (k.p as Key['p'] & IndexedPoint).entityId;
  let oldKeys: Key[] | undefined;
  let hitKeys: Map<number, Key>;
  return (frame: PreviewFrame, keys: Key[]) => {
    if (keys !== oldKeys) {
      oldKeys = keys;
      hitKeys = new Map(keys.map((k) => [index(k), k]));
    }
    const time = frame.time;
    const played = upper(hits, time);
    const effects: Key[] = [],
      recent: Key[] = [];
    const upcoming = frame.upcoming.filter((k) => (byId.get(index(k))?.time ?? Infinity) > time);
    for (let i = upper(hits, time - effectDuration); i < played; i++) {
      const h = hits[i];
      if (!h.result || h.hidden || h.played === false) continue;
      const k = hitKeys.get(h.entity);
      if (!k) continue;
      const real = { ...k, p: { ...k.p, at: h.time } };
      effects.push(real);
      if (time - h.time <= hitDuration) recent.push(real);
    }
    // Hold the cap on the line until the late input or miss timeout.
    for (let i = played; i < hits.length && hits[i].time <= time + 0.34; i++) {
      const h = hits[i];
      const k = hitKeys.get(h.entity);
      if (k && h.target < time - 1e-8) upcoming.push({ ...k, p: { ...k.p, position: frame.pos } });
    }
    const last = hits[played - 1];
    return {
      ...frame,
      upcoming,
      recent,
      effects,
      played,
      total: hits.length,
      combo: last?.combo ?? 0,
      since: time - (last?.time ?? -Infinity),
      ...feedback?.(time),
    };
  };
}
