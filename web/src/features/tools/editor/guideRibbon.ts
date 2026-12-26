// SPDX-License-Identifier: AGPL-3.0-only
import type { HoldNote, Point } from './model';
import { guideRow } from './previewAssets';
import { holdShape, type View } from './roll';

type Ctx = CanvasRenderingContext2D;
const tint = (gold: boolean) => (gold ? '#ffcb34' : '#63ffac');

// Leave the centre transparent: a trace can occupy the very same tick and lane.
export function guideGrip(c: Ctx, v: View, p: Point, color = tint(p.critical)) {
  const y = v.y(p.tick);
  if (y < v.top - v.thickness || y > v.bottom + v.thickness) return;
  const left = v.x(p.lane),
    right = v.x(p.lane + p.width);
  const h = Math.min(5, v.thickness / 3);
  c.fillStyle = color;
  c.fillRect(left, y - 0.75, right - left, 1.5);
  c.fillRect(left, y - h, 2, h * 2);
  c.fillRect(right - 2, y - h, 2, h * 2);
}

export function drawGuide(
  c: Ctx,
  v: View,
  note: HoldNote,
  tex: HTMLImageElement | undefined,
  opacity: number,
  dpr: number,
  handles: boolean,
  selected: boolean,
) {
  const { anchors, points } = holdShape(note);
  const segments = anchors.length - 1;
  let first = 0,
    last = segments;
  while (first < last && anchors[first + 1].tick < v.first) first++;
  while (last > first && anchors[last - 1].tick > v.last) last--;
  if (first === last) return;

  // Clip once to both exact lane edges. Each quadratic uses the same easing
  // as bend() in the game view, including when the two ends differ in width.
  const edge = (i: number, right: boolean) => {
    const a = anchors[i],
      b = anchors[i + 1];
    const x0 = v.x(a.lane + (right ? a.width : 0)),
      x1 = v.x(b.lane + (right ? b.width : 0));
    const control = a.ease === 'in' ? x0 : a.ease === 'out' ? x1 : (x0 + x1) / 2;
    c.quadraticCurveTo(
      control,
      v.y((a.tick + b.tick) / 2),
      right ? x0 : x1,
      v.y(right ? a.tick : b.tick),
    );
  };
  c.beginPath();
  c.moveTo(v.x(anchors[first].lane), v.y(anchors[first].tick));
  for (let i = first; i < last; i++) edge(i, false);
  c.lineTo(v.x(anchors[last].lane + anchors[last].width), v.y(anchors[last].tick));
  for (let i = last - 1; i >= first; i--) edge(i, true);
  c.closePath();
  c.save();
  c.globalAlpha *= opacity;
  if (tex) {
    c.clip();
    // Only the vertical axis of touchLine_eff carries the fade. Snap shared
    // boundaries to device pixels so adjacent pieces have no dark hairline.
    let bottom = Math.ceil(v.y(anchors[first].tick) * dpr) / dpr;
    for (let i = first; i < last; i++) {
      const a = anchors[i],
        b = anchors[i + 1];
      const top = (i + 1 === last ? Math.floor : Math.round)(v.y(b.tick) * dpr) / dpr;
      const left = v.x(Math.min(a.lane, b.lane));
      const right = v.x(Math.max(a.lane + a.width, b.lane + b.width));
      const sy = guideRow(note.critical, (i + 1) / segments);
      if (bottom > top)
        c.drawImage(
          tex,
          3,
          sy,
          tex.naturalWidth - 6,
          guideRow(note.critical, i / segments) - sy,
          left,
          top,
          right - left,
          bottom - top,
        );
      bottom = top;
    }
  } else {
    // Keep the editing surface usable while the skin loads, or if it fails.
    const gradient = c.createLinearGradient(0, v.y(note.tick), 0, v.y(note.end.tick));
    gradient.addColorStop(0, tint(note.critical));
    gradient.addColorStop(1, note.critical ? '#eca21030' : '#0fd76d25');
    c.fillStyle = gradient;
    c.fill();
  }
  c.restore();

  if (!handles) return;
  const color = selected ? '#fff' : tint(note.critical);
  c.save();
  c.strokeStyle = color;
  c.lineWidth = selected ? 1.5 : 1;
  if (!selected) c.setLineDash([4, 3]);
  c.stroke();
  for (const point of points) guideGrip(c, v, point, color);
  c.restore();
}
