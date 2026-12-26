<script setup lang="ts">
import { tr } from '../../i18n';

import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import { useNoteSkin } from '../tools/editor/noteSkins';
import { beat, type Section } from './history';
import { buildPreview, quarter, lowerBound, atTick, type ScoreSnapshot } from './scoreDiff';
import { drawPreview } from './drawScoreDiff';

const props = defineProps<{
  snapshot: ScoreSnapshot;
  section: Section;
  revision: number;
  initial?: number;
}>();
const model = computed(() => buildPreview(props.snapshot, props.section));
const ticks = computed(() => model.value.ticks);
const position = ref(0);
const focus = computed(() => ticks.value[position.value] ?? 0);
const zooms = [24, 42, 66, 104, 160];
// Leave more room for adjacent sixteenths on dense revisions.
const zoom = ref(
  ticks.value.some((t, i) => i > 0 && t - ticks.value[i - 1] <= quarter / 4) ? 2 : 1,
);
const scale = computed(() => zooms[zoom.value] / quarter);
const overlay = ref(false),
  expanded = ref(false),
  crowded = ref(false);
const root = ref<HTMLElement>(),
  stage = ref<HTMLElement>(),
  scroller = ref<HTMLElement>();
const canvas = ref<HTMLCanvasElement>(),
  popup = ref<HTMLDialogElement>(),
  toggle = ref<HTMLButtonElement>();
let frame = 0,
  observer: ResizeObserver | undefined;
let center = 0;
const skin = useNoteSkin(() => 'custom01', invalidate);
// Keep native scroll / touch inertia without allocating a song-sized bitmap.
// Anchor distant jumps locally so even very large tick values stay precise.
const span = computed(() => Math.min(8000000, Math.ceil(model.value.end * scale.value)));
let startTick = 0;
function invalidate() {
  if (!frame) frame = requestAnimationFrame(paint);
}
function paint() {
  frame = 0;
  const c = canvas.value,
    box = stage.value;
  if (!c || !box) return;
  const w = box.clientWidth,
    h = box.clientHeight;
  if (w < 100 || !h) return;
  const ctx = c.getContext('2d');
  if (!ctx) return;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const width = Math.round(w * dpr),
    height = Math.round(h * dpr);
  if (c.width !== width || c.height !== height) {
    c.width = width;
    c.height = height;
  }
  ctx.setTransform(width / w, 0, 0, height / h, 0, 0);
  crowded.value = drawPreview(ctx, skin, model.value, {
    w,
    h,
    center,
    scale: scale.value,
    focus: focus.value,
    overlay: overlay.value,
  });
}
function seek(tick: number) {
  const el = scroller.value;
  if (!el) return;
  center = tick;
  const length = span.value / scale.value;
  startTick = Math.max(0, Math.min(tick - length / 2, model.value.end - length));
  el.scrollTop = span.value - (tick - startTick) * scale.value;
  invalidate();
}
function scroll() {
  const el = scroller.value;
  if (!el) return;
  const offset = Math.max(0, Math.min(span.value, el.scrollTop));
  center = Math.max(0, Math.min(model.value.end, startTick + (span.value - offset) / scale.value));
  if (
    (offset === 0 && center < model.value.end - 1 / scale.value) ||
    (offset === span.value && startTick > 0)
  )
    seek(center);
  invalidate();
}
function go(index: number) {
  position.value = Math.max(0, Math.min(index, ticks.value.length - 1));
  seek(focus.value);
}
function locate(tick: number) {
  const i = lowerBound(ticks.value, tick, atTick);
  if (ticks.value[i] !== tick) return;
  go(i);
  root.value?.scrollIntoView({ block: 'center' });
}
defineExpose({ locate });
async function resizeZoom(by: number) {
  const tick = center;
  zoom.value = Math.min(zooms.length - 1, Math.max(0, zoom.value + by));
  await nextTick();
  seek(tick);
}
function reset() {
  go(lowerBound(ticks.value, props.initial ?? 0, atTick));
}
watch(model, reset, { flush: 'post' });
watch(overlay, invalidate);
watch(
  expanded,
  async () => {
    const tick = center;
    await nextTick();
    seek(tick);
    toggle.value?.focus({ preventScroll: true });
  },
  { flush: 'post' },
);
// Chromium can suppress the synthetic click that interrupts kinetic scroll.
// Handle a release inside the close button once, without reopening the sheet.
function closeOnTouch(event: TouchEvent) {
  if (!expanded.value || event.touches.length || !event.cancelable || !toggle.value) return;
  const touch = event.changedTouches[0];
  const box = toggle.value.getBoundingClientRect();
  if (
    !touch ||
    touch.clientX < box.left ||
    touch.clientX > box.right ||
    touch.clientY < box.top ||
    touch.clientY > box.bottom
  )
    return;
  event.preventDefault();
  popup.value?.close();
}
function expand() {
  if (expanded.value) popup.value?.close();
  else {
    popup.value?.showModal();
    expanded.value = true;
  }
}
onMounted(() => {
  overlay.value = stage.value!.clientWidth < 450;
  observer = new ResizeObserver(invalidate);
  observer.observe(stage.value!);
  reset();
});
onBeforeUnmount(() => {
  observer?.disconnect();
  cancelAnimationFrame(frame);
  if (popup.value?.open) popup.value.close();
});
</script>

