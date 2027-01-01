<script setup lang="ts">
import { ref, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import { tr } from '../../i18n';
import { readBadge, visitorBadge } from './lost67';

const props = defineProps<{ viewer?: number }>();
const unlocked = ref(false);
watch(
  () => props.viewer,
  async (id, _, cleanup) => {
    unlocked.value = false;
    if (!id) {
      unlocked.value = visitorBadge();
      return;
    }
    const controller = new AbortController();
    cleanup(() => controller.abort());
    const found = await readBadge(id, controller.signal).catch(() => false);
    if (!controller.signal.aborted) unlocked.value = found;
  },
  { immediate: true },
);
</script>
<template>
  <RouterLink v-if="unlocked" class="lost-badge" to="/?lost=67">
    <AppIcon name="trophy" :size="16" />{{ tr('你不应该看见它') }} <small>#67</small>
  </RouterLink>
</template>
<style scoped>
.lost-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
  font-size: 0.875rem;
  color: var(--color-primary);
}
.lost-badge small {
  font-family: monospace;
  color: var(--text-muted);
}
.lost-badge:hover {
  text-decoration: underline;
}
</style>
