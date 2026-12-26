// SPDX-License-Identifier: AGPL-3.0-only
import { gridClock, meterGrid, type Chart } from '../tools/engine/timing';
import { asEditorChart, isGuide, type HoldNote } from '../tools/editor/model';
import { holdShape, bend } from '../tools/editor/roll';
import type { Analysis } from './contract';
import { handColors, handOf } from './hands';

// The predictor emits judgement timestamps on the score clock, with no audio
// filler. Apply the package offset exactly once, and only for local playback.
export function audioPosition(scoreSeconds: number, offsetMs: number) {
  return scoreSeconds - offsetMs / 1000;
}
function activeRow<T>(rows: T[], valid: (item: T) => boolean) {
  let low = 0,
    high = rows.length;
  while (low < high) {
    const i = (low + high) >>> 1;
    if (valid(rows[i])) low = i + 1;
    else high = i;
  }
  return rows[low - 1];
}
export function scoreView(data: Analysis, source?: Chart) {
  const points = [...data.points].sort((a, b) => a[0] - b[0]);
  const hands = { L: 0, R: 0 };
  for (const p of points) {
    const hand = handOf(data.fingers[p[3]]);
    if (hand && p[5] !== 'tick' && p[5] !== 'relay') hands[hand]++;
  }
  const clock = source ? gridClock(source.bpms, 0) : undefined;
  const bars = source ? meterGrid(source.meters) : undefined;
  let holds: HoldNote[] = [];
  if (source) {
    try {
      holds = asEditorChart(source).notes.filter((n): n is HoldNote => n.type === 'hold');
    } catch {
      /* A legacy file may still have usable judgement data. */
    }
  }
  function section(at: number) {
    if (!source || !clock || !bars) return null;
    const tick = Math.max(0, Math.round(clock.tick(at)));
    const { measure } = bars.atTick(tick);
    const bpm = activeRow(source.bpms, (p) => p.tick <= tick)?.bpm;
    const meter = activeRow(source.meters, (p) => p.measure <= measure);
    if (!meter || !bpm) return null;
    return {
      measure: measure + 1,
      bpm: Number(bpm.toFixed(2)),
      signature: meter.numerator + '/' + meter.denominator,
    };
  }
  function draw(canvas: HTMLCanvasElement, at: number) {
    const ctx = canvas.getContext('2d');
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!ctx || w < 20 || h < 20) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const width = Math.round(w * dpr),
      height = Math.round(h * dpr);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const unit = (w - 49) / 12,
      x = (lane: number) => 41 + lane * unit;
    const pps = pixelsPerSecond(h),
      y = (s: number) => h * 0.73 + (at - s) * pps;
    const lo = Math.max(0, at - (h * 0.27) / pps - 0.1),
      hi = at + (h * 0.73) / pps + 0.1;
    const rule = (x1: number, y1: number, x2: number, y2: number, color: string, weight = 1) => {
      ctx.lineWidth = weight;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };
    for (let i = 0; i <= 12; i++)
      rule(x(i), 0, x(i), h, i === 6 ? '#aaa7c373' : i % 2 ? '#aaa7c324' : '#aaa7c344');
    ctx.fillStyle = '#bbb9d4';
    ctx.font = '10px system-ui';
    ctx.textAlign = 'right';
    const from = clock?.tick(lo) ?? 0,
      to = clock?.tick(hi) ?? 0;
    if (bars && clock) {
      let previous = Infinity;
      const a = bars.atTick(Math.max(0, Math.floor(from))).measure;
      const b = bars.atTick(Math.ceil(to)).measure;
      // Extremely fast timing / tiny measures must not monopolize the frame.
      for (let i = a; i <= b; i += Math.max(1, Math.ceil((b - a) / 80))) {
        const { start, length, beatLength } = bars.atMeasure(i);
        const py = y(clock.seconds(start));
        if (previous - py >= 16) {
          if (py >= 6 && py <= h - 6) ctx.fillText('#' + (i + 1), 35, py + 3, 34);
          previous = py;
          rule(x(0), py, x(12), py, '#bec4f66b');
        }
        if (b - a < 18)
          for (let j = 1; j * beatLength < length && j < 24; j++) {
            const yb = y(clock.seconds(start + j * beatLength));
            rule(x(0), yb, x(12), yb, '#aaa7c325');
          }
      }
    } else {
      for (let s = Math.ceil(lo * 2) / 2; s <= hi; s += 0.5) {
        const py = y(s);
        rule(x(0), py, x(12), py, Number.isInteger(s) ? '#bebded68' : '#aaa7c332');
        if (Number.isInteger(s)) ctx.fillText(s + 's', 35, py + 3, 34);
      }
    }

    if (clock)
      for (const hold of holds) {
        if (hold.tick > to || hold.end.tick < from) continue;
        const guide = isGuide(hold);
        const color = guide ? '#b5a5ff' : hold.critical ? '#ffd661' : '#64e6b4';
        const { anchors } = holdShape(hold);
        for (let i = 1; i < anchors.length; i++) {
          const a = anchors[i - 1],
            b = anchors[i];
          if (a.tick > to || b.tick < from) continue;
          const start = Math.max(a.tick, from),
            end = Math.min(b.tick, to);
          const steps = 18;
          ctx.beginPath();
          for (let j = 0; j <= steps * 2 + 1; j++) {
            const side = j > steps;
            const t = start + ((end - start) * (side ? steps * 2 + 1 - j : j)) / steps;
            const p = bend(a, b, (t - a.tick) / Math.max(1, b.tick - a.tick));
            const px = x(p.lane + (side ? p.width : 0));
            const py = y(clock.seconds(t));
            if (j) ctx.lineTo(px, py);
            else ctx.moveTo(px, py);
          }
          ctx.closePath();
          ctx.fillStyle = color + (guide ? '30' : '52');
          ctx.fill();
          ctx.strokeStyle = color + (guide ? '77' : 'b0');
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    let low = 0,
      high = points.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (points[mid][0] < lo * 1000) low = mid + 1;
      else high = mid;
    }
    for (let i = low; i < points.length; i++) {
      const [ms, left, right, finger, aim, kind, risk] = points[i];
      if (ms > hi * 1000) break;
      const hand = handOf(data.fingers[finger]);
      const py = y(ms / 1000);
      const small = kind === 'tick' || kind === 'relay';
      const height = small ? 4 : 8;
      ctx.globalAlpha = small ? 0.65 : 1;
      ctx.fillStyle = hand ? handColors[hand] : '#e3e4fa';
      ctx.beginPath();
      ctx.roundRect(
        x(left) + 1,
        py - height / 2,
        Math.max(2, unit * (right - left) - 2),
        height,
        3,
      );
      ctx.fill();
      if (!small) {
        const cx = x(Math.max(0, Math.min(12, aim)));
        ctx.fillStyle = risk ? '#ffdb55' : '#151932a8';
        ctx.beginPath();
        ctx.arc(cx, py, risk ? 3 : 1.8, 0, Math.PI * 2);
        ctx.fill();
        if (kind.includes('flick')) {
          rule(cx - 5, py - 6, cx, py - 10, '#fff', 1.5);
          rule(cx, py - 10, cx + 5, py - 6, '#fff', 1.5);
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.shadowColor = '#c496ff';
    ctx.shadowBlur = 7 * dpr;
    rule(39, y(at), w - 6, y(at), '#f3e9ff', 2);
    ctx.shadowBlur = 0;
  }
  return { draw, section, hands };
}
export function pixelsPerSecond(h: number) {
  return Math.max(75, Math.min(195, h / 3.8));
}
