// SPDX-License-Identifier: AGPL-3.0-only
import { tr } from '../../../i18n';
import { nudge, quantize } from './assist';
import {
  MAX_POINTS,
  MAX_TICK,
  duplicateNote,
  isGuide,
  joinHolds,
  makeNote,
  mirrorNote,
  moveNote,
  splitHold,
  withNotes,
  type EditorChart,
  type HoldNote,
  type Note,
  type Point,
} from './model';
import { bend, controls, holdShape } from './roll';

export type Tab = 'hold' | 'ramp' | 'pattern' | 'arrange';
export type Curve = 'linear' | 'in' | 'out' | 'smooth';
export type Automation = 'speed' | 'volume';
export type NotePlan = {
  chart: EditorChart;
  selected: Note[];
  before: Note[];
  removed?: number;
  selectionOnly?: boolean;
};
function positive(n: number, max = MAX_TICK) {
  if (!Number.isSafeInteger(n) || n < 1 || n > max) throw Error(tr('请检查间隔、次数和范围。'));
}
function checkTick(n: number) {
  if (!Number.isSafeInteger(n) || n < 0 || n > MAX_TICK) throw Error(tr('音符时间超出范围。'));
}
function needSelection(notes: Note[]) {
  if (!notes.length) throw Error(tr('请先在时间轴选择音符。'));
}
export function extent(notes: Note[]) {
  let from = Infinity,
    to = 0;
  for (const n of notes) {
    from = Math.min(from, n.tick);
    to = Math.max(to, n.type === 'hold' ? n.end.tick : n.tick);
  }
  return { from: notes.length ? from : 0, to };
}
function plan(chart: EditorChart, before: Note[], selected: Note[], keep = false): NotePlan {
  const omit = new Set(keep ? [] : before);
  const original = chart.notes.filter((n) => !omit.has(n));
  if (!keep && original.length + before.length !== chart.notes.length)
    throw Error(tr('选区已变更，请重新选择。'));
  return { chart: withNotes(chart, [...original, ...selected]), selected, before };
}

// Split at an existing anchor exactly. In a gap, sample the same curve used by
// the roll; its integer-lane format only supports three easings for each half.
export function splitAtTick(hold: HoldNote, tick: number): [HoldNote, HoldNote] {
  checkTick(tick);
  if (tick <= hold.tick || tick >= hold.end.tick)
    throw Error(tr('拆分位置必须在每条所选长按的起止之间。'));
  const index = hold.steps.findIndex((p) => p.tick >= tick);
  if (hold.steps[index]?.tick === tick) {
    if (hold.steps[index + 1]?.tick === tick)
      throw Error(tr('拆分处有多个中继点，请在属性中指定一个。'));
    return splitHold(hold, index);
  }
  const anchors = holdShape(hold).anchors;
  const next = anchors.findIndex((p) => p.tick > tick);
  const a = anchors[next - 1],
    b = anchors[next];
  const progress = (tick - a.tick) / (b.tick - a.tick);
  const at = bend(a, b, progress);
  const width = Math.round(at.width);
  const lane = Math.min(12 - width, Math.max(0, Math.round(at.lane + (at.width - width) / 2)));
  const easing = (start: number, end: number): HoldNote['ease'] => {
    if (!a.ease || a.ease === 'linear') return 'linear';
    const f = (t: number) => (a.ease === 'in' ? t * t : t * (2 - t));
    const midpoint = (f((start + end) / 2) - f(start)) / (f(end) - f(start));
    return Math.abs(midpoint - 0.5) > 0.125 ? a.ease : 'linear';
  };
  const pivot: HoldNote['steps'][number] = {
    tick,
    lane,
    width,
    speed: a.speed,
    critical: hold.critical,
    type: 'hidden',
    friction: false,
    flick: 'none',
    ease: easing(progress, 1),
  };
  const steps = hold.steps.map((p) => (p === a ? { ...p, ease: easing(0, progress) } : p));
  const atIndex = index < 0 ? steps.length : index;
  steps.splice(atIndex, 0, pivot);
  return splitHold({ ...hold, ease: a === hold ? easing(0, progress) : hold.ease, steps }, atIndex);
}

export function reshapeSelection(
  chart: EditorChart,
  notes: Note[],
  mode: 'join' | 'split',
  tick: number,
) {
  needSelection(notes);
  const output =
    mode === 'join'
      ? [joinHolds(notes)]
      : notes.flatMap((n) => {
          if (n.type !== 'hold') throw Error(tr('拆分时只能选择长按或引导线。'));
          return splitAtTick(n, tick);
        });
  return plan(chart, notes, output);
}

