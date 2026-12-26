<script setup lang="ts">
import { tr } from '../../i18n';
import { computed, ref, watch, useId } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import { gradeLabel, ratingTime, type Analysis } from './contract';
import FingerStrip from './FingerStrip.vue';

import type { Chart } from '../tools/engine/timing';
import RatingRoll from './RatingRoll.vue';
import RatingRadar from './RatingRadar.vue';
import { sampleCurve, graph, standout } from './readout';
const props = defineProps<{
  analysis: Analysis;
  jumpLabel?: string;
  source?: Chart;
  audio?: AudioBuffer | null;
  active?: boolean;
}>();
const emit = defineEmits<{ jump: [seconds: number] }>();
const data = computed(() => props.analysis);
const summary = computed(() => data.value.summary);
const roll = ref<InstanceType<typeof RatingRoll>>();
const selected = ref(0),
  segment = ref<number>();
const gradient = 'pressure-' + useId().replace(/[^a-z0-9_-]/gi, '');
const plot = computed(() => graph(data.value));
const current = computed(() => sampleCurve(data.value, selected.value));
const strong = computed(() => standout(data.value));
const labels = computed(() =>
  Array.from({ length: 7 }, (_, i) =>
    ratingTime(data.value.start + ((data.value.end - data.value.start) * i) / 6).slice(0, -2),
  ),
);
function choose(t: number, marked = false) {
  roll.value?.pause();
  selected.value = Math.min(data.value.end, Math.max(data.value.start, t));
  segment.value = marked ? selected.value : undefined;
}
function jump() {
  roll.value?.pause();
  if (props.jumpLabel) emit('jump', selected.value);
}
watch(data, (v) => choose(v.windows[0]?.time ?? v.start, !!v.windows.length), { immediate: true });
</script>
<template>
  <div class="analysis-body">
    <div class="analysis-grid">
      <RatingRoll
        ref="roll"
        :data
        :source
        :active
        :audio
        :time="selected"
        :segment
        @choose="choose"
        @advance="selected = $event"
      />
      <section class="rating-overview block-surface">
        <div class="rating-main">
          <h4>{{ tr('拟合定数') }}</h4>
          <strong>{{ summary.estimate.toFixed(2) }}</strong>
          <div>
            {{ tr('参考档') }} <b>{{ gradeLabel(summary.grade) }}</b> ·
            {{ summary.difficulty.toUpperCase() }}
          </div>
        </div>
        <div class="rating-facts">
          <div>
            <small>{{ tr('判定点') }}</small
            ><strong>{{ summary.combo }}</strong>
          </div>
          <div>
            <small>{{ tr('手序') }}</small
            ><strong>{{
              summary.required ? tr('含多指需求') : summary.multi ? tr('建议多指') : tr('双指优先')
            }}</strong>
          </div>
          <div v-if="summary.fc">
            <small>{{ tr('同级 FC') }}</small
            ><strong>{{ tr(summary.fc) }}</strong>
          </div>
          <div v-if="summary.ap != null">
            <small>{{ tr('AP 参考') }}</small
            ><strong>{{ summary.ap.toFixed(2) }}</strong>
          </div>
        </div>
      </section>
      <section class="pressure block-surface">
        <div class="r-line">
          <h4>{{ tr('难在哪里') }}</h4>
          <button v-if="jumpLabel" type="button" class="r-link" @click="jump">
            <AppIcon name="right" :size="15" />{{ jumpLabel }} {{ ratingTime(selected) }}
          </button>
          <b v-else>{{ ratingTime(selected) }}</b>
        </div>
        <div class="curve-info">
          <span>{{ tr('负荷曲线') }}</span
          ><b>{{ tr('当前') }} {{ current.toFixed(2) }}</b
          ><span>{{ tr('峰值') }} {{ plot.peak.toFixed(2) }}</span
          ><span>{{ tr('均值') }} {{ plot.average.toFixed(2) }}</span>
        </div>
        <div class="r-plot">
          <div class="y-axis">
            <span v-for="(label, i) in plot.labels" :key="i">{{ label.toFixed(1) }}</span>
          </div>
          <svg viewBox="0 0 800 144" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient :id="gradient" x1="0" y1="0" x2="0" y2="1">
                <stop stop-color="currentColor" stop-opacity=".56" />
                <stop offset="1" stop-color="currentColor" stop-opacity=".04" />
              </linearGradient>
            </defs>
            <g stroke="currentColor" stroke-dasharray="2 4" opacity=".35">
              <path v-for="i in 5" :key="'y' + i" :d="'M0 ' + (i - 1) * 36 + 'H800'" />
              <path v-for="i in 7" :key="'x' + i" :d="'M' + ((i - 1) * 800) / 6 + ' 0V144'" />
            </g>
            <path :d="plot.path + 'L800 144H0Z'" :fill="'url(#' + gradient + ')'" />
            <path
              :d="plot.path"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
              stroke-linejoin="round"
              vector-effect="non-scaling-stroke"
            />
          </svg>
          <span class="pointer-line" :style="{ left: plot.time(selected) * 100 + '%' }">
            <i :style="{ top: plot.ratio(current) * 100 + '%' }" />
          </span>
          <input
            type="range"
            :aria-label="tr('查看难度曲线时间')"
            :aria-valuetext="ratingTime(selected)"
            :min="data.start"
            :max="data.end"
            step="0.01"
            :value="selected"
            @input="choose(Number(($event.target as HTMLInputElement).value))"
            @keydown.enter.prevent="jump"
          />
        </div>
        <div class="axis-times">
          <span v-for="(s, i) in labels" :key="i">{{ s }}</span>
        </div>
        <div v-if="data.windows.length" class="hotspots">
          <button
            type="button"
            v-for="(w, i) in data.windows"
            :key="i"
            :aria-pressed="segment === w.time"
            :title="w.tags.map((t) => tr(t)).join(' · ')"
            @click="choose(w.time, true)"
          >
            <b>{{ i + 1 }}. {{ ratingTime(w.time) }}</b>
            <span>{{ tr(w.tags[0] ?? '局部难点') }}</span>
          </button>
        </div>
      </section>
      <section class="profile-card block-surface">
        <div v-if="data.axes.length" class="radar-zone">
          <h4>{{ tr('配置') }}</h4>
          <RatingRadar :axes="data.axes" />
        </div>
        <div class="strong-zone">
          <h4>{{ tr('突出的配置') }}</h4>
          <div v-if="summary.tags.length" class="tag-list">
            <span v-for="tag in summary.tags" :key="tag">{{ tr(tag) }}</span>
          </div>
          <div v-for="({ name, percent, example }, i) in strong" :key="name" class="trait">
            <span>{{ i + 1 }}</span>
            <div>
              <b>{{ tr(name) }}</b
              ><small>{{ tr('百分位') }} {{ percent }}%</small>
            </div>
            <button v-if="example" type="button" class="r-link" @click="choose(example.time, true)">
              <AppIcon name="play" :size="13" />{{ ratingTime(example.time) }}
            </button>
          </div>
          <p v-if="!strong.length && !summary.tags.length">{{ tr('暂无配置数据') }}</p>
        </div>
        <div class="extras">
          <details class="r-sub">
            <summary>{{ tr('指法参考 · {0}', ratingTime(selected)) }}</summary>
            <FingerStrip :analysis="data" :time="selected" two-tone @select="choose" />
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
        </div>
      </section>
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
  </div>
