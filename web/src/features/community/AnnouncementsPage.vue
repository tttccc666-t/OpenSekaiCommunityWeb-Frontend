<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import ReleaseDot from './ReleaseDot.vue';
import ReleaseNotes from './ReleaseNotes.vue';
import { tr } from '../../i18n';

import { vGlassPanel } from '../glass/glassPanel';
import UiLink from '../../components/UiLink.vue';

import AppIcon from '../../components/AppIcon.vue';
import ArtistPagination from '../artists/ArtistPagination.vue';
import CommunitySearch from './CommunitySearch.vue';
import CommunityState from './CommunityState.vue';
import { dateText } from './query';
import { useCommunityList } from './useCommunityList';
const { filter, content, page, pages, refresh, apply, go } = useCommunityList('announcements');
const route = useRoute();
const updates = computed(() => route.query.tab === 'updates');
</script>
<template>
  <header class="page-heading">
    <div>
      <h1>{{ updates ? tr('更新日志') : tr('站点公告') }}</h1>
      <p v-if="!updates" class="community-subtitle">{{ tr('社区动态、更新与重要说明。') }}</p>
    </div>
    <UiLink v-if="updates" to="/announcements" class="btn btn-outline"
      ><AppIcon name="chevron-left" />{{ tr('全部公告') }}</UiLink
    >
    <div v-else class="release-links">
      <span v-if="content.result.value" class="result-count"
        >{{ content.result.value.total }} {{ tr('篇公告') }}</span
      >
      <RouterLink class="btn btn-outline" to="/announcements?tab=updates"
        ><AppIcon name="clock" />{{ tr('更新日志') }}<ReleaseDot
      /></RouterLink>
    </div>
  </header>
  <ReleaseNotes v-if="updates" />
  <template v-else>
    <CommunitySearch
      v-model="filter"
      kind="announcements"
      :pending="content.pending.value"
      @apply="apply"
    />
    <CommunityState
      :pending="content.pending.value"
      :error="content.error.value"
      :empty="!content.result.value?.items.length"
      :empty-title="tr('暂无符合条件的公告')"
      :empty-description="tr('可更换搜索关键词，或稍后回来看看。')"
      icon="bell"
      @retry="refresh"
    >
      <div class="announcement-list">
        <article
          v-for="item in content.result.value?.items"
          :key="item.id"
          v-glass-panel
          class="announcement-card"
        >
          <div class="announcement-symbol"><AppIcon name="bell" :size="22" /></div>
          <div class="announcement-copy">
            <h2>
              <RouterLink :to="{ path: '/announcement', query: { id: item.id } }">{{
                item.title
              }}</RouterLink>
            </h2>
            <p v-if="item.excerpt" class="announcement-excerpt">{{ item.excerpt }}</p>
            <div class="community-meta">
              <span>{{ item.author.username }}</span
              ><time :datetime="item.createdAt.replace(' ', 'T')">{{
                dateText(item.createdAt, true)
              }}</time>
            </div>
          </div>
          <UiLink
            class="btn btn-ghost btn-square"
            :to="{ path: '/announcement', query: { id: item.id } }"
            :aria-label="tr('阅读公告：{0}', item.title)"
            ><AppIcon name="arrow"
          /></UiLink>
        </article>
      </div>
    </CommunityState>
    <ArtistPagination
      v-if="content.result.value"
      :page="page"
      :pages="pages"
      :pending="content.pending.value"
      :label="tr('公告分页')"
      @navigate="go"
    />
  </template>
</template>
<style scoped>
.page-heading {
  flex-wrap: wrap;
  overflow-wrap: anywhere;
}
.release-links {
  display: flex;
  gap: 1rem;
  align-items: center;
  flex-wrap: wrap;
}
.announcement-list {
  display: grid;
  gap: 14px;
}
.announcement-card {
  display: flex;
  align-items: start;
  gap: 18px;
  padding: 24px;
  border: 1px solid var(--color-base-300);
  border-radius: 14px;
  background: var(--color-base-100);
}
.announcement-symbol {
  display: grid;
  place-items: center;
  flex: 0 0 42px;
  height: 42px;
  border-radius: 12px;
  background: var(--color-secondary);
  color: var(--color-secondary-content);
}
.announcement-copy {
  flex: 1;
  min-width: 0;
}
.announcement-copy h2 {
  margin: 0 0 8px;
  overflow-wrap: anywhere;
}
.announcement-copy h2 a:hover {
  color: var(--color-primary);
}
.announcement-excerpt {
  margin: 0 0 14px;
  line-height: 1.8;
  color: color-mix(in srgb, var(--color-base-content) 76%, transparent);
  overflow-wrap: anywhere;
}
@media (max-width: 560px) {
  .announcement-card {
    gap: 12px;
    padding: 18px 14px;
  }
  .announcement-symbol {
    display: none;
  }
  .announcement-copy h2 {
    font-size: 1.0625rem;
  }
}
</style>
