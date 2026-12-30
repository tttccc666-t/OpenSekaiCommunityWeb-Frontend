<script setup lang="ts">
import { surfaceStyle } from '../lib/preferences';
import GlisseControl from '../features/glass/GlisseControl.vue';

defineOptions({ inheritAttrs: false });
defineProps<{ label: string; disabled?: boolean; required?: boolean; id?: string }>();
const checked = defineModel<boolean>({ required: true });
</script>
<template>
  <GlisseControl
    v-if="surfaceStyle === 'glass'"
    v-model="checked"
    kind="checkbox"
    :label="label"
    :disabled="disabled"
    :required="required"
    :id="id"
  />
  <input
    v-else
    v-model="checked"
    v-bind="$attrs"
    type="checkbox"
    :aria-label="label"
    :disabled="disabled"
    :required="required"
    :id="id"
  />
</template>
