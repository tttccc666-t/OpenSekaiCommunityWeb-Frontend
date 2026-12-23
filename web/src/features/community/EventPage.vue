<script setup lang="ts">
import { vGlassPanel } from '../glass/glassPanel';
import UiButton from '../../components/UiButton.vue';
import { computed, ref, watch, nextTick } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import ArtistPagination from '../artists/ArtistPagination.vue';
import ChartCard from '../catalog/ChartCard.vue';
import CommunityState from './CommunityState.vue';
import SafeMarkdown from './SafeMarkdown.vue';
import EventParticipation from '../event-actions/EventParticipation.vue';
import EventBanner from './EventBanner.vue';
import { modeLabels } from './eventProfile';
import { dateText, detailId, pageNumber, parseListFilter, phaseLabel } from './query';
import { useCommunity } from './useCommunity';
const route = useRoute();
const router = useRouter();
const content = useCommunity('event');
const id = computed(() => detailId(route.query.id));
const event = computed(() => content.result.value?.event);
const entries = computed(() => content.result.value?.entries);
const mode = computed(() => event.value?.profile?.mode ?? 'open');
const songs = computed(() => event.value?.profile?.songs ?? []);
const track = computed(() => detailId(route.query.track) ?? 0);
const tabs = computed(() => [
  { key: 'entries', label: '参赛谱面' },
  { key: 'rules', label: '活动规则' },
  { key: 'join', label: '我的报名' },
  ...(event.value?.phase === 'ended' ? [{ key: 'results', label: '活动结果' }] : []),
]);
const active = computed(
  () => tabs.value.find((tab) => tab.key === route.query.view)?.key ?? 'entries',
);
const panel = ref<HTMLElement>();
const showParticipation = ref(false);
const q = ref('');
const shared = ref('');
const reviewLabels = { pending: '待评审', approved: '已通过', rejected: '未通过' };
function query(page = 1, search = q.value, song = track.value) {
  return {
    id: String(id.value),
    page: String(page),
    per_page: '12',
    ...(song ? { track: String(song) } : {}),
    ...(search.trim() ? { q: Array.from(search.trim()).slice(0, 100).join('') } : {}),
  };
}
function tabLink(key: string) {
  return { path: '/event', query: { ...route.query, view: key === 'entries' ? undefined : key } };
}
const applied = computed(() => parseListFilter(route.query).q);
function refresh() {
  if (id.value) return content.load(query(pageNumber(route.query.page), applied.value));
  content.reset();
}
function apply() {
  if (q.value.trim() === applied.value && pageNumber(route.query.page) === 1) void refresh();
  else void router.push({ path: '/event', query: query() });
}
function go(page: number) {
  void router.push({ path: '/event', query: query(page, applied.value), hash: '#event-content' });
}
async function openPanel(view: string) {
  await router.push(tabLink(view));
  await nextTick();
  focusPanel();
}
function focusPanel() {
  panel.value?.scrollIntoView({ block: 'start' });
  panel.value?.focus({ preventScroll: true });
}
async function share() {
  const href = router.resolve({ path: '/event', query: { id: String(id.value) } }).href;
  const url = new URL(href, location.href).href;
  try {
    await navigator.clipboard.writeText(url);
    shared.value = '活动链接已复制';
  } catch {
    shared.value = url;
  }
}
watch(id, () => {
  showParticipation.value = false;
  shared.value = '';
});
// The section doesn't exist yet when the router restores the post-login URL.
// Only scroll on first load, not when the list refreshes after a submission.
watch(
  () => event.value?.id,
  (loaded) => {
    if (loaded && active.value === 'join') focusPanel();
  },
  { flush: 'post' },
);
watch(
  [active, id],
  () => {
    if (active.value === 'join') showParticipation.value = true;
  },
  { immediate: true },
);
watch(
  [id, track, applied, () => route.query.page],
  () => {
    q.value = applied.value;
    void refresh();
  },
  { immediate: true },
);
watch(
  [event, () => route.fullPath],
  () => {
    if (event.value && route.path === '/event')
      document.title = event.value.title + ' · OpenSekai Community Web';
  },
  { flush: 'post' },
);
</script>
<template>
  <div class="event-nav">
    <RouterLink to="/events" class="community-back"
      ><AppIcon name="arrow" :size="16" />全部活动</RouterLink
    >
    <button v-if="event" type="button" class="event-share" @click="share">
      <AppIcon name="link" :size="16" />复制活动链接
    </button>
  </div>
  <p v-if="shared" role="status" class="share-status">{{ shared }}</p>
  <CommunityState
    :pending="content.pending.value && !event"
    :error="id ? (!event ? content.error.value : '') : '活动链接不完整，请从活动列表重新打开。'"
    :empty="!event"
    empty-title="活动不可用"
    empty-description="这个活动可能已被移除。"
    icon="trophy"
    @retry="refresh"
  >
    <article v-if="event" class="event-special">
      <EventBanner
        :banner-url="event.profile?.bannerUrl"
        :title-image-url="event.profile?.titleImageUrl"
      />
      <header class="event-overview">
        <div class="event-name">
          <h1>{{ event.title }}</h1>
          <span class="community-phase" :class="'phase-' + event.phase">{{
            phaseLabel[event.phase]
          }}</span>
        </div>
        <UiButton
          v-if="event.phase !== 'unknown'"
          class="btn btn-primary event-cta"
          variant="filled"
          type="button"
          @click="
            openPanel(
              event.phase === 'active' ? 'join' : event.phase === 'ended' ? 'results' : 'rules',
            )
          "
        >
          <AppIcon
            :name="event.phase === 'ended' ? 'trophy' : event.phase === 'active' ? 'play' : 'info'"
            :size="18"
          />
          {{
            event.phase === 'active'
              ? '参加活动'
              : event.phase === 'ended'
                ? '查看结果'
                : '查看规则'
          }}
        </UiButton>
        <div class="event-facts">
          <span
            ><AppIcon :name="mode === 'limited' ? 'music' : 'trophy'" :size="18" />{{
              modeLabels[mode]
            }}</span
          >
          <span title="北京时间"
            ><AppIcon name="calendar" :size="18" />{{ dateText(event.startsAt, true) }} —
            {{ dateText(event.endsAt, true) }}</span
          >
          <span><AppIcon name="users" :size="18" />{{ event.entryCount }} 个公开参赛谱面</span>
        </div>
        <p v-if="event.summary" class="event-description">{{ event.summary }}</p>
      </header>
      <div v-if="mode !== 'open'" class="event-focus">
        <span
          ><AppIcon :name="mode === 'limited' ? 'music' : 'trophy'" :size="18" />{{
            mode === 'limited' ? '限定曲目' : '创作主题'
          }}</span
        >
        <strong>{{ mode === 'limited' ? songs.join(' / ') : event.profile?.theme }}</strong>
        <small>{{
          mode === 'limited'
            ? '广场合并展示同曲参赛作品，活动结束后保留合集。'
            : '曲目不限，请围绕活动主题创作。'
        }}</small>
      </div>
      <div id="event-content" ref="panel" tabindex="-1" class="event-content">
        <nav class="event-tabs" aria-label="活动栏目">
          <RouterLink
            v-for="tab in tabs"
            :key="tab.key"
            :to="tabLink(tab.key)"
            :class="{ 'current-panel': active === tab.key }"
            :aria-current-value="active === tab.key ? 'page' : 'false'"
            >{{ tab.label }}</RouterLink
          >
        </nav>
        <section v-if="active === 'rules'" v-glass-panel class="community-panel event-text">
          <h2>活动规则</h2>
          <SafeMarkdown v-if="event.profile?.rulesMarkdown" :source="event.profile.rulesMarkdown" />
          <p v-else>主办方暂未补充规则，参加前请阅读活动简介。</p>
          <h3>报名须知</h3>
          <p>报名时间以北京时间为准。请选择自己上传并公开的谱面；共同作者不能代为报名。</p>
          <p v-if="mode === 'limited'">
            以谱面包 manifest.json 中的 title
            为准，忽略英文大小写、全半角英数字和多余空格。重传后仍需符合指定曲目。
          </p>
        </section>
        <div v-if="showParticipation" v-show="active === 'join'">
          <EventParticipation
            :key="event.id"
            :event-id="event.id"
            :limited="mode === 'limited'"
            @joined="refresh"
          />
        </div>
        <section
          v-if="active === 'results' && event.phase === 'ended'"
          v-glass-panel
          class="community-panel event-text"
          aria-labelledby="event-results-title"
        >
          <h2 id="event-results-title"><AppIcon name="trophy" />活动结果</h2>
          <SafeMarkdown v-if="event.resultsMarkdown" :source="event.resultsMarkdown" />
          <p v-else class="community-muted">活动已结束，暂未发布结果说明。</p>
        </section>
        <section v-if="active === 'entries'" aria-label="参赛谱面">
          <div v-if="songs.length > 1" class="track-filter" role="group" aria-label="按曲目查看">
            <RouterLink
              :class="{ chosen: !track }"
              :aria-current-value="!track ? 'true' : 'false'"
              :to="{ path: '/event', query: query(1, applied, 0) }"
              >全部曲目</RouterLink
            >
            <RouterLink
              v-for="(song, index) in songs"
              :key="song"
              :class="{ chosen: track === index + 1 }"
              :aria-current-value="track === index + 1 ? 'true' : 'false'"
              :to="{ path: '/event', query: query(1, applied, index + 1) }"
              >{{ song }}</RouterLink
            >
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
          <p v-if="entries" class="entry-count">
            {{ entries.total }} 个{{ track || applied ? '匹配的' : '' }}参赛谱面
          </p>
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
      </div>
    </article>
  </CommunityState>
