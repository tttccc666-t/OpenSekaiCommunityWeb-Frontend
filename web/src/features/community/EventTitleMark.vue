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
      class="logo"
      :src="src"
      :key="src"
      alt=""
      referrerpolicy="no-referrer"
      decoding="async"
      @error="failed = true"
    />
  </div>
</template>

<style scoped src="./eventTitleMark.css"></style>
