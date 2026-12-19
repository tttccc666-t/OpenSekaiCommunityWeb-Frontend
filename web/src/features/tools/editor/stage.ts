// SPDX-License-Identifier: AGPL-3.0-only
// Port of MikuMikuWorld/PreviewEngine.h and ScorePreview.cpp.
// The framebuffer grows past a centered 1920 x 1080 playfield. The vanishing
// point is above it, not at the top edge. The first 47 atlas pixels are offstage.
import { approach, clamp } from './previewScore';
import type { FetchSprite } from './previewAssets';
export type Ctx = CanvasRenderingContext2D;

export function stage(w: number, h: number, mirror = false) {
  const ui = Math.min(w / 1920, h / 1080);
  const ox = (w - 1920 * ui) / 2,
    oy = (h - 1080 * ui) / 2;
  const texel = ((1080 * (927 / 800)) / 1176) * ui;
  // Portrait panes have spare space above the centred stage. Keep the
  // two top HUD elements legible without changing any lane coordinates.
  const hudScale = w < h && w < 600 ? 1.53 : 1;
  const origin = oy - 47 * texel;
  const unit = (1420 * texel) / 12;
  const height = 850 * texel;
  const hit = origin + height;
  const top = origin + height * approach(1);
  function row(d: number, reverse = false) {
    const z = approach(clamp(d));
    const scale = reverse ? 2 - z : z;
    const lane = unit * scale;
    const y = origin + height * scale;
    const x = (i: number) => w / 2 + (mirror ? -1 : 1) * (i - 6) * lane;
    return { x, y, lane, scale, height: 75 * texel * scale };
  }
  const coverY = (percent: number) => oy + (texel * 803 * percent) / 100;
  return {
    w,
    h,
    ui,
    hudScale,
    ox,
    oy,
    origin,
    texel,
    top,
    hit,
    unit,
    height,
    row,
    mirror,
    coverY,
  };
}
export type Stage = ReturnType<typeof stage>;

// Source atlas rectangles and non-rectangular, normalized jacket UVs.
const sprites: [number, number, number, number][] = [
  [0, 0, 2048, 1176],
  [0, 1176, 2048, 390],
  [0, 1566, 840, 840],
  [840, 2366, 498, 474],
  [0, 2406, 322, 212],
  [480, 2406, 240, 136],
  [1248, 1566, 800, 800],
  [1520, 2376, 474, 428],
  [480, 2556, 310, 196],
  [0, 2622, 244, 130],
];
const jacketUV = {
  Left: [303.8, 504.8, 317.5, 297.7, 5.5, 278.3, -8, 497.4],
  Right: [749.5, 377.7, 738.2, 188.1, 415, 171.4, 432.1, 363.9],
  LeftMirror: [
    292.761414, 247.401382, 310.765869, 491.944763, 6.892246, 498.470642, -6.246704, 258.264862,
  ],
  RightMirror: [
    733.444458, 183.954681, 743.541321, 355.960449, 418.899414, 332.759491, 410.746246, 155.907684,
  ],
  Center: [
    755.541687, 744.057861, 739.961182, -1.859504, 0.043696, -1.859504, -17.484388, 744.057861,
  ],
  MirrorCenter: [
    747.697083, 2.164453, 743.909424, 731.297241, -1.864066, 731.297241, 3.837242, 2.164453,
  ],
};
function paintWindows(atlas: HTMLImageElement, jacket: HTMLImageElement) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2048;
  const c = canvas.getContext('2d')!;
  const tile = document.createElement('canvas');
  const mask = document.createElement('canvas');
  const stencil = mask.getContext('2d', { willReadFrequently: true })!;
  function window(x: number, y: number, w: number, h: number, index: number, alpha: number) {
    c.globalAlpha = alpha;
    c.drawImage(atlas, ...sprites[index], x, y, w, h);
    c.globalAlpha = 1;
  }
  function masked(
    x: number,
    y: number,
    w: number,
    h: number,
    index: number,
    uv: number[],
    alpha: number,
  ) {
    tile.width = w;
    tile.height = h;
    const m = tile.getContext('2d')!;
    const xx = [w, w, 0, 0],
      yy = [h, 0, 0, h];
    function corner(a: number, b: number, d: number) {
      const u = uv[a * 2],
        v = uv[a * 2 + 1];
      const u1 = uv[b * 2] - u,
        v1 = uv[b * 2 + 1] - v;
      const u2 = uv[d * 2] - u,
        v2 = uv[d * 2 + 1] - v;
      const det = u1 * v2 - u2 * v1;
      const sx = (z: number[]) => ((z[b] - z[a]) * v2 - (z[d] - z[a]) * v1) / det;
      const sy = (z: number[]) => ((z[d] - z[a]) * u1 - (z[b] - z[a]) * u2) / det;
      m.save();
      m.beginPath();
      for (const i of [a, b, d]) m.lineTo(xx[i], yy[i]);
      m.closePath();
      m.clip();
      m.transform(
        sx(xx),
        sx(yy),
        sy(xx),
        sy(yy),
        xx[a] - sx(xx) * u - sy(xx) * v,
        yy[a] - sx(yy) * u - sy(yy) * v,
      );
      m.drawImage(jacket, 0, 0, 740, 740);
      m.restore();
    }
    corner(0, 1, 2);
    corner(0, 2, 3);
    // masking.frag discards pixels below the alpha threshold. The mask's
    // remaining opacity modulates the overlay, NOT the jacket underneath it.
    mask.width = w;
    mask.height = h;
    stencil.drawImage(atlas, ...sprites[index], 0, 0, w, h);
    const pixels = stencil.getImageData(0, 0, w, h);
    for (let i = 3; i < pixels.data.length; i += 4)
      pixels.data[i] = pixels.data[i] * alpha < 0.039 * 255 ? 0 : 255;
    stencil.putImageData(pixels, 0, 0);
    m.globalCompositeOperation = 'destination-in';
    m.drawImage(mask, 0, 0);
    c.globalAlpha = alpha;
    c.drawImage(tile, x, y);
    window(x, y, w, h, index, 1);
  }
  masked(602, 816, 264, 174, 4, jacketUV.Left, 0.65);
  masked(1205, 629, 200, 114, 5, jacketUV.Right, 0.65);
  masked(615, 1170, 256, 162, 8, jacketUV.LeftMirror, 0.35);
  masked(1186, 1387, 196, 105, 9, jacketUV.RightMirror, 0.35);
  window(682, 497, 686, 686, 2, 1);
  window(699, 958, 651, 650, 6, 0.6);
  masked(824, 666, 400, 384, 3, jacketUV.Center, 0.8);
  masked(834, 1120, 386, 336, 7, jacketUV.MirrorCenter, 0.5);
  window(0, 1251, 2048, 390, 1, 0.8);
  return canvas;
}

