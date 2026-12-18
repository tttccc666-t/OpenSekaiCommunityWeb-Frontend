<script setup lang="ts">
import DeleteChartsButton from './DeleteChartsButton.vue';
defineProps<{ chartId: number; title: string }>();
const emit = defineEmits<{ deleted: [chartIds: number[]] }>();
</script>
<template>
  <DeleteChartsButton :chart-ids="[chartId]" :title="title" @deleted="emit('deleted', $event)" />
</template>
