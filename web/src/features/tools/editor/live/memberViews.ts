// SPDX-License-Identifier: AGPL-3.0-only
import { computed, ref, shallowReactive, shallowRef, watch, type ShallowRef } from 'vue';
import { validView, type MemberView, type Peer } from './coordinates';

export type RosterPeer = Peer & { view?: MemberView | null };

export function useMemberViews(
  members: ShallowRef<Peer[]>,
  self: ShallowRef<string>,
  transmit: (camera: MemberView | null) => boolean,
) {
  const views = shallowReactive(new Map<string, MemberView>());
  const target = ref('');
  const following = computed(() => members.value.find((m) => m.id === target.value));
  const camera = shallowRef<MemberView>();
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  // The wire runs at ~15 Hz. Interpolate the interval *and* the playhead
  // together, never between different people or across large seeks.
  watch(
    [target, () => views.get(target.value)],
    ([id, to], [previous], cleanup) => {
      const from = camera.value;
      if (
        !from ||
        !to ||
        previous !== id ||
        !reduce ||
        reduce.matches ||
        Math.abs(to.tick - from.tick) >= Math.min(from.span, to.span) ||
        (from.tick === to.tick && from.first === to.first && from.span === to.span)
      ) {
        camera.value = to;
        return;
      }
      const start = performance.now();
      let frame: number;
      const render = (at: number) => {
        const t = Math.min(1, Math.max(0, (at - start) / 72));
        if (t === 1) {
          camera.value = to;
          return;
        }
        const mix = (a: number, b: number) => a + (b - a) * (1 - (1 - t) ** 2);
        camera.value = {
          tick: mix(from.tick, to.tick),
          first: mix(from.first, to.first),
          span: mix(from.span, to.span),
        };
        frame = requestAnimationFrame(render);
      };
      frame = requestAnimationFrame(render);
      cleanup(() => cancelAnimationFrame(frame));
    },
    { flush: 'sync' },
  );
  let enabled = false;
  let timer = 0;
  let next: MemberView | null = null;

  function clear() {
    enabled = false;
    window.clearTimeout(timer);
    timer = 0;
    next = null;
    target.value = '';
    views.clear();
  }
  function receive(id: string, view?: MemberView | null) {
    if (!enabled || id === self.value || !members.value.some((m) => m.id === id && !m.viewer))
      return;
    if (validView(view)) views.set(id, view);
    else {
      views.delete(id);
      if (id === target.value) target.value = '';
    }
  }
  function roster(list: RosterPeer[]) {
    for (const id of views.keys()) {
      if (!list.some((m) => m.id === id)) views.delete(id);
    }
    if (!list.some((m) => m.id === target.value)) target.value = '';
    for (const peer of list) receive(peer.id, peer.view);
  }
  // Never feed a followed camera back to other devices. Coalesce motion,
  // including playback, and retry only the newest view under backpressure.
  function flush() {
    timer = 0;
    if (enabled && !transmit(next)) timer = window.setTimeout(flush, 180);
  }
  function publish(view: MemberView | null) {
    if (!enabled || (view && (target.value || !validView(view)))) return;
    next = view;
    if (!timer) timer = window.setTimeout(flush, 64);
  }
  function follow(id: string) {
    if (id && !views.has(id)) return;
    target.value = id;
    if (id) publish(null);
  }
  return {
    clear,
    receive,
    roster,
    follow,
    following,
    camera,
    publish,
    spanFor: (id: string) => views.get(id)?.span,
    tickFor: (id: string) => views.get(id)?.tick,
    available: (id: string) => views.has(id),
    enable() {
      enabled = true;
    },
  };
}
