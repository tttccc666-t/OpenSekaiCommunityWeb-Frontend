<script setup lang="ts">
// SPDX-License-Identifier: AGPL-3.0-only
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { drawCap, drawArrow, keyTint, useNoteSkin, type SkinId } from './noteSkins';
import { meterGrid, gridClock } from '../engine/timing.js';
import { events, placeEvent, eventLabel, eventColors, type EventPoint } from './events';
import {
  isEventTool,
  putStep,
  setGuide,
  updateNote,
  type EventTool,
  makeNote,
  moveNote,
  type EditorChart,
  type Note,
  type Point,
  type Tool,
} from './model';
import {
  controls,
  dragHandle,
  handleAt,
  type PointHandle,
  halfWidth,
  hitTest,
  keyHeights,
  moveBounds,
  peaks,
  pinchView,
  snapped,
  viewport,
  type Position,
  type View,
} from './roll';

const props = defineProps<{
  chart: EditorChart;
  skin: SkinId;
  audio?: AudioBuffer | null;
  tool: Tool;
  selected: string[];
  width: number;
  snap: number;
  zoom: number;
  tick: number;
  playing: boolean;
  hideWave?: boolean;
}>();
const emit = defineEmits<{
  event: [kind: EventTool, tick: number];
  changed: [chart: EditorChart];
  seek: [tick: number];
  zoom: [percent: number];
  select: [ids: string[]];
  edit: [notes: Note[], ids: string[]];
  error: [message: string];
}>();

const skin = useNoteSkin(() => props.skin, requestPaint);
const canvas = ref<HTMLCanvasElement>();
const size = shallowRef({ w: 0, h: 0 });
const grid = computed(() => meterGrid(props.chart.meters));
const clock = computed(() => gridClock(props.chart.bpms, props.chart.metadata.offset_ms));
const wave = computed(() => (props.audio ? peaks(props.audio) : undefined));
let hover: Position | undefined;
const step = computed(() => (props.snap > 0 ? Math.max(1, Math.round(1920 / props.snap)) : 1));
const view = computed(() => viewport(size.value.w, size.value.h, props.tick, props.zoom));

type Gesture = {
  pointer: number;
  mode: 'seek' | 'move' | 'draw' | 'box' | 'erase' | 'event';
  view: View;
  start: Position;
  pos: Position;
  ids: string[];
  ghost: Note[];
  moved: boolean;
  handle?: PointHandle;
  marker?: EventPoint;
  destination?: number;
};
let drag: Gesture | undefined;
let observer: ResizeObserver;
let frame = 0;
function requestPaint() {
  if (!frame) frame = requestAnimationFrame(paint);
}
onMounted(() => {
  const el = canvas.value!;
  observer = new ResizeObserver(() => {
    size.value = { w: el.clientWidth, h: el.clientHeight };
    requestPaint();
  });
  observer.observe(el);
});
onBeforeUnmount(() => {
  observer.disconnect();
  cancelAnimationFrame(frame);
});
watch(
  () => [
    props.chart,
    props.audio,
    props.selected,
    props.tool,
    props.playing,
    props.hideWave,
    props.zoom,
    props.snap,
    props.width,
  ],
  () => {
    drag = undefined;
    hover = undefined;
    requestPaint();
  },
);
watch(() => props.tick, requestPaint);

function line(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width = 1,
) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}
function drawWave(ctx: CanvasRenderingContext2D, v: View) {
  const peak = wave.value;
  if (!peak) return;
  const radius = Math.min(62, (v.left - 54) / 2);
  const x = v.left - 46 - radius;
  line(ctx, x, v.top, x, v.bottom, '#464a54');
  ctx.fillStyle = '#859aaa96';
  const timing = clock.value;
  let end = timing.seconds(v.last);
  for (let py = v.top; py < v.bottom; py++) {
    const start = timing.seconds(v.time(py + 1));
    const width = radius * peak(start, end);
    ctx.fillRect(x - width, py, width * 2, 1);
    end = start;
  }
}

