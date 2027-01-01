<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { locale, tr } from '../../i18n';
import { hourMatrix, shade } from './hours';
import { number } from './usageLabels';
import type { Hourly } from './creatorInsights';

const props = defineProps<{ first: string; hours: Hourly | null }>();
const board = ref<HTMLElement>();
const compact = ref(false),
  second = ref(false);
const active = ref(0);
const label = computed(
  () => new Intl.DateTimeFormat(locale.value, { weekday: 'short', timeZone: 'UTC' }),
);
const hour = (n: number) => String(n).padStart(2, '0') + ':00';
const weekday = (i: number) => label.value.format(Date.UTC(2024, 0, 1 + i));
const matrix = computed(() => (props.hours ? hourMatrix(props.first, props.hours) : []));
const rowIds = computed(() =>
  props.hours?.daily.length === 1
    ? [(new Date(props.first).getUTCDay() + 6) % 7]
    : matrix.value.map((_, i) => i),
);
const peak = computed(() => Math.max(...matrix.value.flat().map(Number), 0));
const chosen = computed(() => matrix.value.flat()[active.value]);
const start = computed(() => (compact.value && second.value ? 12 : 0));
const cells = computed(() =>
  Array.from({ length: compact.value ? 12 : 24 }, (_, i) => i + start.value),
);
const desc = (day: number, h: number, n: number | null) =>
  weekday(day) + ' ' + hour(h) + ' · ' + (n === null ? tr('暂无记录') : tr('{0} 次', number(n)));
let observer: ResizeObserver | undefined;
let resizeFrame = 0;
onMounted(() => {
  if (!board.value || !globalThis.ResizeObserver) return;
  // Changing the number of columns changes the observed height. Let WebKit
  // finish the current resize notification before updating the grid.
  compact.value = board.value.clientWidth < 540;
  observer = new ResizeObserver(([entry]) => {
    cancelAnimationFrame(resizeFrame);
    const narrow = entry.contentRect.width < 540;
    if (narrow !== compact.value)
      resizeFrame = requestAnimationFrame(() => {
        compact.value = narrow;
      });
  });
  observer.observe(board.value);
});
onBeforeUnmount(() => {
  observer?.disconnect();
  cancelAnimationFrame(resizeFrame);
});
watch(
  matrix,
  (v) => {
    const pos = v.flat().findIndex((n) => n === peak.value);
    active.value = pos < 0 ? (rowIds.value[0] ?? 0) * 24 : pos;
    second.value = active.value % 24 >= 12;
  },
  { immediate: true },
);
function move(i: number) {
  if (!rowIds.value.includes(Math.floor(i / 24))) return;
  active.value = i;
  second.value = i % 24 >= 12;
}
function swap(pm: boolean) {
  second.value = pm;
  move(Math.floor(active.value / 24) * 24 + (active.value % 12) + (pm ? 12 : 0));
}
function keys(e: KeyboardEvent) {
  const delta: Record<string, number> = {
    ArrowUp: -24,
    ArrowDown: 24,
    ArrowLeft: -1,
    ArrowRight: 1,
    Home: -(active.value % 24),
    End: 23 - (active.value % 24),
  };
  if (!Object.hasOwn(delta, e.key)) return;
  e.preventDefault();
  move(active.value + delta[e.key]);
  void nextTick(() => board.value?.querySelector<HTMLElement>('[tabindex="0"]')?.focus());
}
</script>
<template>
  <section class="hour-board" ref="board">
    <header>
      <h4>{{ tr('使用时段') }}</h4>
      <div v-if="hours && compact">
        <button type="button" :aria-pressed="!second" @click="swap(false)">00–11</button>
        <button type="button" :aria-pressed="second" @click="swap(true)">12–23</button>
      </div>
    </header>
    <p v-if="!hours">{{ tr('暂无分时数据') }}</p>
    <template v-else>
      <div
        class="matrix"
        role="grid"
        :aria-label="tr('使用时段') + ' · ' + tr('北京时间')"
        @keydown="keys"
      >
        <div v-for="i in rowIds" :key="i" role="row" class="heat-row">
          <div role="rowheader">{{ weekday(i) }}</div>
          <button
            v-for="h in cells"
            :key="h"
            type="button"
            role="gridcell"
            :tabindex="active === i * 24 + h ? 0 : -1"
            :aria-label="desc(i, h, matrix[i][h])"
            :aria-selected="active === i * 24 + h"
            :data-grade="shade(matrix[i][h], peak)"
            @focus="move(i * 24 + h)"
            @click="move(i * 24 + h)"
            @pointerenter="$event.pointerType === 'mouse' && move(i * 24 + h)"
          />
        </div>
        <div class="heat-row" role="presentation" aria-hidden="true">
          <span /><span v-for="h in cells" :key="h">{{ h % 3 === 0 || h === 23 ? h : '' }}</span>
        </div>
      </div>
      <footer>
        <output>{{ desc(Math.floor(active / 24), active % 24, chosen) }}</output>
        <span class="legend" :aria-label="tr('使用次数')"
          >0 <i v-for="n in 5" :key="n" :data-grade="n" /> {{ number(peak) }}</span
        >
      </footer>
    </template>
  </section>
</template>
<style scoped>
.hour-board {
  min-width: 0;
}
header,
footer,
header > div,
.legend {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
h4 {
  font-size: 1.0625rem;
  font-weight: 600;
}
header > div {
  gap: 0;
  border-radius: 8px;
  background: var(--surface-raised);
  padding: 2px;
}
header button {
  font-size: 0.75rem;
  padding: 8px;
  border-radius: 6px;
}
header button[aria-pressed='true'] {
  background: var(--color-primary);
  color: var(--color-primary-content);
}
.matrix,
footer {
  margin-top: 16px;
  font-size: 0.75rem;
  color: var(--text-muted);
}
.heat-row {
  display: grid;
  grid-template-columns: 3.7em;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  gap: 3px;
  align-items: center;
  margin-bottom: 3px;
  text-align: center;
}
.heat-row > [role='rowheader'] {
  text-align: left;
}
[data-grade] {
  background: color-mix(in srgb, var(--color-primary) var(--level, 0%), var(--surface-raised));
  border-radius: 3px;
}
[data-grade='1'] {
  --level: 18%;
}
[data-grade='2'] {
  --level: 34%;
}
[data-grade='3'] {
  --level: 54%;
}
[data-grade='4'] {
  --level: 74%;
}
[data-grade='5'] {
  --level: 100%;
}
[data-grade='-1'] {
  background: repeating-linear-gradient(135deg, transparent 0 3px, var(--surface-border) 3px 4px);
}
.heat-row button {
  width: 100%;
  height: clamp(18px, 1.6cqi, 26px);
}
.heat-row:first-child:nth-last-child(2) button {
  height: 40px;
}
.heat-row button[aria-selected='true'] {
  outline: 1.5px solid var(--color-base-content);
  outline-offset: 1px;
}
output {
  color: var(--color-base-content);
  font-weight: 500;
  font-size: 0.8125rem;
}
.legend {
  gap: 4px;
}
.legend i {
  display: inline-block;
  width: 12px;
  height: 12px;
}
@media (pointer: coarse) {
  .heat-row button {
    height: 24px;
  }
}
@media (forced-colors: active) {
  [data-grade] {
    outline: 1px solid ButtonText;
  }
}
</style>
