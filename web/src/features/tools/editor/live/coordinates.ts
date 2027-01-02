// SPDX-License-Identifier: AGPL-3.0-only
import type { ShallowRef } from 'vue';
import type { Position, View } from '../roll';

export type ChartPoint = { lane: number; tick: number; touch: boolean };
export type MemberView = { tick: number; first: number; span: number };
export function validView(v: MemberView | null | undefined): v is MemberView {
  return (
    !!v &&
    Number.isFinite(v.tick) &&
    v.tick >= 0 &&
    v.tick <= 2147483647 &&
    Number.isFinite(v.span) &&
    v.span >= 1 &&
    v.span <= 15361 &&
    Number.isFinite(v.first) &&
    v.first <= v.tick &&
    v.first >= v.tick - v.span
  );
}
export type AgentIdentity = { profile: string; model: string; label?: string; avatar?: string };
export type AgentScope = 'edit' | 'audio' | 'rating' | 'publish' | 'chat';
export type Peer = {
  viewer?: boolean;
  id: string;
  uid: number;
  host: boolean;
  name: string;
  agent?: AgentIdentity & { permissions: AgentScope[]; expires: number; changeId?: string };
};
export type PeerCursor = Peer & { point: ChartPoint; at: number };
export type Presence = {
  cursors: ShallowRef<PeerCursor[]>;
  point: (position: ChartPoint | null) => void;
  camera: (view: MemberView | null) => void;
};

export function rollPosition(
  event: Pick<PointerEvent, 'clientX' | 'clientY'>,
  box: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
  view: View,
): Position {
  // CSS transforms / viewport zoom affect the bounding rect, not the backing DPR.
  return {
    x: ((event.clientX - box.left) * view.w) / (box.width || view.w || 1),
    y: ((event.clientY - box.top) * view.h) / (box.height || view.h || 1),
  };
}

export function chartPoint(view: View, pos: Position, touch: boolean): ChartPoint | null {
  if (pos.x < view.left || pos.x > view.right || pos.y < view.top || pos.y > view.bottom)
    return null;
  const lane = (pos.x - view.left) / view.lane;
  const tick = view.first + (view.bottom - pos.y) / view.scale;
  // Keep sub-lane and fractional tick precision. Do not snap to the current note tool.
  return tick < 0 || tick > 2147483647 ? null : { lane, tick, touch };
}

export function projectCursor(view: View, point: ChartPoint): Position | null {
  if (point.tick < view.first || point.tick > view.last || point.lane < 0 || point.lane > 12)
    return null;
  return { x: view.x(point.lane), y: view.y(point.tick) };
}

export type Motion = { start: ChartPoint; target: ChartPoint; since: number; duration: number };
export function sample(motion: Motion, at: number): ChartPoint {
  const { start, target, since, duration } = motion;
  if (!duration || at >= since + duration) return target;
  const t = Math.max(0, (at - since) / duration);
  const amount = 1 - (1 - t) ** 3;
  return {
    tick: start.tick + (target.tick - start.tick) * amount,
    lane: start.lane + (target.lane - start.lane) * amount,
    touch: target.touch,
  };
}

// Re-target from the *displayed* point, including between consecutive taps.
// Interpolate in chart coordinates so scrolling never drags a remote cursor.
export function glide(
  old: Motion | undefined,
  point: ChartPoint,
  at: number,
  reduced: boolean,
): Motion {
  const start = old ? sample(old, at) : point;
  const distance = Math.hypot((point.tick - start.tick) / 480, point.lane - start.lane);
  const duration =
    !old || reduced || !distance ? 0 : point.touch ? Math.min(180, 70 + distance * 12) : 36;
  return { start, target: point, since: at, duration };
}

const tones = ['#ff9273', '#68e0d5', '#eaa3ff', '#ffda67', '#83bcff', '#cbef8b', '#ff91ba'];
export const peerColor = (id: string) => tones[parseInt(id.slice(0, 6), 16) % tones.length];
