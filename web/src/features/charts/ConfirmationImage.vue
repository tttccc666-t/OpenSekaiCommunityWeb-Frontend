<script setup lang="ts">
import UiButton from '../../components/UiButton.vue';
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import {
  constrainImage,
  fitImage,
  zoomImage,
  type ImageTransform,
  type Point,
} from './viewerGeometry';

const props = defineProps<{ src: string; title: string; compact?: boolean }>();
const titleId = useId();
const dialog = ref<HTMLDialogElement>();
const stage = ref<HTMLDivElement>();
const open = ref(false);
const failed = ref(false);
const natural = ref({ width: 0, height: 0 });
const viewport = ref({ width: 0, height: 0 });
const transform = ref<ImageTransform>({ x: 0, y: 0, scale: 1 });
const fit = computed(() => fitImage(natural.value, viewport.value));
const pointers = new Map<number, Point>();
let gesture: { transform: ImageTransform; points: Point[] } | undefined;
let previousOverflow = '';
let observer: ResizeObserver | undefined;

const imageStyle = computed(() => ({
  width: `${natural.value.width}px`,
  height: `${natural.value.height}px`,
  transform: `translate(-50%, -50%) translate(${transform.value.x}px, ${transform.value.y}px) scale(${transform.value.scale})`,
}));
function measure() {
  if (!stage.value) return;
  viewport.value = { width: stage.value.clientWidth, height: stage.value.clientHeight };
}
function fitView() {
  measure();
  transform.value = { x: 0, y: 0, scale: fit.value };
}
function originalView() {
  transform.value = constrainImage({ x: 0, y: 0, scale: 1 }, natural.value, viewport.value);
}
function bounded(next: ImageTransform) {
  transform.value = constrainImage(next, natural.value, viewport.value);
}
function changeZoom(scale: number, anchor: Point = { x: 0, y: 0 }) {
  bounded(zoomImage(transform.value, Math.max(fit.value, Math.min(8, scale)), anchor));
}
function loaded(event: Event) {
  const image = event.target as HTMLImageElement;
  natural.value = { width: image.naturalWidth, height: image.naturalHeight };
  fitView();
}
function localPoint(client: Point): Point {
  const rect = stage.value!.getBoundingClientRect();
  return { x: client.x - rect.left - rect.width / 2, y: client.y - rect.top - rect.height / 2 };
}
const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
function snapshotGesture() {
  gesture = {
    transform: { ...transform.value },
    points: [...pointers.values()].map((point) => ({ ...point })),
  };
}
function pointerDown(event: PointerEvent) {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  snapshotGesture();
}
function pointerMove(event: PointerEvent) {
  if (!pointers.has(event.pointerId) || !gesture) return;
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  const points = [...pointers.values()];
  if (points.length === 1 && gesture.points.length === 1) {
    bounded({
      ...gesture.transform,
      x: gesture.transform.x + points[0]!.x - gesture.points[0]!.x,
      y: gesture.transform.y + points[0]!.y - gesture.points[0]!.y,
    });
  } else if (points.length >= 2 && gesture.points.length >= 2) {
    const startDistance = distance(gesture.points[0]!, gesture.points[1]!);
    if (startDistance < 1) return;
    const startMidpoint = localPoint(midpoint(gesture.points[0]!, gesture.points[1]!));
    const currentMidpoint = localPoint(midpoint(points[0]!, points[1]!));
    const scale = Math.max(
      fit.value,
      Math.min(8, (gesture.transform.scale * distance(points[0]!, points[1]!)) / startDistance),
    );
    const next = zoomImage(gesture.transform, scale, startMidpoint);
    bounded({
      ...next,
      x: next.x + currentMidpoint.x - startMidpoint.x,
      y: next.y + currentMidpoint.y - startMidpoint.y,
    });
  }
}
function pointerUp(event: PointerEvent) {
  pointers.delete(event.pointerId);
  snapshotGesture();
}
function wheel(event: WheelEvent) {
  changeZoom(
    transform.value.scale * Math.exp(-event.deltaY * 0.0015),
    localPoint({ x: event.clientX, y: event.clientY }),
  );
}
function keyboard(event: KeyboardEvent) {
  const movement: Record<string, Point> = {
    ArrowLeft: { x: 60, y: 0 },
    ArrowRight: { x: -60, y: 0 },
    ArrowUp: { x: 0, y: 60 },
    ArrowDown: { x: 0, y: -60 },
  };
  const delta = movement[event.key];
  if (delta) {
    event.preventDefault();
    bounded({ ...transform.value, x: transform.value.x + delta.x, y: transform.value.y + delta.y });
  } else if (event.key === '+' || event.key === '=') {
    event.preventDefault();
    changeZoom(transform.value.scale * 1.4);
  } else if (event.key === '-') {
    event.preventDefault();
    changeZoom(transform.value.scale / 1.4);
  } else if (event.key === '0') {
    event.preventDefault();
    fitView();
  } else if (event.key === '1') {
    event.preventDefault();
    originalView();
  }
}
function close() {
  open.value = false;
}
function cleanup() {
  observer?.disconnect();
  observer = undefined;
  pointers.clear();
  gesture = undefined;
  document.documentElement.style.overflow = previousOverflow;
}
watch(open, async (value) => {
  if (value) {
    previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    await nextTick();
    if (!open.value || !dialog.value) return;
    dialog.value.showModal();
    fitView();
    observer = new ResizeObserver(fitView);
    if (stage.value) observer.observe(stage.value);
  } else {
    dialog.value?.close();
    cleanup();
  }
});
watch(
  () => props.src,
  () => {
    close();
    failed.value = false;
    natural.value = { width: 0, height: 0 };
  },
);
onBeforeUnmount(() => {
  if (open.value) {
    dialog.value?.close();
    cleanup();
  }
});
</script>
<template>
  <div v-if="failed" class="empty-state">
    <AppIcon name="info" :size="28" />
    <p>确认图暂时无法加载。</p>
  </div>
  <button
    v-else
    class="confirmation-trigger"
    :class="{ 'confirmation-compact': compact }"
    type="button"
    aria-label="放大查看谱面确认图"
    @click="open = true"
  >
    <img :src="src" loading="lazy" alt="谱面确认图缩略视图" @error="failed = true" /><span
      ><AppIcon name="expand" :size="17" />{{ compact ? '放大' : '放大查看确认图' }}</span
    >
  </button>
  <Teleport to="body">
    <dialog
      ref="dialog"
      class="confirmation-dialog"
      :aria-labelledby="titleId"
      @cancel.prevent="close"
      @close="close"
    >
      <template v-if="open">
        <div class="confirmation-toolbar">
          <div class="confirmation-title">
            <h2 :id="titleId">{{ title }} · 确认图</h2>
            <span>{{ Math.round(transform.scale * 100) }}%</span>
          </div>
          <div class="confirmation-actions">
            <UiButton
              type="button"
              aria-label="缩小确认图"
              :disabled="transform.scale <= fit"
              @click="changeZoom(transform.scale / 1.4)"
            >
              <AppIcon name="minus" /></UiButton
            ><UiButton type="button" aria-label="适应窗口" @click="fitView">
              <AppIcon name="expand" /></UiButton
            ><UiButton
              class="confirmation-original"
              type="button"
              aria-label="查看原始分辨率"
              @click="originalView"
            >
              1:1</UiButton
            ><UiButton
              type="button"
              aria-label="放大确认图"
              :disabled="transform.scale >= 8"
              @click="changeZoom(transform.scale * 1.4)"
            >
              <AppIcon name="plus" /></UiButton
            ><UiButton type="button" aria-label="关闭确认图" autofocus @click="close">
              <AppIcon name="close" />
            </UiButton>
          </div>
        </div>
        <div
          ref="stage"
          class="confirmation-stage"
          tabindex="0"
          aria-label="确认图画布，方向键移动，加减键缩放，0 适应窗口，1 原始分辨率"
          @pointerdown="pointerDown"
          @pointermove="pointerMove"
          @pointerup="pointerUp"
          @pointercancel="pointerUp"
          @lostpointercapture="pointerUp"
          @wheel.prevent="wheel"
          @keydown="keyboard"
        >
          <img
            :src="src"
            :style="imageStyle"
            alt="完整分辨率谱面确认图"
            draggable="false"
            @load="loaded"
            @error="
              failed = true;
              close();
            "
          />
        </div>
        <p class="confirmation-hint">双指或滚轮缩放 · 拖动查看 · 1:1 原始分辨率 · Esc 退出</p>
      </template>
    </dialog>
  </Teleport>
