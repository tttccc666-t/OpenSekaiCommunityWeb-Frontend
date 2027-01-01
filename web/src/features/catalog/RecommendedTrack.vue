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
import { lostTitle } from './lost67';

const props = defineProps<{
  chart: Chart;
  playing: boolean;
  loading: boolean;
  lost?: boolean;
  alias?: string;
}>();
defineEmits<{ listen: [] }>();
const titles = computed(() => preferredTitles(props.chart));
const to = computed(() => ({ path: '/chart', query: { id: props.chart.id } }));
const level = computed(() => props.chart.difficulty.toUpperCase() + ' ' + levelLabel(props.chart));
</script>

<template>
  <article
    class="chart-card compact record"
    :class="{ playing, corrupt: alias }"
    :data-lost-67="lost || undefined"
  >
    <div class="jacket">
      <span class="disc" aria-hidden="true"></span>
      <button
        v-if="lost"
        class="chart-cover archive"
        type="button"
        :aria-label="(playing ? tr('暂停') : tr('试听')) + ' #67'"
        @click="$emit('listen')"
      >
        <span aria-hidden="true">#67</span>
        <i aria-hidden="true" />
      </button>
      <RouterLink
        v-else
        class="chart-cover"
        :to="to"
        :aria-label="tr('查看谱面：{0}', titles.primary)"
      >
        <CoverImage :src="chart.coverUrl"><AppIcon name="music" :size="34" /></CoverImage>
        <span class="difficulty-marker" :class="chart.difficulty" :title="level">{{ level }}</span>
      </RouterLink>
      <div class="record-control">
        <UiButton
          class="record-play"
          type="button"
          :aria-pressed="playing"
          :aria-label="`${playing ? tr('暂停') : tr('试听')}：${lost ? lostTitle : titles.primary}`"
          :loading="loading"
          :icon="playing ? 'pause' : 'play'"
          @click="$emit('listen')"
        >
          <AppIcon :name="playing ? 'pause' : 'play'" :size="18" />
        </UiButton>
      </div>
    </div>
    <button
      v-if="lost"
      class="chart-title archive-name"
      type="button"
      :title="lostTitle"
      @click="$emit('listen')"
    >
      {{ lostTitle }}
    </button>
    <RouterLink v-else class="chart-title" :to="to" :title="titles.primary">{{
      alias || titles.primary
    }}</RouterLink>
    <span v-if="titles.secondary" class="sr-only chart-subtitle">{{ titles.secondary }}</span>
    <div v-if="lost" class="credit archive-credit">loadtest<span class="zone">0:08</span></div>
    <div v-else class="credit">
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
  width: var(--sleeve, 88%);
  isolation: isolate;
}
.disc {
  position: absolute;
  inset: 2% auto auto 18%;
  width: 96%;
  aspect-ratio: 1;
  z-index: -1;
  pointer-events: none;
  background: url('../../assets/record-sleeve.webp') center / contain no-repeat;
  border-radius: 50%;
  box-shadow: 0 5px 8px -4px #080a2452;
}
@media (prefers-reduced-motion: no-preference) {
  html:not([data-motion='reduced']) .jacket:focus-within .disc,
  html:not([data-motion='reduced']) .playing .disc {
    translate: 5% 0;
  }
  @media (hover: hover) {
    html:not([data-motion='reduced']) .jacket:hover .disc {
      translate: 5% 0;
    }
  }
  html:not([data-motion='reduced']) .disc {
    transition: translate 360ms var(--ease-standard);
  }
  html:not([data-motion='reduced']) .playing .disc {
    animation: spin-album 5.2s linear infinite;
  }
}
@keyframes spin-album {
  to {
    transform: rotate(1turn);
  }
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
.chart-cover.archive {
  width: 100%;
  cursor: pointer;
  background: repeating-linear-gradient(#fff0 0 2px, #ffffff05 2px 3px), #060709;
  color: #dcdee2;
  border: 1px solid #8888944a;
}
.archive span {
  position: absolute;
  top: 10%;
  left: 10%;
  font: 500 0.875rem/1 monospace;
  letter-spacing: 0.06em;
}
.archive i {
  width: 76%;
  height: 1px;
  opacity: 0.55;
  background: linear-gradient(
    to right,
    transparent,
    #b6c3c6 12% 26%,
    #444 26% 30%,
    #c8cfd5 30% 44%,
    #c34d4d 44% 47%,
    #47494d 47% 82%,
    transparent
  );
}
.archive-name {
  width: 100%;
  text-align: start;
  padding: 0;
  cursor: pointer;
}
.archive-credit {
  min-height: 28px;
}
.corrupt .chart-cover {
  filter: saturate(0) brightness(0.4);
}
.corrupt .chart-title,
.archive-name:hover {
  text-shadow:
    1px 0 #d73537a6,
    -1px 0 #47bdd49e;
}
@media (prefers-reduced-motion: no-preference) {
  html:not([data-motion='reduced']) .archive i {
    animation: tune 5.7s steps(1, end) infinite;
  }
  html:not([data-motion='reduced']) .corrupt .chart-title {
    animation: skip 0.26s steps(2, end);
  }
}
@keyframes tune {
  90% {
    transform: translate(3%, 8px);
    box-shadow:
      -11px -9px #dd625c,
      9px 4px #4c768d;
  }
  92% {
    transform: translate(-12%, -3px) scaleX(0.65);
  }
  96% {
    transform: none;
    box-shadow: none;
  }
}
@keyframes skip {
  40% {
    transform: translateX(-4px);
  }
  80% {
    transform: translateX(2px);
  }
}
.chart-cover :deep(img) {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.26s var(--ease-standard);
}
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  html:not([data-motion='reduced']) .chart-cover:hover :deep(img) {
    transform: scale(1.025);
  }
}
.difficulty-marker {
  position: absolute;
  top: 8px;
  left: 8px;
  max-width: calc(100% - 16px);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  background: rgb(15 15 15 / 81%);
  color: white;
  font-weight: 600;
  font-size: 0.75rem;
  padding: 4px 8px;
  line-height: 1.35;
  border-radius: 6px;
}
.record-control {
  position: absolute;
  right: 8px;
  bottom: 8px;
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
  border: none;
  border-radius: 50%;
  background: #fcfcfff0;
  color: #181818;
  box-shadow: 0 1px 4px #0002;
  transition:
    background-color 0.16s,
    transform 0.16s;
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
  margin: 8px 0 4px;
  line-height: 1.35;
  font-weight: 600;
  font-size: 1rem;
  letter-spacing: -0.02em;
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
  font-size: 0.875rem;
  color: var(--text-muted);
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
  margin-inline-start: auto;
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
    margin: 8px 0 4px;
  }
  .difficulty-marker {
    top: 7px;
    left: 7px;
    max-width: calc(100% - 14px);
    font-size: 0.6875rem;
    letter-spacing: -0.02em;
    padding: 4px;
  }
  .record-control {
    right: 6px;
    bottom: 5px;
  }
  .record-play {
    width: 40px;
    height: 40px;
  }
  .chart-title {
    font-size: 0.9375rem;
  }
  .credit,
  .author {
    gap: 5px;
    font-size: 0.78rem;
  }
  .zone {
    margin-inline-start: auto;
    font-size: 0.6875rem;
  }
}
</style>
