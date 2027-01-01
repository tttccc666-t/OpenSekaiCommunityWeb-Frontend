<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watchEffect } from 'vue';
import { useRoute } from 'vue-router';
import { claimGreeting, festivalAt, winsGreeting } from '../../lib/festival';
import { celebrate, festival } from '../../lib/preferences';
import { tourOpen } from '../tour/tour';
import { lostBusy } from '../catalog/lost67';
import './festival.css';

const Greeting = defineAsyncComponent(() => import('./Greeting.vue'));
const props = defineProps<{ navigationOpen: boolean }>();
const route = useRoute();
const today = ref(festivalAt());
const visible = ref(false);
const display = ref(false);
let midnight: ReturnType<typeof setTimeout>;
function sync() {
  clearTimeout(midnight);
  visible.value = !document.hidden;
  today.value = festivalAt();
  midnight = setTimeout(sync, Math.max(50, today.value.next - Date.now() + 40));
}
onMounted(() => {
  sync();
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pageshow', sync);
});
onBeforeUnmount(() => {
  clearTimeout(midnight);
  document.removeEventListener('visibilitychange', sync);
  window.removeEventListener('pageshow', sync);
  festival.value = '';
});
const excluded = new Set(['/tools', '/preview', '/event', '/login']);
watchEffect(() => {
  festival.value = celebrate.value && !excluded.has(route.path) ? today.value.kind : '';
});
// Keep editing, account, moderation and other task-oriented pages interruption-free.
const browsing = new Set([
  '/',
  '/chart',
  '/artists',
  '/artist',
  '/following',
  '/events',
  '/announcements',
  '/announcement',
  '/about',
  '/friends',
  '/sponsors',
]);
const eligible = computed(() =>
  festival.value &&
  visible.value &&
  !lostBusy.value &&
  !(route.path === '/' && route.query.lost === '67') &&
  browsing.has(route.path) &&
  !props.navigationOpen &&
  !tourOpen.value
    ? today.value.day
    : '',
);
watchEffect((cleanup) => {
  const day = eligible.value;
  if (!day) {
    display.value = false;
    return;
  }
  let appeared = false;
  function interact(event: MouseEvent) {
    if (event.target instanceof Element && event.target.closest('[data-lost-67]')) return;
    if (display.value || document.hidden || !winsGreeting(event)) return;
    appeared = true;
    display.value = true;
  }
  window.addEventListener('click', interact, { capture: true, passive: true });
  cleanup(() => window.removeEventListener('click', interact, true));
  if (route.path !== '/') return;
  const controller = new AbortController();
  // Let route transitions, focus restoration and the first-run tour finish first.
  const timer = setTimeout(async () => {
    if (document.hidden || eligible.value !== day) return;
    const claimed = await claimGreeting(day, controller.signal);
    // A win during the arrival delay already delivered the daily greeting.
    if (claimed && !appeared && !controller.signal.aborted) display.value = true;
  }, 650);
  cleanup(() => {
    controller.abort();
    clearTimeout(timer);
  });
});
</script>
<template>
  <Greeting v-if="display && eligible" @close="display = false" />
</template>
