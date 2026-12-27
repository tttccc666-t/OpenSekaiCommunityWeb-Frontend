<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import AppIcon from '../../../components/AppIcon.vue';
import { tr } from '../../../i18n';
import PlayPreview from '../../tools/editor/PlayPreview.vue';
import type { ReplayData } from './decode';
import { formatTime, useTransport } from './transport';
import { colors, labels, upper } from './judgments';
import { useReplayFullscreen } from './fullscreen';
import { paintHands } from './touches';
import ReplayBreakdown from './ReplayAnalysis.vue';
import { analyzeReplay } from './analysis';
import ReplaySync from './ReplaySync.vue';
import ReplayStats from './ReplayStats.vue';
const props = defineProps<{ run: ReplayData }>();
const { run } = props;
const {
  stream,
  preparing,
  retry,
  playing,
  time,
  rate,
  muted,
  silent,
  effects,
  delay,
  practice,
  align,
  onWaiting,
  a,
  b,
  clear,
  toggle,
  step,
  seek,
  pause,
  jump,
  markA,
  markB,
  fallback,
} = useTransport(run);
const analysis = analyzeReplay(run);
const o = run.options;
const pct = (n: number) => Math.max(0, Math.min(100, (100 * n) / run.duration)) + '%';
const last = computed(() => run.hits[upper(run.hits, time.value) - 1]);
const showing = ref(true);
const surface = ref<HTMLDivElement>(),
  hands = ref<HTMLCanvasElement>(),
  ruler = ref<HTMLCanvasElement>();
const { expanded, toggleFullscreen, close } = useReplayFullscreen(surface);
const speeds = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];
function drawHands() {
  if (hands.value && showing.value) paintHands(hands.value, run.hands, time.value);
}
function drawRuler() {
  const el = ruler.value;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  const s = Math.min(2, devicePixelRatio || 1);
  el.width = rect.width * s;
  el.height = rect.height * s;
  const ctx = el.getContext('2d');
  if (!ctx) return;
  ctx.scale(s, s);
  const w = rect.width,
    h = rect.height;
  ctx.fillStyle = '#a7a1c45c';
  for (let x = 1; x < w; x += 9) ctx.fillRect(x, h * 0.22, 2, h * 0.56);
  for (const hit of run.hits) {
    if (hit.result === 1) continue;
    ctx.fillStyle = colors[hit.result];
    ctx.fillRect(Math.min(w - 3, (w * hit.time) / run.duration), h * 0.18, 3, h * 0.64);
  }
}

