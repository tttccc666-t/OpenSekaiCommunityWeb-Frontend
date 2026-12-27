<script setup lang="ts">
import { tr } from '../../../i18n';

// SPDX-License-Identifier: AGPL-3.0-only
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import type { EditorChart } from './model';
import { useNoteSkin, type SkinId } from './noteSkins';
import { previewScore, clamp, type PreviewFrame, type Key } from './previewScore';
import { paintStage, stage } from './stage';
import { paintFrame } from './playfield';

import { paintHud, judgeScale } from './previewHud';
import { usePreviewAssets } from './previewAssets';
import PreviewTransport from './PreviewTransport.vue';
import Icon from './EditorIcon.vue';
import { createMesh } from './previewMesh';
import type { HandHints } from './handHints';
const props = defineProps<{
  chart: EditorChart;
  replay?: (frame: PreviewFrame, keys: Key[]) => PreviewFrame;
  hints?: HandHints;
  time: number;
  tick: number;
  playing: boolean;
  speed: number;
  hud: boolean;
  showCombo: boolean;
  showPerfect: boolean;
  laneCover: number;
  cover?: File | string;
  simultaneous: boolean;
  effects: boolean;
  simpleEffects: boolean;
  mirror: boolean;
  laneOpacity: number;
  controls: boolean;
  focus: boolean;
  playback: string;
  showScore: boolean;
  showLife: boolean;
  holdAnimation: boolean;
  flickAnimation: boolean;
  brightness: number;
  holdAlpha: number;
  guideAlpha: number;
  skin: SkinId;
}>();
const emit = defineEmits<{
  seek: [tick: number];
  nudge: [direction: number, grid: boolean];
  play: [];
  stop: [];
  rate: [delta: number];
  focusMode: [];
  settings: [];
}>();
// Desktop wheel = half a beat. Trackpads and touch can scrub at sub-grid
// precision without snapping, stopping playback or making the chart dirty.
function wheel(e: WheelEvent) {
  if (props.replay) return;
  if ((e.target as Element).closest('.preview-transport')) return;
  if (props.playing || e.ctrlKey || e.metaKey || !e.deltaY || drag) return;
  e.preventDefault();
  const delta = e.deltaMode === 0 ? clamp(e.deltaY / 100, -1, 1) : Math.sign(e.deltaY);
  emit('seek', Math.max(0, Math.round(props.tick - 240 * delta)));
}
let drag: { id: number; y: number; tick: number; scale: number } | undefined;
function beginDrag(e: PointerEvent) {
  if (
    props.replay ||
    props.playing ||
    e.button !== 0 ||
    (e.target as Element).closest('button,input,select,.preview-transport')
  )
    return;
  if (!e.isPrimary) {
    drag = undefined;
    return;
  }
  const el = e.currentTarget as HTMLElement;
  el.setPointerCapture(e.pointerId);
  drag = {
    id: e.pointerId,
    y: e.clientY,
    tick: props.tick,
    scale: 1920 / Math.max(el.clientHeight, 200),
  };
}
function scrub(e: PointerEvent) {
  if (!drag || props.playing || drag.id !== e.pointerId) return;
  emit('seek', Math.max(0, Math.round(drag.tick + (e.clientY - drag.y) * drag.scale)));
}
function release(e: PointerEvent) {
  if (e.pointerId === drag?.id) drag = undefined;
}
const canvas = ref<HTMLCanvasElement>();
const base = ref<HTMLCanvasElement>();
const jacket = ref<HTMLImageElement>();
const back = ref('');
watch(
  () => props.cover,
  (file, _last, cleanup) => {
    if (typeof file === 'string') {
      back.value = file;
      return;
    }
    const url = file ? URL.createObjectURL(file) : '';
    back.value = url;
    if (url) cleanup(() => URL.revokeObjectURL(url));
  },
  { immediate: true },
);

const skin = useNoteSkin(() => props.skin, paint);
const score = computed(() => previewScore(props.chart, props.speed));
const frame = computed(() => {
  const current = score.value.at(props.time);
  return props.replay ? props.replay(current, score.value.keys) : current;
});
const size = shallowRef({ w: 0, h: 0, scale: 1 });
const view = computed(() => stage(size.value.w, size.value.h, props.mirror));
const limited = ref(false);
const animated = computed(() => props.effects && !limited.value);
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
function updateMotion() {
  limited.value = motion.matches;
}