const timelineEvents = computed(() => events(props.chart));
const markers: { left: number; right: number; top: number; bottom: number; row: EventPoint }[] = [];
function drawEvents(ctx: CanvasRenderingContext2D, v: View) {
  const { left, right, first, last, y } = v;
  const full = left >= 122;
  markers.length = 0;
  ctx.font = 'bold 11px system-ui,sans-serif';
  // A shared tick may have both a time signature and a tempo change.
  const occupied: number[] = [];
  function tag(row: EventPoint) {
    const { tick, kind } = row;
    const txt = kind === 'bpm' && !full ? String(+row.value.toFixed(2)) : eventLabel(row);
    const color = eventColors[kind];
    const width = Math.max(30, Math.ceil(ctx.measureText(txt).width) + 10);
    const py = y(tick);
    if (py < v.top + 6) return;
    let x = right + 10;
    for (let i = Math.floor(py) - 20; i <= Math.ceil(py) + 20; i++)
      x = Math.max(x, occupied[i] ?? 0);
    if (x + width > v.w - 2) return;
    occupied[Math.floor(py)] = x + width + 4;
    markers.push({ left: x, right: x + width, top: py - 19, bottom: py - 1, row });
    line(ctx, right, py, x + width, py, color);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, py - 19, width, 18, 2);
    ctx.fill();
    ctx.fillStyle = '#151712';
    ctx.fillText(txt, x + width / 2, py - 10, width - 4);
  }
  for (const row of timelineEvents.value) {
    if (drag?.marker === row && drag.moved) continue;
    if (row.tick < first) continue;
    if (row.tick > last) break;
    if (v.compact) {
      ctx.fillStyle = eventColors[row.kind];
      ctx.fillRect(right + 1, y(row.tick) - 3, 5, 6);
    } else tag(row);
  }
  if (drag?.marker && drag.moved && drag.destination !== undefined) {
    const y = v.y(drag.destination);
    line(ctx, left, y, right, y, eventColors[drag.marker.kind], 1.5);
    tag({ ...drag.marker, tick: drag.destination });
  }
}

function drawGrid(ctx: CanvasRenderingContext2D, v: View) {
  const { w, h, top, bottom, left, right, x, y, first, last } = v;
  ctx.fillStyle = '#17181c';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#1e1f22';
  ctx.fillRect(left, top, right - left, bottom - top);
  if (!v.compact && !props.hideWave) drawWave(ctx, v);
  ctx.fillStyle = '#b9bbc3';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '500 ' + (v.compact ? 11 : 12) + 'px system-ui, sans-serif';
  for (let i = 0; i <= 12; i++) {
    if (i < 12) ctx.fillText(String(i + 1), x(i + 0.5), top * 0.52);
    line(
      ctx,
      Math.floor(x(i)) + 0.5,
      top,
      Math.floor(x(i)) + 0.5,
      bottom,
      i % 2 ? '#414247' : '#67686c',
    );
  }
  line(ctx, left, top, right, top, '#525459');
  let labelY = Infinity;
  ctx.fillStyle = '#eeeeef';
  ctx.font = '600 ' + (v.compact ? 11 : 14) + 'px system-ui,sans-serif';
  const stride = step.value * Math.max(1, Math.ceil(5 / (v.scale * step.value)));
  for (let m = grid.value.atTick(Math.floor(first)).measure; ; m++) {
    const { start, length, beatLength } = grid.value.atMeasure(m);
    if (start > last || length <= 0) break;
    const py = y(start);
    if (start >= first && labelY - py > 16) {
      ctx.fillText(String(m + 1).padStart(2, '0'), left - (v.compact ? 19 : 28), py, 26);
      labelY = py;
    }
    if (start >= first) line(ctx, left - 9, py, right + 6, py, '#bcbec4', 1.4);
    for (
      let t = start + Math.max(1, Math.ceil((first - start) / stride)) * stride;
      t < start + length && t <= last;
      t += stride
    ) {
      const row = Math.floor(y(t)) + 0.5;
      line(ctx, left, row, right, row, (t - start) % beatLength === 0 ? '#7d7f85' : '#3b3d41');
    }
  }
  drawEvents(ctx, v);
  const cursor = v.y(props.tick);
  line(ctx, left, cursor, right, cursor, '#de3b3b', 2.5);
  ctx.beginPath();
  ctx.moveTo(left - 10, cursor - 6);
  ctx.lineTo(left + 1, cursor);
  ctx.lineTo(left - 10, cursor + 6);
  ctx.fillStyle = '#ef4343';
  ctx.fill();
}

