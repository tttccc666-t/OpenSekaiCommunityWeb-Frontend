<script setup lang="ts">
import { tr } from '../../i18n';
import { computed, ref, watch, useId } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import { gradeLabel, ratingTime, type Analysis } from './contract';
import FingerStrip from './FingerStrip.vue';
const props = defineProps<{ analysis: Analysis; jumpLabel?: string }>();
const emit = defineEmits<{ jump: [seconds: number] }>();
const data = computed(() => props.analysis);
const summary = computed(() => data.value.summary);
const selected = ref(0);
const gradient = 'pressure-' + useId().replace(/[^a-z0-9_-]/gi, '');
watch(
  data,
  (v) => {
    selected.value = v.windows[0]?.time ?? v.start;
  },
  { immediate: true },
);
const max = computed(() => Math.max(0.01, ...data.value.curve));
const index = computed(() =>
  Math.min(
    data.value.curve.length - 1,
    Math.max(0, Math.round((selected.value - data.value.start) * 4)),
  ),
);
const cursor = computed(() => index.value / Math.max(1, data.value.curve.length - 1));
const path = computed(() => {
  const values = data.value.curve,
    n = values.length - 1;
  return values
    .map(
      (v, i) =>
        (i ? 'L' : 'M') +
        ((i / Math.max(1, n)) * 640).toFixed(2) +
        ' ' +
        (92 - (83 * v) / max.value).toFixed(2),
    )
    .join(' ');
});
function choose(t: number) {
  selected.value = Math.max(data.value.start, Math.min(data.value.end, t));
}
function jump(t: number) {
  choose(t);
  if (props.jumpLabel) emit('jump', selected.value);
}
</script>
<template>
  <div class="analysis-body">
    <div class="stats-strip">
      <div>
        <small>{{ tr('模型估计') }}</small
        ><strong>{{ summary.estimate.toFixed(2) }}</strong
        ><span>{{ tr('参考档 {0}', gradeLabel(summary.grade)) }}</span>
      </div>
      <div>
        <small>{{ tr('判定点') }}</small
        ><strong>{{ summary.combo }}</strong
        ><span>{{
          summary.required ? tr('含多指需求') : summary.multi ? tr('建议多指') : tr('双指优先')
        }}</span>
      </div>
      <div v-if="summary.fc">
        <small>{{ tr('同级 FC') }}</small
        ><strong class="fc-band">{{ tr(summary.fc) }}</strong
        ><span>{{ tr('基于同档参照') }}</span>
      </div>
      <div v-if="summary.ap != null">
        <small>{{ tr('AP 参考') }}</small
        ><strong>{{ summary.ap.toFixed(2) }}</strong
        ><span>{{ tr('社区量尺') }}</span>
      </div>
    </div>
    <div class="traits-line" v-if="summary.tags.length">
      <span v-for="tag in summary.tags" :key="tag">{{ tr(tag) }}</span>
    </div>
    <section class="pressure">
      <div class="r-line">
        <h4>{{ tr('难度曲线') }}</h4>
        <button v-if="jumpLabel" type="button" class="r-link" @click="jump(selected)">
          <AppIcon name="play" :size="14" />{{ jumpLabel }} {{ ratingTime(selected) }}
        </button>
        <b v-else>{{ ratingTime(selected) }}</b>
      </div>
      <div class="r-plot">
        <svg viewBox="0 0 640 96" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient :id="gradient" x1="0" y1="0" x2="0" y2="1">
              <stop stop-color="currentColor" stop-opacity=".54" />
              <stop offset="1" stop-color="currentColor" stop-opacity=".035" />
            </linearGradient>
          </defs>
          <path
            d="M0 28H640 M0 58H640 M0 88H640"
            stroke="currentColor"
            stroke-opacity=".18"
            stroke-dasharray="4 6"
            fill="none"
          />
          <path :d="path + 'L640 96H0Z'" :fill="'url(#' + gradient + ')'" />
          <path
            :d="path"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linejoin="round"
            vector-effect="non-scaling-stroke"
          />
        </svg>
        <span class="pointer-line" :style="{ left: cursor * 100 + '%' }"
          ><i :style="{ top: ((92 - (83 * data.curve[index]!) / max) / 96) * 100 + '%' }"
        /></span>
        <input
          type="range"
          :aria-label="tr('查看难度曲线时间')"
          :aria-valuetext="ratingTime(selected)"
          min="0"
          :max="data.curve.length - 1"
          step="1"
          :value="index"
          @input="choose(data.start + Number(($event.target as HTMLInputElement).value) / 4)"
          @keydown.enter.prevent="jump(selected)"
        />
      </div>
      <div class="r-line times">
        <span>{{ ratingTime(data.start) }}</span
        ><span>{{ tr('谱面时间') }}</span
        ><span>{{ ratingTime(data.end) }}</span>
      </div>
      <div class="hotspots">
        <button
          type="button"
          v-for="(w, i) in data.windows"
          :key="i"
          :aria-pressed="Math.abs(selected - w.time) < 0.02"
          @click="jump(w.time)"
        >
          <span class="hot-rank">{{ i + 1 }}</span
          ><b>{{ ratingTime(w.time) }}</b
          ><span>{{ w.tags.map((tag) => tr(tag)).join(' · ') || tr('局部难点') }}</span>
          <AppIcon name="right" :size="15" />
        </button>
      </div>
    </section>
    <div class="axes" v-if="data.axes.length">
      <h4>{{ tr('六维能力') }}</h4>
      <div v-for="[name, value, full] in data.axes" :key="name">
        <span>{{ tr(name) }}</span>
        <i><i :style="{ width: Math.max(0, Math.min(100, (value / full) * 100)) + '%' }" /></i>
        <span>{{ value.toFixed(1) }} / {{ full }}</span>
      </div>
    </div>
    <details class="r-sub">
      <summary>{{ tr('指法参考 · {0}', ratingTime(selected)) }}</summary>
      <FingerStrip :analysis="data" :time="selected" :two-tone="!!jumpLabel" @select="choose" />
      <div class="r-plans">
        <div v-for="p in data.plans" :key="p.name">
          <b
            >{{ tr(p.name) }}<small v-if="p.recommended">{{ tr('推荐') }}</small></b
          >
          <span>{{
            tr('{0} 处风险 · {1} 次换指 · {2} 次重按', p.risks, p.switches, p.regrabs)
          }}</span>
        </div>
      </div>
    </details>
    <details v-if="data.traits.length" class="r-sub">
      <summary>{{ tr('配置特征 · {0} 项', data.traits.length) }}</summary>
      <p>{{ tr('百分位表示该特征相对参考谱库的突出程度。') }}</p>
      <div class="trait-grid">
        <div v-for="[name, percent] in data.traits" :key="name">
          <span>{{ tr(name) }}</span
          ><b>{{ percent }}%</b>
        </div>
      </div>
    </details>
    <p class="r-source">
      <a
        href="https://github.com/watagashi-uni/pjsk-rating"
        target="_blank"
        rel="noopener noreferrer"
        >pjsk-rating</a
      >
      {{ tr('估算仅供参考，不影响社区评分或审核结果。样本不足的指标不展示。') }}
    </p>
  </div>
