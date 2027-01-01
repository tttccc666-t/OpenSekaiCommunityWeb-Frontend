<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue';
import { locale, tr } from '../../i18n';
import type { Usage } from './usage';
import { scaleFor, seriesPaths } from './series';

const props = defineProps<{ data: Usage }>();
const metric = ref<'uses' | 'users'>('uses');
const focus = ref<number>();
const id = 'chart-' + useId();
const hours = computed(() => (props.data.daily.length === 1 ? props.data.creator?.hours : null));
const title = computed(() => (hours.value ? tr('分时趋势') : tr('每日趋势')));
const label = computed(() => (metric.value === 'uses' ? tr('使用次数') : tr('登录人数')));
const current = computed(
  () => hours.value?.daily[0] ?? props.data.daily.map((d) => d[metric.value]),
);
const previous = computed(() => {
  if (hours.value)
    return hours.value.previous?.some((v) => v !== null) ? hours.value.previous : null;
  return props.data.creator?.previous?.daily.map((d) => d[metric.value]) ?? null;
});
const top = computed(() =>
  scaleFor(Math.max(...current.value.map(Number), ...(previous.value ?? []).map(Number))),
);
const graphs = computed(() =>
  [previous.value ?? [], current.value].map((v) => seriesPaths(v, top.value, 1000, 176)),
);
const axis = computed(
  () =>
    new Intl.NumberFormat(locale.value, {
      notation: top.value >= 10000 ? 'compact' : 'standard',
      maximumFractionDigits: 1,
    }),
);
const time = (idx: number) =>
  hours.value
    ? String(idx).padStart(2, '0') + ':00'
    : props.data.daily[idx].day.slice(5).replace('-', '/');
const last = computed(() => current.value.length - 1);
const ticks = computed(() => {
  const steps = Math.min(6, last.value);
  return Array.from({ length: steps + 1 }, (_, i) =>
    steps ? Math.round((i * last.value) / steps) : 0,
  );
});
const position = (idx: number) => (last.value ? (idx / last.value) * 100 : 50);
const value = (v: number | null | undefined) => v?.toLocaleString() ?? '—';
const hint = computed(() => {
  const i = focus.value;
  return i == null
    ? null
    : {
        time: time(i),
        comparison: props.data.creator?.previous?.daily[i]?.day.slice(5).replace('-', '/'),
        point: current.value[i],
        before: previous.value?.[i],
        x: position(i),
      };
});
function point(event: PointerEvent) {
  const r = (event.currentTarget as HTMLElement).getBoundingClientRect();
  if (r.width)
    focus.value = Math.max(
      0,
      Math.min(last.value, Math.round(((event.clientX - r.left) / r.width) * last.value)),
    );
}
function key(event: KeyboardEvent) {
  const i = focus.value ?? hours.value?.through ?? last.value;
  switch (event.key) {
    case 'ArrowLeft':
    case 'ArrowDown':
      focus.value = Math.max(0, i - 1);
      break;
    case 'ArrowRight':
    case 'ArrowUp':
      focus.value = Math.min(i + 1, last.value);
      break;
    case 'Home':
      focus.value = 0;
      break;
    case 'End':
      focus.value = last.value;
      break;
    case 'Escape':
      focus.value = undefined;
      break;
    default:
      return;
  }
  event.preventDefault();
}
watch(
  () => props.data,
  () => {
    focus.value = undefined;
    if (hours.value) metric.value = 'uses';
  },
);
</script>

