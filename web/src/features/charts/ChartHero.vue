<script setup lang="ts">
import { computed, ref } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import PublicAvatar from '../../components/PublicAvatar.vue';
import { zoneLabels } from '../catalog/types';
import { vGlassPanel } from '../glass/glassPanel';
import { preferredTitles } from '../../lib/preferences';
import ChartActions from './ChartActions.vue';
import PreviewButton from './PreviewButton.vue';
import { chartTrack } from './previewSession';
import type { ChartDetailData } from './types';

const props = defineProps<ChartDetailData>();
const titles = computed(() => preferredTitles(props.chart));
// Only typography differs on many older uploads. Preserve both spellings in credits.
const compareTitle = (s: string) => s.normalize('NFKC').replace(/\s/g, '').toLowerCase();
const subtitle = computed(() =>
  compareTitle(titles.value.primary) === compareTitle(titles.value.secondary)
    ? ''
    : titles.value.secondary,
);
const audio = computed(() => chartTrack(props));
const failedCover = ref(false);
</script>

<template>
  <header v-glass-panel class="chart-detail chart-detail-header">
    <div class="chart-detail-artwork">
      <img
        v-if="chart.coverUrl && !failedCover"
        :src="chart.coverUrl"
        :alt="`${chart.title} 曲绘`"
        decoding="async"
        @error="failedCover = true"
      /><span v-else><AppIcon name="music" :size="56" /></span>
    </div>

    <div class="song">
      <div class="chart-detail-badges">
        <span class="detail-difficulty" :class="chart.difficulty"
          >{{ chart.difficulty.toUpperCase() }} · {{ chart.playLevel }}</span
        ><span class="detail-zone" :class="chart.zone">{{ zoneLabels[chart.zone] }}</span>
      </div>

      <h1 id="chart-title">{{ titles.primary }}</h1>
      <p v-if="subtitle" class="alternate-title">{{ subtitle }}</p>
    </div>
    <div class="byline">
      <RouterLink
        class="chart-detail-author"
        :to="{ path: '/artist', query: { id: chart.author.id } }"
      >
        <PublicAvatar
          :url="chart.author.avatarUrl"
          :name="chart.author.username"
          :verification="chart.author.verificationType"
          :size="40"
        />
        <span>谱师</span><b>{{ chart.author.username }}</b>
      </RouterLink>
      <div class="chart-detail-counts">
        <span :title="detail.views + ' 次浏览'"
          ><AppIcon name="eye" :size="18" />{{ detail.views
          }}<span class="sr-only"> 次浏览</span></span
        >
        <span :title="detail.downloads + ' 次下载'"
          ><AppIcon name="download" :size="18" />{{ detail.downloads
          }}<span class="sr-only"> 次下载</span></span
        >
        <time
          v-if="detail.publishedAt"
          :title="'发布于 ' + detail.publishedAt"
          :datetime="detail.publishedAt.replace(' ', 'T')"
        >
          <AppIcon name="calendar" :size="17" /><span class="sr-only">发布于 </span
          >{{ detail.publishedAt.slice(0, 10) }}
        </time>
      </div>
    </div>
    <ChartActions :id="chart.id" featured
      ><PreviewButton v-if="audio" :track="audio"
    /></ChartActions>
    <p v-if="!audio" class="unavailable">暂未提供音频试听。</p>
  </header>
</template>
<style scoped>
.chart-detail-header {
  display: grid;
  grid-template-columns: clamp(192px, 22cqi, 268px) minmax(0, 1fr);
  align-items: center;
  align-content: center;
  gap: clamp(12px, 1.3cqi, 20px) clamp(18px, 2.5cqi, 32px);
  border: 1px solid var(--surface-border);
  border-radius: var(--radius-panel);
  background: var(--color-base-100);
  box-shadow: var(--surface-shadow);
  padding: clamp(16px, 1.8cqi, 24px);
}
.chart-detail-artwork {
  grid-row: 1 / span 3;
  width: 100%;
  display: grid;
  aspect-ratio: 1;
  overflow: hidden;
  border-radius: 12px;
  background: var(--color-secondary);
}
.chart-detail-artwork img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.chart-detail-artwork > span {
  display: grid;
  place-items: center;
  color: var(--color-primary);
}