function connector(
  ctx: CanvasRenderingContext2D,
  v: View,
  from: Point,
  to: Point,
  color: string,
  selected: boolean,
) {
  const x1 = v.x(from.lane + from.width / 2),
    x2 = v.x(to.lane + to.width / 2);
  const y1 = v.y(from.tick),
    y2 = v.y(to.tick);
  const a = halfWidth(v, from),
    b = halfWidth(v, to);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x1 - a, y1);
  const control = (side: number) =>
    from.ease === 'in'
      ? x1 + side * a
      : from.ease === 'out'
        ? x2 + side * b
        : (x1 + x2 + side * (a + b)) / 2;
  ctx.quadraticCurveTo(control(-1), (y1 + y2) / 2, x2 - b, y2);
  ctx.lineTo(x2 + b, y2);
  ctx.quadraticCurveTo(control(1), (y1 + y2) / 2, x1 + a, y1);
  ctx.closePath();
  ctx.fillStyle = color + (selected ? '86' : '52');
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = color + '9a';
  ctx.stroke();
  ctx.restore();
}

function keycap(
  ctx: CanvasRenderingContext2D,
  v: View,
  p: Point,
  hold: boolean,
  selected: boolean,
  small: boolean,
  thickness = v.thickness,
) {
  const y = v.y(p.tick);
  if (y < v.top - v.thickness || y > v.bottom + v.thickness) return;
  const cx = v.x(p.lane + p.width / 2);
  const type = 'type' in p ? p.type : null;
  const guide = type === 'guide' || ('start_type' in p && p.start_type === 'guide');
  const faded =
    type === 'hidden' || type === 'skip' || ('start_type' in p && p.start_type === 'hidden');
  const color = guide ? '#a09bff' : keyTint(p, hold);
  const width = (small ? 1.3 : 2) * halfWidth(v, p);
  const h = thickness * (small ? 0.54 : 1);
  ctx.save();
  ctx.translate(cx, y);
  if (faded || guide) {
    ctx.strokeStyle = selected ? '#fff' : color;
    ctx.fillStyle = guide ? '#a098ff73' : '#1b1e25c0';
    if (type === 'skip') ctx.setLineDash([3, 2]);
    ctx.lineWidth = selected ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.roundRect(-width / 2, -h / 2, width, h, 3);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (selected) {
    ctx.strokeStyle = '#94baff';
    ctx.fillStyle = '#344772b3';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-width / 2 - 1.5, -h / 2 - 2, width + 3, h + 4, 4);
    ctx.fill();
    ctx.stroke();
  }
  drawCap(ctx, skin, p, hold, small, width, small ? thickness * 0.68 : h);
  let labelY = -h / 2 - 5;
  if (p.flick !== 'none') {
    const arrowHeight = Math.min(width * 0.84, Math.max(8, h * 1.18));
    drawArrow(ctx, skin, p, arrowHeight, h * 0.17);
    labelY = -arrowHeight - h * 0.17 - 3;
  }
  if (p.speed !== 1) {
    ctx.fillStyle = p.speed < 0 ? '#ffe593' : '#b7eeff';
    ctx.font = '600 10px system-ui';
    ctx.fillText('×' + Number(p.speed.toFixed(3)), 0, labelY, Math.max(width, 26));
  }
  ctx.restore();
}

