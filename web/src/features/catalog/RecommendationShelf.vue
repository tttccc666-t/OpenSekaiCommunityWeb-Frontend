<script setup lang="ts">
import { tr } from '../../i18n';

import { computed, ref, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import { surfaceStyle } from '../../lib/preferences';
import GlisseControl from '../glass/GlisseControl.vue';
import ChartCardSkeleton from './ChartCardSkeleton.vue';
import RecommendedTrack from './RecommendedTrack.vue';
import { useRecommendationPlayback } from './useRecommendationPlayback';
import { useCatalog } from './useCatalog';
import type { CatalogFilter } from './types';
import { filterQuery } from './query';

const props = defineProps<{ applied: CatalogFilter }>();
const recommendation = useCatalog();
const playback = useRecommendationPlayback();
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

function randomize() {
  playback.cancel();
  void recommendation.load({ ...filterQuery(props.applied), zone: pool.value, random: '1' });
}
watch(() => JSON.stringify(filterQuery(props.applied)), randomize, { immediate: true });
watch(pool, randomize);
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
  recommendation.result,
  () => {
    playback.cancel();
    if (track.value) track.value.scrollLeft = 0;
    syncTrack();
  },
  { flush: 'post' },
);

const recommendationStatus = computed(() =>
  recommendation.pending.value
    ? tr('正在发现好谱…')
    : recommendation.error.value
      ? tr('推荐谱面加载失败。')
      : tr('已推荐 {0} 首谱面。', recommendation.result.value?.items.length ?? 0),
);
</script>
<template>
  <section
    class="recommendations"
    aria-labelledby="recommend-title"
    :aria-busy="recommendation.pending.value"
  >
    <div class="recommend-heading">
      <h2 id="recommend-title"><AppIcon name="shuffle" :size="20" />{{ tr('随机试听') }}</h2>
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
          @click="randomize"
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
    <div
      v-if="recommendation.result.value?.items.length"
      class="recommend-grid"
      ref="track"
      @scroll.passive="syncTrack"
    >
      <RecommendedTrack
        v-for="chart in recommendation.result.value.items"
        :key="chart.id"
        :chart="chart"
        :playing="playback.playing.value === chart.id"
        :loading="playback.loading.value === chart.id"
        @listen="playback.listen(chart.id)"
      />
    </div>
    <div v-else-if="recommendation.pending.value" class="recommend-grid" aria-hidden="true">
      <ChartCardSkeleton v-for="index in 5" :key="index" compact />
    </div>
    <p v-else-if="!recommendation.error.value" class="section-hint">
      {{ tr('这个范围内还没有可推荐的谱面，试试其他分区。') }}
    </p>
  </section>
</template>
<style scoped>
.recommendations {
  margin: 0 0 clamp(28px, 3.1vw, 46px);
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
  gap: 12px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}
.recommend-heading h2 {
  margin: 0 auto 0 0;
  font-size: clamp(1.28rem, 2vw, 1.625rem);
  letter-spacing: -0.025em;
  line-height: 1.35;
  font-weight: 700;
  gap: 10px;
  overflow-wrap: anywhere;
}
.recommend-heading h2::before {
  content: '';
  width: 5px;
  height: 1em;
  border-radius: 8px;
  background: var(--color-primary);
}
.recommend-heading h2 .app-icon {
  display: none;
}
.recommend-actions {
  gap: 14px;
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
  background: var(--color-base-100);
  color: var(--color-base-content);
  border: 1px solid var(--surface-border);
  border-radius: 9px;
  cursor: pointer;
}
.redraw {
  gap: 7px;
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
  --gap: clamp(12px, 1.25vw, 20px);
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
    padding: 3px 0 6px;
    margin-bottom: -6px;
  }
}
@container records (width < 760px) {
  .recommend-grid {
    --visible: 3.2;
  }
}
@container records (width < 540px) {
  .recommend-grid {
    --gap: 10px;
    --visible: 2.35;
  }
  .recommend-heading {
    gap: 4px;
    margin-bottom: 6px;
  }
  .recommend-heading h2 {
    gap: 8px;
    font-size: 1.0625rem;
  }
  .recommend-heading h2::before {
    display: none;
  }
  .recommend-heading h2 .app-icon {
    display: block;
    color: var(--color-primary);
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
@container records (width < 340px) {
  .recommend-grid {
    --visible: 2;
  }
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
