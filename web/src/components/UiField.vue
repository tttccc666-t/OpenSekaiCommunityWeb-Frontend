<script setup lang="ts" generic="T extends string | number">
import { surfaceStyle } from '../lib/preferences';
import GlisseControl from '../features/glass/GlisseControl.vue';
defineOptions({ inheritAttrs: false });
withDefaults(
  defineProps<{
    label: string;
    id?: string;
    type?: string;
    disabled?: boolean;
    readonly?: boolean;
    required?: boolean;
    placeholder?: string;
    maxLength?: number;
    min?: number;
    max?: number;
    step?: number;
  }>(),
  { type: 'text' },
);
const value = defineModel<T>({ required: true });
</script>
<template>
  <GlisseControl
    v-if="surfaceStyle === 'glass'"
    v-model="value"
    :kind="type === 'search' ? 'search' : type === 'range' ? 'slider' : 'input'"
    :type="type"
    :id="id"
    :label="label"
    :disabled="disabled"
    :readonly="readonly"
    :required="required"
    :placeholder="placeholder"
    :max-length="maxLength"
    :min="min"
    :max="max"
    :step="step"
    :clearable="type === 'search'"
  />
  <input
    v-else-if="type === 'range'"
    v-model.number="value"
    v-bind="$attrs"
    type="range"
    :min="min"
    :max="max"
    :step="step"
    :id="id"
    :aria-label="label"
    :disabled="disabled"
  />
  <input
    v-else
    v-bind="$attrs"
    class="input"
    v-model="value"
    :type="type"
    :aria-label="label"
    :id="id"
    :disabled="disabled"
    :readonly="readonly"
    :required="required"
    :placeholder="placeholder"
    :maxlength="maxLength"
    :min="min"
    :max="max"
    :step="step"
  />
</template>
