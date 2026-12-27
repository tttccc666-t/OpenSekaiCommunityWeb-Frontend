<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount, watch } from 'vue';
import { tr } from '../../../i18n';
import AppIcon from '../../../components/AppIcon.vue';
import { labels, colors, type Hit, upper } from './judgments';
import { formatTime } from './transport';
import type { ReplayAnalysis } from './analysis';
import type { Descriptor } from './contract';

const props = defineProps<{
  hits: Hit[];
  stats: ReplayAnalysis['timing'];
  score: Descriptor['score'];
  time: number;
  duration: number;
}>();
const emit = defineEmits<{ jump: [seconds: number] }>();
const counts = computed(() => [
  props.score.miss,
  props.score.perfect,
  props.score.great,
  props.score.good,
]);
const filter = ref(-1);
const mistakes = computed(() =>
  props.hits.filter((h) => (filter.value === -1 ? h.result !== 1 : h.result === filter.value)),
);
const page = ref(1);
const rows = computed(() => mistakes.value.slice(0, page.value * 24));
const list = ref<HTMLElement>(),
  canvas = ref<HTMLCanvasElement>();
const order = [1, 2, 3, 0] as const;
const deviation = (d: number | null) => (d === null ? '—' : (d > 0 ? '+' : '') + d + ' ms');
const spread = computed(() =>
  Math.min(
    400,
    props.hits.reduce((a, h) => Math.max(a, Math.ceil(Math.abs(h.delta ?? 0) / 20) * 20), 80),
  ),
);
const dots = computed(() => props.hits.filter((h) => h.delta != null));
const hover = ref<Hit>();
const next = computed(() => props.hits[upper(props.hits, props.time) - 1]);
watch(filter, () => {
  page.value = 1;
  list.value?.scrollTo(0, 0);
  hover.value = undefined;
  draw();
});
function position(h: Hit, w: number, height: number) {
  return [
    (h.time / props.duration) * w,
    height / 2 + ((h.delta ?? 0) / spread.value) * (height / 2 - 5),
  ];
}
function draw() {
  const c = canvas.value;
  if (!c) return;
  const s = Math.min(2, devicePixelRatio || 1),
    w = c.clientWidth,
    h = c.clientHeight;
  c.width = w * s;
  c.height = h * s;
  const ctx = c.getContext('2d');
  if (!ctx) return;
  ctx.scale(s, s);
  for (const hit of dots.value) {
    const [x, y] = position(hit, w, h);
    ctx.globalAlpha = filter.value < 0 || hit.result === filter.value ? 0.95 : 0.16;
    ctx.fillStyle = colors[hit.result];
    ctx.beginPath();
    ctx.arc(x, Math.min(h - 4, Math.max(4, y)), hit.result === 1 ? 2.7 : 3.7, 0, Math.PI * 2);
    ctx.fill();
  }
}
function locate(e: MouseEvent) {
  const box = canvas.value!.getBoundingClientRect();
  const x = e.clientX - box.left,
    y = e.clientY - box.top;
  const at = (x / box.width) * props.duration;
  const dt = (props.duration * 18) / box.width;
  let dist = 18;
  let found: Hit | undefined;
  const samples = dots.value;
  for (let i = upper(samples, at - dt); i < samples.length && samples[i].time <= at + dt; i++) {
    const h = samples[i];
    const [sx, sy] = position(h, box.width, box.height);
    const d = Math.hypot(x - sx, y - Math.max(4, Math.min(box.height - 4, sy)));
    if (d < dist) {
      dist = d;
      found = h;
    }
  }
  hover.value = found;
  if (e.type === 'click') emit('jump', found?.time ?? at + 0.85);
}
const observer = new ResizeObserver(draw);
onMounted(() => {
  if (canvas.value) observer.observe(canvas.value);
});
onBeforeUnmount(() => observer.disconnect());
</script>
<template>
  <aside class="rp-stats">
    <h2>{{ tr('判定分析') }}</h2>
    <dl class="rp-counts">
      <div v-for="index in order" :key="index" :style="{ color: colors[index] }">
        <dt>{{ labels[index] }}</dt>
        <dd>{{ counts[index] }}</dd>
      </div>
    </dl>
    <div class="rp-chart">
      <div class="rp-side">
        <span>{{ tr('早') }}<br />(−)</span><span>{{ tr('晚') }}<br />(+)</span>
      </div>
      <div class="rp-scale">
        <span>−{{ spread }}</span
        ><span>−{{ spread / 2 }}</span
        ><span>0</span><span>+{{ spread / 2 }}</span
        ><span>+{{ spread }}</span>
      </div>
      <div class="rp-grid">
        <canvas
          ref="canvas"
          role="img"
          :aria-label="tr('判定偏差（毫秒），上方偏早，下方偏晚，不含漏键')"
          @pointermove="locate"
          @pointerleave="hover = undefined"
          @click="locate"
        />
        <span
          v-if="time > 0"
          class="rp-position"
          :style="{ left: (time / duration) * 100 + '%' }"
        />
      </div>
    </div>
    <p class="rp-average" v-if="hover">
      {{ formatTime(hover.time, true) }} · {{ labels[hover.result] }} · {{ deviation(hover.delta) }}
    </p>
    <p class="rp-average" v-else-if="stats">
      {{ tr('偏早') }} {{ stats.early }} · {{ tr('偏晚') }} {{ stats.late }} · {{ tr('平均偏差') }}
      {{ deviation(stats.avg) }}
    </p>
    <p v-else class="rp-average">{{ tr('没有可用的命中偏差') }}</p>
    <div class="rp-heading">
      <h2>{{ tr('失误定位') }}</h2>
      <select v-model.number="filter" :aria-label="tr('筛选判定')">
        <option :value="-1">{{ tr('全部') }}</option>
        <option v-for="index in [2, 3, 0]" :key="index" :value="index">{{ labels[index] }}</option>
      </select>
    </div>
    <div class="rp-mistakes" ref="list">
      <button
        type="button"
        v-for="hit in rows"
        :key="hit.id"
        :aria-current="next?.id === hit.id ? 'true' : undefined"
        @click="emit('jump', hit.time)"
      >
        <span class="mistake-play"><AppIcon name="play" :size="14" /></span>
        <time>{{ formatTime(hit.time, true) }}</time>
        <b :style="{ color: colors[hit.result] }">{{ labels[hit.result] }}</b>
        <span>{{ deviation(hit.delta) }}</span>
      </button>
      <button v-if="rows.length < mistakes.length" class="rp-more" type="button" @click="page++">
        {{ tr('加载更多') }}
      </button>
      <p v-if="!rows.length" class="rp-empty">
        {{ filter === -1 ? tr('本局没有失误') : tr('没有符合条件的判定') }}
      </p>
    </div>
  </aside>