function guides(ctx: CanvasRenderingContext2D, v: View) {
  const pos = drag?.pos ?? hover;
  if (
    !pos ||
    props.playing ||
    props.tool === 'select' ||
    props.tool === 'erase' ||
    drag?.mode === 'seek' ||
    drag?.mode === 'event' ||
    drag?.mode === 'box' ||
    drag?.mode === 'erase'
  )
    return;
  if (!drag && (pos.x < v.left || pos.x >= v.right || pos.y < v.top || pos.y > v.bottom + 10))
    return;
  const lane = v.column(pos.x, props.width);
  const tick = snapped(grid.value, v.time(pos.y), step.value);
  const y = v.y(tick);
  ctx.save();
  if (
    !drag &&
    !isEventTool(props.tool) &&
    props.tool !== 'step' &&
    !hitTest(props.chart.notes, v, pos, false, props.snap > 0 ? step.value : Infinity)
  ) {
    const p: Point = {
      tick,
      lane,
      width: props.width,
      speed: 1,
      critical: props.tool === 'critical',
      friction: props.tool === 'trace',
      flick: props.tool === 'flick' ? 'up' : 'none',
    };
    ctx.fillStyle = '#dde6ff13';
    ctx.fillRect(v.x(lane), v.top, v.lane * p.width, v.bottom - v.top);
    ctx.globalAlpha = 0.62;
    keycap(ctx, v, p, props.tool === 'hold' || props.tool === 'guide', false, false);
  }
  ctx.setLineDash([3, 3]);
  line(ctx, v.left, y, v.right, y, '#e6ecff9d');
  ctx.restore();
}

