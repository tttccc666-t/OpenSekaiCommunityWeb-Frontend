<script setup lang="ts">
// SPDX-License-Identifier: AGPL-3.0-only
import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue';
import { tr } from '../../i18n';
import AppIcon from '../../components/AppIcon.vue';
import type { Chart } from '../tools/engine/timing';
import { ratingTime, type Analysis } from './contract';
import { audioPosition, pixelsPerSecond, scoreView } from './scoreView';

const props = defineProps<{
  data: Analysis;
  source?: Chart;
  audio?: AudioBuffer | null;
  time: number;
  segment?: number;
  active?: boolean;
}>();
const emit = defineEmits<{ choose: [time: number]; advance: [time: number] }>();
const score = computed(() => scoreView(props.data, props.source));
const section = computed(() => score.value.section(props.time));
const canvas = ref<HTMLCanvasElement>();
const running = ref(false),
  speed = ref(1),
  loop = ref(false),
  silent = ref(false);
let observer: ResizeObserver | undefined;
let frame = 0,
  stamp = 0,
  anchor = 0,
  context: AudioContext | undefined,
  sound: AudioBufferSourceNode | undefined;
let drag: { y: number; at: number; id: number } | undefined;
function paint() {
  if (canvas.value) score.value.draw(canvas.value, props.time);
}
function mute() {
  if (sound) {
    sound.stop();
    sound.disconnect();
    sound = undefined;
  }
}
function pause() {
  running.value = false;
  cancelAnimationFrame(frame);
  frame = 0;
  mute();
}
function limits() {
  const mid = props.segment;
  if (mid === undefined || !loop.value) return [props.data.start, props.data.end];
  return [Math.max(props.data.start, mid - 2), Math.min(props.data.end, mid + 2)];
}
function start(at: number) {
  mute();
  const [lo, hi] = limits();
  anchor = at >= hi || at < lo ? lo : at;
  stamp = performance.now();
  const offset = audioPosition(anchor, props.source?.metadata.offset_ms ?? 0);
  if (props.audio && context && !silent.value && offset < props.audio.duration) {
    sound = context.createBufferSource();
    sound.buffer = props.audio;
    sound.playbackRate.value = speed.value;
    sound.connect(context.destination);
    sound.start(context.currentTime + Math.max(0, -offset) / speed.value, Math.max(0, offset));
  }
}
function advance(now: number) {
  if (!running.value) return;
  const [lo, hi] = limits();
  const seconds = anchor + (Math.max(0, now - stamp) * speed.value) / 1000;
  if (seconds >= hi) {
    if (!loop.value || props.segment === undefined) {
      emit('advance', hi);
      pause();
      return;
    }
    start(lo);
    emit('advance', lo);
  } else emit('advance', seconds);
  frame = requestAnimationFrame(advance);
}
async function play() {
  if (running.value) return pause();
  running.value = true;
  if (props.audio && !silent.value) {
    try {
      context ??= new AudioContext();
      await context.resume();
    } catch {
      silent.value = true;
    }
  }
  if (!running.value) return;
  start(props.time);
  frame = requestAnimationFrame(advance);
}
function seek(t: number) {
  pause();
  loop.value = false;
  emit('choose', t);
}
function down(e: PointerEvent) {
  if (e.pointerType === 'touch' || e.button !== 0 || !canvas.value) return;
  pause();
  drag = { y: e.clientY, at: props.time, id: e.pointerId };
  canvas.value.setPointerCapture(e.pointerId);
}
function move(e: PointerEvent) {
  if (drag && e.pointerId === drag.id && canvas.value)
    seek(drag.at + (e.clientY - drag.y) / pixelsPerSecond(canvas.value.clientHeight));
}
function wheel(e: WheelEvent) {
  if (!canvas.value || e.ctrlKey) return;
  const target =
    props.time -
    (e.deltaY * (e.deltaMode === 1 ? 16 : 1)) / pixelsPerSecond(canvas.value.clientHeight);
  if (
    (target >= props.data.end && props.time >= props.data.end) ||
    (target <= props.data.start && props.time <= props.data.start)
  )
    return;
  e.preventDefault();
  seek(target);
}
function hide() {
  if (document.hidden) pause();
}
watch([score, () => props.time], paint, { flush: 'post' });
watch([score, () => props.active, () => props.audio], () => {
  pause();
  loop.value = false;
  silent.value = false;
});
watch(
  () => props.segment,
  (mid) => {
    if (mid === undefined) loop.value = false;
  },
);
watch([speed, loop], () => {
  if (running.value) start(props.time);
});
onMounted(() => {
  observer = new ResizeObserver(paint);
  observer.observe(canvas.value!);
  document.addEventListener('visibilitychange', hide);
  paint();
});
onBeforeUnmount(() => {
  pause();
  observer?.disconnect();
  document.removeEventListener('visibilitychange', hide);
  void context?.close();
});
defineExpose({ pause });
</script>
<template>
  <section class="score-view" :aria-label="tr('手序预览')">
    <div class="score-head">
      <strong>{{ section ? tr('谱面预览') : tr('判定点预览') }}</strong>
      <small v-if="section">BPM {{ section.bpm }} · {{ section.signature }}</small>
      <small v-else>{{ tr('12 轨') }}</small>
    </div>
    <div class="ruler" aria-hidden="true">
      <span v-for="i in 12" :key="i">{{ i }}</span>
    </div>
    <canvas
      ref="canvas"
      :aria-label="tr('手序预览') + ' ' + ratingTime(time)"
      role="img"
      @pointerdown="down"
      @pointermove="move"
      @lostpointercapture="drag = undefined"
      @wheel="wheel"
    />
    <div class="transport">
      <button type="button" :aria-label="running ? tr('暂停') : tr('播放谱面预览')" @click="play">
        <AppIcon :name="running ? 'pause' : 'play'" :size="16" />
      </button>
      <input
        type="range"
        :aria-label="tr('谱面时间')"
        :aria-valuetext="ratingTime(time)"
        :min="data.start"
        :max="data.end"
        step="any"
        :value="time"
        @input="seek(Number(($event.target as HTMLInputElement).value))"
      />
      <span>{{ ratingTime(time) }} / {{ ratingTime(data.end) }}</span>
    </div>
    <div class="legend">
      <span>{{ tr('左手') }} {{ score.hands.L }}</span>
      <span>{{ tr('右手') }} {{ score.hands.R }}</span>
      <small v-if="!audio || silent">{{ tr('静音预览') }}</small>
    </div>
    <div class="speeds">
      <button
        v-for="factor in [0.5, 0.75, 1, 1.5]"
        :key="factor"
        type="button"
        :aria-pressed="speed === factor"
        @click="speed = factor"
      >
        {{ factor }}×
      </button>
      <button
        type="button"
        :aria-pressed="loop"
        :disabled="segment === undefined"
        :title="tr('循环所选难点前后各 2 秒')"
        @click="loop = !loop"
      >
        {{ tr('循环难段') }}
      </button>
    </div>
  </section>
