// SPDX-License-Identifier: AGPL-3.0-only
import type { Point } from './model';
import type { Ctx } from './stage';

export const particleSheet = 'effect/0/tex_note_common_all_v2';
// From res/effect/0/fx_note_{critical_,}{normal,long,flick}_gen.json:
// 8x8 sheet frame, delay, lifetime and effective start size (in lanes).
const ripples = [
  [
    [
      [4, 0.03, 0.57, 1.344],
      [13, 0.02, 0.4, 3.485],
      [5, 0.01, 0.52, 2.218],
      [13, 0.05, 0.5, 2.81],
    ],
    [
      [20, 0.03, 0.57, 2.36],
      [21, 0.02, 0.4, 5],
      [29, 0.01, 0.52, 4],
      [29, 0, 0.5, 3.5],
    ],
  ],
  [
    [
      [32, 0.03, 0.57, 1.344],
      [41, 0.05, 0.5, 4.5],
      [41, 0.01, 0.52, 2.49],
      [40, 0, 0.5, 2.688],
    ],
    [
      [32, 0.03, 0.57, 1.344],
      [57, 0.05, 0.5, 4.5],
      [21, 0.01, 0.52, 2.49],
      [28, 0, 0.5, 2.688],
    ],
  ],
  [
    [
      [36, 0, 0.48, 2],
      [36, 0, 0.25, 2],
      [44, 0, 0.43, 4.435],
      [44, 0, 0.43, 4.435],
    ],
    [
      [52, 0, 0.48, 2],
      [52, 0, 0.25, 2],
      [60, 0, 0.43, 5.5],
      [57, 0, 0.3, 5.5],
    ],
  ],
] as const;
function sprite(
  ctx: Ctx,
  image: HTMLImageElement,
  index: number,
  x: number,
  y: number,
  w: number,
  h: number,
  opacity: number,
  cols = 8,
  rows = 8,
) {
  if (opacity <= 0 || w <= 0 || h <= 0) return;
  const sw = image.naturalWidth / cols;
  const sh = image.naturalHeight / rows;
  ctx.globalAlpha = Math.min(1, opacity);
  // A half-texel inset keeps adjacent sprites out of bilinear filtering.
  ctx.drawImage(
    image,
    (index % cols) * sw + 0.5,
    Math.floor(index / cols) * sh + 0.5,
    sw - 1,
    sh - 1,
    x - w / 2,
    y - h / 2,
    w,
    h,
  );
}

// The preview is seekable: no frame counters, Math.random, or independent timers.
// The timeline uses the same art, with less spread to keep adjacent notes readable.
export function particleImpact(
  ctx: Ctx,
  image: HTMLImageElement,
  p: Point,
  kind: 'tap' | 'hold' | 'step',
  age: number,
  x: number,
  y: number,
  u: number,
  mirror = false,
  compact = false,
) {
  if (age < 0 || age >= 0.6) return;
  const gold = Number(p.critical),
    swipe = p.flick !== 'none',
    small = kind === 'step' || p.friction;
  const type = swipe ? 2 : kind === 'hold' ? 1 : 0;
  const angle =
    ((p.flick === 'left' ? -1 : p.flick === 'right' ? 1 : 0) * (mirror ? -1 : 1) * Math.PI) / 12;
  const unit = compact ? Math.min(36, u * 0.87) : u;
  const fade = (1 - age / 0.6) ** 2;
  ctx.save();
  ctx.translate(x, y);
  if (small) {
    const phase = age / 0.32;
    const radius = (0.68 + phase * 1.29) * unit;
    sprite(ctx, image, gold ? 57 : 42, 0, 0, radius, radius * 0.55, 1 - phase);
    sprite(ctx, image, gold ? 51 : 35, 0, 0, 1.2 * unit, unit, (1 - phase) * 0.86);
  } else {
    const layers = ripples[type][gold];
    for (let i = 0; i < layers.length; i++) {
      const [frame, delay, life, size] = layers[i];
      const t = (age - delay) / life;
      if (t < 0 || t >= 1) continue;
      const d = unit * size * (i ? 0.32 + Math.sqrt(t) * 0.92 : 1 + t * 0.18);
      sprite(
        ctx,
        image,
        frame,
        0,
        0,
        d,
        d * (i ? 0.41 : 0.57),
        (1 - t) ** 1.65 * (i ? 0.73 : 0.96),
      );
    }
    const glow = gold ? (swipe ? 54 : 23) : swipe ? 38 : kind === 'hold' ? 35 : 7;
    sprite(ctx, image, glow, 0, -unit * 0.05, Math.min(6, p.width + 1.2) * unit, unit * 1.64, fade);
  }
  if (swipe && age < 0.5) {
    ctx.save();
    ctx.rotate(angle);
    const h = unit * (2.7 + age * 3.7);
    sprite(ctx, image, gold ? 31 : 23, 0, -h * 0.39, unit * 1.52, h, (1 - age / 0.5) ** 1.6, 8, 4);
    ctx.restore();
  }
  const count = small ? 4 : compact ? 7 : gold ? 15 : 11;
  const t = Math.min(1, age / (small ? 0.34 : 0.55));
  for (let i = 0; i < count; i++) {
    const seed = p.tick * 0.017 + i * 2.4 + p.lane * 0.31;
    const dy =
      (0.22 + (Math.cos(seed * 1.33) + 1) * 0.52) *
      unit *
      t *
      (2 - t) *
      (small ? 0.9 : swipe ? 2.8 : 1.8);
    const dx =
      Math.sin(seed) * (Math.min(4, p.width) * 0.28 + t * 0.8) * unit * (small ? 0.48 : 1) +
      Math.sin(angle) * dy;
    const size = unit * (i % 3 ? 0.15 : 0.32) * (1 - t * 0.75);
    const star = gold ? 51 : swipe ? 49 : type === 1 ? 50 : 48;
    sprite(ctx, image, star, dx, -dy, size, size, 1 - t * t, 16, 16);
  }
  ctx.restore();
}

export function holdContact(
  ctx: Ctx,
  image: HTMLImageElement,
  p: Point,
  x: number,
  w: number,
  u: number,
  t: number,
) {
  const pulse = 0.85 + 0.15 * Math.cos(t * 4 * Math.PI);
  const diameter = Math.min(u * 2.6, w * 1.2) * pulse;
  sprite(ctx, image, p.critical ? 48 : 32, x, 0, diameter, diameter * 0.52, 0.9);
  sprite(ctx, image, p.critical ? 51 : 35, x, 0, w * 1.25, u * 0.98, pulse * 0.82);
  for (let i = 0; i < 7; i++) {
    const f = ((t % 1) + i / 7) % 1;
    const s = (1 - f * 0.72) * u * 0.25;
    sprite(
      ctx,
      image,
      p.critical ? 51 : 50,
      x + Math.sin(i * 6.82 + f) * w * 0.42,
      -u * f,
      s,
      s,
      (1 - f) * 0.96,
      16,
      16,
    );
  }
}
