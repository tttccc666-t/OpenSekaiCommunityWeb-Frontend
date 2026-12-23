<script setup lang="ts">
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import { ref } from 'vue';
import { surfaceStyle } from '../../lib/preferences';
import AppIcon from '../../components/AppIcon.vue';
import { useChartDownload } from './useDistribution';
const props = defineProps<{ id: number; featured?: boolean }>();
const requested = ref(false);
const download = useChartDownload((grant) => {
  requested.value = true;
  // The validated URL belongs to the private OSS bucket. No JSON page, browser
  // challenge, upload proxy or giant in-memory Blob is involved.
  window.location.assign(grant.url);
});
async function startDownload() {
  requested.value = false;
  await download.prepare(props.id);
}
</script>
<template>
  <section class="chart-primary-actions" :class="{ featured }" aria-label="下载、试听与在线预览">
    <div class="chart-action-buttons">
      <UiButton
        type="button"
        class="btn btn-primary"
        :loading="download.pending.value"
        :disabled="download.pending.value"
        @click="startDownload"
      >
        <span
          v-if="download.pending.value && surfaceStyle !== 'glass'"
          class="loading loading-spinner loading-xs"
        />
        <AppIcon v-else name="download" :size="18" />
        {{ download.pending.value ? '正在准备下载…' : '下载谱面' }}
      </UiButton>
      <slot />
      <UiLink
        class="btn btn-outline"
        :to="{ path: '/preview', query: { id } }"
        target="_blank"
        rel="noopener noreferrer"
        title="在新标签页打开 WebSekai"
      >
        <AppIcon name="play" :size="17" />在线预览
      </UiLink>
    </div>
    <p v-if="download.error.value" class="download-error" role="alert">
      {{ download.error.value }}
    </p>
    <p v-else-if="requested" class="download-status" role="status">
      下载请求已提交，请查看浏览器下载列表；如未开始，可再次点击下载。
    </p>
    <p v-else-if="!featured" class="download-hint">
      无需人机验证 · 使用短时有效的私有 OSS 下载链接
    </p>
  </section>
</template>
<style scoped>
.chart-primary-actions {
  margin-top: 24px;
  padding-top: 20px;
  border-top: 1px solid var(--color-base-300);
}
.chart-action-buttons {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
.chart-action-buttons > * {
  min-height: 44px;
}
.download-hint,
.download-status,
.download-error {
  margin: 10px 0 0;
  font-size: 0.6875rem;
  line-height: 1.7;
  overflow-wrap: anywhere;
}
.download-hint,
.download-status {
  color: color-mix(in srgb, var(--color-base-content) 61%, transparent);
}
.download-error {
  color: var(--color-error);
}
@media (max-width: 650px) {
  .chart-action-buttons > * {
    flex: 1 1 125px;
    min-width: 0;
    white-space: normal;
    text-align: center;
  }
  .chart-primary-actions {
    margin-top: 20px;
  }
}

.chart-primary-actions.featured {
  margin: 0;
  padding: 0;
  border: 0;
  min-width: 0;
}
.featured .chart-action-buttons {
  max-width: 630px;
  gap: clamp(8px, 1.25cqi, 16px);
}
.featured .chart-action-buttons > * {
  flex: 1 1 0;
  min-width: 0;
}
.featured .chart-action-buttons :deep(.ui-action button) {
  width: 100%;
  min-height: 44px;
}
.featured .chart-action-buttons :deep(.ui-link .lg-glass) {
  min-height: 44px;
  display: grid;
  align-items: center;
}
.featured .chart-action-buttons > :deep(.btn) {
  border-radius: 10px;
  padding-inline: 8px;
  font-size: clamp(0.875rem, 1.45cqi, 1.125rem);
  min-height: clamp(44px, 4.2cqi, 52px);
}
@container record (max-width:470px) {
  .featured .chart-action-buttons > * {
    flex: 1 1 40%;
  }
  .featured .chart-action-buttons > :first-child:nth-last-child(3) {
    flex-basis: 100%;
  }
}
@container record (max-width:325px) {
  .featured .chart-action-buttons > :deep(.btn) {
    gap: 5px;
    font-size: 0.8125rem;
    padding-inline: 4px;
  }
}
.featured .chart-action-buttons > :deep(a.btn-outline:not(:hover)) {
  color: var(--color-primary);
  border-color: currentColor;
}
</style>