function onKey(e: KeyboardEvent) {
  if (
    e.metaKey ||
    e.ctrlKey ||
    e.altKey ||
    e.defaultPrevented ||
    document.querySelector('dialog[open]')
  )
    return;
  if (e.key === 'Escape' && expanded.value) {
    close();
    return;
  }
  if ((e.target as Element)?.closest?.('button,a,input,select,textarea,summary,[contenteditable]'))
    return;
  switch (e.code) {
    case 'Space':
      toggle();
      break;
    case 'ArrowLeft':
      step(-1);
      break;
    case 'ArrowRight':
      step(1);
      break;
    case 'KeyA':
      markA();
      break;
    case 'KeyB':
      markB();
      break;
    default:
      return;
  }
  e.preventDefault();
}
function onHide() {
  if (document.hidden) pause();
}
const resize = new ResizeObserver(() => {
  drawHands();
  drawRuler();
});
watch([time, showing], drawHands, { flush: 'post' });
onMounted(() => {
  window.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', onHide);
  if (surface.value) resize.observe(surface.value);
  if (ruler.value) resize.observe(ruler.value);
});
onBeforeUnmount(() => {
  resize.disconnect();
  window.removeEventListener('keydown', onKey);
  document.removeEventListener('visibilitychange', onHide);
});
function review(start: number, end?: number) {
  if (end == null) jump(start);
  else practice(start, end);
  const rect = surface.value?.getBoundingClientRect();
  if (rect && (rect.top < 0 || rect.top > innerHeight / 2)) {
    surface.value?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
}
function scrub(e: Event) {
  seek(Number((e.target as HTMLInputElement).value));
}
</script>
<template>
  <div class="replay-layout">
    <div class="replay-screen" :class="{ enlarged: expanded }" ref="surface">
      <audio
        ref="audio"
        :src="stream"
        preload="metadata"
        @loadedmetadata="align"
        @waiting="onWaiting"
        @error="fallback"
      />
      <div class="rp-view">
        <div class="rp-frame">
          <div class="replay-stage" @click="toggle">
            <PlayPreview
              :chart="run.level.chart"
              :cover="run.cover"
              :time
              :replay="run.frames"
              :tick="run.level.clock.tick(time)"
              :playing
              :speed="o[1] || 6"
              :hud="false"
              :show-combo="false"
              :show-perfect="false"
              :lane-cover="(o[17] || 0) * 100"
              :simultaneous="o[10] !== 0"
              :effects="o[7] !== 0"
              :simple-effects="false"
              :mirror="!!o[2]"
              :lane-opacity="70"
              :controls="false"
              :focus="false"
              playback=""
              :show-score="false"
              :show-life="false"
              :hold-animation="o[11] !== 0"
              :flick-animation="o[9] !== 0"
              :brightness="63"
              :hold-alpha="(o[12] ?? 1) * 100"
              :guide-alpha="(o[13] ?? 0.6) * 100"
              skin="custom01"
            />
            <canvas v-show="showing" ref="hands" class="rp-hands" aria-hidden="true" />
            <div class="replay-hud" aria-hidden="true">
              <span>COMBO</span><strong>{{ last?.combo ?? 0 }}</strong>
              <b v-if="last && time - last.time < 0.42" :style="{ color: colors[last.result] }">{{
                labels[last.result]
              }}</b>
            </div>
            <div v-if="silent" class="rp-silent">{{ tr('音乐') }} · {{ tr('不可用') }}</div>
            <div v-else-if="preparing || retry" class="rp-silent" role="status">
              {{ retry ? tr('播放') + ' · ' + tr('重试') : tr('正在读取回放…') }}
            </div>
          </div>
        </div>
        <div class="rp-controls">
          <button class="rp-play" :aria-label="playing ? tr('暂停') : tr('播放')" @click="toggle">
            <AppIcon :name="playing ? 'pause' : 'play'" :size="22" />
          </button>
          <button :title="tr('上一帧')" :aria-label="tr('上一帧')" @click="step(-1)">
            <AppIcon name="rewind" :size="24" />
          </button>
          <button :title="tr('下一帧')" :aria-label="tr('下一帧')" @click="step(1)">
            <AppIcon name="forward" :size="24" />
          </button>
          <span class="rp-time" :title="formatTime(time, true)"
            >{{ formatTime(time) }} / {{ formatTime(run.duration) }}</span
          >
          <input
            class="rp-seek"
            :aria-label="tr('回放进度')"
            type="range"
            min="0"
            :max="run.duration"
            step="any"
            :style="{ '--pos': pct(time) }"
            :value="time"
            @input="scrub"
          />
          <select class="rp-select" :aria-label="tr('播放速度')" v-model.number="rate">
            <option v-for="n in speeds" :key="n" :value="n">{{ n }}×</option>
          </select>
          <button
            class="rp-touch"
            role="switch"
            :aria-checked="showing"
            @click="showing = !showing"
          >
            {{ tr('手元') }} <i />
          </button>
          <button
            :aria-label="expanded ? tr('退出全屏') : tr('全屏')"
            :aria-pressed="expanded"
            @click="toggleFullscreen"
          >
            <AppIcon :name="expanded ? 'close' : 'expand'" :size="26" />
          </button>
        </div>
      </div>
      <div class="rp-timeline">
        <div class="rp-axis">
          <canvas ref="ruler" aria-hidden="true" />
          <span
            v-if="a != null"
            class="rp-loop"
            :style="{ left: pct(a), right: b != null ? pct(run.duration - b) : 'auto' }"
          />
          <span class="rp-playhead" :style="{ left: pct(time) }" />
          <input
            type="range"
            :aria-label="tr('失误时间轴')"
            min="0"
            :max="run.duration"
            :value="time"
            step="any"
            @input="scrub"
          />
        </div>
      </div>
      <div class="rp-actions">
        <button :class="{ chosen: a != null }" @click="markA">
          <span>[A]</span> {{ a == null ? tr('设置 A') : formatTime(a, true) }}
        </button>
        <button :disabled="time < 0.05" :class="{ chosen: b != null }" @click="markB">
          <span>[B]</span> {{ b == null ? tr('设置 B') : formatTime(b, true) }}
        </button>
        <button :disabled="a == null && b == null" @click="clear">
          <AppIcon name="trash" />{{ tr('清除') }}
        </button>
        <div class="rp-volume">
          <label class="rp-effects">
            {{ tr('音效') }}
            <input
              v-model.number="effects"
              :disabled="muted"
              type="range"
              min="0"
              max="100"
              :aria-label="tr('音效音量')"
              :aria-valuetext="effects + '%'"
              :title="effects + '%'"
            />
          </label>
          <button
            class="rp-audio"
            :aria-pressed="muted"
            :aria-label="muted ? tr('取消静音') : tr('静音')"
            @click="muted = !muted"
          >
            <AppIcon name="volume" /><i v-if="muted" />
          </button>
        </div>
      </div>
      <ReplaySync v-show="!expanded && !silent" v-model="delay" />
    </div>
    <ReplayStats
      :inert="expanded"
      :hits="run.hits"
      :score="run.score"
      :time
      :duration="run.duration"
      :stats="analysis.timing"
      @jump="review"
    />
  </div>
  <ReplayBreakdown
    :inert="expanded"
    :analysis
    :combo="run.score.combo"
    :a
    :b
    @jump="review"
    @practice="review"
    @clear="clear"
  />
</template>

<style scoped>
.replay-layout {
  display: grid;
  grid-template-columns: minmax(0, 2.075fr) minmax(348px, 1fr);
  align-items: stretch;
  gap: clamp(12px, 0.91vw, 18px);
}
.replay-screen {
  padding: clamp(12px, 1.45vw, 26px) var(--rp-inset) clamp(12px, 1.3vw, 24px);
  background: #1c1c2d;
  border-radius: 16px;
  min-width: 0;
  align-self: start;
  --bar: clamp(36px, 3.125vw, 54px);
}
.replay-stage {
  position: relative;
  overflow: hidden;
  aspect-ratio: 16/9;
  cursor: pointer;
  isolation: isolate;
  border-radius: 15px;
  background: #131428;
  container-type: inline-size;
}
.rp-hands {
  position: absolute;
  inset: 0;
  pointer-events: none;
  width: 100%;
  height: 100%;
}
.replay-hud {
  position: absolute;
  right: 2.8%;
  top: 4.5%;
  text-align: center;
  line-height: 1.12;
  text-shadow: 0 2px 6px #000a;
  font-weight: 600;
  pointer-events: none;
  font-size: clamp(12px, 2.34cqw, 31px);
}
.replay-hud strong {
  font-size: 2.28em;
  display: block;
  letter-spacing: 0.02em;
  font-weight: 760;
}
.replay-hud b {
  display: block;
  font-size: 1.16em;
  margin-top: 0.37em;
  text-shadow:
    0 2px 12px #070720,
    0 0 12px currentColor;
}
.rp-silent {
  position: absolute;
  left: 12px;
  top: 12px;
  padding: 5px 10px;
  background: #0b0d20be;
  font-size: 0.77em;
  border-radius: 8px;
  max-width: 62%;
}
.rp-controls,
.rp-actions,
.rp-touch,
.rp-controls button,
.rp-actions button {
  display: flex;
  align-items: center;
}
.rp-controls,
.rp-actions {
  padding-inline: 0.35vw;
  gap: clamp(6px, 1vw, 20px);
  font-size: 0.94em;
}
.rp-controls {
  margin-top: clamp(15px, 2.45vw, 42px);
  padding-bottom: clamp(10px, 1vw, 20px);
  border-bottom: 1px solid #fff2;
}
.rp-controls button,
.rp-actions button {
  min-width: 2.2em;
  min-height: 40px;
  justify-content: center;
  flex-shrink: 0;
}
.rp-controls .rp-play {
  width: var(--bar);
  height: var(--bar);
  min-height: 0;
  min-width: 0;
  border-radius: 50%;
  background: var(--rp-accent);
  color: #161529;
}
.rp-controls .rp-play:hover {
  background: #e2ccff;
  color: #171329;
}
.rp-controls svg:deep(path) {
  fill: currentColor;
}
.rp-select {
  /* WebKit's native arrow can ellipsize even “1×” at phone widths. */
  appearance: none;
  flex: 0 0 5em;
  width: 5em;
  padding: 0.25em 1.25em 0.25em 0.35em;
  text-align: center;
  border-radius: 9px;
  border: 1px solid var(--rp-edge);
  background-color: #222234;
  background-image:
    linear-gradient(45deg, transparent 50%, currentColor 50%),
    linear-gradient(135deg, currentColor 50%, transparent 50%);
  background-position:
    right 0.72em center,
    right 0.42em center;
  background-size: 0.32em 0.32em;
  background-repeat: no-repeat;
  color: inherit;
  cursor: pointer;
  height: 2.1em;
  max-width: 5em;
}
.rp-select option {
  color: #f3efff;
  background: #232337;
}
.rp-time {
  white-space: nowrap;
}
.rp-touch {
  gap: 0.58em;
  margin-inline-start: 0.5em;
}
.rp-touch i {
  display: block;
  position: relative;
  border-radius: 22px;
  background: #646478;
  width: 2.6em;
  height: 1.5em;
}
.rp-touch i:before {
  content: '';
  display: block;
  position: absolute;
  left: 0.16em;
  top: 0.16em;
  width: 1.18em;
  height: 1.18em;
  background: #fafafa;
  border-radius: 100%;
  transition: transform 0.18s;
}
.rp-touch[aria-checked='true'] i {
  background: #9661f2;
}
.rp-touch[aria-checked='true'] i:before {
  transform: translateX(1.1em);
}

.rp-seek {
  flex: 1;
  width: 0;
  min-width: 48px;
  appearance: none;
  height: 24px;
  border: 0;
  background: linear-gradient(to right, var(--rp-accent) var(--pos), #58586c var(--pos)) center/100%
    7px no-repeat;
  accent-color: var(--rp-accent);
  cursor: pointer;
  margin: 0 0.48vw;
}
.rp-seek::-webkit-slider-thumb {
  appearance: none;
  width: 17px;
  height: 17px;
  border-radius: 50%;
  background: var(--rp-accent);
}
.rp-seek::-moz-range-thumb {
  width: 17px;
  height: 17px;
  border: 0;
  border-radius: 50%;
  background: var(--rp-accent);
}
.rp-timeline {
  padding: 0 1.35%;
  background: #323247;
  border-radius: 10px;
  margin: clamp(13px, 1.56vw, 28px) 0.22vw;
}
.rp-axis {
  height: clamp(50px, 4.3vw, 80px);
  position: relative;
}
.rp-axis canvas,
.rp-axis input {
  position: absolute;
  top: 20%;
  left: 0;
  width: 100%;
  height: 60%;
}
.rp-axis input {
  cursor: pointer;
  opacity: 0;
  top: 0;
  height: 100%;
}
.rp-axis:has(:focus-visible) {
  outline: 2px solid var(--rp-accent);
}
.rp-playhead,
.rp-loop {
  pointer-events: none;
  position: absolute;
  top: 0;
  bottom: 0;
}
.rp-loop {
  background: #a383fe35;
  border-inline: 2px solid #95e6ff;
}
.rp-playhead {
  width: 3px;
  transform: translateX(-50%);
  background: var(--rp-accent);
}
.rp-playhead:before {
  content: '';
  background: inherit;
  position: absolute;
  left: 50%;
  transform: translate(-50%, -40%);
  border-radius: 50%;
  width: 11px;
  height: 11px;
}
.rp-actions {
  flex-wrap: wrap;
  gap: clamp(8px, 1.3vw, 24px);
}
.rp-actions button {
  border: 1px solid #ccc7dcaa;
  border-radius: 10px;
  gap: 0.5em;
  padding: 0.4em 0.97em;
  line-height: 1.3;
}
.rp-actions button.chosen {
  background: #463564;
  border-color: var(--rp-accent);
}
.rp-volume,
.rp-effects {
  display: flex;
  align-items: center;
  gap: 0.6em;
}
.rp-volume {
  margin-left: auto;
}
.rp-effects {
  color: #dcd8f4;
  white-space: nowrap;
}
.rp-effects input {
  width: clamp(64px, 6vw, 108px);
  height: 32px;
  accent-color: var(--rp-accent);
  margin: 0;
}
.rp-actions .rp-audio {
  position: relative;
  padding: 0.35em;
  color: #c6c3dc;
  border-color: transparent;
}
.rp-audio i {
  position: absolute;
  width: 26px;
  height: 2px;
  transform: rotate(-45deg);
  background: currentColor;
  box-shadow: 0 1px #151522;
}
@media (max-width: 1030px) {
  .replay-layout {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 690px) {
  .replay-screen {
    padding: 8px;
    border-radius: 14px;
  }
  .replay-stage {
    border-radius: 9px;
  }
  .rp-controls {
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 4px;
    margin-top: 6px;
    padding: 0;
  }
  .rp-controls button {
    min-width: 30px;
  }
  .rp-time {
    font-size: 12px;
  }
  .rp-seek {
    flex-basis: 100%;
    order: 5;
    margin-inline: 4px;
  }
  .rp-select {
    font-size: 12px;
  }
  .rp-touch {
    margin: 0;
    gap: 4px;
  }
  .rp-timeline {
    margin: 10px 0;
  }
  .rp-actions {
    gap: 6px;
  }
  .rp-actions button {
    padding: 0.32em 0.5em;
    font-size: 12px;
    gap: 4px;
  }
  .rp-actions svg {
    width: 15px;
  }
  .rp-axis {
    height: 40px;
  }
}
@media (max-width: 410px) {
  .rp-time {
    order: 4;
  }
  .rp-seek {
    flex-basis: 52%;
  }
  .rp-actions button span {
    display: none;
  }
  .rp-effects input {
    width: 54px;
  }
  .rp-volume {
    gap: 4px;
  }
}
@media (max-width: 365px) {
  .rp-actions {
    justify-content: space-between;
  }
  .rp-actions > button {
    flex: 1;
  }
  .rp-volume {
    width: 100%;
  }
  .rp-effects,
  .rp-effects input {
    flex: 1;
  }
}

.replay-screen.enlarged {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100vh;
  height: 100dvh;
  z-index: 2000;
  box-sizing: border-box;
  overflow: hidden;
  overscroll-behavior: none;
  container-type: size;
  background: #0a0a15;
  border-radius: 0;
  padding: max(env(safe-area-inset-top), 4px) max(env(safe-area-inset-right), 6px)
    max(env(safe-area-inset-bottom), 4px) max(env(safe-area-inset-left), 6px);
}
.enlarged .rp-view {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  container-type: inline-size;
}
.enlarged .rp-frame {
  flex: 1;
  min-height: 0;
  display: grid;
  place-items: center;
  container-type: size;
}
.enlarged .replay-stage {
  width: 100%;
  width: min(100cqw, 177.77778cqh);
  max-height: 100%;
  border-radius: 5px;
}
.enlarged .rp-controls {
  border: 0;
  margin: 4px auto 0;
  width: min(100%, 1250px);
  padding: 0;
}
.enlarged :is(.rp-actions, .rp-timeline) {
  display: none;
}
/* Use the long side for the horizontal playfield even with portrait lock.
   Keep the controls in the same coordinate system, inside the safe area. */
@container (aspect-ratio < 4/5) {
  .enlarged > .rp-view {
    position: relative;
    left: 50%;
    top: 50%;
    width: 100cqh;
    height: 100cqw;
    transform: translate(-50%, -50%) rotate(90deg);
  }
}
@container (min-width: 580px) {
  .enlarged .rp-controls {
    flex-wrap: nowrap;
    gap: clamp(5px, 1cqw, 18px);
  }
  .enlarged .rp-time,
  .enlarged .rp-seek {
    order: 0;
  }
  .enlarged .rp-seek {
    flex: 1;
  }
  .enlarged .rp-controls button {
    min-width: 40px;
    min-height: 40px;
  }
}
</style>
