<script setup lang="ts">
import { computed } from 'vue';
import { accentColor, festival, graphite, resolvedTheme } from '../../lib/preferences';
import gameBackground from '../../assets/game/sekai-background.png';
import { glassWallpaper } from './wallpaper';

const wallpaper = computed(() =>
  resolvedTheme.value === 'game'
    ? gameBackground
    : glassWallpaper(resolvedTheme.value, accentColor.value, graphite.value, !!festival.value),
);
</script>

<template>
  <div class="glisse-backdrop" aria-hidden="true">
    <!-- Mark the image itself. WebKit can then sample the whole texture
         instead of rebuilding just the perimeter from a CSS background. -->
    <img data-glisse-backdrop="" :src="wallpaper" alt="" draggable="false" />
    <div v-if="resolvedTheme === 'game'" class="glisse-backdrop-wash" />
  </div>
  <div class="glass-edge top" aria-hidden="true"></div>
  <div class="glass-edge bottom" aria-hidden="true"></div>
</template>
<style scoped>
.glisse-backdrop {
  position: fixed;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background: var(--glass-edge-top);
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
/* On touch screens leave a small, solid, viewport-attached sample for
   Safari. Keep the transition on a child: a filter or gradient on the
   sample itself makes WebKit fall back to the page colour. */
@media (any-pointer: coarse) {
  .glass-edge {
    position: fixed;
    inset-inline: 0;
    z-index: 2;
    height: 12px;
    pointer-events: none;
    background-color: var(--edge);
  }
  .glass-edge.top {
    --edge: var(--glass-edge-top);
    --inset: env(safe-area-inset-top, 0px);
    top: -6px;
  }
  .glass-edge.bottom {
    --edge: var(--glass-edge-bottom);
    --inset: env(safe-area-inset-bottom, 0px);
    bottom: -6px;
  }
  .glass-edge::after {
    content: '';
    position: absolute;
    inset-inline: 0;
    height: max(clamp(24px, 5svh, 48px), calc(var(--inset) + 24px));
  }
  .glass-edge.top::after {
    top: 100%;
    background: linear-gradient(to bottom, var(--edge), transparent);
  }
  .glass-edge.bottom::after {
    bottom: 100%;
    background: linear-gradient(to top, var(--edge), transparent);
  }
  /* The tablet rail leaves only the page gutter above the heading. */
  @media (min-width: 700px) {
    .glass-edge::after {
      height: 18px;
    }
  }
}
</style>
