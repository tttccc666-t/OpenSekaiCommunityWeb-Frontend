// SPDX-License-Identifier: AGPL-3.0-only
import type { Analysis } from '../../rating/contract';
import { handOf, handColors, type Hand } from '../../rating/hands';
import type { Point } from './model';

type Marker = { hand: Hand; fraction: number };
export type HandHints = ReadonlyMap<number, Marker>;
const roles: Record<string, number> = {
  tap: 0,
  trace: 0,
  flick: 0,
  trace_flick: 0,
  head: 1,
  trace_head: 1,
  relay: 2,
  release: 3,
  tail_flick: 3,
  trace_tail: 3,
  trace_tail_flick: 3,
};

// 480-PPQ score position, half-open lane span and judgement role. Never
// match by rounded milliseconds, screen order, or the side of the board.
function address(tick: number, lane: number, end: number, role: number) {
  return ((tick * 13 + lane) * 13 + end) * 4 + role;
}

export function handHints({ fingers, points }: Pick<Analysis, 'points' | 'fingers'>): HandHints {
  const markers = new Map<number, Marker>();
  const ambiguous = new Set<number>();
  for (const [, left, right, finger, aim, kind, , tick] of points) {
    const hand = handOf(fingers[finger]);
    // Automatic sustain ticks are not visible keys. They may share a tick
    // and lane span with a genuine relay or another judgement.
    if (!hand || !Object.hasOwn(roles, kind) || !Number.isInteger(left) || !Number.isInteger(right))
      continue;
    const id = address(tick, left, right, roles[kind]);
    if (ambiguous.has(id)) continue;
    if (markers.has(id)) {
      markers.delete(id);
      ambiguous.add(id);
      continue;
    }
    markers.set(id, { hand, fraction: Math.min(1, Math.max(0, (aim - left) / (right - left))) });
  }
  return markers;
}

export function hintFor(hints: HandHints, p: Point, hold: boolean, relay: boolean) {
  const role = !hold ? 0 : relay ? 2 : 'start_type' in p ? 1 : 3;
  return hints.get(address(p.tick, p.lane, p.lane + p.width, role));
}

// Keep the marker on the playable cap. At low zoom, reduce it to a dot
// rather than drawing illegible text over the note in the next row.
export function drawHand(
  ctx: CanvasRenderingContext2D,
  mark: Marker,
  center: number,
  y: number,
  width: number,
  height: number,
  mirror = false,
) {
  const size = Math.min(19, width * 0.84, height * 0.98);
  if (size < 1.6) return;
  const hand = mirror ? (mark.hand === 'L' ? 'R' : 'L') : mark.hand;
  const offset = Math.max(0, (width - size) / 2 - 1);
  const x =
    center + (mirror ? -1 : 1) * Math.max(-offset, Math.min(offset, (mark.fraction - 0.5) * width));
  const r = size / 2;
  ctx.save();
  ctx.fillStyle = handColors[hand];
  ctx.strokeStyle = '#091729';
  ctx.lineWidth = Math.min(1.45, size * 0.13);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 2 * Math.PI);
  ctx.fill();
  ctx.stroke();
  if (size >= 9.5) {
    ctx.fillStyle = '#081429';
    ctx.font = '900 ' + size * 0.72 + 'px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(hand, x, y + size * 0.035);
  }
  ctx.restore();
}