</template>
<style scoped>
.analysis-body {
  container: analysis / inline-size;
  overflow-wrap: anywhere;
  min-width: 0;
  line-height: 1.5;
  font-size: 0.86rem;
  font-variant-numeric: tabular-nums;
  --ink: var(--color-primary);
  --wash: color-mix(in srgb, var(--ink) 10%, transparent);
  --hair: color-mix(in srgb, currentColor 15%, transparent);
}
.analysis-grid {
  display: grid;
  grid-template-columns: minmax(15.75rem, 29fr) minmax(0, 71fr);
  gap: clamp(0.6rem, 1.3cqi, 1rem);
  align-items: start;
}
.score-view {
  grid-area: 1/1/4/2;
}
.analysis-grid > :not(.score-view) {
  grid-column: 2;
  min-width: 0;
}
.block-surface {
  padding: clamp(0.85rem, 1.55cqi, 1.35rem);
  border: 1px solid var(--hair);
  border-radius: 1rem;
  background: color-mix(in srgb, var(--color-base-200) 56%, transparent);
}
.analysis-body h4 {
  font-size: clamp(1rem, 1.76cqi, 1.25rem);
  font-weight: 730;
  line-height: 1.35;
  margin: 0;
}
.rating-overview {
  display: grid;
  grid-template-columns: minmax(0, 36fr) minmax(0, 64fr);
  gap: 1rem;
}
.rating-main {
  padding-left: 0.5rem;
  display: grid;
  align-content: center;
  gap: 0.2rem;
}
.rating-main strong {
  display: block;
  color: var(--ink);
  letter-spacing: -0.045em;
  line-height: 1.1;
  font-size: clamp(2.5rem, 5.25cqi, 4.2rem);
  font-weight: 820;
}
.rating-main b {
  color: var(--ink);
  font-size: 1.1em;
}
.rating-main div {
  font-size: 0.8rem;
  color: color-mix(in srgb, currentColor 80%, transparent);
}
.rating-facts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  border-left: 1px solid var(--hair);
  align-content: center;
}
.rating-facts > div {
  display: grid;
  padding: 0.4rem clamp(0.6rem, 2.3cqi, 2.2rem);
  align-content: center;
}
.rating-facts > div:nth-child(even) {
  border-left: 1px solid var(--hair);
}
.rating-facts > div:nth-child(n + 3) {
  border-top: 1px solid var(--hair);
}
.rating-facts small {
  opacity: 0.76;
  font-size: 0.85rem;
}
.rating-facts strong {
  font-size: clamp(1rem, 1.85cqi, 1.32rem);
  font-weight: 720;
}
.rating-facts > div:nth-child(4) strong {
  color: var(--ink);
}
.r-line,
.trait-grid > div,
.r-plans > div,
.curve-info,
.axis-times,
.tag-list {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.42rem;
  flex-wrap: wrap;
}
.r-line {
  min-height: 2.2rem;
}
.r-line > b {
  color: var(--ink);
}
.r-link {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  color: var(--ink);
  background: var(--wash);
  border-radius: 0.65rem;
  padding: 0.42rem 0.65rem;
  font-weight: 650;
  border: 1px solid transparent;
  cursor: pointer;
  font-size: 0.8rem;
}
.r-link:hover {
  border-color: currentColor;
}
.curve-info {
  font-size: 0.8rem;
  opacity: 0.84;
  justify-content: flex-start;
  gap: 0.35rem 0.95rem;
}
.r-plot {
  height: clamp(6.8rem, 12.5cqi, 10rem);
  margin: 1.1rem 0.45rem 0.6rem 2.7rem;
  position: relative;
  border-left: 1px solid var(--hair);
  border-bottom: 1px solid var(--hair);
}
.r-plot svg {
  width: 100%;
  height: 100%;
  color: var(--ink);
  display: block;
  overflow: visible;
}
.y-axis {
  position: absolute;
  white-space: nowrap;
  width: max-content;
  text-align: right;
  right: calc(100% + 0.5rem);
  height: calc(100% + 1.1rem);
  top: -0.55rem;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  font-size: 0.69rem;
  opacity: 0.72;
  line-height: 1.1rem;
}
.axis-times {
  margin-left: 2.1rem;
  font-size: 0.7rem;
  opacity: 0.75;
  flex-wrap: nowrap;
}
.r-plot input[type='range'] {
  position: absolute;
  cursor: crosshair;
  width: 100%;
  height: 100%;
  inset: 0;
  opacity: 0;
  padding: 0;
  margin: 0;
}
.r-plot:has(:focus-visible) {
  outline: 2px solid var(--ink);
  outline-offset: 5px;
}
.pointer-line {
  position: absolute;
  width: 1.5px;
  background: currentColor;
  inset-block: 0;
  pointer-events: none;
}
.pointer-line i {
  position: absolute;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 0.75rem;
  height: 0.75rem;
  border: 2px solid currentColor;
  border-radius: 100%;
  background: var(--ink);
  box-shadow: 0 0 8px var(--ink);
}

