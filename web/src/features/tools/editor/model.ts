import { tr } from '../../../i18n';
// SPDX-License-Identifier: AGPL-3.0-only
import { blankChart, meterGrid, type Chart } from '../engine/timing.js';

export type EventTool = 'bpm' | 'meter' | 'speed' | 'volume';
export type Tool =
  | 'select'
  | 'tap'
  | 'hold'
  | 'step'
  | 'flick'
  | 'critical'
  | 'trace'
  | 'guide'
  | EventTool
  | 'erase';
export function isEventTool(tool: Tool): tool is EventTool {
  return ['bpm', 'meter', 'speed', 'volume'].includes(tool);
}

type Ease = 'linear' | 'in' | 'out';
type Endpoint = 'normal' | 'hidden' | 'guide';
export type Point = {
  tick: number;
  lane: number;
  width: number;
  speed: number;
  critical: boolean;
  friction: boolean;
  flick: 'none' | 'up' | 'left' | 'right';
  ease?: Ease;
};
export type HoldNote = Point & {
  id: string;
  type: 'hold';
  start_type: Endpoint;
  ease: Ease;
  steps: (Point & { type: 'normal' | 'hidden' | 'skip'; ease: Ease })[];
  end: Point & { type: Endpoint };
};
export type Note = HoldNote | (Point & { id: string; type: 'tap' | 'flick' });
export type EditorChart = Omit<Chart, 'notes'> & { notes: Note[] };

export function isGuide(note: Note) {
  return note.type === 'hold' && (note.start_type === 'guide' || note.end.type === 'guide');
}

export const MAX_TICK = 2_147_483_647;
export const MAX_POINTS = 50_000;
const LANES = 12;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const byPosition = (a: Point, b: Point) => a.tick - b.tick || a.lane - b.lane;
const points = (note: Note): Point[] =>
  note.type === 'hold' ? [note, ...note.steps, note.end] : [note];

function integer(value: number) {
  if (!Number.isSafeInteger(value)) throw Error(tr('音符位置和宽度必须为整数。'));
  return value;
}

function validTick(tick: number) {
  return Number.isSafeInteger(tick) && tick >= 0 && tick <= MAX_TICK;
}

function checkPoint(p: Point) {
  if (!p || !validTick(p.tick)) throw Error(tr('音符时间超出范围。'));
  if (integer(p.lane) < 0 || integer(p.width) < 1 || p.lane + p.width > LANES)
    throw Error(tr('音符超出了 12 条轨道的范围。'));
  if (!Number.isFinite(p.speed) || p.speed === 0) throw Error(tr('音符流速必须为非零数值。'));
  if (
    typeof p.critical !== 'boolean' ||
    typeof p.friction !== 'boolean' ||
    !['none', 'up', 'left', 'right'].includes(p.flick) ||
    (p.ease !== undefined && !['linear', 'in', 'out'].includes(p.ease))
  )
    throw Error(tr('音符的方向、缓动或属性无效。'));
}

export function checkNote(note: Note) {
  checkPoint(note);
  if (note.type === 'hold') {
    const types = ['normal', 'hidden', 'guide'];
    checkPoint(note.end);
    if (
      !types.includes(note.start_type) ||
      !types.includes(note.end.type) ||
      !note.ease ||
      !Array.isArray(note.steps) ||
      note.end.tick <= note.tick
    )
      throw Error(tr('滑条的起点或终点无效。'));
    let previous = note.tick;
    for (const step of note.steps) {
      checkPoint(step);
      if (
        !step.ease ||
        !['normal', 'hidden', 'skip'].includes(step.type) ||
        step.tick < previous ||
        step.tick > note.end.tick
      )
        throw Error(tr('滑条节点的顺序、类型或时间无效。'));
      previous = step.tick;
    }
  } else if (note.type !== 'tap' && note.type !== 'flick') {
    throw Error(tr('无法编辑此音符类型。'));
  }
  return note;
}

