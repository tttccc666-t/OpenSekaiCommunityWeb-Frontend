// SPDX-License-Identifier: AGPL-3.0-only
import { stage } from '../../tools/editor/stage';
import { upper, type Hit, type InputData } from './judgments';
import type { Track } from './touches';
import type { IndexedPoint, ReplayLevel } from './level';

type Stream = { id: number; keys: number[]; values: number[] };
export type RecordedInput = {
  streams?: Stream[];
  entities?: { data: { name: string; value: number }[] }[];
};
export type LaneEvent = { time: number; mask: number };

// Both columns are independently delta encoded, including the length
// column of a VarArray. Discard invalid optional streams, not the replay.
function expand(s?: Stream) {
  if (
    !s ||
    !Array.isArray(s.keys) ||
    !Array.isArray(s.values) ||
    s.keys.length !== s.values.length ||
    s.keys.length > 200000
  )
    return;
  let time = 0,
    value = 0;
  const items = [];
  for (let i = 0; i < s.keys.length; i++) {
    time += s.keys[i];
    value += s.values[i];
    if (!Number.isFinite(time) || !Number.isFinite(value) || (i && s.keys[i] < 0)) return;
    items.push({ time, value });
  }
  return items;
}

// Next SEKAI 2.19: stream 1 is the number of empty contacts for this
// frame. Streams 2..17 contain their screen-space lane centres, including
// crossed lanes. The engine already applied mirror and consumed note hits.
function recordedLanes(streams: Map<number, Stream>) {
  const counts = expand(streams.get(1));
  if (!counts?.length) return [];
  const lanes = Array.from({ length: 16 }, (_, i) => expand(streams.get(i + 2)));
  const events: LaneEvent[] = [];
  for (const [i, { time, value: count }] of counts.entries()) {
    if (!Number.isInteger(count) || count < 1 || count > 16) continue;
    let mask = 0;
    for (let j = 0; j < count; j++) {
      const entry = lanes[j]?.[i];
      if (!entry || Math.abs(entry.time - time) > 0.0001) continue;
      const lane = entry.value + 5.5;
      if (Number.isInteger(lane) && lane >= 0 && lane < 12) mask |= 1 << lane;
    }
    if (mask) events.push({ time, mask });
  }
  return events;
}

// Older recordings without engine streams: only use fresh contacts,
// never stationary samples or a drag along a hold. Prefer silence near
// an ambiguous hit over adding an extra percussion hit.
function contactLanes(track: Track, hits: Hit[], options: number[]) {
  const seen = new Set<number>();
  const locked = options[22] !== 0;
  const v = stage(locked ? track.aspect : 16 / 9, 1);
  const events: LaneEvent[] = [];
  for (const sample of track.points) {
    if (seen.has(sample.id)) continue;
    seen.add(sample.id);
    const { time, x, y } = sample;
    const last = upper(hits, time + 0.07) - 1;
    if (last >= 0 && hits[last].time >= time - 0.07) continue;
    if (y < v.oy || y > 1 - v.oy) continue;
    const unit = (v.unit * (y - v.origin)) / v.height;
    const lane = ((x - 0.5) * v.w) / unit;
    if (Math.abs(lane) > 7) continue;
    events.push({ time, mask: 1 << Math.max(0, Math.min(11, Math.floor(lane + 6))) });
  }
  return events;
}

export function streamIndex(input: RecordedInput) {
  return new Map((input.streams ?? []).map((s) => [s.id, s]));
}

export function emptyInputs(
  input: InputData,
  streams: Map<number, Stream>,
  hands: Track,
  hits: Hit[],
  options: number[],
) {
  const native = input.entities?.[0]?.data?.some((e) => e.name === 'replayRevision');
  return streams.size || native ? recordedLanes(streams) : contactLanes(hands, hits, options);
}

export function laneLights(events: LaneEvent[], time: number, duration: number) {
  const end = upper(events, time);
  if (!end || events[end - 1].time <= time - duration) return;
  const lanes = Array<number>(12).fill(0);
  for (let i = Math.max(0, end - 64); i < end; i++) {
    const e = events[i];
    const alpha = 1 - (time - e.time) / duration;
    if (alpha <= 0) continue;
    for (let j = 0; j < 12; j++) if (e.mask & (1 << j)) lanes[j] = alpha;
  }
  return lanes;
}

type HoldChange = { time: number; voice: number };
const headId = (p: unknown) => (p as IndexedPoint).entityId;
// After the 17 lane streams and 1M connector visual streams, the engine
// stores the active SFX kind per head. A release/re-grab can occur between
// two notes. Keep those changes, also for the glowing cap in the preview.
export function holdTrack(level: ReplayLevel, hits: Hit[], streams: Map<number, Stream>) {
  const states = new Map<number, HoldChange[]>();
  const byId = new Map(hits.map((h) => [h.entity, h]));
  const changes: { time: number; voice: number; delta: number }[] = [];
  for (const n of level.chart.notes) {
    if (n.type !== 'hold' || n.start_type === 'guide') continue;
    const id = headId(n);
    const start = byId.get(id);
    const end = byId.get(headId(n.end))?.time ?? level.clock.seconds(n.end.tick);
    const stream = expand(streams.get(1_000_018 + id));
    const active: HoldChange[] = [];
    let voice = 0;
    function set(time: number, next: number) {
      if (next === voice) return;
      if (voice) changes.push({ time, voice, delta: -1 });
      if (next) changes.push({ time, voice: next, delta: 1 });
      active.push({ time, voice: next });
      voice = next;
    }
    if (stream?.length) {
      for (const e of stream) {
        if (e.time > end) break;
        set(e.time, e.value === 1 || e.value === 2 ? e.value : 0);
      }
    } else if (start?.result && start.time < end) {
      set(start.time, n.critical ? 2 : 1);
    }
    set(end, 0);
    states.set(id, active);
  }
  let normal = 0,
    gold = 0;
  const levels = changes
    .sort((a, b) => a.time - b.time)
    .map(({ time, voice, delta }) => {
      if (voice === 1) normal += delta;
      else gold += delta;
      return { time, normal: Number(normal > 0), gold: Number(gold > 0) };
    });
  return {
    at: (time: number) => levels[upper(levels, time) - 1],
    held: (p: unknown, time: number) => {
      const steps = states.get(headId(p));
      return !!steps?.[upper(steps, time) - 1]?.voice;
    },
  };
}
