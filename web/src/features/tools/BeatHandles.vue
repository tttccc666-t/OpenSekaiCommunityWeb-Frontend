<script setup lang="ts">
import { tr } from '../../i18n';

// SPDX-License-Identifier: AGPL-3.0-only
import { computed, ref, shallowRef } from 'vue';
import type { LiveTiming } from './useLiveTiming';
import { dragTime, nearest } from './engine/liveBeats';
import { timecode } from './analysis';
import { meterGrid, type Meter } from './engine/timing';

const props = defineProps<{
  live: LiveTiming;
  left: number;
  span: number;
  width: number;
  meters?: Meter[];
}>();
const emit = defineEmits<{ pause: []; seek: [time: number] }>();
const bars = computed(() => meterGrid(props.meters));
const { points, selected, duration } = props.live;
const drag = shallowRef<{ index: number; x: number; start: number; scale: number; id: number }>();
const preview = ref(0);
const visible = computed(() => {
  const first = props.left,
    end = first + props.span;
  const rows = [];
  let last = -Infinity;
  for (let i = nearest(points.value, first); i < points.value.length; i++) {
    const point = points.value[i];
    if (point.time < first || point.boundary) continue;
    if (point.time > end) break;
    const x = ((point.time - first) / props.span) * props.width;
    if (x - last < 6 && i !== selected.value) continue;
    last = x;
    const { measure, offset, beatLength } = bars.value.atTick(point.tick);
    const t = drag.value?.index === i ? preview.value : point.time;
    const label = measure + 1 + '.' + (1 + Math.floor(offset / beatLength));
    rows.push({ i, t, label, position: (100 * (t - first)) / props.span, down: !offset, point, x });
  }
  return rows;
});

function start(e: PointerEvent, index: number) {
  if (drag.value || e.button !== 0 || !e.isPrimary || !props.width) return;
  emit('pause');
  const t = points.value[index].time;
  selected.value = index;
  preview.value = t;
  drag.value = { index, x: e.clientX, start: t, scale: props.span / props.width, id: e.pointerId };
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
}
function move(e: PointerEvent) {
  const d = drag.value;
  if (!d || d.id !== e.pointerId) return;
  const time = d.start + (e.clientX - d.x) * d.scale;
  preview.value = dragTime(points.value, d.index, time, duration.value) ?? d.start;
}
function finish(e: PointerEvent) {
  const d = drag.value;
  if (!d || d.id !== e.pointerId) return;
  move(e);
  drag.value = undefined;
  if (Math.abs(e.clientX - d.x) >= 2) props.live.move(d.index, preview.value);
  emit('seek', points.value[d.index].time);
}
function nudge(index: number, delta: number) {
  emit('pause');
  selected.value = index;
  if (delta) props.live.move(index, points.value[index].time + delta / 1000);
  emit('seek', points.value[index].time);
}
</script>
<template>
  <div class="beat-layer">
    <button
      v-for="({ i, t, label, position, down, point, x }, j) in visible"
      :key="point.tick"
      type="button"
      class="beat-handle"
      :class="{ down, review: point.review, locked: point.locked, chosen: selected === i }"
      :style="{
        left: position + '%',
        width:
          Math.min(
            32,
            Math.max(
              5,
              Math.min(x - (visible[j - 1]?.x ?? -Infinity), (visible[j + 1]?.x ?? Infinity) - x),
            ),
          ) + 'px',
      }"
      :data-beat-index="i"
      :aria-label="
        tr('拍线') +
        ' ' +
        label +
        '，' +
        timecode(t, true) +
        (point.review ? tr('，待复核') : point.locked ? tr('，已锁定') : '')
      "
      :aria-pressed="selected === i"
      :title="
        tr('拍线') + ' ' + label + ' · ' + timecode(t, true) + ' ' + tr('· 拖动校准，方向键微调')
      "
      @pointerdown.stop="start($event, i)"
      @pointermove="move"
      @pointerup="finish"
      @lostpointercapture="drag = undefined"
      @pointercancel="drag = undefined"
      @keydown.left.prevent="nudge(i, $event.shiftKey ? -10 : -1)"
      @keydown.right.prevent="nudge(i, $event.shiftKey ? 10 : 1)"
      @click.stop="$event.detail === 0 && nudge(i, 0)"
    >
      <span v-if="down && (visible[j + 1]?.x ?? Infinity) - x >= 40">{{
        label.split('.')[0]
      }}</span>
      <i></i>
    </button>
    <output
      v-if="drag"
      :style="{ left: 'clamp(56px,' + (100 * (preview - left)) / span + '%,100% - 56px)' }"
    >
      {{ timecode(preview, true) }}
    </output>
  </div>
</template>

<style scoped>
.beat-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  --mark: color-mix(in srgb, #10b69b 81%, var(--color-base-content));
}
.beat-layer button.beat-handle {
  position: absolute;
  top: 29px;
  bottom: 0;
  transform: translateX(-50%);
  padding: 0;
  margin: 0;
  min-width: 0;
  max-width: none;
  min-height: 0;
  height: auto;
  background: none;
  border: none;
  border-radius: 0;
  box-shadow: none;
  color: var(--mark);
  pointer-events: auto;
  touch-action: none;
  cursor: ew-resize;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}
.beat-handle::before {
  content: '';
  position: absolute;
  left: 50%;
  top: 0;
  bottom: 14px;
  width: 1px;
  transform: translateX(-50%);
  background: currentColor;
  opacity: 0.75;
}
.beat-handle.down::before,
.beat-handle.chosen::before {
  width: 2px;
  opacity: 1;
}
.beat-handle span {
  position: absolute;
  left: calc(50% + 5px);
  top: 1px;
  font: 650 11px system-ui;
}
.beat-handle i {
  display: block;
  position: absolute;
  left: 50%;
  bottom: 8px;
  transform: translateX(-50%);
  width: min(14px, 90%);
  height: 14px;
  border-radius: 50%;
  background: currentColor;
  border: 2px solid var(--color-base-100);
}
.beat-layer button.review {
  color: color-mix(in srgb, #ffab19 80%, var(--color-base-content));
}
.beat-handle.review i {
  transform: translateX(-50%) rotate(45deg);
  border-radius: 3px;
}
.beat-handle.locked i {
  border-radius: 3px;
  box-shadow: inset 0 0 0 3px currentColor;
  background: var(--color-base-100);
}
.beat-layer button.chosen,
.beat-layer button:focus-visible,
.beat-layer button.beat-handle:hover {
  color: var(--color-primary);
  z-index: 2;
  background: linear-gradient(
    90deg,
    transparent,
    color-mix(in srgb, currentColor 18%, transparent),
    transparent
  );
}
.beat-handle.chosen i {
  outline: 2px solid currentColor;
}
.beat-layer output {
  position: absolute;
  top: 32px;
  transform: translateX(-50%);
  padding: 4px 9px;
  z-index: 3;
  font:
    600 13px ui-monospace,
    monospace;
  border-radius: 8px;
  color: var(--color-base-100);
  background: var(--color-base-content);
}
</style>
