<script setup lang="ts">
import AppIcon from '../../../components/AppIcon.vue';
import { tr } from '../../../i18n';
import type { ReplayAnalysis } from './analysis';
import { colors, labels } from './judgments';
import { formatTime } from './transport';

const props = defineProps<{
  analysis: ReplayAnalysis;
  combo: number;
  a?: number;
  b?: number;
}>();
const emit = defineEmits<{
  jump: [time: number];
  practice: [start: number, end: number];
  clear: [];
}>();
const { timing, rows, practice } = props.analysis;
const order = [1, 2, 3, 0] as const;
const bands = ['<−50', '−50…−31', '−30…−11', '±10', '11…30', '31…50', '>50'];
const active = (p: ReplayAnalysis['practice'][number]) => props.a === p.from && props.b === p.to;
</script>
<template>
  <section class="rp-detail">
    <article v-if="practice.length" class="rp-practice">
      <header>
        <h2>{{ tr('练习片段') }}</h2>
        <span>{{ tr('按 GOOD + MISS 排序，点击循环复盘') }}</span>
      </header>
      <div class="rp-phrases">
        <button
          type="button"
          v-for="p in practice"
          :key="p.start"
          :aria-pressed="active(p)"
          @click="active(p) ? emit('clear') : emit('practice', p.from, p.to)"
        >
          <time>{{ formatTime(p.start) }} – {{ formatTime(p.end) }}</time>
          <span class="rp-loop-label"
            ><AppIcon name="refresh" :size="16" />{{
              active(p) ? tr('停止循环') : tr('循环复盘')
            }}</span
          >
          <span class="rp-errors">
            <span v-for="index in [0, 3, 2]" :key="index" :style="{ color: colors[index] }"
              >{{ labels[index] }} <b>{{ p.counts[index] }}</b></span
            >
          </span>
        </button>
      </div>
    </article>
    <article class="rp-kinds">
      <header>
        <h2>{{ tr('键型表现') }}</h2>
        <span
          >MAX COMBO <b>{{ combo }}</b></span
        >
      </header>
      <div class="rp-row rp-names">
        <span>{{ tr('键型') }}</span>
        <span v-for="i in order" :key="i" :style="{ color: colors[i] }">{{ labels[i] }}</span>
      </div>
      <button
        v-for="row in rows"
        type="button"
        class="rp-row"
        :key="row.kind"
        :disabled="!row.worst"
        @click="row.worst && emit('jump', row.worst.time)"
      >
        <span class="rp-type"
          ><AppIcon v-if="row.worst" name="play" :size="14" />{{ tr(row.kind) }}
          <small>{{ row.total }}</small></span
        >
        <span class="rp-ratio">
          {{ ((row.counts[1] * 100) / row.total).toFixed(1) }}%
          <span aria-hidden="true"
            ><i
              v-for="i in order"
              :key="i"
              :style="{ background: colors[i], flexGrow: row.counts[i] }"
          /></span>
        </span>
        <span
          v-for="i in [2, 3, 0]"
          :key="i"
          :style="{ color: row.counts[i] ? colors[i] : undefined }"
          >{{ row.counts[i] }}</span
        >
      </button>
      <p v-if="practice.length">{{ tr('点选键型，跳至该类最严重的失误。') }}</p>
    </article>
    <article class="rp-distribution">
      <header>
        <h2>{{ tr('偏差分布') }}</h2>
        <span v-if="timing">{{ tr('{0} 次命中', timing.total) }}</span>
      </header>
      <template v-if="timing">
        <dl>
          <div>
            <dt>{{ tr('中位偏差') }}</dt>
            <dd>{{ timing.median > 0 ? '+' : '' }}{{ timing.median }} <small>ms</small></dd>
          </div>
          <div>
            <dt>±10 ms</dt>
            <dd>{{ ((100 * timing.bins[3]) / timing.total).toFixed(1) }}%</dd>
          </div>
          <div>
            <dt>{{ tr('绝对偏差') }} P90</dt>
            <dd>{{ timing.p90 }} <small>ms</small></dd>
          </div>
        </dl>
        <div class="rp-bins">
          <div v-for="(n, i) in timing.bins" :key="i" :title="bands[i] + ' ms · ' + n">
            <b>{{ n }}</b
            ><i :style="{ height: (n ? Math.max(2, (76 * n) / timing.peak) : 0) + 'px' }" /><small
              >{{ bands[i] }} ms</small
            >
          </div>
        </div>
        <div class="rp-ticks" aria-hidden="true">
          <span v-for="edge in [-50, -30, -10, 10, 30, 50]" :key="edge"
            >{{ edge > 0 ? '+' : '' }}{{ edge }}</span
          >
        </div>
        <p>{{ tr('单位 ms · 左早右晚，不含 MISS 和隐藏中继。') }}</p>
      </template>
      <p v-else>{{ tr('没有可用的命中偏差') }}</p>
    </article>
  </section>