<template>
  <section class="daily-trend">
    <header>
      <h4>{{ title }}</h4>
      <div v-if="!hours" class="switch">
        <button type="button" :aria-pressed="metric === 'uses'" @click="metric = 'uses'">
          {{ tr('使用次数') }}
        </button>
        <button type="button" :aria-pressed="metric === 'users'" @click="metric = 'users'">
          {{ tr('登录人数') }}
        </button>
      </div>
      <span v-else>{{ tr('使用次数') }} · {{ tr('北京时间') }}</span>
    </header>
    <div class="chart">
      <div
        class="usage-curve"
        role="slider"
        tabindex="0"
        :aria-label="title + ' · ' + label"
        :aria-valuemin="0"
        :aria-valuemax="last"
        :aria-valuenow="focus ?? hours?.through ?? last"
        :aria-valuetext="
          hint
            ? hint.time +
              ' · ' +
              tr('本期') +
              ' ' +
              value(hint.point) +
              (previous ? ' · ' + tr('上期') + ' ' + value(hint.before) : '')
            : time(hours?.through ?? last) + ' ' + value(current[hours?.through ?? last])
        "
        @keydown="key"
        @focus="focus ??= hours?.through ?? last"
        @blur="focus = undefined"
        @pointerdown="point"
        @pointermove="point"
        @pointerleave="$event.pointerType === 'mouse' && (focus = undefined)"
      >
        <div
          v-for="(_, i) in 5"
          :key="i"
          class="gridline"
          :style="{ bottom: i * 25 + '%' }"
          aria-hidden="true"
        >
          <span>{{ axis.format((i * top) / 4) }}</span>
        </div>
        <svg viewBox="0 0 1000 176" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient :id="id" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="currentColor" stop-opacity=".16" />
              <stop offset="100%" stop-color="currentColor" stop-opacity=".01" />
            </linearGradient>
          </defs>
          <template v-for="(graph, i) in graphs" :key="i">
            <g v-for="part in graph" :key="part.x" :class="i ? 'current' : 'prior'">
              <template v-if="!part.single">
                <path v-if="i" :d="part.area" :fill="'url(#' + id + ')'" />
                <path
                  :d="part.line"
                  vector-effect="non-scaling-stroke"
                  stroke="currentColor"
                  fill="none"
                />
              </template>
            </g>
          </template>
        </svg>
        <template v-for="(graph, i) in graphs" :key="i">
          <template v-for="part in graph" :key="part.x">
            <i
              v-if="part.single"
              aria-hidden="true"
              :class="['point', { muted: !i }]"
              :style="{ left: part.x / 10 + '%', top: part.y / 1.76 + '%' }"
            />
          </template>
        </template>
        <span
          v-for="i in ticks"
          :key="i"
          class="x"
          :style="{ left: position(i) + '%' }"
          aria-hidden="true"
          >{{ time(i) }}</span
        >
        <div v-if="hint" class="cross" :style="{ left: hint.x + '%' }" aria-hidden="true">
          <i
            v-if="hint.point != null"
            class="point"
            :style="{ bottom: (100 * hint.point) / top + '%' }"
          />
        </div>
        <div
          v-if="hint"
          class="readout"
          :class="{ flip: hint.x > 50 }"
          :style="{ '--at': hint.x + '%' }"
          aria-hidden="true"
        >
          <b>{{ hint.time }}</b>
          <div>
            <i /> {{ label }} <strong>{{ value(hint.point) }}</strong>
          </div>
          <div v-if="previous">
            <i class="dash" /> {{ hours ? tr('昨天') : hint.comparison }}
            <strong>{{ value(hint.before) }}</strong>
          </div>
        </div>
      </div>
    </div>
    <div class="legend">
      <span><i />{{ hours ? tr('今天') : tr('本期') }}</span>
      <span v-if="previous"><i class="dash" />{{ hours ? tr('昨天') : tr('上期') }}</span>
    </div>
  </section>
