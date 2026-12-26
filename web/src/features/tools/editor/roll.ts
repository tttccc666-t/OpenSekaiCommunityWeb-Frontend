// SPDX-License-Identifier: AGPL-3.0-only
import type { meterGrid } from '../engine/timing.js';
import { isGuide, type HoldNote, type Note, type Point } from './model';
import type { MemberView } from './live/coordinates';

export type Grid = ReturnType<typeof meterGrid>;
export type Position = { x: number; y: number };
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

export function viewport(
  w: number,
  h: number,
  tick: number,
  zoom: number,
  sekai = false,
  eventMode = false,
  camera?: MemberView,
) {
  const compact = sekai || w < 588;
  const track = 12 * clamp(Math.floor((w - 244) / 12), 34, 52);
  const left = sekai
    ? clamp(Math.floor(w * 0.09), 30, 50)
    : compact
      ? 35
      : Math.floor((w - track) / 2);
  const eventRail = sekai && eventMode;
  const right = sekai
    ? w - (eventRail ? clamp(Math.floor(w * 0.2), 70, 100) : 9)
    : compact
      ? w - 7
      : left + track;
  const top = sekai ? 0 : Math.min(h * 0.12, compact ? 28 : 32);
  const bottom = sekai ? h : h - Math.min(h * 0.1, compact ? 22 : 36);
  const lane = Math.max(1, (right - left) / 12);
  // MMW defaults to four 4/4 bars. A touch target needs more space per beat.
  const scale =
    camera && bottom > top
      ? (bottom - top) / camera.span
      : ((sekai ? Math.max(510, h) / 6000 : Math.max(400, bottom - top) / 7680) *
          Math.max(1, zoom)) /
        100;
  const history = sekai ? 0.2 : 0.14;
  const origin = tick - ((bottom - top) * history) / scale;
  // Mobile maintains a fixed judgement line even at tick zero, so scrolling
  // and pinch gestures don't hit a dead zone on the first beat.
  // Reproject exactly the same visible tick interval, including pre-roll
  // below tick zero on a phone. Keep our own horizontal lane geometry.
  const first = camera?.first ?? (sekai ? origin : Math.max(0, origin));
  const last = first + (camera?.span ?? (bottom - top) / scale);
  const x = (i: number) => left + lane * i;
  const y = (t: number) => bottom - (t - first) * scale;
  const time = (py: number) => Math.max(0, first + (bottom - clamp(py, top, bottom)) / scale);
  const column = (px: number, width: number) =>
    clamp(Math.round((px - left) / lane - width / 2), 0, 12 - width);
  const thickness = clamp(scale * 180, 9, 19);
  return {
    w,
    h,
    compact,
    sekai,
    eventRail,
    history,
    left,
    right,
    top,
    bottom,
    lane,
    scale,
    first,
    last,
    x,
    y,
    time,
    column,
    thickness,
  };
}
export type View = ReturnType<typeof viewport>;

export function pinchView(
  initial: View,
  tick: number,
  zoom: number,
  start: Position[],
  now: Position[],
) {
  const distance = ([a, b]: Position[]) => Math.max(20, Math.hypot(b.x - a.x, b.y - a.y));
  const midpoint = ([a, b]: Position[]) => (a.y + b.y) / 2;
  const next = clamp(Math.round((zoom * distance(now)) / distance(start)), 50, 500);
  const scale = (initial.scale * next) / zoom;
  const centre = midpoint(start),
    target = midpoint(now);
  // The view pins bar one until the playhead clears its reserved history area.
  // Elsewhere anchor zoom to the tick under the midpoint of the two fingers.
  const cursor =
    initial.first > 0 || initial.sekai
      ? initial.time(centre) -
        (initial.bottom - target - (initial.bottom - initial.top) * initial.history) / scale
      : tick + (target - centre) / scale;
  return { zoom: next, tick: clamp(Math.round(cursor), 0, 2147483647) };
}