</template>
<style scoped>
.score-view {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto auto minmax(0, 1fr) auto auto auto;
  align-self: start;
  position: sticky;
  top: var(--roll-top, 4.7rem);
  height: clamp(27rem, 78dvh, 49rem);
  min-width: 0;
  background: linear-gradient(180deg, #1b1b2c, #10111d 56%, #19192b);
  color: #f3f2ff;
  overflow: hidden;
  font-variant-numeric: tabular-nums;
  border: 1px solid #474660;
  border-radius: 1rem;
}
.score-head,
.transport,
.legend,
.speeds,
.ruler {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.48rem;
  padding: 0.6rem 0.85rem;
}
.score-head {
  border-bottom: 1px solid #ffffff25;
  font-size: 0.93rem;
}
.score-head small,
.legend small {
  color: #c3c4d9;
  font-size: 0.72rem;
}
.ruler {
  display: grid;
  grid-template-columns: repeat(12, 1fr);
  text-align: center;
  color: #cecfe4;
  font-size: 0.65rem;
  gap: 0;
  padding: 0.45rem 8px 0.3rem 41px;
}
canvas {
  display: block;
  width: 100%;
  height: 100%;
  min-height: 0;
  cursor: grab;
  touch-action: pan-y pinch-zoom;
}
canvas:active {
  cursor: grabbing;
}
.transport {
  border-top: 1px solid #ffffff20;
  font-size: 0.75rem;
  line-height: 1.3;
  white-space: nowrap;
}
.transport input[type='range'] {
  width: 0;
  flex: 1;
  min-width: 0;
  height: 2rem;
  cursor: pointer;
  accent-color: #c9afff;
  background: transparent;
  appearance: auto;
  padding: 0;
  border: 0;
}
.score-view button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  color: inherit;
  border: 1px solid #ffffff30;
  border-radius: 0.5rem;
  line-height: 1.2;
}
.transport button {
  width: 2rem;
  height: 2rem;
  flex: none;
  border: 0;
  border-radius: 50%;
  background: #c5a7ff;
  color: #1b152c;
}
.legend,
.speeds {
  padding-top: 0;
  font-size: 0.76rem;
  flex-wrap: wrap;
  justify-content: flex-start;
}
.legend {
  gap: 0.75rem;
}
.legend small,
.speeds button:last-child {
  margin-left: auto;
}
.legend span::before {
  content: '';
  display: inline-block;
  background: #43dcff;
  width: 0.6rem;
  height: 0.6rem;
  border-radius: 0.2rem;
  margin-right: 0.35rem;
}
.legend span + span::before {
  background: #ff8eb9;
}
.speeds {
  gap: 0.3rem;
}
.speeds button {
  min-height: 2rem;
  padding: 0.3rem 0.4rem;
  font-size: 0.72rem;
}
.speeds [aria-pressed='true'],
.speeds button:hover:enabled {
  background: #c4afff22;
  border-color: #c4afff;
  color: #e5daff;
}
.speeds button:disabled {
  opacity: 0.5;
  cursor: default;
}
@container analysis (max-width:49rem) {
  .score-view {
    position: static;
    height: clamp(24rem, 66dvh, 35rem);
  }
}
</style>
