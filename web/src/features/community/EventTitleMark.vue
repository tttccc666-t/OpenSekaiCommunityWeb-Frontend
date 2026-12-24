<script setup lang="ts">
import { ref, watch } from 'vue';
import { eventImage } from './eventProfile';
const props = defineProps<{
  src?: string;
  location: 'chapter' | 'overview' | 'footer';
  preview?: boolean;
}>();
const failed = ref(false);
watch(
  () => props.src,
  () => {
    failed.value = false;
  },
);
</script>

<template>
  <div
    v-if="!failed && src && ((preview && src.startsWith('blob:')) || eventImage(src))"
    class="event-title-mark"
    :class="'mark-' + location"
    aria-hidden="true"
  >
    <img
      :src="src"
      :key="src"
      alt=""
      referrerpolicy="no-referrer"
      decoding="async"
      @error="failed = true"
    />
  </div>
</template>

<style scoped>
.event-title-mark {
  display: flex;
  justify-content: center;
  container-type: inline-size;
  width: 100%;
  pointer-events: none;
}
.event-title-mark img {
  display: block;
  width: clamp(min(76cqi, 240px), 33cqi, 440px);
  max-height: clamp(88px, 25cqi, 168px);
  object-fit: contain;
  filter: drop-shadow(0 3px 7px rgb(10 13 40 / 28%));
}
.mark-chapter {
  padding-block-start: clamp(28px, 4cqi, 68px);
}
.mark-overview {
  padding-block: 12px clamp(18px, 3cqi, 32px);
}
.mark-footer {
  margin-top: clamp(32px, 5cqi, 72px);
  padding-block: clamp(28px, 4cqi, 60px);
  border-top: 1px solid rgb(255 255 255 / 14%);
}
.mark-footer img {
  width: clamp(min(60cqi, 160px), 22cqi, 270px);
  max-height: 110px;
}
</style>