</template>
<style scoped>
.rp-detail {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(390px, 1fr);
  gap: clamp(12px, 0.91vw, 18px);
  margin-top: clamp(12px, 0.91vw, 18px);
}
article {
  background: #1c1c2d;
  border-radius: 16px;
  padding: clamp(16px, 1.32vw, 24px);
  min-width: 0;
  container-type: inline-size;
}
header,
.rp-type,
.rp-errors,
.rp-loop-label,
dl {
  display: flex;
  align-items: center;
}
header {
  gap: 0.4em 1em;
  justify-content: space-between;
  flex-wrap: wrap;
  margin-bottom: 0.9em;
}
h2 {
  font-size: 1.2em;
  line-height: 1.3;
  margin: 0;
}
header span,
p,
dt,
small {
  font-size: 0.8em;
  color: var(--rp-faint);
}
header b {
  color: var(--rp-accent);
  font-size: 1.16em;
}
p {
  margin: 0.9em 0 0;
}
.rp-practice {
  grid-column: 1 / -1;
}
.rp-phrases {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 17em), 1fr));
  gap: 0.68em;
}
.rp-phrases button {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  text-align: left;
  gap: 0.48em;
  padding: 0.88em 1em;
  border-radius: 12px;
  background: #2a293e;
  border: 1px solid transparent;
}
.rp-phrases button:hover,
.rp-phrases button[aria-pressed='true'] {
  background: #393251;
  border-color: var(--rp-accent);
}
time {
  font-size: 1.13em;
  font-weight: 700;
  white-space: nowrap;
}
.rp-loop-label {
  gap: 0.35em;
  justify-content: flex-end;
  color: #d5baff;
  font-size: 0.85em;
}
.rp-loop-label svg {
  flex-shrink: 0;
}
.rp-errors {
  grid-column: 1/-1;
  gap: 1.5em;
  font-size: 0.8em;
  font-weight: 600;
}
.rp-errors b {
  font-size: 1.15em;
}
.rp-row {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) 1.48fr repeat(3, 0.86fr);
  align-items: center;
  width: 100%;
  padding: 0.58em 0.45em;
  text-align: right;
  font-size: 0.9em;
  line-height: 1.3;
  color: var(--rp-faint);
  min-height: 44px;
}
.rp-row span:first-child {
  text-align: left;
}
.rp-names {
  font-weight: 650;
  min-height: 0;
}
.rp-names span:not(:first-child) {
  font-size: 0.87em;
}
.rp-names span:nth-child(2) {
  text-align: center;
}
button.rp-row {
  border-top: 1px solid #ffffff13;
}
button.rp-row:hover:not(:disabled) {
  background: #312f49;
}
.rp-kinds .rp-row:disabled {
  opacity: 1;
  cursor: default;
}
.rp-type {
  text-align: left;
  gap: 0.35em;
  color: #edeaff;
  flex-wrap: wrap;
  overflow-wrap: anywhere;
  font-weight: 600;
}
.rp-type svg {
  color: var(--rp-accent);
  fill: currentColor;
}
.rp-type small {
  font-weight: 400;
}
.rp-ratio {
  text-align: center;
  color: #faf8ff;
}
.rp-ratio > span {
  margin: 0.25em 6% 0;
  display: flex;
  height: 5px;
  border-radius: 5px;
  overflow: hidden;
}

dl {
  margin: 1.3em 0;
  text-align: center;
}
dl div {
  flex: 1;
  padding: 0 0.2em;
}
dl div + div {
  border-left: 1px solid #ffffff1c;
}
dd {
  margin: 0.18em 0 0;
  font-size: 1.34em;
  font-weight: 730;
}
dd small {
  font-size: 0.62em;
  font-weight: 500;
}
.rp-bins {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  align-items: end;
  margin-top: 1.5em;
  text-align: center;
  font-size: 0.85em;
}
.rp-bins i {
  display: block;
  background: #77dfef;
  margin: 0.4em auto 0;
  width: 65%;
  max-width: 44px;
  border-radius: 4px 4px 0 0;
}
.rp-bins div:nth-child(4) i {
  background: var(--rp-accent);
}
.rp-bins div:nth-child(n + 5) i {
  background: #ffd587;
}
.rp-bins small {
  position: absolute;
  height: 1px;
  width: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
.rp-ticks {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  border-top: 1px solid #ffffff38;
  padding-inline: calc(100% / 14);
  font-size: clamp(11px, 3cqw, 15px);
  color: #d1cbdf;
  text-align: center;
}
.rp-ticks span:before {
  content: '';
  display: block;
  margin: 0 auto 0.25em;
  width: 1px;
  height: 0.45em;
  background: #ffffff38;
}
@media (max-width: 930px) {
  .rp-detail {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 520px) {
  article {
    padding: 14px;
  }
}
@container (max-width:440px) {
  .rp-row {
    padding-inline: 0;
    font-size: 0.86em;
  }
  .rp-type {
    gap: 0.1em 0.3em;
  }
  .rp-type svg {
    width: 11px;
  }
  .rp-type small {
    width: 100%;
  }
  .rp-names span:not(:first-child) {
    font-size: clamp(9px, 3cqw, 11px);
  }
  dd {
    font-size: 1.18em;
  }
}
@container (max-width:345px) {
  .rp-phrases button {
    padding: 0.8em;
  }
  .rp-errors {
    gap: 0.8em;
  }
}
</style>
