<script setup lang="ts">
import { tr } from '../../i18n';

import { levelLabel } from '../catalog/types';
import { vGlassPanel } from '../glass/glassPanel';
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import CoverImage from '../../components/CoverImage.vue';
import PublicAvatar from '../../components/PublicAvatar.vue';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import {
  autoplayPreview,
  getSavedCatalogQuery,
  preferredTitles,
  rememberFilters,
  saveCatalogQuery,
  surfaceStyle,
  theme,
} from '../../lib/preferences';
import { chartTrack, usePreview } from '../charts/previewSession';
import GlisseControl from '../glass/GlisseControl.vue';
import GlisseSurface from '../glass/GlisseSurface.vue';
import { useChart } from '../charts/useChart';
import { useChartDownload } from '../charts/useDistribution';
import { useCatalog } from '../catalog/useCatalog';
import { difficulties, MAX_CHART_LEVEL, zoneLabels, type Chart } from '../catalog/types';
import { filterQuery, parseFilter, pageFromQuery } from '../catalog/query';
import {
  initialCatalogQuery,
  mergeCatalogQuery,
  rememberedCatalogQuery,
} from '../catalog/preferenceQuery';
import VerticalPreview from './VerticalPreview.vue';
import GameFilterFields from './GameFilterFields.vue';
import { chartTime } from './audio';
import sourceUrl from 'virtual:frontend-source';
const route = useRoute(),
  router = useRouter();
const catalog = useCatalog(),
  detail = useChart(),
  download = useChartDownload();
const initialQuery = initialCatalogQuery(
  route.query,
  rememberFilters.value,
  getSavedCatalogQuery(),
);
const filter = reactive(parseFilter(initialQuery));
const random = ref(false),
  allRandomZones = ref(false),
  selection = ref<number | null>(null);
const autoplayId = ref<number | null>(null),
  jump = ref(1),
  validation = ref('');
const preview = usePreview();
const songList = ref<HTMLElement>();
const filtersOpen = ref(false);
const draft = ref({ ...filter });
const filters = ref<HTMLDetailsElement>();
const previewPanel = ref<HTMLElement>();
function closeFilters() {
  filtersOpen.value = false;
  if (filters.value?.open) filters.value.open = false;
}
function outside(event: Event) {
  const menu = filters.value;
  if (!menu?.open || !(event.target instanceof Element) || menu.contains(event.target)) return;
  // SelectMenu teleports this select's options out of the filter panel.
  const popup = menu.querySelector('select[aria-expanded=true]')?.getAttribute('aria-controls');
  if (popup && document.getElementById(popup)?.closest('.select-popover')?.contains(event.target))
    return;
  closeFilters();
}
function toggleFilters() {
  if (filters.value?.open) openFilters();
  else filtersOpen.value = false;
}
function cancelFilters() {
  closeFilters();
  filters.value?.querySelector('summary')?.focus();
}
function jumpBetweenPanes(toPreview: boolean) {
  const target = toPreview
    ? previewPanel.value
    : songList.value?.querySelector<HTMLElement>('.selected .game-song-select');
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: toPreview ? 'start' : 'center' });
}
function revealSelection(focus = false) {
  const list = songList.value;
  const row = list?.querySelector<HTMLElement>('.game-song.selected');
  if (!list || !row) return;
  if (focus)
    row.querySelector<HTMLButtonElement>('.game-song-select')?.focus({ preventScroll: true });
  const viewport = list.getBoundingClientRect();
  const box = row.getBoundingClientRect();
  if (box.top < viewport.top) list.scrollTop += box.top - viewport.top;
  else if (box.bottom > viewport.bottom) list.scrollTop += box.bottom - viewport.bottom;
}
async function moveSelection(index: number) {
  const next = songs.value[index];
  if (!next || catalog.pending.value) return;
  choose(next.row);
  await nextTick();
  revealSelection(true);
}
const mobile = ref(false);
const mobileQuery = typeof matchMedia === 'function' ? matchMedia('(max-width: 560px)') : null;
function syncMobile() {
  mobile.value = mobileQuery?.matches ?? false;
}
function openFilters() {
  Object.assign(draft.value, filter);
  validation.value = '';
  filtersOpen.value = true;
}
function applyDraft() {
  const previous = { ...filter };
  Object.assign(filter, draft.value);
  apply();
  if (filtersOpen.value) Object.assign(filter, previous);
}
onMounted(() => {
  document.addEventListener('pointerdown', outside);
  syncMobile();
  mobileQuery?.addEventListener('change', syncMobile);
});
watch(surfaceStyle, closeFilters);
watch(() => route.fullPath, closeFilters);
const selected = computed(
  () =>
    catalog.result.value?.items.find((row) => row.id === selection.value) ??
    catalog.result.value?.items[0] ??
    null,
);
const selectedDetail = computed(() =>
  detail.result.value?.chart.id === selected.value?.id ? detail.result.value : null,
);
// Read the clock in the renderer's watcher, not the plaza's render effect.
// A playing song emits a position on every animation frame.
const song = computed(() => selectedDetail.value && chartTrack(selectedDetail.value, true));
const previewTime = () =>
  preview.smooth.value
    ? chartTime(preview.player.value?.current ?? 0, song.value?.fillerSec ?? 0)
    : 0;
