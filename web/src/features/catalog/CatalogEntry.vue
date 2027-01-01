<script setup lang="ts">
import { defineAsyncComponent } from 'vue';
import { theme } from '../../lib/preferences';
import { useRoute } from 'vue-router';
import GameLoading from '../game/GameLoading.vue';
const route = useRoute();
const StandardPlaza = defineAsyncComponent(() => import('./CatalogPage.vue'));
const GamePlaza = defineAsyncComponent(() => import('../game/GamePlaza.vue'));
</script>
<template>
  <Suspense
    ><GamePlaza v-if="theme === 'game' && route.query.lost !== '67'" /><StandardPlaza
      v-else /><template #fallback><GameLoading /></template
  ></Suspense>
</template>
