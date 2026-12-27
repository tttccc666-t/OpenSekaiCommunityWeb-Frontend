// SPDX-License-Identifier: AGPL-3.0-only
// EffectView::addNoteEffects dispatch, lifetimes from res/effect/0.
// The sheet is optional: use lightweight lights while loading or in simplified mode.
import { holdContact, particleImpact } from './particleSheet';
import { keyTint } from './noteSkins';
import { clamp, type Key, type PreviewFrame, type TimedPoint } from './previewScore';
import type { Ctx, Stage } from './stage';

export function impact(k: Key, mirror: boolean) {
  const { p, relay, hold } = k;
  const slide = p.flick !== 'none';
  const direction = p.flick === 'left' ? -1 : p.flick === 'right' ? 1 : 0;
  const normal = !p.friction && !relay;
  return {
    tint: keyTint(p, hold),
    lane: !relay && (slide ? p.critical : !p.friction),
    aura: normal
      ? slide
        ? p.critical
          ? 0.25
          : 0.35
        : hold
          ? p.critical
            ? 0.3
            : 0.4
          : 0.25
      : 0,
    centered: relay || (p.friction && !slide),
    flash: slide && !relay,
    angle: direction * (mirror ? -1 : 1) * (Math.PI / 12),
    burst: normal ? (slide ? 0.48 : 0.57) : 0,
    delay: slide ? 0 : 0.03,
  };
}

