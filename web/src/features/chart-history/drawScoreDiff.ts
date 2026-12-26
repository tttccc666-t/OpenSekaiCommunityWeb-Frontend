import { tr } from '../../i18n';
// SPDX-License-Identifier: AGPL-3.0-only
import { drawArrow, drawCap, type Skin } from '../tools/editor/noteSkins';
import { measureLines, quarter, type DrawNote, type Preview, type Timing } from './scoreDiff';

type Ctx = CanvasRenderingContext2D;
type Side = -1 | 0 | 1;
type Position = { lane: number; width: number; tick: number };
export type WindowState = {
  w: number;
  h: number;
  center: number;
  scale: number;
  focus: number;
  overlay: boolean;
};
const color = (sign: Side) => (sign === -1 ? '#ff667a' : sign === 1 ? '#34e6a0' : '#a8cde7');
const dark = (sign: Side) => (sign === -1 ? '#641d31' : '#064731');
const font = (size: number, weight = 600) => weight + ' ' + size + 'px system-ui,sans-serif';
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
function line(ctx: Ctx, x: number, y: number, x2: number, y2: number, ink: string, weight = 1) {
  ctx.lineWidth = weight;
  ctx.strokeStyle = ink;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

export function sheet(state: WindowState, side: Side) {
  const { w, h, center, scale } = state;
  const gutter = w < 450 ? 29 : 42;
  const gap = w < 450 ? 9 : 18;
  const width = (w - gutter - 7 - (side ? gap : 0)) / (side ? 2 : 1);
  const left = gutter + (side === 1 ? width + gap : 0);
  const lane = width / 12;
  const x = (column: number) => left + column * lane;
  const y = (tick: number) => h / 2 + (center - tick) * scale;
  const first = Math.max(0, center - h / (2 * scale));
  const last = center + h / (2 * scale);
  return { side, left, right: left + width, width, lane, x, y, first, last, ...state };
}
type Sheet = ReturnType<typeof sheet>;

function grid(ctx: Ctx, model: Preview, v: Sheet) {
  const { w, h, side, x, y, left, right, first, last, lane, scale, focus } = v;
  const bottom = Math.min(y(0), h);
  ctx.fillStyle = '#202333';
  ctx.fillRect(left, 0, right - left, bottom);
  for (let i = 0; i <= 12; i++) {
    if (i < 12 && Math.floor(i / 2) % 2 === 0) {
      ctx.fillStyle = '#ffffff06';
      ctx.fillRect(x(i), 0, lane, bottom);
    }
    line(ctx, x(i), 0, x(i), bottom, i % 2 ? '#34384a' : '#464b62');
  }
  const minor = scale * quarter >= 44 ? 120 : 240;
  ctx.font = font(w > 470 ? 12 : 10);
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let t = Math.ceil(first / minor) * minor; t <= last; t += minor) {
    const beat = t % quarter === 0;
    const py = y(t);
    line(ctx, left, py, right, py, beat ? '#575d75' : '#363a4e');
    if (beat && side !== 1 && py >= 30 && py <= h - 8) {
      ctx.fillStyle = t === focus ? '#fff' : '#b2b9d0';
      ctx.fillText(String(1 + t / quarter), left - 6, py, left - 9);
    }
  }
  for (const t of measureLines(side === -1 ? model.meters.before : model.meters.after, first, last))
    line(ctx, left, y(t), right, y(t), '#858ca9', 1.4);
  const py = y(focus);
  if (py >= 0 && py <= h) {
    ctx.fillStyle = '#c4b2ff16';
    ctx.fillRect(left, py - 11, right - left, 22);
    line(ctx, left, py, right, py, '#c3b7fcad', 1.4);
    if (side !== 1) {
      ctx.fillStyle = '#d6caff';
      ctx.beginPath();
      ctx.moveTo(left, py - 4);
      ctx.lineTo(left + 5, py);
      ctx.lineTo(left, py + 4);
      ctx.fill();
    }
  }
}

function edges(p: Position, v: Sheet) {
  const padding = Math.min(3, v.lane * 0.08);
  return { left: v.x(p.lane) + padding, right: v.x(p.lane + p.width) - padding, y: v.y(p.tick) };
}