</template>
<style scoped>
.rp-stats {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  background: #1c1c2d;
  border-radius: 16px;
  padding: clamp(16px, 1.32vw, 24px);
}
.rp-stats h2 {
  font-size: 1.33em;
  font-weight: 700;
  line-height: 1.3;
  letter-spacing: 0.015em;
  margin: 0;
}
.rp-counts {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin: 1.15em 0 0;
  text-align: center;
  line-height: 1.1;
}
.rp-counts div {
  min-width: 0;
  border-right: 1px solid #ffffff12;
}
.rp-counts div:last-child {
  border-right: 0;
}
.rp-counts dt {
  font-weight: 650;
  font-size: 0.9em;
}
.rp-counts dd {
  font-size: 1.85em;
  font-weight: 730;
  margin: 0.19em 0 0;
}
.rp-chart {
  display: flex;
  gap: 0.55em;
  align-items: stretch;
  margin: 0.35em 0 0;
  font-size: 0.76em;
  line-height: 1.15;
  font-weight: 500;
}
.rp-side,
.rp-scale {
  display: flex;
  justify-content: space-between;
  flex-direction: column;
}
.rp-side {
  padding-top: 1.25em;
  text-align: center;
  min-width: 1.5em;
}
.rp-scale {
  text-align: right;
  min-width: 2.3em;
  padding: 1.8em 0 0.45em;
}
.rp-grid {
  flex: 1;
  margin: 2.4em 0 1em;
  border: 1px solid var(--rp-edge);
  border-radius: 6px;
  height: clamp(132px, 10.94vw, 213px);
  position: relative;
  background: linear-gradient(
    transparent calc(50% - 0.5px),
    #aba5bd 50%,
    transparent calc(50% + 0.5px)
  );
  overflow: hidden;
}
.rp-grid canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  cursor: crosshair;
}
.rp-position {
  width: 1px;
  position: absolute;
  inset-block: 0;
  background: #fff8;
  pointer-events: none;
}
.rp-average {
  font-size: 0.75em;
  text-align: right;
  color: #c0bad1;
  margin: 0.3em 0 1.2em;
}
.rp-heading {
  display: flex;
  gap: 8px;
  justify-content: space-between;
  align-items: center;
  border-top: 1px solid #ffffff45;
  padding: 1em 0 0.8em;
}
.rp-heading select {
  border: 1px solid var(--rp-edge);
  border-radius: 8px;
  color: inherit;
  background-color: #262638;
  padding: 0.33em 0.5em;
  font-size: 0.93em;
  width: 6.25em;
  min-height: 36px;
  cursor: pointer;
}
.rp-mistakes {
  min-height: 9.6em;
  flex: 1 1 0px;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: #56536c transparent;
  overscroll-behavior: contain;
}
.rp-mistakes button {
  display: grid;
  grid-template-columns: 1.8em 1.2fr 1fr 0.92fr;
  width: 100%;
  gap: 0.85em;
  align-items: center;
  text-align: left;
  background: #272739;
  min-height: 2.74em;
  padding: 0.51em 0.9em;
  border-radius: 10px;
  margin-bottom: 0.54em;
  font-size: 0.94em;
}
.rp-mistakes button[aria-current='true'],
.rp-mistakes button:hover {
  background: #373350;
}
.rp-mistakes button span:last-child {
  text-align: right;
}
.mistake-play {
  display: grid;
  place-items: center;
  height: 1.56em;
  width: 1.56em;
  border: 1.5px solid;
  border-radius: 50%;
}
.mistake-play svg {
  fill: currentColor;
}
.rp-mistakes button.rp-more {
  display: flex;
  justify-content: center;
}
.rp-empty {
  color: var(--rp-faint);
  padding-block: 1.1em;
  text-align: center;
}
@media (max-width: 1030px) {
  .rp-mistakes {
    max-height: 300px;
    flex-basis: auto;
    min-height: 0;
  }
  .rp-grid {
    height: 160px;
  }
  .rp-counts dt {
    font-size: 1em;
  }
  .rp-chart,
  .rp-average {
    font-size: 0.87em;
  }
  .rp-mistakes button {
    min-height: 44px;
  }
}
@media (max-width: 410px) {
  .rp-stats {
    padding: 14px;
  }
  .rp-counts dt {
    font-size: 0.8em;
  }
  .rp-mistakes button {
    gap: 6px;
    padding-inline: 0.63em;
  }
}
</style>
