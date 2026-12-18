<script setup lang="ts">
import { computed } from 'vue';
import { accentColor, resolvedTheme } from '../../lib/preferences';
import gameBackground from '../../assets/game/sekai-background.png';
import { glassWallpaper } from './wallpaper';

const wallpaper = computed(() =>
  resolvedTheme.value === 'game'
    ? gameBackground
    : glassWallpaper(resolvedTheme.value, accentColor.value),
);
</script>

<template>
  <div class="glisse-backdrop" aria-hidden="true">
    <!-- Mark the image itself. WebKit can then sample the whole texture
         instead of rebuilding just the perimeter from a CSS background. -->
    <img data-glisse-backdrop="" :src="wallpaper" alt="" draggable="false" />
    <div v-if="resolvedTheme === 'game'" class="glisse-backdrop-wash" />
  </div>
</template>
<style scoped>
.glisse-backdrop {
  position: fixed;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background: var(--color-base-200);
}
.glisse-backdrop img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: fill;
}
html[data-theme='ojsk-game'] .glisse-backdrop img {
  object-fit: cover;
}
.glisse-backdrop-wash {
  position: absolute;
  inset: 0;
  background-color: var(--game-wash);
  transition: background-color 0.6s ease;
}
</style>
