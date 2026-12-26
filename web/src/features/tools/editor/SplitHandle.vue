<script setup lang="ts">
import { tr } from '../../../i18n';

// SPDX-License-Identifier: AGPL-3.0-only
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

const percent = defineModel<number>({ required: true });
const bar = ref<HTMLElement>();
const min = ref(20);
const clamp = (value: number) => Math.min(100 - min.value, Math.max(min.value, Math.round(value)));
const shown = computed(() => clamp(percent.value));
const dragging = ref(false);
let drag: { id: number; offset: number; original: number } | undefined;
let observer: ResizeObserver;

onMounted(() => {
  const el = bar.value!;
  const parent = el.parentElement!;
  observer = new ResizeObserver(() => {
    // Mirror --pane-min without overwriting a wider desktop preference.
    const width = parent.clientWidth;
    const available = width - el.offsetWidth;
    if (available > 0)
      min.value = Math.min(
        50,
        Math.max(20, Math.ceil((100 * Math.min(272, 0.45 * width)) / available)),
      );
  });
  observer.observe(parent);
  observer.observe(el);
});
onBeforeUnmount(() => observer?.disconnect());

function begin(e: PointerEvent) {
  const el = bar.value!;
  if (drag || !e.isPrimary || e.button !== 0) return;
  const rect = el.getBoundingClientRect();
  drag = { id: e.pointerId, offset: e.clientX - rect.left, original: percent.value };
  el.setPointerCapture(e.pointerId);
  el.focus({ preventScroll: true });
  dragging.value = true;
}
function move(e: PointerEvent) {
  if (!drag || drag.id !== e.pointerId) return;
  const el = bar.value!;
  const box = el.parentElement!.getBoundingClientRect();
  const width = box.width - el.getBoundingClientRect().width;
  if (width > 0) percent.value = clamp(100 * (1 - (e.clientX - box.left - drag.offset) / width));
}
function end(e?: PointerEvent) {
  if (!drag || (e && e.pointerId !== drag.id)) return;
  const { id, original } = drag;
  drag = undefined;
  dragging.value = false;
  if (!e || e.type === 'pointercancel') percent.value = original;
  if (bar.value?.hasPointerCapture(id)) bar.value.releasePointerCapture(id);
}
function key(e: KeyboardEvent) {
  const step = e.shiftKey ? 10 : 2;
  switch (e.key) {
    case 'ArrowLeft':
      percent.value = clamp(shown.value + step);
      break;
    case 'ArrowRight':
      percent.value = clamp(shown.value - step);
      break;
    case 'Home':
      percent.value = 100 - min.value;
      break;
    case 'End':
      percent.value = min.value;
      break;
    case 'Enter':
      percent.value = 50;
      break;
    case 'Escape':
      if (!drag) return;
      end();
      break;
    default:
      return;
  }
  e.preventDefault();
  e.stopPropagation();
}
</script>

<template>
  <div
    ref="bar"
    class="split-handle"
    :class="{ dragging }"
    role="separator"
    tabindex="0"
    :aria-label="tr('调整并排预览宽度')"
    aria-orientation="vertical"
    :aria-valuemin="min"
    :aria-valuemax="100 - min"
    :aria-valuenow="shown"
    :aria-valuetext="tr('预览宽度') + ' ' + shown + '%'"
    :title="tr('左右拖动或使用方向键调整预览宽度，双击或回车恢复均分')"
    @pointerdown.prevent="begin"
    @pointermove="move"
    @pointerup="end"
    @pointercancel="end"
    @lostpointercapture="end"
    @dblclick="percent = 50"
    @keydown="key"
  >
    <span v-if="dragging">{{ shown }}%</span>
  </div>
</template>

<style scoped>
.split-handle {
  grid-area: 2 / 2;
  position: relative;
  display: grid;
  place-items: center;
  width: 12px;
  cursor: col-resize;
  touch-action: none;
  user-select: none;
  background: var(--panel);
}
.split-handle::before {
  content: '';
  width: 4px;
  height: min(52px, 44%);
  border-radius: 8px;
  background: #888d9d;
}
.split-handle:is(:hover, :focus-visible, .dragging) {
  background: var(--active);
}
.split-handle:is(:hover, :focus-visible, .dragging)::before {
  background: var(--focus);
}
.split-handle span {
  position: absolute;
  z-index: 1;
  left: calc(100% + 8px);
  color: white;
  background: var(--active);
  font-size: 12px;
  font-weight: 600;
  border-radius: 5px;
  padding: 3px 7px;
  pointer-events: none;
}
@media (any-pointer: coarse) {
  .split-handle {
    width: 24px;
  }
}
</style>
