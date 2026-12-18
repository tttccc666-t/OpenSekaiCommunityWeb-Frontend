<script setup lang="ts">
withDefaults(
  defineProps<{
    name: 'like' | 'dislike' | 'comment' | 'reply' | 'report' | 'delete' | 'send';
    size?: number;
  }>(),
  { size: 20 },
);
const paths = {
  like: 'M7 10v11H3V10h4Z M7 10l5-8h2v6h6l1 3-3 10H7',
  dislike: 'M7 14V3H3v11h4Z M7 14l5 8h2v-6h6l1-3-3-10H7',
  comment: 'M21 11a8 8 0 0 1-8 8H8l-5 3V11a9 9 0 0 1 18 0Z M7 9h10 M7 13h7',
  reply: 'M10 8V3l-8 8 8 8v-5h5a6 6 0 0 1 7 6v-5a7 7 0 0 0-7-7h-5Z',
  report: 'M5 22V3 M5 3c5-5 9 5 15 0v11c-6 5-10-5-15 0',
  delete: 'M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7',
  send: 'm3 3 19 9-19 9 3-9-3-9Z M6 12h16',
};
</script>
<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.7"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="paths[name]" />
  </svg>
</template>
