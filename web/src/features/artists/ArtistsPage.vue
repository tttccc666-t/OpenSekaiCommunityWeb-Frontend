<script setup lang="ts">
import { tr } from '../../i18n';

import UiButton from '../../components/UiButton.vue';

import { computed, reactive, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import GlisseControl from '../glass/GlisseControl.vue';
import { surfaceStyle } from '../../lib/preferences';
import ArtistCard from './ArtistCard.vue';
import ArtistPagination from './ArtistPagination.vue';
import { artistsQuery, pageFromQuery, parseArtistsFilter } from './query';
import { useArtists } from './useArtists';

const route = useRoute();
const router = useRouter();
const filter = reactive(parseArtistsFilter(route.query));
const artists = useArtists();
const page = computed(() => artists.result.value?.page ?? pageFromQuery(route.query.page));
const pages = computed(() => artists.result.value?.pages ?? 1);

async function refresh() {
  await artists.load(
    artistsQuery(parseArtistsFilter(route.query), pageFromQuery(route.query.page)),
  );
}
function apply() {
  const next = artistsQuery(filter);
  if (
    JSON.stringify(next) ===
    JSON.stringify(artistsQuery(parseArtistsFilter(route.query), pageFromQuery(route.query.page)))
  )
    void refresh();
  else void router.push({ path: '/artists', query: next });
}
function go(target: number) {
  void router.push({
    path: '/artists',
    query: artistsQuery(parseArtistsFilter(route.query), target),
  });
}
watch(
  () => route.query,
  () => {
    Object.assign(filter, parseArtistsFilter(route.query));
    void refresh();
  },
  { immediate: true },
);
</script>
<template>
  <header class="page-heading">
    <div>
      <h1>{{ tr('社区谱师') }}</h1>
      <p class="artists-introduction">{{ tr('认识创作者，发现更多好谱面。') }}</p>
    </div>
  </header>
  <section class="artists-directory" aria-labelledby="artists-title">
    <form class="artists-filters" @submit.prevent="apply">
      <GlisseControl
        v-if="surfaceStyle === 'glass'"
        v-model="filter.q"
        kind="search"
        class="artists-glass-search"
        :label="tr('搜索谱师昵称或简介')"
        :placeholder="tr('搜索谱师昵称或简介')"
        :max-length="100"
      />
      <label v-else class="search-field input"
        ><AppIcon name="search" /><input
          v-model="filter.q"
          type="search"
          maxlength="100"
          :placeholder="tr('搜索谱师昵称或简介')"
          :aria-label="tr('搜索谱师昵称或简介')"
      /></label>
      <label class="filter-field"
        ><span>{{ tr('排序') }}</span
        ><GlisseControl
          v-if="surfaceStyle === 'glass'"
          v-model="filter.sort"
          kind="select"
          :label="tr('谱师排序')"
          :items="[
            { value: 'charts', label: tr('公开谱面最多') },
            { value: 'new', label: tr('最近加入') },
            { value: 'name', label: tr('昵称排序') },
          ]"
        /><select v-else v-model="filter.sort" class="select">
          <option value="charts">{{ tr('公开谱面最多') }}</option>
          <option value="new">{{ tr('最近加入') }}</option>
          <option value="name">{{ tr('昵称排序') }}</option>
        </select></label
      >
      <label class="artists-verified-filter"
        ><GlisseControl
          v-if="surfaceStyle === 'glass'"
          v-model="filter.yellow_only"
          kind="switch"
          :label="tr('仅黄 V 认证')"
        /><input
          v-else
          v-model="filter.yellow_only"
          class="checkbox checkbox-sm"
          type="checkbox"
        /><span>{{ tr('仅黄 V 认证') }}</span></label
      >
      <UiButton variant="filled" class="btn btn-primary" type="submit"
        ><AppIcon name="search" />{{ tr('搜索谱师') }}</UiButton
      >
    </form>
    <div class="section-heading">
      <h2 id="artists-title">
        {{ parseArtistsFilter(route.query).q ? tr('搜索结果') : tr('发现谱师') }}
      </h2>
      <span v-if="artists.result.value" class="result-count" role="status"
        >{{ artists.result.value.total }} {{ tr('位谱师') }}</span
      >
    </div>
    <div class="artists-results" :aria-busy="artists.pending.value">
      <div v-if="artists.error.value" class="error-state" role="alert">
        <AppIcon name="info" :size="30" />
        <h3>{{ tr('暂时没有加载成功') }}</h3>
        <p>{{ artists.error.value }}</p>
        <UiButton class="btn btn-outline" @click="refresh">{{ tr('重新加载') }}</UiButton>
      </div>
      <div v-else-if="artists.pending.value" class="loading-row" role="status">
        <span class="loading loading-spinner" />{{ tr('正在加载谱师…') }}
      </div>
      <div v-else-if="artists.result.value?.items.length" class="artists-grid">
        <ArtistCard
          v-for="artist in artists.result.value.items"
          :key="artist.id"
          :artist="artist"
        />
      </div>
      <div v-else class="empty-state">
        <AppIcon name="users" :size="32" />
        <h3>{{ tr('没有找到符合条件的谱师') }}</h3>
        <p>{{ tr('试试其他昵称或简介关键词，或取消认证筛选。') }}</p>
      </div>
    </div>
    <ArtistPagination
      v-if="artists.result.value"
      :page="page"
      :pages="pages"
      :pending="artists.pending.value"
      :label="tr('谱师分页')"
      @navigate="go"
    />
  </section>
