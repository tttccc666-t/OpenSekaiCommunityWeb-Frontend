// SPDX-License-Identifier: AGPL-3.0-only
// Invert only the vocabulary emitted by server/sonolus/convert.mjs. Use
// LevelData itself: a newly downloaded Maker file need not match this run.
import { blankChart, gridClock } from '../../tools/engine/timing.js';
import {
  checkNote,
  type Point,
  type EditorChart,
  type Note,
  type HoldNote,
} from '../../tools/editor/model';
type RawEntity = {
  name?: string;
  archetype: string;
  data: { name: string; ref?: string; value?: number }[];
};
interface Entity {
  index: number;
  name?: string;
  type: string;
  fields: Map<string, number | string>;
}

function decode(raw: RawEntity, index: number): Entity {
  if (!Array.isArray(raw.data) || typeof raw.archetype !== 'string') throw Error('Bad LevelData');
  return {
    index,
    name: raw.name,
    type: raw.archetype,
    fields: new Map(raw.data.map((d) => [d.name, d.ref ?? d.value!])),
  };
}
function value(e: Entity, key: string, fallback = 0) {
  const v = e.fields.get(key) ?? fallback;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw Error('Bad numeric field');
  return v;
}
const ref = (e: Entity, key: string) => String(e.fields.get(key) ?? '');
const tick = (e: Entity) => Math.round(480 * value(e, '#BEAT'));
export type IndexedPoint = Point & { entityId: number };

export function readLevel(level: { bgmOffset: number; entities: RawEntity[] }, options: number[]) {
  if (
    !Number.isFinite(level.bgmOffset) ||
    Math.abs(level.bgmOffset) > 3600 ||
    !Array.isArray(level.entities) ||
    level.entities.length > 300000
  )
    throw Error('Invalid LevelData');
  const all = level.entities.map(decode);
  const named = new Map(all.filter((e) => e.name != null).map((e) => [e.name!, e]));
  const base = all.find((e) => e.type === '#TIMESCALE_GROUP')?.name;
  const changes = all.filter((e) => e.type === '#TIMESCALE_CHANGE');
  const main = changes.filter((e) => ref(e, '#TIMESCALE_GROUP') === base);
  const speeds = new Map<string, number>();
  // Non-default groups replicate the full global chain, multiplied by a
  // constant per-note ratio. Pick a non-zero change so a stop is harmless.
  const samples = new Map(main.map((e) => [tick(e), value(e, '#TIMESCALE')]));
  for (const e of changes) {
    const d = samples.get(tick(e));
    if (d) speeds.set(ref(e, '#TIMESCALE_GROUP'), value(e, '#TIMESCALE') / d);
  }
  const bpms = all
    .filter((e) => e.type === '#BPM_CHANGE')
    .map((e) => ({ tick: tick(e), bpm: value(e, '#BPM') }))
    .sort((a, b) => a.tick - b.tick);
  if (bpms.some((t) => t.bpm <= 0 || !Number.isSafeInteger(t.tick))) throw Error('Invalid tempo');
  const notes: Note[] = [];
  const chart: EditorChart = { ...blankChart(), notes };
  if (bpms.length) chart.bpms = bpms;
  chart.hi_speeds = options[30]
    ? []
    : main
        .map((e) => ({ tick: tick(e), speed: value(e, '#TIMESCALE') }))
        .sort((a, b) => a.tick - b.tick);
  const clock = gridClock(chart.bpms, 0);
  const events = new Map<number, { at: number; hidden: boolean; type: string }>();
  const point = (e: Entity): IndexedPoint & { ease: HoldNote['ease'] } => {
    const direction = value(e, 'direction');
    const size = value(e, 'size');
    const attached = value(e, 'isAttached') === 1;
    const ease = value(e, 'connectorEase');
    return {
      entityId: e.index,
      tick: tick(e),
      lane: attached ? 0 : 6 + value(e, 'lane') - size,
      width: attached ? 1 : 2 * size,
      speed: options[30] ? 1 : speeds.get(ref(e, '#TIMESCALE_GROUP')) || 1,
      critical:
        e.type.includes('Critical') ||
        (e.type === 'AnchorNote' && [2, 105].includes(value(e, 'segmentKind'))),
      friction: e.type.includes('Trace'),
      flick: !e.type.includes('Flick')
        ? 'none'
        : direction === 1
          ? 'left'
          : direction === 2
            ? 'right'
            : 'up',
      ease: ease === 2 ? 'in' : ease === 3 ? 'out' : 'linear',
    };
  };
  const targets = new Set<string>();
  for (const e of all) {
    if (!e.type.endsWith('Note')) continue;
    if (e.fields.has('next')) targets.add(ref(e, 'next'));
    if (e.type !== 'AnchorNote' && !e.type.startsWith('Fake'))
      events.set(e.index, {
        at: clock.seconds(tick(e)),
        hidden: e.type === 'TransientHiddenTickNote',
        type: e.type,
      });
  }
  const seen = new Set<Entity>();
  for (const e of all) {
    if (
      !e.fields.has('lane') ||
      (e.name != null && targets.has(e.name)) ||
      (options[31] && e.type.startsWith('Fake'))
    )
      continue;
    const p = point(e);
    const id = String(e.index);
    if (!e.fields.has('next')) {
      notes.push({ ...p, id, type: p.flick === 'none' ? 'tap' : 'flick' });
      continue;
    }
    const guide = value(e, 'isSeparator') === 1;
    const endpoint = (item: Entity) =>
      guide ? 'guide' : item.type === 'AnchorNote' ? 'hidden' : 'normal';
    const steps: HoldNote['steps'] = [];
    let item = e;
    while (item.fields.has('next')) {
      const target = named.get(ref(item, 'next'));
      if (!target || seen.has(target)) throw Error('Invalid connector');
      seen.add(target);
      item = target;
      if (item.fields.has('next')) {
        const type =
          item.type === 'AnchorNote' ? 'hidden' : value(item, 'isAttached') ? 'skip' : 'normal';
        steps.push({ ...point(item), type });
      }
    }
    notes.push({
      ...p,
      id,
      type: 'hold',
      start_type: endpoint(e),
      steps,
      end: { ...point(item), type: endpoint(item) },
    });
  }
  if (!notes.length) throw Error('No notes');
  notes.forEach(checkNote);
  return { chart, events, clock, bgmOffset: level.bgmOffset };
}
export type ReplayLevel = ReturnType<typeof readLevel>;