// The vertical display follows chart time, not a linear stretch of the entire song.
// Cache peak magnitudes once per audio buffer instead of re-reading PCM each frame.
export function peaks(audio: AudioBuffer) {
  const hop = 128;
  const bins = new Float32Array(Math.ceil(audio.length / hop));
  for (let c = 0; c < Math.min(2, audio.numberOfChannels); c++) {
    const channel = audio.getChannelData(c);
    for (let b = 0; b < bins.length; b++) {
      const end = Math.min((b + 1) * hop, channel.length);
      let value = bins[b];
      for (let i = b * hop; i < end; i++) value = Math.max(value, Math.abs(channel[i]));
      bins[b] = value;
    }
  }
  const rate = audio.sampleRate / hop;
  return (start: number, end: number) => {
    let peak = 0;
    const limit = Math.min(Math.ceil(end * rate), bins.length);
    for (let i = Math.max(0, Math.floor(start * rate)); i < limit; i++)
      peak = Math.max(peak, bins[i]);
    return Math.min(1, peak);
  };
}

export function snapped(grid: Grid, t: number, step: number) {
  const tick = Math.max(0, Math.round(t));
  const { offset, length } = grid.atTick(tick);
  // Quantise relative to the bar, not tick 0. SUS can have a partial last beat.
  const previous = Math.floor(offset / step) * step;
  const next = Math.min(previous + step, length);
  return tick - offset + (offset - previous < next - offset ? previous : next);
}

export function controls(note: Note): Point[] {
  return note.type === 'hold' ? [note, ...note.steps, note.end] : [note];
}

export function bend(a: Point, b: Point, progress: number) {
  const t =
    a.ease === 'in' ? progress * progress : a.ease === 'out' ? progress * (2 - progress) : progress;
  return { lane: a.lane + (b.lane - a.lane) * t, width: a.width + (b.width - a.width) * t };
}

// Skip nodes are judgements, not curve anchors. Keep their stored integer
// lanes intact for export; project them onto the path only in display space.
const shapes = new WeakMap<HoldNote, { points: Point[]; anchors: Point[] }>();
export function holdShape(hold: HoldNote) {
  const saved = shapes.get(hold);
  if (saved) return saved;
  const points = controls(hold);
  const anchors: Point[] = [hold];
  let previous = 0;
  for (let i = 1; i < points.length; i++) {
    if (hold.steps[i - 1]?.type === 'skip') continue;
    const a = points[previous],
      b = points[i];
    for (let j = previous + 1; j < i; j++) {
      const p = points[j];
      points[j] = { ...p, ...bend(a, b, (p.tick - a.tick) / (b.tick - a.tick || 1)) };
    }
    anchors.push(b);
    previous = i;
  }
  const shape = { points, anchors };
  shapes.set(hold, shape);
  return shape;
}
export function visibleControls(n: Note, v: View) {
  return n.type === 'hold' && (v.sekai || isGuide(n)) ? holdShape(n).points : controls(n);
}

export type PointHandle = { index: number; part: 'left' | 'center' | 'right' };

/** Hit a single key, not the space between two connected keys. The central
 * third is always available for dragging, including one-lane phone keys. */
export function handleAt(
  note: Note,
  v: View,
  pos: Position,
  touch = false,
): PointHandle | undefined {
  let best: PointHandle | undefined;
  let margin = Math.max(touch ? 13 : 7, v.thickness / 2);
  const pts = visibleControls(note, v);
  for (const [index, p] of pts.entries()) {
    const dy = Math.abs(v.y(p.tick) - pos.y);
    const distance = Math.abs(pos.x - v.x(p.lane + p.width / 2));
    const half = (v.lane * p.width) / 2;
    if (dy > margin || distance > half) continue;
    margin = dy;
    const edge =
      v.sekai && 'type' in p && p.type === 'skip' ? 0 : Math.min(half * 0.58, touch ? 14 : 10);
    best = {
      index,
      part:
        distance <= half - edge ? 'center' : pos.x < v.x(p.lane + p.width / 2) ? 'left' : 'right',
    };
  }
  return best;
}

