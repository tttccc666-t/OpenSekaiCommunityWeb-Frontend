<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { tr } from '../../i18n';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import { vGlassPanel } from '../glass/glassPanel';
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
// catalog rate limit time to refill once, but abandon the retry if the visitor moves on.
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
  <section v-glass-panel class="similar" :aria-busy="busy" aria-labelledby="similar-title">
    <header>
      <h2 id="similar-title"><AppIcon name="shuffle" :size="26" />{{ tr('手感相似') }}</h2>
      <div
        v-if="data?.state === 'ready'"
        class="modes"
        role="group"
        aria-labelledby="similar-title"
      >
        <UiButton
          v-for="(title, key) in modes"
          :key="key"
          type="button"
          size="md"
          class="btn btn-sm"
          :class="{ 'btn-primary': mode === key }"
          :variant="mode === key ? 'filled' : 'glass'"
          :aria-pressed="mode === key"
          @click="mode = key"
          >{{ title }}</UiButton
        >
      </div>
    </header>
    <div v-if="busy" role="status">{{ tr('正在比对排键和密度…') }}</div>
    <div v-else-if="failed" role="alert">
      {{ tr('暂时无法获取结果。') }}
      <UiButton type="button" class="btn btn-sm" @click="load">{{ tr('重试') }}</UiButton>
    </div>
    <template v-else-if="data?.state === 'ready'">
      <div class="recommendations" v-if="data.groups[mode].length">
        <RouterLink
          v-for="it in data.groups[mode]"
          :key="it.id"
          :to="{ path: '/chart', query: { id: it.id } }"
        >
          <img
            :src="'/web-api/cover.php?id=' + it.id + '&v=' + it.revision"
            width="68"
            height="68"
            loading="lazy"
            alt=""
          />
          <div class="song">
            <b :title="it.title">{{ it.title }}</b>
            <div class="byline">
              <bdi :title="it.author">{{ it.author }}</bdi>
              <span
                >· {{ it.difficulty.toUpperCase() }} {{ String(it.level).replace('.5', '+') }}</span
              >
            </div>
          </div>
          <div class="why">
            <span v-if="it.shared.length"
              >{{ tr('都有{0}', it.shared.map((tag) => tr(tag)).join(' / ')) }} ·
            </span>
            <span v-if="mode === 'less' && data.reference.jack !== null && it.jack !== null">{{
              tr('纵连百分位 {0} → {1}', data.reference.jack, it.jack)
            }}</span>
            <span v-else>{{ tr('每秒峰值 {0} → {1}', data.reference.peak, it.peak) }}</span>
          </div>
          <div class="density">
            <strong>{{ it.shape }}%</strong>
            <small>{{ tr('分段密度相似度') }}</small>
          </div>
          <AppIcon name="arrow" class="more" :size="19" />
        </RouterLink>
      </div>
      <p v-else role="status">{{ tr('暂无符合条件的可比谱面。') }}</p>
      <small>{{
        tr('箭头从当前谱面指向推荐谱面。按八段密度、配置和预估难度比较，仅供参考。')
      }}</small>
    </template>
    <p v-else role="status">{{ tr('分析数据不足，暂时无法比较手感。') }}</p>
  </section>
</template>
<style scoped>
.similar {
  container: matches / inline-size;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.9rem;
  font-size: 0.9rem;
  line-height: 1.45;
  overflow-wrap: anywhere;
}
header,
h2,
.modes {
  display: flex;
  align-items: center;
  gap: 0.55rem;
}
header,
.modes {
  flex-wrap: wrap;
}
header {
  justify-content: space-between;
}
h2 {
  margin: 0;
  font-size: clamp(1.1rem, 2.3cqi, 1.375rem);
  line-height: 1.4;
  font-weight: 750;
}
h2 .app-icon,
.density strong {
  color: var(--color-primary);
}
.modes .btn {
  border-radius: 2rem;
  padding-inline: 1.05rem;
  max-width: 100%;
  white-space: normal;
}
.modes .btn:not(.btn-primary) {
  border-color: color-mix(in srgb, currentColor 24%, transparent);
  background: transparent;
}
.recommendations {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: clamp(1.25rem, 3cqi, 2rem);
}
.recommendations > a {
  container: match / inline-size;
  display: grid;
  grid-template-columns: clamp(3rem, 8cqi, 4.25rem) minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 0.35rem clamp(0.5rem, 1.5cqi, 1rem);
  padding-block: 1rem;
  color: inherit;
  text-decoration: none;
}
.recommendations > a:nth-child(n + 3) {
  border-top: 1px solid var(--surface-border);
}
.recommendations > a:is(:hover, :focus-visible) :is(.song b, .more) {
  color: var(--color-primary);
}
img,
.density,
.more {
  grid-row: 1 / 3;
}
img {
  grid-column: 1;
  width: 100%;
  height: auto;
  aspect-ratio: 1;
  object-fit: cover;
  border-radius: 20%;
}
.song {
  grid-column: 2;
  align-self: end;
}
.song b,
.byline bdi {
  display: block;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.song b {
  font-size: clamp(1rem, 3.8cqi, 1.1875rem);
  line-height: 1.35;
  font-weight: 750;
}
.byline,
.why,
.more,
small {
  color: color-mix(in srgb, var(--color-base-content) 78%, transparent);
}
.byline {
  display: flex;
  gap: 0.35rem;
  margin-top: 0.18rem;
  font-size: 0.875rem;
}
.byline span {
  flex: none;
}
.why {
  align-self: start;
  grid-column: 2;
  font-size: 0.8125rem;
  font-variant-numeric: tabular-nums;
}
.why span {
  display: inline-block;
  max-width: 100%;
}
.why span + span {
  margin-inline-start: 0.2rem;
}
.density {
  grid-column: 3;
  max-width: 6rem;
}
.density strong {
  display: block;
  font-size: clamp(1.125rem, 5cqi, 1.5rem);
  line-height: 1.3;
  font-variant-numeric: tabular-nums;
}
small {
  display: block;
  font-size: 0.8125rem;
}
.density small {
  font-size: 0.75rem;
}
.more {
  grid-column: 4;
}
@container matches (max-width: 43rem) {
  .recommendations {
    grid-template-columns: minmax(0, 1fr);
  }
  .recommendations > a {
    grid-template-columns: clamp(3rem, 15cqi, 4.25rem) minmax(0, 1fr) auto auto;
    padding-block: 0.75rem;
  }
  .recommendations > a + a {
    border-top: 1px solid var(--surface-border);
  }
}
@container matches (max-width: 26rem) {
  .modes {
    gap: 0.35rem;
  }
  .modes .btn {
    font-size: 0.8rem;
    padding-inline: 0.55rem;
  }
  .recommendations > a {
    column-gap: 0.42rem;
  }
}
@container match (max-width: 25rem) {
  img,
  .density,
  .more {
    grid-row: 1;
  }
  .song {
    align-self: center;
  }
  .why {
    grid-column: 2 / -1;
  }
  .density {
    max-width: 5.25rem;
    text-align: end;
  }
  .byline {
    font-size: 0.8rem;
  }
}
@container match (max-width: 19rem) {
  .why {
    grid-column: 1 / -1;
  }
  .byline {
    flex-wrap: wrap;
    gap: 0.1rem 0.3rem;
  }
  .density {
    max-width: 4rem;
  }
  .more {
    display: none;
  }
}
</style>