const windows = new WeakMap<HTMLImageElement, HTMLCanvasElement>();
export function paintStage(
  ctx: Ctx,
  v: Stage,
  opacity: number,
  brightness: number,
  get: FetchSprite,
  jacket?: HTMLImageElement,
) {
  const atlas = get('editor/stage');
  const background = get('editor/default');
  const { w, h, texel, oy, ui } = v;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  // Extend the default image's black edge through any portrait letterbox.
  ctx.fillStyle = w < h ? '#000' : '#202020';
  ctx.fillRect(0, 0, w, h);
  const side = ui * 2462.25;
  const box: [number, number, number, number] = [(w - side) / 2, (h - side) / 2, side, side];
  if (background) {
    if (side >= h) ctx.drawImage(background, ...box);
    else {
      // Extend only the margins of the atlas to fill tall mobile panes.
      // The native centre, six jacket windows and judgement geometry remain
      // at their unmodified scale, including on rotation or split-screen.
      const sw = background.naturalWidth,
        sh = background.naturalHeight;
      const middle = 0.58;
      const seam = (1 - middle) / 2;
      const pad = (h - side * middle) / 2;
      ctx.drawImage(background, 0, 0, sw, sh * seam, box[0], 0, side, pad + 0.5);
      ctx.drawImage(
        background,
        0,
        sh * (1 - seam),
        sw,
        sh * seam,
        box[0],
        h - pad - 0.5,
        side,
        pad + 0.5,
      );
      ctx.drawImage(background, 0, sh * seam, sw, sh * middle, box[0], pad, side, side * middle);
    }
  }
  if (jacket?.complete && jacket.naturalWidth && atlas) {
    let cached = windows.get(jacket);
    if (!cached) {
      cached = paintWindows(atlas, jacket);
      windows.set(jacket, cached);
    }
    ctx.drawImage(cached, ...box);
  }
  if (brightness < 100) {
    ctx.fillStyle = '#000';
    ctx.globalAlpha = 1 - brightness / 100;
    ctx.fillRect(0, 0, w, h);
  }
  if (atlas) {
    ctx.globalAlpha = opacity / 100;
    ctx.drawImage(atlas, ...sprites[0], w / 2 - 1024 * texel, oy, 2048 * texel, 1176 * texel);
  }
  ctx.restore();
}

// The editor's 10×40 simultaneous-connection strip is constant along X:
// a 10-pixel white centre and a faint dark falloff on either side. Its
// transform (sprite 16) halves the note height, including the lane taper.
export function connection(ctx: Ctx, v: Stage, y: number, left: number, right: number) {
  const half = Math.max(1.3, ((y - v.origin) * (75 / 850)) / 4);
  const x = v.w / 2;
  const ratio = half / (y - v.origin);
  const span = ctx.createLinearGradient(0, y - half, 0, y + half);
  span.addColorStop(0, '#00000000');
  span.addColorStop(0.36, '#00000014');
  span.addColorStop(0.38, '#ffffffe6');
  span.addColorStop(0.62, '#ffffffe6');
  span.addColorStop(0.64, '#00000014');
  span.addColorStop(1, '#00000000');
  ctx.fillStyle = span;
  ctx.beginPath();
  ctx.moveTo(left + (x - left) * ratio, y - half);
  ctx.lineTo(right + (x - right) * ratio, y - half);
  ctx.lineTo(right + (right - x) * ratio, y + half);
  ctx.lineTo(left + (left - x) * ratio, y + half);
  ctx.closePath();
  ctx.fill();
}