function checkCapacity(notes: Note[]) {
  if (!Array.isArray(notes)) throw Error(tr('缺少音符列表。'));
  let count = notes.length;
  for (const note of notes) {
    if (!note) throw Error(tr('音符数据无效。'));
    if (note.type === 'hold') count += 1 + (note.steps?.length ?? 0);
    if (count > MAX_POINTS) throw Error(tr('制谱器最多支持 50,000 个音符节点。'));
  }
}

// Room-local stable identity, including browsers without randomUUID on a LAN.
const newId = () =>
  crypto.randomUUID?.() ??
  'local-' + Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');

export function asEditorChart(chart: Chart): EditorChart {
  if (
    [chart?.metadata?.title, chart?.metadata?.designer, chart?.metadata?.artist].some(
      (s) => typeof s !== 'string',
    )
  )
    throw Error(tr('谱面标题、谱师和曲师必须是文字。'));
  if (
    !Number.isFinite(chart?.metadata?.offset_ms) ||
    !Number.isSafeInteger(chart.metadata.music_id)
  )
    throw Error(tr('谱面偏移或乐曲编号无效。'));
  if (
    !Array.isArray(chart.bpms) ||
    chart.bpms[0]?.tick !== 0 ||
    chart.bpms.some(
      (b, i) =>
        !b ||
        !validTick(b.tick) ||
        !Number.isFinite(b.bpm) ||
        b.bpm <= 0 ||
        (i > 0 && b.tick <= chart.bpms[i - 1].tick),
    )
  )
    throw Error(tr('变速事件或 BPM 无效。'));
  if (
    !Array.isArray(chart.meters) ||
    chart.meters[0]?.measure !== 0 ||
    chart.meters.some(
      (m, i) =>
        !m ||
        !validTick(m.measure) ||
        !Number.isSafeInteger(m.numerator) ||
        !Number.isSafeInteger(m.denominator) ||
        m.numerator < 1 ||
        m.denominator < 1 ||
        (i > 0 && m.measure <= chart.meters[i - 1].measure),
    )
  )
    throw Error(tr('拍号或小节顺序无效。'));
  meterGrid(chart.meters);
  const source = chart.notes as Note[];
  checkCapacity(source);
  const ids = new Set<string>();
  const notes = source.map((note) => {
    checkNote(note);
    let id = String(note.id ?? '');
    while (!id || ids.has(id)) id = newId();
    ids.add(id);
    return { ...note, id };
  });
  // Keep timing.js extensions (skills, fever, speed and volume events) intact.
  return { ...blankChart(), ...chart, notes: notes.sort(byPosition) };
}

export function makeNote(
  tool: Tool,
  tick: number,
  lane: number,
  width: number,
  endTick = tick + 480,
  endLane = lane,
): Note {
  if (!['tap', 'hold', 'trace', 'flick', 'guide', 'critical'].includes(tool))
    throw Error(tr('请选择放置音符的工具。'));
  width = clamp(integer(width), 1, LANES);
  const point: Point = {
    tick: clamp(integer(tick), 0, MAX_TICK),
    lane: clamp(integer(lane), 0, LANES - width),
    width,
    speed: 1,
    critical: tool === 'critical',
    friction: tool === 'trace',
    flick: tool === 'flick' ? 'up' : 'none',
  };
  const id = newId();
  if (tool !== 'hold' && tool !== 'guide')
    return { ...point, id, type: tool === 'flick' ? 'flick' : 'tap' };
  const end = {
    ...point,
    tick: clamp(integer(endTick), 0, MAX_TICK),
    lane: clamp(integer(endLane), 0, LANES - width),
  };
  if (end.tick <= point.tick) throw Error(tr('滑条终点必须晚于起点。'));
  return {
    ...point,
    id,
    type: 'hold',
    start_type: tool === 'guide' ? 'guide' : 'normal',
    ease: 'linear',
    steps: [],
    end: { ...end, type: tool === 'guide' ? 'guide' : 'normal' },
  };
}

