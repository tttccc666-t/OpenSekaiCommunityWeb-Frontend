<script setup lang="ts">
import UiCheckbox from '../../components/UiCheckbox.vue';
import UiProgress from '../../components/UiProgress.vue';
import { computed, inject, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { routerKey } from 'vue-router';
import { tr } from '../../i18n';
import AppIcon from '../../components/AppIcon.vue';
import type { Chart } from '../tools/engine/timing';
import type { TimingSource } from './check';
import type { Alignment } from './alignment';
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
const progress = ref(0),
  failed = ref(false),
  busy = ref(false),
  ack = ref(false),
  failedOpen = ref(false);
const warning = computed(
  () => outcome.value && ['offset', 'drift', 'outside'].includes(outcome.value.status),
);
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
    if (props.guard && value) void run();
  },
  { immediate: true, flush: 'sync' },
);
onBeforeUnmount(cancel);

async function run() {
  const input = source.value;
  if (!input || busy.value || outcome.value) return;
  failed.value = false;
  if (typeof Worker === 'undefined' || ('archive' in input && input.archive.size < 22)) {
    failed.value = true;
    return;
  }
  const request = new AbortController();
  job = request;
  const timeout = setTimeout(() => request.abort(), 90000);
  progress.value = 0;
  busy.value = true;
  try {
    const { runTimingCheck } = await import('./check');
    request.signal.throwIfAborted();
    const result = await runTimingCheck(input, request.signal, (p) => {
      if (job === request) progress.value = Math.round(p * 100);
    });
    if (job === request) outcome.value = result;
  } catch {
    if (job === request) failed.value = true;
  } finally {
    clearTimeout(timeout);
    if (job === request) cancel();
  }
}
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
      <button v-if="!outcome && !busy" type="button" @click="run">
        {{ failed ? tr('重试') : tr('检查踩音') }}
      </button>
      <span v-if="busy">{{ progress }}%</span>
    </div>
    <div role="status" class="beat-status">
      <template v-if="busy">{{ tr('正在比对音符与音频起音…') }}</template>
      <template v-else-if="failed">{{ tr('未能读取谱面或音频，请手动检查。') }}</template>
      <template v-else-if="outcome">
        {{ detail }}
        <small v-if="outcome.tested && outcome.status !== 'uncertain'">
          {{
            tr('当前对齐 {0}/{1} 个采样点（±28 ms），仅供参考。', outcome.matched, outcome.tested)
          }}
        </small>
      </template>
      <template v-else>{{
        chartId ? tr('按需读取当前版本音频，在浏览器内检查。') : tr('在浏览器内检查，不上传音频。')
      }}</template>
    </div>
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