.hotspots {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(9rem, 100%), 1fr));
  gap: 0.52rem;
  margin-top: 1rem;
}
.hotspots button {
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 0.36rem;
  font-size: 0.82rem;
  color: inherit;
  border: 1px solid var(--hair);
  border-radius: 0.65rem;
  background: transparent;
  min-height: 2.52rem;
  padding: 0.35rem;
}
.hotspots button > span,
.tag-list span {
  border-radius: 0.4rem;
  background: color-mix(in srgb, currentColor 8%, transparent);
  padding: 0.09rem 0.38rem;
  font-size: 0.75rem;
}
.hotspots button:hover,
.hotspots button[aria-pressed='true'] {
  background: var(--wash);
  border-color: var(--ink);
  color: var(--ink);
}
.hotspots button[aria-pressed='true'] {
  box-shadow: inset 0 0 0 1px var(--ink);
}
.profile-card {
  display: grid;
  grid-template-columns: minmax(0, 42fr) minmax(0, 58fr);
  gap: 1rem;
}
.strong-zone {
  grid-column: 1/-1;
}
.radar-zone + .strong-zone {
  grid-column: 2;
  padding-left: 1rem;
  border-left: 1px solid var(--hair);
}
.tag-list {
  margin-top: 0.65rem;
  justify-content: flex-start;
}
.trait {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  border-bottom: 1px solid var(--hair);
  padding: 0.75rem 0;
}
.trait > span {
  flex: none;
  width: 1.6rem;
  line-height: 1.6rem;
  text-align: center;
  background: var(--ink);
  color: var(--color-primary-content);
  border-radius: 0.42rem;
  font-weight: 700;
}
.trait > div {
  display: flex;
  flex: 1;
  align-items: baseline;
  gap: 0.1rem 0.55rem;
  flex-wrap: wrap;
}
.trait small,
.r-source {
  opacity: 0.74;
  font-size: 0.77rem;
}
.trait button {
  flex: none;
}
.extras {
  grid-column: 1/-1;
  min-width: 0;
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
@container analysis (max-width:49rem) {
  .analysis-grid {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 0.85rem;
  }
  .rating-overview {
    order: -2;
  }
  .pressure {
    order: -1;
  }
  .score-view {
    width: 100%;
    align-self: stretch;
  }
  .hotspots {
    grid-template-columns: repeat(auto-fit, minmax(min(7.4rem, 100%), 1fr));
  }
}
@container analysis (max-width:33rem) {
  .profile-card {
    display: block;
  }
  .radar-zone + .strong-zone {
    padding-left: 0;
    border-left: 0;
    margin-block: 1rem;
  }
  .rating-overview {
    grid-template-columns: 1fr;
    gap: 0.5rem;
  }
  .rating-main {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.35rem 0.6rem;
    padding: 0;
  }
  .rating-main strong {
    font-size: 2.25rem;
  }
  .rating-main div {
    width: 100%;
  }
  .rating-facts {
    border: 0;
    border-top: 1px solid var(--hair);
  }
  .rating-facts > div {
    padding: 0.45rem 0.48rem;
  }
  .axis-times span:nth-child(even) {
    display: none;
  }
  .hotspots {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.32rem;
  }
  .hotspots button {
    flex-direction: column;
    min-height: 2.75rem;
    font-size: 0.76rem;
    padding: 0.34rem 0.15rem;
  }
}
@container analysis (max-width:20rem) {
  .trait {
    flex-wrap: wrap;
  }
  .trait button {
    padding: 0.4rem;
  }
  .hotspots {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 6rem), 1fr));
  }
  .r-plot {
    margin-left: 2.2rem;
  }
  .y-axis {
    font-size: 0.62rem;
  }
}
</style>
