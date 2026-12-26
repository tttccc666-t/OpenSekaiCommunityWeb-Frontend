<script setup lang="ts">
defineProps<{ name: string; size?: number }>();
import { iconPathProps } from './iconPaths';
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
    <path v-bind="iconPathProps(name)" />
  </svg>
</template>
