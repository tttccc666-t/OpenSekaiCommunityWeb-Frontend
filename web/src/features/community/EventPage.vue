<script setup lang="ts">
import { tr } from '../../i18n';

import { vGlassPanel } from '../glass/glassPanel';
import UiButton from '../../components/UiButton.vue';
import { computed, ref, watch, nextTick } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import ArtistPagination from '../artists/ArtistPagination.vue';
import ChartCard from '../catalog/ChartCard.vue';
import CommunityState from './CommunityState.vue';
import SafeMarkdown from './SafeMarkdown.vue';
import ContentTranslation from '../assistant/ContentTranslation.vue';
import EventParticipation from '../event-actions/EventParticipation.vue';
import { useEventFont } from './useEventFont';
import CampaignStory from './CampaignStory.vue';
import { isEventDesign, legible } from './eventDesign';
import EventTitleMark from './EventTitleMark.vue';
import EventBanner from './EventBanner.vue';
import EventSchedule from './EventSchedule.vue';
import { themeHidden, songsHidden } from './eventPolicy';
import EventTrackList from './EventTrackList.vue';
import { modeLabels, type TitleSlot } from './eventProfile';
import { dateText, detailId, pageNumber, parseListFilter, phaseLabel } from './query';
import { useCommunity } from './useCommunity';
const route = useRoute();
const router = useRouter();
const content = useCommunity('event');
const id = computed(() => detailId(route.query.id));
const event = computed(() => content.result.value?.event);
const titleSlots = computed<TitleSlot[]>(() => event.value?.profile?.titleSlots ?? ['hero']);
const design = computed(() => {
  const d = event.value?.profile?.campaign;
  return isEventDesign(d) ? d : undefined;
});
const { family: customFont } = useEventFont(() =>
  design.value?.font ? event.value?.profile?.fontUrl : undefined,
);
// Continue dark chapter palettes through the working controls. Light posters
// resolve into the night surface so the fixed metadata stays readable.
const eventPalette = computed(() => {
  const page = design.value;
  if (!page) return;
  const end = page.sections.at(-1)!.style.backgroundColor;
  const night = legible(end, '#c1c3d8') === '#c1c3d8' ? end : '#0e132c';
  const accent = legible(night, page.accentColor);
  return {
    '--event-night': night,
    '--event-end': end,
    '--event-accent': accent,
    '--event-on-accent': legible(accent, '#0e132c'),
  };
});
const sealed = computed(() => event.value?.policy?.sealed && event.value?.phase !== 'ended');
const action = computed(() => {
  if (event.value?.concealed) return null;
  switch (event.value?.phase) {
    case 'active':
      return {
        get text() {
          return tr('参加活动');
        },
        view: 'join',
      };
    case 'ended':
      return {
        get text() {
          return tr('查看结果');
        },
        view: 'results',
      };
    case 'upcoming':
      return {
        get text() {
          return tr('查看规则');
        },
        view: 'rules',
      };
    default:
      return null;
  }
});
const entries = computed(() => content.result.value?.entries);
const mode = computed(() => event.value?.profile?.mode ?? 'open');
const songs = computed(() => event.value?.profile?.songs ?? []);
const track = computed(() => detailId(route.query.track) ?? 0);
const tabs = computed(() => [
  {
    key: 'entries',
    get label() {
      return tr('参赛谱面');
    },
  },
  {
    key: 'rules',
    get label() {
      return tr('活动规则');
    },
  },
  {
    key: 'join',
    get label() {
      return event.value?.registrationOpensAt ? tr('我的投稿') : tr('我的报名');
    },
  },
  ...(event.value?.phase === 'ended'
    ? [
        {
          key: 'results',
          get label() {
            return tr('活动结果');
          },
        },
      ]
    : []),
]);
const active = computed(
  () => tabs.value.find((tab) => tab.key === route.query.view)?.key ?? 'entries',
);
const panel = ref<HTMLElement>();
const showParticipation = ref(false);
const q = ref('');
const shared = ref('');
const reviewLabels = {
  get pending() {
    return tr('待评审');
  },
  get approved() {
    return tr('已通过');
  },
  get rejected() {
    return tr('未通过');
  },
};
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
async function openPanel() {
  const view = action.value?.view;
  if (!view) return;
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
    if (href === router.resolve({ path: '/event', query: { id: String(id.value) } }).href)
      shared.value = '活动链接已复制';
  } catch {
    if (href === router.resolve({ path: '/event', query: { id: String(id.value) } }).href)
      shared.value = url;
  }
}
watch(shared, (message, _, cleanup) => {
  if (message !== '活动链接已复制') return;
  const timer = setTimeout(() => (shared.value = ''), 2800);
  cleanup(() => clearTimeout(timer));
});
watch(id, () => {
  showParticipation.value = false;
  shared.value = '';
});
// The section doesn't exist yet when the router restores the post-login URL.
// Only scroll on first load, not when the list refreshes after a submission.
watch(
  () => event.value?.id,
  (loaded) => {
    if (
      loaded &&
      !event.value?.concealed &&
      (active.value !== 'entries' ||
        route.hash === '#event-content' ||
        track.value ||
        applied.value ||
        pageNumber(route.query.page) > 1)
    )
      focusPanel();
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
    <RouterLink to="/" class="event-home"
      ><AppIcon name="right" :size="20" />{{ tr('返回主站') }}</RouterLink
    >
    <button
      v-if="event"
      class="event-share"
      type="button"
      :title="tr('复制活动链接')"
      :aria-label="tr('复制活动链接')"
      @click="share"
    >
      <AppIcon :name="shared === '活动链接已复制' ? 'check' : 'share'" :size="19" />
    </button>
  </div>
  <p v-if="shared" role="status" class="share-status">{{ tr(shared) }}</p>
  <CommunityState
    :class="{ 'event-status': !event }"
    :pending="content.pending.value && !event"
    :error="id ? (!event ? content.error.value : '') : tr('活动链接不完整，请从活动列表重新打开。')"
    :empty="!event"
    :empty-title="tr('活动不可用')"
    :empty-description="tr('这个活动可能已被移除。')"
    icon="trophy"
    @retry="refresh"
  >
    <article
      v-if="event"
      class="event-special"
      :class="{
        designed: !!design,
        'event-font-page': customFont && design?.font?.scope === 'page',
        'event-font-title': customFont && design?.font?.scope === 'title',
      }"
      :style="[eventPalette, { '--event-font': customFont }]"
    >
      <CampaignStory
        v-if="design"
        :design="design"
        :custom-font="customFont"
        :font-scope="design.font?.scope"
        :title-slots="titleSlots"
        :title="event.title"
        :starts-at="event.startsAt"
        :ends-at="event.endsAt"
        :banner-url="event.profile?.bannerUrl"
        :title-image-url="event.profile?.titleImageUrl"
        :title-placement="event.profile?.titlePlacement"
        :action="action?.text"
        @activate="openPanel"
      />
      <EventBanner
        v-else
        :campaign-title="event.title"
        :banner-url="themeHidden(event) ? event.profile?.teaserBannerUrl : event.profile?.bannerUrl"
        :title-image-url="titleSlots.includes('hero') ? event.profile?.titleImageUrl : undefined"
        :title-placement="event.profile?.titlePlacement"
      />
      <div class="event-wrap">
        <EventTitleMark
          v-if="titleSlots.includes('overview')"
          location="overview"
          :src="event.profile?.titleImageUrl"
        />
        <header class="event-overview">
          <UiButton
            v-if="action"
            class="btn btn-primary event-cta"
            layout-class="event-cta"
            variant="filled"
            type="button"
            @click="openPanel"
          >
            {{ action.text }} <AppIcon name="right" :size="20" />
          </UiButton>
          <ContentTranslation
            :id="event.id"
            resource="event-summary"
            :source="themeHidden(event) ? '' : event.summary"
          >
            <template #heading
              ><div class="event-facts">
                <span
                  class="phase"
                  :class="'phase-' + (event.concealed ? 'upcoming' : event.phase)"
                  >{{ event.concealed ? tr('待公布') : phaseLabel[event.phase] }}</span
                >
                <span
                  ><AppIcon :name="mode === 'limited' ? 'music' : 'trophy'" :size="18" />{{
                    modeLabels[mode]
                  }}</span
                >
                <span :title="tr('北京时间')"
                  ><AppIcon name="calendar" :size="18" />{{ dateText(event.startsAt, true) }} —
                  {{ dateText(event.endsAt, true) }}</span
                >
                <span v-if="event.participantCount !== undefined" class="participant-count">
                  <AppIcon name="users" :size="18" />{{
                    tr('{0} 人已报名', event.participantCount)
                  }}
                </span>
                <span v-if="!sealed && !event.concealed"
                  ><AppIcon name="music" :size="18" />{{ event.entryCount }}
                  {{ tr('个公开参赛谱面') }}</span
                >
              </div></template
            >

            <p v-if="event.summary && !themeHidden(event)" class="event-description">
              {{ event.summary }}
            </p>
          </ContentTranslation>
        </header>
        <EventSchedule :event="event" @refresh="refresh" />
        <p class="event-description" v-if="event.concealed">
          {{
            event.policy?.themeRevealAt !== undefined
              ? tr('活动开始且两项均已公布后才能投稿。')
              : tr('正式题目、活动规则与素材将在公布时一同开放。')
          }}
        </p>
        <EventTrackList
          v-if="!songsHidden(event) && event.profile?.tracks?.length"
          :id="event.id"
          :songs="songs"
          :tracks="event.profile.tracks"
          :can-submit="!event.concealed && event.phase === 'active' && !!event.submissionVersion"
        />
        <div
          v-else-if="
            mode === 'limited' ? !songsHidden(event) : mode === 'theme' && !themeHidden(event)
          "
          class="event-focus"
        >
          <span
            ><AppIcon :name="mode === 'limited' ? 'music' : 'trophy'" :size="18" />{{
              mode === 'limited' ? tr('限定曲目') : tr('创作主题')
            }}</span
          >
          <strong>{{ mode === 'limited' ? songs.join(' / ') : event.profile?.theme }}</strong>
        </div>
        <div
          id="event-content"
          v-if="!event.concealed || (!themeHidden(event) && event.profile?.rulesMarkdown)"
          ref="panel"
          tabindex="-1"
          class="event-content"
        >
          <div v-if="!event.concealed" class="event-toolbar">
            <nav class="event-tabs" :aria-label="tr('活动栏目')">
              <RouterLink
                v-for="tab in tabs"
                :key="tab.key"
                :to="tabLink(tab.key)"
                :class="{ 'current-panel': active === tab.key }"
                :aria-current-value="active === tab.key ? 'page' : 'false'"
                >{{ tab.label }}</RouterLink
              >
            </nav>
            <form
              v-if="active === 'entries' && !sealed"
              class="event-entry-search"
              role="search"
              @submit.prevent="apply"
            >
              <label class="search-field input"
                ><AppIcon name="search" /><input
                  v-model="q"
                  type="search"
                  maxlength="100"
                  :placeholder="tr('搜索参赛曲名或谱师')"
                  :aria-label="tr('搜索参赛曲名或谱师')" /></label
              ><UiButton
                variant="filled"
                class="btn btn-primary"
                type="submit"
                :disabled="content.pending.value"
              >
                {{ tr('搜索') }}
              </UiButton>
            </form>
          </div>
          <section
            v-if="event.concealed || active === 'rules'"
            v-glass-panel
            class="community-panel event-text"
          >
            <ContentTranslation
              :id="event.id"
              resource="event-rules"
              :source="event.profile?.rulesMarkdown || ''"
            >
              <template #heading
                ><h2>{{ tr('活动规则') }}</h2></template
              >

              <SafeMarkdown
                v-if="event.profile?.rulesMarkdown"
                :source="event.profile.rulesMarkdown"
              />
              <p v-else>{{ tr('主办方暂未补充规则，参加前请阅读活动简介。') }}</p>
            </ContentTranslation>
            <h3>{{ tr('报名须知') }}</h3>
            <p>
              {{
                sealed
                  ? tr(
                      '请直接上传新作或报名从未公开的私有谱面。仅上传者可以报名，截止时作品会自动公开。',
                    )
                  : tr('报名时间以北京时间为准。请选择自己上传并公开的谱面；共同作者不能代为报名。')
              }}
            </p>
            <p v-if="mode === 'limited'">
              {{
                tr(
                  '以谱面包 manifest.json 中的 title 为准，忽略英文大小写、全半角英数字和多余空格。重传后仍需符合指定曲目。活动结束后，同曲参赛作品仍会在谱面广场合并展示。',
                )
              }}
            </p>
          </section>
          <template v-if="!event.concealed">
            <div v-if="showParticipation" v-show="active === 'join'">
              <EventParticipation
                :key="[event.id, event.phase, event.submissionVersion].join(':')"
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
              <h2 id="event-results-title"><AppIcon name="trophy" />{{ tr('活动结果') }}</h2>
              <SafeMarkdown v-if="event.resultsMarkdown" :source="event.resultsMarkdown" />
              <p v-else class="community-muted">{{ tr('活动已结束，暂未发布结果说明。') }}</p>
            </section>
            <p v-if="active === 'entries' && sealed" class="event-description">
              {{ tr('本活动正在封谱，截止后统一展示作品。可在「参加活动」查看自己的参赛记录。') }}
            </p>
            <section v-else-if="active === 'entries'" :aria-label="tr('参赛谱面')">
              <div
                v-if="songs.length > 1"
                class="track-filter"
                role="group"
                :aria-label="tr('按曲目查看')"
              >
                <RouterLink
                  :class="{ chosen: !track }"
                  :aria-current-value="!track ? 'true' : 'false'"
                  :to="{ path: '/event', query: query(1, applied, 0) }"
                  >{{ tr('全部曲目') }}</RouterLink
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
              <p v-if="entries && (track || applied)" class="entry-count">
                {{ entries.total }} {{ tr('个') }}{{ track || applied ? tr('匹配的') : ''
                }}{{ tr('参赛谱面') }}
              </p>
              <CommunityState
                :pending="content.pending.value"
                :error="content.error.value"
                :empty="!entries?.items.length"
                :empty-title="tr('暂无符合条件的参赛谱面')"
                :empty-description="tr('目前没有匹配的公开参赛作品，可更换关键词再试。')"
                icon="music"
                @retry="refresh"
                ><div class="event-entry-grid">
                  <div v-for="entry in entries?.items" :key="entry.chart.id" class="event-entry">
                    <ChartCard poster :chart="entry.chart" />
                    <div class="entry-meta">
                      <span>{{ tr('提交于') }} {{ dateText(entry.submittedAt) }}</span
                      ><template v-if="event.phase === 'ended'"
                        ><span v-if="entry.reviewStatus">{{
                          reviewLabels[entry.reviewStatus]
                        }}</span
                        ><span v-if="entry.reviewScore !== null"
                          >{{ tr('评审分数') }} {{ entry.reviewScore }}</span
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
                :label="tr('参赛谱面分页')"
                @navigate="go"
              />
            </section>
          </template>
        </div>
        <EventTitleMark
          v-if="titleSlots.includes('footer')"
          location="footer"
          :src="event.profile?.titleImageUrl"
        />
      </div>
    </article>
  </CommunityState>
</template>

<style scoped>
.event-font-page,
.event-font-title :deep(:is(h1, h2, h3, h4)) {
  font-family: var(--event-font), system-ui, sans-serif;
}
.event-status {
  padding: calc(84px + env(safe-area-inset-top)) 16px 0;
}
.event-nav {
  position: absolute;
  inset: max(env(safe-area-inset-top), 16px) max(18px, env(safe-area-inset-right)) auto
    max(18px, env(safe-area-inset-left));
  display: flex;
  justify-content: space-between;
  pointer-events: none;
  z-index: 2;
}
.event-home,
.event-share,
.share-status {
  color: #fff;
  background: rgb(12 20 58 / 78%);
  border-radius: 40px;
}
.event-home,
.event-share {
  cursor: pointer;
  pointer-events: auto;
  display: inline-flex;
  gap: 10px;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding-inline: 18px;
  font-size: 1rem;
  font-weight: 600;
}
.event-share {
  width: 44px;
  padding: 0;
}
.event-home :deep(svg) {
  transform: rotate(180deg);
}
.event-home:hover,
.event-share:hover {
  background: #111935;
}
.share-status {
  position: absolute;
  z-index: 2;
  top: calc(max(16px, env(safe-area-inset-top)) + 50px);
  right: max(18px, env(safe-area-inset-right));
  max-width: min(80vw, 400px);
  margin: 0;
  padding: 7px 14px;
  font-size: 0.86rem;
  overflow-wrap: anywhere;
  user-select: all;
}
.event-wrap {
  position: relative;
  max-width: 1270px;
  margin: -30px auto 0;
  width: min(
    92%,
    100% - max(env(safe-area-inset-left), 16px) - max(env(safe-area-inset-right), 16px)
  );
}
.event-overview {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px 20px;
}
.event-overview :deep(.event-cta) {
  grid-area: 1/2;
}
.event-overview :deep(.event-cta button) {
  width: 100%;
  min-height: 48px;
  padding-inline: 28px;
}
.event-overview .btn {
  min-height: 52px;
  border-radius: 32px;
  padding-inline: clamp(20px, 3vw, 42px);
  font-size: clamp(1rem, 1.4vw, 1.35rem);
  gap: 12px;
}

.event-special {
  --event-accent: var(--color-primary);
}
.event-special.designed {
  background: var(--event-night);
}
.designed > .campaign::after {
  content: '';
  display: block;
  height: clamp(20px, 2.4vw, 42px);
  background: linear-gradient(var(--event-end), var(--event-night));
  pointer-events: none;
}
.event-special.designed .event-wrap {
  margin-top: 0;
}
.designed .event-overview,
.designed .event-entry-search {
  --color-primary: var(--event-accent);
  --color-primary-content: var(--event-on-accent);
  --ui-glass-accent: var(--event-accent);
}
.event-facts,
.event-facts span,
.event-focus,
.event-focus span,
.event-tabs,
.event-toolbar,
.event-entry-search,
.track-filter {
  display: flex;
  align-items: center;
  gap: 9px;
}
.event-facts,
.event-toolbar,
.track-filter {
  flex-wrap: wrap;
}
.event-facts {
  font-size: clamp(0.85rem, 1.1vw, 1.0625rem);
  gap: 14px;
  color: #e7e5f8;
}
.participant-count {
  font-variant-numeric: tabular-nums;
}
.event-facts span + span {
  padding-inline-start: 16px;
  border-inline-start: 1px solid #ffffff4d;
}
.event-facts svg,
.event-focus span {
  color: var(--event-accent);
  flex: none;
}
.phase::before {
  content: '';
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: currentColor;
}
.phase-active {
  color: #6ee9c6;
}
.phase-upcoming {
  color: #fee6a9;
}
.event-overview :deep(.translation-error),
.event-overview :deep(.translation-result) {
  grid-column: 1/-1;
}
.event-description {
  grid-column: 1/-1;
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  line-height: 1.72;
  font-size: clamp(1rem, 1.45vw, 1.28rem);
  color: #f7f4ff;
}
.event-focus {
  margin-top: 15px;
  align-items: baseline;
  gap: 18px;
}
.event-focus span {
  font-weight: 650;
}
.event-focus strong {
  font-weight: 550;
  overflow-wrap: anywhere;
}
.event-content {
  margin-top: clamp(22px, 2.5vw, 44px);
  scroll-margin-top: 10px;
  outline: none;
}
.event-toolbar {
  gap: 16px 20px;
  justify-content: space-between;
  border-bottom: 1px solid #ffffff3d;
  margin-bottom: 24px;
}
.event-tabs {
  gap: clamp(20px, 3vw, 46px);
  flex-wrap: wrap;
  min-width: 0;
}
.event-tabs a {
  position: relative;
  padding: 14px 2px 16px;
  font-size: clamp(0.96rem, 1.33vw, 1.32rem);
  color: #cfccde;
  font-weight: 600;
  transition: color 0.18s ease;
}
.event-tabs a:is(:hover, .current-panel) {
  color: var(--event-accent);
}
.event-tabs a.current-panel::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 3px;
  background: currentColor;
  border-radius: 2px;
}
.event-entry-search {
  width: min(100%, 398px);
  margin-bottom: 10px;
}
.event-entry-search .search-field {
  flex: 1;
  min-width: 0;
  border: 1px solid #ffffff38;
  background: #ffffff0a;
  border-radius: 32px;
  gap: 10px;
  padding-inline: 15px;
  min-height: 44px;
}
.event-entry-search .search-field input {
  min-width: 0;
  width: 100%;
  color: white;
}
.event-entry-search .btn {
  min-height: 44px;
  padding-inline: 24px;
}
.event-text h2 {
  display: flex;
  gap: 10px;
  align-items: center;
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
.event-entry-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 22px;
}
.event-entry {
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.event-entry :deep(.chart-card) {
  flex: 1;
  height: auto;
}
.entry-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  font-size: 0.78rem;
  color: #c1c3d8;
  padding: 9px 2px;
}
@media (max-width: 1100px) {
  .event-entry-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 960px) {
  .event-toolbar {
    border: none;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    margin-bottom: 15px;
  }
  .event-tabs {
    border-bottom: 1px solid #ffffff42;
  }
  .event-entry-search {
    width: 100%;
    margin: 0;
  }
  .event-overview {
    grid-template-columns: minmax(0, 1fr);
  }
  .event-overview :deep(.event-cta) {
    grid-area: auto;
    grid-row: 3;
    justify-self: start;
    margin-top: 8px;
  }
}
@media (max-width: 720px) {
  .event-wrap {
    margin-top: 6px;
  }
  .event-entry-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px 10px;
  }
  .event-tabs {
    gap: 0;
    justify-content: space-between;
  }
  .event-tabs a {
    padding: 12px 0;
    font-size: clamp(0.8rem, 3.55vw, 1rem);
  }
  .event-facts {
    font-size: 0.8rem;
    gap: 10px 12px;
  }
  .event-facts span + span {
    padding: 0;
    border: none;
  }
  .event-facts span:nth-child(3) {
    order: 4;
    width: 100%;
  }
  .event-focus {
    font-size: 0.9rem;
    gap: 12px;
  }
  .event-overview :deep(.event-cta) {
    min-height: 46px;
    width: 100%;
    border-radius: 26px;
  }
  .entry-meta {
    font-size: 0.7rem;
  }
}
@media (max-width: 340px) {
  .event-tabs {
    gap: 4px 12px;
  }
  .event-tabs a {
    flex: 1;
    text-align: center;
  }
}
</style>
