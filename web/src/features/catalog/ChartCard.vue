<script setup lang="ts">
import AgentByline from './AgentByline.vue';
import { tr } from '../../i18n';

import { levelLabel } from '../catalog/types';
import { vGlassPanel } from '../glass/glassPanel';
import { computed } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import CoverImage from '../../components/CoverImage.vue';
import PublicAvatar from '../../components/PublicAvatar.vue';
import { preferredTitles } from '../../lib/preferences';
import { zoneLabels, type Chart } from './types';
const props = defineProps<{ chart: Chart; poster?: boolean }>();
const titles = computed(() => preferredTitles(props.chart));
</script>
<template>
  <article
    v-glass-panel="!poster"
    class="chart-card"
    :data-theme="poster ? 'ojsk-light' : undefined"
  >
    <RouterLink
      class="chart-cover"
      :to="{ path: '/chart', query: { id: chart.id } }"
      :aria-label="tr('查看谱面：{0}', titles.primary)"
    >
      <CoverImage :src="chart.coverUrl">
        <span class="cover-fallback"><AppIcon name="music" :size="36" /></span>
      </CoverImage>
      <span class="zone-marker" :class="chart.zone">{{ zoneLabels[chart.zone] }}</span>
      <span
        class="difficulty-marker"
        :class="chart.difficulty"
        :title="`${chart.difficulty.toUpperCase()} · ${levelLabel(chart)}`"
        >{{ chart.difficulty.toUpperCase() }} · {{ levelLabel(chart) }}</span
      >
    </RouterLink>
    <div class="chart-body">
      <RouterLink
        class="chart-title"
        :to="{ path: '/chart', query: { id: chart.id } }"
        :title="titles.primary"
        >{{ titles.primary }}</RouterLink
      >
      <p class="chart-subtitle" :title="titles.secondary">
        {{ titles.secondary || tr('自制谱面') }}
      </p>
      <RouterLink
        v-if="chart.eventGroup"
        class="chart-event-link"
        :title="chart.eventGroup.title"
        :to="{
          path: '/event',
          query: { id: chart.eventGroup.eventId, track: chart.eventGroup.track },
        }"
      >
        <AppIcon name="trophy" :size="15" />
        <span>{{
          chart.eventGroup.count > 1
            ? tr('同曲合集 ·') + ' ' + chart.eventGroup.count + ' ' + tr('谱')
            : tr('查看活动')
        }}</span>
        <AppIcon name="arrow" :size="14" />
      </RouterLink>
      <div class="chart-bottom">
        <div class="credited-artists" :class="{ multiple: chart.cocreators.length }">
          <RouterLink
            v-for="author in [chart.author, ...chart.cocreators.slice(0, 1)]"
            :key="author.id"
            class="author"
            :to="{ path: '/artist', query: { id: author.id } }"
            :title="author.username"
            ><PublicAvatar
              :url="author.avatarUrl"
              :verification="author.verificationType"
              :size="32"
            /><span class="author-name">{{ author.username }}</span></RouterLink
          >
          <RouterLink
            v-if="chart.cocreators.length > 1"
            class="more-artists"
            :to="{ path: '/chart', query: { id: chart.id } }"
            :aria-label="
              tr('查看全部') + ' ' + (chart.cocreators.length + 1) + ' ' + tr('位联合谱师')
            "
            :title="
              chart.cocreators
                .slice(1)
                .map((person) => person.username)
                .join('、')
            "
            >{{ tr('另') }} {{ chart.cocreators.length - 1 }} {{ tr('位谱师') }}
            <AppIcon name="arrow" :size="14"
          /></RouterLink>
          <AgentByline :items="chart.aiCredits" compact />
        </div>
        <div class="chart-stats">
          <span :aria-label="tr('平均分 {0}', chart.ratingAverage ?? tr('暂无'))"
            ><AppIcon name="star" :size="15" />{{
              chart.ratingAverage === null ? tr('暂无') : chart.ratingAverage.toFixed(1)
            }}</span
          ><span :aria-label="tr('{0} 个赞', chart.likes)"
            ><AppIcon name="heart" :size="15" />{{ chart.likes }}</span
          >
          <span v-if="chart.analysis" :title="tr('pjsk-rating 估计值，非标注定数')">{{
            tr('估 {0}', chart.analysis.estimate.toFixed(1))
          }}</span>
        </div>
      </div>
      <p
        v-if="chart.tags.length"
        class="chart-tags"
        :aria-label="tr('标签：{0}', chart.tags.join('、'))"
      >
        <RouterLink
          v-for="tag in chart.tags.slice(0, 2)"
          :key="tag"
          :to="{ path: '/', query: { q: `#${tag}` } }"
          >#{{ tag }}</RouterLink
        >
      </p>
    </div>
  </article>
