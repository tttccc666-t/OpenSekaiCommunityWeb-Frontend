// SPDX-License-Identifier: AGPL-3.0-only
import type { Point } from './model';
import { drawArrow, drawCap, type KeyStyle, type Skin } from './noteSkins';
import type { Stamp } from './sekai';
import { halfWidth, type View } from './roll';

type Ctx = CanvasRenderingContext2D;
const paints = {
  hold: ['#0fe6a5', '#d5ffbc', '#72fff4'],
  gold: ['#ffb220', '#fff4b0', '#fff871'],
  guide: ['#9680f1', '#f0d9ff', '#e3acff'],
};

type KeyFace = 'tap' | 'hold' | 'guide' | 'hidden' | 'skip' | 'step' | 'waypoint';

// The palette and the touch timeline use the same PNGs as the desktop editor.
// Only selection, the editable relay span and non-playing handles are overlays.
export function drawTouchKey(
  c: Ctx,
  skin: Skin,
  p: KeyStyle,
  face: KeyFace,
  w: number,
  h: number,
  selected = false,
) {
  c.save();
  if (selected) {
    c.beginPath();
    c.roundRect(-w / 2 - 2.5, -h / 2 - 3, w + 5, h + 6, 4);
    c.fillStyle = '#55f8e739';
    c.fill();
    c.lineWidth = 1.5;
    c.strokeStyle = '#7cffe5';
    c.stroke();
  }
  if (face === 'hidden' || face === 'waypoint' || face === 'guide') {
    const color = p.critical ? '#fff871' : face === 'hidden' ? '#a8fbff' : '#e3acff';
    if (face === 'hidden') c.setLineDash([3, 2]);
    if (face === 'waypoint') c.setLineDash([1, 2]);
    c.beginPath();
    c.roundRect(-w / 2, -h * 0.34, w, h * 0.68, 2);
    c.fillStyle = color + '40';
    c.fill();
    c.strokeStyle = color;
    c.lineWidth = 1.25;
    c.stroke();
  } else if (face === 'step' || face === 'skip') {
    if (face === 'step') drawCap(c, skin, p, true, false, w, h * 0.55);
    drawCap(c, skin, p, true, true, w, Math.min(h, w * 0.65));
  } else {
    drawCap(c, skin, p, face === 'hold', false, w, h);
    if (p.flick !== 'none') drawArrow(c, skin, p, Math.min(w * 0.95, h * 1.8), h * 0.08);
  }
  c.restore();
}

// Trace several nested strips along the same Bezier as the editable path.
// The edge light follows a changing lane and width instead of a rectangular
// gradient fixed to the canvas. Shared endpoints don't have horizontal seams.
export function drawRibbon(
  c: Ctx,
  v: View,
  from: Point,
  to: Point,
  guide: boolean,
  gold: boolean,
  selected: boolean,
) {
  const y0 = v.y(from.tick),
    y1 = v.y(to.tick);
  if (y0 === y1) return;
  const x0 = v.x(from.lane + from.width / 2),
    x1 = v.x(to.lane + to.width / 2);
  const a = halfWidth(v, from),
    b = halfWidth(v, to);
  const ink = gold ? paints.gold : guide ? paints.guide : paints.hold;
  const edge = (u: number) =>
    from.ease === 'in'
      ? x0 + a * u
      : from.ease === 'out'
        ? x1 + b * u
        : (x0 + x1 + (a + b) * u) / 2;
  function strip(l: number, r: number, color: string) {
    c.beginPath();
    c.moveTo(x0 + a * l, y0);
    c.quadraticCurveTo(edge(l), (y0 + y1) / 2, x1 + b * l, y1);
    c.lineTo(x1 + b * r, y1);
    c.quadraticCurveTo(edge(r), (y0 + y1) / 2, x0 + a * r, y0);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }
  c.save();
  c.globalAlpha *= guide ? 0.53 : selected ? 1 : 0.9;
  strip(-1, 1, ink[0] + '91');
  strip(-0.9, 0.9, ink[1] + '5b');
  strip(-0.78, 0.78, ink[1] + '55');
  strip(-0.68, 0.68, ink[2] + '38');
  strip(-0.8, -0.58, '#ffffff2f');
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(x0 + side * a, y0);
    c.quadraticCurveTo(edge(side), (y0 + y1) / 2, x1 + side * b, y1);
    c.lineWidth = selected ? 2 : 1;
    c.strokeStyle = selected ? '#fff' : ink[2];
    c.stroke();
  }
  c.restore();
}

export function paintStamp(canvas: HTMLCanvasElement, stamp: Stamp, skin: Skin) {
  const size = 64;
  const ratio = Math.max(2, Math.min(3, window.devicePixelRatio || 1));
  canvas.width = canvas.height = size * ratio;
  const c = canvas.getContext('2d');
  if (!c) return;
  const face: KeyFace =
    stamp.key === 'waypoint'
      ? 'waypoint'
      : stamp.node === 'normal'
        ? 'step'
        : (stamp.node ?? (stamp.tool === 'guide' || stamp.tool === 'hold' ? stamp.tool : 'tap'));
  const long = face === 'hold' || face === 'guide';
  const ink = stamp.gold ? paints.gold : face === 'guide' ? paints.guide : paints.hold;
  c.setTransform(ratio, 0, 0, ratio, 32 * ratio, (long ? 44 : stamp.direction ? 43 : 32) * ratio);
  if (long) {
    const gradient = c.createLinearGradient(0, -33, 0, 0);
    gradient.addColorStop(0, ink[0] + '10');
    gradient.addColorStop(1, ink[2] + 'bc');
    c.fillStyle = gradient;
    c.fillRect(-21, -33, 42, 33);
    c.fillStyle = ink[2];
    c.fillRect(-22, -33, 44, 5);
  }
  drawTouchKey(
    c,
    skin,
    { width: 2, friction: !!stamp.trace, flick: stamp.direction ?? 'none', critical: stamp.gold },
    face,
    53,
    stamp.node ? 23 : 15,
  );
}