function paint() {
  frame = 0;
  const el = canvas.value;
  const ctx = el?.getContext('2d');
  const v = drag?.view ?? view.value;
  if (!el || !ctx || !v.w || !v.h) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(v.w * dpr),
    h = Math.round(v.h * dpr);
  if (el.width !== w || el.height !== h) {
    el.width = w;
    el.height = h;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawGrid(ctx, v);
  const selected = new Set(drag?.ids ?? props.selected);
  const replaced = drag?.mode === 'erase' || (drag?.mode === 'move' && drag.ghost.length);
  const notes = props.chart.notes.filter(
    (n) =>
      !(replaced && selected.has(n.id)) &&
      n.tick <= v.last &&
      (n.type === 'hold' ? n.end.tick : n.tick) >= v.first,
  );
  if (drag) notes.push(...drag.ghost);
  ctx.save();
  ctx.beginPath();
  ctx.rect(v.left, v.top - 6, v.right - v.left, v.bottom - v.top + 18);
  ctx.clip();
  guides(ctx, v);
  for (const n of notes) {
    if (n.type !== 'hold') continue;
    const pts = controls(n);
    for (let i = 1; i < pts.length; i++) {
      if (pts[i].tick < v.first || pts[i - 1].tick > v.last) continue;
      connector(
        ctx,
        v,
        pts[i - 1],
        pts[i],
        n.start_type === 'guide' ? '#9189ff' : n.critical ? '#ffda60' : '#60f6c4',
        selected.has(n.id),
      );
    }
  }
  const heights = keyHeights(notes, v);
  for (const n of notes) {
    const active = selected.has(n.id);
    keycap(ctx, v, n, n.type === 'hold', active, false, heights.get(n));
    if (n.type === 'hold') {
      for (const p of n.steps) keycap(ctx, v, p, true, active, true, heights.get(p));
      keycap(ctx, v, n.end, true, active, false, heights.get(n.end));
    }
  }
  if (drag?.mode === 'box') {
    const { start, pos } = drag;
    ctx.fillStyle = '#7088ff33';
    ctx.strokeStyle = '#a0b1ff';
    ctx.lineWidth = 1;
    ctx.fillRect(start.x, start.y, pos.x - start.x, pos.y - start.y);
    ctx.strokeRect(start.x, start.y, pos.x - start.x, pos.y - start.y);
  }
  ctx.restore();
}

function position(e: PointerEvent): Position {
  const rect = canvas.value!.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}
function cancel() {
  drag = undefined;
  hover = undefined;
  requestPaint();
}
function begin(e: PointerEvent) {
  if (drag || !e.isPrimary || ![0, 1, 2].includes(e.button)) return;
  const v = view.value;
  const start = position(e);
  const marker = markers.find(
    (m) => start.x >= m.left && start.x <= m.right && start.y >= m.top && start.y <= m.bottom,
  );
  if (e.button === 0 && marker && !props.playing) {
    if (e.pointerType !== 'touch') canvas.value!.setPointerCapture(e.pointerId);
    drag = {
      pointer: e.pointerId,
      mode: 'event',
      view: v,
      start,
      pos: start,
      ids: props.selected,
      ghost: [],
      moved: false,
      marker: marker.row,
      destination: marker.row.tick,
    };
    return;
  }
  const seek = start.x < v.left || start.x >= v.right || e.button === 1 || props.playing;
  if (!seek && (start.y < v.top || start.y > v.bottom + 10 || start.x >= v.right)) return;
  const multi = e.shiftKey || e.ctrlKey || e.metaKey;
  const placing = !multi && props.tool !== 'select' && props.tool !== 'erase';
  const hit = seek
    ? undefined
    : hitTest(
        props.chart.notes,
        v,
        start,
        e.pointerType !== 'mouse',
        placing && props.snap > 0 ? step.value : Infinity,
      );
  const handle = hit ? handleAt(hit, v, start, e.pointerType !== 'mouse') : undefined;
  if (
    e.button === 2 &&
    hit?.type === 'hold' &&
    handle &&
    handle.index > 0 &&
    handle.index <= hit.steps.length
  ) {
    const steps = hit.steps.filter((_, i) => i !== handle.index - 1);
    emit(
      'edit',
      props.chart.notes.map((n) => (n === hit ? { ...hit, steps } : n)),
      [hit.id],
    );
    return;
  }
  if (!seek && placing && e.button === 0) {
    const t = snapped(grid.value, v.time(start.y), step.value);
    if (isEventTool(props.tool)) {
      emit('event', props.tool, t);
      return;
    }
    try {
      let next: Note | undefined;
      if (props.tool === 'step') {
        if (hit?.type !== 'hold') throw Error('请点击长按路径添加中继点。');
        next = putStep(hit, t, v.column(start.x, props.width), props.width);
      } else if (hit && props.tool === 'critical')
        next = updateNote(hit, { critical: !hit.critical });
      else if (hit && props.tool === 'trace') {
        if (hit.type === 'hold' && t === hit.end.tick && hit.end.type === 'normal')
          next = { ...hit, end: { ...hit.end, friction: !hit.end.friction } };
        else if (hit.type !== 'hold' || hit.start_type === 'normal')
          next = updateNote(hit, { friction: !hit.friction });
        else throw Error('隐藏或引导起点不能添加描点。');
      } else if (hit && props.tool === 'flick') {
        const dir = hit.type === 'hold' ? hit.end.flick : hit.flick;
        next = updateNote(hit, {
          flick: ({ none: 'up', up: 'left', left: 'right', right: 'none' } as const)[dir],
        });
      } else if (hit?.type === 'hold' && props.tool === 'guide')
        next = setGuide(hit, hit.start_type !== 'guide');
      if (next) {
        const updated = next;
        emit(
          'edit',
          props.chart.notes.map((n) => (n === hit ? updated : n)),
          [updated.id],
        );
        return;
      }
    } catch (err) {
      emit('error', err instanceof Error ? err.message : '暂时无法编辑。');
      return;
    }
  }
  let ids: string[] = [];
  let mode: Gesture['mode'];
  if (seek) mode = 'seek';
  else if (props.tool === 'erase' || e.button === 2) mode = 'erase';
  else if (hit) {
    if (multi) {
      emit(
        'select',
        props.selected.includes(hit.id)
          ? props.selected.filter((id) => id !== hit.id)
          : [...props.selected, hit.id],
      );
      return;
    }
    mode = 'move';
    ids = props.selected.includes(hit.id) ? props.selected : [hit.id];
  } else if (multi || props.tool === 'select') {
    mode = 'box';
    ids = multi ? props.selected : [];
  } else mode = 'draw';
  if (e.pointerType !== 'touch') canvas.value!.setPointerCapture(e.pointerId);
  drag = {
    pointer: e.pointerId,
    mode,
    view: v,
    start,
    pos: start,
    ids,
    handle:
      mode === 'move' && props.tool === 'select' && !e.altKey && ids.length === 1
        ? handle
        : undefined,
    ghost: [],
    moved: false,
  };
  update(e);
}

function update(e: PointerEvent) {
  const g = drag;
  if (!g && e.pointerType === 'mouse') {
    const pos = position(e);
    hover = e.shiftKey || e.ctrlKey || e.metaKey ? undefined : pos;
    const v = view.value;
    const overTrack = pos.x >= v.left && pos.x < v.right;
    const note =
      overTrack && props.tool === 'select' && !props.playing
        ? hitTest(props.chart.notes, v, pos)
        : undefined;
    const handle =
      note && !e.altKey && (!props.selected.includes(note.id) || props.selected.length === 1)
        ? handleAt(note, v, pos)
        : undefined;
    canvas.value!.style.cursor = !overTrack
      ? 'ns-resize'
      : handle && handle.part !== 'center'
        ? 'ew-resize'
        : note
          ? 'move'
          : '';
    requestPaint();
    return;
  }
  if (!g || e.pointerId !== g.pointer) return;
  const { start, view: v } = g;
  const pos = position(e);
  g.pos = pos;
  const dx = pos.x - start.x,
    dy = pos.y - start.y;
  g.moved ||= Math.hypot(dx, dy) > 3;
  const snap = (y: number) => snapped(grid.value, v.time(y), step.value);
  const tick = snap(pos.y);
  try {
    switch (g.mode) {
      case 'event': {
        const row = g.marker!;
        const target = snap(v.y(row.tick) + dy);
        if (row.kind === 'meter') {
          const bar = grid.value.atTick(target);
          g.destination = target - bar.offset + (bar.offset >= bar.length / 2 ? bar.length : 0);
        } else g.destination = target;
        break;
      }
      case 'seek':
        emit('seek', tick);
        break;
      case 'erase': {
        const n = hitTest(props.chart.notes, v, pos, e.pointerType !== 'mouse');
        if (n && !g.ids.includes(n.id)) g.ids.push(n.id);
        break;
      }
      case 'box': {
        if (!g.moved) break;
        const matches = props.chart.notes.filter((n) =>
          controls(n).some(
            (p) =>
              v.y(p.tick) >= Math.min(pos.y, start.y) &&
              v.y(p.tick) <= Math.max(pos.y, start.y) &&
              v.x(p.lane + p.width) >= Math.min(start.x, pos.x) &&
              v.x(p.lane) <= Math.max(start.x, pos.x),
          ),
        );
        g.ids = [
          ...new Set([
            ...(e.shiftKey || e.ctrlKey || e.metaKey ? props.selected : []),
            ...matches.map((n) => n.id),
          ]),
        ];
        break;
      }
      case 'move': {
        if (!g.moved) break;
        const ids = new Set(g.ids);
        const original = props.chart.notes.filter((n) => ids.has(n.id));
        if (g.handle && original.length === 1) {
          const result = dragHandle(
            original[0],
            g.handle,
            tick - snap(start.y),
            Math.round(dx / v.lane),
            step.value,
          );
          g.ghost = result === original[0] ? [] : [result];
          break;
        }
        const { dt, dl } = moveBounds(original, tick - snap(start.y), Math.round(dx / v.lane));
        g.ghost = dt || dl ? original.map((n) => moveNote(n, dt, dl)) : [];
        break;
      }
      case 'draw': {
        const lane = v.column(pos.x, props.width);
        const from = snap(start.y);
        const origin = v.column(start.x, props.width);
        const note =
          props.tool === 'hold' || props.tool === 'guide'
            ? tick < from
              ? makeNote(props.tool, tick, lane, props.width, from, origin)
              : makeNote(
                  props.tool,
                  from,
                  origin,
                  props.width,
                  tick === from ? from + Math.max(480, step.value) : tick,
                  lane,
                )
            : makeNote(props.tool, tick, lane, props.width);
        g.ghost = [note];
        g.ids = [note.id];
        break;
      }
    }
  } catch (error) {
    cancel();
    emit('error', error instanceof Error ? error.message : '无法编辑此处的音符。');
  }
  requestPaint();
}
function finish(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.pointer) return;
  if (drag.mode !== 'seek') update(e);
  const g = drag;
  if (!g) return;
  cancel();
  if (g.mode === 'seek') return;
  if (g.mode === 'event' && g.marker) {
    if (!g.moved) emit('event', g.marker.kind, g.marker.tick);
    else if (g.destination !== undefined && g.destination !== g.marker.tick) {
      try {
        emit('changed', placeEvent(props.chart, g.marker, true, g.destination));
      } catch (err) {
        emit('error', err instanceof Error ? err.message : '事件无法移动。');
      }
    }
    return;
  }
  const changed = new Set(g.ids);
  if (g.mode === 'erase') {
    if (changed.size)
      emit(
        'edit',
        props.chart.notes.filter((n) => !changed.has(n.id)),
        props.selected.filter((id) => !changed.has(id)),
      );
  } else if (g.ghost.length) {
    const kept =
      g.mode === 'move' ? props.chart.notes.filter((n) => !changed.has(n.id)) : props.chart.notes;
    emit('edit', [...kept, ...g.ghost], g.ids);
  } else {
    emit('select', g.ids);
    if (g.mode === 'box' && !g.moved && !g.ids.length)
      emit('seek', snapped(grid.value, g.view.time(g.pos.y), step.value));
  }
}

