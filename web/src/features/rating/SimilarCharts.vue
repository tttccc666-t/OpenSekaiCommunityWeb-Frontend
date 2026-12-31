<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { tr } from '../../i18n';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import { readJson, RequestError } from '../../lib/http';
import { difficulties } from '../catalog/types';
const props = defineProps<{ chartId: number; revision?: number }>();
type Group = 'similar' | 'less' | 'lower';
const mode = ref<Group>('similar');
const modes = computed(() => ({
  similar: tr('综合相似'),
  less: tr('少一点纵连'),
  lower: tr('节奏相似，低一级'),
}));
type Stats = { peak: number; jack: number | null; estimate: number };
type Item = Stats & {
  id: number;
  revision: number;
  title: string;
  author: string;
  level: number;
  difficulty: string;
  shared: string[];
  shape: number;
};
type Result =
  | { chartId: number; revision: number; state: 'insufficient' }
  | {
      chartId: number;
      revision: number;
      state: 'ready';
      reference: Stats;
      groups: Record<Group, Item[]>;
    };
const data = shallowRef<Result>(),
  busy = ref(false),
  failed = ref(false);
const integer = (v: number) => Number.isSafeInteger(v) && v > 0;
const percent = (v: number) => Number.isSafeInteger(v) && v >= 0 && v <= 100;
function stats(v: Stats) {
  return (
    v && integer(v.peak) && Number.isFinite(v.estimate) && (v.jack === null || percent(v.jack))
  );
}
function valid(item: Item) {
  return (
    stats(item) &&
    integer(item.id) &&
    item.id !== props.chartId &&
    integer(item.revision) &&
    Number.isFinite(item.level) &&
    typeof item.title === 'string' &&
    typeof item.author === 'string' &&
    difficulties.some((d) => d === item.difficulty) &&
    percent(item.shape) &&
    Array.isArray(item.shared) &&
    item.shared.length <= 2 &&
    item.shared.every((s) => typeof s === 'string' && s.length < 50)
  );
}
let request: AbortController | undefined;
// Opening a chart also loads its comments and actions. Give the shared
// catalog rate limit time to refill once, and only while this panel is open.
async function compare(id: number, signal: AbortSignal) {
  const url = '/web-api/chart-score.php?view=similar&id=' + id;
  try {
    return await readJson<Result>(url, signal);
  } catch (e) {
    if (signal.aborted || !(e instanceof RequestError) || e.status !== 429) throw e;
    await new Promise<void>((resolve) => {
      const timer = setTimeout(done, 1800);
      function done() {
        clearTimeout(timer);
        signal.removeEventListener('abort', done);
        resolve();
      }
      signal.addEventListener('abort', done, { once: true });
    });
    if (signal.aborted) throw e;
    return readJson<Result>(url, signal);
  }
}
async function load() {
  request?.abort();
  const own = (request = new AbortController());
  busy.value = true;
  failed.value = false;
  data.value = undefined;
  try {
    const value = await compare(props.chartId, own.signal);
    if (own !== request || own.signal.aborted) return;
    if (
      !value ||
      !integer(value.revision) ||
      value.chartId !== props.chartId ||
      (props.revision && props.revision !== value.revision) ||
      (value.state !== 'insufficient' &&
        !(
          value.state === 'ready' &&
          stats(value.reference) &&
          (['similar', 'less', 'lower'] as const).every((key) => {
            const items = value.groups[key];
            return (
              Array.isArray(items) &&
              items.length <= 4 &&
              items.every(valid) &&
              new Set(items.map((i) => i.id)).size === items.length
            );
          })
        ))
    )
      throw Error();
    data.value = value;
  } catch {
    if (!own.signal.aborted) failed.value = true;
  } finally {
    if (own === request) busy.value = false;
  }
}
watch(
  () => [props.chartId, props.revision],
  () => {
    mode.value = 'similar';
    void load();
  },
  { immediate: true },
);
onBeforeUnmount(() => request?.abort());
</script>
<template>
  <div class="similar" :aria-busy="busy">
    <div v-if="busy" role="status">{{ tr('正在比对排键和密度…') }}</div>
    <div v-else-if="failed" role="alert">
      {{ tr('暂时无法获取结果。') }}
      <UiButton type="button" class="btn btn-sm" @click="load">{{ tr('重试') }}</UiButton>
    </div>
    <template v-else-if="data?.state === 'ready'">
      <div class="modes">
        <UiButton
          type="button"
          size="md"
          class="btn btn-sm"
          :class="{ 'btn-primary': mode === key }"
          v-for="(title, key) in modes"
          :key="key"
          :variant="mode === key ? 'filled' : 'glass'"
          :aria-pressed="mode === key"
          @click="mode = key"
          >{{ title }}</UiButton
        >
      </div>
      <div class="recommendations" v-if="data.groups[mode].length">
        <RouterLink
          v-for="it in data.groups[mode]"
          :key="it.id"
          :to="{ path: '/chart', query: { id: it.id } }"
        >
          <img
            :src="'/web-api/cover.php?id=' + it.id + '&v=' + it.revision"
            width="64"
            height="64"
            loading="lazy"
            alt=""
          />
          <div class="song">
            <b>{{ it.title }}</b
            ><small
              >{{ it.author }} · {{ it.difficulty.toUpperCase() }}
              {{ String(it.level).replace('.5', '+') }}</small
            >
          </div>
          <AppIcon name="right" :size="17" />
          <div class="why">
            <span v-if="it.shared.length">{{
              tr('都有{0}', it.shared.map((tag) => tr(tag)).join(' / '))
            }}</span>
            <span>{{ tr('分段密度相似度 {0}%', it.shape) }}</span>
          </div>
          <small v-if="mode === 'less'">{{
            tr('纵连百分位 {0} → {1}', data.reference.jack!, it.jack!)
          }}</small>
          <small v-else>{{ tr('每秒峰值 {0} → {1}', data.reference.peak, it.peak) }}</small>
        </RouterLink>
      </div>
      <p v-else role="status">{{ tr('暂无符合条件的可比谱面。') }}</p>
      <small>{{
        tr('箭头从当前谱面指向推荐谱面。按八段密度、配置和预估难度比较，仅供参考。')
      }}</small>
    </template>
    <p v-else role="status">{{ tr('分析数据不足，暂时无法比较手感。') }}</p>
  </div>
