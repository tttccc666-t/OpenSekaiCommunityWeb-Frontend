<script setup lang="ts">
import AppIcon from '../../components/AppIcon.vue';
import { tr } from '../../i18n';
import { medals, type Medal } from './shelf';
import './medals.css';
defineProps<{ code?: Medal; compact?: boolean }>();
</script>
<template>
  <span
    class="award-ticket"
    :data-medal="code && medals[code][3]"
    :class="{ compact }"
    :title="code && tr(medals[code][1])"
  >
    <svg class="edge" viewBox="0 0 180 58" preserveAspectRatio="none" aria-hidden="true">
      <path
        d="M7 1H173L179 7V21a8 8 0 0 0 0 16V51L173 57H7L1 51V37a8 8 0 0 0 0-16V7Z"
        vector-effect="non-scaling-stroke"
      />
    </svg>
    <template v-if="code">
      <AppIcon :name="medals[code][2]" :size="compact ? 18 : 26" />
      <span class="award-title">{{ tr(medals[code][0]) }}</span>
      <AppIcon v-if="!compact" class="remove" name="close" :size="15" />
    </template>
    <AppIcon v-else class="add" name="plus" :size="25" />
  </span>
</template>
<style scoped>
.award-ticket {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  position: relative;
  isolation: isolate;
  min-height: 58px;
  height: 100%;
  width: 100%;
  padding: 8px 24px 8px 16px;
  line-height: 1.25;
  font-size: 1rem;
  font-weight: 700;
  color: var(--color-base-content);
  overflow-wrap: anywhere;
}
.award-title {
  color: var(--color-base-content);
}
.edge {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: -1;
  pointer-events: none;
}
.edge path {
  stroke: color-mix(in srgb, var(--medal-color) 45%, var(--color-base-100));
  fill: var(--medal-tint);
  stroke-linejoin: round;
}
.award-ticket:not([data-medal]) {
  padding: 0;
}
.award-ticket:not([data-medal]) path {
  stroke: var(--text-muted);
  fill: none;
  stroke-dasharray: 5 4;
}
.award-ticket .app-icon {
  color: var(--medal-color);
  flex-shrink: 0;
  stroke-width: 1.8;
}
.award-ticket .remove {
  position: absolute;
  inset: 8px 12px auto auto;
  color: var(--text-muted);
  stroke-width: 2.5;
}
.award-ticket .add {
  color: var(--text-muted);
}
.award-ticket.compact {
  font-size: 0.875rem;
  min-height: 36px;
  height: auto;
  width: fit-content;
  max-width: 100%;
  padding: 7px 16px;
  gap: 6px;
}
@media (max-width: 550px) {
  .award-ticket.compact {
    font-size: 0.8125rem;
    padding: 6px 11px;
    gap: 4px;
  }
  .award-ticket.compact .app-icon {
    width: 16px;
    height: 16px;
  }
  .award-ticket:not(.compact) {
    flex-direction: column;
    gap: 4px;
    font-size: 0.8125rem;
    padding: 8px 9px;
  }
  .award-ticket .remove {
    top: 5px;
    right: 7px;
  }
  .award-ticket:not(.compact) .app-icon:not(.remove) {
    width: 20px;
    height: 20px;
  }
}
</style>
