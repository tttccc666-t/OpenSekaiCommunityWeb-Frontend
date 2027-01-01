<script setup lang="ts">
import { allowed } from '../account/staff';
import ContentTranslation from '../assistant/ContentTranslation.vue';
import { tr } from '../../i18n';

import { vGlassPanel } from '../glass/glassPanel';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import { computed, defineAsyncComponent, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import PageArtwork from '../../components/PageArtwork.vue';
import RevisionLinks from '../chart-history/RevisionLinks.vue';
import { usePlaybackFocus } from '../../lib/playbackFocus';
import ConfirmationImage from './ConfirmationImage.vue';
import PublishedRating from '../rating/PublishedRating.vue';
import { chartTrack, usePreview } from './previewSession';
import ChartHero from './ChartHero.vue';
import SonolusLevelPanel from '../sonolus/SonolusLevelPanel.vue';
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
const SimilarCharts = defineAsyncComponent(() => import('../rating/SimilarCharts.vue'));
const previewSession = usePreview();
function seekAnalysis(seconds: number) {
  const current = resource.result.value;
  if (!current) return;
  const song = chartTrack(current);
  if (song) void previewSession.seek(song, seconds + song.fillerSec);
}
const showChanges = ref(false);
const route = useRoute();
const resource = useChart();
useChartView(resource.result);
const account = useAccount();
const id = computed(() => chartIdFromQuery(route.query.id));
const chart = computed(() => resource.result.value?.chart);
const titles = computed(() => (chart.value ? preferredTitles(chart.value) : null));
const detail = computed(() => resource.result.value?.detail);
// A trailing, tags-only line is already represented by clickable tags below.
const description = computed(() => {
  const text = detail.value?.description.trimEnd() ?? '';
  const last = text.slice(text.lastIndexOf('\n') + 1).trim();
  const tags = chart.value?.tags ?? [];
  return last &&
    last.split(/\s+/).every((token) => token.startsWith('#') && tags.includes(token.slice(1)))
    ? text.slice(0, text.lastIndexOf('\n') < 0 ? 0 : text.lastIndexOf('\n')).trimEnd()
    : text;
});
const video = ref<HTMLVideoElement>();
const videoFocus = usePlaybackFocus(() => video.value?.pause());
const confirmation = ref<InstanceType<typeof ConfirmationImage>>();
const failedVideo = ref(false);
const renderVersion = ref(0);
const canDelete = computed(() => {
  const user = account.session.value?.user;
  return !!user && !!chart.value && (user.id === chart.value.author.id || allowed(user, 'charts'));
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
        [tr('谱面标题'), chart.value.scoreTitle],
        [tr('原曲名'), detail.value.originalTitle],
        [tr('中文译名'), chart.value.translatedTitle],
        [
          tr('谱师署名'),
          [
            ...new Set([
              detail.value.credits.charter || chart.value.author.username,
              ...chart.value.cocreators.map((p) => p.username),
            ]),
          ].join('、'),
        ],
      ].filter(([, value]) => value !== '')
    : [],
);

function refresh() {
  showChanges.value = false;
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
    document.title = `${titles.value?.primary || tr('谱面详情')} · OpenSekai Community Web`;
  },
  { immediate: true, flush: 'post' },
);
</script>
<template>
  <PageArtwork :src="chart?.coverUrl" mode="cover" />
  <div class="chart-detail-back">
    <RouterLink to="/"
      ><AppIcon name="right" class="rotate-arrow" :size="15" />{{ tr('返回谱面广场') }}</RouterLink
    >
  </div>
  <div v-if="id === null" class="error-state" role="alert">
    <AppIcon name="music" :size="32" />
    <h1>{{ tr('谱面链接无效') }}</h1>
    <p>{{ tr('请从谱面广场选择一个公开谱面。') }}</p>
    <UiLink class="btn btn-primary" to="/">{{ tr('浏览谱面广场') }}</UiLink>
  </div>
  <div v-else-if="resource.pending.value" class="loading-row" role="status" aria-busy="true">
    <span class="loading loading-spinner" />
    <h1>{{ tr('谱面详情') }}</h1>
    <p>{{ tr('正在加载公开谱面信息…') }}</p>
  </div>
  <div v-else-if="resource.error.value" class="error-state" role="alert">
    <AppIcon name="info" :size="32" />
    <h1>
      {{ resource.status.value === 404 ? tr('谱面不存在或尚未公开') : tr('暂时无法加载谱面') }}
    </h1>
    <p>{{ resource.error.value }}</p>
    <div class="chart-error-actions">
      <UiButton type="button" class="btn btn-outline" @click="refresh">{{
        tr('重新加载')
      }}</UiButton
      ><UiLink class="btn btn-ghost" to="/">{{ tr('返回谱面广场') }}</UiLink>
    </div>
  </div>
  <template v-else-if="chart && detail">
    <article class="record" aria-labelledby="chart-title">
      <ChartHero :key="chart.id" :chart="chart" :detail="detail" />
      <div class="record-layout">
        <div v-glass-panel class="chart-stage">
          <div v-glass-panel class="chart-confirmation">
            <PublishedRating
              :chart-id="chart.id"
              :revision="detail.revision"
              :level="chart.playLevel + (chart.isPlus ? 0.5 : 0)"
              :summary="chart.analysis"
              :jump-label="detail.audioUrl ? tr('定位试听') : undefined"
              @jump="seekAnalysis"
            />
          </div>
          <section class="chart-confirmation" aria-labelledby="chart-confirmation-title">
            <div class="confirmation-bar">
              <h2 id="chart-confirmation-title">
                <AppIcon name="waveform" />{{ tr('谱面确认图') }}
              </h2>
              <UiButton
                v-if="detail.imageUrl && !showChanges && !confirmation?.failed"
                type="button"
                class="btn btn-ghost"
                @click="confirmation?.enlarge()"
                ><AppIcon name="expand" :size="17" />{{ tr('放大查看') }}</UiButton
              >
              <UiButton
                v-if="detail.publicCommit"
                type="button"
                class="btn btn-ghost"
                :aria-pressed="showChanges"
                @click="showChanges = !showChanges"
              >
                <AppIcon :name="showChanges ? 'eye' : 'history'" :size="17" />{{
                  showChanges ? tr('查看原图') : tr('查看改动')
                }}
              </UiButton>
              <span v-else-if="detail.imagePending" class="result-count">{{ tr('待重绘') }}</span>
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
                ref="confirmation"
                embedded
                :key="`${chart.id}-${renderVersion}`"
                :src="detail.imageUrl"
                :title="chart.title"
              />
              <div v-else class="empty-state">
                <AppIcon name="info" :size="28" />
                <p>
                  {{
                    detail.imagePending
                      ? tr('确认图尚未生成，谱面文件不受影响。')
                      : tr('该谱面暂未提供可用的确认图。')
                  }}
                </p>
              </div>
            </template>
          </section>
          <section
            v-if="detail.videoUrl"
            class="chart-detail-video"
            aria-labelledby="chart-video-title"
          >
            <h2 id="chart-video-title">{{ tr('谱面视频') }}</h2>
            <p v-if="failedVideo" class="chart-media-unavailable" role="status">
              {{ tr('视频资源暂时不可用，其他谱面信息不受影响。') }}
            </p>
            <video
              v-else
              ref="video"
              @play="videoFocus.claim"
              @pause="videoFocus.release"
              controls
              preload="metadata"
              :src="detail.videoUrl"
              :poster="chart.coverUrl || undefined"
              @error="failedVideo = true"
            />
          </section>
        </div>
        <SimilarCharts class="chart-matches" :chart-id="chart.id" :revision="detail.revision" />
        <aside v-glass-panel class="chart-detail-content" :aria-label="tr('谱面信息')">
          <section
            v-if="detail.description || detail.collaborationLabel || chart.tags.length"
            class="chart-detail-description"
            aria-labelledby="chart-description-title"
          >
            <ContentTranslation :id="chart.id" resource="chart" :source="detail.description">
              <template #heading
                ><h2 id="chart-description-title">
                  <AppIcon name="music" />{{ tr('谱面介绍') }}
                </h2> </template
              ><template #before
                ><p v-if="detail.collaborationLabel" class="chart-collaboration-label">
                  {{ detail.collaborationLabel }}
                </p></template
              >

              <p v-if="description" class="chart-description-text">{{ description }}</p>
            </ContentTranslation>
            <div v-if="chart.tags.length" class="chart-detail-tags">
              <RouterLink
                v-for="tag in chart.tags"
                :key="tag"
                :to="{ path: '/', query: { q: `#${tag}` } }"
                >#{{ tag }}</RouterLink
              >
            </div>
          </section>
          <section
            v-if="credits.length"
            class="chart-detail-credits"
            aria-labelledby="chart-credits-title"
          >
            <h2 id="chart-credits-title"><AppIcon name="info" />{{ tr('创作信息') }}</h2>
            <dl>
              <div v-for="[label, value] in credits" :key="label">
                <dt>{{ label }}</dt>
                <dd>{{ value }}</dd>
              </div>
            </dl>
          </section>
          <SonolusLevelPanel
            v-if="detail.sonolus"
            :key="chart.id + ':' + detail.revision"
            :info="detail.sonolus"
            :id="chart.id"
            :revision="detail.revision"
            :owner="account.session.value?.user?.id === chart.author.id"
          />
          <section class="chart-versions">
            <div class="chart-owner-controls">
              <RevisionLinks :id="chart.id" :read-only="!canReplace" />
            </div>
            <p class="chart-detail-publication">
              <span v-if="detail.publishedAt"
                >{{ tr('发布于') }}
                <time :datetime="detail.publishedAt.replace(' ', 'T')">{{
                  detail.publishedAt
                }}</time></span
              ><span v-if="detail.updatedAt"
                >{{ tr('更新于') }}
                <time :datetime="detail.updatedAt.replace(' ', 'T')">{{
                  detail.updatedAt
                }}</time></span
              ><span v-if="detail.revision > 1"
                >{{ tr('第') }} {{ detail.revision }} {{ tr('版') }}</span
              >
            </p>
          </section>
          <ChartTools :key="`tools-${chart.id}`" :chart-id="chart.id" @updated="applyToolState" />
          <div v-if="canReplace" class="chart-owner-controls">
            <UiLink
              class="btn btn-ghost"
              :to="canDelete ? `/my-charts?chart=${chart.id}` : '/my-charts'"
              >{{ tr('作品与共创管理') }}</UiLink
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
        </aside>
        <ChartCommunity
          :key="chart.id"
          :chart-id="chart.id"
          :has-board="chart.zone === 'quality' && detail.sonolus?.state === 'ready'"
        />
      </div>
    </article>
  </template>
