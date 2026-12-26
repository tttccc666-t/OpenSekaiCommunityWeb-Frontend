<script setup lang="ts">
import { tr } from '../i18n';

import { computed, ref, watch } from 'vue';
import AppIcon from './AppIcon.vue';
const props = withDefaults(
  defineProps<{ url?: string; name?: string; verification?: string; size?: number }>(),
  { url: '', name: '', verification: '', size: 24 },
);
const failed = ref(false);
const imageAvailable = computed(() => {
  if (!props.url) return false;
  try {
    // Legacy records used this absent placeholder as a real avatar URL.
    return new URL(props.url, window.location.origin).pathname !== '/assets/avatar.svg';
  } catch {
    return false;
  }
});
watch(
  () => props.url,
  () => {
    failed.value = false;
  },
);
</script>
<template>
  <span
    class="public-avatar"
    :style="{
      width: `${size}px`,
      height: `${size}px`,
      minWidth: `${size}px`,
      '--verification-size': Math.max(13, Math.round(size * 0.36)) + 'px',
      flexBasis: `${size}px`,
    }"
  >
    <img
      v-if="imageAvailable && !failed"
      :src="url"
      :alt="name"
      loading="lazy"
      decoding="async"
      @error="failed = true"
    />
    <span v-else class="avatar-symbol" :aria-label="name || undefined"
      ><AppIcon name="users" :size="Math.max(14, Math.round(size * 0.5))"
    /></span>
    <span
      v-if="['yellow', 'blue'].includes(verification)"
      class="verification-marker"
      :class="verification"
      :aria-label="verification === 'yellow' ? tr('黄V认证') : tr('蓝V认证')"
      role="img"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path fill="currentColor" d="M3 5h5.5L12 14.3 16 5h5l-7.3 14H10z" />
      </svg>
    </span>
  </span>
</template>
<style scoped>
.public-avatar {
  display: inline-flex;
  flex-grow: 0;
  flex-shrink: 0;
  position: relative;
  vertical-align: middle;
  overflow: visible;
  border-radius: 50%;
}
.public-avatar > img,
.avatar-symbol {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
}
.avatar-symbol {
  display: grid;
  place-items: center;
  background: var(--color-secondary);
  color: var(--color-primary);
}
.verification-marker {
  position: absolute;
  right: calc(14.65% - var(--verification-size) / 2);
  bottom: calc(14.65% - var(--verification-size) / 2);
  width: var(--verification-size);
  height: var(--verification-size);
  border-radius: 50%;
  pointer-events: none;
  color: white;
  box-shadow:
    0 0 0 clamp(1px, calc(var(--verification-size) / 12), 3px) var(--color-base-100),
    0 2px 4px rgb(0 0 0 / 22%),
    inset 0 1px rgb(255 255 255 / 35%);
}
.verification-marker svg {
  display: block;
  width: 100%;
  height: 100%;
}
.verification-marker.yellow {
  background: linear-gradient(155deg, #ffca31, #e48606 84%);
}
.verification-marker.blue {
  background: linear-gradient(155deg, #3ec9ff, #1968ee 84%);
}
</style>