</template>
<style scoped>
.similar {
  margin: 1rem 0;
  font-size: 0.875rem;
  display: grid;
  gap: 0.85rem;
  line-height: 1.6;
}
.modes,
.why {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  flex-wrap: wrap;
}
.modes button {
  border-radius: 2rem;
  padding-inline: 0.92rem;
  min-height: 2.25rem;
}
.modes button:not(.btn-primary) {
  border-color: color-mix(in srgb, currentColor 14%, transparent);
  background: transparent;
}
.recommendations {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
  gap: 0.75rem;
}
.recommendations > a {
  display: grid;
  grid-template-columns: 3.25rem minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.45rem 0.75rem;
  padding: 0.875rem;
  color: inherit;
  background: color-mix(in srgb, var(--color-base-content) 3.5%, transparent);
  border: 1px solid color-mix(in srgb, currentColor 11%, transparent);
  text-decoration: none;
  border-radius: 1rem;
}
.recommendations > a:is(:hover, :focus-visible) {
  border-color: var(--color-primary);
  background: var(--tint);
}
img {
  width: 100%;
  height: auto;
  aspect-ratio: 1;
  object-fit: cover;
  border-radius: 0.65rem;
}
.song {
  min-width: 0;
}
.song b,
.song small {
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.why,
.recommendations > a > small {
  grid-column: 1/-1;
}
.why {
  margin-top: 0.35rem;
  font-size: 0.8rem;
  font-weight: 600;
}
.why span {
  background: var(--tint);
  border-radius: 0.5rem;
  padding: 0.16rem 0.48rem;
}
small {
  color: color-mix(in srgb, currentColor 78%, transparent);
  font-size: 0.78rem;
}
</style>
