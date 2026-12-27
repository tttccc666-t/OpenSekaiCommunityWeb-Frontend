<script setup lang="ts">
import { defineAsyncComponent } from 'vue';
import { useRoute } from 'vue-router';
const route = useRoute();
const Replay = defineAsyncComponent(() => import('../sonolus/replay/ReplayPage.vue'));
const Preview = defineAsyncComponent(() => import('./PreviewPage.vue'));
</script>
<template>
  <Replay v-if="route.query.replay !== undefined" :key="route.fullPath" />
  <Preview v-else />
</template>
