<script setup lang="ts">
import { tr } from '../../i18n';

import { computed, watch } from 'vue';
import { useRoute } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import { vGlassPanel } from '../glass/glassPanel';
import { grantExpired } from './distribution';
import { chartIdFromQuery } from './query';
import { useChartPreview } from './useDistribution';

const route = useRoute();
const id = computed(() => (route.path === '/preview' ? chartIdFromQuery(route.query.id) : null));
const preview = useChartPreview();

async function openPreview() {
  if (id.value === null) {
    preview.reset();
    return;
  }
  const grant = await preview.load(id.value);
  // Only the active chart's validated grant may leave this tab. A route change
  // can occur between a successful request and its navigation side effect.
  if (!grant || preview.result.value !== grant || grant.chartId !== id.value) return;
  if (grantExpired(grant)) {
    preview.error.value = tr('临时链接已过期，请重试或检查设备时间。');
    return;
  }
  try {
    // Replacing the handoff page prevents Back from relaunching the renderer.
    window.location.replace(grant.url);
  } catch {
    preview.error.value = tr('浏览器未能打开 WebSekai，请检查浏览器设置后重试。');
  }
}
watch(id, openPreview, { immediate: true });
</script>

<template>
  <section v-glass-panel class="preview-status" aria-labelledby="preview-title">
    <div v-if="!id || preview.error.value" role="alert">
      <AppIcon name="info" :size="32" />
      <h1 id="preview-title">{{ id ? tr('暂时无法打开预览') : tr('谱面链接无效') }}</h1>
      <p>{{ preview.error.value || tr('请从谱面详情页重新打开预览。') }}</p>
    </div>
    <div v-else role="status" :aria-busy="preview.pending.value">
      <span class="loading loading-spinner" aria-hidden="true" />
      <h1 id="preview-title">{{ tr('正在打开 WebSekai') }}</h1>
      <p>{{ tr('预览站将通过临时只读链接加载谱面、音频和封面。') }}</p>
    </div>
    <div class="preview-actions">
      <UiButton
        v-if="id && preview.error.value"
        type="button"
        class="btn btn-primary"
        @click="openPreview"
      >
        {{ tr('重新尝试') }}
      </UiButton>
      <UiLink
        v-else-if="preview.result.value"
        class="btn btn-primary"
        :href="preview.result.value.url"
        rel="noreferrer"
        referrerpolicy="no-referrer"
      >
        {{ tr('前往 WebSekai') }}<AppIcon name="external" :size="16" />
      </UiLink>
      <UiLink class="btn btn-ghost" :to="id ? { path: '/chart', query: { id } } : '/'">
        {{ id ? tr('返回谱面详情') : tr('返回谱面广场') }}
      </UiLink>
    </div>
  </section>
</template>

<style scoped>
.preview-status {
  max-width: 32rem;
  margin: 10dvh auto;
  padding: clamp(24px, 5vw, 48px) 20px;
  text-align: center;
  background: var(--color-base-100);
  border: 1px solid var(--surface-border);
  border-radius: var(--radius-panel);
}
.preview-status :is(.app-icon, .loading) {
  margin-inline: auto;
  color: var(--color-primary);
}
.preview-status h1 {
  margin: 12px 0 6px;
  font-size: 1.25rem;
}
.preview-status p {
  font-size: 0.875rem;
  line-height: 1.7;
  overflow-wrap: anywhere;
}
.preview-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  margin-top: 20px;
}
</style>
