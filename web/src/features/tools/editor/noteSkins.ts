// SPDX-License-Identifier: AGPL-3.0-only
// Supplied OJskImage / Uni-PJSK-Viewer-Frontend PNGs. Keep the original
// bitmaps, notices and GPL text in ../../game/vendor when redistributing.
import { onScopeDispose, watch } from 'vue';
import type { Point } from './model';

export type SkinId = 'custom01' | 'custom02';
type Ctx = CanvasRenderingContext2D;
type Sprite = (name: string) => HTMLImageElement | undefined;

// Vite resolves the filenames, not the image data. Fetch only the textures
// actually visible in this editor (no second renderer or atlas on the plaza).
const urls = import.meta.glob<string>(
  ['../../game/vendor/skins/custom01/notes_*.png', './skins/custom02/notes_*.png'],
  { eager: true, query: '?url', import: 'default' },
);
export const spriteURLs = new Map(
  Object.entries(urls).map(([path, url]) => [path.split('/').slice(-2).join('/'), url]),
);
export function spriteURL(skin: SkinId, name: string) {
  return spriteURLs.get(skin + '/notes_' + name + '.png');
}

export function useNoteSkin(id: () => SkinId, invalidate: () => void) {
  const loaded = new Map<string, HTMLImageElement>();
  let frame = 0;
  function update() {
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0;
        invalidate();
      });
  }
  watch(id, update);
  onScopeDispose(() => {
    cancelAnimationFrame(frame);
    for (const image of loaded.values()) image.onload = null;
    loaded.clear();
  });
  const sprite: Sprite = (name) => {
    const url = spriteURL(id(), name);
    if (!url) return;
    let image = loaded.get(url);
    if (!image) {
      image = new Image();
      image.decoding = 'async';
      image.onload = update;
      loaded.set(url, image);
      image.src = url;
    }
    if (image.complete && image.naturalWidth) return image;
  };
  return { id, sprite };
}

export type Skin = ReturnType<typeof useNoteSkin>;
export type KeyStyle = Pick<Point, 'critical' | 'friction' | 'flick' | 'width'>;
export function capName(p: KeyStyle, hold: boolean) {
  if (p.friction) return p.critical ? '5' : p.flick !== 'none' ? '6' : '4';
  return p.critical ? '0' : p.flick !== 'none' ? '3' : hold ? '1' : '2';
}
export function diamondName(p: KeyStyle, relay: boolean) {
  if (relay) return p.critical ? 'long_among_crtcl' : 'long_among';
  return 'friction_among_' + (p.critical ? 'crtcl' : p.flick !== 'none' ? 'flick' : 'long');
}
export function arrowName(p: KeyStyle) {
  const size = Math.min(6, Math.max(1, Math.round(p.width)));
  return (
    'flick_arrow_' +
    (p.critical ? 'crtcl_' : '') +
    '0' +
    size +
    (p.flick === 'up' ? '' : '_diagonal')
  );
}

export const keyTint = (p: KeyStyle, hold: boolean) =>
  p.critical
    ? '#ffcb44'
    : p.flick !== 'none'
      ? '#ff4485'
      : hold || p.friction
        ? '#35efa1'
        : '#55cdff';

// A 354 × 186 source includes transparent margins and a glow. Anchor the
// *solid* silhouette to the lane, preserve the two endcaps and stretch only
// a clean center strip. Adjacent slices overlap under their opaque centers.
function sliced(ctx: Ctx, image: HTMLImageElement, round: boolean, w: number, h: number) {
  const sw = round ? 252 : 240,
    sh = round ? 90 : 80;
  const sx = (354 - sw) / 2,
    side = round ? 56 : 46;
  const scale = h / sh,
    cap = Math.min(w * 0.47, side * scale);
  const border = (sx * cap) / side,
    height = 186 * scale;
  const x = w / 2 - cap;
  const overlap = Math.min(x, 0.7);
  ctx.drawImage(image, 169, 0, 16, 186, -x - overlap, -height / 2, 2 * (x + overlap), height);
  ctx.drawImage(image, 0, 0, sx + side, 186, -w / 2 - border, -height / 2, cap + border, height);
  ctx.drawImage(image, 354 - sx - side, 0, sx + side, 186, x, -height / 2, cap + border, height);
}

function diamond(ctx: Ctx, image: HTMLImageElement | undefined, size: number, color: string) {
  if (image) {
    ctx.drawImage(image, -size / 2, -size / 2, size, size);
  } else {
    ctx.save();
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = color;
    ctx.fillRect(-size * 0.22, -size * 0.22, size * 0.44, size * 0.44);
    ctx.restore();
  }
}

export function drawCap(
  ctx: Ctx,
  skin: Skin,
  p: KeyStyle,
  hold: boolean,
  relay: boolean,
  w: number,
  h: number,
) {
  const color = keyTint(p, hold);
  if (relay) {
    diamond(ctx, skin.sprite(diamondName(p, true)), h * 1.8, color);
    return;
  }
  const image = skin.sprite(capName(p, hold));
  if (image) sliced(ctx, image, skin.id() === 'custom02', w, h);
  else {
    const height = p.friction ? h / 2 : h;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -height / 2, w, height, h * 0.18);
    ctx.fill();
    ctx.fillStyle = '#ffffffb5';
    ctx.fillRect(-w * 0.42, -height * 0.32, w * 0.84, height * 0.52);
  }
  if (p.friction) diamond(ctx, skin.sprite(diamondName(p, false)), h * 1.68, color);
}

export function drawArrow(
  ctx: Ctx,
  skin: Skin,
  p: KeyStyle,
  height: number,
  lift: number,
  mirror = false,
) {
  const image = skin.sprite(arrowName(p));
  ctx.save();
  if (p.flick !== 'up' && (p.flick === 'right') !== mirror) ctx.scale(-1, 1);
  if (image) {
    const w = (height * image.naturalWidth) / image.naturalHeight;
    ctx.drawImage(image, -w / 2, -height - lift, w, height);
  } else {
    ctx.translate(0, -lift - height * 0.48);
    if (p.flick !== 'up') ctx.rotate(-Math.PI / 6);
    ctx.beginPath();
    ctx.moveTo(-height * 0.36, height * 0.12);
    ctx.lineTo(0, -height * 0.27);
    ctx.lineTo(height * 0.36, height * 0.12);
    ctx.strokeStyle = keyTint(p, false);
    ctx.lineWidth = height * 0.24;
    ctx.stroke();
    ctx.strokeStyle = 'white';
    ctx.lineWidth = height * 0.1;
    ctx.stroke();
  }
  ctx.restore();
}
