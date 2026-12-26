// SPDX-License-Identifier: AGPL-3.0-only
import { particleImpact } from './particleSheet';
import type { HitCue } from './audition';
import type { View } from './roll';

const colors = {
  tap: '#a6adff',
  hold: '#58ffbd',
  release: '#74ffe3',
  step: '#89ffdb',
  trace: '#7bfaff',
  flick: '#ff77b8',
};
export type Flash = { cue: HitCue; born: number; playing: boolean };

// Reuse a tiny tapered light for each ink. Shearing the beam is cheaper
// than compiling a gradient across a new polygon on every animation frame.
const lights = new Map<string, HTMLCanvasElement>();
function beam(color: string) {
  let light = lights.get(color);
  if (!light) {
    light = document.createElement('canvas');
    light.width = light.height = 96;
    const ctx = light.getContext('2d');
    if (!ctx) return;
    const glow = ctx.createLinearGradient(0, 96, 0, 0);
    glow.addColorStop(0, color);
    glow.addColorStop(1, color + '00');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.moveTo(8, 96);
    ctx.lineTo(88, 96);
    ctx.lineTo(96, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    lights.set(color, light);
  }
  return light;
}

// Limit work on low-end phones. The paused editor renders on demand, so the
// caller only requests another frame while a flash is still alive.
export function drawFlashes(
  ctx: CanvasRenderingContext2D,
  view: View,
  flashes: Flash[],
  now: number,
  simple: boolean,
  tick: number,
  atlas?: HTMLImageElement,
) {
  const life = simple ? 116 : atlas ? 400 : 260;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const { cue, born, playing } of flashes) {
    const t = Math.max(0, (now - born) / life);
    if (t >= 1) continue;
    const p = view.sekai && cue.projected ? cue.projected : cue.point;
    const y = playing ? view.y(tick) : view.y(p.tick);
    const x = view.x(p.lane),
      w = view.lane * p.width;
    if (y < view.top - 36 || y > view.bottom + 40) continue;
    if (atlas && !simple) {
      particleImpact(
        ctx,
        atlas,
        p,
        cue.kind === 'step'
          ? 'step'
          : cue.kind === 'hold' || cue.kind === 'release'
            ? 'hold'
            : 'tap',
        t * 0.6,
        x + w / 2,
        y,
        view.lane,
        false,
        true,
      );
      continue;
    }
    const color = p.critical ? '#ffcf48' : colors[cue.kind];
    const fade = (1 - t) ** 2;
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.globalAlpha = fade * 0.75;
    ctx.lineWidth = 1.8;
    const radius = simple ? 3 : 3 + 12 * t;
    ctx.beginPath();
    ctx.roundRect(x - radius, y - 3 - radius, w + 2 * radius, 6 + 2 * radius, 4);
    ctx.stroke();
    ctx.globalAlpha = fade * 0.55;
    ctx.fillRect(x, y - 3, w, 6);
    if (simple) continue;
    const lift = 1 - (1 - t) ** 3;
    const height = Math.min(view.lane * 2, 72) * (0.55 + lift);
    const direction = p.flick === 'right' ? 1 : p.flick === 'left' ? -1 : 0;
    const glow = beam(color);
    if (glow) {
      ctx.save();
      ctx.globalAlpha = 0.52 * fade;
      ctx.transform(1, 0, -direction, 1, x, y);
      ctx.drawImage(glow, -0.1 * w, -height, w * 1.2, height);
      ctx.restore();
    }
    const sparks = p.critical ? 11 : cue.kind === 'step' ? 3 : 7;
    for (let i = 0; i < sparks; i++) {
      const dy = (0.1 + ((i * 0.618) % 1)) * height * lift;
      const px = x + (i / (sparks - 1)) * (w + lift * 30) - lift * 15 + direction * dy;
      const py = y - dy + 10 * t * t;
      ctx.globalAlpha = (1 - t) * 0.96;
      ctx.fillStyle = i % 2 ? '#fff' : color;
      ctx.fillRect(px, py, 2, i % 3 === 0 ? 5 : 2);
    }
  }
  ctx.restore();
  return flashes.filter((f) => now - f.born < life);
}
