<script setup lang="ts">
import AgentByline from './AgentByline.vue';
import { tr } from '../../i18n';

import { levelLabel } from '../catalog/types';
import { computed } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import CoverImage from '../../components/CoverImage.vue';
import PublicAvatar from '../../components/PublicAvatar.vue';
import UiButton from '../../components/UiButton.vue';
import { preferredTitles } from '../../lib/preferences';
import { zoneLabels, type Chart } from './types';

const props = defineProps<{ chart: Chart; playing: boolean; loading: boolean }>();
defineEmits<{ listen: [] }>();
const titles = computed(() => preferredTitles(props.chart));
const to = computed(() => ({ path: '/chart', query: { id: props.chart.id } }));
const level = computed(() => props.chart.difficulty.toUpperCase() + ' ' + levelLabel(props.chart));
</script>

<template>
  <article class="chart-card compact record" :class="{ playing }">
    <div class="jacket">
      <RouterLink class="chart-cover" :to="to" :aria-label="tr('查看谱面：{0}', titles.primary)">
        <CoverImage :src="chart.coverUrl"><AppIcon name="music" :size="34" /></CoverImage>
        <span class="difficulty-marker" :class="chart.difficulty" :title="level">{{ level }}</span>
      </RouterLink>
      <div class="record-control">
        <UiButton
          class="record-play"
          type="button"
          :aria-pressed="playing"
          :aria-label="`${playing ? tr('暂停') : tr('试听')}：${titles.primary}`"
          :loading="loading"
          :icon="playing ? 'pause' : 'play'"
          @click="$emit('listen')"
        >
          <AppIcon :name="playing ? 'pause' : 'play'" :size="18" />
        </UiButton>
      </div>
    </div>
    <RouterLink class="chart-title" :to="to" :title="titles.primary">{{
      titles.primary
    }}</RouterLink>
    <span v-if="titles.secondary" class="sr-only chart-subtitle">{{ titles.secondary }}</span>
    <div class="credit">
      <RouterLink
        class="author"
        :to="{ path: '/artist', query: { id: chart.author.id } }"
        :title="chart.author.username"
      >
        <PublicAvatar
          :url="chart.author.avatarUrl"
          :verification="chart.author.verificationType"
          :size="28"
        />
        <span class="author-name">{{ chart.author.username }}</span>
      </RouterLink>
      <RouterLink
        v-if="chart.cocreators.length"
        class="joint"
        :to="{ path: '/chart', query: { id: chart.id } }"
        :title="chart.cocreators.map((p) => p.username).join('、')"
        :aria-label="tr('查看联合谱师：') + chart.cocreators.map((p) => p.username).join('、')"
        >+{{ chart.cocreators.length }}</RouterLink
      >
      <AgentByline :items="chart.aiCredits" compact icon-only />
      <span class="zone">{{ zoneLabels[chart.zone] }}</span>
    </div>
    <RouterLink
      v-if="chart.eventGroup"
      class="record-event"
      :title="chart.eventGroup.title"
      :to="{
        path: '/event',
        query: { id: chart.eventGroup.eventId, track: chart.eventGroup.track },
      }"
    >
      <AppIcon name="trophy" :size="14" />
      {{
        chart.eventGroup.count > 1
          ? tr('同曲合集 ·') + ' ' + chart.eventGroup.count + ' ' + tr('谱')
          : tr('查看活动')
      }}
    </RouterLink>
  </article>
</template>
<style scoped>
/* Keep the visually hidden alternate title inside the horizontal scroller. */
.record {
  position: relative;
  min-width: 0;
  scroll-snap-align: start;
}
.jacket {
  position: relative;
}
.chart-cover {
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  border-radius: 12px;
  overflow: hidden;
  background: var(--color-base-300);
  color: var(--color-primary);
}
.chart-cover :deep(img) {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.26s var(--ease-standard);
}
@media (hover: hover) {
  .chart-cover:hover :deep(img) {
    transform: scale(1.04);
  }
}
.difficulty-marker {
  --badge: #dfacff;
  position: absolute;
  top: 9px;
  left: 9px;
  max-width: calc(100% - 18px);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  background: #100f1ddb;
  color: var(--badge);
  border: 1px solid color-mix(in srgb, var(--badge) 80%, transparent);
  font-weight: 700;
  font-size: clamp(0.6875rem, 1vw, 0.875rem);
  padding: 3px 7px;
  line-height: 1.4;
  border-radius: 6px;
}
.easy {
  --badge: #7cebb8;
}
.normal {
  --badge: #83d5ff;
}
.hard {
  --badge: #ffda83;
}
.expert {
  --badge: #ff9196;
}
.append {
  --badge: #f2bcff;
}
.record-control {
  position: absolute;
  right: 9px;
  bottom: 9px;
  display: grid;
  place-items: center;
  border-radius: 50%;
}
.record-play {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  cursor: pointer;
  border: 1.5px solid #ffffffec;
  border-radius: 50%;
  background: #080815bc;
  color: white;
  transition:
    background-color 0.16s,
    transform 0.16s;
}
.record-play[aria-pressed='false'] .app-icon {
  fill: currentColor;
}
.record-play:hover,
.playing .record-play {
  background: var(--color-primary);
  color: var(--color-primary-content);
}
.record-play:active {
  transform: scale(0.94);
}
.record-play[aria-busy='true'] {
  cursor: progress;
  opacity: 0.78;
}
.playing .chart-title,
.record a:hover {
  color: var(--color-primary);
}
.chart-title,
.author-name {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.chart-title {
  display: block;
  margin: 10px 2px 5px;
  line-height: 1.35;
  font-weight: 700;
  font-size: clamp(1rem, 1.36vw, 1.25rem);
}
.credit,
.author,
.record-event {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.credit {
  padding: 0 2px;
  font-size: clamp(0.9rem, 1.1vw, 1rem);
  color: color-mix(in srgb, var(--color-base-content) 78%, transparent);
}
.author :deep(.public-avatar) {
  flex: none;
}
.joint {
  flex: none;
  color: var(--color-primary);
  font-size: 0.8em;
  font-weight: 700;
}
.zone {
  flex: none;
  padding-left: 8px;
  border-left: 1px solid var(--surface-border);
  font-size: 0.8125rem;
  line-height: 1.2;
}
.record-event {
  margin: 6px 2px 0;
  color: var(--color-primary);
  font-size: 0.8125rem;
}
.record :focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: -2px;
}
@media (width < 700px) {
  .chart-title {
    margin: 8px 2px 4px;
  }
  .difficulty-marker {
    top: auto;
    bottom: 9px;
    left: 7px;
    max-width: calc(100% - 55px);
    font-size: 0.6875rem;
    letter-spacing: -0.02em;
    padding: 4px;
  }
  .record-control {
    right: 6px;
    bottom: 5px;
  }
  .record-play {
    width: 36px;
    height: 36px;
  }
  .credit,
  .author {
    gap: 5px;
    font-size: 0.78rem;
  }
  .zone {
    padding-left: 5px;
    font-size: 0.6875rem;
  }
}
</style>
