// SPDX-License-Identifier: AGPL-3.0-only
import { type KeyStyle, type Skin, arrowName, capName, diamondName, drawCap } from './noteSkins';
import { type Stage, type Ctx } from './stage';
import { transform } from './transforms';
import { clamp } from './previewScore';

import type { QuadPainter } from './previewMesh';
type Texture = HTMLImageElement;
// No WebGL: sample changing widths at device pixel centres. A translucent
// scanline must be painted only once, including along neighbouring path quads.
export function texturedQuad(
  c: Ctx,
  tex: Texture,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  left: number,
  right: number,
  y: number,
  leftEnd: number,
  rightEnd: number,
  ey: number,
) {
  const h = ey - y,
    w = right - left;
  if (!h || !w || !sh) return;
  if (Math.abs(left - leftEnd) < 0.001 && Math.abs(right - rightEnd) < 0.001 && h > 0) {
    c.save();
    c.translate(left, y);
    if (w < 0) c.scale(-1, 1);
    c.drawImage(tex, sx, sy, sw, sh, 0, 0, Math.abs(w), h);
    c.restore();
    return;
  }
  const scale = c.getTransform().d;
  const first = Math.round(Math.max(0, Math.min(y, ey) * scale));
  const last = Math.round(Math.min(c.canvas.height, Math.max(y, ey) * scale));
  const source = Math.min(sh, sh / Math.abs(h * scale));
  const edge = sx === 91 ? 0.72 / scale : 0;
  for (let n = first; n < last; n++) {
    const progress = clamp(((n + 0.5) / scale - y) / h);
    const x = left + (leftEnd - left) * progress;
    const end = right + (rightEnd - right) * progress;
    const v = sy + clamp(sh * progress - source * 0.5, 0, sh - source);
    c.drawImage(tex, sx, v, sw, source, x - edge, n / scale, end - x + edge * 2, 1 / scale);
  }
}

// The timeline uses flat buttons. Only the preview applies the original
// desktop engine transforms and the perspective origin, in frame coordinates.
export function paintSprite(
  c: Ctx,
  v: Stage,
  skin: Skin,
  p: KeyStyle & { lane: number },
  hold: boolean,
  relay: boolean,
  z: number,
  animationTime?: number,
  draw: QuadPainter = texturedQuad,
) {
  const sx = v.unit * z,
    sy = v.height * z;
  const l = v.mirror ? 6 - p.lane - p.width : p.lane - 6,
    r = l + p.width;
  const center = (l + r) / 2;
  const half = 75 / 850 / 2;
  const ratio = v.unit / v.height;
  c.save();

  function adjusted(
    tex: Texture,
    i: number,
    x1: number,
    x2: number,
    y1: number,
    y2: number,
    perspective: boolean,
    start = 0,
    width = tex.naturalWidth,
    dx = 0,
    dy = 0,
  ) {
    const a = perspective ? y1 : 1,
      b = perspective ? y2 : 1;
    const x = transform(i, x2 * a, x2 * b, x1 * b, x1 * a);
    const y = transform(i, y1, y2, y2, y1);
    draw(
      c,
      tex,
      start,
      0,
      width,
      tex.naturalHeight,
      v.w / 2 + (x[3] + dx) * sx,
      v.w / 2 + (x[0] + dx) * sx,
      v.origin + (y[0] + dy) * sy,
      v.w / 2 + (x[2] + dx) * sx,
      v.w / 2 + (x[1] + dx) * sx,
      v.origin + (y[1] + dy) * sy,
    );
  }
  const base = relay ? undefined : skin.sprite(capName(p, hold));
  const diamond = relay || p.friction ? skin.sprite(diamondName(p, relay)) : undefined;
  if ((!base && !relay) || (relay && !diamond)) {
    c.save();
    c.translate(v.w / 2 + center * sx, v.origin + sy);
    drawCap(c, skin, p, hold, relay, p.width * sx, half * sy * 2);
    c.restore();
  } else if (base) {
    const sw = base.naturalWidth;
    adjusted(base, 1, l + 0.25, r - 0.3, 1 - half, 1 + half, true, 91, sw - 182);
    adjusted(base, 0, l, l + 0.25, 1 - half, 1 + half, true, 10, 81);
    adjusted(base, 2, r - 0.3, r, 1 - half, 1 + half, true, sw - 91, 81);
  }
  if (diamond) {
    const h = half * (relay ? 1.3 : 1),
      w = h / ratio;
    adjusted(diamond, relay ? 17 : 3, center - w, center + w, 1 - h, 1 + h, false);
  }
  if (!relay && p.flick !== 'none') {
    const arrow = skin.sprite(arrowName(p));
    if (arrow) {
      const size = clamp(p.width, 1, 6);
      const mirror = v.mirror ? -1 : 1;
      const dir = (p.flick === 'left' ? -1 : p.flick === 'right' ? 1 : 0) * mirror;
      const w = (size * (p.flick === 'right' ? -1 : 1) * mirror) / 4;
      const index = (dir ? 4 : 10) + Math.round(size) - 1;
      const t = animationTime === undefined ? 0 : (animationTime % 0.5) * 2;
      c.globalAlpha = 1 - t ** 3;
      adjusted(
        arrow,
        index,
        center - w,
        center + w,
        1 - 2 * Math.abs(w) * ratio,
        1,
        false,
        0,
        arrow.naturalWidth,
        dir * t,
        -2 * ratio * t,
      );
    }
  }
  c.restore();
}
