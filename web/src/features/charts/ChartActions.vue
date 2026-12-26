<script setup lang="ts">
import { tr } from '../../i18n';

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
  <section
    class="chart-primary-actions"
    :class="{ featured }"
    :aria-label="tr('下载、试听与在线预览')"
  >
    <div class="chart-action-buttons">
      <slot />
      <UiButton
        type="button"
        class="btn"
        :class="featured && $slots.default ? 'btn-ghost' : 'btn-primary'"
        :loading="download.pending.value"
        :disabled="download.pending.value"
        @click="startDownload"
      >
        <span
          v-if="download.pending.value && surfaceStyle !== 'glass'"
          class="loading loading-spinner loading-xs"
        />
        <AppIcon v-else name="download" :size="18" />
        {{
          download.pending.value ? (featured ? tr('准备中…') : tr('正在准备下载…')) : tr('下载谱面')
        }}
      </UiButton>
      <UiLink
        class="btn"
        :class="featured ? 'btn-ghost' : 'btn-outline'"
        :to="{ path: '/preview', query: { id } }"
        target="_blank"
        rel="noopener noreferrer"
        :title="tr('在新标签页打开 WebSekai')"
      >
        <AppIcon :name="featured ? 'external' : 'play'" :size="17" />{{ tr('在线预览') }}
      </UiLink>
    </div>
    <p v-if="download.error.value" class="download-error" role="alert">
      {{ download.error.value }}
    </p>
    <p v-else-if="requested" class="download-status" role="status">
      {{ tr('下载请求已提交，请查看浏览器下载列表；如未开始，可再次点击下载。') }}
    </p>
    <p v-else-if="!featured" class="download-hint">
      {{ tr('无需人机验证 · 使用短时有效的私有 OSS 下载链接') }}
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
  align-items: center;
  gap: 6px clamp(6px, 1cqi, 16px);
}
.featured .chart-action-buttons > * {
  flex: none;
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
  border-radius: 100px;
  padding-inline: clamp(12px, 1.5cqi, 20px);
  font-size: clamp(0.88rem, 1.25cqi, 1rem);
  min-height: clamp(44px, 3.8cqi, 50px);
}
.featured .chart-action-buttons > :deep(.btn-primary) {
  padding-inline: clamp(20px, 2cqi, 30px);
}
@container song (max-width: 680px) {
  .featured .chart-action-buttons > * {
    flex: 1 1 0;
  }
  .featured .chart-action-buttons :deep(.ui-action button),
  .featured .chart-action-buttons :deep(.ui-link .lg-glass),
  .featured .chart-action-buttons :deep(.ui-link .glisse-surface-fallback) {
    padding-inline: 6px;
    gap: 4px;
    font-size: 0.875rem;
  }
  .featured .chart-action-buttons :deep(.ui-link-content) {
    gap: 4px;
  }
  .featured .chart-action-buttons > :deep(.btn) {
    padding-inline: 6px;
    font-size: 0.875rem;
    gap: 6px;
  }
}
@container song (max-width: 390px) {
  .featured .chart-action-buttons > :deep(.btn) {
    padding-inline: 3px;
    font-size: 0.8125rem;
    gap: 4px;
  }
}
@container song (max-width: 320px) {
  .featured .chart-action-buttons > :first-child:nth-last-child(3) {
    flex-basis: 100%;
  }
}
</style>
