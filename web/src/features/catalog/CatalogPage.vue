<script setup lang="ts">
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import { computed, nextTick, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import {
  getSavedCatalogQuery,
  rememberFilters,
  saveCatalogQuery,
  surfaceStyle,
} from '../../lib/preferences';
import GlisseControl from '../glass/GlisseControl.vue';
import ChartCard from './ChartCard.vue';
import ChartCardSkeleton from './ChartCardSkeleton.vue';
import CatalogFilters from './CatalogFilters.vue';
import { defaultFilter, type CatalogFilter } from './types';
import { parseFilter, filterQuery, pageFromQuery } from './query';
import { initialCatalogQuery, mergeCatalogQuery, rememberedCatalogQuery } from './preferenceQuery';
import { useCatalog } from './useCatalog';

const route = useRoute();
const router = useRouter();
const initialQuery = initialCatalogQuery(
  route.query,
  rememberFilters.value,
  getSavedCatalogQuery(),
);
const filter = ref(parseFilter(initialQuery));
const applied = computed(() => parseFilter(route.query));
const catalog = useCatalog();
const recommendation = useCatalog();
const track = ref<HTMLElement>();
const canGoBack = ref(false);
const canGoForward = ref(false);
function syncTrack() {
  const el = track.value;
  canGoBack.value = !!el && el.scrollLeft > 1;
  canGoForward.value = !!el && el.scrollWidth - el.clientWidth - el.scrollLeft > 1;
}
function moveTrack(direction: number) {
  const el = track.value;
  if (el) el.scrollBy({ left: direction * el.clientWidth });
}
watch(
  track,
  (el, _, cleanUp) => {
    syncTrack();
    if (el && typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(syncTrack);
      observer.observe(el);
      cleanUp(() => observer.disconnect());
    }
  },
  { flush: 'post' },
);
watch(
  recommendation.result,
  () => {
    if (track.value) track.value.scrollLeft = 0;
    syncTrack();
  },
  { flush: 'post' },
);
const jump = ref(1);
const includeAll = ref(false);
const totalPages = computed(() => catalog.result.value?.pages ?? 1);
const requestedPage = computed(() => pageFromQuery(route.query.page));
const page = computed(() =>
  catalog.pending.value ? requestedPage.value : (catalog.result.value?.page ?? requestedPage.value),
);
const pageItems = computed(() =>
  [...new Set([1, page.value - 1, page.value, page.value + 1, totalPages.value])]
    .filter((value) => value > 0 && value <= totalPages.value)
    .sort((a, b) => a - b),
);
const catalogStatus = computed(() =>
  catalog.pending.value
    ? catalog.result.value
      ? '正在更新谱面，仍可浏览当前结果。'
      : '正在加载谱面…'
    : catalog.error.value
      ? '谱面加载失败。'
      : `找到 ${catalog.result.value?.total ?? 0} 项结果。`,
);
const recommendationStatus = computed(() =>
  recommendation.pending.value
    ? '正在发现好谱…'
    : recommendation.error.value
      ? '推荐谱面加载失败。'
      : `已推荐 ${recommendation.result.value?.items.length ?? 0} 首谱面。`,
);

function navigate(next: CatalogFilter, targetPage = 1) {
  const query = filterQuery(next, targetPage);
  if (
    new URLSearchParams(query).toString() ===
    new URLSearchParams(filterQuery(applied.value, pageFromQuery(route.query.page))).toString()
  )
    void refresh();
  else void router.push({ query: mergeCatalogQuery(route.query, query), hash: route.hash });
}
function apply() {
  navigate(filter.value);
}
async function refresh() {
  await catalog.load(filterQuery(applied.value, pageFromQuery(route.query.page)));
  jump.value = page.value;
}
function go(target: number) {
  if (Number.isInteger(target) && target >= 1 && target <= totalPages.value)
    navigate(applied.value, target);
}
function removeFilter(key: 'q' | 'zone' | 'difficulty_mode' | 'sort') {
  navigate({ ...applied.value, [key]: defaultFilter[key] });
}
function randomize() {
  return recommendation.load({
    ...filterQuery(applied.value),
    zone: includeAll.value ? 'all' : 'quality',
    random: '1',
  });
}
let restoreOnEntry = initialQuery !== route.query;
let lastRecommendationQuery = '';
watch(
  () => route.query,
  () => {
    if (restoreOnEntry) {
      restoreOnEntry = false;
      void router.replace({ query: initialQuery, hash: route.hash });
      return;
    }
    filter.value = parseFilter(route.query);
    if (rememberFilters.value) saveCatalogQuery(rememberedCatalogQuery(route.query));
    void refresh();
    const recommendationQuery = JSON.stringify(filterQuery(applied.value));
    if (recommendationQuery !== lastRecommendationQuery) {
      lastRecommendationQuery = recommendationQuery;
      void randomize();
    }
  },
  { immediate: true },
);
watch(rememberFilters, (enabled) => {
  if (enabled) saveCatalogQuery(rememberedCatalogQuery(route.query));
});
watch(
  () => route.hash,
  async (hash) => {
    if (hash === '#catalog-search') {
      await nextTick();
      document.getElementById('catalog-search')?.focus({ preventScroll: true });
    }
  },
  { immediate: true },
);
</script>

<template>
  <div class="catalog-page">
    <header class="page-heading">
      <h1>谱面广场</h1>
      <div class="catalog-heading-actions">
        <UiLink class="btn btn-ghost" href="/web-api/feed.php" aria-label="RSS 订阅上架谱面更新">
          <AppIcon name="rss" /><span>订阅</span>
        </UiLink>
        <UiLink class="btn btn-primary" to="/upload"><AppIcon name="upload" />上传谱面</UiLink>
      </div>
    </header>
    <section
      class="recommendations"
      aria-labelledby="recommend-title"
      :aria-busy="recommendation.pending.value"
    >
      <div class="section-heading">
        <h2 id="recommend-title"><AppIcon name="sparkles" :size="21" />随机听点不一样的</h2>
        <div class="recommend-actions">
          <label class="include-all">
            <GlisseControl
              v-if="surfaceStyle === 'glass'"
              v-model="includeAll"
              kind="switch"
              label="全部分区"
              @update:model-value="randomize"
            />
            <input
              v-else
              v-model="includeAll"
              type="checkbox"
              class="toggle toggle-sm"
              @change="randomize"
            />全部分区
          </label>
          <UiButton
            type="button"
            class="btn btn-ghost btn-sm"
            :loading="surfaceStyle === 'glass' && recommendation.pending.value"
            @click="randomize"
          >
            <AppIcon name="shuffle" />重新抽取
          </UiButton>
        </div>
      </div>
      <div class="recommend-caption">
        <p class="section-hint">
          {{ includeAll ? '从全部分区' : '从上架区' }}随机抽取最多 5 首，沿用下方的难度筛选。
        </p>
        <div v-if="canGoBack || canGoForward" class="recommend-pages">
          <UiButton
            type="button"
            class="btn btn-ghost btn-square"
            aria-label="上一组推荐"
            :disabled="!canGoBack"
            @click="moveTrack(-1)"
            ><AppIcon name="chevron-left"
          /></UiButton>
          <UiButton
            type="button"
            class="btn btn-ghost btn-square"
            aria-label="下一组推荐"
            :disabled="!canGoForward"
            @click="moveTrack(1)"
            ><AppIcon name="arrow"
          /></UiButton>
        </div>
      </div>
      <p class="sr-only" role="status" aria-live="polite">{{ recommendationStatus }}</p>
      <div v-if="recommendation.error.value" class="inline-error" role="alert">
        {{ recommendation.error.value }}
      </div>
      <div
        v-if="recommendation.result.value?.items.length"
        class="recommend-grid"
        ref="track"
        @scroll.passive="syncTrack"
      >
        <ChartCard
          v-for="chart in recommendation.result.value.items"
          :key="chart.id"
          :chart="chart"
          compact
        />
      </div>
      <div v-else-if="recommendation.pending.value" class="recommend-grid" aria-hidden="true">
        <ChartCardSkeleton v-for="index in 5" :key="index" compact />
      </div>
      <p v-else-if="!recommendation.error.value" class="section-hint">
        这个范围内还没有可推荐的谱面，试试其他分区。
      </p>
    </section>
    <section class="catalog" aria-labelledby="catalog-title">
      <CatalogFilters
        v-model="filter"
        :applied="applied"
        @submit="apply"
        @remove="removeFilter"
        @reset="navigate({ ...defaultFilter })"
      />
      <div class="section-heading">
        <h2 id="catalog-title">
          <AppIcon name="grid" />{{
            applied.sort === 'new' ? '最新谱面' : applied.sort === 'hot' ? '热门谱面' : '按定数排序'
          }}
        </h2>
        <span v-if="catalog.result.value" class="result-count"
          >{{ catalog.result.value.total + (catalog.result.value.merged_count ?? 0) }} 个谱面<span
            v-if="catalog.result.value.merged_count"
          >
            · 同曲合并后 {{ catalog.result.value.total }} 项</span
          ></span
        >
      </div>
      <p class="sr-only" role="status" aria-live="polite">{{ catalogStatus }}</p>
      <div :aria-busy="catalog.pending.value" class="catalog-results">
        <div v-if="catalog.error.value" class="catalog-load-error" role="alert">
          <AppIcon name="info" />
          <div>
            <h3>暂时没有加载成功</h3>
            <p>{{ catalog.error.value }}</p>
          </div>
          <UiButton class="btn btn-outline btn-sm" @click="refresh">重新加载</UiButton>
        </div>
        <div v-if="catalog.result.value?.items.length" class="chart-grid">
          <ChartCard v-for="chart in catalog.result.value.items" :key="chart.id" :chart="chart" />
        </div>
        <div v-else-if="catalog.pending.value" class="chart-grid" aria-hidden="true">
          <ChartCardSkeleton v-for="index in 8" :key="index" />
        </div>
        <div v-else-if="!catalog.error.value" class="empty-state">
          <AppIcon name="search" :size="30" />
          <h3>没有符合条件的谱面</h3>
          <p>试试放宽难度或分区，未上架谱面同样可以公开浏览。</p>
        </div>
      </div>
      <div v-if="catalog.result.value && totalPages > 1" class="pagination-row">
        <nav class="pagination" aria-label="谱面分页">
          <UiButton
            class="btn btn-square"
            :disabled="page <= 1"
            aria-label="上一页"
            @click="go(page - 1)"
          >
            <AppIcon name="arrow" class="rotate-arrow" />
          </UiButton>
          <template v-for="(item, index) in pageItems" :key="item">
            <span
              v-if="index > 0 && item > pageItems[index - 1]! + 1"
              aria-hidden="true"
              class="page-ellipsis"
              >…</span
            >
            <UiButton
              class="btn btn-square"
              :class="{ 'btn-primary': item === page }"
              :layout-class="
                item !== 1 && item !== totalPages && item !== page && totalPages > 5
                  ? 'page-neighbor'
                  : undefined
              "
              :aria-current="item === page ? 'page' : undefined"
              :aria-label="`第 ${item} 页`"
              @click="go(item)"
            >
              {{ item }}
            </UiButton>
          </template>
          <UiButton
            class="btn btn-square"
            :disabled="page >= totalPages"
            aria-label="下一页"
            @click="go(page + 1)"
          >
            <AppIcon name="arrow" />
          </UiButton>
        </nav>
        <form class="page-jump" @submit.prevent="go(jump)">
          <label for="page-jump">跳至</label
          ><GlisseControl
            v-if="surfaceStyle === 'glass'"
            id="page-jump"
            v-model="jump"
            kind="input"
            type="number"
            label="目标页码"
            :min="1"
            :max="totalPages"
            :step="1"
            required
          /><input
            v-else
            id="page-jump"
            v-model.number="jump"
            class="input"
            type="number"
            min="1"
            :max="totalPages"
            required
          /><span>/ {{ totalPages }} 页</span
          ><UiButton class="btn btn-ghost" type="submit">前往</UiButton>
        </form>
      </div>
    </section>
  </div>
</template>

<style scoped>
.catalog-page {
  min-width: 0;
}
.catalog-page .section-heading h2 {
  display: flex;
  align-items: center;
  gap: 9px;
}
.section-heading h2 .app-icon {
  color: var(--color-primary);
}
.section-hint {
  text-wrap: pretty;
}
.catalog-page .chart-grid,
.catalog-page .recommend-grid {
  display: grid;
  gap: var(--catalog-gap, 20px);
}
.catalog-page .chart-grid {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}
.catalog-page .recommend-grid {
  grid-template-columns: repeat(5, minmax(0, 1fr));
  overflow: visible;
  padding-bottom: 0;
}
.catalog-results[aria-busy='true'] .chart-grid {
  opacity: 0.72;
  pointer-events: auto;
}
.catalog-load-error {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  margin-bottom: 16px;
  border: 1px solid color-mix(in srgb, var(--color-error) 30%, var(--color-base-300));
  border-radius: 12px;
  background: var(--color-base-100);
}
.catalog-load-error > svg,
.catalog-load-error > button {
  flex-shrink: 0;
}
.catalog-load-error > div {
  flex: 1;
  min-width: 0;
}
.catalog-load-error h3 {
  margin: 0;
  font-size: calc(14px * var(--ui-font-scale, 1));
}
.catalog-load-error p {
  margin: 4px 0 0;
  font-size: calc(12px * var(--ui-font-scale, 1));
  overflow-wrap: anywhere;
}
.recommend-pages {
  display: none;
}
.tablet-layout .catalog-page {
  container: plaza / inline-size;
}
.tablet-layout .include-all {
  min-height: 44px;
  font-size: 0.875rem;
}
.tablet-layout .result-count {
  font-size: 0.9375rem;
}
@media (min-height: 960px) {
  html:not([data-density='compact']) .tablet-layout .catalog-page {
    padding-top: 14px;
    --tablet-cover-ratio: 1.45;
    --card-subtitle-gap: 18px;
  }
  html:not([data-density='compact']) .tablet-layout .recommendations {
    margin-bottom: 42px;
  }
}
@container plaza (width < 840px) {
  .catalog-page .chart-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .catalog-page .recommend-grid {
    --visible-cards: 3;
  }
  .catalog-page .section-heading h2 {
    font-size: 1.375rem;
  }
  .catalog-page .section-hint {
    font-size: 0.9375rem;
  }
  .catalog-page .btn {
    font-size: 0.975rem;
  }
}
@container plaza (width < 974px) {
  .catalog-page .recommend-grid {
    --columns: var(--visible-cards, 4);
    grid-template-columns: none;
    grid-auto-flow: column;
    grid-auto-columns: calc((100% + var(--catalog-gap)) / var(--columns) - var(--catalog-gap));
    scroll-snap-type: x mandatory;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scrollbar-width: none;
    padding-block: 6px 12px;
    margin-bottom: -12px;
  }
  .recommend-grid > * {
    scroll-snap-align: start;
  }
  .recommend-caption {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-height: 44px;
    margin: -10px 0 4px;
  }
  .recommend-caption .section-hint {
    margin: 0;
  }
  .recommend-pages {
    display: flex;
    flex: none;
    gap: 6px;
    color: var(--color-primary);
  }
}
@media (prefers-reduced-motion: no-preference) {
  html:not([data-motion='reduced']) .catalog-page .recommend-grid {
    scroll-behavior: smooth;
  }
}
@media (width < 700px) {
  .catalog-page .chart-grid,
  .catalog-page .recommend-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .catalog-page .recommend-grid {
    grid-template-columns: none;
    grid-auto-flow: column;
    grid-auto-columns: minmax(156px, 46%);
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scroll-snap-type: x mandatory;
    scrollbar-width: thin;
    padding: 2px 2px 12px;
  }
  .recommend-grid > * {
    scroll-snap-align: start;
  }
  .catalog-page .recommendations {
    padding: 0;
  }
  .catalog-page .section-heading {
    gap: 10px;
  }
  .catalog-page .recommend-actions {
    width: 100%;
    justify-content: space-between;
    gap: 10px;
  }
  .catalog-page .section-hint {
    font-size: calc(11px * var(--ui-font-scale, 1));
    line-height: 1.6;
  }
  .catalog-load-error {
    flex-wrap: wrap;
  }
}
</style>