function context(el: HTMLCanvasElement | undefined) {
  const { w, h, scale } = size.value;
  if (!el || !w || !h) return;
  if (el.width !== Math.round(w * scale)) el.width = Math.round(w * scale);
  if (el.height !== Math.round(h * scale)) el.height = Math.round(h * scale);
  const ctx = el.getContext('2d');
  if (ctx) ctx.setTransform(scale, 0, 0, scale, 0, 0);
  return ctx;
}

const mesh = createMesh(paint);
const get = usePreviewAssets(() => {
  paintBase();
  paint();
});
const hud = computed(() => ({
  life: props.hud && props.showLife,
  score: props.hud && props.showScore,
  perfect: props.hud && props.showPerfect,
  combo: props.hud && props.showCombo,
  motion: !limited.value,
}));
function paintBase() {
  const ctx = context(base.value);
  if (ctx) paintStage(ctx, view.value, props.laneOpacity, props.brightness, get, jacket.value);
}
function paint() {
  const ctx = context(canvas.value);
  if (!ctx) return;
  paintFrame(ctx, view.value, frame.value, {
    hints: props.hints,
    skin,
    mesh: mesh.device,
    get,
    simultaneous: props.simultaneous,
    effects: animated.value && (props.playing || !!props.replay),
    simpleEffects: props.simpleEffects,
    reducedMotion: limited.value,
    hold: props.holdAnimation && !limited.value,
    flick: props.flickAnimation && !limited.value,
    guideAlpha: props.guideAlpha,
    holdAlpha: props.holdAlpha,
    cover: props.laneCover,
    opacity: props.laneOpacity,
  });
  if (props.hud) paintHud(ctx, view.value, frame.value, hud.value, get);
}
function resize() {
  const el = canvas.value;
  if (!el) return;
  const w = el.clientWidth,
    h = el.clientHeight;
  // Two layers, capped on very large Retina displays.
  const scale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(5600000 / Math.max(w * h, 1)));
  size.value = { w, h, scale };
}
let observer: ResizeObserver;
onMounted(() => {
  updateMotion();
  motion.addEventListener('change', updateMotion);
  observer = new ResizeObserver(resize);
  observer.observe(canvas.value!);
  resize();
});
onBeforeUnmount(() => {
  observer.disconnect();
  mesh.dispose();
  motion.removeEventListener('change', updateMotion);
});

