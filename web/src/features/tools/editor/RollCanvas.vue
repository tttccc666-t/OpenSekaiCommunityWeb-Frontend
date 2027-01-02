<script setup lang="ts">
import { tr } from '../../../i18n';

// SPDX-License-Identifier: AGPL-3.0-only
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { particleSheet } from './particleSheet';
import { trailTexture, usePreviewAssets } from './previewAssets';
import { drawGuide, guideGrip } from './guideRibbon';
import type { TimelineTarget } from './TimelineMenu.vue';
import LiveCursors from './live/LiveCursors.vue';
import { chartPoint, rollPosition, type MemberView, type Presence } from './live/coordinates';
import type { HitCue, soundIndex } from './audition';
import { drawFlashes, type Flash } from './rollEffects';
import { drawHand, hintFor, type HandHints } from './handHints';
import { drawRibbon, drawTouchKey } from './sekaiPainter';
import { isPan, stampNote, stampStep, type Stamp } from './sekai';
import { drawCap, drawArrow, keyTint, useNoteSkin, type SkinId } from './noteSkins';
import { meterGrid, gridClock } from '../engine/timing.js';
import { events, placeEvent, eventLabel, eventColors, type EventPoint } from './events';
import {
  isEventTool,
  putStep,
  isGuide,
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
  holdShape,
  visibleControls,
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
  hints?: HandHints;
  skin: SkinId;
  guideAlpha: number;
  sekai?: boolean;
  locked?: boolean;
  spectator?: boolean;
  stamp?: Stamp;
  audio?: AudioBuffer | null;
  tool: Tool;
  selected: string[];
  width: number;
  snap: number;
  zoom: number;
  tick: number;
  playing: boolean;
  playTime: number;
  effects: boolean;
  simpleEffects: boolean;
  strike?: HitCue;
  cues?: ReturnType<typeof soundIndex>;
  hideWave?: boolean;
  presence?: Presence;
  reveal?: import('./live/replay').Reveal;
  camera?: MemberView;
}>();
const emit = defineEmits<{
  event: [kind: EventTool, tick: number];
  changed: [chart: EditorChart];
  seek: [tick: number];
  zoom: [percent: number];
  select: [ids: string[]];
  context: [target: TimelineTarget];
  edit: [notes: Note[], ids: string[], note?: Note, point?: Point];
  error: [message: string];
}>();

const skin = useNoteSkin(() => props.skin, requestPaint);
let dpr = 1;
const canvas = ref<HTMLCanvasElement>();
const size = shallowRef({ w: 0, h: 0 });
const grid = computed(() => meterGrid(props.chart.meters));
const clock = computed(() => gridClock(props.chart.bpms, props.chart.metadata.offset_ms));
const wave = computed(() => (props.audio ? peaks(props.audio) : undefined));
let hover: Position | undefined;
const step = computed(() => (props.snap > 0 ? Math.max(1, Math.round(1920 / props.snap)) : 1));
const view = computed(() =>
  viewport(
    size.value.w,
    size.value.h,
    props.tick,
    props.zoom,
    props.sekai,
    isEventTool(props.tool),
    props.camera,
  ),
);
watch(
  [view, () => props.presence],
  ([v, presence]) => {
    if (!presence || !v.h || props.camera) return;
    presence.camera({ tick: props.tick, first: v.first, span: v.last - v.first });
  },
  { immediate: true },
);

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
const drawn = shallowRef<View>();
let pointer: PointerEvent | undefined;
function pointAt(e?: PointerEvent) {
  if (props.camera && e) return;
  pointer = e;
  if (!props.presence || !canvas.value) return;
  const v = drag?.view ?? view.value;
  props.presence.point(e ? chartPoint(v, position(e), e.pointerType === 'touch') : null);
}
function leave(e: PointerEvent) {
  if (drag || e.pointerType === 'touch') return;
  pointAt();
  cancel();
}
watch(
  () => props.presence,
  () => {
    pointer = undefined;
  },
);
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
  pointAt();
  observer.disconnect();
  cancelAnimationFrame(frame);
  stopPan();
});
watch(
  () => props.chart,
  (next, before) => {
    // A different user's edit on another lane must not cancel an in-progress drag.
    if (props.presence && drag && next.meters === before.meters && drag.mode !== 'event') {
      const moving = new Set(drag.ids);
      const prev = before.notes.filter((n) => moving.has(n.id));
      const current = next.notes.filter((n) => moving.has(n.id));
      if (current.length === prev.length && prev.every((n, i) => current[i] === n)) {
        requestPaint();
        return;
      }
      emit('error', tr('协作者已修改正在拖动的音符，请重试。'));
    }
    cancel();
    stopPan();
  },
);
watch(
  () => [
    props.audio,
    props.selected,
    props.tool,
    props.stamp,
    props.sekai,
    props.locked,
    props.playing,
    props.hideWave,
    props.zoom,
    props.snap,
    props.width,
  ],
  () => {
    drag = undefined;
    hover = undefined;
    stopPan();
    requestPaint();
  },
);
watch(view, requestPaint);
watch(() => props.hints, requestPaint);
watch(() => props.reveal, requestPaint);
watch(() => props.guideAlpha, requestPaint);
watch(
  () => !!props.camera,
  (on) => {
    if (!on) return;
    pointAt();
    stopPan();
    cancel();
    touches.clear();
    pinch = waiting = undefined;
  },
);

