<script setup lang="ts">
import { tr } from '../../i18n';

import { onBeforeUnmount, onMounted, ref, toValue, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import { previewSpeed, previewSpeeds, surfaceStyle } from '../../lib/preferences';
import GlisseControl from '../glass/GlisseControl.vue';
import GlisseSurface from '../glass/GlisseSurface.vue';
import { mountVerticalPreview, type VerticalPreview } from './vendor/vertical-preview.js';
import sourceUrl from 'virtual:frontend-source';
const props = defineProps<{ chartId: number; time: number | (() => number) }>();
const speedOptions = previewSpeeds.map((value) => ({ value, label: tr('流速 {0}×', value) }));
const emit = defineEmits<{ seek: [seconds: number] }>();
const host = ref<HTMLElement>();
const error = ref('');
const pending = ref(false);
let controller: AbortController | undefined;
let renderer: VerticalPreview | undefined;
let generation = 0;
const sourceOpen = ref(false);
let requestedSource: { url: string; name: string } | undefined;
function askSource(event: Event) {
  if (surfaceStyle.value !== 'glass' || !(event.target instanceof Element)) return;
  if (event instanceof KeyboardEvent && event.key !== 'Enter' && event.key !== ' ') return;
  const link = event.target.closest<HTMLAnchorElement>('a[data-source-name]');
  if (!link || link.href !== new URL(sourceUrl, document.baseURI).href) return;
  event.preventDefault();
  event.stopPropagation();
  requestedSource = {
    url: link.href,
    name: link.dataset.sourceName || 'ojsk-website-frontend-source.zip',
  };
  sourceOpen.value = true;
}
function downloadSource() {
  if (!requestedSource) return;
  const anchor = document.createElement('a');
  anchor.href = requestedSource.url;
  anchor.download = requestedSource.name;
  anchor.rel = 'noopener';
  anchor.hidden = true;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  sourceOpen.value = false;
  requestedSource = undefined;
}
async function load() {
  sourceOpen.value = false;
  controller?.abort();
  renderer?.destroy();
  renderer = undefined;
  const current = ++generation;
  controller = new AbortController();
  const signal = controller.signal;
  const requestController = controller;
  const timeout = setTimeout(() => requestController.abort(), 25000);
  pending.value = true;
  error.value = '';
  try {
    const response = await fetch(`/web-api/chart-score.php?id=${props.chartId}`, {
      signal,
      credentials: 'omit',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok)
      throw new Error(
        response.status === 413
          ? tr('谱面超过本地预览上限，请使用 3D 预览。')
          : response.status === 429
            ? tr('预览请求较多，请稍后重试。')
            : tr('谱面暂时无法读取，可先试听音频或打开 3D 预览。'),
      );
    if (
      !response.headers.get('Content-Type')?.toLowerCase().includes('application/json') ||
      !response.body
    )
      throw new Error(tr('谱面响应格式不正确。'));
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.length;
        if (length > 8 * 1024 * 1024) throw new Error(tr('谱面超过 8 MiB 本地预览上限。'));
        chunks.push(value);
      }
    } finally {
      await reader.cancel().catch(() => undefined);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    const score: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (signal.aborted || current !== generation || !host.value) return;
    renderer = mountVerticalPreview(host.value, score, {
      signal,
      sourceUrl,
      translate: tr,
      speed: previewSpeed.value,
      onSpeedChange: (value) => {
        if (previewSpeed.value !== value) previewSpeed.value = value;
      },
      onSeek: (value) => emit('seek', value),
    });
    renderer.setTime(toValue(props.time));
  } catch (reason) {
    if (current === generation)
      error.value =
        reason instanceof Error && !signal.aborted ? reason.message : tr('谱面读取超时，请重试。');
  } finally {
    clearTimeout(timeout);
    if (current === generation) pending.value = false;
  }
}
watch(() => props.chartId, load);
watch(
  () => toValue(props.time),
  (value) => renderer?.setTime(value),
);
watch(previewSpeed, (value) => renderer?.setSpeed(value));
watch(surfaceStyle, () => {
  sourceOpen.value = false;
});
onMounted(load);
onBeforeUnmount(() => {
  generation++;
  controller?.abort();
  renderer?.destroy();
});
</script>
<template>
  <div class="game-preview-surface" :class="{ 'is-glass': surfaceStyle === 'glass' }">
    <div
      ref="host"
      class="game-preview-canvas"
      @click.capture="askSource"
      @auxclick.capture="askSource"
      @keydown.capture="askSource"
    />
    <div
      v-if="surfaceStyle === 'glass' && !pending && !error"
      class="game-preview-glass-controls"
      role="group"
      :aria-label="tr('音符流速，数字越大音符越快，音乐速度和判定时间不变')"
    >
      <GlisseControl
        v-model="previewSpeed"
        kind="select"
        :label="tr('音符流速')"
        :items="speedOptions"
        class="game-preview-flow-select"
      />
      <GlisseControl
        kind="button"
        :label="tr('重置流速')"
        icon="refresh"
        :disabled="previewSpeed === 1"
        @activate="previewSpeed = 1"
      />
    </div>
    <div v-if="pending" class="game-preview-state" role="status">
      <AppIcon name="music" :size="32" /><span>{{ tr('正在读取谱面') }}</span
      ><span class="game-loading-stars" aria-hidden="true">✦ ✦ ✦ ✦</span>
    </div>
    <div v-else-if="error" class="game-preview-state" role="status">
      <AppIcon name="info" :size="28" />
      <p>{{ error }}</p>
      <UiButton class="btn btn-sm" @click="load">{{ tr('重新读取') }}</UiButton>
    </div>
    <GlisseSurface
      v-if="surfaceStyle === 'glass'"
      v-model:open="sourceOpen"
      kind="dialog"
      :title="tr('下载这份源码？')"
      :description="tr('下载当前版本的前端源码 ZIP，包含 AGPL 前端和 GPL 纵向渲染器。')"
    >
      <UiButton type="button" @click="sourceOpen = false">{{ tr('取消') }}</UiButton>
      <UiButton type="button" variant="filled" @click="downloadSource">{{ tr('下载') }}</UiButton>
    </GlisseSurface>
  </div>
</template>
<style scoped>
.game-preview-surface {
  position: relative;
  height: var(--game-preview-height, clamp(280px, 42vh, 500px));
  background: #141723;
  overflow: hidden;
}
.game-preview-canvas {
  height: 100%;
}
.game-preview-surface.is-glass :deep(.chart-flow70) {
  display: none !important;
}
.game-preview-surface.is-glass {
  display: flex;
  flex-direction: column;
}
.game-preview-surface.is-glass .game-preview-canvas {
  flex: 1;
  height: 0;
  min-height: 0;
}
.game-preview-glass-controls {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 12px;
}
.game-preview-flow-select {
  flex: 1;
  min-width: 0;
  max-width: 180px;
}
.game-preview-flow-select :deep(.lg-select),
.game-preview-flow-select :deep(select) {
  min-width: 0;
  width: 100%;
}
.game-preview-state {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  padding: 24px;
  text-align: center;
  background: #141723;
  color: #d5dcf3;
}
.game-loading-stars {
  letter-spacing: 8px;
  color: var(--color-primary);
  animation: loading-pulse 1.5s ease-in-out infinite;
}
@keyframes loading-pulse {
  50% {
    opacity: 0.25;
    transform: translateY(-3px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .game-loading-stars {
    animation: none;
  }
}
</style>
