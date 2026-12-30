<script setup lang="ts">
import { tr } from '../../i18n';

import { vGlassPanel } from '../glass/glassPanel';
import UiLink from '../../components/UiLink.vue';

import EventBanner from './EventBanner.vue';
import { modeLabels, type EventMode } from './eventProfile';
import AppIcon from '../../components/AppIcon.vue';
import ArtistPagination from '../artists/ArtistPagination.vue';
import CommunitySearch from './CommunitySearch.vue';
import CommunityState from './CommunityState.vue';
import { dateText, phaseLabel } from './query';
import { useCommunityList } from './useCommunityList';
const { filter, content, page, pages, refresh, apply, go } = useCommunityList('events');
function chooseMode(mode?: EventMode) {
  filter.value = { ...filter.value, mode };
  apply();
}
</script>
<template>
  <header class="page-heading">
    <div>
      <h1>{{ tr('社区活动') }}</h1>
      <p class="community-subtitle">{{ tr('选择活动，查看参赛作品与报名规则。') }}</p>
    </div>
    <span v-if="content.result.value" class="result-count"
      >{{ content.result.value.total }} {{ tr('个活动') }}</span
    >
  </header>
  <CommunitySearch v-model="filter" kind="events" :pending="content.pending.value" @apply="apply" />
  <div class="event-modes" role="group" :aria-label="tr('活动类型')">
    <button type="button" :aria-pressed="!filter.mode" @click="chooseMode()">
      {{ tr('全部') }}
    </button>
    <button
      v-for="(label, mode) in modeLabels"
      :key="mode"
      type="button"
      :aria-pressed="filter.mode === mode"
      @click="chooseMode(mode)"
    >
      {{ label }}
    </button>
  </div>
  <CommunityState
    :pending="content.pending.value"
    :error="content.error.value"
    :empty="!content.result.value?.items.length"
    :empty-title="tr('暂无符合条件的活动')"
    :empty-description="tr('试试其他关键词或活动状态。')"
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
        <RouterLink
          class="event-card-banner"
          :to="{ path: '/event', query: { id: item.id } }"
          :aria-label="tr('打开活动：') + item.title"
          tabindex="-1"
        >
          <EventBanner
            compact
            :banner-url="item.profile?.bannerUrl"
            :title-image-url="item.profile?.titleImageUrl"
          />
        </RouterLink>
        <div class="event-card-top">
          <span class="event-kind"
            ><AppIcon :name="item.profile?.mode === 'limited' ? 'music' : 'trophy'" :size="17" />{{
              modeLabels[item.profile?.mode ?? 'open']
            }}</span
          ><span
            class="community-phase"
            :class="`phase-${item.concealed ? 'upcoming' : item.phase}`"
            >{{ item.concealed ? tr('待公布') : phaseLabel[item.phase] }}</span
          >
        </div>
        <h2>
          <RouterLink :to="{ path: '/event', query: { id: item.id } }">{{ item.title }}</RouterLink>
        </h2>
        <p class="event-summary">
          {{
            item.concealed
              ? tr('{0} 公布（北京时间）', item.policy?.revealAt ?? '')
              : item.profile?.theme ||
                item.profile?.songs.join(' / ') ||
                item.summary ||
                tr('暂未提供活动简介。')
          }}
        </p>
        <p class="event-dates">
          <AppIcon name="calendar" :size="16" />{{ dateText(item.startsAt) }} —
          {{ dateText(item.endsAt) }}
        </p>
        <div class="event-card-bottom">
          <span v-if="item.policy?.sealed && item.phase !== 'ended'" class="community-muted">{{
            tr('截止统一公开')
          }}</span>
          <span v-else-if="item.concealed" class="community-muted">{{ tr('暂未开放投稿') }}</span
          ><span v-else class="community-muted"
            >{{ item.entryCount }} {{ tr('个公开参赛谱面') }}</span
          ><UiLink class="btn btn-ghost btn-sm" :to="{ path: '/event', query: { id: item.id } }"
            >{{ tr('查看活动') }}<AppIcon name="arrow" :size="16"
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
    :label="tr('活动分页')"
    @navigate="go"
  />
</template>
<style scoped>
.event-modes,
.event-kind {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.85rem;
  font-weight: 650;
}
.event-modes {
  flex-wrap: wrap;
  gap: 4px;
  margin: 0 0 20px;
  border-bottom: 1px solid var(--surface-border);
}
.event-modes button {
  padding: 10px clamp(6px, 1vw, 16px);
  cursor: pointer;
  border-bottom: 3px solid transparent;
}
.event-modes button:hover,
.event-modes button[aria-pressed='true'] {
  color: var(--color-primary);
  border-color: currentColor;
}
.event-card-banner {
  display: block;
  margin-inline: calc(-1 * var(--pad));
}
.event-card-banner:focus-visible {
  outline-offset: -3px;
}

.event-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
}
.event-card {
  display: flex;
  flex-direction: column;
  --pad: clamp(16px, 2vw, 24px);
  padding: 0 var(--pad) var(--pad);
  overflow: hidden;
  border: 1px solid var(--color-base-300);
  border-radius: var(--radius-panel);
  background: var(--color-base-100);
  min-width: 0;
}
.event-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-block: 18px 10px;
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
  margin: 0 0 16px;
  display: -webkit-box;
  overflow: hidden;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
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
}
</style>
