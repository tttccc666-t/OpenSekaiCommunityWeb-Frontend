<script setup lang="ts">
import { tr } from '../../i18n';

import { computed, ref } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import { preferredTitles } from '../../lib/preferences';
import { vGlassPanel } from '../glass/glassPanel';
import UiButton from '../../components/UiButton.vue';
import AudioPlayer from './AudioPlayer.vue';
import { trackKey, usePreview } from './previewSession';

defineProps<{ tablet?: boolean }>();
const session = usePreview();
const { track, smooth, close } = session;
const title = computed(() => (track.value ? preferredTitles(track.value).primary : ''));
const failedCover = ref('');
// Only the public catalog supplies a track without a viewer scope. Never
// forward a workspace title, credit, cover URL or access key to the OS.
const nowPlaying = computed(() => {
  const song = track.value;
  if (!song || song.viewerId != null) return null;
  return {
    title: title.value,
    author: song.author,
    cover: song.cover === failedCover.value ? null : song.cover,
  };
});
// Keep mute across track replacements without writing listening state to storage.
const muted = ref(false);
</script>

<template>
  <div
    v-if="track"
    v-glass-panel
    data-live-backdrop
    class="preview-dock"
    :class="{ 'on-tablet': tablet }"
  >
    <AudioPlayer
      :ref="session.player"
      :key="trackKey(track)"
      v-model:muted="muted"
      :now-playing="nowPlaying"
      :src="track.src"
      :mime-type="track.mimeType"
      :duration-sec="track.durationSec"
      :filler-sec="track.fillerSec"
      :start-sec="track.startSec"
      :start-middle="track.startMiddle"
      :smooth-position="smooth"
      @ended="track.onEnded?.()"
    >
      <template #fallback>
        <button v-if="track.onEnded" class="silent-view" type="button" @click="track.onEnded()">
          {{ tr('静音观看') }}
        </button>
      </template>
      <template #identity="{ playing }">
        <RouterLink
          class="preview-identity"
          :to="{ path: track.viewerId != null ? '/my-chart' : '/chart', query: { id: track.id } }"
          :aria-label="tr('查看谱面：') + title"
          :title="title"
        >
          <span class="preview-cover">
            <img
              v-if="track.cover && failedCover !== track.cover"
              :src="track.cover"
              alt=""
              referrerpolicy="no-referrer"
              @error="failedCover = ($event.target as HTMLImageElement).getAttribute('src') || ''"
            />
            <AppIcon v-else name="music" :size="21" />
          </span>
          <span class="preview-copy">
            <strong>{{ title }}</strong>
            <span
              ><i v-if="playing" class="equalizer" aria-hidden="true"><i /><i /><i /><i /></i>
              <AppIcon v-if="track.viewerId != null" name="lock" :size="13" />
              <span>{{ track.author }}</span>
            </span>
          </span>
        </RouterLink>
      </template>
      <template #close>
        <UiButton
          type="button"
          class="preview-close"
          layout-class="preview-close-glass"
          :aria-label="tr('关闭试听')"
          :title="tr('关闭试听')"
          @click="close"
        >
          <AppIcon name="close" :size="20" />
        </UiButton>
      </template>
    </AudioPlayer>
  </div>
</template>

