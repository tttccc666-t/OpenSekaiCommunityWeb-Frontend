<script setup lang="ts">
defineProps<{ name: 'edit' | 'trash' }>();
const paths = {
  edit: 'm15 4 5 5 M4 20l5-1L20 8a3.54 3.54 0 0 0-5-5L4 14v6Z',
  trash: 'M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7',
};
</script>
<template>
  <svg
    width="17"
    height="17"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="paths[name]" />
  </svg>
</template>