</template>
<style scoped>
.artists-introduction {
  margin: 6px 0 0;
  font-size: 0.8125rem;
  color: color-mix(in srgb, var(--color-base-content) 60%, transparent);
}
.artists-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: 12px;
  margin-bottom: 30px;
}
.artists-glass-search {
  flex: 1;
  min-width: min(260px, 100%);
}
.artists-glass-search :deep(.lg-input) {
  max-width: none;
  width: 100%;
}
.artists-verified-filter {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 42px;
  padding-inline: 6px;
  font-size: 0.75rem;
  white-space: nowrap;
}
.artists-results {
  min-height: 220px;
}
.artists-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px;
}
@media (min-width: 1550px) {
  .artists-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
@media (max-width: 1120px) {
  .artists-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.tablet-layout .artists-directory {
  container: artist-directory / inline-size;
}
.tablet-layout .artists-grid {
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 256px), 1fr));
  gap: var(--catalog-gap, 16px);
}
.tablet-layout .artists-filters {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto auto;
  align-items: center;
  margin-bottom: 22px;
}
.tablet-layout .filter-field {
  grid-template-columns: auto 10.5rem;
  align-items: center;
  gap: 8px;
  font-size: 0.8125rem;
}
.tablet-layout .artists-verified-filter {
  min-height: 44px;
  font-size: 0.875rem;
}
.tablet-layout .search-field,
.tablet-layout .artists-glass-search {
  width: 100%;
  min-width: 0;
}
.tablet-layout .search-field input {
  font-size: 1rem;
}
/* Keep all three actions together rather than wrapping just the submit button. */
@container artist-directory (max-width: 760px) {
  .artists-directory .artists-filters {
    grid-template-columns: 1fr auto auto;
    row-gap: 10px;
  }
  .artists-filters > :first-child {
    grid-column: 1 / -1;
  }
  .artists-filters .filter-field {
    justify-content: start;
  }
}
@media (max-width: 560px) {
  .artists-grid {
    grid-template-columns: 1fr;
    gap: 16px;
  }
  .artists-filters {
    gap: 10px;
  }
  .artists-verified-filter {
    flex: 1;
  }
  .artists-filters > .btn {
    width: 100%;
  }
  .artists-glass-search {
    flex-basis: 100%;
  }
  .artists-glass-search :deep(input) {
    font-size: 1rem;
  }
}
</style>
