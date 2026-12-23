<script setup lang="ts">
import { vGlassPanel } from '../glass/glassPanel';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import { computed, defineAsyncComponent, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import RevisionLinks from '../chart-history/RevisionLinks.vue';
import { usePlaybackFocus } from '../../lib/playbackFocus';
import ConfirmationImage from './ConfirmationImage.vue';
import ChartHero from './ChartHero.vue';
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
        ['谱面标题', chart.value.scoreTitle],
        ['原曲名', detail.value.originalTitle],
        ['中文译名', chart.value.translatedTitle],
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
      ><AppIcon name="right" class="rotate-arrow" :size="15" />返回谱面广场</RouterLink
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
    <article class="record" aria-labelledby="chart-title">
      <ChartHero :key="chart.id" :chart="chart" :detail="detail" />
      <div class="record-layout">
        <div v-glass-panel class="chart-stage">
          <section class="chart-confirmation" aria-labelledby="chart-confirmation-title">
            <div class="confirmation-bar">
              <h2 id="chart-confirmation-title">谱面确认图</h2>
              <UiButton
                v-if="detail.imageUrl && !showChanges && !confirmation?.failed"
                type="button"
                class="btn btn-ghost"
                @click="confirmation?.enlarge()"
                ><AppIcon name="expand" :size="17" />放大查看</UiButton
              >
              <UiButton
                v-if="detail.publicCommit"
                type="button"
                class="btn btn-ghost"
                :aria-pressed="showChanges"
                @click="showChanges = !showChanges"
              >
                <AppIcon :name="showChanges ? 'eye' : 'history'" :size="17" />{{
                  showChanges ? '查看原图' : '查看改动'
                }}
              </UiButton>
              <span v-else-if="detail.imagePending" class="result-count">待重绘</span>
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
                      ? '确认图尚未生成，谱面文件不受影响。'
                      : '该谱面暂未提供可用的确认图。'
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
            <h2 id="chart-video-title">谱面视频</h2>
            <p v-if="failedVideo" class="chart-media-unavailable" role="status">
              视频资源暂时不可用，其他谱面信息不受影响。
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
        <aside v-glass-panel class="chart-detail-content" aria-label="谱面信息">
          <section
            v-if="detail.description || detail.collaborationLabel || chart.tags.length"
            class="chart-detail-description"
            aria-labelledby="chart-description-title"
          >
            <h2 id="chart-description-title">谱面介绍</h2>
            <p v-if="detail.collaborationLabel" class="chart-collaboration-label">
              {{ detail.collaborationLabel }}
            </p>
            <p v-if="description" class="chart-description-text">{{ description }}</p>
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
            <h2 id="chart-credits-title">创作信息</h2>
            <dl>
              <div v-for="[label, value] in credits" :key="label">
                <dt>{{ label }}</dt>
                <dd>{{ value }}</dd>
              </div>
            </dl>
          </section>
          <p v-if="chart.cocreators.length" class="chart-detail-coauthors">
            <span>已接受的共创谱师</span
            ><RouterLink
              v-for="person in chart.cocreators"
              :key="person.id"
              :to="{ path: '/artist', query: { id: person.id } }"
              >{{ person.username }}</RouterLink
            >
          </p>
          <section class="chart-versions">
            <div class="chart-owner-controls">
              <RevisionLinks :id="chart.id" :read-only="!canReplace" />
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
          </section>
          <ChartTools :key="`tools-${chart.id}`" :chart-id="chart.id" @updated="applyToolState" />
          <div v-if="canReplace" class="chart-owner-controls">
            <UiLink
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
        </aside>
        <ChartCommunity :key="chart.id" :chart-id="chart.id" />
      </div></article
  ></template>
</template>
<style scoped>
.chart-detail-back {
  color: color-mix(in srgb, var(--color-base-content) 80%, transparent);
  font-size: 0.9375rem;
  margin: -8px 0 14px;
}
.chart-detail-back a {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 32px;
}
.chart-detail-back a:hover,
.chart-detail-coauthors a:hover {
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
  grid-template-rows: auto 1fr;
  gap: var(--record-gap);
  margin-top: var(--record-gap);
  align-items: start;
}
.chart-stage,
.chart-detail-content {
  min-width: 0;
  border-radius: var(--radius-panel);
  background: var(--color-base-100);
  padding: var(--record-inset);
  box-shadow: var(--surface-shadow);
}
.chart-detail-content {
  grid-area: 1/2/3/3;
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
  font-size: clamp(1.1rem, 1.7cqi, 1.35rem);
  line-height: 1.4;
}
.confirmation-bar,
.chart-owner-controls,
.chart-detail-tags,
.chart-detail-coauthors {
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
.chart-detail-tags a:hover,
.chart-detail-coauthors a:hover {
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
.chart-detail-publication,
.chart-detail-coauthors span {
  color: var(--record-muted);
}
.chart-detail-coauthors {
  font-size: 0.9rem;
}
.chart-detail-coauthors a {
  color: var(--color-primary);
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
