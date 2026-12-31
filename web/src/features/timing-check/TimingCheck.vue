<script setup lang="ts">
import UiCheckbox from '../../components/UiCheckbox.vue';
import UiProgress from '../../components/UiProgress.vue';
import { computed, inject, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { routerKey } from 'vue-router';
import { tr } from '../../i18n';
import AppIcon from '../../components/AppIcon.vue';
import type { Chart } from '../tools/engine/timing';
import type { TimingSource } from './check';
import { needsReview, reviewDistance, type Alignment } from './report';
import { prepareTiming, rememberTiming } from './cache';
import { openForTiming } from './handoff';

const props = defineProps<{
  archive?: File;
  chart?: Chart;
  audio?: File | AudioBuffer | null;
  chartId?: number;
  revision?: number;
  guard?: boolean;
  edit?: 'file' | 'editor';
}>();
const emit = defineEmits<{ edit: [] }>();
const router = inject(routerKey, null);
const source = computed<TimingSource | undefined>(() => {
  if (props.archive) return { archive: props.archive };
  if (props.chartId) return { chartId: props.chartId, revision: props.revision };
  if (props.chart && props.audio) return { chart: props.chart, audio: props.audio };
});
const outcome = shallowRef<Alignment>();
const cached = ref(false);
const progress = ref(0),
  failed = ref(false),
  busy = ref(false),
  ack = ref(false),
  failedOpen = ref(false);
const warning = computed(() => outcome.value && needsReview(outcome.value));
const blocked = computed(() => !!props.guard && (busy.value || (!!warning.value && !ack.value)));
defineExpose({ blocked });
let job: AbortController | undefined;
function cancel() {
  job?.abort();
  job = undefined;
  busy.value = false;
}
watch(
  source,
  (value) => {
    cancel();
    outcome.value = undefined;
    failed.value = ack.value = failedOpen.value = false;
    cached.value = false;
    if (value) void run(props.guard ? 'auto' : 'probe');
  },
  { immediate: true, flush: 'sync' },
);
onBeforeUnmount(cancel);

async function run(mode: 'auto' | 'probe' | 'force' = 'auto') {
  const input = source.value;
  if (!input || busy.value) return;
  cancel();
  failed.value = false;
  const probe = mode === 'probe';
  if ('archive' in input && input.archive.size < 22) {
    failed.value = !probe;
    return;
  }
  const request = new AbortController();
  job = request;
  const timeout = setTimeout(() => request.abort(), probe ? 7000 : 90000);
  progress.value = 0;
  busy.value = !probe;
  try {
    const prepared = await prepareTiming(input, request.signal, probe, mode === 'force');
    request.signal.throwIfAborted();
    if (prepared.hit) {
      outcome.value = prepared.hit;
      cached.value = true;
      return;
    }
    if (probe) return;
    if (typeof Worker === 'undefined') throw Error();
    const { runTimingCheck } = await import('./check');
    request.signal.throwIfAborted();
    const result = await runTimingCheck(prepared.source, request.signal, (p) => {
      if (job === request) progress.value = Math.round(p * 100);
    });
    request.signal.throwIfAborted();
    if (job === request) {
      rememberTiming(prepared.key, result);
      outcome.value = result;
      cached.value = false;
      ack.value = false;
    }
  } catch {
    if (job === request && !probe) failed.value = true;
  } finally {
    clearTimeout(timeout);
    if (job === request) cancel();
  }
}
const clock = (ms: number) => {
  const s = Math.floor(Math.abs(ms) / 1000);
  return (ms < 0 ? '−' : '') + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};
const signed = (ms: number) => (ms > 0 ? '+' : '') + ms + ' ms';
async function open() {
  if (props.edit === 'editor') emit('edit');
  else if (props.archive && router)
    failedOpen.value = !(await openForTiming(router, props.archive));
}
const detail = computed(() => {
  const result = outcome.value;
  if (!result) return '';
  const { offsetMs, endMs } = result;
  switch (result.status) {
    case 'aligned':
      return tr('未发现明显的踩音偏差。');
    case 'reference':
      return tr('起音与音符相差约 {0} ms，仅凭这一点无法判断整谱偏移。', Math.abs(offsetMs));
    case 'uncertain':
      return tr('有效起音不足或规律不明显，请试听确认。');
    case 'outside':
      return tr('多处音符在音频范围外，请检查歌曲版本和前置空白。');
    case 'drift':
      return tr('偏差从 {0} ms 变化到 {1} ms，请检查 BPM 和变速点。', offsetMs, endMs!);
    case 'offset':
      return offsetMs > 0
        ? tr('音符比起音晚约 {0} ms。', offsetMs)
        : tr('音符比起音早约 {0} ms。', -offsetMs);
  }
});
</script>
<template>
  <div v-if="source" class="beat-check" :class="{ warning }" :aria-busy="busy">
    <div class="beat-line">
      <AppIcon name="waveform" :size="19" />
      <strong>{{ warning ? tr('检测到踩音偏差') : tr('踩音检查') }}</strong>
      <small v-if="cached && !busy">{{ tr('已缓存') }}</small>
      <button v-if="!busy" type="button" @click="run(outcome ? 'force' : 'auto')">
        {{ failed ? tr('重试') : outcome ? tr('重新检查') : tr('检查踩音') }}
      </button>
      <span v-if="busy">{{ progress }}%</span>
    </div>
    <div role="status" class="beat-status">
      <template v-if="busy">{{ tr('正在比对音符与音频起音…') }}</template>
      <template v-else-if="failed && !outcome">{{
        tr('未能读取谱面或音频，请手动检查。')
      }}</template>
      <template v-else-if="outcome">
        <small v-if="failed">{{ tr('重新检查失败，仍显示上次结果。') }}</small>
        {{ detail }}
        <small
          v-if="outcome.tested && outcome.status !== 'uncertain' && outcome.status !== 'reference'"
        >
          {{
            tr('当前对齐 {0}/{1} 个采样点（±28 ms），仅供参考。', outcome.matched, outcome.tested)
          }}
        </small>
      </template>
      <template v-else>{{
        chartId ? tr('按需读取当前版本音频，在浏览器内检查。') : tr('在浏览器内检查，不上传音频。')
      }}</template>
    </div>
    <details v-if="outcome && !busy && outcome.segments" class="beat-more">
      <summary>
        {{ tr('检查详情') }} · {{ tr('起音 {0} 个', outcome.attacks ?? 0) }} ·
        {{ tr('越界 {0} 个', outcome.outside ?? 0) }}
      </summary>
      <p v-if="outcome.status === 'reference'">
        {{ tr('当前对齐 {0}/{1} 个采样点（±28 ms），仅供参考。', outcome.matched, outcome.tested) }}
      </p>
      <p v-else-if="outcome.status === 'offset'">
        {{
          outcome.offsetMs > 0
            ? tr('建议将音符提前 {0} ms。', outcome.offsetMs)
            : tr('建议将音符推迟 {0} ms。', -outcome.offsetMs)
        }}
        {{ tr('预计对齐 {0}/{1} 个采样点。', outcome.corrected, outcome.tested) }}
      </p>
      <template v-if="outcome.segments.length">
        <div class="beat-row beat-columns">
          <span>{{ tr('音频时间') }}</span
          ><span>{{ tr('对齐率') }}</span
          ><span>{{ tr('音符偏差') }}</span>
        </div>
        <div v-for="segment in outcome.segments" :key="segment.start" class="beat-row">
          <span>{{ clock(segment.start) }}–{{ clock(segment.end) }}</span>
          <span class="beat-ratio"
            ><i aria-hidden="true"
              ><i :style="{ width: (100 * segment.matched) / segment.tested + '%' }" /></i
            >{{ Math.round((100 * segment.matched) / segment.tested) }}%</span
          >
          <span
            :class="{
              large: warning && segment.reliable && Math.abs(segment.offsetMs) >= reviewDistance,
            }"
            >{{ segment.reliable ? signed(segment.offsetMs) : '—' }}</span
          >
        </div>
        <small>{{ tr('正值表示音符晚，负值表示早；— 表示证据不足。分段按采样点等分。') }}</small>
      </template>
      <small>{{ tr('同一时刻的音符只计一次。仅在本机缓存检查结果 14 天。') }}</small>
    </details>
    <UiProgress v-if="busy" :value="progress" :label="tr('踩音检查')" />
    <label v-if="guard && warning" class="beat-confirm">
      <UiCheckbox v-model="ack" :label="tr('我已知悉踩音偏差，或认为检测有误，继续上传。')" />
      <span>{{ tr('我已知悉踩音偏差，或认为检测有误，继续上传。') }}</span>
    </label>
    <button
      v-if="edit && (warning || failed || outcome?.status === 'uncertain')"
      type="button"
      @click="open"
    >
      <AppIcon name="edit" :size="16" />{{ tr('去在线制谱器踩音') }}
    </button>
    <small v-if="failedOpen" role="alert">{{ tr('打开失败，请在制谱器里手动导入 ZIP。') }}</small>
  </div>
