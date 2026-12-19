// SPDX-License-Identifier: AGPL-3.0-only
// Port of ScorePreviewWindow::drawHudOverlay. Score/life pin to the top of
// the pane; combo and judge stay relative to the centered 16:9 camera.
import { clamp, hitDuration, type PreviewFrame } from './previewScore';
import type { Stage, Ctx } from './stage';
import type { FetchSprite } from './previewAssets';

export type HudOptions = {
  score: boolean;
  life: boolean;
  combo: boolean;
  perfect: boolean;
  motion: boolean;
};
const optical = [
  [-0.024, -0.036],
  [3.089, 3.166],
  [0.498, 0.472],
  [1.294, 2.255],
  [0.436, 0.966],
  [-0.421, 0.086],
  [-0.071, -0.876],
  [-0.891, -0.689],
  [0.216, 0.203],
  [0.067, 0.868],
];
const lifeDigits = '0001';
export function judgeScale(since: number, motion: boolean) {
  if (!motion || since < 2 / 60 || since > hitDuration) return 0;
  return since >= 5 / 60 ? 1 : clamp(1 - (-1.45 + 15 * since) ** 4);
}
export function paintHud(c: Ctx, v: Stage, f: PreviewFrame, opt: HudOptions, get: FetchSprite) {
  c.save();
  c.translate(v.ox, 0);
  c.scale(v.ui, v.ui);
  function image(id: string, x: number, y: number, w: number, h: number, ratio = 1) {
    const tex = get('editor/hud/' + id);
    if (tex && ratio > 0)
      c.drawImage(tex, 0, 0, tex.naturalWidth * ratio, tex.naturalHeight, x, y, w * ratio, h);
  }
  const { score, bar, rank } = f.gauge;
  if (opt.score) {
    c.save();
    c.translate(36, -3);
    c.scale(1.5 * v.hudScale, 1.5 * v.hudScale);
    image('score/bg', 0, 0, 444, 96);
    image('score/bar', 79, 37, 354, 16, bar);
    image('score/fg', 0, 0, 444, 96);
    image('score/rank/chr/' + rank, 10, 13, 49, 58);
    image('score/rank/txt/en/' + rank, 6, 77, 60, 8);
    const digits = String(score).padStart(8, 'n');
    for (let i = 0; i < digits.length; i++) {
      const ch = digits[i],
        index = Number(ch) || 0;
      for (const main of [0, 1]) {
        const tex = get('editor/hud/score/digit/' + (main ? '' : 's') + ch);
        if (!tex) continue;
        const h = main ? 29 : 36,
          scale = h / tex.naturalHeight,
          w = scale * tex.naturalWidth;
        c.drawImage(tex, 93 + 22 * i - optical[index][main] * scale - w / 2, main ? 60 : 56, w, h);
      }
    }
    c.restore();
  }

  if (opt.life) {
    c.save();
    c.translate(1886 * (1 - v.hudScale), 0);
    c.scale(v.hudScale, v.hudScale);
    image('life/bg', 1442, 11, 444, 104);
    image('life/normal', 1442, 11, 444, 104);
    for (let i = 0; i < 4; i++) {
      for (const main of [0, 1]) {
        const tex = get('editor/hud/life/digit/' + (main ? '' : 's') + lifeDigits[i]);
        if (!tex) continue;
        const h = main ? 34 : 37,
          w = (h * tex.naturalWidth) / tex.naturalHeight;
        c.drawImage(tex, 1774 - 22 * i - w / 2, main ? 21 : 19, w, h);
      }
    }
    c.restore();
  }
  c.translate(0, v.oy / v.ui);
  if (opt.combo && f.combo > 0) {
    c.save();
    c.translate(1634, 466);
    c.scale(1.25, 1.25);
    const tag = get('editor/combo/pt'),
      shine = get('editor/combo/pe');
    const pulse = opt.motion ? (1 + Math.sin((f.songTime * Math.PI * 4) / 3)) * 0.5 : 0.5;
    if (tag && shine) {
      const w = (127 * shine.naturalWidth) / tag.naturalWidth,
        h = (42 * shine.naturalHeight) / tag.naturalHeight;
      c.globalAlpha = pulse;
      c.drawImage(shine, -w / 2, -70 - h / 2, w, h);
      c.globalAlpha = 1;
      c.drawImage(tag, -63.5, -88, 127, 42);
    }
    const t = opt.motion ? f.since : 1;
    const zoom = 0.85 * (clamp(t / 0.1) * 0.4 + 0.6);
    const rate = clamp((t - 0.08) / 0.16),
      flash = t >= 0.08 ? 0.8 * (1 - rate) : 0;
    const digits = String(f.combo);
    for (let i = 0; i < digits.length; i++) {
      const main = get('editor/combo/p' + digits[i]),
        glow = get('editor/combo/b' + digits[i]);
      if (!main) continue;
      const scaleY = 134 / main.naturalHeight;
      function layer(tex: HTMLImageElement | undefined, s: number, alpha: number) {
        if (!tex || alpha <= 0.001) return;
        const x = (i - digits.length / 2 + 0.5) * 92 * s;
        const w = tex.naturalWidth * scaleY * s,
          h = tex.naturalHeight * scaleY * s;
        c.globalAlpha = alpha;
        c.drawImage(tex, x - w / 2, 18 * s - h / 2, w, h);
      }
      const accent = 0.85 * (1 + 0.45 * rate);
      layer(glow, accent, flash);
      layer(main, accent, flash * 0.7);
      layer(glow, zoom, pulse);
      layer(main, zoom, 1);
    }
    c.restore();
  }
  if (opt.perfect) {
    const s = judgeScale(f.since, opt.motion);
    if (s > 0) image('judge/perfect', 960 - 155 * s, 667.5 - 40.5 * s, 310 * s, 81 * s);
  }
  c.restore();
}