.chart-detail-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 0.6em;
}
.detail-difficulty,
.detail-zone {
  display: inline-flex;
  align-items: center;
  border-radius: 5px;
  padding: 4px 9px;
  font-size: 0.8125rem;
  font-weight: 700;
  line-height: 1.5;
}
.detail-difficulty {
  color: white;
  background: #8421a6;
}
.detail-difficulty.easy {
  background: #277b48;
}
.detail-difficulty.normal {
  background: #1d69bb;
}
.detail-difficulty.hard {
  background: #966009;
}
.detail-difficulty.expert {
  background: #bd343e;
}
.detail-difficulty.append {
  background: #a72c9b;
}
.detail-zone {
  background: #e0f2e8;
  color: #276445;
}
.detail-zone.beginner {
  background: #ebe8f5;
  color: #5a5077;
}
.detail-zone.abstract {
  background: #fff0cf;
  color: #845412;
}

.song {
  overflow-wrap: anywhere;
}
h1 {
  margin: 0;
  font-size: clamp(1.625rem, 3.5cqi, 2.75rem);
  font-weight: 800;
  line-height: 1.22;
  letter-spacing: -0.02em;
}
.alternate-title,
.unavailable {
  margin: 0.2em 0 0;
  font-size: clamp(1rem, 1.75cqi, 1.375rem);
  color: var(--record-muted);
  line-height: 1.4;
}
.unavailable {
  grid-column: 2;
  font-size: 0.85rem;
}

.byline,
.chart-detail-counts,
.chart-detail-counts > *,
.chart-detail-author {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.byline,
.chart-detail-counts {
  flex-wrap: wrap;
  gap: 10px clamp(12px, 2cqi, 26px);
}
.chart-detail-author {
  font-size: 1rem;
}
.chart-detail-author > span:not(:first-child) {
  white-space: nowrap;
}
.chart-detail-author b {
  overflow-wrap: anywhere;
  color: var(--color-primary);
}
.chart-detail-author:hover b {
  text-decoration: underline;
}
.chart-detail-counts {
  border-inline-start: 1px solid var(--surface-border);
  padding-inline-start: clamp(12px, 2cqi, 26px);
  font-size: 0.9375rem;
  color: var(--record-muted);
  font-variant-numeric: tabular-nums;
}
@container record (max-width:810px) {
  .chart-detail-counts {
    border: 0;
    padding: 0;
    font-size: 0.8125rem;
  }
  .chart-detail-counts > * {
    gap: 5px;
  }
  .byline {
    gap: 8px 14px;
  }
}
@container record (max-width:680px) {
  .chart-detail-header {
    grid-template-columns: clamp(88px, 29cqi, 152px) minmax(0, 1fr);
    gap: 14px;
    padding: clamp(12px, 3cqi, 18px);
  }
  .chart-detail-artwork {
    grid-row: 1;
  }
  .byline,
  .chart-primary-actions,
  .unavailable {
    grid-column: 1/-1;
  }
  .byline {
    justify-content: space-between;
  }
  h1 {
    font-size: clamp(1.18rem, 5cqi, 1.7rem);
  }
  .alternate-title {
    font-size: 0.9rem;
  }
  .chart-detail-badges {
    gap: 5px;
    margin-bottom: 7px;
  }
  .detail-difficulty,
  .detail-zone {
    font-size: 0.6875rem;
    padding: 3px 6px;
  }
}
@container record (max-width:390px) {
  .chart-detail-counts {
    gap: 6px 12px;
    font-size: 0.75rem;
  }
  .chart-detail-author {
    font-size: 0.9rem;
    gap: 6px;
  }
  .chart-detail-header {
    gap: 12px;
  }
}
</style>