function transform(note: Note, change: <T extends Point>(p: T) => T): Note {
  const head = change(note);
  if (head.type !== 'hold') return head;
  return { ...head, end: change(head.end), steps: head.steps.map(change) };
}

export function moveNote(note: Note, deltaTick: number, deltaLane: number): Note {
  const end = note.type === 'hold' ? note.end.tick : note.tick;
  const dt = clamp(integer(deltaTick), -note.tick, MAX_TICK - end);
  // Clamp the whole shape once so an outer node cannot get squeezed at an edge.
  let dl = integer(deltaLane);
  for (const p of points(note)) dl = clamp(dl, -p.lane, LANES - p.lane - p.width);
  return transform(note, (p) => ({ ...p, tick: p.tick + dt, lane: p.lane + dl }));
}

export function mirrorNote(note: Note): Note {
  return transform(note, (p) => ({
    ...p,
    lane: LANES - p.lane - p.width,
    flick: p.flick === 'left' ? 'right' : p.flick === 'right' ? 'left' : p.flick,
  }));
}

export function duplicateNote(note: Note, deltaTick: number): Note {
  return { ...moveNote(note, deltaTick, 0), id: newId() };
}

export function updateNote(note: Note, patch: Partial<Point>): Note {
  const { tick = note.tick, lane = note.lane, width = note.width, ...attributes } = patch;
  const moved = moveNote(note, integer(tick) - note.tick, integer(lane) - note.lane);
  const head = { ...moved, ...attributes, width: clamp(integer(width), 1, LANES - moved.lane) };
  if (head.type !== 'hold') {
    head.type = head.flick === 'none' ? 'tap' : 'flick';
    return checkNote(head);
  }
  // Both serializers encode flick direction only at the tail of a hold.
  if (patch.flick !== undefined) {
    if (patch.flick !== 'none' && head.end.type !== 'normal')
      throw Error(tr('隐藏或引导滑条的终点不能添加方向。'));
    head.flick = 'none';
    head.end.flick = patch.flick;
  }
  if (patch.critical !== undefined || patch.speed !== undefined) {
    return checkNote(
      transform(head, (p) => ({
        ...p,
        critical: patch.critical ?? p.critical,
        speed: patch.speed ?? p.speed,
      })),
    );
  }
  return checkNote(head);
}

export function withNotes(chart: EditorChart, notes: Note[]): EditorChart {
  checkCapacity(notes);
  const occupied = new Map<number, number>();
  const original = new Set(chart.notes);
  const changed: Note[] = [];
  const ids = new Set<string>();
  function reserve(note: Note, check: boolean) {
    for (const p of points(note)) {
      // A non-playable endpoint can share a tick with a playable tail after
      // splitting a slide; it is a path handle, not a second key on the lane.
      if (
        note.type === 'hold' &&
        (p === note
          ? note.start_type !== 'normal'
          : 'type' in p && (p.type === 'hidden' || p.type === 'guide'))
      )
        continue;
      const mask = ((1 << p.width) - 1) << p.lane;
      const used = occupied.get(p.tick) ?? 0;
      if (check && used & mask) throw Error(tr('此处已有音符，请换一个位置。'));
      occupied.set(p.tick, used | mask);
    }
  }
  for (const note of notes) {
    checkNote(note);
    if (typeof note.id !== 'string' || !note.id || ids.has(note.id))
      throw Error(tr('音符编号缺失或重复。'));
    ids.add(note.id);
    if (note.type === 'hold' && note.start_type === 'guide') continue;
    // Imported charts can already have stacked notes. Only reject new conflicts.
    if (original.has(note)) reserve(note, false);
    else changed.push(note);
  }
  for (const note of changed) reserve(note, true);
  return { ...chart, notes: [...notes].sort(byPosition) };
}