// Compare a captured handle against the original note for the entire gesture.
// The result is a ghost until pointerup, so Undo rolls back a drag in one step.
export function dragHandle(
  note: Note,
  handle: PointHandle,
  dt: number,
  dl: number,
  step: number,
): Note {
  const pts = controls(note);
  const { index, part } = handle;
  const p = pts[index];
  if (!p) return note;
  let { tick, lane, width } = p;
  if (part === 'center') {
    const prev = pts[index - 1],
      next = pts[index + 1];
    const lower = prev ? prev.tick + 1 : 0,
      upper = next ? next.tick - 1 : 2147483647;
    const delta =
      dt < 0
        ? Math.max(dt, Math.min(0, Math.ceil((lower - tick) / step) * step))
        : Math.min(dt, Math.max(0, Math.floor((upper - tick) / step) * step));
    tick += delta;
    lane = clamp(lane + dl, 0, 12 - width);
  } else if (part === 'left') {
    const right = lane + width;
    lane = clamp(lane + dl, 0, right - 1);
    width = right - lane;
  } else width = clamp(width + dl, 1, 12 - lane);
  if (tick === p.tick && lane === p.lane && width === p.width) return note;
  const change = { tick, lane, width };
  if (index === 0 || note.type !== 'hold') return { ...note, ...change };
  if (index === pts.length - 1) return { ...note, end: { ...note.end, ...change } };
  return { ...note, steps: note.steps.map((s, i) => (i === index - 1 ? { ...s, ...change } : s)) };
}

export function halfWidth(v: View, p: Pick<Point, 'width'>) {
  return Math.max(1, (v.lane * p.width) / 2 - Math.min(3, v.lane * 0.08));
}

// Narrow only the keys which would touch a neighbour in the same lane.
export function keyHeights(notes: Note[], v: View) {
  const heights = new Map<Point, number>();
  const last: Point[] = [];
  const points = notes.flatMap(controls).filter((p) => p.tick >= v.first && p.tick <= v.last);
  for (const p of points.sort((a, b) => a.tick - b.tick)) {
    for (let lane = p.lane; lane < p.lane + p.width; lane++) {
      const prev = last[lane];
      last[lane] = p;
      if (!prev || prev.tick === p.tick) continue;
      const room = Math.max(3, (p.tick - prev.tick) * v.scale - 2);
      if (room >= v.thickness) continue;
      heights.set(p, Math.min(room, heights.get(p) ?? v.thickness));
      heights.set(prev, Math.min(room, heights.get(prev) ?? v.thickness));
    }
  }
  return heights;
}

export function moveBounds(notes: Note[], dt: number, dl: number) {
  for (const note of notes) {
    dt = clamp(dt, -note.tick, 2_147_483_647 - (note.type === 'hold' ? note.end.tick : note.tick));
    for (const p of controls(note)) dl = clamp(dl, -p.lane, 12 - p.lane - p.width);
  }
  return { dt, dl };
}

export function hitTest(notes: Note[], v: View, pos: Position, touch = false, step = Infinity) {
  // A large touch target must not swallow the neighbouring row in placement mode.
  const margin = Math.min(step * v.scale * 0.5, Math.max(touch ? 13 : 7, v.thickness / 2));
  let nearest: Note | undefined;
  let distance = Infinity;
  const tick = v.time(pos.y);
  for (const note of notes) {
    if (
      v.y(note.tick) < pos.y - margin ||
      v.y(note.type === 'hold' ? note.end.tick : note.tick) > pos.y + margin
    )
      continue;
    const points = visibleControls(note, v);
    for (const p of points) {
      const dy = Math.abs(v.y(p.tick) - pos.y);
      // A playable key sits above its Guide regardless of the import order.
      if (
        pos.x >= v.x(p.lane) &&
        pos.x < v.x(p.lane + p.width) &&
        dy <= margin &&
        (dy < distance || (dy === distance && nearest && isGuide(nearest) && !isGuide(note)))
      ) {
        distance = dy;
        nearest = note;
      }
    }
    if (nearest || note.type !== 'hold') continue;
    // The centre of a hold is draggable even when its endpoints are off screen.
    const guide = isGuide(note);
    const anchors = v.sekai || guide ? holdShape(note).anchors : points;
    for (const [i, p] of anchors.entries()) {
      const prev = anchors[i - 1];
      if (!prev || tick < prev.tick || tick > p.tick || p.tick === prev.tick) continue;
      const t = (tick - prev.tick) / (p.tick - prev.tick);
      const at = bend(prev, p, t);
      const x = v.x(at.lane + at.width / 2);
      if (Math.abs(pos.x - x) <= (guide ? (v.lane * at.width) / 2 : halfWidth(v, at))) {
        nearest = note;
        break;
      }
    }
  }
  return nearest;
}