// Same quadratic lane interpolation as the editor. A path changes color at
// its own origin even when the head is outside the current window.
function ribbon(ctx: Ctx, v: Sheet, p: DrawNote, sign: Side) {
  if (!p.target) return;
  const a = edges(p, v),
    b = edges(p.target, v);
  const ease = p.target.ease;
  const mid = (from: number, to: number) => (ease === 2 ? from : ease === 1 ? to : (from + to) / 2);
  const cy = (a.y + b.y) / 2;
  ctx.beginPath();
  ctx.moveTo(a.left, a.y);
  ctx.quadraticCurveTo(mid(a.left, b.left), cy, b.left, b.y);
  ctx.lineTo(b.right, b.y);
  ctx.quadraticCurveTo(mid(a.right, b.right), cy, a.right, a.y);
  ctx.closePath();
  const ink = sign ? color(sign) : p.guide ? '#b0a0ff' : p.critical ? '#ffda7e' : '#84d5ce';
  ctx.fillStyle = ink + (sign ? '64' : '36');
  ctx.strokeStyle = ink + (sign ? 'd9' : '78');
  ctx.lineWidth = sign ? 1.5 : 1;
  ctx.fill();
  if (sign === -1 && !v.side) ctx.setLineDash([4, 3]);
  ctx.stroke();
  ctx.setLineDash([]);
}

// Adjacent sixteenths can be closer than a default key is tall. Narrow only
// keys which share a lane, preserving the exact time and the paired colors.
export function keyRoom(notes: DrawNote[], scale: number) {
  const room = new Map<DrawNote, number>();
  // Update the lane frontiers only after a whole chord. Old and new keys at
  // the same tick must see the same neighbours even when their widths differ.
  for (const step of [1, -1]) {
    const last: (number | undefined)[] = Array(12);
    for (let i = step === 1 ? 0 : notes.length - 1; i >= 0 && i < notes.length; ) {
      const tick = notes[i].tick;
      const first = i;
      for (; notes[i]?.tick === tick; i += step) {
        const note = notes[i];
        for (let lane = note.lane; lane < note.lane + note.width; lane++) {
          const previous = last[lane];
          if (previous === undefined) continue;
          const space = Math.max(4, Math.abs(tick - previous) * scale - 1);
          if (space < 42) room.set(note, Math.min(room.get(note) ?? Infinity, space));
        }
      }
      for (let j = first; j !== i; j += step) {
        const note = notes[j];
        last.fill(tick, note.lane, note.lane + note.width);
      }
    }
  }
  return room;
}

