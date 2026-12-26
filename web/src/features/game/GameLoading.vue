<script setup lang="ts">
import { tr } from '../../i18n';

import AppIcon from '../../components/AppIcon.vue';
defineProps<{ label?: string }>();
</script>
<template>
  <div class="game-entry-loading" role="status" aria-live="polite">
    <AppIcon name="music" :size="36" />
    <p>{{ label ?? tr('正在打开谱面广场') }}</p>
    <span class="game-entry-stars" aria-hidden="true"
      ><AppIcon
        v-for="n in 4"
        :key="n"
        name="star"
        :size="16"
        :style="{ 'animation-delay': `${n * 120}ms` }"
    /></span>
  </div>
</template>
<style scoped>
.game-entry-loading {
  min-height: 280px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 18px;
  color: var(--color-primary);
}
.game-entry-stars {
  display: flex;
  gap: 10px;
}
.game-entry-stars .app-icon {
  animation: entry-star 1.2s ease-in-out infinite;
}
@keyframes entry-star {
  50% {
    opacity: 0.2;
    transform: translateY(-4px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .game-entry-stars .app-icon {
    animation: none;
  }
}
</style>