</template>
<style scoped>
.beat-check {
  --ink: var(--color-primary, currentColor);
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.4rem;
  margin: 0.7rem 0;
  padding: 0.8rem 1rem;
  text-align: left;
  border-radius: 1rem;
  border: 1px solid color-mix(in srgb, var(--ink) 24%, transparent);
  background: color-mix(in srgb, var(--ink) 7%, transparent);
  color: inherit;
  font-size: 0.87rem;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.beat-check.warning {
  --ink: var(--color-error, #d46747);
}
.beat-line {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  flex-wrap: wrap;
}
.beat-line svg,
.beat-line > span {
  color: var(--ink);
}
.beat-line strong {
  flex: 1;
  min-width: 6em;
  font-weight: 700;
}
.beat-status {
  opacity: 0.9;
}
.beat-check small {
  display: block;
  font-size: 0.8rem;
  opacity: 0.82;
}
.beat-more {
  border-top: 1px solid color-mix(in srgb, var(--ink) 18%, transparent);
  padding-top: 0.35rem;
  container-type: inline-size;
}
.beat-more summary {
  cursor: pointer;
  font-size: 0.81rem;
  font-weight: 600;
  line-height: 1.75;
  padding: 0.3rem 0;
}
.beat-more p,
.beat-more small {
  margin: 0.4rem 0;
}
.beat-row {
  display: grid;
  grid-template-columns: 1.1fr 1fr minmax(3.8rem, 0.7fr);
  gap: 0.45rem;
  align-items: center;
  padding: 0.25rem 0;
  font-variant-numeric: tabular-nums;
  font-size: 0.8rem;
}
.beat-columns {
  opacity: 0.75;
  font-size: 0.76rem;
}
.beat-row > span:last-child {
  text-align: right;
}
.beat-ratio {
  display: flex;
  align-items: center;
  gap: 0.45rem;
}
.beat-ratio i {
  display: block;
  border-radius: 0.5rem;
}
.beat-ratio > i {
  flex: 1;
  overflow: hidden;
  background: color-mix(in srgb, currentColor 12%, transparent);
}
.beat-ratio > i > i {
  height: 0.32rem;
  background: var(--color-primary);
}
.beat-row .large {
  color: var(--ink);
  font-weight: 700;
}
@container (max-width:285px) {
  .beat-ratio > i {
    display: none;
  }
  .beat-row {
    grid-template-columns: 1.35fr 0.8fr 1fr;
    font-size: 0.72rem;
  }
}
.beat-check progress {
  width: 100%;
  height: 0.35rem;
  accent-color: var(--ink);
}
.beat-check button {
  display: inline-flex;
  align-items: center;
  justify-self: start;
  gap: 0.4rem;
  min-height: 2.25rem;
  cursor: pointer;
  padding: 0.4rem 0.8rem;
  font: inherit;
  font-weight: 650;
  color: inherit;
  background: color-mix(in srgb, var(--ink) 14%, transparent);
  border: 0;
  border-radius: 1rem;
}
.beat-check button:hover {
  background: color-mix(in srgb, var(--ink) 24%, transparent);
}
.beat-check .beat-confirm {
  display: flex;
  align-items: flex-start;
  gap: 0.55rem;
  cursor: pointer;
  font-weight: 600;
  color: inherit;
  padding: 0.45rem 0;
  margin: 0;
}
.beat-confirm input[type='checkbox'] {
  appearance: auto;
  display: block;
  flex: none;
  width: 1.1rem;
  height: 1.1rem;
  min-height: 0;
  padding: 0;
  margin: 0.12rem 0 0;
  accent-color: var(--color-primary);
}
</style>