<style scoped>
.silent-view {
  font-weight: 650;
  text-decoration: underline;
  cursor: pointer;
}
.preview-dock {
  --dock-rail: var(--sidebar-width);
  --dock-gap: clamp(16px, 2vw, 32px);
  --dock-bottom: max(16px, env(safe-area-inset-bottom));
  position: fixed;
  z-index: 21;
  inset: auto max(var(--dock-gap), env(safe-area-inset-right)) var(--dock-bottom)
    calc(var(--dock-rail) + max(var(--dock-gap), env(safe-area-inset-left)));
  margin-inline: auto;
  max-width: 1480px;
  padding: 0 clamp(12px, 1.4vw, 22px);
  border-radius: clamp(16px, 1.4vw, 22px);
  border: 1px solid color-mix(in srgb, var(--color-base-content) 18%, transparent);
  box-shadow:
    0 10px 40px -8px #07091638,
    inset 0 1px 0 #ffffff18;
  color: var(--color-base-content);
  background: var(--color-base-100);
  container: dock / inline-size;
}
@supports (backdrop-filter: blur(1px)) {
  html[data-surface='standard'] .preview-dock {
    backdrop-filter: blur(28px) saturate(128%);
    background: color-mix(in srgb, var(--color-base-100) 88%, transparent);
  }
  html[data-theme='ojsk-dark'][data-surface='standard'] .preview-dock {
    background: color-mix(in srgb, var(--color-base-100) 80%, #5f667d33);
    box-shadow:
      0 10px 34px #05060a50,
      inset 0 1px 1px #ffffff09;
  }
}
html[data-surface='glass'] .preview-dock {
  z-index: 9;
}
html[data-surface='glass'] .preview-dock :deep(> [data-panel-material]) {
  --lg-glass: color-mix(in srgb, var(--bar-glass) 52%, transparent);
  --lg-rim-shine: 0.23;
  --lg-glass-depth: 0.12;
}
html[data-surface='glass'] .preview-dock :deep(> [data-panel-material] > .lg-glass) {
  --lg-blur: 15px;
}
@media (prefers-reduced-transparency: reduce) {
  html[data-surface='glass'] .preview-dock :deep(> [data-panel-material]) {
    --lg-glass: var(--color-base-100);
  }
}
:deep(.preview-close-glass) {
  grid-area: close;
}
.preview-dock.on-tablet {
  --dock-rail: var(--rail-width);
  --dock-gap: 18px;
}
@media (max-width: 900px) {
  .preview-dock:not(.on-tablet) {
    --dock-rail: 0px;
    --dock-gap: 10px;
    --dock-bottom: calc(69px + max(6px, env(safe-area-inset-bottom)));
    padding-inline: 12px 8px;
  }
  html[data-surface='glass'] .preview-dock:not(.on-tablet) {
    --dock-bottom: calc(72px + max(8px, env(safe-area-inset-bottom)));
  }
}
html[data-theme='ojsk-game'][data-surface] .preview-dock:not(.on-tablet),
html[data-theme][data-surface] .preview-dock.on-campaign:not(.on-tablet) {
  --dock-rail: 0px;
  --dock-bottom: max(8px, env(safe-area-inset-bottom));
}
html[data-theme='ojsk-game'][data-surface='standard'] .preview-dock {
  background: #21203bec;
  color: #fff;
  border-color: #ffffff25;
}
.preview-identity {
  grid-area: identity;
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  border-radius: 10px;
}
.preview-cover {
  display: grid;
  place-items: center;
  width: 54px;
  aspect-ratio: 1;
  flex: none;
  border-radius: 9px;
  box-shadow: 0 3px 12px #0908151f;
  outline: 1px solid var(--surface-border);
  outline-offset: -1px;
  overflow: hidden;
  color: var(--color-primary);
  background: color-mix(in srgb, currentColor 14%, transparent);
}
.preview-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.preview-copy {
  min-width: 0;
  line-height: 1.45;
  font-size: 0.94rem;
}
.preview-copy strong,
.preview-copy span span {
  display: block;
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
}
.preview-identity:hover strong {
  text-decoration: underline;
}
.preview-copy > span {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.79rem;
  color: color-mix(in srgb, currentColor 74%, transparent);
}
.equalizer {
  display: flex;
  align-items: center;
  gap: 2px;
  height: 14px;
}
.equalizer i {
  width: 2px;
  height: 90%;
  background: var(--color-primary);
  border-radius: 3px;
  animation: beat 0.8s ease-in-out infinite alternate;
}
.equalizer i:nth-child(2) {
  animation-delay: -0.56s;
}
.equalizer i:nth-child(3) {
  animation-delay: -0.34s;
}
.equalizer i:nth-child(4) {
  animation-delay: -0.72s;
}
@keyframes beat {
  from {
    transform: scaleY(0.25);
  }
  to {
    transform: scaleY(1);
  }
}
@media (prefers-reduced-motion: reduce) {
  .equalizer i {
    animation: none;
  }
}
.preview-close {
  grid-area: close;
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  cursor: pointer;
  border-radius: 50%;
  color: color-mix(in srgb, currentColor 74%, transparent);
}
.preview-close:hover {
  background: color-mix(in srgb, currentColor 9%, transparent);
}
@container dock (min-width:1100px) {
  .preview-identity {
    gap: 16px;
  }
  .preview-cover {
    width: calc(var(--preview-height, 80px) - 22px);
  }
  .preview-copy {
    font-size: 1.125rem;
  }
  .preview-copy > span {
    font-size: 0.9375rem;
  }
}
@media (max-height: 480px) {
  .preview-dock .preview-cover {
    width: 40px;
  }
}
@container dock (max-width: 650px) {
  .preview-identity {
    gap: 9px;
  }
  .preview-cover {
    width: 40px;
    border-radius: 7px;
  }
  .preview-copy {
    font-size: 0.875rem;
  }
  .preview-copy > span {
    font-size: 0.75rem;
  }
}
</style>
