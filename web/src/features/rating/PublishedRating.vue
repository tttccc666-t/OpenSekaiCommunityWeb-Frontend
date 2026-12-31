<script setup lang="ts">
import { recordUsage } from '../../lib/toolUsage';
import { tr } from '../../i18n';
import { computed, defineAsyncComponent, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import { getAnalysis, gapLabel, type RatingSummary, type Analysis } from './contract';
import TimingCheck from '../timing-check/TimingCheck.vue';
import UiButton from '../../components/UiButton.vue';
const SimilarCharts = defineAsyncComponent(() => import('./SimilarCharts.vue'));
const similar = ref(false);
const RatingPanel = defineAsyncComponent(() => import('./RatingPanel.vue'));
const props = defineProps<{
  chartId: number;
  revision?: number;
  summary?: RatingSummary;
  level: number;
  compact?: boolean;
  discover?: boolean;
  jumpLabel?: string;
}>();
const emit = defineEmits<{ jump: [seconds: number] }>();
const open = ref(false),
  loading = ref(false),
  error = ref('');
const analysis = shallowRef<Analysis>();
const current = computed(() => analysis.value?.summary ?? props.summary);
const high = computed(() => current.value && Math.abs(current.value.estimate - props.level) >= 1.5);
let task: AbortController | undefined;
watch(
  () => [props.chartId, props.revision],
  () => {
    task?.abort();
    task = undefined;
    similar.value = false;
    open.value = loading.value = false;
    analysis.value = undefined;
    error.value = '';
  },
);
onBeforeUnmount(() => task?.abort());
async function refresh() {
  if (loading.value) return;
  const req = new AbortController();
  task = req;
  loading.value = true;
  error.value = '';
  try {
    const res = await getAnalysis(props.chartId, props.revision, req.signal);
    if (req.signal.aborted) return;
    if (res.state === 'ready') {
      analysis.value = res.analysis;
      void recordUsage('analysis');
    } else
      error.value =
        res.state === 'disabled'
          ? '本站尚未启用分析服务。'
          : res.state === 'unsupported'
            ? '此谱面暂不支持分析。'
            : '谱面正在等待后台分析，稍后可刷新。';
  } catch (e) {
    if (!req.signal.aborted) error.value = e instanceof Error ? e.message : '暂时无法获取结果。';
  } finally {
    if (task === req) loading.value = false;
  }
}
function toggle() {
  open.value = !open.value;
  if (open.value && !analysis.value) void refresh();
}
</script>
<template>
  <section class="pub-rating" :class="{ compact }" :aria-label="tr('谱面难度分析')">
    <div class="rating-actions">
      <button type="button" class="rating-toggle" :aria-expanded="open" @click="toggle">
        <span class="rate-glyph"><AppIcon name="waveform" :size="20" /></span>
        <span class="rating-heading"
          ><b>{{ tr('难度分析') }}</b
          ><small v-if="current" :class="{ notable: high }">{{ gapLabel(current, level) }}</small>
          <small v-else>{{ tr('查看估计、难段与指法') }}</small></span
        >
        <span v-if="current" class="prediction">{{
          tr('预估 {0}', current.estimate.toFixed(2))
        }}</span>
        <AppIcon name="right" :size="16" />
      </button>
      <UiButton
        v-if="discover"
        type="button"
        :aria-expanded="similar"
        :variant="similar ? 'filled' : 'glass'"
        class="btn similar-open"
        layout-class="similar-open"
        :class="{ 'btn-primary': similar }"
        @click="similar = !similar"
      >
        <AppIcon name="shuffle" :size="17" />{{ tr('手感相似') }}
      </UiButton>
    </div>
    <SimilarCharts v-if="discover && similar" :chart-id="chartId" :revision />
    <TimingCheck v-if="compact || open" :chart-id="chartId" :revision="revision" />
    <div v-if="open" class="rating-expand">
      <span v-if="loading" role="status">{{ tr('正在读取分析…') }}</span>
      <div v-else-if="error" role="status">
        {{ tr(error) }}
        <button type="button" class="btn btn-ghost" @click="refresh">{{ tr('刷新') }}</button>
      </div>
      <RatingPanel v-else-if="analysis" :analysis :jump-label @jump="emit('jump', $event)" />
    </div>
  </section>
</template>
<style scoped>
.pub-rating {
  container: published-rating / inline-size;
  min-width: 0;
  --tint: color-mix(in srgb, var(--color-primary) 10%, transparent);
}
.pub-rating.compact {
  margin-top: 1rem;
}
.rating-actions {
  display: flex;
  align-items: stretch;
  gap: 0.65rem;
}
.rating-actions .rating-toggle {
  flex: 1;
  min-width: 0;
}
.similar-open {
  white-space: nowrap;
  align-self: center;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  border-radius: 1rem;
  min-height: 2.9rem;
}
button.similar-open:not(.btn-primary) {
  background: var(--tint);
  border: 1px solid color-mix(in srgb, var(--color-primary) 22%, transparent);
  color: var(--color-base-content);
}
@container published-rating (max-width:32rem) {
  .rating-actions {
    flex-direction: column;
    align-items: stretch;
  }
  .similar-open {
    align-self: stretch;
  }
}
.rating-toggle {
  display: flex;
  gap: 0.65rem;
  align-items: center;
  text-align: left;
  border: none;
  color: inherit;
  width: 100%;
  cursor: pointer;
  border-radius: 1rem;
  background: var(--tint);
  padding: 0.8rem;
  line-height: 1.4;
}
.rating-heading {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
  display: grid;
  gap: 0.15rem;
}
.rating-heading b {
  font-weight: 700;
  font-size: 0.91rem;
}
.rating-heading small {
  font-size: 0.76rem;
  opacity: 0.75;
}
.rating-heading .notable {
  opacity: 1;
  color: var(--color-primary);
  font-weight: 650;
}
.prediction {
  border-radius: 0.7rem;
  padding: 0.35rem 0.55rem;
  background: var(--tint);
  font-weight: 700;
  color: var(--color-primary);
  font-size: 0.87rem;
  font-variant-numeric: tabular-nums;
}
.rate-glyph {
  color: var(--color-primary);
}
.rating-toggle > svg {
  transition: transform 0.18s;
}
.rating-toggle[aria-expanded='true'] > svg {
  transform: rotate(90deg);
}
.rating-expand {
  padding-top: 0.96rem;
  font-size: 0.86rem;
}
@container published-rating (max-width: 22rem) {
  .rating-toggle {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: 0.32rem 0.56rem;
    padding: 0.68rem 0.78rem;
  }
  .rating-toggle > svg {
    grid-column: 3;
    grid-row: 1;
  }
  .prediction {
    grid-column: 2 / -1;
    justify-self: start;
    overflow-wrap: anywhere;
    max-width: 100%;
    padding: 0.15rem 0.5rem;
  }
}
</style>
