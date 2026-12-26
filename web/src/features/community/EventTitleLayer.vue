<script setup lang="ts">
import { tr } from '../../i18n';

import { computed, ref } from 'vue';
import type { TitlePlacement } from './eventProfile';

const props = defineProps<{
  src: string;
  placement: TitlePlacement;
  editable?: boolean;
}>();
const emit = defineEmits<{ move: [value: TitlePlacement]; error: [] }>();
const plane = ref<HTMLElement>();
const ratio = ref<number>();
const position = computed(() => {
  const { x, y, width } = props.placement;
  return {
    left: x + '%',
    top: y + '%',
    width: ratio.value ? `min(${width}%, ${ratio.value * 100}cqh)` : width + '%',
    transform: `translate(-${x}%, -${y}%)`,
  };
});
function measure(event: Event) {
  const img = event.target as HTMLImageElement;
  if (img.naturalHeight) ratio.value = img.naturalWidth / img.naturalHeight;
}
let drag:
  | {
      pointer: number;
      left: number;
      top: number;
      dx: number;
      dy: number;
      start: TitlePlacement;
    }
  | undefined;

function grab(e: PointerEvent) {
  if (!props.editable || !plane.value || !e.isPrimary || e.button !== 0) return;
  const target = e.currentTarget as HTMLElement;
  const area = plane.value.getBoundingClientRect();
  const image = target.getBoundingClientRect();
  target.setPointerCapture(e.pointerId);
  drag = {
    pointer: e.pointerId,
    left: e.clientX,
    top: e.clientY,
    dx: area.width - image.width,
    dy: area.height - image.height,
    start: props.placement,
  };
}
const clamp = (n: number) => Math.round(Math.max(0, Math.min(100, n)));
function move(e: PointerEvent) {
  if (!props.editable || !drag || e.pointerId !== drag.pointer) return;
  const { dx, dy, left, top, start } = drag;
  emit('move', {
    x: dx > 1 ? clamp(start.x + ((e.clientX - left) * 100) / dx) : start.x,
    y: dy > 1 ? clamp(start.y + ((e.clientY - top) * 100) / dy) : start.y,
    width: start.width,
  });
}
function release(e: PointerEvent) {
  if (drag?.pointer === e.pointerId) drag = undefined;
}
function nudge(event: KeyboardEvent) {
  if (!props.editable) return;
  const step = event.shiftKey ? 10 : 1;
  const { x, y, width } = props.placement;
  const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
  const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
  if (!dx && !dy) return;
  event.preventDefault();
  emit('move', { x: clamp(x + dx), y: clamp(y + dy), width });
}
</script>
<template>
  <div ref="plane" class="event-title-layer">
    <img
      :key="src"
      :src="src"
      :alt="editable ? tr('拖动标题图，或用方向键微调位置') : ''"
      :tabindex="editable ? 0 : undefined"
      :class="{ editable }"
      :style="position"
      referrerpolicy="no-referrer"
      draggable="false"
      @load="measure"
      @error="emit('error')"
      @pointerdown="grab"
      @pointermove="move"
      @lostpointercapture="release"
      @pointerup="release"
      @pointercancel="release"
      @keydown="nudge"
    />
  </div>
</template>
<style scoped>
.event-title-layer {
  position: absolute;
  inset: 0;
  container-type: size;
  pointer-events: none;
}
.event-title-layer img {
  position: absolute;
  display: block;
  height: auto;
  max-height: 100%;
  object-fit: contain;
  filter: drop-shadow(0 3px 8px #14235760);
}
.editable {
  touch-action: none;
  pointer-events: auto;
  cursor: grab;
  user-select: none;
  outline: 1px dashed rgb(255 255 255 / 75%);
  border-radius: 5px;
  box-shadow: 0 0 0 1px rgb(0 0 0 / 24%);
}
.editable:active {
  cursor: grabbing;
}
.editable:focus-visible {
  outline: 3px solid white;
  box-shadow: 0 0 0 5px #35276d;
}
</style>
