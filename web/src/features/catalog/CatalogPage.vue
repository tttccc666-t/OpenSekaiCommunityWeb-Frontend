<script setup lang="ts">
import { tr } from '../../i18n';

import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import { computed, nextTick, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import {
  festival,
  getSavedCatalogQuery,
  rememberFilters,
  saveCatalogQuery,
  surfaceStyle,
} from '../../lib/preferences';
import GlisseControl from '../glass/GlisseControl.vue';
import CatalogSearch from './CatalogSearch.vue';
import RecommendationShelf from './RecommendationShelf.vue';
import ChartCard from './ChartCard.vue';
import ChartCardSkeleton from './ChartCardSkeleton.vue';
import CatalogFilters from './CatalogFilters.vue';
import { defaultFilter, type CatalogFilter } from './types';
import { parseFilter, filterQuery, pageFromQuery } from './query';
import { initialCatalogQuery, mergeCatalogQuery, rememberedCatalogQuery } from './preferenceQuery';
import { useCatalog } from './useCatalog';
import { useAccount } from '../account/useAccount';
import { useDailyArt } from './useDailyArt';
import SmartSearch from './SmartSearch.vue';
import type { FilterKey } from './filterChips';

import { festivalAt } from '../../lib/festival';

const route = useRoute();
const greetingYear = computed(() => {
  if (!festival.value) return '';
  const { day } = festivalAt();
  return Number(day.slice(0, 4)) + Number(day.endsWith('-12-31'));
});
const { artwork, cardUrl, artworkFailed, imageError } = useDailyArt();
const router = useRouter();
const { session } = useAccount();
const member = computed(() => session.value?.user?.id);
const smart = ref(false);
const smartButton = ref<{ focus(options?: FocusOptions): void }>();
watch([member, () => route.fullPath], () => (smart.value = false));
function closeSmart() {
  smart.value = false;
  smartButton.value?.focus({ preventScroll: true });
}
function applySmart(next: CatalogFilter) {
  smart.value = false;
  filter.value = next;
  navigate(next);
  void nextTick(() => document.getElementById('catalog-title')?.focus());
}
// The replay link must not be replaced by a saved difficulty on first render,
// or overwrite that preference with the default filters.
const initialQuery = initialCatalogQuery(
  route.query,
  rememberFilters.value && route.query.lost !== '67',
  getSavedCatalogQuery(),
);
const filter = ref(parseFilter(initialQuery));
const applied = computed(() => parseFilter(route.query));
const catalog = useCatalog();
const jump = ref(1);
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
      ? tr('正在更新谱面，仍可浏览当前结果。')
      : tr('正在加载谱面…')
    : catalog.error.value
      ? tr('谱面加载失败。')
      : tr('找到 {0} 项结果。', catalog.result.value?.total ?? 0),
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
function removeFilter(key: FilterKey) {
  navigate({ ...applied.value, [key]: defaultFilter[key] });
}
let restoreOnEntry = initialQuery !== route.query;
watch(
  () => route.query,
  () => {
    if (route.path !== '/') return;
    if (restoreOnEntry) {
      restoreOnEntry = false;
      void router.replace({ query: initialQuery, hash: route.hash });
      return;
    }
    filter.value = parseFilter(route.query);
    if (rememberFilters.value && route.query.lost !== '67')
      saveCatalogQuery(rememberedCatalogQuery(route.query));
    void refresh();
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
    <header
      class="page-heading"
      :class="{ 'daily-cover': !artworkFailed || festival, 'holiday-cover': festival }"
    >
      <template v-if="!artworkFailed">
        <img
          v-if="artwork"
          class="daily-card"
          :data-glisse-backdrop="surfaceStyle === 'glass' ? '' : undefined"
          :src="artwork"
          alt=""
          fetchpriority="high"
          @error="imageError"
        />
      </template>
      <div v-if="festival" class="plaza-wish">
        <span>{{ greetingYear }}</span>
        {{ tr('新年快乐') }}
      </div>
      <h1>{{ tr('谱面广场') }}</h1>
      <CatalogSearch
        v-model="filter.q"
        :expanded="route.hash === '#catalog-search' || !!applied.q"
        @submit="apply"
      />
      <div class="catalog-heading-actions">
        <UiButton
          v-if="member"
          layout-class="smart-glass"
          :variant="smart ? 'filled' : 'glass'"
          ref="smartButton"
          class="smart-trigger"
          type="button"
          :aria-expanded="smart"
          :aria-controls="smart ? 'smart-search' : undefined"
          @click="smart = !smart"
        >
          <AppIcon name="sparkles" :size="18" /> {{ tr('智能搜谱') }}
        </UiButton>
        <UiLink
          class="btn btn-ghost"
          href="/web-api/feed.php"
          :aria-label="tr('RSS 订阅上架谱面更新')"
        >
          <AppIcon name="rss" />
        </UiLink>
        <UiLink class="btn btn-primary" to="/upload"
          ><AppIcon name="upload" />{{ tr('上传谱面') }}</UiLink
        >
      </div>
      <small v-if="!artworkFailed" class="daily-credit">
        <span>{{ tr('资源来自 {0}', 'UniPJSK') }} · © SEGA / Colorful Palette</span>
        <a v-if="cardUrl" :href="cardUrl" target="_blank" rel="noopener noreferrer">
          {{ tr('卡面详情') }} <AppIcon name="external" :size="14" />
        </a>
      </small>
    </header>
    <SmartSearch v-if="member && smart" :seed="filter.q" @close="closeSmart" @apply="applySmart" />
    <RecommendationShelf :applied="applied" />
    <section class="catalog" aria-labelledby="catalog-title">
      <div class="catalog-topline">
        <div class="section-heading">
          <h2 id="catalog-title" tabindex="-1">
            <AppIcon name="grid" />{{
              applied.sort === 'new'
                ? tr('最新谱面')
                : applied.sort === 'hot'
                  ? tr('热门谱面')
                  : applied.sort === 'rating'
                    ? tr('评分优先')
                    : tr('按定数排序')
            }}
          </h2>
          <span v-if="catalog.result.value" class="result-count"
            >{{ catalog.result.value.total + (catalog.result.value.merged_count ?? 0) }}
            {{ tr('个谱面')
            }}<span v-if="catalog.result.value.merged_count">
              {{ tr('· 同曲合并后') }} {{ catalog.result.value.total }} {{ tr('项') }}</span
            ></span
          >
        </div>
        <CatalogFilters
          v-model="filter"
          :applied="applied"
          @submit="apply"
          @remove="removeFilter"
          @reset="navigate({ ...defaultFilter })"
        />
      </div>
      <p class="sr-only" role="status" aria-live="polite">{{ catalogStatus }}</p>
      <div :aria-busy="catalog.pending.value" class="catalog-results">
        <div v-if="catalog.error.value" class="catalog-load-error" role="alert">
          <AppIcon name="info" />
          <div>
            <h3>{{ tr('暂时没有加载成功') }}</h3>
            <p>{{ catalog.error.value }}</p>
          </div>
          <UiButton class="btn btn-outline btn-sm" @click="refresh">{{ tr('重新加载') }}</UiButton>
        </div>
        <div v-if="catalog.result.value?.items.length" class="chart-grid">
          <ChartCard v-for="chart in catalog.result.value.items" :key="chart.id" :chart="chart" />
        </div>
        <div v-else-if="catalog.pending.value" class="chart-grid" aria-hidden="true">
          <ChartCardSkeleton v-for="index in 8" :key="index" />
        </div>
        <div v-else-if="!catalog.error.value" class="empty-state">
          <AppIcon name="search" :size="30" />
          <h3>{{ tr('没有符合条件的谱面') }}</h3>
          <p>{{ tr('试试放宽难度或分区，未上架谱面同样可以公开浏览。') }}</p>
        </div>
      </div>
      <div v-if="catalog.result.value && totalPages > 1" class="pagination-row">
        <nav class="pagination" :aria-label="tr('谱面分页')">
          <UiButton
            class="btn btn-square"
            :disabled="page <= 1"
            :aria-label="tr('上一页')"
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
              :aria-label="tr('第 {0} 页', item)"
              @click="go(item)"
            >
              {{ item }}
            </UiButton>
          </template>
          <UiButton
            class="btn btn-square"
            :disabled="page >= totalPages"
            :aria-label="tr('下一页')"
            @click="go(page + 1)"
          >
            <AppIcon name="arrow" />
          </UiButton>
        </nav>
        <form class="page-jump" @submit.prevent="go(jump)">
          <label for="page-jump">{{ tr('跳至') }}</label
          ><GlisseControl
            v-if="surfaceStyle === 'glass'"
            id="page-jump"
            v-model="jump"
            kind="input"
            type="number"
            :label="tr('目标页码')"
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
          /><span>/ {{ totalPages }} {{ tr('页') }}</span
          ><UiButton class="btn btn-ghost" type="submit">{{ tr('前往') }}</UiButton>
        </form>
      </div>
    </section>
  </div>
</template>

<style scoped>
.catalog-page {
  min-width: 0;
  container: plaza / inline-size;
}
.catalog-page .page-heading {
  gap: 16px;
  margin-bottom: 24px;
}
.catalog-heading-actions .btn {
  border-radius: 10px;
}
.catalog-heading-actions {
  flex-wrap: wrap;
}
.catalog-page .daily-cover .catalog-heading-actions {
  min-width: 0;
  max-width: 100%;
  gap: 8px;
}
.smart-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 16px;
  color: var(--color-primary);
  background: var(--color-secondary);
  border: 1px solid transparent;
  font-weight: 600;
  font-size: 0.9rem;
  cursor: pointer;
  border-radius: 12px;
}
.daily-cover .smart-trigger {
  color: white;
  background: rgb(20 20 20 / 60%);
  border-color: #ffffff40;
  backdrop-filter: blur(14px);
}
.smart-trigger:hover,
.smart-trigger[aria-expanded='true'] {
  border-color: currentColor;
}
#catalog-title {
  scroll-margin-top: 100px;
}
@media (width<700px) {
  .smart-trigger {
    min-height: 44px;
    padding: 0 8px;
    font-size: 0.825rem;
  }
}
@media (min-width: 1200px) {
  .catalog-page .page-heading h1 {
    font-size: clamp(1.875rem, 2.3vw, 2.125rem);
  }
  .catalog-heading-actions .btn {
    font-size: 0.9375rem;
    min-height: 44px;
  }
  .catalog-heading-actions .btn-primary {
    padding-inline: 16px;
  }
}
.catalog-heading-actions .btn-ghost {
  width: 44px;
  padding: 0;
}
.catalog-page .page-heading.daily-cover {
  position: relative;
  flex-wrap: wrap;
  isolation: isolate;
  border-radius: 16px;
  min-height: clamp(216px, 20cqi, 240px);
  padding: 64px 24px 16px;
  gap: 8px 16px;
  justify-content: flex-start;
  align-content: flex-end;
  background: #222;
  color: #fff;
}
.daily-card,
.daily-cover::before {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border-radius: inherit;
  pointer-events: none;
}
.daily-card {
  object-fit: cover;
  object-position: 50% 35%;
  z-index: -2;
}
.daily-cover::before {
  content: '';
  background: linear-gradient(to top, rgb(0 0 0 / 86%), rgb(0 0 0 / 55%) 20%, transparent 67%);
  z-index: -1;
}
.daily-cover h1 {
  flex: 0 1 auto;
  margin-right: 8px;
  text-shadow: 0 1px 6px #0006;
  overflow-wrap: anywhere;
}
.daily-credit {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex: 1 0 auto;
  max-width: 100%;
  min-width: 0;
  order: 5;
  gap: 16px;
  text-align: end;
  font-size: 0.72rem;
  line-height: 1.3;
  font-weight: 500;
  text-shadow: 0 1px 4px #0009;
  color: #fff;
}
.daily-cover .catalog-search-form {
  flex: 1 0 15rem;
  max-width: none;
  color: var(--color-base-content);
}
.daily-cover :deep(.catalog-search-input) {
  background: rgb(20 20 20 / 60%);
  border-color: #ffffff40;
  backdrop-filter: blur(16px);
}
.daily-cover :deep(.catalog-search-input :is(input, button)) {
  color: #fff;
}
.daily-credit span {
  overflow-wrap: anywhere;
}
.daily-credit a {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex: none;
  min-height: 40px;
  padding: 0;
  font-weight: 650;
  color: inherit;
  text-decoration: none;
}
.daily-credit a:hover,
.daily-credit a:focus-visible {
  text-decoration: underline;
  text-underline-offset: 4px;
}
.daily-cover .catalog-heading-actions .btn-ghost {
  background: rgb(20 20 20 / 60%);
  border: 1px solid #ffffff40;
  backdrop-filter: blur(14px);
  color: white;
}
.daily-cover .catalog-heading-actions .btn-ghost:hover {
  background: #161616;
}
.catalog-topline {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 24px;
  margin-bottom: 16px;
}
.catalog-topline .section-heading {
  margin: 0;
  justify-content: flex-start;
  gap: 8px 16px;
}
.catalog-page .section-heading h2 {
  font-size: 1.375rem;
  display: flex;
  align-items: center;
  gap: 16px;
}
.section-heading h2 .app-icon {
  color: currentColor;
}
.catalog-page .chart-grid {
  display: grid;
  gap: 24px var(--catalog-gap, 16px);
  grid-template-columns: repeat(5, minmax(0, 1fr));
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
@container plaza (width < 960px) {
  .catalog-page .chart-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
.tablet-layout .result-count {
  font-size: 0.9375rem;
}
@media (min-height: 960px) {
  html:not([data-density='compact']) .tablet-layout .catalog-page {
    padding-top: 8px;
  }
}
@container plaza (width < 760px) {
  .catalog-page .chart-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .catalog-page .section-heading h2 {
    font-size: 1.375rem;
  }
  .catalog-page .btn {
    font-size: 0.975rem;
  }
}
@media (width < 700px) {
  .catalog-page .page-heading.daily-cover {
    min-height: 296px;
    padding: 80px 16px 8px;
    gap: 8px;
    align-content: flex-end;
    margin-bottom: 16px;
  }
  .daily-cover::before {
    background: linear-gradient(to top, #0b0b0b 0%, #0b0b0be8 20%, #0b0b0b88 38%, transparent 72%);
  }
  .daily-cover h1 {
    flex: 1 1 100%;
  }
  .daily-credit {
    justify-content: space-between;
    text-align: start;
    gap: 8px;
    flex-basis: 100%;
    font-size: 0.6875rem;
  }
  .daily-credit a {
    padding: 0;
    min-height: 32px;
  }
  .daily-cover .catalog-search-form {
    max-width: none;
  }
  .catalog-page .page-heading {
    margin-bottom: 16px;
    flex-wrap: wrap;
    gap: 8px;
  }
  .catalog-page .page-heading h1 {
    font-size: clamp(1.5rem, 7.3vw, 1.875rem);
  }
  .catalog-page .catalog-heading-actions {
    width: 100%;
    gap: 8px;
    justify-content: space-between;
  }
  .catalog-page .catalog-heading-actions .btn-primary {
    padding-inline: 8px;
    gap: 8px;
    flex: 1;
  }
  .catalog-page .catalog-heading-actions :is(.smart-glass, .smart-trigger) {
    flex: 1;
  }
  .catalog-page .catalog-heading-actions .btn-ghost {
    width: 44px;
  }

  .catalog-page .chart-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
  }
  .catalog-topline {
    margin-bottom: 8px;
  }
  .catalog-page .section-heading {
    gap: 8px;
  }
  .catalog-page .section-heading h2 {
    gap: 8px;
    font-size: 1.125rem;
  }
  .catalog-page .result-count {
    display: none;
  }
  .catalog-load-error {
    flex-wrap: wrap;
  }
}
@media (max-width: 560px) {
  html[data-surface='standard']:not([data-theme='ojsk-game'])
    .catalog-page
    .page-heading.daily-cover {
    margin-inline: -16px;
    border-radius: 0;
  }
}
</style>
