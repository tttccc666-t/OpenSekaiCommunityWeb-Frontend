<script setup lang="ts">
import { vGlassPanel } from '../glass/glassPanel';
import UiButton from '../../components/UiButton.vue';

import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import ArtistPagination from '../artists/ArtistPagination.vue';
import ChartCard from '../catalog/ChartCard.vue';
import CommunityState from './CommunityState.vue';
import SafeMarkdown from './SafeMarkdown.vue';
import EventParticipation from '../event-actions/EventParticipation.vue';
import { dateText, detailId, pageNumber, parseListFilter, phaseLabel } from './query';
import { useCommunity } from './useCommunity';
const route = useRoute();
const router = useRouter();
const content = useCommunity('event');
const id = computed(() => detailId(route.query.id));
const event = computed(() => content.result.value?.event);
const entries = computed(() => content.result.value?.entries);
const q = ref('');
const reviewLabels = { pending: '待评审', approved: '已通过', rejected: '未通过' };
function query(page = 1, search = q.value) {
  return {
    id: String(id.value),
    page: String(page),
    per_page: '12',
    ...(search.trim() ? { q: Array.from(search.trim()).slice(0, 100).join('') } : {}),
  };
}
function refresh() {
  if (id.value)
    return content.load(query(pageNumber(route.query.page), parseListFilter(route.query).q));
  content.reset();
}
function apply() {
  const next = query();
  if (
    JSON.stringify(next) ===
    JSON.stringify(query(pageNumber(route.query.page), parseListFilter(route.query).q))
  )
    void refresh();
  else void router.push({ path: '/event', query: next });
}
function go(page: number) {
  void router.push({ path: '/event', query: query(page, parseListFilter(route.query).q) });
}
watch(
  () => route.query,
  () => {
    q.value = parseListFilter(route.query).q;
    void refresh();
  },
  { immediate: true },
);
</script>
<template>
  <RouterLink to="/events" class="community-back"
    ><AppIcon name="arrow" :size="16" />全部活动</RouterLink
  >
  <CommunityState
    :pending="content.pending.value && !event"
    :error="id ? (!event ? content.error.value : '') : '活动链接不完整，请从活动列表重新打开。'"
    :empty="!event"
    empty-title="活动不可用"
    empty-description="这个活动可能已被移除。"
    icon="trophy"
    @retry="refresh"
  >
    <template v-if="event">
      <section v-glass-panel class="community-panel event-introduction">
        <header class="community-detail-heading">
          <span class="community-phase" :class="`phase-${event.phase}`">{{
            phaseLabel[event.phase]
          }}</span>
          <h1>{{ event.title }}</h1>
          <div class="community-meta">
            <span
              ><AppIcon name="calendar" :size="16" />{{ dateText(event.startsAt, true) }} —
              {{ dateText(event.endsAt, true) }}</span
            ><span>{{ event.entryCount }} 个公开参赛谱面</span>
          </div>
        </header>
        <p class="event-description">{{ event.summary || '暂未提供活动简介。' }}</p>
      </section>
      <EventParticipation :key="event.id" :event-id="event.id" @joined="refresh" />
      <section
        v-if="event.phase === 'ended'"
        v-glass-panel
        class="community-panel event-results"
        aria-labelledby="event-results-title"
      >
        <h2 id="event-results-title"><AppIcon name="trophy" />活动结果</h2>
        <SafeMarkdown v-if="event.resultsMarkdown" :source="event.resultsMarkdown" />
        <p v-else class="community-muted">活动已结束，暂未发布结果说明。</p>
      </section>
      <section aria-labelledby="event-entries-title">
        <div class="section-heading">
          <h2 id="event-entries-title">参赛谱面</h2>
          <span v-if="entries" class="result-count">{{ entries.total }} 个谱面</span>
        </div>
        <form class="event-entry-search" role="search" @submit.prevent="apply">
          <label class="search-field input"
            ><AppIcon name="search" /><input
              v-model="q"
              type="search"
              maxlength="100"
              placeholder="搜索参赛曲名或谱师"
              aria-label="搜索参赛曲名或谱师" /></label
          ><UiButton
            variant="filled"
            class="btn btn-primary"
            type="submit"
            :disabled="content.pending.value"
          >
            搜索
          </UiButton>
        </form>
        <CommunityState
          :pending="content.pending.value"
          :error="content.error.value"
          :empty="!entries?.items.length"
          empty-title="暂无符合条件的参赛谱面"
          empty-description="目前没有匹配的公开参赛作品，可更换关键词再试。"
          icon="music"
          @retry="refresh"
          ><div class="event-entry-grid">
            <div v-for="entry in entries?.items" :key="entry.chart.id" class="event-entry">
              <ChartCard :chart="entry.chart" />
              <div class="entry-meta">
                <span>提交于 {{ dateText(entry.submittedAt) }}</span
                ><template v-if="event.phase === 'ended'"
                  ><span v-if="entry.reviewStatus">{{ reviewLabels[entry.reviewStatus] }}</span
                  ><span v-if="entry.reviewScore !== null"
                    >评审分数 {{ entry.reviewScore }}</span
                  ></template
                >
              </div>
            </div>
          </div></CommunityState
        >
        <ArtistPagination
          v-if="entries"
          :page="entries.page"
          :pages="entries.pages"
          :pending="content.pending.value"
          label="参赛谱面分页"
          @navigate="go"
        />
      </section>
    </template>
  </CommunityState>
</template>
<style scoped>
.event-introduction {
  margin-bottom: 22px;
}
.event-introduction .community-phase {
  margin-bottom: 16px;
}
.event-introduction .community-meta > span {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.event-description {
  white-space: pre-line;
  overflow-wrap: anywhere;
  margin: 0;
}
.event-results {
  margin-block: 24px 32px;
}
.event-results h2 {
  display: flex;
  gap: 10px;
  align-items: center;
  margin-bottom: 20px;
}
.event-entry-search {
  display: flex;
  gap: 10px;
  margin-bottom: 22px;
}
.event-entry-search .search-field {
  flex: 1;
}
.event-entry-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 22px;
}
.event-entry {
  min-width: 0;
}
.entry-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  font-size: 0.6875rem;
  color: color-mix(in srgb, var(--color-base-content) 62%, transparent);
  padding: 10px 3px;
}
@media (min-width: 1550px) {
  .event-entry-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
@media (max-width: 1120px) {
  .event-entry-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 560px) {
  .event-entry-grid {
    gap: 16px 12px;
  }
  .event-introduction .community-meta {
    flex-direction: column;
  }
}
</style>
