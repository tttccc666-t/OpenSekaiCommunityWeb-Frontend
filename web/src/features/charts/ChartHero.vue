<script setup lang="ts">
import AgentByline from '../catalog/AgentByline.vue';
import { tr } from '../../i18n';

import { levelLabel } from '../catalog/types';
import { computed, ref, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import PublicAvatar from '../../components/PublicAvatar.vue';
import SongHeader from './SongHeader.vue';
import { preferredTitles } from '../../lib/preferences';
import ChartActions from './ChartActions.vue';
import PreviewButton from './PreviewButton.vue';
import { chartTrack } from './previewSession';
import type { ChartDetailData } from './types';

const props = defineProps<ChartDetailData>();
const expanded = ref(false);
watch(
  () => props.chart.id,
  () => {
    expanded.value = false;
  },
);
const byline = computed(() => [
  props.chart.author,
  ...(expanded.value ? props.chart.cocreators : props.chart.cocreators.slice(0, 2)),
]);
const titles = computed(() => preferredTitles(props.chart));
const audio = computed(() => chartTrack(props));
</script>

<template>
  <SongHeader
    :title="titles.primary"
    :subtitle="titles.secondary"
    :cover="chart.coverUrl"
    :difficulty="chart.difficulty"
    :level="levelLabel(chart)"
    :zone="chart.zone"
    :credits="detail.credits"
  >
    <div class="byline">
      <RouterLink
        class="chart-detail-author"
        v-for="(author, index) in byline"
        :key="author.id"
        :to="{ path: '/artist', query: { id: author.id } }"
      >
        <PublicAvatar
          :url="author.avatarUrl"
          :name="author.username"
          :verification="author.verificationType"
          :size="40"
        />
        <span v-if="!index">{{ chart.cocreators.length ? tr('联合谱师') : tr('谱师') }}</span
        ><b>{{ author.username }}</b>
      </RouterLink>
      <button
        v-if="chart.cocreators.length > 2"
        type="button"
        class="byline-more"
        :aria-expanded="expanded"
        @click="expanded = !expanded"
      >
        {{
          expanded
            ? tr('收起名单')
            : tr('另') + ' ' + (chart.cocreators.length - 2) + ' ' + tr('位谱师')
        }}
        <AppIcon name="arrow" :size="14" />
      </button>
      <AgentByline :items="chart.aiCredits" />
      <div class="chart-detail-counts">
        <span :title="detail.views + ' ' + tr('次浏览')"
          ><AppIcon name="eye" :size="18" />{{ detail.views
          }}<span class="sr-only"> {{ tr('次浏览') }}</span></span
        >
        <span :title="detail.downloads + ' ' + tr('次下载')"
          ><AppIcon name="download" :size="18" />{{ detail.downloads
          }}<span class="sr-only"> {{ tr('次下载') }}</span></span
        >
        <time
          v-if="detail.publishedAt"
          :title="tr('发布于') + ' ' + detail.publishedAt"
          :datetime="detail.publishedAt.replace(' ', 'T')"
        >
          <AppIcon name="calendar" :size="17" /><span class="sr-only">{{ tr('发布于') }} </span
          >{{ detail.publishedAt.slice(0, 10) }}
        </time>
      </div>
    </div>

    <template #actions>
      <ChartActions :id="chart.id" featured>
        <template v-if="audio" #default>
          <PreviewButton :track="audio" />
        </template>
      </ChartActions>
      <p v-if="!audio" class="unavailable">{{ tr('暂未提供音频试听。') }}</p>
    </template>
  </SongHeader>
</template>
<style scoped>
.unavailable {
  color: var(--song-muted);
  margin: 6px 0 0;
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
  color: inherit;
}
.byline-more {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 36px;
  padding: 6px 12px;
  border-radius: 999px;
  background: color-mix(in srgb, currentColor 9%, transparent);
  font-size: 0.85rem;
  font-weight: 600;
  cursor: pointer;
}
.byline-more svg {
  transform: rotate(90deg);
}
.byline-more[aria-expanded='true'] svg {
  transform: rotate(-90deg);
}
.chart-detail-author:hover b {
  text-decoration: underline;
}
.chart-detail-counts {
  border-inline-start: 1px solid var(--surface-border);
  padding-inline-start: clamp(12px, 2cqi, 26px);
  font-size: 0.9375rem;
  color: var(--song-muted);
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
@container song (max-width: 680px) {
  .byline:not(:has(.chart-detail-author + .chart-detail-author)) {
    justify-content: space-between;
  }
}
@container song (max-width: 395px) {
  .chart-detail-counts {
    gap: 6px 12px;
    font-size: 0.75rem;
  }
  .chart-detail-author {
    font-size: 0.9rem;
    gap: 6px;
  }
}
</style>