function cap(
  ctx: Ctx,
  skin: Skin,
  v: Sheet,
  p: DrawNote,
  sign: Side,
  split: boolean,
  room = Infinity,
) {
  const { left, right, y } = edges(p, v);
  if (y < -18 || y > v.h + 32) return;
  const width = right - left;
  const relay = p.role === 2;
  const h = clamp(v.scale * 132, 7, 18);
  const height = Math.min(relay ? h * 0.72 : h, room);
  const mark = Math.min((height + 5) * (split ? 1.8 : 1), room);
  const ink = color(sign);
  ctx.save();
  ctx.translate((left + right) / 2, y);
  if (split) {
    // Same beat, intersecting lanes: share the true tick baseline rather than
    // letting a green key paint over a deleted red one.
    ctx.beginPath();
    ctx.rect(-width / 2 - 10, sign === -1 ? -70 : 0, width + 20, 70);
    ctx.clip();
  }
  if (sign) {
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.roundRect(-width / 2, -mark / 2, width, mark, Math.min(4, width / 2));
    ctx.fill();
  } else ctx.globalAlpha = 0.62;
  if (p.hidden || p.guide || p.skip) {
    ctx.strokeStyle = sign ? dark(sign) : '#d1c0ff';
    ctx.fillStyle = sign ? dark(sign) + '55' : '#222039';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-width / 2 + 1, -height / 2, Math.max(1, width - 2), height, 2);
    if (p.skip || p.hidden) ctx.setLineDash([3, 2]);
    ctx.fill();
    ctx.stroke();
  } else {
    drawCap(ctx, skin, p, !!p.role, relay, Math.max(2, width - (sign ? 4 : 0)), height);
    if (p.flick !== 'none' && (!sign || width < 20))
      drawArrow(ctx, skin, p, Math.min(width * 0.84, Math.max(9, h * 1.4)), height * 0.23);
  }
  if (sign) {
    ctx.fillStyle = ink + 'b3';
    ctx.beginPath();
    ctx.roundRect(-width / 2, -mark / 2, width, mark, Math.min(4, width / 2));
    ctx.fill();
    // The stripe and +/- also distinguish old/new on monochrome displays.
    const radius = Math.min(7, width * 0.43, split ? mark * 0.23 : mark * 0.43);
    const cx = -width / 2 + radius + Math.min(3, width * 0.06);
    const cy = split ? sign * mark * 0.25 : 0;
    ctx.setLineDash([]);
    ctx.fillStyle = dark(sign);
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    const d = radius * 0.56;
    line(ctx, cx - d, cy, cx + d, cy, '#fff', 1.6);
    if (sign === 1) line(ctx, cx, cy - d, cx, cy + d, '#fff', 1.6);
    // A sprite above the key is clipped on the lower half of a split key
    // and can cover the next sixteenth. Put changed flicks inside their cap.
    if (p.flick !== 'none' && width >= 20) {
      const r = Math.min(radius * 0.76, width * 0.14);
      ctx.translate(width / 2 - r - 4, cy);
      if (p.flick !== 'up') ctx.rotate(p.flick === 'left' ? -Math.PI / 4 : Math.PI / 4);
      ctx.strokeStyle = dark(sign);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = r >= 4 ? 2 : 1.3;
      ctx.beginPath();
      ctx.moveTo(0, r);
      ctx.lineTo(0, -r);
      ctx.moveTo(-r, 0);
      ctx.lineTo(0, -r);
      ctx.lineTo(r, 0);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function eventMarker(ctx: Ctx, v: Sheet, event: Timing, index: number) {
  const [sign, tick, label, value] = event;
  const ink = color(sign);
  const y = v.y(tick);
  ctx.textAlign = sign === -1 ? 'left' : 'right';
  ctx.textBaseline = 'middle';
  ctx.font = font(v.w < 450 ? 10 : 12, 700);
  const text = (sign === 1 ? '+ ' : '− ') + label + ' ' + value;
  const width = Math.min(v.width - 4, ctx.measureText(text).width + 14);
  const x = sign === -1 ? v.left + 2 : v.right - width - 2;
  const py = y + (sign === -1 ? -1 : 1) * (21 + index * 21);
  ctx.fillStyle = dark(sign);
  ctx.beginPath();
  ctx.roundRect(x, py - 9, width, 18, 4);
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = ink;
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.fillText(text, sign === -1 ? x + 7 : x + width - 7, py, width - 12);
  ctx.setLineDash([4, 3]);
  line(ctx, v.left, y + sign, v.right, y + sign, ink, 1.4);
  ctx.setLineDash([]);
}

const mask = (n: DrawNote) => ((1 << n.width) - 1) << n.lane;
function paintSheet(
  ctx: Ctx,
  skin: Skin,
  v: Sheet,
  model: Preview,
  visible: ReturnType<Preview['inRange']>,
) {
  grid(ctx, model, v);
  ctx.save();
  ctx.beginPath();
  ctx.rect(v.left, 0, v.width, v.h);
  ctx.clip();
  const keys = visible.points.filter(
    (n) => !n.sign || (v.side ? n.sign === v.side : model.section !== 'timing' || n.sign === 1),
  );
  const rooms = keyRoom(keys, v.scale);
  const old = new Map<number, number>(),
    fresh = new Map<number, number>();
  for (const n of keys) {
    if (!v.side && n.sign) {
      const map = n.sign === -1 ? old : fresh;
      map.set(n.tick, (map.get(n.tick) ?? 0) | mask(n));
    }
    if (n.target) ribbon(ctx, v, n, model.section === 'timing' ? 0 : n.sign);
  }
  for (const changed of [false, true])
    for (const n of keys) {
      const sign = model.section === 'timing' ? 0 : n.sign;
      if (Boolean(sign) !== changed) continue;
      const overlap = (sign === -1 ? fresh : old).get(n.tick) ?? 0;
      cap(ctx, skin, v, n, sign, !!sign && !!(mask(n) & overlap), rooms.get(n));
    }
  const counts = new Map<number, number>();
  for (const event of visible.events) {
    if (v.side && v.side !== event[0]) continue;
    const key = (event[1] + 1) * event[0];
    const index = counts.get(key) ?? 0;
    if (index < 4) eventMarker(ctx, v, event, index);
    counts.set(key, index + 1);
  }
  ctx.restore();
}

export function drawPreview(ctx: Ctx, skin: Skin, model: Preview, state: WindowState) {
  const { w, h, overlay } = state;
  const views = overlay ? [sheet(state, 0)] : [sheet(state, -1), sheet(state, 1)];
  const margin = 90 / state.scale;
  const visible = model.inRange(
    Math.max(0, Math.floor(views[0].first - margin)),
    Math.ceil(views[0].last + margin),
  );
  ctx.fillStyle = '#171925';
  ctx.fillRect(0, 0, w, h);
  for (const v of views) paintSheet(ctx, skin, v, model, visible);
  ctx.fillStyle = '#181b29';
  ctx.fillRect(0, 0, w, 22);
  ctx.fillStyle = '#c4c9dc';
  ctx.font = font(w < 450 ? 10 : 11);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(tr('拍'), views[0].left * 0.48, 11);
  for (const v of views) {
    for (let lane = 0; lane < 12; lane++) {
      if (v.lane < 15 && lane % 2 === 0) continue;
      ctx.fillText(
        String(lane + 1),
        v.x(lane + 0.5),
        11,
        v.lane < 15 ? v.lane * 2 - 2 : v.lane - 1,
      );
    }
    line(ctx, v.left, 21, v.right, 21, color(v.side) + 'b0');
  }
  return visible.crowded;
}
