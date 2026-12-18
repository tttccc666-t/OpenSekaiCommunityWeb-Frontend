<script setup lang="ts">
import { defineAsyncComponent } from 'vue';
import { theme } from '../../lib/preferences';
import GameLoading from '../game/GameLoading.vue';
const StandardPlaza = defineAsyncComponent(() => import('./CatalogPage.vue'));
const GamePlaza = defineAsyncComponent(() => import('../game/GamePlaza.vue'));
</script>
<template>
  <Suspense
    ><GamePlaza v-if="theme === 'game'" /><StandardPlaza v-else /><template #fallback
      ><GameLoading /></template
  ></Suspense>
</template>
