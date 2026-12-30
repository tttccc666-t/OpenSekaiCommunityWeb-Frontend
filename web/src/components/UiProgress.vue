<script setup lang="ts">
import { surfaceStyle } from '../lib/preferences';
import GlisseControl from '../features/glass/GlisseControl.vue';

defineOptions({ inheritAttrs: false });
defineProps<{ value: number; label: string }>();
</script>
<template>
  <GlisseControl
    v-if="surfaceStyle === 'glass'"
    kind="progress"
    :label="label"
    :model-value="value"
    :max="100"
  />
  <progress v-else v-bind="$attrs" :value="value" max="100" :aria-label="label" />
</template>
