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
// Keep mute across track replacements without writing listening state to storage.
const muted = ref(false);
</script>

<template>
  <div v-if="track" v-glass-panel class="preview-dock" :class="{ 'on-tablet': tablet }">
    <AudioPlayer
      :ref="session.player"
      :key="trackKey(track)"
      v-model:muted="muted"
      :src="track.src"
      :mime-type="track.mimeType"
      :duration-sec="track.durationSec"
      :filler-sec="track.fillerSec"
      :start-sec="track.startSec"
      :start-middle="track.startMiddle"
      :smooth-position="smooth"
    >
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
.preview-dock {
  --preview-left: 0px;
  --preview-bottom: 0px;
  --preview-safe: env(safe-area-inset-bottom, 0px);
  position: fixed;
  z-index: 21;
  inset: auto 0 var(--preview-bottom) var(--preview-left);
  padding: 0 max(var(--space-page), env(safe-area-inset-right)) var(--preview-safe)
    max(var(--space-page), env(safe-area-inset-left));
  background: var(--color-base-100);
  border-block: 1px solid var(--surface-border);
  box-shadow: 0 -6px 32px #100e240d;
  color: var(--color-base-content);
  container: dock / inline-size;
}
html[data-surface='glass'] .preview-dock:not(.on-tablet) {
  --preview-left: var(--sidebar-width);
}
html[data-surface='glass'] .preview-dock {
  z-index: 9;
}
html[data-surface='glass'] .preview-dock :deep([data-panel-material]) {
  --lg-glass: var(--bar-glass);
  --lg-rim-shine: 0.23;
  --lg-glass-depth: 0.14;
}
:deep(.preview-close-glass) {
  grid-area: close;
}
@media (max-width: 900px) {
  .preview-dock:not(.on-tablet) {
    --preview-left: 0px;
    --preview-bottom: calc(61px + max(6px, env(safe-area-inset-bottom)));
    --preview-safe: 0px;
    padding-inline: max(14px, env(safe-area-inset-left)) max(10px, env(safe-area-inset-right));
  }
  html[data-surface='glass']:not([data-theme='ojsk-game']) .preview-dock:not(.on-tablet) {
    border-radius: 22px;
    --preview-left: max(12px, env(safe-area-inset-left));
    right: max(12px, env(safe-area-inset-right));
    padding-inline: 12px 8px;
    --preview-bottom: calc(68px + max(8px, env(safe-area-inset-bottom)));
  }
}
.preview-dock.on-tablet {
  --preview-left: calc(var(--rail-width) + env(safe-area-inset-left));
  padding-inline: 20px;
}
html[data-theme='ojsk-game'] .preview-dock:not(.on-tablet) {
  --preview-left: 0px;
  --preview-bottom: 0px;
  --preview-safe: env(safe-area-inset-bottom, 0px);
  --preview-game-bg: #21203b;
  color: #fff;
}
html[data-theme='ojsk-game'][data-surface='standard'] .preview-dock {
  background: var(--preview-game-bg);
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
  width: 52px;
  aspect-ratio: 1;
  flex: none;
  border-radius: 9px;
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
    width: calc(var(--preview-height, 80px) - 28px);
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
/* The event microsite has no site rail or bottom tabs. */
html[data-theme][data-surface] .preview-dock.on-campaign:not(.on-tablet) {
  --preview-left: 0px;
  --preview-bottom: 0px;
  --preview-safe: env(safe-area-inset-bottom, 0px);
  right: 0;
  border-radius: 0;
}
</style>
