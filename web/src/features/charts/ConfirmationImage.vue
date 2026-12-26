<script setup lang="ts">
import { tr } from '../../i18n';

import UiButton from '../../components/UiButton.vue';
import { vGlassPanel } from '../glass/glassPanel';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import AnnotationPanel from './AnnotationPanel.vue';
import {
  focusRect,
  maxAnnotations,
  relativePoint,
  selectionRect,
  type ReviewAnnotation,
  type ReviewRect,
} from './reviewAnnotation';
import {
  constrainImage,
  fitImage,
  zoomImage,
  type ImageTransform,
  type Point,
} from './viewerGeometry';

const props = defineProps<{
  src: string;
  title: string;
  compact?: boolean;
  embedded?: boolean;
  editable?: boolean;
  autoOpen?: boolean;
  annotations?: ReviewAnnotation[];
}>();
const emit = defineEmits<{ 'update:annotations': [marks: ReviewAnnotation[]] }>();
const marks = computed(() => props.annotations ?? []);
const reviewing = computed(() => props.editable || marks.value.length > 0);
const active = ref(-1);
const drawing = ref(false);
const draft = ref<ReviewRect>();
let origin: Point | undefined;
let tapped: number | undefined;
const titleId = useId();
const dialog = ref<HTMLDialogElement>();
const stage = ref<HTMLDivElement>();
const open = ref(false);
const failed = ref(false);
defineExpose({
  failed,
  enlarge: () => {
    if (!failed.value) open.value = true;
  },
});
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
function boxStyle(box: ReviewRect) {
  const { x, y, scale } = transform.value;
  const w = natural.value.width * scale,
    h = natural.value.height * scale;
  return {
    left: `calc(50% + ${x + (box.x - 0.5) * w}px)`,
    top: `calc(50% + ${y + (box.y - 0.5) * h}px)`,
    width: box.width * w + 'px',
    height: box.height * h + 'px',
  };
}
function selectMark(index: number) {
  const mark = marks.value[index];
  if (!mark || !natural.value.width) return;
  active.value = index;
  transform.value = focusRect(mark, natural.value, viewport.value);
}
function changeMark(text?: string) {
  const next = marks.value.slice();
  const current = next[active.value];
  if (!props.editable || !current) return;
  if (text === undefined) {
    next.splice(active.value, 1);
    active.value = Math.min(active.value, next.length - 1);
  } else next[active.value] = { ...current, text };
  emit('update:annotations', next);
}
function resetStroke() {
  origin = undefined;
  draft.value = undefined;
  tapped = undefined;
}
function imagePoint(event: PointerEvent) {
  return relativePoint(
    localPoint({ x: event.clientX, y: event.clientY }),
    natural.value,
    transform.value,
  );
}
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
  resetStroke();
  if (!reviewing.value || pointers.size !== 1 || !natural.value.width) return;
  const point = imagePoint(event);
  if (point.x < 0 || point.y < 0 || point.x > 1 || point.y > 1) return;
  tapped = marks.value.findIndex(
    (m) =>
      point.x >= m.x && point.x <= m.x + m.width && point.y >= m.y && point.y <= m.y + m.height,
  );
  if (drawing.value && props.editable && marks.value.length < maxAnnotations) origin = point;
}
function pointerMove(event: PointerEvent) {
  if (!pointers.has(event.pointerId) || !gesture) return;
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  const points = [...pointers.values()];
  if (points.length === 1 && gesture.points.length === 1) {
    if (distance(points[0]!, gesture.points[0]!) > 5) tapped = undefined;
    if (origin) {
      draft.value = selectionRect(origin, imagePoint(event));
      return;
    }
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
  if (!pointers.delete(event.pointerId)) return;
  if (event.type === 'pointerup' && !pointers.size) {
    if (origin && props.editable && marks.value.length < maxAnnotations) {
      const box = selectionRect(origin, imagePoint(event));
      if (
        box.width * natural.value.width * transform.value.scale >= 6 &&
        box.height * natural.value.height * transform.value.scale >= 6
      ) {
        active.value = marks.value.length;
        emit('update:annotations', [...marks.value, { ...box, text: '' }]);
        tapped = undefined;
        if (active.value + 1 === maxAnnotations) drawing.value = false;
      }
    }
    if (tapped !== undefined && tapped >= 0) selectMark(tapped);
  }
  resetStroke();
  snapshotGesture();
}
function wheel(event: WheelEvent) {
  if (pointers.size) return;
  changeZoom(
    transform.value.scale * Math.exp(-event.deltaY * 0.0015),
    localPoint({ x: event.clientX, y: event.clientY }),
  );
}
function keyboard(event: KeyboardEvent) {
  if (pointers.size) return;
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
  resetStroke();
  document.documentElement.style.overflow = previousOverflow;
}
watch(open, async (value) => {
  if (value) {
    active.value = marks.value.length ? 0 : -1;
    drawing.value = !!props.editable && marks.value.length < maxAnnotations;
    previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    await nextTick();
    if (!open.value || !dialog.value) return;
    dialog.value.showModal();
    fitView();
    observer = new ResizeObserver(() => {
      if (
        stage.value &&
        (stage.value.clientWidth !== viewport.value.width ||
          stage.value.clientHeight !== viewport.value.height)
      ) {
        resetStroke();
        fitView();
      }
    });
    if (stage.value) observer.observe(stage.value);
  } else {
    dialog.value?.close();
    cleanup();
  }
});
onMounted(() => {
  if (props.autoOpen) open.value = true;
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
    <p>{{ tr('确认图暂时无法加载。') }}</p>
  </div>
  <button
    v-else
    v-glass-panel="!embedded"
    class="confirmation-trigger"
    :class="{ 'confirmation-compact': compact, 'confirmation-embedded': embedded }"
    type="button"
    :aria-label="
      editable ? tr('框选批注') : reviewing ? tr('查看审核批注') : tr('放大查看谱面确认图')
    "
    @click="open = true"
  >
    <img :src="src" loading="lazy" :alt="tr('谱面确认图缩略视图')" @error="failed = true" /><span
      v-if="!embedded"
      ><AppIcon :name="editable ? 'edit' : 'expand'" :size="17" />{{
        editable
          ? tr('框选批注')
          : reviewing
            ? tr('查看审核批注')
            : compact
              ? tr('放大')
              : tr('放大查看确认图')
      }}</span
    >
  </button>
  <Teleport to="body">
    <dialog
      ref="dialog"
      class="confirmation-dialog"
      :class="{ 'review-dialog': reviewing }"
      :aria-labelledby="titleId"
      @cancel.prevent="close"
      @close="close"
    >
      <template v-if="open">
        <div class="confirmation-toolbar">
          <div class="confirmation-title">
            <h2 :id="titleId">{{ title }} {{ tr('· 确认图') }}</h2>
            <span>{{ Math.round(transform.scale * 100) }}%</span>
          </div>
          <div class="confirmation-actions">
            <UiButton
              type="button"
              :aria-label="tr('缩小确认图')"
              :disabled="transform.scale <= fit"
              @click="changeZoom(transform.scale / 1.4)"
            >
              <AppIcon name="minus" /></UiButton
            ><UiButton type="button" :aria-label="tr('适应窗口')" @click="fitView">
              <AppIcon name="expand" /></UiButton
            ><UiButton
              class="confirmation-original"
              type="button"
              :aria-label="tr('查看原始分辨率')"
              @click="originalView"
            >
              1:1</UiButton
            ><UiButton
              type="button"
              :aria-label="tr('放大确认图')"
              :disabled="transform.scale >= 8"
              @click="changeZoom(transform.scale * 1.4)"
            >
              <AppIcon name="plus" /></UiButton
            ><UiButton type="button" :aria-label="tr('关闭确认图')" autofocus @click="close">
              <AppIcon name="close" />
            </UiButton>
          </div>
        </div>
        <div class="confirmation-body">
          <div
            ref="stage"
            class="confirmation-stage"
            :class="{ drawing }"
            tabindex="0"
            :aria-label="tr('确认图画布，方向键移动，加减键缩放，0 适应窗口，1 原始分辨率')"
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
              :alt="tr('完整分辨率谱面确认图')"
              draggable="false"
              @load="loaded"
              @error="
                failed = true;
                close();
              "
            />
            <div
              v-for="(mark, index) in marks"
              :key="index"
              class="review-box"
              :class="{ active: active === index }"
              :style="boxStyle(mark)"
              aria-hidden="true"
            >
              <span>{{ index + 1 }}</span>
            </div>
            <div
              v-if="draft"
              class="review-box draft"
              :style="boxStyle(draft)"
              aria-hidden="true"
            ></div>
          </div>
          <AnnotationPanel
            v-if="reviewing"
            :marks="marks"
            :active="active"
            :editable="!!editable"
            @select="selectMark"
            @edit="changeMark"
            @remove="changeMark()"
            @finish="close"
          />
        </div>
        <div v-if="editable" class="review-controls">
          <UiButton
            type="button"
            size="sm"
            :variant="drawing ? 'filled' : 'glass'"
            :aria-pressed="drawing"
            :disabled="marks.length >= maxAnnotations"
            @click="drawing = true"
          >
            <AppIcon name="edit" :size="16" />{{ tr('框选') }}
          </UiButton>
          <UiButton
            type="button"
            size="sm"
            :variant="drawing ? 'glass' : 'filled'"
            :aria-pressed="!drawing"
            @click="drawing = false"
          >
            <AppIcon name="move" :size="16" />{{ tr('移动') }}
          </UiButton>
          <span>{{
            marks.length >= maxAnnotations ? tr('已达批注上限') : tr('双指或滚轮缩放')
          }}</span>
        </div>
        <p v-else class="confirmation-hint">
          {{
            reviewing
              ? tr('点击批注定位 · 双指或滚轮缩放 · 拖动查看')
              : tr('双指或滚轮缩放 · 拖动查看 · 1:1 原始分辨率 · Esc 退出')
          }}
        </p>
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
.confirmation-trigger.confirmation-embedded {
  padding: 16px 0 0;
  background: transparent;
  border: none;
  border-radius: 0;
}
.confirmation-embedded > img {
  width: 100%;
  max-height: clamp(260px, 34cqi, 460px);
  border-radius: 6px;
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
.review-dialog[open] {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  color-scheme: dark;
}
.review-dialog .confirmation-body {
  display: grid;
  min-height: 0;
  grid-template-columns: minmax(0, 1fr) clamp(280px, 25vw, 360px);
}
.review-dialog .confirmation-stage {
  height: 100%;
  min-height: 0;
  min-width: 0;
}
.confirmation-stage.drawing,
.confirmation-stage.drawing:active {
  cursor: crosshair;
}
.review-box {
  position: absolute;
  pointer-events: none;
  box-sizing: border-box;
  border: 2px solid #e42a56;
  background: #ff38620e;
  border-radius: 4px;
  box-shadow: 0 0 0 1px #fff9;
}
.review-box.active {
  box-shadow:
    0 0 0 1px #fff,
    0 0 0 5px #e42a5636;
  background: #ff38621c;
  z-index: 1;
}
.review-box.draft {
  border-style: dashed;
}
.review-box span {
  position: absolute;
  top: -2px;
  left: -2px;
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  font-size: 12px;
  font-weight: 750;
  color: white;
  background: #c51442;
  border-radius: 4px 0 6px 0;
}
.review-controls {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  background: #23212f;
  padding: 9px 6px max(9px, env(safe-area-inset-bottom));
  border-top: 1px solid #ffffff10;
}
.review-controls button {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 14px;
  min-height: 38px;
  font-size: 0.85rem;
  border-radius: 24px;
  cursor: pointer;
}
.review-controls button[aria-pressed='true'] {
  color: #271d41;
  background: #d1bfff;
}
.review-controls button:disabled {
  opacity: 0.48;
}
.review-controls > span {
  margin-left: 6px;
  font-size: 0.72rem;
  color: #c2bdd4;
}
@media (max-width: 760px) and (orientation: portrait) {
  .review-dialog .confirmation-body {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr) min(35dvh, 270px);
  }
}
@media (max-height: 480px) and (orientation: landscape) {
  .review-dialog .confirmation-toolbar {
    height: 54px;
    flex-direction: row;
    align-items: center;
    padding: 4px 10px;
  }
  .review-controls {
    padding: 4px;
  }
  .review-dialog .confirmation-hint {
    height: 28px;
  }
  .review-dialog .confirmation-body {
    grid-template-columns: minmax(0, 1fr) 250px;
  }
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
