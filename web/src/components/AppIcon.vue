<script setup lang="ts">
defineProps<{ name: string; size?: number }>();
import { iconPaths as paths } from './iconPaths';
</script>
<template>
  <svg
    :width="size ?? 20"
    :height="size ?? 20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    class="app-icon"
  >
    <path :d="paths[name] ?? paths.info" />
  </svg>
</template>