function glow(c: Ctx, x: number, y: number, w: number, h: number, color: string, opacity: number) {
  if (opacity <= 0) return;
  c.save();
  c.translate(x, y);
  c.scale(w, h);
  const halo = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  halo.addColorStop(0, '#ffffff');
  halo.addColorStop(0.26, color + 'c9');
  halo.addColorStop(1, color + '00');
  c.globalAlpha = opacity;
  c.fillStyle = halo;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

function ring(c: Ctx, x: number, w: number, h: number, alpha: number, color: string, u: number) {
  if (alpha <= 0) return;
  c.strokeStyle = color;
  c.lineWidth = Math.max(1, u * 0.019);
  c.globalAlpha = alpha;
  c.beginPath();
  c.ellipse(x, 0, w, h, 0, 0, Math.PI * 2);
  c.stroke();
}

// Recorded stage touches are already in screen order, even in mirror mode.
// Merge adjacent lanes before rasterizing: two antialiased edges would
// otherwise leave a dark seam at the vanishing point.
export function paintLaneLights(c: Ctx, v: Stage, lights: number[]) {
  const top = v.top,
    bottom = Math.min(v.h, v.oy + v.texel * 1176);
  const x = (lane: number, y: number) =>
    v.w / 2 + ((lane - 6) * v.unit * (y - v.origin)) / v.height;
  const fill = c.createLinearGradient(0, top, 0, bottom);
  const line = (v.hit - top) / (bottom - top);
  fill.addColorStop(0, '#bbd7ff38');
  fill.addColorStop(0.54, '#bedaff72');
  fill.addColorStop(line, '#e2f4ffac');
  fill.addColorStop(Math.min(1, line + 0.085), '#b0cdff64');
  fill.addColorStop(1, '#a6bcff00');
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = fill;
  for (let left = 0; left < 12; ) {
    const alpha = lights[left];
    let right = left + 1;
    while (right < 12 && lights[right] === alpha) right++;
    if (alpha > 0) {
      c.globalAlpha = alpha;
      c.beginPath();
      c.moveTo(x(left, top), top);
      c.lineTo(x(right, top), top);
      c.lineTo(x(right, bottom), bottom);
      c.lineTo(x(left, bottom), bottom);
      c.closePath();
      c.fill();
    }
    left = right;
  }
  c.restore();
}

// Draw a single lane wash per track, then the aura, underneath the keys.
export function underneath(c: Ctx, v: Stage, frame: PreviewFrame, light: boolean) {
  const track = v.row(0),
    u = v.unit;
  c.save();
  c.globalCompositeOperation = 'lighter';
  let occupied = 0;
  for (let i = frame.effects.length - 1; i >= 0; i--) {
    const k = frame.effects[i],
      p = k.p,
      age = Math.max(0, frame.time - p.at);
    if (age >= 0.45) break;
    const fx = impact(k, v.mirror);
    for (let j = 0; j < p.width; j++) {
      const lane = p.lane + j;
      if (fx.lane && !light && !(occupied & (1 << lane))) {
        occupied |= 1 << lane;
        const top = v.row(0.72);
        const a = track.x(lane),
          b = track.x(lane + 1);
        const beam = c.createLinearGradient(0, v.hit, 0, top.y);
        beam.addColorStop(0, (p.critical ? fx.tint : '#ffffff') + '80');
        beam.addColorStop(0.46, fx.tint + '38');
        beam.addColorStop(1, fx.tint + '00');
        c.fillStyle = beam;
        c.globalAlpha = (1 - age / 0.45) ** 2;
        c.beginPath();
        c.moveTo(a, v.hit);
        c.lineTo(b, v.hit);
        c.lineTo(top.x(lane + 1), top.y);
        c.lineTo(top.x(lane), top.y);
        c.closePath();
        c.fill();
      }
      if (age < fx.aura)
        glow(
          c,
          track.x(lane + 0.5),
          v.hit,
          u * 0.86,
          u * 0.54,
          fx.tint,
          0.92 * (1 - age / fx.aura),
        );
    }
  }
  c.restore();
}

// A long note's head follows its actual curved and changing-width segment,
// even when the chart reverses. Invisible guides never create an anchor.
export function aboveKeys(
  c: Ctx,
  v: Stage,
  frame: PreviewFrame,
  anchors: TimedPoint[],
  light: boolean,
  atlas?: HTMLImageElement,
) {
  const row = v.row(0),
    u = v.unit;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.translate(0, v.hit);
  for (const a of anchors) {
    const x = row.x(a.lane + a.width / 2),
      w = a.width * u;
    const t = frame.time - a.at;
    if (atlas && !light) {
      holdContact(c, atlas, a, x, w, u, Math.max(0, t));
      continue;
    }
    const tint = keyTint(a, true);
    glow(c, x, 0, w * 0.62, u * 0.5, tint, 0.64 + 0.12 * Math.cos(t * 4 * Math.PI));
    if (!light && t > 0.07) {
      for (let i = 0; i < 6; i++) {
        const f = ((t - 0.07) / 1.2 + i / 6) % 1;
        glow(
          c,
          x + Math.sin(i * 6.82 + f) * w * 0.42,
          -u * f * 0.94,
          u * 0.055,
          u * 0.14,
          tint,
          (1 - f) * 0.95,
        );
      }
    }
  }
  for (const k of frame.effects.slice(-56)) {
    const { p, relay } = k;
    const fx = impact(k, v.mirror);
    const age = Math.max(0, frame.time - p.at);
    const x = row.x(p.lane + p.width / 2);
    if (atlas && !light) {
      particleImpact(c, atlas, p, relay ? 'step' : k.hold ? 'hold' : 'tap', age, x, 0, u, v.mirror);
      continue;
    }
    if (fx.centered) {
      const t = clamp(age / (relay ? 0.3 : 0.35));
      glow(c, x, 0, u * 0.94, u * 0.68, fx.tint, 1 - age / 0.2);
      ring(c, x, u * (0.26 + t * 0.51), u * (0.14 + t * 0.28), 1 - t, fx.tint, u);
      if (!relay && !light)
        ring(c, x, u * (0.16 + t * 0.37), u * (0.08 + t * 0.2), 1 - t, '#fff', u);
    }
    if (fx.flash && age < 0.5) {
      c.save();
      c.translate(x, 0);
      c.rotate(fx.angle);
      const alpha = (1 - age / 0.5) ** 2;
      glow(c, 0, -0.64 * u, 0.61 * u, 1.94 * u, fx.tint, alpha);
      glow(c, 0, -0.5 * u, 0.11 * u, 1.8 * u, '#ffffff', alpha);
      c.restore();
    }
    if (!fx.burst || light || age < fx.delay) continue;
    const t = clamp((age - fx.delay) / fx.burst);
    const w = p.width * u,
      fade = (1 - t) ** 1.7;
    glow(c, x, -u * 0.12, Math.max(w * 0.65, u * 1.25), u * 0.88, fx.tint, fade * 0.83);
    for (const [delay, duration, radius] of [
      [0.02, 0.4, 1.4],
      [0.01, 0.52, 0.91],
      [0.05, 0.5, 1.14],
    ]) {
      const phase = (age - delay) / duration;
      if (phase < 0 || phase >= 1) continue;
      const size = u * radius * (0.37 + phase * 1.29);
      ring(c, x, size, size * 0.38, (1 - phase) ** 2 * 0.79, fx.tint, u);
    }
    c.fillStyle = '#faffff';
    c.globalAlpha = fade;
    for (let i = 0; i < (p.critical ? 15 : 10); i++) {
      const phase = p.tick * 0.017 + i * 2.4;
      const dy = 0.85 + Math.cos(phase * 1.33) * 0.48;
      const size = Math.max(1, u * (i % 3 ? 0.048 : 0.078)) * (1 - t * 0.7);
      c.save();
      c.translate(
        x + Math.sin(phase) * (w * 0.38 + t * u * 0.85),
        -u * (0.04 + dy * t * (2 - t) * 1.67),
      );
      c.rotate(Math.PI / 4 + t * 2.8);
      c.fillRect(-size / 2, -size / 2, size, size);
      c.restore();
    }
  }
  c.restore();
}