</template>
<style scoped>
.analysis-body {
  container-type: inline-size;
  overflow-wrap: anywhere;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
  min-width: 0;
  font-size: 0.86rem;
  line-height: 1.55;
  --ink: var(--color-primary);
  --wash: color-mix(in srgb, var(--ink) 9%, transparent);
  --hair: color-mix(in srgb, currentColor 12%, transparent);
}
.analysis-body h4 {
  font-size: 0.92rem;
  font-weight: 700;
  margin: 0;
}
.stats-strip {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(8.5rem, 46%), 1fr));
  gap: 0.45rem;
}
.stats-strip > div {
  display: grid;
  min-width: 0;
  align-content: center;
  padding: 0.75rem 0.88rem;
  background: color-mix(in srgb, currentColor 4%, transparent);
  border-radius: 1rem;
}
.stats-strip > div:first-child {
  color: var(--ink);
  background: var(--wash);
}
.stats-strip strong {
  font-size: 1.4rem;
  font-weight: 750;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.03em;
}
.stats-strip small,
.stats-strip span,
.r-source,
.times,
.r-sub p {
  opacity: 0.75;
  font-size: 0.77rem;
}
.stats-strip .fc-band {
  font-size: clamp(1rem, 3cqi, 1.28rem);
  text-wrap: balance;
}
.traits-line {
  display: flex;
  gap: 0.4rem;
  flex-wrap: wrap;
}
.traits-line span {
  padding: 0.16rem 0.55rem;
  border-radius: 1em;
  background: var(--wash);
  color: var(--ink);
  font-size: 0.8rem;
  font-weight: 600;
}
.r-line,
.trait-grid > div,
.r-plans > div {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  justify-content: space-between;
  flex-wrap: wrap;
}
.r-line,
.axes,
.hotspots,
.trait-grid,
.r-plans {
  font-variant-numeric: tabular-nums;
}
.r-link {
  display: inline-flex;
  align-items: center;
  gap: 0.28rem;
  cursor: pointer;
  color: var(--ink);
  font-weight: 650;
  padding: 0.45rem 0.6rem;
  background: var(--wash);
  border: none;
  border-radius: 1rem;
}
.r-plot {
  margin: 0.8rem 0.2rem 0.3rem;
  position: relative;
  height: clamp(5.5rem, 18cqi, 8rem);
  color: var(--ink);
}
.r-plot > svg,
.r-plot > input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
}
.r-plot > input {
  opacity: 0;
  cursor: crosshair;
}
.r-plot:focus-within {
  outline: 2px solid;
  outline-offset: 4px;
  border-radius: 0.4rem;
}
.pointer-line {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1px;
  background: currentColor;
}
.pointer-line i {
  position: absolute;
  width: 10px;
  height: 10px;
  transform: translate(-50%, -50%);
  background: currentColor;
  border: 2px solid var(--color-base-100);
  border-radius: 50%;
}
.hotspots {
  display: grid;
  gap: 0.22rem;
  margin-top: 0.68rem;
}
.hotspots button {
  display: grid;
  grid-template-columns: auto auto 1fr auto;
  align-items: center;
  gap: 0.65rem;
  font-size: 0.8rem;
  text-align: left;
  min-height: 2.7rem;
  color: inherit;
  cursor: pointer;
  border: 0;
  background: none;
  border-radius: 0.72rem;
  padding: 0.45rem 0.6rem;
}
.hotspots button[aria-pressed='true'],
.hotspots button:hover {
  color: var(--ink);
  background: var(--wash);
}
.hot-rank {
  opacity: 0.65;
  font-weight: 700;
}
.axes {
  display: grid;
  gap: 0.6rem;
}
.axes > div {
  display: grid;
  grid-template-columns: 5em minmax(0, 1fr) 4.85em;
  align-items: center;
  gap: 0.65rem;
  font-size: 0.78rem;
}
.axes span:last-child {
  text-align: right;
}
.axes i {
  display: block;
  height: 6px;
  border-radius: 8px;
  background: var(--wash);
}
.axes i i {
  background: var(--ink);
}
.r-sub {
  border-top: 1px solid var(--hair);
}
.r-sub summary {
  padding-top: 0.88rem;
  font-weight: 650;
  cursor: pointer;
}
.r-sub p,
.r-source {
  margin: 0;
}
.r-sub[open] summary {
  margin-bottom: 0.8rem;
}
.trait-grid,
.r-plans {
  display: grid;
  gap: 0.44rem 0.95rem;
  font-size: 0.79rem;
  margin-top: 0.6rem;
}
.trait-grid {
  grid-template-columns: repeat(auto-fit, minmax(min(9rem, 100%), 1fr));
}
.trait-grid > div {
  padding: 0.2rem 0;
  border-bottom: 1px solid var(--hair);
}
.r-plans small {
  color: var(--ink);
  margin-left: 0.35rem;
}
.r-source a {
  color: var(--ink);
  text-decoration: underline;
}
@container (max-width:26rem) {
  .hotspots button {
    gap: 0.42rem;
    padding: 0.38rem;
  }
  .hot-rank {
    display: none;
  }
  .hotspots button {
    grid-template-columns: auto 1fr auto;
  }
  .stats-strip strong {
    font-size: 1.2rem;
  }
}
</style>