</template>
<style scoped>
.daily-trend {
  min-width: 0;
  margin-bottom: 16px;
}
header,
.legend,
.legend span,
.switch,
.readout div {
  display: flex;
  align-items: center;
  gap: 8px;
}
header {
  justify-content: space-between;
  flex-wrap: wrap;
}
header span,
.chart,
.legend {
  font-size: 0.75rem;
  color: var(--text-muted);
}
h4 {
  font-weight: 600;
  font-size: 1.0625rem;
}
.switch {
  padding: 3px;
  gap: 0;
  background: var(--surface-raised);
  border-radius: 9px;
}
.switch button {
  font-size: 0.8125rem;
  font-weight: 500;
  padding: 4px 12px;
  min-height: 30px;
  border-radius: 7px;
}
.switch button[aria-pressed='true'] {
  color: var(--color-primary-content);
  background: var(--color-primary);
}
.switch button:not([aria-pressed='true']):hover {
  background: var(--surface-border);
}
.chart {
  padding: 24px 24px 32px 3.75em;
}
.usage-curve {
  position: relative;
  height: clamp(136px, 14cqi, 192px);
  touch-action: pan-y;
  cursor: crosshair;
  isolation: isolate;
}
.usage-curve:focus-visible {
  outline: 1px solid var(--color-primary);
  outline-offset: 6px;
}
svg,
.cross {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: visible;
}
svg {
  width: 100%;
  height: 100%;
  color: var(--color-primary);
}
.gridline {
  position: absolute;
  inset-inline: 0;
  border-top: 1px dashed var(--surface-border);
  pointer-events: none;
}
.gridline:first-child {
  border-top-style: solid;
  border-color: var(--field-line);
}
.gridline span,
.x {
  position: absolute;
  white-space: nowrap;
}
.gridline span {
  inset-inline-end: calc(100% + 8px);
  transform: translateY(-50%);
}
.x {
  top: calc(100% + 8px);
  transform: translateX(-50%);
}
.current {
  stroke-width: 2;
}
.prior {
  stroke-dasharray: 5 5;
  stroke-width: 1.35;
  color: var(--text-muted);
}
.cross {
  width: 1px;
  background: var(--text-muted);
}
.point {
  position: absolute;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--color-primary);
  border: 2px solid var(--color-base-100);
  transform: translate(-50%, 50%);
}
.usage-curve > .point {
  transform: translate(-50%, -50%);
}
.muted {
  background: var(--text-muted);
}
.readout {
  position: absolute;
  top: 8px;
  pointer-events: none;
  left: min(calc(100% - 11rem), var(--at) + 16px);
  width: min(11rem, 100%);
  color: var(--color-base-content);
  background: var(--color-base-100);
  border-radius: 10px;
  box-shadow:
    0 3px 18px #0002,
    0 0 0 1px var(--surface-border);
  padding: 8px 16px;
  font-size: 0.8125rem;
  overflow-wrap: anywhere;
}
.readout.flip {
  left: auto;
  right: min(calc(100% - 11rem), 100% - var(--at) + 16px);
}
.readout strong {
  margin-left: auto;
  font-weight: 600;
}
.legend {
  justify-content: center;
  gap: 24px;
}
.legend i,
.readout i {
  width: 24px;
  border-top: 2px solid var(--color-primary);
  flex: none;
}
i.dash {
  border-top: 1.5px dashed var(--text-muted);
}
@container usage (width<660px) {
  .daily-trend {
    margin: 0;
  }
  .chart {
    padding: 16px 16px 32px 3.5em;
    font-size: 0.6875rem;
  }
  .usage-curve {
    height: 104px;
  }
  .switch button {
    padding: 4px 8px;
    min-height: 34px;
  }
  .readout {
    padding: 8px;
    font-size: 0.75rem;
    width: min(9rem, 100%);
    left: clamp(0px, var(--at) + 8px, 100% - 9rem);
  }
  .readout.flip {
    right: clamp(0px, 100% - var(--at) + 8px, 100% - 9rem);
  }
  .legend {
    gap: 16px;
  }
  .x:nth-of-type(even):not(:last-of-type) {
    display: none;
  }
}
@media (pointer: coarse) {
  .switch button {
    min-height: 40px;
  }
}
</style>