function seekPreview(seconds: number) {
  if (song.value) void preview.seek(song.value, seconds + song.value.fillerSec);
}
watch(
  song,
  (next, previous) => {
    // Switching the selected score must not leave the previous rhythm playing
    // under its new canvas. Leaving the plaza itself does not change selection.
    if (previous && previous.id !== next?.id && preview.matches(previous)) preview.close();
    preview.gameTrack.value = next;
    if (!next) return;
    if (autoplayId.value === next.id && autoplayPreview.value) {
      autoplayId.value = null;
      if (!preview.matches(next) || !preview.player.value?.playing) void preview.toggle(next);
    } else preview.offer(next);
  },
  { immediate: true },
);
const selectedTitles = computed(() => (selected.value ? preferredTitles(selected.value) : null));
const songs = computed(
  () =>
    catalog.result.value?.items.map((row) => {
      const titles = preferredTitles(row);
      const score = row.scoreTitle.trim();
      return {
        row,
        ...titles,
        subtitle: score !== titles.primary && score !== titles.secondary ? score : '',
      };
    }) ?? [],
);
const quickDifficulty = computed(() =>
  filter.difficulty_mode === 'type'
    ? filter.difficulty
    : filter.difficulty_mode === 'level' || filter.difficulty_mode === 'estimate'
      ? 'level'
      : '',
);
const difficultyOptions = computed(() => [
  {
    value: '',
    get label() {
      return tr('全部难度');
    },
  },
  ...(filter.difficulty_mode === 'level' || filter.difficulty_mode === 'estimate'
    ? [
        {
          value: 'level',
          label: tr(
            filter.difficulty_mode === 'estimate' ? '估计难度 {0}–{1}' : '定数 {0}–{1}',
            filter.level_min,
            filter.level_max,
          ),
          disabled: true,
        },
      ]
    : []),
  ...difficulties.map((value) => ({ value, label: value.toUpperCase() })),
]);
const palette = computed(() =>
  filter.difficulty_mode === 'type' ? filter.difficulty : (selected.value?.difficulty ?? 'master'),
);
const page = computed(() => catalog.result.value?.page ?? 1),
  pages = computed(() => catalog.result.value?.pages ?? 1);