export interface Pattern {
  mode: 'repeat' | 'straight' | 'alternate' | 'stairs';
  count: number;
  spacing: number;
  laneStep: number;
  alternateMirror: boolean;
  tick: number;
  lane: number;
  width: number;
  kind: 'tap' | 'flick' | 'trace';
  critical: boolean;
}
const countPoints = (notes: Note[]) =>
  notes.reduce((total, n) => total + (n.type === 'hold' ? 2 + n.steps.length : 1), 0);
export function placePattern(chart: EditorChart, selected: Note[], opts: Pattern) {
  const { count, spacing, mode, laneStep, tick, lane, width } = opts;
  const repeat = mode === 'repeat';
  positive(count, 256);
  positive(spacing);
  if (repeat) needSelection(selected);
  else {
    checkTick(tick);
    positive(width, 12);
    positive(lane, 13 - width);
  }
  if ((repeat || mode === 'stairs') && (!Number.isInteger(laneStep) || Math.abs(laneStep) > 11))
    throw Error(tr('每次位移应在 -11 到 11 轨之间。'));
  const capacity = countPoints(chart.notes) + count * (repeat ? countPoints(selected) : 1);
  if (capacity > MAX_POINTS) throw Error(tr('制谱器最多支持 50,000 个音符节点。'));
  const source = repeat
    ? selected
    : [{ ...makeNote(opts.kind, tick, lane - 1, width), critical: opts.critical }];
  const out: Note[] = [];
  const end = extent(source).to;
  for (let i = 0; i < count; i++) {
    const turn = repeat ? i + 1 : i;
    const dt = spacing * turn;
    checkTick(end + dt);
    const dl = repeat || mode === 'stairs' ? laneStep * turn : 0;
    const flip = (repeat ? opts.alternateMirror : mode === 'alternate') && turn % 2 === 1;
    const group = flip ? source.map(mirrorNote) : source;
    for (const n of nudge(group, dt, dl)) out.push(duplicateNote(n, 0));
  }
  return plan(chart, repeat ? selected : [], out, true);
}

