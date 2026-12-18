<script setup lang="ts">
import { vGlassPanel } from '../glass/glassPanel';
import UiLink from '../../components/UiLink.vue';

import AppIcon from '../../components/AppIcon.vue';
import ArtistPagination from '../artists/ArtistPagination.vue';
import CommunitySearch from './CommunitySearch.vue';
import CommunityState from './CommunityState.vue';
import { dateText, phaseLabel } from './query';
import { useCommunityList } from './useCommunityList';
const { filter, content, page, pages, refresh, apply, go } = useCommunityList('events');
</script>
<template>
  <header class="page-heading">
    <div>
      <h1>社区活动</h1>
      <p class="community-subtitle">发现主题征集与优质谱面。</p>
    </div>
    <span v-if="content.result.value" class="result-count"
      >{{ content.result.value.total }} 个活动</span
    >
  </header>
  <CommunitySearch v-model="filter" kind="events" :pending="content.pending.value" @apply="apply" />
  <CommunityState
    :pending="content.pending.value"
    :error="content.error.value"
    :empty="!content.result.value?.items.length"
    empty-title="暂无符合条件的活动"
    empty-description="试试其他关键词或活动状态。"
    icon="trophy"
    @retry="refresh"
  >
    <div class="event-grid">
      <article
        v-for="item in content.result.value?.items"
        :key="item.id"
        v-glass-panel
        class="event-card"
      >
        <div class="event-card-top">
          <AppIcon name="trophy" :size="26" /><span
            class="community-phase"
            :class="`phase-${item.phase}`"
            >{{ phaseLabel[item.phase] }}</span
          >
        </div>
        <h2>
          <RouterLink :to="{ path: '/event', query: { id: item.id } }">{{ item.title }}</RouterLink>
        </h2>
        <p class="event-summary">{{ item.summary || '暂未提供活动简介。' }}</p>
        <p class="event-dates">
          <AppIcon name="calendar" :size="16" />{{ dateText(item.startsAt) }} —
          {{ dateText(item.endsAt) }}
        </p>
        <div class="event-card-bottom">
          <span class="community-muted">{{ item.entryCount }} 个公开参赛谱面</span
          ><UiLink class="btn btn-ghost btn-sm" :to="{ path: '/event', query: { id: item.id } }"
            >查看活动<AppIcon name="arrow" :size="16"
          /></UiLink>
        </div>
      </article>
    </div>
  </CommunityState>
  <ArtistPagination
    v-if="content.result.value"
    :page="page"
    :pages="pages"
    :pending="content.pending.value"
    label="活动分页"
    @navigate="go"
  />
</template>
<style scoped>
.event-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
}
.event-card {
  display: flex;
  flex-direction: column;
  padding: 26px;
  border: 1px solid var(--color-base-300);
  border-radius: 14px;
  background: var(--color-base-100);
  min-width: 0;
}
.event-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 22px;
  color: var(--color-primary);
}
.event-card h2 {
  margin: 0 0 10px;
  overflow-wrap: anywhere;
}
.event-card h2 a:hover {
  color: var(--color-primary);
}
.event-summary {
  white-space: pre-line;
  overflow-wrap: anywhere;
  margin: 0 0 24px;
  flex: 1;
}
.event-dates {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.75rem;
  color: color-mix(in srgb, var(--color-base-content) 65%, transparent);
}
.event-card-bottom {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  border-top: 1px solid var(--color-base-300);
  padding-top: 14px;
  margin-top: 14px;
}
@media (max-width: 650px) {
  .event-grid {
    grid-template-columns: 1fr;
    gap: 16px;
  }
  .event-card {
    padding: 22px;
  }
}
</style>
