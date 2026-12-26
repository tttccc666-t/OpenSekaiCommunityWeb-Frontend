<script setup lang="ts">
// SPDX-License-Identifier: AGPL-3.0-only
import { onBeforeUnmount, shallowRef, watch } from 'vue';
import {
  glide,
  peerColor,
  projectCursor,
  sample,
  type Motion,
  type PeerCursor,
} from './coordinates';
import type { View } from '../roll';

const props = defineProps<{ cursors: PeerCursor[]; view: View }>();
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
const paths = new Map<string, Motion>();
const marks = shallowRef<{ peer: PeerCursor; x: number; y: number }[]>([]);
let frame = 0;
function position() {
  frame = 0;
  const now = performance.now();
  let moving = false;
  marks.value = props.cursors.flatMap((peer) => {
    const path = paths.get(peer.id);
    if (!path) return [];
    const point = sample(path, now);
    moving ||= point !== path.target;
    const pos = projectCursor(props.view, point);
    return pos ? [{ peer, ...pos }] : [];
  });
  if (moving) frame = requestAnimationFrame(position);
}
function refresh() {
  if (!frame) frame = requestAnimationFrame(position);
}
watch(
  () => props.cursors,
  (peers) => {
    for (const key of paths.keys()) if (!peers.some((p) => p.id === key)) paths.delete(key);
    for (const peer of peers) {
      const old = paths.get(peer.id);
      if (old?.target !== peer.point)
        paths.set(peer.id, glide(old, peer.point, peer.at, reduce.matches));
    }
    refresh();
  },
  { immediate: true },
);
watch(() => props.view, refresh);
onBeforeUnmount(() => cancelAnimationFrame(frame));
</script>

<template>
  <div class="live-pointers" aria-hidden="true">
    <div
      v-for="{ peer, x, y } of marks"
      :key="peer.id"
      class="live-pointer"
      :style="{
        left: (100 * x) / view.w + '%',
        top: (100 * y) / view.h + '%',
        color: peerColor(peer.id),
      }"
    >
      <i v-if="peer.point.touch" />
      <svg v-else width="16" height="20" viewBox="0 0 16 20">
        <path
          d="M0 0 15 11 8.4 11.8 4 19Z"
          fill="currentColor"
          stroke="#161b2a"
          stroke-linejoin="round"
        />
      </svg>
      <span
        :class="{ left: x > view.w - 128, above: y > view.h - 42 }"
        :style="{ background: peerColor(peer.id) }"
        >{{ peer.name }}</span
      >
    </div>
  </div>
</template>

<style scoped>
.live-pointers {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
  user-select: none;
}
.live-pointer {
  position: absolute;
  top: 0;
  left: 0;
  width: 0;
  height: 0;
  filter: drop-shadow(0 1px 3px #0006);
}
.pulse-editor .live-pointer svg {
  position: absolute;
  width: 16px;
  height: 20px;
  top: 0;
  left: 0;
  overflow: visible;
}
.live-pointer i {
  position: absolute;
  inset: -8px;
  width: 16px;
  height: 16px;
  border: 2px solid;
  border-radius: 50%;
  box-sizing: border-box;
  background: color-mix(in srgb, currentColor 30%, transparent);
}
.live-pointer i::before {
  content: '';
  position: absolute;
  inset: 4px;
  border-radius: 50%;
  background: currentColor;
}
.live-pointer span {
  position: absolute;
  top: 14px;
  left: 10px;
  max-width: 110px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  border-radius: 4px 9px 9px;
  color: #121424;
  padding: 2px 6px;
  font: 650 11px/1.4 system-ui;
}
.live-pointer span.left {
  right: 10px;
  left: auto;
}
.live-pointer span.above {
  top: auto;
  bottom: 12px;
}
</style>