export type Filter = 'tap' | 'hold' | 'guide' | 'critical' | 'trace' | 'flick';
export interface Tidy {
  mode:
    | 'packStart'
    | 'packEnd'
    | 'scale'
    | 'quantize'
    | 'filter'
    | 'dedup'
    | 'alignLeft'
    | 'alignRight';
  spacing: number;
  factor: number;
  lane: number;
  filter: Filter;
}
function matches(n: Note, target: Filter) {
  if (target === 'guide') return isGuide(n);
  if (target === 'critical') return n.critical || (n.type === 'hold' && n.end.critical);
  if (target === 'trace') return n.friction || (n.type === 'hold' && n.end.friction);
  if (target === 'flick')
    return n.type === 'flick' || (n.type === 'hold' && n.end.flick !== 'none');
  if (target === 'hold') return n.type === 'hold' && !isGuide(n);
  return n.type === 'tap' && !n.friction;
}
// Compare every field (including unknown extension data) except the top-level
// id. Never deduplicate merely because two hit boxes happen to overlap.
function fingerprint(note: Note) {
  return JSON.stringify({ ...note, id: undefined }, (_key, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((k) => [k, value[k]]),
        )
      : value,
  );
}
export function arrange(chart: EditorChart, notes: Note[], opts: Tidy): NotePlan {
  const { mode, spacing, factor } = opts;
  if (mode === 'filter') {
    const before = notes.length ? notes : chart.notes;
    const selected = before.filter((n) => matches(n, opts.filter));
    if (!selected.length) throw Error(tr('范围内没有匹配的音符。'));
    return { chart, selected, before, selectionOnly: true };
  }
  needSelection(notes);
  if (mode === 'dedup') {
    const seen = new Set<string>();
    const remaining = notes.filter((n) => {
      const key = fingerprint(n);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const removed = notes.length - remaining.length;
    if (!removed) throw Error(tr('选区中没有完全相同的音符。'));
    return { ...plan(chart, notes, remaining), removed };
  }
  const { from } = extent(notes);
  let output: Note[];
  if (mode === 'quantize') output = quantize(notes, chart, spacing);
  else if (mode === 'scale') {
    positive(factor, 1600);
    const scale = <T extends Point>(p: T): T => ({
      ...p,
      tick: from + Math.round(((p.tick - from) * factor) / 100),
    });
    output = notes.map((n) => {
      const head = scale(n);
      if (head.type !== 'hold') return head;
      const next = { ...head, steps: head.steps.map(scale), end: scale(head.end) };
      if (controls(next).some((p, i, all) => i > 0 && p.tick <= all[i - 1].tick))
        throw Error(tr('缩放会使长按节点重叠，请增大比例。'));
      return next;
    });
    const ticks = new Set(notes.flatMap((n) => controls(n).map((p) => p.tick)));
    if (new Set(output.flatMap((n) => controls(n).map((p) => p.tick))).size !== ticks.size)
      throw Error(tr('缩放会合并不同时间的音符，请增大比例。'));
  } else if (mode === 'alignLeft' || mode === 'alignRight') {
    positive(opts.lane, 12);
    output = notes.map(
      (n) => nudge([n], 0, opts.lane - (mode === 'alignLeft' ? 1 : n.width) - n.lane)[0],
    );
  } else {
    positive(spacing);
    const heads = [...new Set(notes.map((n) => n.tick))].sort((a, b) => a - b);
    const start =
      mode === 'packStart' ? from : heads[heads.length - 1] - (heads.length - 1) * spacing;
    checkTick(start);
    const target = new Map(heads.map((t, i) => [t, start + i * spacing]));
    output = notes.map((n) => {
      const dt = target.get(n.tick)! - n.tick;
      checkTick((n.type === 'hold' ? n.end.tick : n.tick) + dt);
      return dt ? moveNote(n, dt, 0) : n;
    });
  }
  if (output.every((n, i) => n === notes[i] || JSON.stringify(n) === JSON.stringify(notes[i])))
    throw Error(tr('选区已符合设置，无需更改。'));
  return plan(chart, notes, output);
}

export interface Ramp {
  kind: Automation;
  from: number;
  to: number;
  start: number;
  end: number;
  segments: number;
  curve: Curve;
}
function eventValues(chart: EditorChart, kind: Automation) {
  return kind === 'speed'
    ? (chart.hi_speeds ?? []).map((p) => ({ tick: p.tick, value: p.speed }))
    : (chart.se_volumes ?? []).map((p) => ({ tick: p.tick, value: p.volume }));
}
export function defaultRamp(
  chart: EditorChart,
  kind: Automation,
  at: number,
  selection: Note[],
  step: number,
): Ramp {
  const values = eventValues(chart, kind);
  const range = extent(selection);
  const next = values.find((p) => p.tick > at);
  const prev = values.filter((p) => p.tick <= at).at(-1);
  const useRange = range.from < range.to;
  const from = useRange ? range.from : next && prev ? prev.tick : at;
  const to = useRange ? range.to : (next?.tick ?? from + 1920);
  const read = (tick: number) => values.filter((p) => p.tick <= tick).at(-1)?.value ?? 1;
  const start = read(from),
    end = read(to);
  return {
    kind,
    from,
    to,
    start,
    end: start === end ? (kind === 'speed' ? (start === 2 ? 1 : 2) : start === 0 ? 1 : 0) : end,
    segments: Math.max(1, Math.min(512, Math.ceil((to - from) / step))),
    curve: 'linear',
  };
}
function curveAt(t: number, curve: Curve) {
  switch (curve) {
    case 'in':
      return t * t;
    case 'out':
      return t * (2 - t);
    case 'smooth':
      return t * t * (3 - 2 * t);
    default:
      return t;
  }
}
export function interpolate(chart: EditorChart, ramp: Ramp) {
  const { kind, from, to, start, end, segments, curve } = ramp;
  checkTick(from);
  checkTick(to);
  if (to <= from) throw Error(tr('结束位置必须晚于起始位置。'));
  positive(segments, 512);
  if (segments > to - from) throw Error(tr('分段过密，请减少段数或延长区间。'));
  if (!Number.isFinite(start) || !Number.isFinite(end)) throw Error(tr('请填写事件数值。'));
  if (kind === 'speed' && Math.max(Math.abs(start), Math.abs(end)) > 1000)
    throw Error(tr('流速应在 -1000 到 1000 倍之间。'));
  if (kind === 'volume' && (Math.min(start, end) < 0 || Math.max(start, end) > 1))
    throw Error(tr('音效音量应在 0 至 100% 之间。'));
  const samples = Array.from({ length: segments + 1 }, (_, i) => {
    const offset = Math.round(((to - from) * i) / segments);
    const value =
      i === 0
        ? start
        : i === segments
          ? end
          : +(start + (end - start) * curveAt(offset / (to - from), curve)).toFixed(6);
    return { tick: from + offset, value };
  });
  const old = eventValues(chart, kind);
  const inside = old.filter((v) => from <= v.tick && v.tick <= to);
  const map = new Map(samples.map((p) => [p.tick, p.value]));
  const replaced = inside.filter((p) => map.get(p.tick) !== p.value).length;
  const unchanged = !replaced && inside.length === samples.length;
  const values = [
    ...old.filter((p) => p.tick < from),
    ...samples,
    ...old.filter((p) => p.tick > to),
  ];
  const result: EditorChart =
    kind === 'speed'
      ? { ...chart, hi_speeds: values.map((p) => ({ tick: p.tick, speed: p.value })) }
      : { ...chart, se_volumes: values.map((p) => ({ tick: p.tick, volume: p.value })) };
  return { chart: result, samples, replaced, unchanged };
}
