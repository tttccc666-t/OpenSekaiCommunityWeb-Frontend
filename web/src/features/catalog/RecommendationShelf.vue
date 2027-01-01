<script setup lang="ts">
import { tr } from '../../i18n';

import { computed, ref, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import { surfaceStyle } from '../../lib/preferences';
import GlisseControl from '../glass/GlisseControl.vue';
import ChartCardSkeleton from './ChartCardSkeleton.vue';
import RecommendedTrack from './RecommendedTrack.vue';
import LostTransmission from './LostTransmission.vue';
import { useLostRecord } from './useLostRecord';
import { useRecommendationPlayback } from './useRecommendationPlayback';
import { useCatalog } from './useCatalog';
import type { CatalogFilter } from './types';
import { filterQuery } from './query';

const props = defineProps<{ applied: CatalogFilter }>();
const recommendation = useCatalog();
const playback = useRecommendationPlayback();
const lost = useLostRecord();
const { card, active, corrupt, toast } = lost;
const items = computed(() => {
  if (lost.pending.value) return [];
  const regular = recommendation.result.value?.items ?? [];
  return card.value
    ? [card.value, ...regular.filter((item) => item.id !== card.value?.id).slice(0, 4)]
    : regular;
});
const pool = ref('quality');
const pools = [
  {
    value: 'quality',
    get label() {
      return tr('上架区');
    },
  },
  {
    value: 'all',
    get label() {
      return tr('全分区');
    },
  },
];

function randomize(guaranteed = false) {
  playback.cancel();
  void lost.draw(props.applied, guaranteed);
  void recommendation.load({ ...filterQuery(props.applied), zone: pool.value, random: '1' });
}
watch(
  [() => JSON.stringify(filterQuery(props.applied)), pool, lost.forced],
  ([, , forced], [, , previous]) => randomize(forced && !previous),
  {
    immediate: true,
  },
);
function listen(id: number) {
  if (card.value?.id === id) {
    playback.cancel();
    lost.listen();
  } else {
    // Disarm before waiting for the other chart's potentially slow lookup.
    lost.stop();
    void playback.listen(id);
  }
}
const track = ref<HTMLElement>();
const canGoBack = ref(false);
const canGoForward = ref(false);
function syncTrack() {
  const el = track.value;
  canGoBack.value = !!el && el.scrollLeft > 1;
  canGoForward.value = !!el && el.scrollWidth - el.clientWidth - el.scrollLeft > 1;
}
function moveTrack(direction: number) {
  const el = track.value;
  if (el) el.scrollBy({ left: direction * el.clientWidth });
}
watch(
  track,
  (el, _, cleanUp) => {
    syncTrack();
    if (el && typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(syncTrack);
      observer.observe(el);
      cleanUp(() => observer.disconnect());
    }
  },
  { flush: 'post' },
);
watch(
  items,
  () => {
    playback.cancel();
    if (track.value) track.value.scrollLeft = 0;
    syncTrack();
  },
  { flush: 'post' },
);

const recommendationStatus = computed(() =>
  recommendation.pending.value || lost.pending.value
    ? tr('正在发现好谱…')
    : recommendation.error.value
      ? tr('推荐谱面加载失败。')
      : tr('已推荐 {0} 首谱面。', items.value.length),
);
</script>
<template>
  <section
    class="recommendations"
    aria-labelledby="recommend-title"
    :aria-busy="recommendation.pending.value || lost.pending.value"
  >
    <div class="recommend-heading">
      <h2 id="recommend-title"><AppIcon name="waveform" :size="26" />{{ tr('随机试听') }}</h2>
      <div class="recommend-actions">
        <label class="include-all">
          <span class="sr-only">{{ tr('随机试听分区') }}</span>
          <GlisseControl
            v-if="surfaceStyle === 'glass'"
            v-model="pool"
            kind="select"
            :label="tr('随机试听分区')"
            :items="pools"
          />
          <select v-else v-model="pool" :aria-label="tr('随机试听分区')">
            <option v-for="item in pools" :key="item.value" :value="item.value">
              {{ item.label }}
            </option>
          </select>
        </label>
        <UiButton
          class="redraw"
          type="button"
          :aria-label="tr('换一组')"
          :loading="surfaceStyle === 'glass' && recommendation.pending.value"
          @click="randomize(lost.unavailable.value)"
        >
          <AppIcon name="refresh" :size="19" /><span>{{ tr('换一组') }}</span>
        </UiButton>
      </div>
      <div v-if="canGoBack || canGoForward" class="recommend-pages">
        <UiButton
          type="button"
          class="btn btn-ghost btn-square"
          :aria-label="tr('上一组推荐')"
          :disabled="!canGoBack"
          @click="moveTrack(-1)"
        >
          <AppIcon name="chevron-left" />
        </UiButton>
        <UiButton
          type="button"
          class="btn btn-ghost btn-square"
          :aria-label="tr('下一组推荐')"
          :disabled="!canGoForward"
          @click="moveTrack(1)"
        >
          <AppIcon name="arrow" />
        </UiButton>
      </div>
    </div>
    <p class="sr-only">{{ tr('随机抽取最多 5 首，沿用下方的难度筛选。') }}</p>
    <p class="sr-only" role="status" aria-live="polite">{{ recommendationStatus }}</p>
    <p
      v-if="recommendation.error.value || playback.playbackError.value"
      class="inline-error"
      role="alert"
    >
      {{ recommendation.error.value || playback.playbackError.value }}
    </p>
    <p v-if="lost.unavailable.value" role="alert" class="inline-error">
      {{ tr('#67 暂时无法加载，请点击「换一组」重试。') }}
    </p>
    <div v-if="items.length" class="recommend-grid" ref="track" @scroll.passive="syncTrack">
      <RecommendedTrack
        v-for="(chart, index) in items"
        :key="chart.id"
        :chart="chart"
        :lost="card?.id === chart.id"
        :alias="index > 0 && index <= corrupt ? 'loadtest-' + String(index).padStart(3, '0') : ''"
        :playing="playback.playing.value === chart.id"
        :loading="playback.loading.value === chart.id"
        @listen="listen(chart.id)"
      />
    </div>
    <div
      v-else-if="recommendation.pending.value || lost.pending.value"
      class="recommend-grid"
      aria-hidden="true"
    >
      <ChartCardSkeleton v-for="index in 5" :key="index" compact />
    </div>
    <p v-else-if="!recommendation.error.value" class="section-hint">
      {{ tr('这个范围内还没有可推荐的谱面，试试其他分区。') }}
    </p>
  </section>
  <LostTransmission
    v-if="active"
    @corrupt="corrupt = $event"
    @reveal="lost.reveal"
    @finish="lost.finish"
  />
  <Teleport to="body">
    <div v-if="toast" class="lost-toast" role="status">
      <AppIcon name="trophy" :size="21" />
      <div>
        {{ tr('你不应该看见它') }}
        <small>{{
          toast === 'account'
            ? tr('隐藏成就 · 我的账户')
            : toast === 'local'
              ? tr('隐藏成就 · 仅保存在此浏览器')
              : tr('隐藏成就 · 本次未保存')
        }}</small>
      </div>
    </div>
  </Teleport>
</template>
<style scoped>
.lost-toast {
  position: fixed;
  z-index: 120;
  pointer-events: none;
  inset: max(22px, env(safe-area-inset-top)) auto auto 50%;
  translate: -50% 0;
  display: flex;
  align-items: center;
  gap: 14px;
  width: max-content;
  max-width: 90vw;
  padding: 12px 20px;
  border: 1px solid #53565a;
  background: #101114;
  color: #fafafa;
  border-radius: 12px;
  box-shadow: 0 8px 24px #0003;
}
.lost-toast small {
  display: block;
  color: #bbc0c7;
}
.recommendations {
  margin: 0 0 32px;
  container: records / inline-size;
}
.recommend-heading,
.recommend-actions,
.recommend-heading h2,
.redraw,
.recommend-pages {
  display: flex;
  align-items: center;
}
.recommend-heading {
  gap: 8px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}
.recommend-heading h2 {
  margin: 0 auto 0 0;
  font-size: 1.375rem;
  letter-spacing: -0.025em;
  line-height: 1.35;
  font-weight: 600;
  gap: 16px;
  overflow-wrap: anywhere;
}
.recommend-heading h2 .app-icon {
  color: currentColor;
}
.recommend-actions {
  gap: 16px;
  font-size: 0.9375rem;
  margin-inline-start: auto;
  max-width: 100%;
}
.include-all {
  display: flex;
  min-width: 0;
}
.include-all select {
  height: 38px;
  min-width: 0;
  max-width: 100%;
  text-overflow: ellipsis;
  padding: 0 12px;
  background: transparent;
  color: var(--color-base-content);
  border: none;
  border-radius: 9px;
  cursor: pointer;
}
.redraw {
  gap: 8px;
  min-height: 40px;
  padding: 0 4px;
  cursor: pointer;
  border-radius: 8px;
}
.redraw::before {
  content: '';
  width: 1px;
  height: 1.35em;
  background: var(--surface-border);
  margin-right: 8px;
}
.redraw:hover {
  color: var(--color-primary);
}
.recommendations[aria-busy='true'] .redraw .app-icon {
  animation: rotate-record 0.95s linear infinite;
}
@keyframes rotate-record {
  to {
    transform: rotate(360deg);
  }
}
.recommend-pages {
  gap: 5px;
}
.recommend-grid {
  --gap: var(--catalog-gap, 16px);
  display: grid;
  gap: var(--gap);
  grid-template-columns: repeat(5, minmax(0, 1fr));
}
@container records (width < 960px) {
  .recommend-grid {
    --visible: 4;
    grid-auto-flow: column;
    grid-template-columns: none;
    grid-auto-columns: calc((100% + var(--gap)) / var(--visible) - var(--gap));
    scroll-snap-type: x mandatory;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scrollbar-width: none;
    padding: 5px 4px 10px;
    scroll-padding-inline: 4px;
    margin: -5px -4px -10px;
  }
}
@container records (width < 760px) {
  .recommend-grid {
    --visible: 3;
  }
}
@container records (width < 540px) {
  .recommend-grid {
    --visible: 2;
  }
  .recommend-heading {
    gap: 8px;
    margin-bottom: 8px;
  }
  .recommend-heading h2 {
    gap: 8px;
    font-size: 1.125rem;
  }
  .recommend-heading h2 .app-icon {
    width: 20px;
    height: 20px;
  }
  .recommend-pages {
    display: none;
  }
  .recommend-actions {
    gap: 4px;
    font-size: 0.875rem;
  }
  .redraw {
    min-width: 40px;
    justify-content: center;
  }
  .redraw span {
    display: none;
  }
  .redraw::before {
    margin-right: 3px;
  }
  .include-all select {
    padding-inline: 6px;
    border-color: transparent;
    background-color: transparent;
  }
}
@media (max-width: 560px) {
  .recommendations {
    margin-bottom: 16px;
  }
}
@container records (width < 340px) {
  .recommend-heading h2 .app-icon {
    display: none;
  }
}
@media (prefers-reduced-motion: no-preference) {
  html:not([data-motion='reduced']) .recommend-grid {
    scroll-behavior: smooth;
  }
}
</style>