// A second finger changes the gesture to navigation. Defer the first tap so
// picking up the other finger cannot leave a note, event or deletion behind.
const touches = new Map<number, Position>();
let waiting: PointerEvent | undefined;
let pinch: { view: View; start: Position[]; tick: number; zoom: number } | undefined;
function down(e: PointerEvent) {
  if (e.pointerType !== 'touch') {
    if (!touches.size) begin(e);
    return;
  }
  canvas.value!.setPointerCapture(e.pointerId);
  touches.set(e.pointerId, position(e));
  if (touches.size === 1 && !pinch) {
    waiting = e;
    return;
  }
  waiting = undefined;
  cancel();
  if (touches.size === 2)
    pinch = { view: view.value, start: [...touches.values()], tick: props.tick, zoom: props.zoom };
}
function move(e: PointerEvent) {
  if (e.pointerType !== 'touch') {
    if (!touches.size) update(e);
    return;
  }
  if (!touches.has(e.pointerId)) return;
  touches.set(e.pointerId, position(e));
  if (pinch) {
    if (touches.size === 2) {
      const next = pinchView(pinch.view, pinch.tick, pinch.zoom, pinch.start, [
        ...touches.values(),
      ]);
      emit('zoom', next.zoom);
      emit('seek', next.tick);
    }
    return;
  }
  if (waiting) {
    if (Math.hypot(e.clientX - waiting.clientX, e.clientY - waiting.clientY) < 6) return;
    begin(waiting);
    waiting = undefined;
  }
  update(e);
}
function up(e: PointerEvent) {
  if (e.pointerType !== 'touch') {
    if (!touches.size) finish(e);
    return;
  }
  if (!touches.delete(e.pointerId)) return;
  if (!pinch) {
    const tap = waiting;
    waiting = undefined;
    if (tap) begin(tap);
    finish(tap ?? e);
  }
  if (!touches.size) pinch = undefined;
}
function abandon(e: PointerEvent) {
  if (touches.delete(e.pointerId)) {
    waiting = undefined;
    if (!touches.size) pinch = undefined;
  }
  if (drag?.pointer === e.pointerId) cancel();
}
function scroll(e: WheelEvent) {
  if (drag || e.ctrlKey || e.metaKey) return;
  e.preventDefault();
  const factor = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? view.value.h : 1;
  emit('seek', Math.max(0, Math.round(props.tick + (e.deltaY * factor) / view.value.scale)));
}
</script>

<template>
  <div class="pulse-roll">
    <canvas
      ref="canvas"
      :class="{ erasing: tool === 'erase', selecting: tool === 'select' }"
      aria-label="十二轨制谱画布，滚轮移动时间，拖动左侧小节尺定位，Shift 多选，右键删除"
      @pointerdown.prevent="down"
      @pointermove="move"
      @pointerup="up"
      @pointercancel="abandon"
      @pointerleave="!drag && cancel()"
      @lostpointercapture="abandon"
      @contextmenu.prevent
      @wheel="scroll"
    />
  </div>
</template>

<style scoped>
.pulse-roll {
  position: relative;
  min-width: 0;
  min-height: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #17181c;
}
canvas {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  cursor: crosshair;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}
canvas.selecting {
  cursor: default;
}
canvas.erasing {
  cursor: not-allowed;
}
</style>
