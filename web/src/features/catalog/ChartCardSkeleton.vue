<script setup lang="ts">
defineProps<{ compact?: boolean }>();
</script>
<template>
  <article class="chart-card chart-card-skeleton" :class="{ compact }" aria-hidden="true">
    <div class="skeleton-cover" />
    <div class="skeleton-body">
      <div class="skeleton-title" />
      <div v-if="!compact" class="skeleton-subtitle" />
      <div class="skeleton-author">
        <span />
        <div />
      </div>
      <div v-if="!compact" class="skeleton-stats" />
    </div>
  </article>
</template>
<style scoped>
.chart-card-skeleton {
  border-radius: 16px;
  border: 1px solid var(--color-base-300);
  background: var(--color-base-100);
  overflow: hidden;
  min-width: 0;
}
.skeleton-cover {
  aspect-ratio: var(--tablet-cover-ratio, 1.6);
}
.skeleton-cover,
.skeleton-title,
.skeleton-subtitle,
.skeleton-author > * {
  background: color-mix(in srgb, var(--color-base-content) 8%, var(--color-base-100));
  animation: breathe 1.5s ease-in-out infinite alternate;
}
.skeleton-stats {
  width: 40%;
  height: calc(16.5px * var(--ui-font-scale, 1));
  margin-top: 10px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--color-base-content) 8%, var(--color-base-100));
}
.skeleton-body {
  padding: var(--card-padding, 14px);
}
.skeleton-title {
  width: 72%;
  height: calc(22.4px * var(--ui-font-scale, 1));
  border-radius: 5px;
}
.skeleton-subtitle {
  width: 55%;
  height: max(18px, calc(18.2px * var(--ui-font-scale, 1)));
  margin-top: 4px;
  border-radius: 4px;
}
.skeleton-author {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: var(--card-subtitle-gap, 14px);
  min-height: 32px;
}
.skeleton-author > span {
  width: 32px;
  height: 32px;
  border-radius: 50%;
}
.skeleton-author > div {
  height: 15px;
  width: 45%;
  border-radius: 4px;
}
.compact {
  background: transparent;
  border: 0;
  border-radius: 0;
}
.compact .skeleton-cover {
  width: var(--sleeve, 88%);
  aspect-ratio: 1;
  border-radius: 12px;
}
.compact .skeleton-body {
  padding: 10px 2px 0;
}
.compact .skeleton-author {
  margin-top: 6px;
}
.compact .skeleton-author,
.compact .skeleton-author > span {
  min-height: 28px;
  height: 28px;
}
.compact .skeleton-author > span {
  width: 28px;
}
@keyframes breathe {
  to {
    opacity: 0.45;
  }
}
@media (prefers-reduced-motion: reduce) {
  .skeleton-cover,
  .skeleton-title,
  .skeleton-subtitle,
  .skeleton-author > * {
    animation: none;
  }
}
@media (max-width: 560px) {
  .skeleton-body {
    padding: var(--card-padding, 10px);
  }
  .skeleton-title {
    height: calc(19.6px * var(--ui-font-scale, 1));
  }
  .skeleton-subtitle {
    height: max(18px, calc(16.8px * var(--ui-font-scale, 1)));
  }
}
</style>
