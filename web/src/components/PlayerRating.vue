<script setup lang="ts">
import AppIcon from './AppIcon.vue';
import { validPlayerRating } from '../features/sonolus/scores';

defineProps<{ rating?: number | null }>();
</script>
<template>
  <span
    v-if="validPlayerRating(rating)"
    class="player-rating"
    :title="'Sonolus Rating · ' + rating.toFixed(2)"
  >
    <AppIcon name="performance" :size="14" /><span class="sr-only">Sonolus Rating </span
    >{{ rating.toFixed(2) }}
  </span>
</template>
<style scoped>
.player-rating {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.23rem;
  padding: 0.08em 0.45em;
  font-size: 0.78rem;
  font-weight: 700;
  line-height: 1.45;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  vertical-align: middle;
  color: color-mix(in srgb, var(--color-primary) 77%, var(--color-base-content));
  background: color-mix(in srgb, var(--color-primary) 9%, transparent);
  border: 1px solid color-mix(in srgb, currentColor 58%, transparent);
  border-radius: 0.34rem;
}
.player-rating :deep(.app-icon) {
  stroke-width: 2.8;
}
</style>