</template>
<style scoped>
.confirmation-trigger {
  display: grid;
  justify-items: center;
  width: 100%;
  padding: 24px;
  border: 1px solid var(--color-base-300);
  border-radius: 12px;
  background: var(--color-base-100);
  cursor: zoom-in;
  overflow: hidden;
}
.confirmation-trigger > img {
  display: block;
  width: auto;
  max-width: 100%;
  max-height: 380px;
  object-fit: contain;
}
.confirmation-trigger > span {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 18px;
  font-size: 0.75rem;
  color: var(--color-primary);
}
.confirmation-trigger.confirmation-compact {
  padding: 8px;
  min-height: 72px;
  border-radius: 8px;
}
.confirmation-compact > img {
  max-height: 64px;
}
.confirmation-compact > span {
  margin-top: 6px;
  gap: 4px;
  font-size: 0.6875rem;
  white-space: nowrap;
}
.confirmation-dialog {
  position: fixed;
  inset: 0;
  width: 100%;
  max-width: none;
  height: 100dvh;
  max-height: none;
  margin: 0;
  padding: 0;
  border: 0;
  background: #14131bf5;
  color: #f7f7fb;
  overflow: hidden;
}
.confirmation-dialog::backdrop {
  background: #14131be6;
}
.confirmation-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  height: 66px;
  padding: 10px 20px;
  background: #23212f;
}
.confirmation-title {
  display: flex;
  align-items: baseline;
  gap: 12px;
  min-width: 0;
}
.confirmation-title h2 {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 0.875rem;
}
.confirmation-title > span {
  flex: 0 0 auto;
  color: #bcb6d0;
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}
.confirmation-actions {
  display: flex;
  flex: 0 0 auto;
  gap: 5px;
}
.confirmation-actions button {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border: 1px solid #ffffff24;
  border-radius: 7px;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: 0.75rem;
}
.confirmation-actions button:hover {
  background: #ffffff14;
}
.confirmation-actions button:active {
  background: #ffffff24;
}
.confirmation-actions button:disabled {
  opacity: 0.4;
  cursor: default;
}
.confirmation-stage {
  position: relative;
  width: 100%;
  height: calc(100dvh - 106px);
  overflow: hidden;
  touch-action: none;
  cursor: grab;
  user-select: none;
}
.confirmation-stage:active {
  cursor: grabbing;
}
.confirmation-stage img {
  position: absolute;
  left: 50%;
  top: 50%;
  display: block;
  max-width: none;
  max-height: none;
  transform-origin: center;
  pointer-events: none;
  will-change: transform;
}
.confirmation-hint {
  display: grid;
  place-items: center;
  height: 40px;
  margin: 0;
  padding: 0 12px;
  color: #bcb6d0;
  font-size: 0.6875rem;
  text-align: center;
}
@media (max-width: 600px) {
  .confirmation-toolbar {
    height: 108px;
    align-items: stretch;
    flex-direction: column;
    gap: 7px;
    padding: 10px 12px;
  }
  .confirmation-title {
    justify-content: space-between;
  }
  .confirmation-actions {
    justify-content: space-between;
  }
  .confirmation-stage {
    height: calc(100dvh - 156px);
  }
  .confirmation-hint {
    height: 48px;
    font-size: 0.625rem;
  }
  .confirmation-trigger {
    padding: 18px;
  }
}
</style>
