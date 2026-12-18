<script lang="ts">
// The cover endpoint allows eight concurrent connections per IP. Leave room
// for other tabs and detail requests; don't reserve slots for offscreen images.
const pending = new Set<() => void>();
let inFlight = 0;
function enqueue(start: () => void) {
  let running = false;
  const launch = () => {
    pending.delete(launch);
    running = true;
    inFlight++;
    start();
  };
  if (inFlight < 4) launch();
  else pending.add(launch);
  return () => {
    pending.delete(launch);
    if (!running) return;
    running = false;
    inFlight--;
    pending.values().next().value?.();
  };
}
</script>

<script setup lang="ts">
import { ref, watch } from 'vue';

const props = defineProps<{ src: string }>();
const image = ref<HTMLImageElement>();
const failed = ref(false);
watch(
  () => props.src,
  () => (failed.value = false),
);
watch(
  image,
  (element, _, onCleanup) => {
    if (!element) return;
    const url = props.src;
    let release: (() => void) | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let observer: IntersectionObserver | undefined;
    const load = () => {
      release = enqueue(() => {
        element.src = url;
      });
    };
    element.onload = () => release?.();
    element.onerror = () => {
      release?.();
      if (retry !== undefined) {
        failed.value = true;
        return;
      }
      element.removeAttribute('src');
      retry = setTimeout(load, 1200);
    };
    if (typeof IntersectionObserver === 'undefined') load();
    else {
      observer = new IntersectionObserver(
        (entries) => {
          if (!observer || !entries.some((entry) => entry.isIntersecting)) return;
          observer.disconnect();
          observer = undefined;
          load();
        },
        { rootMargin: '240px' },
      );
      observer.observe(element);
    }
    onCleanup(() => {
      observer?.disconnect();
      observer = undefined;
      clearTimeout(retry);
      element.onload = element.onerror = null;
      element.removeAttribute('src');
      release?.();
    });
  },
  { flush: 'post' },
);
</script>

<template>
  <img v-if="src && !failed" :key="src" ref="image" alt="" decoding="async" />
  <slot v-else />
</template>
