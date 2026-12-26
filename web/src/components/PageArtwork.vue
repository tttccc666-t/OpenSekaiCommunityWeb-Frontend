<script setup lang="ts">
import { ref, watch } from 'vue';

const props = withDefaults(defineProps<{ src?: string | null; mode?: 'banner' | 'cover' }>(), {
  mode: 'banner',
});
const failed = ref(false);
watch(
  () => props.src,
  () => {
    failed.value = false;
  },
);
</script>

<template>
  <div v-if="src && !failed" class="page-artwork" :class="'artwork-' + mode" aria-hidden="true">
    <img
      :key="src"
      :src="src"
      alt=""
      :fetchpriority="mode === 'banner' ? 'high' : 'auto'"
      decoding="async"
      @error="failed = true"
    />
  </div>
</template>

<style scoped>
/* The image spans the main column, not the centred article or the navigation.
   Keep the route fade, but a transition transform would trap the absolute layer. */
:global(.app-main:has(.page-artwork)) {
  position: relative;
}
:global(.app-main.game-main:has(.page-artwork)) {
  max-width: none;
  --cover-start: transparent;
}
/* Floating toolbars have no opaque divider. Blend in from their existing background. */
@media (max-width: 900px) {
  :global([data-surface='glass'] .app-main:not(.tablet-layout):has(.artwork-cover)) {
    --cover-start: transparent;
  }
}
:global(.app-main:has(.page-artwork) > [role='status']) {
  position: relative;
  z-index: 1;
}
:global(.page-content:has(> .page-artwork)) {
  isolation: isolate;
  transform: none;
  transition-property: opacity;
}
.page-artwork {
  position: absolute;
  inset: 0 0 auto;
  z-index: -1;
  overflow: hidden;
  pointer-events: none;
}
.page-artwork img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
:global(.app-main:has(.artwork-banner)) {
  --page-banner-height: clamp(236px, 18.5vw, 400px);
}
.artwork-banner {
  height: var(--page-banner-height);
  mask-image: linear-gradient(
    to bottom,
    #000 15%,
    rgb(0 0 0 / 88%) 40%,
    rgb(0 0 0 / 36%) 68%,
    rgb(0 0 0 / 7%) 88%,
    transparent
  );
}
.artwork-cover {
  height: clamp(330px, 27vw, 436px);
  mask-image: linear-gradient(
    to bottom,
    var(--cover-start, #000),
    #000 14%,
    #000e 24%,
    #0006 60%,
    transparent 98%
  );
  background: var(--color-base-200);
}
.artwork-cover img {
  width: 120%;
  max-width: none;
  height: 140%;
  margin-inline-start: -10%;
  position: relative;
  top: -20%;
  object-position: center 32%;
  filter: blur(clamp(36px, 4.5vw, 88px)) saturate(1.45);
  opacity: 0.38;
}
@media (max-width: 560px) {
  :global(.app-main:has(.artwork-banner)) {
    --page-banner-height: clamp(188px, 48vw, 236px);
  }
  .artwork-cover {
    height: 305px;
  }
}
@media (forced-colors: active) {
  .artwork-cover {
    display: none;
  }
}
</style>
