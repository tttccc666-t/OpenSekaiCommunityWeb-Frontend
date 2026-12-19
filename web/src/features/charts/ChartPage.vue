<script setup lang="ts">
import { vGlassPanel } from '../glass/glassPanel';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import { computed, defineAsyncComponent, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import RevisionLinks from '../chart-history/RevisionLinks.vue';
import PublicAvatar from '../../components/PublicAvatar.vue';
import { zoneLabels } from '../catalog/types';
import AudioPlayer from './AudioPlayer.vue';
import ConfirmationImage from './ConfirmationImage.vue';
import ChartActions from './ChartActions.vue';
import ChartCommunity from '../interactions/ChartCommunity.vue';
import ChartTools from '../chart-actions/ChartTools.vue';
import type { ChartToolState } from '../chart-actions/contract';
import DeleteChartButton from '../chart-delete/DeleteChartButton.vue';
import RenderChartButton from '../chart-render/RenderChartButton.vue';
import { useAccount } from '../account/useAccount';
import { chartIdFromQuery } from './query';
import { useChart } from './useChart';
import { useChartView } from './useChartView';
import { preferredTitles } from '../../lib/preferences';

const LatestScoreDiff = defineAsyncComponent(() => import('../chart-history/LatestScoreDiff.vue'));
const showChanges = ref(false);
const route = useRoute();
const resource = useChart();
useChartView(resource.result);
const account = useAccount();
const id = computed(() => chartIdFromQuery(route.query.id));
const chart = computed(() => resource.result.value?.chart);
const titles = computed(() => (chart.value ? preferredTitles(chart.value) : null));
const detail = computed(() => resource.result.value?.detail);
const failedCover = ref(false);
const failedVideo = ref(false);
const renderVersion = ref(0);
const canDelete = computed(() => {
  const user = account.session.value?.user;
  return (
    !!user && !!chart.value && (user.id === chart.value.author.id || user.isAdmin || user.isOwner)
  );
});
const canReplace = computed(
  () =>
    canDelete.value ||
    (!!account.session.value?.user &&
      !!chart.value?.cocreators.some((member) => member.id === account.session.value?.user?.id)),
);
const credits = computed(() =>
  detail.value && chart.value
    ? [
        ['谱师署名', detail.value.credits.charter || chart.value.author.username],
        ['作曲', detail.value.credits.composer],
        ['作词', detail.value.credits.lyricist],
        ['编曲', detail.value.credits.arranger],
        ['演唱', detail.value.credits.singer],
      ].filter(([, value]) => value !== '')
    : [],
);

function refresh() {
  showChanges.value = false;
  failedCover.value = false;
  failedVideo.value = false;
  if (id.value === null) resource.reset();
  else void resource.load(id.value);
}
function applyToolState(state: ChartToolState) {
  const current = resource.result.value;
  if (!current || current.chart.id !== state.chartId) return;
  resource.result.value = {
    ...current,
    chart: { ...current.chart, translatedTitle: state.translatedTitle, tags: [...state.tags] },
    detail: {
      ...current.detail,
      description: state.description,
      originalTitle: state.originalTitle,
    },
  };
}
function imageRegenerated() {
  const current = resource.result.value;
  if (!current || current.chart.id !== id.value) return;
  renderVersion.value++;
  // Reload only the image. Keep the mounted audio player and current playhead.
  resource.result.value = {
    ...current,
    detail: {
      ...current.detail,
      imagePending: false,
      imageUrl: `/web-api/chart-media.php?id=${current.chart.id}&kind=image`,
    },
  };
}
watch(() => route.query.id, refresh, { immediate: true });
watch(
  [() => route.fullPath, () => titles.value?.primary],
  () => {
    document.title = `${titles.value?.primary || '谱面详情'} · OpenSekai Community Web`;
  },
  { immediate: true, flush: 'post' },
);
</script>
<template>
  <div class="chart-detail-back">
    <RouterLink to="/"
      ><AppIcon name="arrow" class="rotate-arrow" :size="15" />返回谱面广场</RouterLink
    >
  </div>
  <div v-if="id === null" class="error-state" role="alert">
    <AppIcon name="music" :size="32" />
    <h1>谱面链接无效</h1>
    <p>请从谱面广场选择一个公开谱面。</p>
    <UiLink class="btn btn-primary" to="/">浏览谱面广场</UiLink>
  </div>
  <div v-else-if="resource.pending.value" class="loading-row" role="status" aria-busy="true">
    <span class="loading loading-spinner" />
    <h1>谱面详情</h1>
    <p>正在加载公开谱面信息…</p>
  </div>
  <div v-else-if="resource.error.value" class="error-state" role="alert">
    <AppIcon name="info" :size="32" />
    <h1>{{ resource.status.value === 404 ? '谱面不存在或尚未公开' : '暂时无法加载谱面' }}</h1>
    <p>{{ resource.error.value }}</p>
    <div class="chart-error-actions">
      <UiButton type="button" class="btn btn-outline" @click="refresh">重新加载</UiButton
      ><UiLink class="btn btn-ghost" to="/">返回谱面广场</UiLink>
    </div>
  </div>
  <template v-else-if="chart && detail">
    <article v-glass-panel class="chart-detail" aria-labelledby="chart-title">
      <header class="chart-detail-header">
        <div class="chart-detail-artwork">
          <img
            v-if="chart.coverUrl && !failedCover"
            :src="chart.coverUrl"
            :alt="`${chart.title} 曲绘`"
            decoding="async"
            @error="failedCover = true"
          /><span v-else><AppIcon name="music" :size="56" /></span>
        </div>
        <div class="chart-detail-summary">
          <div class="chart-detail-primary">
            <div class="chart-detail-badges">
              <span class="detail-difficulty" :class="chart.difficulty"
                >{{ chart.difficulty.toUpperCase() }} · {{ chart.playLevel }}</span
              ><span class="detail-zone" :class="chart.zone">{{ zoneLabels[chart.zone] }}</span>
            </div>
            <h1 id="chart-title">{{ titles?.primary || chart.title }}</h1>
            <div class="chart-detail-author">
              <RouterLink :to="{ path: '/artist', query: { id: chart.author.id } }"
                ><PublicAvatar
                  :url="chart.author.avatarUrl"
                  :verification="chart.author.verificationType"
                  :size="44"
                /><span
                  ><small>谱师 · 发布者</small><b>{{ chart.author.username }}</b></span
                ></RouterLink
              >
            </div>
            <ChartActions :key="chart.id" :id="chart.id" />
            <dl
              v-if="chart.scoreTitle || detail.originalTitle || chart.translatedTitle"
              class="chart-title-metadata"
            >
              <div v-if="chart.scoreTitle">
                <dt>谱面标题</dt>
                <dd>{{ chart.scoreTitle }}</dd>
              </div>
              <div v-if="detail.originalTitle">
                <dt>原曲名</dt>
                <dd>{{ detail.originalTitle }}</dd>
              </div>
              <div v-if="chart.translatedTitle">
                <dt>中文译名</dt>
                <dd>{{ chart.translatedTitle }}</dd>
              </div>
            </dl>
            <p v-if="chart.cocreators.length" class="chart-detail-coauthors">
              <span>已接受的共创谱师</span
              ><RouterLink
                v-for="person in chart.cocreators"
                :key="person.id"
                :to="{ path: '/artist', query: { id: person.id } }"
                >{{ person.username }}</RouterLink
              >
            </p>
          </div>
          <p class="chart-detail-publication">
            <span v-if="detail.publishedAt"
              >发布于
              <time :datetime="detail.publishedAt.replace(' ', 'T')">{{
                detail.publishedAt
              }}</time></span
            ><span v-if="detail.updatedAt"
              >更新于
              <time :datetime="detail.updatedAt.replace(' ', 'T')">{{
                detail.updatedAt
              }}</time></span
            ><span v-if="detail.revision > 1">第 {{ detail.revision }} 版</span>
          </p>
          <div class="chart-detail-counts" aria-label="公开谱面统计">
            <span>{{ detail.views }} 次浏览</span><span>{{ detail.downloads }} 次下载</span>
          </div>
        </div>
      </header>
      <div class="chart-detail-content">
        <section
          v-if="credits.length"
          class="chart-detail-credits"
          aria-labelledby="chart-credits-title"
        >
          <h2 id="chart-credits-title">创作信息</h2>
          <dl>
            <div v-for="[label, value] in credits" :key="label">
              <dt>{{ label }}</dt>
              <dd>{{ value }}</dd>
            </div>
          </dl>
        </section>
        <section
          v-if="detail.description || detail.collaborationLabel || chart.tags.length"
          class="chart-detail-description"
          aria-labelledby="chart-description-title"
        >
          <h2 id="chart-description-title">谱面介绍</h2>
          <p v-if="detail.collaborationLabel" class="chart-collaboration-label">
            {{ detail.collaborationLabel }}
          </p>
          <p v-if="detail.description" class="chart-description-text">{{ detail.description }}</p>
          <div v-if="chart.tags.length" class="chart-detail-tags">
            <RouterLink
              v-for="tag in chart.tags"
              :key="tag"
              :to="{ path: '/', query: { q: `#${tag}` } }"
              >#{{ tag }}</RouterLink
            >
          </div>
        </section>
        <AudioPlayer
          v-if="detail.audioUrl"
          :key="chart.id"
          :src="detail.audioUrl"
          :mime-type="detail.audioMimeType"
          :duration-sec="chart.audioDurationSec"
          :filler-sec="detail.fillerSec"
        />
        <p v-else class="chart-media-unavailable">
          <AppIcon name="music" :size="18" />该谱面暂未提供可用的音频试听资源。
        </p>
        <section
          v-if="detail.videoUrl"
          class="chart-detail-video"
          aria-labelledby="chart-video-title"
        >
          <h2 id="chart-video-title">谱面视频</h2>
          <p v-if="failedVideo" class="chart-media-unavailable" role="status">
            视频资源暂时不可用，其他谱面信息不受影响。
          </p>
          <video
            v-else
            controls
            preload="metadata"
            :src="detail.videoUrl"
            :poster="chart.coverUrl || undefined"
            @error="failedVideo = true"
          />
        </section>
      </div>
    </article>
    <ChartTools :key="`tools-${chart.id}`" :chart-id="chart.id" @updated="applyToolState" />
    <div class="chart-owner-controls">
      <RevisionLinks :id="chart.id" :read-only="!canReplace" />
      <UiLink
        v-if="canReplace"
        class="btn btn-ghost"
        :to="canDelete ? `/my-charts?chart=${chart.id}` : '/my-charts'"
        >作品与共创管理</UiLink
      >
    </div>
    <div v-if="canDelete" class="chart-owner-controls">
      <DeleteChartButton
        :key="`delete-${chart.id}`"
        :chart-id="chart.id"
        :title="chart.title"
        @deleted="refresh"
      />
    </div>
    <ChartCommunity :key="chart.id" :chart-id="chart.id" />
    <section class="chart-confirmation" aria-labelledby="chart-confirmation-title">
      <div class="section-heading">
        <h2 id="chart-confirmation-title">谱面确认图</h2>
        <UiButton
          v-if="detail.publicCommit"
          type="button"
          class="btn btn-outline"
          :aria-pressed="showChanges"
          @click="showChanges = !showChanges"
        >
          <AppIcon :name="showChanges ? 'eye' : 'history'" :size="17" />{{
            showChanges ? '查看原图' : '查看改动'
          }}
        </UiButton>
        <span v-else class="result-count">{{ detail.imagePending ? '待重绘' : '公开确认图' }}</span>
      </div>
      <LatestScoreDiff
        v-if="showChanges && detail.publicCommit"
        :id="chart.id"
        :revision="detail.publicCommit"
      />
      <template v-else>
        <RenderChartButton
          :key="`render-${chart.id}`"
          :chart-id="chart.id"
          @regenerated="imageRegenerated"
        />
        <ConfirmationImage
          v-if="detail.imageUrl"
          :key="`${chart.id}-${renderVersion}`"
          :src="detail.imageUrl"
          :title="chart.title"
        />
        <div v-else class="empty-state">
          <AppIcon name="info" :size="28" />
          <p>
            {{
              detail.imagePending
                ? '确认图尚未生成，谱面文件不受影响。'
                : '该谱面暂未提供可用的确认图。'
            }}
          </p>
        </div>
      </template>
    </section>
  </template>
</template>
<style scoped>
.chart-detail-back {
  margin-bottom: 20px;
  color: color-mix(in srgb, var(--color-base-content) 65%, transparent);
  font-size: 0.75rem;
}
.chart-detail-back a {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.chart-detail-back a:hover,
.chart-detail-author a:hover,
.chart-detail-coauthors a:hover {
  color: var(--color-primary);
}
.chart-detail {
  border: 1px solid var(--surface-border);
  border-radius: var(--radius-panel);
  background: var(--color-base-100);
  box-shadow: var(--surface-shadow);
  overflow: hidden;
}
.chart-detail-header {
  display: grid;
  grid-template-columns: minmax(210px, 280px) minmax(0, 1fr);
  align-items: start;
  gap: 30px;
  padding: 30px;
}
.chart-detail-artwork {
  display: grid;
  aspect-ratio: 1;
  overflow: hidden;
  border-radius: 10px;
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
.chart-detail-summary {
  min-width: 0;
}
.chart-detail-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 15px;
}
.detail-difficulty,
.detail-zone {
  display: inline-flex;
  align-items: center;
  border-radius: 5px;
  padding: 4px 9px;
  font-size: 0.6875rem;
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
.chart-detail-summary h1 {
  font-size: clamp(1.5625rem, 2.4vw, 2.125rem);
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.chart-title-metadata {
  display: grid;
  gap: 6px;
  margin: 18px 0 22px;
}
.chart-title-metadata > div {
  display: grid;
  grid-template-columns: 60px minmax(0, 1fr);
  align-items: baseline;
  gap: 10px;
}
.chart-title-metadata dt {
  color: color-mix(in srgb, var(--color-base-content) 55%, transparent);
  font-size: 0.6875rem;
}
.chart-title-metadata dd {
  margin: 0;
  font-size: 0.8125rem;
  overflow-wrap: anywhere;
}
.chart-detail-author {
  margin: 20px 0 24px;
}
.chart-detail-author a {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  max-width: 100%;
}
.chart-detail-author a > span:last-child {
  min-width: 0;
  overflow-wrap: anywhere;
}
.chart-detail-author small {
  display: block;
  font-size: 0.75rem;
  color: color-mix(in srgb, var(--color-base-content) 60%, transparent);
}
.chart-detail-author b {
  display: block;
  font-size: 1rem;
}
.chart-detail-coauthors {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  margin: 14px 0 0;
  font-size: 0.75rem;
}
.chart-detail-coauthors > span {
  color: color-mix(in srgb, var(--color-base-content) 55%, transparent);
  font-size: 0.6875rem;
}
.chart-detail-coauthors a {
  overflow-wrap: anywhere;
}
.chart-detail-publication {
  display: flex;
  flex-wrap: wrap;
  gap: 3px 14px;
  margin: 18px 0 0;
  font-size: 0.625rem;
  color: color-mix(in srgb, var(--color-base-content) 60%, transparent);
}
.chart-detail-counts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 9px 16px;
  margin-top: 16px;
  font-size: 0.6875rem;
  color: color-mix(in srgb, var(--color-base-content) 65%, transparent);
}
.chart-detail-counts > span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.chart-detail-counts b {
  color: var(--color-base-content);
  font-size: 0.875rem;
}
.chart-detail-counts small {
  font-size: 0.625rem;
}
.chart-detail-content {
  display: grid;
  gap: 26px;
  padding: 0 30px 30px;
}
.chart-detail-content h2 {
  margin-bottom: 14px;
  font-size: 1rem;
}
.chart-detail-credits {
  padding-top: 25px;
  border-top: 1px solid var(--color-base-300);
}
.chart-detail-credits dl {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 15px 26px;
  margin: 0;
}
.chart-detail-credits dt {
  color: color-mix(in srgb, var(--color-base-content) 55%, transparent);
  font-size: 0.6875rem;
}
.chart-detail-credits dd {
  margin: 3px 0 0;
  font-size: 0.8125rem;
  overflow-wrap: anywhere;
}
.chart-collaboration-label {
  font-weight: 650;
}
.chart-description-text {
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: 0.9375rem;
  line-height: 1.8;
}
.chart-detail-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 18px;
}
.chart-detail-tags a {
  padding: 4px 9px;
  border-radius: 5px;
  background: var(--color-secondary);
  color: var(--color-primary);
  font-size: 0.6875rem;
  overflow-wrap: anywhere;
}
.chart-media-unavailable {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  padding: 16px;
  border-radius: 9px;
  background: var(--color-base-200);
  color: color-mix(in srgb, var(--color-base-content) 60%, transparent);
  font-size: 0.75rem;
}
.chart-detail-video video {
  display: block;
  width: 100%;
  max-height: 600px;
  border-radius: 10px;
  background: #15151c;
}
.chart-error-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
.chart-confirmation {
  margin-bottom: 32px;
}
.tablet-layout .chart-detail-back {
  margin-bottom: 10px;
  font-size: 0.875rem;
}
.tablet-layout .chart-detail-back a {
  min-height: 44px;
}
.tablet-layout .chart-detail {
  container: chart-detail / inline-size;
}
/* Keep the actionable summary together while dates and counts sit under the jacket. */
.tablet-layout .chart-detail-header {
  grid-template-columns: clamp(166px, 32cqi, 250px) minmax(0, 1fr);
  grid-template-rows: auto auto 1fr;
  gap: 8px clamp(16px, 3cqi, 32px);
  padding: clamp(16px, 3cqi, 28px);
}
.tablet-layout .chart-detail-summary {
  display: contents;
}
.tablet-layout .chart-detail-primary {
  grid-column: 2;
  grid-row: 1 / -1;
  min-width: 0;
}
.tablet-layout .chart-detail-author {
  margin: 14px 0;
}
.tablet-layout .chart-primary-actions {
  margin-top: 14px;
  padding-top: 14px;
}
.tablet-layout .chart-title-metadata {
  margin: 14px 0 0;
}
.tablet-layout .chart-detail-publication,
.tablet-layout .chart-detail-counts {
  margin: 0;
  font-size: 0.75rem;
  gap: 2px 12px;
  font-variant-numeric: tabular-nums;
}
.tablet-layout .chart-detail-publication time {
  white-space: nowrap;
}
.tablet-layout .chart-detail-content {
  grid-template-columns: minmax(0, 1fr);
  gap: 20px;
  padding: 0 clamp(16px, 3cqi, 28px) clamp(16px, 3cqi, 28px);
}
.tablet-layout .chart-detail-credits {
  padding-top: 18px;
}
.tablet-layout .chart-detail-tags a {
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  font-size: 0.8125rem;
}
.tablet-layout .chart-collaboration-label {
  overflow-wrap: anywhere;
}
@container chart-detail (min-width: 620px) {
  .chart-detail-content .detail-audio {
    display: grid;
    grid-template-columns: minmax(0, 1fr) clamp(220px, 30cqi, 300px);
    align-items: center;
    column-gap: 24px;
    padding: 16px 20px;
  }
  .chart-detail-content :deep(.detail-audio-heading),
  .chart-detail-content :deep(.detail-audio > p) {
    grid-column: 1 / -1;
  }
  .chart-detail-content :deep(.detail-audio-heading) {
    margin-bottom: 10px;
  }
  .chart-detail-content :deep(.detail-audio-volume) {
    margin: 0;
    padding: 0;
    border-top: 0;
    gap: 6px;
  }
}
@container chart-detail (min-width: 800px) {
  .chart-detail .chart-detail-content:has(.chart-detail-credits + .chart-detail-description) {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);
    column-gap: 28px;
    border-top: 1px solid var(--color-base-300);
    padding-top: 18px;
  }
  .chart-detail-content:has(.chart-detail-description) .chart-detail-credits {
    border-top: 0;
    padding-top: 0;
  }
  .chart-detail-content:has(.chart-detail-description) .chart-detail-credits dl {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .chart-detail-content > :is(.detail-audio, .chart-media-unavailable, .chart-detail-video) {
    grid-column: 1 / -1;
  }
}
@media (max-width: 1100px) {
  .chart-detail-header {
    grid-template-columns: minmax(180px, 230px) minmax(0, 1fr);
    gap: 24px;
    padding: 24px;
  }
  .chart-detail-content {
    padding: 0 24px 24px;
  }
}
@media (max-width: 650px) {
  .chart-detail-header {
    grid-template-columns: 1fr;
    gap: 24px;
    padding: 20px;
  }
  .chart-detail-artwork {
    width: min(100%, 210px);
    justify-self: center;
  }
  .chart-detail-content {
    padding: 0 20px 20px;
    gap: 24px;
  }
  .chart-detail-credits dl {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px 20px;
  }
  .chart-title-metadata > div {
    grid-template-columns: 55px minmax(0, 1fr);
  }
}
</style>