watch([view, () => props.laneOpacity, () => props.brightness, back], paintBase, { flush: 'post' });
watch(
  [
    view,
    frame,
    animated,
    limited,
    hud,
    () => props.hints,
    () => props.simultaneous,
    () => props.playing,
    () => props.simpleEffects,
    () => props.flickAnimation,
    () => props.holdAnimation,
    () => props.holdAlpha,
    () => props.guideAlpha,
    () => props.laneCover,
    () => props.laneOpacity,
  ],
  paint,
  { flush: 'post' },
);
const thumb = computed(() =>
  Math.min(size.value.h, Math.max(20, score.value.scrollRatio * size.value.h)),
);
const thumbY = computed(
  () => (size.value.h - thumb.value) * (1 - clamp(props.tick / score.value.maxTicks)),
);
function scrollTo(e: PointerEvent) {
  const bar = e.currentTarget as HTMLElement;
  if (props.playing || (e.pointerType === 'mouse' && e.buttons !== 1)) return;
  if (e.type === 'pointerdown') bar.setPointerCapture(e.pointerId);
  if (!bar.hasPointerCapture(e.pointerId)) return;
  const y = e.clientY - bar.getBoundingClientRect().top;
  const travel = size.value.h - thumb.value;
  const fraction = travel > 0 ? (y - thumb.value / 2) / travel : y / size.value.h;
  emit('seek', Math.round((1 - clamp(fraction)) * score.value.maxTicks));
}
const pauseStyle = computed(() => {
  const v = view.value,
    diameter = Math.max(36, 79.1 * v.ui * v.hudScale);
  return {
    width: diameter + 'px',
    height: diameter + 'px',
    left: Math.min(v.w - diameter / 2, v.ox + (1886 - 51.44 * v.hudScale) * v.ui) + 'px',
    top: Math.max(diameter / 2, 67.71 * v.ui * v.hudScale) + 'px',
  };
});
</script>
<template>
  <div class="pulse-preview" :class="{ scrubbable: !playing && !replay }" @wheel="wheel">
    <div
      class="stage-panel"
      @pointerdown="beginDrag"
      @pointermove="scrub"
      @pointerup="release"
      @pointercancel="release"
      @lostpointercapture="release"
    >
      <img
        v-if="back"
        :key="back"
        ref="jacket"
        hidden
        class="pulse-jacket"
        :src="back"
        referrerpolicy="no-referrer"
        alt=""
        draggable="false"
        @load="paintBase"
        @error="back = ''"
      />
      <canvas ref="base" aria-hidden="true" />
      <canvas ref="canvas" role="img" :aria-label="tr('十二轨谱面播放预览，跟随音频播放位置')" />
      <button
        v-if="hud.life"
        class="life-pause"
        :style="pauseStyle"
        :aria-label="playing ? tr('生命条暂停') : tr('生命条播放')"
        :title="playing ? tr('暂停') : tr('播放')"
        @click="emit('play')"
      />
      <div class="sr-preview">
        <span class="readout"
          >{{ frame.label }} {{ frame.played }} / {{ frame.total }} {{ tr('键') }}</span
        >
        <span v-if="hud.score"
          >{{ tr('分数') }} {{ frame.gauge.score }} {{ tr('评级') }}
          {{ frame.gauge.rank.toUpperCase() }}</span
        >
        <span v-if="hud.life">{{ tr('生命 1000') }}</span>
        <span v-if="hud.combo && frame.combo" class="preview-combo">COMBO {{ frame.combo }}</span>
        <span v-if="hud.perfect && judgeScale(frame.since, hud.motion)" class="preview-judge"
          >PERFECT</span
        >
      </div>

      <PreviewTransport
        v-if="controls"
        :playing
        :focus
        :playback
        :tick
        :last="score.maxTicks"
        :frame="frame"
        :offset="hud.life ? 131 * view.ui * view.hudScale : 0"
        @play="emit('play')"
        @stop="emit('stop')"
        @nudge="(delta, grid) => emit('nudge', delta, grid)"
        @rate="emit('rate', $event)"
        @focus-mode="emit('focusMode')"
        @settings="emit('settings')"
      />
      <div v-else-if="focus" class="escape-row">
        <button :aria-label="tr('全屏预览设置')" @click="emit('settings')">
          <Icon name="sliders" />
        </button>
        <button :aria-label="tr('退出专注预览')" @click="emit('focusMode')">
          <Icon name="collapse" />
        </button>
      </div>
    </div>
    <div
      v-if="!replay"
      class="timeline-scroll"
      role="slider"
      tabindex="0"
      :aria-label="tr('谱面纵向位置')"
      aria-orientation="vertical"
      :aria-valuenow="Math.round(Math.min(tick, score.maxTicks))"
      :aria-valuemax="score.maxTicks"
      :aria-disabled="playing"
      @pointerdown="scrollTo"
      @pointermove="scrollTo"
      @keydown.up.stop.prevent="!playing && emit('nudge', 1, true)"
      @keydown.down.stop.prevent="!playing && emit('nudge', -1, true)"
    >
      <span :style="{ height: thumb + 'px', transform: 'translateY(' + thumbY + 'px)' }" />
    </div>
  </div>
</template>

<style scoped>
.pulse-preview {
  display: flex;
  position: relative;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background: #202020;
  isolation: isolate;
  user-select: none;
}
.stage-panel {
  position: relative;
  flex: 1;
  min-width: 0;
  height: 100%;
  container-type: size;
  overflow: hidden;
}
.scrubbable .stage-panel {
  cursor: ns-resize;
  touch-action: none;
}
.pulse-jacket {
  display: none;
}
canvas {
  position: absolute;
  display: block;
  inset: 0;
  width: 100%;
  height: 100%;
}
.life-pause {
  position: absolute;
  translate: -50% -50%;
  min-width: 0;
  min-height: 0;
  border: 0;
  background: transparent;
  border-radius: 50%;
  padding: 0;
}
.life-pause:hover {
  background: #ffffff1f;
}
.sr-preview {
  position: absolute;
  clip-path: inset(50%);
  overflow: hidden;
  white-space: nowrap;
  width: 1px;
  height: 1px;
  pointer-events: none;
}
.escape-row {
  position: absolute;
  right: 6px;
  bottom: 6px;
  background: #15161988;
  display: flex;
}
.timeline-scroll {
  width: 18px;
  background: #0d0e127a;
  cursor: pointer;
  touch-action: none;
  padding-inline: 2px;
}
.timeline-scroll span {
  display: block;
  background: #515258;
  border-radius: 3px;
}
.timeline-scroll:hover span {
  background: #74767b;
}
.timeline-scroll:active span {
  background: #4391dc;
}
.timeline-scroll[aria-disabled='true'] {
  cursor: auto;
  opacity: 0.55;
}
@media (max-width: 600px) {
  .timeline-scroll {
    width: 12px;
  }
}
</style>