// Middle nodes are independent breakpoints in the hold. Keep them strictly within
// the two ends for new edits while allowing legacy stacked nodes on import.
export function putStep(hold: HoldNote, tick: number, lane: number, width: number): HoldNote {
  if (tick <= hold.tick || tick >= hold.end.tick)
    throw Error(tr('中继点必须位于长按起点和终点之间。'));
  const found = hold.steps.find((p) => p.tick === tick);
  if (found) {
    const types = ['normal', 'hidden', 'skip'] as const;
    return {
      ...hold,
      steps: hold.steps.map((p) =>
        p === found ? { ...p, type: types[(types.indexOf(p.type) + 1) % 3] } : p,
      ),
    };
  }
  const step: HoldNote['steps'][number] = {
    tick,
    lane,
    width,
    speed: hold.speed,
    critical: hold.critical,
    friction: false,
    flick: 'none',
    type: 'normal',
    ease: 'linear',
  };
  checkPoint(step);
  return { ...hold, steps: [...hold.steps, step].sort(byPosition) };
}

export function setGuide(note: HoldNote, on: boolean): HoldNote {
  const type = on ? 'guide' : 'normal';
  return {
    ...note,
    start_type: type,
    friction: false,
    end: { ...note.end, type, flick: 'none', friction: false },
  };
}

export function splitHold(hold: HoldNote, index: number): [HoldNote, HoldNote] {
  const pivot = hold.steps[index];
  if (!pivot || pivot.tick <= hold.tick || pivot.tick >= hold.end.tick)
    throw Error(tr('选择长按内部的中继点进行分割。'));
  if (pivot.type === 'skip') throw Error(tr('跳过节点并不决定曲线，请先改为普通或隐藏节点。'));
  const guide = hold.start_type === 'guide';
  // The second head is hidden at a shared joint: one key, not two simultaneous hits.
  const left: HoldNote = {
    ...hold,
    steps: hold.steps.slice(0, index),
    end: { ...pivot, type: guide ? 'guide' : pivot.type, flick: 'none', friction: false },
  };
  const right: HoldNote = {
    ...pivot,
    type: 'hold',
    id: newId(),
    start_type: guide ? 'guide' : 'hidden',
    critical: hold.critical,
    friction: false,
    flick: 'none',
    steps: hold.steps.slice(index + 1),
    end: hold.end,
  };
  return [left, right];
}

export function joinHolds(selected: Note[]): HoldNote {
  const sorted = [...selected].sort(byPosition);
  const first = sorted[0];
  if (sorted.length < 2 || first?.type !== 'hold') throw Error(tr('请至少选择两条长按。'));
  const guide = isGuide(first);
  const steps = [...first.steps];
  let a = first;
  for (const b of sorted.slice(1)) {
    if (b.type !== 'hold') throw Error(tr('连接时只能选择长按或引导线。'));
    if (a.end.tick > b.tick) throw Error(tr('两条长按的时间范围不能重叠。'));
    if (guide !== isGuide(b)) throw Error(tr('引导线只能与另一条引导线连接。'));
    if (first.critical !== b.critical) throw Error(tr('请先统一长按的金键属性。'));
    if (a.end.flick !== 'none' || a.end.friction || b.friction || b.flick !== 'none')
      throw Error(tr('请先清除连接处的滑键或描点属性。'));
    const joint = a.end.tick === b.tick;
    if (joint && (a.end.lane !== b.lane || a.end.width !== b.width))
      throw Error(tr('同一时刻的连接点需对齐轨道和宽度。'));
    if (!joint)
      steps.push({
        ...a.end,
        type: guide || a.end.type === 'hidden' ? 'hidden' : 'normal',
        ease: 'linear',
      });
    const hidden = guide || (b.start_type === 'hidden' && (!joint || a.end.type === 'hidden'));
    steps.push({
      tick: b.tick,
      lane: b.lane,
      width: b.width,
      speed: b.speed,
      critical: b.critical || (joint && a.end.critical),
      friction: false,
      flick: 'none',
      ease: b.ease,
      type: hidden ? 'hidden' : 'normal',
    });
    for (const point of b.steps) steps.push(point);
    a = b;
  }
  return { ...first, steps, end: a.end };
}