</template>
<style scoped>
.event-nav,
.event-name,
.event-facts,
.event-tabs,
.event-focus,
.track-filter {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.event-nav {
  justify-content: space-between;
  margin-bottom: 16px;
}
.event-nav .community-back {
  margin: 0;
}
.event-share,
.share-status {
  font-size: 0.8125rem;
  color: var(--color-primary);
}
.event-share,
.event-facts span,
.event-focus span,
.event-text h2 {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.event-share {
  padding-block: 8px;
  cursor: pointer;
}
.share-status {
  text-align: right;
  margin: 0 0 12px;
  overflow-wrap: anywhere;
  user-select: all;
}
.event-overview {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 14px 16px;
  align-items: center;
  margin: clamp(16px, 2vw, 26px) 0 20px;
}
.event-name h1 {
  font-size: clamp(1.65rem, 3.6vw, 2.75rem);
  font-weight: 850;
  line-height: 1.2;
  letter-spacing: -0.025em;
  margin: 0;
  overflow-wrap: anywhere;
}
.event-name .community-phase {
  font-size: 0.8125rem;
}
.event-facts,
.event-description {
  grid-column: 1/-1;
}
.event-facts {
  color: color-mix(in srgb, var(--color-base-content) 72%, transparent);
  font-size: 0.85rem;
  gap: 8px 18px;
}
.event-facts span + span {
  border-inline-start: 1px solid var(--color-base-300);
  padding-inline-start: 18px;
}
.event-description {
  white-space: pre-line;
  line-height: 1.75;
  overflow-wrap: anywhere;
  margin: 0;
}
.event-cta {
  justify-self: end;
}
.event-focus {
  background: color-mix(in srgb, var(--color-primary) 11%, transparent);
  padding: 15px 18px;
  border-radius: 14px;
  overflow-wrap: anywhere;
  gap: 10px 16px;
}
.event-focus span {
  font-size: 0.875rem;
  color: var(--color-primary);
  font-weight: 650;
}
.event-focus strong {
  font-size: 1.06rem;
}
.event-focus small {
  color: color-mix(in srgb, var(--color-base-content) 72%, transparent);
}
.event-content {
  scroll-margin-top: 96px;
  outline: none;
}
.event-tabs {
  margin: 20px 0;
  gap: 8px;
  border-bottom: 1px solid var(--surface-border);
}
.event-tabs a {
  padding: 12px 18px;
  font-weight: 600;
  border-bottom: 3px solid transparent;
}
.event-tabs a:hover,
.event-tabs a.current-panel {
  color: var(--color-primary);
  border-color: currentColor;
}
.event-text h2 {
  display: flex;
  margin: 0 0 15px;
}
.event-text h3 {
  margin: 20px 0 10px;
}
.event-text p {
  line-height: 1.8;
}
.track-filter {
  margin-bottom: 16px;
  gap: 8px;
}
.track-filter a {
  font-size: 0.84rem;
  padding: 7px 13px;
  border: 1px solid var(--surface-border);
  border-radius: 2rem;
  overflow-wrap: anywhere;
}
.track-filter a.chosen {
  background: var(--color-primary);
  color: var(--color-primary-content);
  border-color: transparent;
}
.entry-count {
  margin: 0 0 14px;
  font-size: 0.8rem;
  opacity: 0.7;
}
.event-entry-search {
  display: flex;
  gap: 10px;
  margin-bottom: 16px;
  max-width: 720px;
}
.event-entry-search .search-field {
  flex: 1;
  min-width: 0;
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
  .event-tabs {
    gap: 0;
    justify-content: space-between;
  }
  .event-tabs a {
    padding: 12px 3px;
    font-size: 0.85rem;
  }
  .event-overview {
    gap: 12px 8px;
  }
  .event-facts span + span {
    border: 0;
    padding: 0;
  }
  .event-facts {
    font-size: 0.77rem;
  }
  .event-facts span:nth-child(2) {
    order: 3;
    width: 100%;
  }
  .event-focus {
    padding: 12px;
  }
  .event-cta {
    padding-inline: 14px;
  }
}
</style>
