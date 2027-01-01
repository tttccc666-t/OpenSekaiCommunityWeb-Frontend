<script setup lang="ts">
import { watch } from 'vue';
import { tr } from '../../i18n';

import { vGlassPanel } from '../glass/glassPanel';

import EventBanner from './EventBanner.vue';
import { pendingReveals } from './eventCalendar';
import { eventInstant, themeHidden } from './eventPolicy';
import { modeLabels, type EventMode } from './eventProfile';
import AppIcon from '../../components/AppIcon.vue';
import ArtistPagination from '../artists/ArtistPagination.vue';
import CommunitySearch from './CommunitySearch.vue';
import CommunityState from './CommunityState.vue';
import { dateText, phaseLabel } from './query';
import { useCommunityList } from './useCommunityList';
const { filter, content, page, pages, refresh, apply, go } = useCommunityList('events');

// One timer per list, derived from server time. Never expose unreleased artwork
// locally: at the boundary, ask the server for a new public projection.
watch(content.result, (result, _, cleanup) => {
  let delay = Infinity;
  for (const item of result?.items ?? []) {
    if (!item.serverTime) continue;
    for (const at of [
      pendingReveals(item)[0]?.date,
      item.phase === 'upcoming' &&
        item.registrationOpensAt &&
        (item.registrationOpen ? item.startsAt : item.registrationOpensAt),
    ]) {
      if (!at) continue;
      const left = eventInstant(at) - item.serverTime * 1000;
      if (left > 0) delay = Math.min(delay, left);
    }
  }
  if (!Number.isFinite(delay)) return;
  const due = Date.now() + delay;
  let timer: number | undefined;
  function schedule() {
    window.clearTimeout(timer);
    if (document.hidden || content.pending.value) return;
    const remaining = due - Date.now();
    if (remaining <= 0) void refresh();
    else timer = window.setTimeout(schedule, Math.min(remaining, 2147483647));
  }
  schedule();
  document.addEventListener('visibilitychange', schedule);
  cleanup(() => {
    window.clearTimeout(timer);
    document.removeEventListener('visibilitychange', schedule);
  });
});
function chooseMode(mode?: EventMode) {
  filter.value = { ...filter.value, mode };
  apply();
}
</script>
<template>
  <header class="page-heading event-index-heading">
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
      <div v-for="item in content.result.value?.items" :key="item.id" class="ticket">
        <article v-glass-panel class="event-card">
          <RouterLink
            class="event-card-banner"
            :to="{ path: '/event', query: { id: item.id } }"
            :aria-label="tr('打开活动：') + item.title"
            tabindex="-1"
          >
            <EventBanner
              compact
              :banner-url="
                themeHidden(item) ? item.profile?.teaserBannerUrl : item.profile?.bannerUrl
              "
              :title-image-url="item.profile?.titleImageUrl"
            />
          </RouterLink>
          <div class="event-card-top">
            <span class="event-kind"
              ><AppIcon
                :name="
                  item.profile?.mode === 'limited'
                    ? 'music'
                    : item.profile?.mode === 'theme'
                      ? 'sparkles'
                      : 'trophy'
                "
                :size="20"
              />{{ modeLabels[item.profile?.mode ?? 'open'] }}</span
            ><span
              class="community-phase"
              :class="`phase-${item.concealed ? 'upcoming' : item.phase}`"
              >{{ item.concealed ? tr('待公布') : phaseLabel[item.phase] }}</span
            >
          </div>
          <h2>
            <RouterLink :to="{ path: '/event', query: { id: item.id } }">{{
              item.title
            }}</RouterLink>
          </h2>
          <p
            v-if="
              !themeHidden(item) ||
              item.profile?.songs.length ||
              item.policy?.themeRevealAt === undefined
            "
            class="event-summary"
          >
            {{
              themeHidden(item)
                ? item.profile?.songs.join(' / ') ||
                  tr('{0} 公布（北京时间）', pendingReveals(item)[0]?.date ?? '')
                : item.profile?.theme ||
                  item.profile?.songs.join(' / ') ||
                  item.summary ||
                  tr('暂未提供活动简介。')
            }}
          </p>
          <p v-if="item.policy?.themeRevealAt !== undefined && item.concealed" class="event-dates">
            <span v-for="part in pendingReveals(item)" :key="part.key">
              <AppIcon name="clock" :size="17" />{{ part.name }} · {{ part.date }}
            </span>
          </p>
          <p class="event-dates">
            <span>
              <AppIcon name="calendar" :size="18" />{{ dateText(item.startsAt) }} —
              {{ dateText(item.endsAt) }}
            </span>
            <span v-if="item.participantCount !== undefined" class="participant-count">
              <AppIcon name="users" :size="17" />{{ tr('{0} 人已报名', item.participantCount) }}
            </span>
          </p>
          <div class="event-card-bottom">
            <span v-if="item.registrationOpen" class="registration-open">{{
              tr('提前报名中')
            }}</span>
            <span
              v-else-if="item.phase === 'upcoming' && item.registrationOpensAt"
              class="community-muted"
              >{{ tr('{0} 开放报名', dateText(item.registrationOpensAt, true)) }}</span
            >
            <span
              v-else-if="item.policy?.sealed && item.phase !== 'ended'"
              class="community-muted"
              >{{ tr('截止统一公开') }}</span
            >
            <span v-else-if="item.concealed" class="community-muted">{{ tr('暂未开放投稿') }}</span
            ><span v-else class="community-muted"
              >{{ item.entryCount }} {{ tr('个公开参赛谱面') }}</span
            ><RouterLink
              class="event-open"
              :to="{ path: '/event', query: { id: item.id } }"
              :aria-label="tr('查看活动') + ' · ' + item.title"
              >{{ tr('查看活动') }}<AppIcon name="arrow" :size="19"
            /></RouterLink>
          </div>
        </article>
      </div>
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
.event-index-heading h1 {
  font-size: clamp(1.65rem, 2.55vw, 2.5rem);
  line-height: 1.18;
}
.event-index-heading :is(.community-subtitle, .result-count) {
  font-size: clamp(0.85rem, 1.1vw, 1rem);
}
.event-modes,
.event-kind,
.event-dates,
.event-open,
.event-card-top,
.event-card-bottom {
  display: flex;
  align-items: center;
  gap: 9px;
}
.event-modes,
.event-kind {
  font-size: clamp(0.875rem, 1.12vw, 1.04rem);
  font-weight: 650;
}
.event-modes {
  flex-wrap: wrap;
  gap: 4px;
  margin: 0 0 24px;
  border-bottom: 1px solid var(--surface-border);
}
.event-modes button {
  padding: 10px clamp(6px, 1.18vw, 18px);
  cursor: pointer;
  border-bottom: 3px solid transparent;
  margin-bottom: -1px;
}
.event-modes button:hover,
.event-modes button[aria-pressed='true'] {
  color: var(--color-primary);
  border-color: currentColor;
}
.event-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: clamp(16px, 1.6vw, 26px);
}
.ticket {
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  filter: drop-shadow(0 2px 2px #11143412) drop-shadow(0 9px 12px #1b2a5814);
}
.event-card {
  display: flex;
  flex-direction: column;
  --pad: clamp(18px, 2.2vw, 34px);
  --stub: clamp(70px, 5.3vw, 86px);
  --punch: clamp(11px, 1.12vw, 17px);
  --seam: calc(100% - var(--stub));
  --edge: color-mix(in srgb, var(--color-base-content) 16%, transparent);
  isolation: isolate;
  padding: 0 var(--pad);
  overflow: hidden;
  border: 1px solid var(--surface-border);
  border-radius: clamp(14px, 1.25vw, 20px);
  background: var(--color-base-100);
  mask-image:
    radial-gradient(
      circle at left var(--seam),
      transparent calc(var(--punch) - 0.5px),
      #000 calc(var(--punch) + 0.5px)
    ),
    radial-gradient(
      circle at right var(--seam),
      transparent calc(var(--punch) - 0.5px),
      #000 calc(var(--punch) + 0.5px)
    );
  mask-composite: intersect;
}
.event-card-banner {
  display: block;
  margin-inline: calc(-1 * var(--pad));
  overflow: hidden;
}
.event-card-banner:focus-visible {
  outline-offset: -3px;
}
.event-card-top {
  justify-content: space-between;
  flex-wrap: wrap;
  margin-block: 18px 9px;
  color: var(--color-primary);
}
.community-phase {
  border-radius: 10px;
  padding: 5px 13px;
  font-size: clamp(0.78rem, 1vw, 0.95rem);
}
.registration-open {
  font-weight: 700;
  color: var(--color-primary);
}
.phase-ended {
  background: color-mix(in srgb, var(--color-base-content) 8%, transparent);
}
.event-card h2 {
  margin: 0 0 5px;
  overflow-wrap: anywhere;
  line-height: 1.32;
  font-weight: 760;
  font-size: clamp(1.32rem, 1.8vw, 1.82rem);
}
.event-card h2 a:hover,
.event-open:hover {
  color: var(--color-primary);
}
.event-summary {
  white-space: pre-line;
  overflow-wrap: anywhere;
  margin: 0 0 15px;
  display: -webkit-box;
  overflow: hidden;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  font-size: clamp(0.92rem, 1.14vw, 1.09rem);
}
.event-dates {
  flex-wrap: wrap;
  gap: 6px 16px;
  margin-top: auto;
  font-variant-numeric: tabular-nums;
}
.event-dates span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.event-dates,
.event-card-bottom .community-muted {
  color: color-mix(in srgb, var(--color-base-content) 73%, transparent);
  font-size: clamp(0.8rem, 1.13vw, 1.02rem);
}
.event-card-bottom {
  position: relative;
  justify-content: space-between;
  margin-top: clamp(22px, 2.2vw, 34px);
  min-height: var(--stub);
  gap: 12px;
}
.event-card-bottom::before {
  content: '';
  position: absolute;
  inset: 0 calc(var(--punch) + 4px - var(--pad)) auto;
  height: 1.5px;
  background: repeating-linear-gradient(
    90deg,
    color-mix(in srgb, var(--color-base-content) 28%, transparent) 0 8px,
    transparent 8px 14px
  );
}
.event-open {
  position: relative;
  gap: clamp(4px, 1vw, 16px);
  min-height: 44px;
  padding-left: clamp(14px, 2.25vw, 35px);
  font-size: clamp(0.91rem, 1.1vw, 1.08rem);
  font-weight: 650;
  line-height: 1.35;
  max-width: 59%;
  text-wrap: balance;
  overflow-wrap: anywhere;
}
.event-open::before {
  content: '';
  position: absolute;
  left: 0;
  height: 1.5em;
  width: 1px;
  background: var(--edge);
}
@media (prefers-reduced-motion: no-preference) and (hover: hover) {
  html:not([data-motion='reduced']) .ticket {
    transition: transform 0.2s var(--ease-standard);
  }
  html:not([data-motion='reduced']) .ticket:has(a:hover) {
    transform: translateY(-3px);
  }
  html:not([data-motion='reduced']) .event-open .app-icon {
    transition: transform 0.2s var(--ease-standard);
  }
  html:not([data-motion='reduced']) .event-open:hover .app-icon {
    transform: translateX(3px);
  }
}
@media (max-width: 720px) {
  .event-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .event-modes {
    margin-bottom: 16px;
  }
  .event-modes:not(:lang(zh)) {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .event-modes:not(:lang(zh)) button {
    text-wrap: balance;
    overflow-wrap: anywhere;
  }
  .event-index-heading {
    flex-wrap: wrap;
    gap: 10px;
  }
  .event-index-heading div {
    flex: 1 1 13rem;
  }
  .event-card-top {
    margin-top: 14px;
  }
}
</style>