async function load() {
  autoplayId.value = null;
  await catalog.load({
    ...filterQuery(parseFilter(route.query), pageFromQuery(route.query.page)),
    ...(random.value ? { random: '1', zone: allRandomZones.value ? 'all' : 'quality' } : {}),
    per_page: '12',
  });
  jump.value = page.value;
}
function apply() {
  validation.value = '';
  if (
    (filter.difficulty_mode === 'level' || filter.difficulty_mode === 'estimate') &&
    (!Number.isInteger(filter.level_min) ||
      !Number.isInteger(filter.level_max) ||
      filter.level_min < 1 ||
      filter.level_max > MAX_CHART_LEVEL ||
      filter.level_min > filter.level_max)
  ) {
    validation.value = tr('请输入有效的整数定数区间，最低值不能大于最高值。');
    return;
  }
  const query = filterQuery(filter);
  closeFilters();
  if (
    new URLSearchParams(query).toString() ===
    new URLSearchParams(
      filterQuery(parseFilter(route.query), pageFromQuery(route.query.page)),
    ).toString()
  )
    void load();
  else void router.push({ query: mergeCatalogQuery(route.query, query), hash: route.hash });
}
function difficulty(value: string) {
  if (value === 'level') return;
  filter.difficulty_mode = value ? 'type' : 'none';
  if (value) filter.difficulty = value as typeof filter.difficulty;
  apply();
}
function choose(row: Chart) {
  autoplayId.value = autoplayPreview.value ? row.id : null;
  if (selected.value?.id === row.id) {
    if (song.value) {
      autoplayId.value = null;
      void preview.toggle(song.value);
    }
    return;
  }
  selection.value = row.id;
  void nextTick(() => revealSelection());
}
function go(value: number) {
  if (Number.isInteger(value) && value >= 1 && value <= pages.value)
    void router.push({
      query: mergeCatalogQuery(route.query, filterQuery(parseFilter(route.query), value)),
      hash: route.hash,
    });
}
const plazaPath = route.path;
let restoreOnEntry = initialQuery !== route.query;
watch(
  () => route.query,
  () => {
    // During the route transition this page is still mounted. Loading a new
    // list here would clear the playing selection while leaving the plaza.
    if (route.path !== plazaPath) return;
    if (restoreOnEntry) {
      restoreOnEntry = false;
      void router.replace({ query: initialQuery, hash: route.hash });
      return;
    }
    Object.assign(filter, parseFilter(route.query));
    if (rememberFilters.value) saveCatalogQuery(rememberedCatalogQuery(route.query));
    void load();
  },
  { immediate: true },
);
watch(rememberFilters, (enabled) => {
  if (enabled) saveCatalogQuery(rememberedCatalogQuery(route.query));
});
watch(random, load);
watch(catalog.result, () => {
  // Reset only when a new result arrives, not when browsing the current songs.
  if (songList.value) songList.value.scrollTop = 0;
});
watch(autoplayPreview, (enabled) => {
  // Turning off automatic previews also cancels an in-flight selection's intent,
  // but never interrupts audio that the listener already chose to play.
  if (!enabled) autoplayId.value = null;
});
watch(
  () => selected.value?.id,
  (id) => {
    download.reset();
    if (id) void detail.load(id);
    else detail.reset();
  },
  { immediate: true },
);
watch(
  palette,
  (value) => {
    document.documentElement.dataset.gameDifficulty = value;
  },
  { immediate: true },
);
watch(theme, (value) => {
  if (value !== 'game') delete document.documentElement.dataset.gameDifficulty;
});
onBeforeUnmount(() => {
  if (song.value) preview.release(song.value);
  preview.gameTrack.value = null;
  document.removeEventListener('pointerdown', outside);
  mobileQuery?.removeEventListener('change', syncMobile);
  delete document.documentElement.dataset.gameDifficulty;
});
</script>
<template>
  <section
    class="game-plaza"
    :class="{ 'is-glass': surfaceStyle === 'glass' }"
    :aria-label="tr('游戏风格谱面广场')"
    :data-palette="palette"
  >
    <header class="game-plaza-heading">
      <h1 class="sr-only">{{ tr('谱面广场') }}</h1>
      <GlisseControl
        v-if="surfaceStyle === 'glass'"
        kind="segmented"
        :label="tr('谱面浏览方式')"
        :model-value="random ? 'random' : 'all'"
        :items="[
          { value: 'all', label: tr('全部谱面') },
          { value: 'random', label: tr('随机推荐') },
        ]"
        @update:model-value="(value) => (random = value === 'random')"
      />
      <div v-else class="game-mode-tabs" role="group" :aria-label="tr('谱面浏览方式')">
        <button :aria-pressed="!random" :class="{ active: !random }" @click="random = false">
          {{ tr('全部谱面') }}</button
        ><button :aria-pressed="random" :class="{ active: random }" @click="random = true">
          <AppIcon name="shuffle" :size="16" />{{ tr('随机推荐') }}
        </button>
      </div>
      <div class="game-toolbar">
        <form
          v-if="surfaceStyle === 'glass'"
          class="game-glass-search"
          role="search"
          @submit.prevent="apply"
        >
          <GlisseControl
            id="catalog-search"
            v-model="filter.q"
            kind="search"
            :label="tr('搜索曲名、谱师或标签')"
            :max-length="100"
            :placeholder="tr('曲名、谱师或 #标签')"
          />
          <GlisseControl kind="button" :label="tr('搜索')" type="submit" variant="filled" />
        </form>
        <form v-else class="game-search" role="search" @submit.prevent="apply">
          <AppIcon name="search" /><input
            id="catalog-search"
            v-model="filter.q"
            type="search"
            maxlength="100"
            :placeholder="tr('曲名、谱师或 #标签')"
            :aria-label="tr('搜索曲名、谱师或标签')"
          /><button class="game-submit" type="submit" :aria-label="tr('搜索')">
            <AppIcon name="arrow" :size="18" />
          </button>
        </form>
        <GlisseControl
          v-if="surfaceStyle === 'glass'"
          class="game-glass-difficulty"
          kind="select"
          :label="tr('难度快捷筛选')"
          :model-value="quickDifficulty"
          :items="difficultyOptions"
          @update:model-value="difficulty"
        />
        <GlisseControl
          v-if="surfaceStyle === 'glass'"
          kind="button"
          :label="tr('筛选与排序')"
          icon="filter"
          aria-haspopup="dialog"
          :aria-expanded="filtersOpen"
          @activate="openFilters"
        />
        <details
          v-else
          ref="filters"
          class="game-filters"
          @toggle="toggleFilters"
          @keydown.esc.prevent="cancelFilters"
        >
          <summary
            :aria-label="tr('筛选与排序')"
            :title="tr('筛选与排序')"
            :class="{
              filtered:
                filter.zone !== 'all' ||
                filter.sort !== 'new' ||
                filter.difficulty_mode === 'level' ||
                filter.difficulty_mode === 'estimate' ||
                !!filter.trait,
            }"
          >
            <AppIcon name="filter" :size="22" />
          </summary>
          <GameFilterFields v-model="draft" :validation="validation" @apply="applyDraft" />
        </details>
      </div>
      <GlisseSurface
        v-if="surfaceStyle === 'glass'"
        v-model:open="filtersOpen"
        :kind="mobile ? 'sheet' : 'modal'"
        :title="tr('筛选与排序')"
        class="game-glass-filter-overlay"
      >
        <GameFilterFields v-model="draft" :validation="validation" @apply="applyDraft" />
      </GlisseSurface>

      <div
        v-if="surfaceStyle !== 'glass'"
        class="game-difficulty-tabs"
        :aria-label="tr('难度快捷筛选')"
      >
        <button
          :aria-pressed="filter.difficulty_mode === 'none'"
          :class="{ active: filter.difficulty_mode === 'none' }"
          @click="difficulty('')"
        >
          {{ tr('全部') }}</button
        ><button
          v-for="item in difficulties"
          :key="item"
          :class="{ active: filter.difficulty_mode === 'type' && filter.difficulty === item }"
          :data-difficulty="item"
          :aria-label="item.toUpperCase()"
          :aria-pressed="quickDifficulty === item"
          @click="difficulty(item)"
        >
          <span class="game-difficulty-name">{{ item.toUpperCase() }}</span>
          <span class="game-difficulty-short" aria-hidden="true">{{
            item === 'append' ? 'APD' : item.toUpperCase().slice(0, 3)
          }}</span>
        </button>
      </div>
    </header>
    <div v-if="random" class="game-random-options">
      <label
        ><GlisseControl
          v-if="surfaceStyle === 'glass'"
          v-model="allRandomZones"
          kind="switch"
          :label="tr('包含全部分区')"
          @update:model-value="load"
        /><input
          v-else
          v-model="allRandomZones"
          type="checkbox"
          class="checkbox checkbox-sm"
          @change="load"
        />{{ tr('包含全部分区') }}</label
      ><span>{{ tr('默认从上架区抽取最多 5 首不重复谱面') }}</span
      ><UiButton
        class="btn btn-sm"
        :disabled="catalog.pending.value"
        :loading="catalog.pending.value"
        @click="load"
      >
        <AppIcon name="shuffle" />{{ tr('重新抽取') }}
      </UiButton>
    </div>
    <div class="game-selector">
      <section
        ref="songList"
        class="game-song-list"
        :aria-label="tr('谱面列表')"
        :aria-busy="catalog.pending.value"
      >
        <div v-if="catalog.error.value" class="game-list-state" role="alert">
          <AppIcon name="info" :size="28" />
          <p>{{ catalog.error.value }}</p>
          <UiButton class="btn" @click="load">{{ tr('重新加载') }}</UiButton>
        </div>
        <template v-else-if="songs.length"
          ><article
            v-for="({ row, primary, secondary, subtitle }, index) in songs"
            :key="row.id"
            class="game-song"
            :class="{ selected: selected?.id === row.id }"
            :data-difficulty="row.difficulty"
            :style="{ '--row-index': index }"
          >
            <GlisseSurface
              v-if="surfaceStyle === 'glass' && selected?.id === row.id"
              class="game-current-glass"
              aria-hidden="true"
            />
            <button
              class="game-song-select"
              :aria-pressed="selected?.id === row.id"
              :aria-label="tr('选择 {0}', primary)"
              @click="choose(row)"
              @keydown.up.prevent="moveSelection(index - 1)"
              @keydown.down.prevent="moveSelection(index + 1)"
              :title="[primary, secondary, subtitle].filter(Boolean).join(' · ')"
              :aria-description="row.difficulty.toUpperCase() + ' · ' + levelLabel(row)"
            ></button>
            <div class="game-song-layout">
              <div class="game-jacket-stack">
                <span class="game-level" :data-long="row.playLevel > 99"
                  ><small>{{
                    row.difficulty === 'append' ? 'APD' : row.difficulty.toUpperCase().slice(0, 3)
                  }}</small
                  >{{ levelLabel(row) }}</span
                ><span class="game-song-jacket" aria-hidden="true">
                  <CoverImage :src="row.coverUrl">
                    <AppIcon name="music" :size="24" />
                  </CoverImage>
                </span>
              </div>
              <div class="game-song-copy">
                <strong :title="primary">{{ primary }}</strong
                ><span class="game-song-subtitle" v-if="secondary">{{ secondary }}</span
                ><RouterLink
                  v-if="row.eventGroup"
                  class="game-event-link"
                  :to="{
                    path: '/event',
                    query: { id: row.eventGroup.eventId, track: row.eventGroup.track },
                  }"
                  :title="row.eventGroup.title"
                  ><AppIcon name="trophy" :size="14" />{{
                    row.eventGroup.count > 1
                      ? tr('同曲合集 ·') + ' ' + row.eventGroup.count + ' ' + tr('谱')
                      : tr('查看活动')
                  }}<AppIcon name="arrow" :size="14" /></RouterLink
                ><span class="game-song-subtitle" v-else-if="subtitle">{{ subtitle }}</span
                ><span class="game-song-meta"
                  ><span class="game-zone" :data-zone="row.zone">{{ zoneLabels[row.zone] }}</span
                  ><span><AppIcon name="heart" :size="14" />{{ row.likes }}</span
                  ><span
                    ><AppIcon name="star" :size="14" />{{
                      row.ratingAverage?.toFixed(1) ?? tr('暂无')
                    }}</span
                  >
                  <RouterLink class="game-song-author" :to="`/artist?id=${row.author.id}`"
                    ><PublicAvatar
                      :url="row.author.avatarUrl"
                      :name="row.author.username"
                      :verification="row.author.verificationType"
                      :size="20"
                    /><span
                      :title="[row.author, ...row.cocreators].map((p) => p.username).join('、')"
                      >{{ row.author.username
                      }}{{ row.cocreators.length ? ' +' + row.cocreators.length : '' }}</span
                    ></RouterLink
                  >
                </span>
                <button
                  v-if="selected?.id === row.id"
                  type="button"
                  class="game-pane-jump"
                  :aria-label="tr('跳到所选谱面预览')"
                  @click="jumpBetweenPanes(true)"
                >
                  <AppIcon name="play" :size="14" /> {{ tr('预览') }}
                </button>
              </div>
            </div>
          </article></template
        >
        <div v-else class="game-list-state" role="status">
          <AppIcon name="music" :size="32" />
          <p>
            {{
              catalog.pending.value ? tr('正在加载谱面…') : tr('没有符合条件的谱面，试试放宽筛选。')
            }}
          </p>
        </div>
        <div v-if="!random && catalog.result.value && pages > 1" class="game-pagination">
          <UiButton
            class="btn btn-circle"
            :disabled="page <= 1 || catalog.pending.value"
            :aria-label="tr('上一页')"
            @click="go(page - 1)"
          >
            <AppIcon name="arrow" class="rotate-arrow" /></UiButton
          ><span>{{ page }} / {{ pages }}</span
          ><UiButton
            class="btn btn-circle"
            :disabled="page >= pages || catalog.pending.value"
            :aria-label="tr('下一页')"
            @click="go(page + 1)"
          >
            <AppIcon name="arrow" />
          </UiButton>
          <form @submit.prevent="go(jump)">
            <label for="game-jump">{{ tr('跳至') }}</label
            ><GlisseControl
              v-if="surfaceStyle === 'glass'"
              id="game-jump"
              v-model="jump"
              kind="input"
              type="number"
              :label="tr('跳转页码')"
              :min="1"
              :max="pages"
              required
              class="game-glass-jump"
            /><input
              v-else
              id="game-jump"
              v-model.number="jump"
              class="input"
              type="number"
              min="1"
              :max="pages"
              required
            /><UiButton class="btn btn-sm" type="submit">{{ tr('前往') }}</UiButton>
          </form>
        </div>
      </section>
      <aside ref="previewPanel" tabindex="-1" class="game-deck" :aria-label="tr('所选谱面预览')">
        <div v-glass-panel class="game-chart-panel">
          <header>
            <button
              v-if="selected"
              type="button"
              class="game-pane-back"
              :aria-label="tr('返回所选曲目')"
              @click="jumpBetweenPanes(false)"
            >
              <AppIcon name="chevron-left" />
            </button>
            <AppIcon name="music" />
            <h2
              :title="
                [selectedTitles?.primary, selectedTitles?.secondary].filter(Boolean).join(' · ')
              "
            >
              {{ selectedTitles?.primary ?? tr('谱面预览') }}
            </h2>
            <span v-if="selected"
              >{{ selected.difficulty.toUpperCase() }} · {{ levelLabel(selected) }}</span
            >
          </header>
          <template v-if="selectedDetail">
            <VerticalPreview
              :key="selectedDetail.chart.id"
              :chart-id="selectedDetail.chart.id"
              :time="previewTime"
              @seek="seekPreview"
            />
            <p v-if="!song" class="game-panel-note">{{ tr('此谱面暂时没有可试听的音频。') }}</p>
            <UiButton v-else-if="!preview.smooth.value" class="btn" @click="preview.toggle(song)">
              <AppIcon name="music" :size="18" />{{ tr('试听所选谱面') }}
            </UiButton>
          </template>
          <div v-else class="game-list-state" role="status">
            <AppIcon name="music" :size="36" />
            <p>
              {{
                detail.pending.value
                  ? tr('正在读取所选谱面…')
                  : detail.error.value || tr('选择一首谱面开始预览')
              }}
            </p>
            <UiButton
              v-if="detail.error.value && selected"
              class="btn"
              @click="detail.load(selected.id)"
            >
              {{ tr('重新读取') }}
            </UiButton>
          </div>
        </div>
        <template v-if="selectedDetail">
          <div class="game-chart-actions">
            <UiLink class="btn btn-outline" :to="`/chart?id=${selectedDetail.chart.id}`"
              ><AppIcon name="music" />{{ tr('谱面详情') }}</UiLink
            ><UiLink
              class="btn btn-primary"
              variant="filled"
              :to="`/preview?id=${selectedDetail.chart.id}`"
              target="_blank"
              rel="noopener noreferrer"
              :title="tr('在新标签页打开 WebSekai')"
              ><AppIcon name="play" />{{ tr('3D 预览') }}</UiLink
            ><UiButton
              class="btn btn-outline"
              :disabled="download.pending.value"
              :loading="download.pending.value"
              @click="download.prepare(selectedDetail.chart.id)"
            >
              <AppIcon name="download" />{{ tr('准备下载') }}
            </UiButton>
          </div>
          <p v-if="download.error.value" class="inline-error" role="alert">
            {{ download.error.value }}
          </p>
          <UiLink
            v-if="download.result.value"
            class="btn btn-primary game-download-ready"
            variant="filled"
            layout-class="game-download-ready"
            :href="download.result.value.url"
            rel="noreferrer"
            referrerpolicy="no-referrer"
            >{{ tr('下载谱面 ZIP（链接短期有效）') }}</UiLink
          >
        </template>
        <footer class="game-panel-note">
          {{ autoplayPreview ? tr('点击歌曲后从中段试听；') : tr('选择谱面后可手动试听；')
          }}{{ tr('拖动纵向谱面可跳转。')
          }}<a :href="sourceUrl" download>{{ tr('前端源码 ZIP · AGPL-3.0') }}</a>
        </footer>
      </aside>
    </div>
  </section>
