// SPDX-License-Identifier: AGPL-3.0-only
import { particleSheet } from './particleSheet';
import { underneath, aboveKeys, paintLaneLights } from './previewEffects';
import type { Skin } from './noteSkins';
import { bend, clamp, mix, type PreviewFrame, type Key, type Trail } from './previewScore';
import { connection, type Ctx, type Stage } from './stage';
import { paintSprite, texturedQuad } from './previewSprites';
import { guideRow, trailTexture, type FetchSprite } from './previewAssets';
import type { Mesh } from './previewMesh';
import { drawHand, hintFor, type HandHints } from './handHints';
type Display = {
  hints?: HandHints;
  mesh: Mesh;
  skin: Skin;
  get: FetchSprite;
  simultaneous: boolean;
  effects: boolean;
  simpleEffects: boolean;
  reducedMotion?: boolean;
  flick: boolean;
  hold: boolean;
  holdAlpha: number;
  guideAlpha: number;
  cover: number;
  opacity: number;
};

function path(c: Ctx, v: Stage, frame: PreviewFrame, trail: Trail, display: Display) {
  const { a, b, head, normal, guide } = trail;
  const time = frame.time;
  if (time >= b.at || b.at === a.at) return;
  const held = time >= a.at;
  const progress = held ? clamp((time - a.at) / (b.at - a.at)) : 0;
  const start = held ? 0 : (a.position - frame.pos) / head.duration;
  const end = (b.position - frame.pos) / head.duration;
  const active = time >= head.at;
  const reverse = head.speed < 0;
  const tex = display.get(trailTexture(display.skin.id(), guide));
  if (start !== end && tex) {
    const zero = -start / (end - start),
      one = (1 - start) / (end - start);
    const from = clamp(Math.min(zero, one)),
      until = clamp(Math.max(zero, one));
    const span = Math.abs(clamp(end) - clamp(start));
    const steps = Math.max(
      1,
      (a.ease === 'linear' ? 10 : 15) + Math.trunc(Math.log(Math.max(span, 4.5399e-5)) + 0.5),
    );
    const alpha = (guide ? display.guideAlpha : display.holdAlpha) / 100;
    const pulse = active && display.hold ? (1 - Math.cos((time - head.at) * Math.PI * 2)) / 3 : 0;
    function point(t: number) {
      const progressInSegment = mix(progress, 1, t);
      const p = bend(a, b, progressInSegment),
        r = v.row(mix(start, end, t), reverse);
      const x = r.x(p.lane + p.width / 2),
        hw = (p.width * r.lane) / 2;
      const rate = (trail.index + progressInSegment) / trail.segments;
      const sy = guide ? guideRow(head.critical, rate) : head.critical ? 13 : 5;
      return { left: x - hw, right: x + hw, y: r.y, sy };
    }

    c.save();
    const draw = display.mesh?.draw ?? texturedQuad;
    let p = point(from);
    for (let i = 1; i <= steps; i++) {
      const q = point(mix(from, until, i / steps));
      const x = guide ? 3 : 36;
      const h = guide ? Math.max(0.02, p.sy - q.sy) : 2;
      c.globalAlpha = alpha * (1 - pulse);
      draw(
        c,
        tex,
        x,
        guide ? q.sy : p.sy,
        tex.naturalWidth - 2 * x,
        h,
        q.left,
        q.right,
        q.y,
        p.left,
        p.right,
        p.y,
      );
      if (pulse > 0) {
        c.globalAlpha = alpha * pulse;
        draw(
          c,
          tex,
          x,
          guide ? q.sy - 56 : p.sy - 4,
          tex.naturalWidth - 2 * x,
          h,
          q.left,
          q.right,
          q.y,
          p.left,
          p.right,
          p.y,
        );
      }
      p = q;
    }
    c.restore();
  }
  if (held && normal && (!frame.held || frame.held(head)))
    return { ...head, ...bend(a, b, progress) };
}

function key(ctx: Ctx, v: Stage, frame: PreviewFrame, display: Display, k: Key) {
  const { p, relay, hold } = k;
  const row = v.row(frame.distance(p), p.speed < 0);
  if (row.y > v.h + row.height * 4) return;
  paintSprite(
    ctx,
    v,
    display.skin,
    p,
    hold,
    relay,
    row.scale,
    display.flick ? frame.songTime : undefined,
    display.mesh?.draw,
  );
}
export function paintFrame(ctx: Ctx, v: Stage, frame: PreviewFrame, display: Display) {
  ctx.clearRect(0, 0, v.w, v.h);
  ctx.save();
  if (display.cover) {
    const bottom = v.coverY(display.cover);
    const atlas = display.get('editor/stage');
    if (atlas && display.opacity) {
      const height = bottom - v.oy;
      const x = v.w / 2 - 1024 * v.texel;
      ctx.save();
      ctx.globalAlpha = display.opacity / 100;
      ctx.drawImage(atlas, 0, 0, 2048, height / v.texel, x, v.oy, 2048 * v.texel, height);
      ctx.globalCompositeOperation = 'source-in';
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#000';
      ctx.fillRect(x, v.oy, 2048 * v.texel, height);
      ctx.restore();
    }
    ctx.beginPath();
    ctx.rect(0, bottom, v.w, v.h - bottom);
    ctx.clip();
  }
  if (frame.laneLights && !display.reducedMotion) paintLaneLights(ctx, v, frame.laneLights);
  if (display.simultaneous) {
    for (const chord of frame.chords) {
      const row = v.row(frame.distance(chord.p), chord.p.speed < 0);
      connection(ctx, v, row.y, row.x(chord.left), row.x(chord.right));
    }
  }
  display.mesh?.begin(ctx, v);
  const anchors = [];
  for (const trail of frame.paths) {
    const anchor = path(ctx, v, frame, trail, display);
    if (anchor) anchors.push(anchor);
  }
  const particles = display.effects && (frame.effects.length > 0 || anchors.length > 0);
  if (particles && frame.effects.length) {
    if (frame.paths.length) display.mesh?.end(ctx, v);
    underneath(ctx, v, frame, display.simpleEffects);
    if (frame.paths.length) display.mesh?.begin(ctx, v);
  }
  for (const anchor of anchors)
    paintSprite(ctx, v, display.skin, anchor, true, false, 1, undefined, display.mesh?.draw);
  for (const k of frame.upcoming) key(ctx, v, frame, display, k);
  display.mesh?.end(ctx, v);
  // WebGL batches the cap sprites. Overlay only after the batch flushes,
  // inside the same lane-cover clip and perspective transform.
  if (display.hints) {
    for (const { p, authored, hold, relay } of frame.upcoming) {
      const mark = hintFor(display.hints, authored ?? p, hold, relay);
      if (!mark) continue;
      const row = v.row(frame.distance(p), p.speed < 0);
      drawHand(
        ctx,
        mark,
        row.x(p.lane + p.width / 2),
        row.y,
        row.lane * p.width,
        row.height * (relay ? 0.54 : 1),
        v.mirror,
      );
    }
  }
  ctx.restore();
  if (display.cover) {
    const y = v.coverY(display.cover);
    const width = ((6 + 0.12 * (1 - display.cover / 100)) * v.unit * (y - v.origin)) / v.height;
    ctx.save();
    ctx.globalAlpha = display.opacity / 100;
    connection(ctx, v, y, v.w / 2 - width, v.w / 2 + width);
    ctx.restore();
  }
  if (particles)
    aboveKeys(
      ctx,
      v,
      frame,
      anchors,
      display.simpleEffects,
      display.simpleEffects ? undefined : display.get(particleSheet),
    );
}