</template>
<style scoped>
.chart-detail-back {
  color: color-mix(in srgb, var(--color-base-content) 92%, transparent);
  font-size: 0.875rem;
  font-weight: 650;
  margin: -12px 0 clamp(12px, 1.5vw, 22px);
}
.chart-detail-back a {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 40px;
}
.chart-detail-back a:hover {
  color: var(--color-primary);
}
.record {
  container: record / inline-size;
  --record-muted: color-mix(in srgb, var(--color-base-content) 72%, transparent);
  --record-gap: clamp(14px, 1.5vw, 22px);
  --record-inset: clamp(14px, 1.6cqi, 22px);
}
.record-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(290px, 29%, 370px);
  grid-template-rows: auto auto 1fr;
  gap: var(--record-gap);
  margin-top: clamp(24px, 2.8cqi, 38px);
  align-items: start;
}
.chart-stage,
.chart-matches,
.chart-detail-content {
  min-width: 0;
  border-radius: clamp(16px, 1.6cqi, 22px);
  background: var(--color-base-100);
  padding: var(--record-inset);
  box-shadow: var(--surface-shadow);
}
.chart-detail-content {
  grid-area: 1 / 2 / -1 / 3;
  overflow-wrap: anywhere;
}
.chart-detail-content
  > :is(section, p, div):not([data-panel-material])
  + :is(section, p, div):not([data-panel-material]) {
  margin-top: 20px;
  padding-top: 18px;
  border-top: 1px solid var(--surface-border);
}
.record h2 {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: clamp(1.05rem, 1.5cqi, 1.24rem);
  line-height: 1.4;
}
.record h2 .app-icon {
  color: var(--color-primary);
}
.chart-confirmation :deep(.chart-render-control) {
  margin-top: 12px;
}
.chart-confirmation + .chart-confirmation {
  margin-block-start: var(--record-gap);
}
.confirmation-bar,
.chart-owner-controls,
.chart-detail-tags {
  display: flex;
  align-items: center;
  gap: 6px 10px;
  flex-wrap: wrap;
}
.confirmation-bar {
  border-bottom: 1px solid var(--surface-border);
  padding-bottom: 12px;
}
.confirmation-bar h2 {
  margin-right: auto;
}
.confirmation-bar .btn {
  font-size: 0.9rem;
  padding: 0 10px;
  min-height: 38px;
}
.chart-description-text {
  line-height: 1.7;
  margin: 10px 0 0;
  font-size: 0.95rem;
  white-space: pre-wrap;
}
.chart-detail-tags {
  margin-top: 14px;
}
.chart-detail-tags a {
  background: var(--color-secondary);
  color: var(--color-secondary-content);
  padding: 4px 9px;
  border-radius: 7px;
  font-size: 0.8125rem;
}
.chart-detail-tags a:hover {
  text-decoration: underline;
}
.chart-detail-credits dl {
  margin: 14px 0 0;
  display: grid;
  gap: 10px;
  font-size: 0.9rem;
  line-height: 1.6;
}
.chart-detail-credits dl div {
  display: grid;
  grid-template-columns: 4.5em minmax(0, 1fr);
  gap: 12px;
}
.chart-detail-credits dd {
  margin: 0;
}
.chart-detail-credits dt,
.chart-detail-publication {
  color: var(--record-muted);
}
.chart-detail-publication {
  display: grid;
  gap: 6px;
  margin: 10px 0 0;
  padding-left: 12px;
  border-left: 2px solid var(--color-primary);
  font-size: 0.84rem;
}
.chart-detail-publication time {
  font-variant-numeric: tabular-nums;
}
.chart-detail-video {
  margin-block-start: 20px;
  border-top: 1px solid var(--surface-border);
  padding-top: 16px;
}
.chart-detail-video video {
  display: block;
  width: 100%;
  max-height: 600px;
  margin-top: 14px;
  border-radius: 10px;
  background: #15151c;
}
.chart-media-unavailable,
.chart-error-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}
.chart-detail-content :deep(.chart-tools) {
  margin-bottom: 0;
}
@container record (max-width:860px) {
  .record-layout {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto;
  }
  .chart-detail-content {
    grid-area: auto;
  }
  .chart-detail-credits dl {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 250px), 1fr));
  }
  .confirmation-bar {
    gap: 4px;
  }
  .confirmation-bar .btn {
    padding-inline: 6px;
    font-size: 0.8125rem;
  }
}
@container record (max-width:380px) {
  .confirmation-bar:has([aria-pressed]) h2 {
    flex-basis: 100%;
  }
}
</style>
