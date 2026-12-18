<script setup lang="ts">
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
      :aria-label="verification === 'yellow' ? '黄V认证' : '蓝V认证'"
      role="img"
      ><AppIcon name="check" :size="10"
    /></span>
  </span>
</template>
<style scoped>
.public-avatar {
  display: inline-flex;
  flex-grow: 0;
  flex-shrink: 0;
  position: relative;
  vertical-align: middle;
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
  right: -2px;
  bottom: -2px;
  display: grid;
  place-items: center;
  width: 14px;
  height: 14px;
  border: 2px solid var(--color-base-100);
  border-radius: 50%;
  color: white;
}
.verification-marker.yellow {
  background: #ba840e;
}
.verification-marker.blue {
  background: #387dc4;
}
</style>
