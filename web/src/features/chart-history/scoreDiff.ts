// SPDX-License-Identifier: AGPL-3.0-only
import type { KeyStyle } from '../tools/editor/noteSkins';
import type { Section } from './history';

type Sign = -1 | 0 | 1;
type Position = [tick: number, lane: number, width: number];
type Head = [sign: Sign, ...Position, role: 0 | 1 | 2 | 3, flags: number, flick: 0 | 1 | 2 | 3];
export type SnapshotNote = Head | [...Head, curve: 0 | 1 | 2, ...Position];
export type Timing = [sign: -1 | 1, tick: number, label: string, value: string];
type Meter = [tick: number, value: string];
export interface ScoreSnapshot {
  notes: SnapshotNote[];
  meters: Meter[];
  timing: Timing[];
}
export const quarter = 480;
const maxTick = 2147483647;
const bounded = (n: number, max = maxTick) => Number.isInteger(n) && n >= 0 && n <= max;
const position = (tick: number, lane: number, width: number) =>
  bounded(tick) && bounded(lane, 11) && bounded(width, 12 - lane) && width > 0;
const short = (s: unknown) => typeof s === 'string' && s.length <= 128;

export function validSnapshot(
  input: unknown,
  changedNotes: number,
  changedEvents: number,
): input is ScoreSnapshot {
  const s = input as ScoreSnapshot;
  if (
    !s ||
    !Array.isArray(s.notes) ||
    !Array.isArray(s.meters) ||
    !Array.isArray(s.timing) ||
    s.notes.length + s.meters.length + s.timing.length > 100000 ||
    s.timing.length !== changedEvents ||
    changedNotes + changedEvents < 1
  )
    return false;
  let changes = 0;
  for (const row of s.notes) {
    if (!Array.isArray(row)) return false;
    const [sign, tick, lane, width, role, flags, flick, curve, end, other, size] = row;
    if (
      ![-1, 0, 1].includes(sign) ||
      !position(tick, lane, width) ||
      !bounded(role, 3) ||
      !bounded(flags, 63) ||
      !bounded(flick, 3) ||
      !(
        row.length === 7 ||
        (row.length === 11 &&
          (role === 1 || role === 2) &&
          bounded(curve!, 2) &&
          position(end!, other!, size!) &&
          end! > tick)
      )
    )
      return false;
    if (sign !== 0) changes++;
  }
  return (
    changes === changedNotes &&
    s.meters.every((m) => Array.isArray(m) && m.length === 2 && bounded(m[0]) && short(m[1])) &&
    s.timing.every(
      (e) =>
        Array.isArray(e) &&
        e.length === 4 &&
        (e[0] === 1 || e[0] === -1) &&
        bounded(e[1]) &&
        short(e[2]) &&
        short(e[3]),
    )
  );
}

export interface DrawNote extends KeyStyle {
  sign: Sign;
  tick: number;
  lane: number;
  role: number;
  guide: boolean;
  hidden: boolean;
  skip: boolean;
  target?: { tick: number; lane: number; width: number; ease: number };
}
function decode(row: SnapshotNote): DrawNote {
  const [sign, tick, lane, width, role, flags, flick] = row;
  return {
    sign,
    tick,
    lane,
    width,
    role,
    critical: Boolean(flags & 1),
    friction: Boolean(flags & 2),
    hidden: Boolean(flags & 4),
    guide: Boolean(flags & 8),
    skip: Boolean(flags & 16),
    flick: (['none', 'up', 'left', 'right'] as const)[flick],
    target:
      row.length === 11 ? { ease: row[7], tick: row[8], lane: row[9], width: row[10] } : undefined,
  };
}

// Binary search keeps scrolling independent of the total duration of the chart.
export function lowerBound<T>(sorted: T[], value: number, key: (item: T) => number) {
  let left = 0,
    right = sorted.length;
  while (left < right) {
    const middle = (left + right) >>> 1;
    if (key(sorted[middle]) < value) left = middle + 1;
    else right = middle;
  }
  return left;
}
export const atTick = (t: number) => t;
const eventTick = (item: Timing) => item[1];
const noteTick = (note: DrawNote) => note.tick;
const meterTick = (m: Meter) => m[0];

export function buildPreview(s: ScoreSnapshot, section: Section) {
  const changes = new Set<number>();
  let end = 0;
  const notes = s.notes
    .map((row) => {
      const note = decode(row);
      end = Math.max(end, note.target?.tick ?? note.tick);
      if (note.sign && section !== 'timing') changes.add(note.tick);
      return note;
    })
    .sort((a, b) => a.tick - b.tick || a.sign - b.sign || a.lane - b.lane);
  const meters = { before: s.meters.slice(), after: s.meters.slice() };
  const events: Timing[] = [];
  for (const event of s.timing) {
    const [sign, tick, label, value] = event;
    if (label === '拍号') (sign === 1 ? meters.after : meters.before).push([tick, value]);
    if (section === 'notes') continue;
    events.push(event);
    changes.add(tick);
    end = Math.max(end, tick);
  }
  for (const rows of [meters.before, meters.after]) rows.sort((a, b) => a[0] - b[0]);
  events.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const ticks = Array.from(changes).sort((a, b) => a - b);
  // Include long tails which enter the window from a note below the viewport.
  // Contiguous blocks avoid rescanning every previous note for each repaint.
  const blocks: number[] = [];
  const blockSize = 64;
  notes.forEach((n, i) => {
    const b = Math.floor(i / blockSize);
    blocks[b] = Math.max(blocks[b] ?? 0, n.target?.tick ?? n.tick);
  });

  function inRange(from: number, to: number) {
    const last = lowerBound(notes, to + 1, noteTick);
    const points: DrawNote[] = [];
    let crowded = false;
    for (let i = 0; i < last; ) {
      if (blocks[Math.floor(i / blockSize)] < from) {
        i += blockSize;
        continue;
      }
      const limit = Math.min(last, i + blockSize);
      for (; i < limit; i++) {
        const n = notes[i];
        if ((n.target?.tick ?? n.tick) < from) continue;
        if (points.length >= 6000) {
          crowded = true;
          break;
        }
        points.push(n);
      }
      if (crowded) break;
    }
    const firstEvent = lowerBound(events, from, eventTick);
    const lastEvent = lowerBound(events, to + 1, eventTick);
    return {
      points,
      events: events.slice(firstEvent, Math.min(firstEvent + 512, lastEvent)),
      crowded: crowded || lastEvent - firstEvent > 512,
    };
  }
  return { ticks, end, inRange, meters, events, section };
}
export type Preview = ReturnType<typeof buildPreview>;
export function measureLines(meters: Meter[], from: number, to: number) {
  // Maker accepts "3/4" as well as a number of quarter beats. Each meter
  // resets its own bar; changing it does not move the other side's grid.
  const lines: number[] = [];
  let i = lowerBound(meters, from, meterTick) - 1;
  for (; i < meters.length && lines.length < 128; i++) {
    const [tick, value] = meters[i] ?? [0, '4/4'];
    if (tick > to) break;
    const [numerator, denominator = 4] = value.split('/').map(Number);
    const length = (numerator * quarter * 4) / denominator;
    if (!Number.isFinite(length) || length < 1 || length > quarter * 256) continue;
    const next = meters[i + 1]?.[0] ?? Infinity;
    let t = tick + Math.max(0, Math.ceil((from - tick) / length)) * length;
    for (; t < next && t <= to && lines.length < 128; t += length) lines.push(t);
  }
  return lines;
}