</template>
<style scoped>
.chart-event-link {
  display: flex;
  gap: 5px;
  align-items: center;
  align-self: flex-start;
  font-size: 0.76rem;
  font-weight: 650;
  color: var(--color-primary);
  max-width: 100%;
  padding: 7px 9px;
  border-radius: 10px;
  background: color-mix(in srgb, currentColor 10%, transparent);
  margin: 0 0 6px;
}
.chart-event-link span {
  overflow-wrap: anywhere;
}
.chart-event-link:hover {
  text-decoration: underline;
}

.chart-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
  border: 1px solid var(--color-base-300);
  border-radius: 16px;
  background: var(--color-base-100);
  box-shadow: var(--surface-shadow);
  transition:
    border-color 0.18s,
    transform 0.18s;
}
.chart-card:hover {
  border-color: color-mix(in srgb, var(--color-primary) 35%, var(--color-base-300));
  transform: translateY(-2px);
}
.chart-card .chart-cover {
  display: block;
  position: relative;
  overflow: hidden;
  aspect-ratio: var(--tablet-cover-ratio, 1.6);
  flex-shrink: 0;
  background: var(--color-secondary);
}
.chart-cover :deep(img) {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.chart-cover :deep(img:not([src])) {
  visibility: hidden;
}
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .chart-cover :deep(img) {
    transition: transform 340ms var(--ease-standard);
  }
  .chart-cover:hover :deep(img) {
    transform: scale(1.045);
  }
}
.cover-fallback {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  color: var(--color-primary);
}
.zone-marker,
.difficulty-marker {
  position: absolute;
  max-width: calc(100% - 16px);
  border-radius: 6px;
  padding: 3px 7px;
  font-weight: 700;
  font-size: calc(10px * var(--ui-font-scale, 1));
  line-height: 1.5;
}
.zone-marker {
  top: 8px;
  left: 8px;
  background: #d5f7e6;
  color: #16634a;
}
.zone-marker.beginner {
  background: #e9eaf3;
  color: #4c526d;
}
.zone-marker.abstract {
  background: #ede1ff;
  color: #7045a0;
}
.difficulty-marker {
  left: 8px;
  bottom: 8px;
  color: white;
  background: #8421a6;
  white-space: nowrap;
}
.difficulty-marker.easy {
  background: #277b48;
}
.difficulty-marker.normal {
  background: #1d69bb;
}
.difficulty-marker.hard {
  background: #966009;
}
.difficulty-marker.expert {
  background: #bd343e;
}
.difficulty-marker.append {
  background: #a72c9b;
}
.chart-card .chart-body {
  display: flex;
  flex-direction: column;
  flex: 1;
  padding: var(--card-padding, 14px);
  min-width: 0;
}
.chart-card .chart-title {
  display: block;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: calc(16px * var(--ui-font-scale, 1));
  font-weight: 700;
  line-height: 1.4;
}
.chart-title:hover {
  color: var(--color-primary);
}
.chart-card .chart-subtitle {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  margin: 4px 0 var(--card-subtitle-gap, 14px);
  color: color-mix(in srgb, var(--color-base-content) 72%, transparent);
  font-size: calc(13px * var(--ui-font-scale, 1));
  line-height: 1.4;
  min-height: 18px;
}
.chart-card .chart-bottom {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: auto;
}
.chart-card .author {
  display: flex;
  flex: 1 1 100%;
  align-items: center;
  min-width: 0;
  width: 100%;
  gap: 8px;
  color: var(--color-base-content);
  font-size: calc(14px * var(--ui-font-scale, 1));
  font-weight: 500;
  line-height: 1.45;
}
.chart-card .author > .author-name {
  min-width: 0;
  white-space: normal;
  overflow: visible;
  text-overflow: clip;
  overflow-wrap: anywhere;
}
.chart-card .author:hover .author-name {
  color: var(--color-primary);
  text-decoration: underline;
  text-underline-offset: 3px;
}
.chart-card .chart-stats {
  display: flex;
  flex-shrink: 0;
  gap: 12px;
  font-size: calc(12px * var(--ui-font-scale, 1));
  color: color-mix(in srgb, var(--color-base-content) 72%, transparent);
}
.chart-stats > span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.credited-artists {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  min-width: 0;
  width: 100%;
}
.chart-card .credited-artists .author {
  flex: 0 1 auto;
  width: auto;
  max-width: 100%;
}
.chart-card .multiple .author > .author-name {
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.more-artists {
  display: inline-flex;
  gap: 2px;
  align-items: center;
  min-height: 28px;
  color: var(--color-primary);
  font-weight: 600;
  font-size: 0.8rem;
}
.chart-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 5px 8px;
  margin: 8px 0 0;
  font-size: calc(11px * var(--ui-font-scale, 1));
  line-height: 1.5;
  color: color-mix(in srgb, var(--color-base-content) 60%, transparent);
  overflow-wrap: anywhere;
}
.chart-tags a:hover {
  color: var(--color-primary);
}
/* Only the jacket crops its artwork. Leave the plate's refracted rim and
   cast shadow intact, with the two corner arcs sharing the same centre. */