</template>
<style scoped>
.is-glass .game-toolbar {
  align-items: center;
  gap: 10px;
}
.game-glass-search {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1;
  min-width: 0;
}
.game-glass-search :deep(.lg-input) {
  width: 100%;
  max-width: none;
  min-width: 0;
}
.game-glass-difficulty {
  min-width: 0;
}
.is-glass .game-song.selected {
  isolation: isolate;
  background: none;
  border-color: transparent;
  box-shadow: none;
}
.game-current-glass {
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
}
.game-current-glass :deep(.glisse-surface-root),
.game-current-glass :deep(.lg-glass) {
  height: 100%;
}
.game-current-glass :deep(.lg-glass) {
  border-radius: 16px;
}
.is-glass .game-song.selected .game-song-copy strong {
  color: var(--color-primary);
}
.game-glass-filter-overlay :deep([data-glisse-vue-slot]) {
  min-width: 0;
}
.game-glass-jump {
  flex: 0 1 76px;
  width: 76px;
  min-width: 0;
}
.game-glass-jump :deep(.lg-input) {
  width: 100%;
  min-width: 0;
}
.is-glass .game-deck {
  container-type: inline-size;
}
.is-glass .game-chart-actions {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.game-chart-actions :deep(.lg-button) {
  width: 100%;
}
@container (max-width: 422px) {
  .is-glass .game-chart-actions {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .game-chart-actions :deep(.ui-action) {
    grid-column: 1 / -1;
  }
}
@media (max-width: 699px) {
  .is-glass .game-toolbar {
    flex-wrap: wrap;
    justify-content: space-between;
  }
  .game-glass-search {
    flex-basis: 100%;
  }
  .game-glass-difficulty {
    flex: 1;
  }
  .game-glass-difficulty :deep(.lg-select) {
    width: 100%;
  }
  .is-glass .game-toolbar > :last-child {
    flex: none;
    white-space: nowrap;
  }
}
</style>