const effectTexture = usePreviewAssets(requestPaint);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let flashes: Flash[] = [];
watch(
  () => props.effects && !props.simpleEffects,
  (enabled) => {
    if (enabled && !reducedMotion.matches) effectTexture(particleSheet);
  },
  { immediate: true },
);
function flash(cue: HitCue, playing: boolean) {
  flashes.push({ cue, playing, born: performance.now() });
  if (flashes.length > 32) flashes.shift();
  requestPaint();
}
watch(
  () => props.strike,
  (cue) => {
    if (cue && props.effects && !props.playing && !reducedMotion.matches) flash(cue, false);
  },
);
// Read the real playhead, never the audio scheduler's look-ahead window.
watch(
  () => [props.playing, props.playTime, props.effects] as const,
  ([on, now, enabled], [was, previous, active]) => {
    if (
      !on ||
      !enabled ||
      !was ||
      !active ||
      now < previous ||
      now - previous > 0.3 ||
      reducedMotion.matches
    ) {
      if (flashes.length) requestPaint();
      flashes = [];
      if (!on || !enabled || reducedMotion.matches) return;
      // On resume only include the beat at the playback origin. A stale
      // judgement just before a seek must not trigger a second flash.
      const start = !was && previous <= now && now - previous < 0.05 ? previous : now;
      previous = start - 2e-7;
    }
    for (const cue of props.cues?.(previous + 1e-7, now + 1e-7, true) ?? []) flash(cue, true);
  },
);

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
function markerAt(pos: Position) {
  return markers.find(
    (m) => pos.x >= m.left && pos.x <= m.right && pos.y >= m.top && pos.y <= m.bottom,
  );
}
function drawEvents(ctx: CanvasRenderingContext2D, v: View) {
  const { left, right, first, last, y } = v;
  const full = left >= 122;
  markers.length = 0;
  ctx.font = 'bold 11px system-ui,sans-serif';
  // A shared tick may have both a time signature and a tempo change.
  const occupied: number[] = [];
  function tag(row: EventPoint) {
    const { tick, kind } = row;
    if (v.eventRail) {
      const py = y(tick);
      const x = right + 5,
        w = v.w - x - 3;
      const top = Math.min(v.h - 29, Math.max(1, py - 14));
      const color = eventColors[kind];
      // Only the selected event family gets draggable labels, leaving the
      // notes visible even when several events start at the very same tick.
      line(ctx, right, py, right + 4, py, color, 2);
      if (markers.some((m) => m.top < top + 29 && m.bottom > top - 1)) return;
      markers.push({ left: x, right: x + w, top, bottom: top + 28, row });
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(x, top, w, 28, 6);
      ctx.fill();
      ctx.fillStyle = '#161734';
      ctx.fillText(eventLabel(row), x + w / 2, top + 14, w - 5);
      return;
    }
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
    if (v.eventRail && row.kind === props.tool) tag(row);
    else if (v.compact) {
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
  const mobile = props.sekai;
  ctx.fillStyle = mobile ? '#202044' : '#17181c';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = mobile ? '#151533' : '#1e1f22';
  ctx.fillRect(left, top, right - left, bottom - top);
  if (mobile) {
    const track = ctx.createLinearGradient(0, 0, 0, h);
    track.addColorStop(0, '#12142f');
    track.addColorStop(0.76, '#262849');
    track.addColorStop(1, '#171832');
    ctx.fillStyle = track;
    ctx.fillRect(left, 0, right - left, h);
    if (y(0) < bottom) {
      ctx.fillStyle = '#0f1024';
      ctx.fillRect(left, y(0), right - left, bottom - y(0));
    }
  }
  if (!v.compact && !props.hideWave) drawWave(ctx, v);
  ctx.fillStyle = '#b9bbc3';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '500 ' + (v.compact ? 11 : 12) + 'px system-ui, sans-serif';
  for (let i = 0; i <= 12; i++) {
    if (!mobile && i < 12) ctx.fillText(String(i + 1), x(i + 0.5), top * 0.52);
    line(
      ctx,
      Math.floor(x(i)) + 0.5,
      top,
      Math.floor(x(i)) + 0.5,
      bottom,
      mobile ? (i % 6 === 0 ? '#f6f6ffda' : '#555577') : i % 2 ? '#414247' : '#67686c',
      mobile && (i === 0 || i === 12) ? 2 : 1,
    );
  }
  line(ctx, left, top, right, top, '#525459');
  let labelY = Infinity;
  ctx.fillStyle = '#eeeeef';
  ctx.font =
    '600 ' +
    (mobile ? Math.min(16, Math.floor(left * 0.39)) : v.compact ? 11 : 14) +
    'px system-ui,sans-serif';
  const stride = step.value * Math.max(1, Math.ceil(5 / (v.scale * step.value)));
  for (let m = grid.value.atTick(Math.max(0, Math.floor(first))).measure; ; m++) {
    const { start, length, beatLength } = grid.value.atMeasure(m);
    if (start > last || length <= 0) break;
    const py = y(start);
    if (start >= first && labelY - py > 16) {
      ctx.fillText(
        String(m + 1).padStart(mobile ? 3 : 2, '0'),
        mobile ? left / 2 : left - (v.compact ? 19 : 28),
        py,
        mobile ? left - 6 : 26,
      );
      labelY = py;
    }
    if (start >= first)
      line(ctx, left - (mobile ? 4 : 9), py, right + 6, py, mobile ? '#fafaff' : '#bcbec4', 1.4);
    for (
      let t = start + Math.max(1, Math.ceil((first - start) / stride)) * stride;
      t < start + length && t <= last;
      t += stride
    ) {
      const row = Math.floor(y(t)) + 0.5;
      line(
        ctx,
        left,
        row,
        right,
        row,
        (t - start) % beatLength === 0
          ? mobile
            ? '#5e6393'
            : '#7d7f85'
          : mobile
            ? '#30335d'
            : '#3b3d41',
      );
    }
  }
  if (!v.eventRail) drawEvents(ctx, v);
  const cursor = v.y(props.tick);
  if (mobile) {
    ctx.save();
    ctx.shadowBlur = 10;
    ctx.shadowColor = '#ff2897';
    line(ctx, left - 2, cursor, w, cursor, '#ff5fbc', 3);
    line(ctx, left - 2, cursor, w, cursor, '#fff2fe', 1.25);
    ctx.restore();
    return;
  }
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
  hold: Extract<Note, { type: 'hold' }>,
  selected: boolean,
) {
  const color = hold.critical ? '#ffda60' : '#60f6c4';
  const x1 = v.x(from.lane + from.width / 2),
    x2 = v.x(to.lane + to.width / 2);
  const y1 = v.y(from.tick),
    y2 = v.y(to.tick);
  const a = halfWidth(v, from),
    b = halfWidth(v, to);
  ctx.save();
  if (props.sekai) drawRibbon(ctx, v, from, to, hold.critical, selected);
  else {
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
  }
  if (
    props.playing &&
    props.effects &&
    !reducedMotion.matches &&
    from.tick <= props.tick &&
    props.tick < to.tick
  ) {
    const t = (props.tick - from.tick) / (to.tick - from.tick);
    const eased = from.ease === 'in' ? t * t : from.ease === 'out' ? t * (2 - t) : t;
    const centre = x1 + (x2 - x1) * eased;
    const span = a + (b - a) * eased;
    const y = v.y(props.tick);
    ctx.globalCompositeOperation = 'lighter';
    if (!props.simpleEffects) {
      ctx.shadowBlur = 16;
      ctx.shadowColor = color;
      line(ctx, centre - span, y, centre + span, y, color + 'ab', 9);
    }
    line(ctx, centre - span, y, centre + span, y, '#ffffff', 3);
  }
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
  authored = p,
) {
  const y = v.y(p.tick);
  if (y < v.top - v.thickness || y > v.bottom + v.thickness) return;
  const cx = v.x(p.lane + p.width / 2);
  const type = 'type' in p ? p.type : null;
  const faded =
    type === 'hidden' || type === 'skip' || ('start_type' in p && p.start_type === 'hidden');
  const color = keyTint(p, hold);
  const width = (small ? 1.3 : 2) * halfWidth(v, p);
  const h = thickness * (small ? 0.54 : 1);
  const mark =
    props.hints && (!faded || type === 'skip')
      ? hintFor(props.hints, authored, hold, small)
      : undefined;
  ctx.save();
  if (props.sekai) {
    ctx.translate(Math.round(cx * dpr) / dpr, Math.round(y * dpr) / dpr);
    const face =
      type === 'skip' ? 'skip' : faded ? 'hidden' : small ? 'step' : hold ? 'hold' : 'tap';
    drawTouchKey(ctx, skin, p, face, 2 * halfWidth(v, p), thickness, selected);
    if (mark) drawHand(ctx, mark, 0, 0, width, h);
    if (p.speed !== 1) {
      ctx.fillStyle = '#fff';
      ctx.font = '700 11px system-ui';
      ctx.fillText(
        '×' + Number(p.speed.toFixed(3)),
        0,
        -thickness * (p.flick !== 'none' ? 2 : 0.75) - 3,
        Math.max(width, 26),
      );
    }
    ctx.restore();
    return;
  }
  ctx.translate(cx, y);
  if (faded) {
    ctx.strokeStyle = selected ? '#fff' : color;
    ctx.fillStyle = '#1b1e25c0';
    if (type === 'skip') ctx.setLineDash([3, 2]);
    ctx.lineWidth = selected ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.roundRect(-width / 2, -h / 2, width, h, 3);
    ctx.fill();
    ctx.stroke();
    if (mark) {
      ctx.setLineDash([]);
      drawHand(ctx, mark, 0, 0, width, h);
    }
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
  if (mark) drawHand(ctx, mark, 0, 0, width, h);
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
    props.locked ||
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
      critical: props.stamp?.gold ?? props.tool === 'critical',
      friction: props.stamp?.trace ?? props.tool === 'trace',
      flick: props.stamp?.direction ?? (props.tool === 'flick' ? 'up' : 'none'),
    };
    ctx.fillStyle = '#dde6ff13';
    ctx.fillRect(v.x(lane), v.top, v.lane * p.width, v.bottom - v.top);
    ctx.globalAlpha = 0.62;
    if (props.tool === 'guide') guideGrip(ctx, v, p);
    else keycap(ctx, v, p, props.tool === 'hold', false, false);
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
  if (drawn.value !== v) {
    drawn.value = v;
    if (pointer) pointAt(pointer);
  }
  dpr = Math.min(props.sekai ? 3 : 2, window.devicePixelRatio || 1);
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
  const reveal = props.reveal;
  const notes = props.chart.notes.filter(
    (n) =>
      !reveal?.hide.has(n.id) &&
      !(replaced && selected.has(n.id)) &&
      n.tick <= v.last &&
      (n.type === 'hold' ? n.end.tick : n.tick) >= v.first,
  );
  if (reveal)
    notes.push(
      ...reveal.restore.filter(
        (n) => n.tick <= v.last && (n.type === 'hold' ? n.end.tick : n.tick) >= v.first,
      ),
    );
  function clip(note: Note, pen: CanvasRenderingContext2D) {
    const t = reveal?.clip.get(note.id);
    if (t === undefined) return false;
    const y = Math.max(-8, Math.min(v.h + 8, v.y(t)));
    pen.save();
    pen.beginPath();
    pen.rect(0, y, v.w, v.h + 8 - y);
    pen.clip();
    return true;
  }
  if (drag) notes.push(...drag.ghost);
  ctx.save();
  ctx.beginPath();
  ctx.rect(v.left, v.top - 6, v.right - v.left, v.bottom - v.top + 18);
  ctx.clip();
  guides(ctx, v);
  // Guides are a background layer, never keycaps or neighbours that
  // compress the height of a playable key. Import order must not matter.
  const playable: Note[] = [];
  const editable = !props.playing && !props.locked;
  const over =
    editable && !drag && hover && props.tool === 'select' ? hitTest(notes, v, hover) : undefined;
  for (const n of notes) {
    if (n.type !== 'hold' || !isGuide(n)) {
      playable.push(n);
      continue;
    }
    const active = selected.has(n.id);
    const handles =
      editable && (active || over === n || props.tool === 'guide' || props.guideAlpha === 0);
    const clipped = clip(n, ctx);
    drawGuide(
      ctx,
      v,
      n,
      effectTexture(trailTexture(props.skin, true)),
      props.guideAlpha / 100,
      dpr,
      handles,
      active,
    );
    if (clipped) ctx.restore();
  }
  for (const n of playable) {
    if (n.type !== 'hold') continue;
    const clipped = clip(n, ctx);
    const pts = v.sekai ? holdShape(n).anchors : controls(n);
    for (let i = 1; i < pts.length; i++) {
      if (pts[i].tick < v.first || pts[i - 1].tick > v.last) continue;
      connector(ctx, v, pts[i - 1], pts[i], n, selected.has(n.id));
    }
    if (clipped) ctx.restore();
  }
  const heights = keyHeights(playable, v);
  for (const n of playable) {
    const active = selected.has(n.id);
    keycap(ctx, v, n, n.type === 'hold', active, false, heights.get(n));
    if (n.type === 'hold') {
      const shape = v.sekai ? holdShape(n) : undefined;
      const through = reveal?.clip.get(n.id) ?? Infinity;
      for (const [i, p] of n.steps.entries())
        if (p.tick <= through)
          keycap(ctx, v, shape?.points[i + 1] ?? p, true, active, true, heights.get(p), p);
      if (n.end.tick <= through) keycap(ctx, v, n.end, true, active, false, heights.get(n.end));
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
  if (v.eventRail) drawEvents(ctx, v);
  if (flashes.length) {
    flashes = drawFlashes(
      ctx,
      v,
      flashes,
      performance.now(),
      props.simpleEffects || reducedMotion.matches,
      props.tick,
      !props.simpleEffects && !reducedMotion.matches ? effectTexture(particleSheet) : undefined,
    );
    requestPaint();
  }
}

function position(e: MouseEvent): Position {
  const rect = canvas.value!.getBoundingClientRect();
  return rollPosition(e, rect, drag?.view ?? view.value);
}
function cancel() {
  drag = undefined;
  hover = undefined;
  requestPaint();
}
function context(e: MouseEvent) {
  if (
    props.camera ||
    props.locked ||
    props.playing ||
    touches.size ||
    drag ||
    (e as PointerEvent).pointerType === 'touch'
  )
    return;
  stopPan();
  const v = view.value;
  const at = position(e);
  const onTrack = at.x >= v.left && at.x < v.right && at.y >= v.top && at.y <= v.bottom + 10;
  const note = onTrack ? hitTest(props.chart.notes, v, at) : undefined;
  const index = note?.type === 'hold' ? handleAt(note, v, at, false)?.index : undefined;
  const relay =
    note?.type === 'hold' && index && index <= note.steps.length ? index - 1 : undefined;
  cancel();
  emit('context', {
    x: e.clientX,
    y: e.clientY,
    tick: snapped(grid.value, v.time(at.y), step.value),
    note,
    step: relay,
  });
}
function begin(e: PointerEvent) {
  if (drag || !e.isPrimary || ![0, 1].includes(e.button)) return;
  // macOS Control-click opens a menu too. Never start an edit on that gesture.
  if (e.pointerType === 'mouse' && e.ctrlKey && /Mac|iPhone|iPad/.test(navigator.platform)) return;
  const v = view.value;
  const start = position(e);
  const marker = markerAt(start);
  if (e.button === 0 && marker && !props.playing && !props.locked) {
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
  const seek =
    start.x < v.left || start.x >= v.right || e.button === 1 || props.playing || props.locked;
  if (props.sekai && !seek && start.y > v.y(0) + 8) return;
  if (!seek && (start.y < v.top || start.y > v.bottom + 10 || start.x >= v.right)) return;
  const multi = e.shiftKey || e.ctrlKey || e.metaKey;
  const placing = !multi && props.tool !== 'select' && props.tool !== 'erase';
  let hit = seek
    ? undefined
    : hitTest(
        props.chart.notes,
        v,
        start,
        e.pointerType !== 'mouse',
        placing && props.snap > 0 ? step.value : Infinity,
      );
  if (
    hit &&
    (props.sekai || props.tool === 'select') &&
    props.selected.length === 1 &&
    props.selected[0] !== hit.id
  ) {
    const selected = props.chart.notes.find((n) => n.id === props.selected[0]);
    if (
      selected &&
      (props.sekai || isGuide(selected)) &&
      hitTest([selected], v, start, e.pointerType !== 'mouse', placing ? step.value : Infinity)
    )
      hit = selected;
  }
  const handle = hit ? handleAt(hit, v, start, e.pointerType !== 'mouse') : undefined;
  if (!seek && placing && e.button === 0) {
    const t = snapped(grid.value, v.time(start.y), step.value);
    if (isEventTool(props.tool)) {
      emit('event', props.tool, t);
      return;
    }
    if (props.sekai && !hit && props.selected.length) {
      emit('select', []);
      return;
    }
    try {
      let next: Note | undefined;
      if (props.tool === 'step') {
        if (hit?.type !== 'hold') throw Error(tr('请点击长按路径添加中继点。'));
        const lane = v.column(start.x, props.width);
        next = props.stamp
          ? stampStep(hit, t, lane, props.width, props.stamp)
          : putStep(hit, t, lane, props.width);
      } else if (!props.stamp && hit && props.tool === 'critical')
        next = updateNote(hit, { critical: !hit.critical });
      else if (!props.stamp && hit && props.tool === 'trace') {
        if (hit.type === 'hold' && t === hit.end.tick && hit.end.type === 'normal')
          next = { ...hit, end: { ...hit.end, friction: !hit.end.friction } };
        else if (hit.type !== 'hold' || hit.start_type === 'normal')
          next = updateNote(hit, { friction: !hit.friction });
        else throw Error(tr('隐藏或引导起点不能添加描点。'));
      } else if (!props.stamp && hit && props.tool === 'flick') {
        const dir = hit.type === 'hold' ? hit.end.flick : hit.flick;
        next = updateNote(hit, {
          flick: ({ none: 'up', up: 'left', left: 'right', right: 'none' } as const)[dir],
        });
      } else if (!props.stamp && hit?.type === 'hold' && props.tool === 'guide')
        next = setGuide(hit, hit.start_type !== 'guide');
      if (next) {
        const updated = next;
        emit(
          'edit',
          props.chart.notes.map((n) => (n === hit ? updated : n)),
          [updated.id],
          updated,
          updated.type === 'hold'
            ? (updated.steps.find((p) => p.tick === t) ??
                (t === updated.end.tick || props.tool === 'flick' ? updated.end : updated))
            : updated,
        );
        return;
      }
    } catch (err) {
      emit('error', err instanceof Error ? err.message : tr('暂时无法编辑。'));
      return;
    }
  }
  let ids: string[] = [];
  let mode: Gesture['mode'];
  if (seek) mode = 'seek';
  else if (props.tool === 'erase') mode = 'erase';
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
      mode === 'move' && (props.tool === 'select' || props.sekai) && !e.altKey && ids.length === 1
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
          visibleControls(n, v).some(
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
                  tick === from ? from + (props.sekai ? 240 : Math.max(480, step.value)) : tick,
                  lane,
                )
            : makeNote(props.tool, tick, lane, props.width);
        g.ghost = [props.stamp ? stampNote(note, props.stamp) : note];
        g.ids = [note.id];
        break;
      }
    }
  } catch (error) {
    cancel();
    emit('error', error instanceof Error ? error.message : tr('无法编辑此处的音符。'));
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
        emit('error', err instanceof Error ? err.message : tr('事件无法移动。'));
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
    const inserted = g.mode === 'draw' ? g.ghost[0] : undefined;
    emit('edit', [...kept, ...g.ghost], g.ids, inserted, inserted);
  } else if (
    props.sekai &&
    g.mode === 'move' &&
    !g.moved &&
    g.ids.length === 1 &&
    props.selected.includes(g.ids[0])
  ) {
    // Tapping a selected stack cycles through imported overlapping notes;
    // a second tap on a lone key just deselects it.
    const hits = props.chart.notes.filter((n) =>
      hitTest(
        [n],
        g.view,
        g.start,
        e.pointerType !== 'mouse',
        props.tool === 'select' ? Infinity : step.value,
      ),
    );
    const index = hits.findIndex((n) => n.id === g.ids[0]);
    emit('select', hits.length > 1 ? [hits[(index + 1) % hits.length].id] : []);
  } else {
    emit('select', g.ids);
    if (g.mode === 'box' && !g.moved && !g.ids.length && !props.sekai)
      emit('seek', snapped(grid.value, g.view.time(g.pos.y), step.value));
  }
}

// A second finger changes the gesture to navigation. Defer the first tap so
// picking up the other finger cannot leave a note, event or deletion behind.
const touches = new Map<number, Position>();
let glide = 0;
let pan: { y: number; tick: number; time: number; velocity: number; scale: number } | undefined;
function stopPan() {
  cancelAnimationFrame(glide);
  glide = 0;
  pan = undefined;
}
function shouldPan(e: PointerEvent, first: PointerEvent) {
  if (!props.sekai || first.shiftKey || first.ctrlKey || first.metaKey) return false;
  const p = position(first),
    v = view.value;
  if (v.eventRail) return props.locked || props.playing || !markerAt(p);
  if (p.x < v.left || p.x >= v.right || props.playing) return true;
  const hit = hitTest(
    props.chart.notes,
    v,
    p,
    true,
    props.tool === 'select' ? Infinity : step.value,
  );
  return isPan(
    props.tool,
    e.clientX - first.clientX,
    e.clientY - first.clientY,
    !!hit,
    !!props.locked,
  );
}
function shift(dy: number) {
  if (!pan) return;
  const next = pan.tick + dy / pan.scale;
  pan.tick = Math.max(0, Math.min(2147483647, next));
  if (next !== pan.tick) pan.velocity = 0;
  emit('seek', Math.round(pan.tick));
}
function coast(now: number) {
  if (!pan) return;
  const dt = Math.max(0, Math.min(32, now - pan.time));
  pan.time = now;
  pan.velocity *= Math.exp(-dt / 135);
  shift(pan.velocity * dt);
  if (pan && Math.abs(pan.velocity) > 0.035) glide = requestAnimationFrame(coast);
  else stopPan();
}
let waiting: PointerEvent | undefined;
let pinch: { view: View; start: Position[]; tick: number; zoom: number } | undefined;
function down(e: PointerEvent) {
  stopPan();
  if (props.camera) {
    // The first touch takes over here. Do not stamp or erase a note as
    // the view changes back to the local zoom level.
    emit('seek', props.tick);
    return;
  }
  if (props.presence) pointAt(!touches.size && e.isPrimary ? e : undefined);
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
  if (props.camera) return;
  if (props.presence && e.isPrimary && !pinch && !pan) pointAt(e);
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
    if (shouldPan(e, waiting)) {
      pointAt();
      pan = {
        tick: props.tick,
        y: waiting.clientY,
        scale: view.value.scale,
        time: waiting.timeStamp,
        velocity: 0,
      };
    } else begin(waiting);
    waiting = undefined;
  }
  if (pan) {
    const dy = e.clientY - pan.y;
    const dt = Math.max(8, e.timeStamp - pan.time);
    pan.velocity = Math.max(-2.4, Math.min(2.4, pan.velocity * 0.4 + (dy / dt) * 0.6));
    pan.time = e.timeStamp;
    pan.y = e.clientY;
    shift(dy);
    return;
  }
  update(e);
}
function up(e: PointerEvent) {
  if (props.presence && e.isPrimary && !pinch && !pan) {
    pointAt(waiting ?? e);
    if (e.pointerType === 'touch') pointer = undefined;
  }
  if (e.pointerType !== 'touch') {
    if (!touches.size) finish(e);
    return;
  }
  if (!touches.delete(e.pointerId)) return;
  if (pan) {
    if (!reducedMotion.matches && e.timeStamp - pan.time < 65 && Math.abs(pan.velocity) > 0.22) {
      pan.time = performance.now();
      glide = requestAnimationFrame(coast);
    } else stopPan();
    return;
  }
  if (!pinch) {
    const tap = waiting;
    waiting = undefined;
    if (
      tap &&
      props.sekai &&
      props.locked &&
      position(tap).x >= view.value.left &&
      position(tap).x < view.value.right
    )
      return;
    if (tap) begin(tap);
    finish(tap ?? e);
  }
  if (!touches.size) pinch = undefined;
}
function abandon(e: PointerEvent) {
  if (touches.delete(e.pointerId)) {
    pointAt();
    stopPan();
    waiting = undefined;
    if (!touches.size) pinch = undefined;
  }
  if (drag?.pointer === e.pointerId) cancel();
}
function scroll(e: WheelEvent) {
  if (drag || e.ctrlKey || e.metaKey || !e.deltaY) return;
  stopPan();
  e.preventDefault();
  const factor = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? view.value.h : 1;
  emit('seek', Math.max(0, Math.round(props.tick - (e.deltaY * factor) / view.value.scale)));
}
</script>

<template>
  <div class="pulse-roll" :class="{ observing: !!camera }">
    <canvas
      ref="canvas"
      :class="{ erasing: tool === 'erase', selecting: tool === 'select' }"
      :aria-label="
        spectator
          ? tr('只读时间轴，拖动或滚轮浏览')
          : sekai
            ? tr('十二轨制谱画布，点击放置，竖拖滚动，双指缩放，选择工具斜拖框选')
            : tr('十二轨制谱画布，滚轮移动时间，拖动左侧小节尺定位，Shift 多选，右键打开快捷菜单')
      "
      @pointerdown.prevent="down"
      @pointermove="move"
      @pointerup="up"
      @pointercancel="abandon"
      @pointerleave="leave"
      @lostpointercapture="abandon"
      @contextmenu.prevent="context"
      @wheel="scroll"
    />
    <LiveCursors v-if="presence && drawn" :cursors="presence.cursors.value" :view="drawn" />
    <slot />
  </div>
</template>

<style scoped>
.pulse-roll.observing canvas {
  cursor: default;
  box-shadow: inset 0 0 0 2px var(--focus);
}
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