<template>
  <div ref="root" class="score-comparison">
    <dialog
      ref="popup"
      :aria-label="tr('放大谱面差异')"
      class="score-popup"
      @close="expanded = false"
    ></dialog>
    <Teleport :to="popup ?? 'body'" :disabled="!expanded">
      <section class="diff-picture" :aria-label="tr('谱面预览')">
        <header>
          <h3><AppIcon name="waveform" :size="18" />{{ tr('谱面预览') }}</h3>
          <div role="group" :aria-label="tr('对比方式')" class="diff-modes">
            <button type="button" :aria-pressed="!overlay" @click="overlay = false">
              {{ tr('并排') }}
            </button>
            <button type="button" :aria-pressed="overlay" @click="overlay = true">
              {{ tr('叠加') }}
            </button>
          </div>
          <button
            type="button"
            class="pic-control"
            ref="toggle"
            :aria-label="expanded ? tr('退出放大') : tr('放大谱面预览')"
            :title="expanded ? tr('退出放大') : tr('放大谱面预览')"
            @click="expand"
            @touchend="closeOnTouch"
          >
            <AppIcon :name="expanded ? 'close' : 'expand'" :size="18" />
          </button>
        </header>

        <div class="notation">
          <div class="legend">
            <span class="old"
              ><AppIcon name="minus" :size="15" />{{ tr('第') }} {{ revision - 1 }}
              {{ tr('版 · 移除') }}</span
            >
            <span class="new"
              ><AppIcon name="plus" :size="15" />{{ tr('第') }} {{ revision }}
              {{ tr('版 · 新增') }}</span
            >
          </div>
          <div class="score-stage" ref="stage">
            <canvas
              ref="canvas"
              role="img"
              :aria-label="
                (overlay ? tr('叠加') : tr('并排')) +
                tr('对比，第') +
                ' ' +
                (revision - 1) +
                ' ' +
                tr('版红色移除，第') +
                ' ' +
                revision +
                ' ' +
                tr('版绿色新增。对应文字见下方明细。')
              "
            ></canvas>
            <div
              class="score-scroll"
              tabindex="0"
              ref="scroller"
              :aria-label="tr('上下滚动谱面，左右方向键切换改动')"
              role="region"
              @scroll.passive="scroll"
              @keydown.left.prevent="go(position - 1)"
              @keydown.right.prevent="go(position + 1)"
            >
              <div :style="{ height: 'calc(100% + ' + span + 'px)' }"></div>
            </div>
          </div>
          <div class="pic-toolbar">
            <div class="pic-navigation">
              <button
                class="pic-control"
                type="button"
                :disabled="position === 0"
                :aria-label="tr('上一处改动')"
                :title="tr('上一处改动')"
                @click="go(position - 1)"
              >
                <AppIcon name="arrow" class="rotate-arrow" />
              </button>
              <button
                class="pic-target"
                type="button"
                aria-live="polite"
                :title="tr('回到当前改动')"
                @click="go(position)"
              >
                <b>{{ beat(focus) }}</b> <span>{{ position + 1 }} / {{ ticks.length }}</span>
              </button>
              <button
                class="pic-control"
                type="button"
                :disabled="position + 1 >= ticks.length"
                :aria-label="tr('下一处改动')"
                :title="tr('下一处改动')"
                @click="go(position + 1)"
              >
                <AppIcon name="arrow" />
              </button>
            </div>
            <div class="zoom-pair">
              <button
                type="button"
                class="pic-control"
                :aria-label="tr('缩小拍距')"
                :title="tr('缩小拍距')"
                :disabled="zoom === 0"
                @click="resizeZoom(-1)"
              >
                <AppIcon name="minus" />
              </button>
              <button
                type="button"
                class="pic-control"
                :aria-label="tr('放大拍距')"
                :title="tr('放大拍距')"
                :disabled="zoom === zooms.length - 1"
                @click="resizeZoom(1)"
              >
                <AppIcon name="plus" />
              </button>
            </div>
          </div>
        </div>
        <p v-if="crowded" role="status">
          {{ tr('此处音符过密，仅显示部分标记。请放大拍距或查看文字明细。') }}
        </p>
      </section>
    </Teleport>
  </div>
</template>

