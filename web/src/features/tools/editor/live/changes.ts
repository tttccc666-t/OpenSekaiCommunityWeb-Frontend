import { tr } from '../../../../i18n';
// SPDX-License-Identifier: AGPL-3.0-only
import {
  asEditorChart,
  checkNote,
  withNotes,
  type EditorChart,
  type Note,
  type Point,
} from '../model';

const keys = ['metadata', 'meters', 'bpms', 'hi_speeds', 'se_volumes', 'fever', 'skills'] as const;
type Header = Omit<EditorChart, 'notes'>;
export type Change = { set: Partial<Header>; put: Note[]; drop: string[] };

// Explicit allowlist. An editor project can also contain package/file information.
export function shared(chart: EditorChart): EditorChart {
  const { title, designer, artist, offset_ms, music_id } = chart.metadata;
  return {
    metadata: { title, designer, artist, offset_ms, music_id },
    meters: chart.meters,
    bpms: chart.bpms,
    hi_speeds: chart.hi_speeds ?? [],
    se_volumes: chart.se_volumes ?? [],
    skills: chart.skills ?? [],
    fever: chart.fever ?? { start: null, end: null },
    notes: chart.notes,
  };
}

export function attach(local: EditorChart, remote: EditorChart): EditorChart {
  return { ...local, ...remote, metadata: { ...local.metadata, ...remote.metadata } };
}

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
const byPosition = (a: Note, b: Note) => a.tick - b.tick || a.lane - b.lane;
export function difference(before: EditorChart, after: EditorChart): Change | null {
  const set: Partial<Header> = {};
  for (const name of keys) {
    if (!same(before[name], after[name])) Object.assign(set, { [name]: after[name] });
  }
  const put: Note[] = [];
  const drop: string[] = [];
  if (before.notes !== after.notes) {
    const old = new Map(before.notes.map((n) => [n.id, n]));
    for (const n of after.notes) {
      if (!same(old.get(n.id), n)) put.push(n);
      old.delete(n.id);
    }
    drop.push(...old.keys());
  }
  return put.length || drop.length || Object.keys(set).length ? { put, drop, set } : null;
}

export function applyChange(base: EditorChart, change: Change): EditorChart {
  let next = base;
  if (Object.keys(change.set).length) {
    const metadata = asEditorChart({ ...base, ...change.set, notes: [] });
    next = { ...metadata, notes: base.notes };
  }
  if (!change.put.length && !change.drop.length) return next;
  const map = new Map(base.notes.map((n) => [n.id, n]));
  for (const key of change.drop) map.delete(key);
  for (const note of change.put) map.set(note.id, checkNote(note));
  return { ...next, notes: [...map.values()].sort(byPosition) };
}

function decide<T>(old: T, local: T, remote: T): T {
  if (same(old, local)) return remote;
  if (same(old, remote) || same(local, remote)) return local;
  throw Error(tr('双方修改了同一个音符或事件'));
}

// Keep the position as one tuple: two drags must not invent a third location.
// Accent, trace and speed edits are independent, including on a moved hold.
function mergePoint<T extends Point>(old: T, local: T, remote: T) {
  const position = (p: T) => [p.tick, p.lane, p.width] as const;
  const rest = ({ tick, lane, width, critical, speed, friction, ...values }: T) => values;
  const [tick, lane, width] = decide(position(old), position(local), position(remote));
  return {
    ...decide(rest(old), rest(local), rest(remote)),
    tick,
    lane,
    width,
    critical: decide(old.critical, local.critical, remote.critical),
    speed: decide(old.speed, local.speed, remote.speed),
    friction: decide(old.friction, local.friction, remote.friction),
  };
}
function mergeNote(old?: Note, mine?: Note, theirs?: Note): Note | undefined {
  if (!old || !mine || !theirs || same(old, theirs) || same(mine, theirs))
    return decide(old, mine, theirs);
  if (old.type !== 'hold' && mine.type !== 'hold' && theirs.type !== 'hold')
    return mergePoint(old, mine, theirs);
  if (
    old.type === 'hold' &&
    mine.type === 'hold' &&
    theirs.type === 'hold' &&
    old.steps.length === mine.steps.length &&
    old.steps.length === theirs.steps.length
  ) {
    const head = ({ end, steps, ...p }: typeof old) => p;
    return {
      ...mergePoint(head(old), head(mine), head(theirs)),
      steps: old.steps.map((step, i) => mergePoint(step, mine.steps[i], theirs.steps[i])),
      end: mergePoint(old.end, mine.end, theirs.end),
    };
  }
  return decide(old, mine, theirs);
}
function mergeTable<T, K>(
  before: T[],
  mine: T[],
  theirs: T[],
  key: (entry: T) => K,
  merge: (a: T | undefined, b: T | undefined, c: T | undefined) => T | undefined = decide,
): T[] {
  const index = (list: T[]) => new Map(list.map((x) => [key(x), x]));
  const old = index(before),
    local = index(mine),
    remote = index(theirs);
  for (const id of new Set([...old.keys(), ...local.keys()])) {
    if (same(old.get(id), local.get(id))) continue;
    const value = merge(old.get(id), local.get(id), remote.get(id));
    if (value === undefined) remote.delete(id);
    else remote.set(id, value);
  }
  return [...remote.values()];
}

// Three-way merge by stable note identity, timeline key and individual metadata field.
// An incompatible change throws, never overwrites the room with a stale local snapshot.
export function rebase(base: EditorChart, local: EditorChart, remote: EditorChart): EditorChart {
  if (local === base) return remote;
  const metadata = { ...local.metadata };
  for (const field of ['title', 'artist', 'designer', 'offset_ms', 'music_id'] as const)
    Object.assign(metadata, {
      [field]: decide(base.metadata[field], local.metadata[field], remote.metadata[field]),
    });
  const events = <T extends { tick: number }>(old: T[] = [], mine: T[] = [], theirs: T[] = []) => {
    if (same(old, mine)) return theirs;
    if (same(old, theirs)) return mine;
    return mergeTable(old, mine, theirs, (t) => t.tick).sort((a, b) => a.tick - b.tick);
  };
  const next: EditorChart = {
    ...local,
    metadata,
    bpms: events(base.bpms, local.bpms, remote.bpms),
    hi_speeds: events(base.hi_speeds, local.hi_speeds, remote.hi_speeds),
    se_volumes: events(base.se_volumes, local.se_volumes, remote.se_volumes),
    meters: decide(base.meters, local.meters, remote.meters),
    skills: decide(base.skills, local.skills, remote.skills),
    fever: decide(base.fever, local.fever, remote.fever),
    notes: remote.notes,
  };
  if (base.notes === local.notes) return next;
  if (base.notes === remote.notes) return { ...next, notes: local.notes };
  // withNotes checks the newly combined notes against occupied lanes. It also
  // rejects a 50,001st node before transmitting a destructive oversized change.
  return withNotes(
    next,
    mergeTable(base.notes, local.notes, remote.notes, (n) => n.id, mergeNote),
  );
}