html[data-surface='glass'] .chart-card {
  container-type: inline-size;
  overflow: visible;
  border-radius: var(--radius-floating);
  --card-ink: color-mix(in srgb, var(--color-base-content) 83%, transparent);
}
html[data-surface='glass'] .chart-cover {
  --inset: clamp(6px, 4cqi, 10px);
  margin: var(--inset) var(--inset) 0;
  border-radius: calc(var(--radius-floating) - var(--inset));
}
html[data-surface='glass'] .chart-card :is(.difficulty-marker, .zone-marker) {
  border-radius: 999px;
  padding-inline: 0.8em;
}
html[data-surface='glass'] .chart-card .difficulty-marker {
  left: auto;
  right: 8px;
  bottom: 8px;
  font-variant-numeric: tabular-nums;
  overflow: hidden;
  text-overflow: ellipsis;
}
html[data-surface='glass'] .chart-body {
  padding: var(--card-padding, clamp(12px, 6cqi, 18px));
}
html[data-surface='glass'] .chart-card :is(.chart-subtitle, .chart-stats, .chart-tags) {
  color: var(--card-ink);
}
html[data-surface='glass'] .chart-bottom {
  gap: 6px 10px;
}
html[data-surface='glass'] .chart-card .author-name {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}
html[data-surface='glass'] .chart-stats {
  font-variant-numeric: tabular-nums;
  flex-wrap: wrap;
  max-width: 100%;
}
html[data-surface='glass'] .chart-tags {
  padding-top: 8px;
  border-top: 1px solid var(--surface-border);
}
@container plaza (640px <= width < 840px) {
  .chart-card .chart-title {
    font-size: calc(18px * var(--ui-font-scale, 1));
  }
  .chart-card .chart-subtitle,
  .chart-card .author {
    font-size: calc(15px * var(--ui-font-scale, 1));
  }
  .chart-card .chart-stats,
  .chart-card .chart-tags {
    font-size: calc(13px * var(--ui-font-scale, 1));
  }
  .chart-card :is(.difficulty-marker, .zone-marker) {
    font-size: calc(12px * var(--ui-font-scale, 1));
  }
}
/* Optional tags must not stagger the artist row between adjacent cards. */
.tablet-layout .chart-card .chart-bottom {
  margin-top: 0;
}
.tablet-layout .chart-card .author-name {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}
@container (max-width: 180px) {
  html[data-surface='glass'] .chart-card :is(.difficulty-marker, .zone-marker) {
    font-size: calc(9px * var(--ui-font-scale, 1));
    padding: 2px 6px;
    max-width: calc(100% - 12px);
  }
  html[data-surface='glass'] .zone-marker {
    top: 6px;
    left: 6px;
  }
  html[data-surface='glass'] .chart-card .difficulty-marker {
    right: 6px;
    bottom: 6px;
  }
  html[data-surface='glass'] .chart-title {
    font-size: calc(14px * var(--ui-font-scale, 1));
  }
}
@media (max-width: 560px) {
  .chart-card .chart-body {
    padding: var(--card-padding, 10px);
  }
  .chart-card .chart-title {
    font-size: calc(14px * var(--ui-font-scale, 1));
  }
  .chart-card .chart-subtitle {
    font-size: calc(12px * var(--ui-font-scale, 1));
  }
  .chart-card .author {
    font-size: calc(13px * var(--ui-font-scale, 1));
  }
  .chart-card .chart-stats {
    gap: 8px;
  }
  .zone-marker,
  .difficulty-marker {
    font-size: calc(9px * var(--ui-font-scale, 1));
    padding: 2px 5px;
  }
  .zone-marker {
    top: 6px;
    left: 6px;
  }
  .chart-card .difficulty-marker {
    left: 6px;
    bottom: 6px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .chart-card {
    transition: none;
  }
  .chart-card:hover {
    transform: none;
  }
}
</style>