<style scoped>
.score-comparison {
  margin: 0 0 18px;
  scroll-margin-top: 84px;
  container: score / inline-size;
}
.diff-picture {
  min-width: 0;
  font-variant-numeric: tabular-nums;
}
.diff-picture header,
.diff-picture h3,
.pic-toolbar,
.pic-navigation,
.zoom-pair,
.legend,
.legend span,
.diff-modes,
.pic-target {
  display: flex;
  align-items: center;
  gap: 8px;
}
.diff-picture header {
  margin-bottom: 10px;
}
.diff-picture h3 {
  margin-right: auto;
  font-size: 1rem;
  font-weight: 680;
}
.diff-picture h3 svg {
  color: var(--color-primary);
}
.diff-picture button {
  cursor: pointer;
  border-radius: 9px;
  font-size: 0.875rem;
  font-weight: 610;
  transition: background-color 0.15s;
}
.diff-picture button:disabled {
  opacity: 0.4;
  cursor: default;
}
.diff-picture button:focus-visible,
.score-scroll:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: -2px;
}
.pic-control {
  width: 40px;
  height: 40px;
  display: grid;
  place-items: center;
  flex: none;
}
.diff-modes {
  padding: 3px;
  gap: 0;
  background: var(--color-base-200);
  border: 1px solid var(--color-base-300);
  border-radius: 12px;
}
.diff-modes button {
  min-height: 32px;
  padding-inline: 14px;
}
.diff-modes button[aria-pressed='true'] {
  background: var(--color-base-100);
  color: var(--color-primary);
  box-shadow: 0 1px 5px #17192516;
}
.diff-picture header .pic-control {
  color: var(--color-primary);
  border: 1px solid var(--color-base-300);
}
.notation {
  overflow: hidden;
  border-radius: 12px;
  color: #f4f5ff;
  background: #171925;
  color-scheme: dark;
}
.legend {
  padding: 0 7px 0 42px;
  gap: 18px;
}
.legend span {
  flex: 1;
  justify-content: center;
  min-width: 0;
  padding: 9px 2px 6px;
  text-align: center;
  font-size: 0.875rem;
  font-weight: 650;
  gap: 4px;
}
.legend svg {
  stroke-width: 2.8;
  flex: none;
}
.old {
  color: #ff899a;
}
.new {
  color: #5bedb4;
}
.score-stage {
  position: relative;
  height: clamp(310px, 42vh, 435px);
}
.score-stage canvas,
.score-scroll {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.score-scroll {
  overflow: auto;
  scrollbar-width: thin;
  scrollbar-color: #ffffff4d transparent;
  overscroll-behavior-x: contain;
  touch-action: pan-y pinch-zoom;
}
/* A narrow phone should scroll the page, not get trapped halfway through a
   long score. The enlarged view keeps native momentum for exploring it. */
@media (pointer: coarse) {
  .score-comparison:not(:has(.score-popup[open])) .score-scroll:not(:focus-visible) {
    overflow-y: hidden;
  }
}
.pic-toolbar {
  border-top: 1px solid #373a4b;
  padding: 5px 9px;
  justify-content: space-between;
  background: #202332;
}
.pic-navigation,
.zoom-pair {
  gap: 2px;
}
.pic-navigation .rotate-arrow {
  transform: rotate(180deg);
}
.pic-target {
  justify-content: center;
  padding: 3px 7px;
  min-height: 40px;
}
.pic-target b {
  font-weight: 650;
}
.pic-target span {
  color: #c3c9df;
  font-size: 0.8125rem;
  font-weight: 500;
}
.zoom-pair .pic-control {
  height: 36px;
  width: 40px;
  background: #ffffff0d;
}
.pic-toolbar button:focus-visible,
.score-scroll:focus-visible {
  outline-color: #ccbaff;
}
@media (hover: hover) {
  .pic-toolbar button:enabled:hover {
    background: #ffffff1d;
  }
  .diff-picture header button:enabled:hover {
    background: color-mix(in srgb, var(--color-primary) 10%, var(--color-base-100));
  }
}

.score-popup {
  position: fixed;
  inset: 0;
  margin: auto;
  width: min(1120px, 96vw);
  max-width: none;
  max-height: none;
  padding: 14px;
  background: var(--color-base-100);
  color: var(--color-base-content);
  border-radius: 17px;
}
.score-popup::backdrop {
  background: rgb(8 10 19/0.74);
}
.score-popup .score-stage {
  height: max(110px, calc(92dvh - 174px));
}
:global(body:has(.score-popup[open])) {
  overflow: hidden;
}
@container score (max-width:450px) {
  .diff-picture header {
    gap: 5px;
  }
  .diff-modes button {
    padding-inline: 10px;
  }
  .diff-picture h3 {
    font-size: 0.94rem;
    gap: 5px;
  }
  .legend {
    padding-left: 29px;
    gap: 9px;
  }
  .legend span {
    font-size: 0.75rem;
    gap: 1px;
  }
  .pic-toolbar {
    padding: 3px 4px;
    gap: 2px;
  }
  .pic-target {
    flex-direction: column;
    gap: 0;
    line-height: 1.3;
  }
  .pic-target span {
    font-size: 0.75rem;
  }
  .score-stage {
    height: clamp(285px, 43svh, 400px);
  }
}
@container score (max-width:310px) {
  .diff-picture h3 svg {
    display: none;
  }
  .diff-picture header {
    gap: 3px;
  }
  .diff-modes button {
    padding-inline: 7px;
    font-size: 0.8rem;
  }
  .pic-control,
  .zoom-pair .pic-control {
    width: 34px;
  }
  .pic-target {
    font-size: 0.8125rem;
    padding-inline: 0;
  }
  .legend span {
    font-size: 0.6875rem;
  }
}
@media (prefers-reduced-motion: reduce) {
  .diff-picture button {
    transition: none;
  }
}
</style>
