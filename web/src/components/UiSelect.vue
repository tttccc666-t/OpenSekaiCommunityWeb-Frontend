<script setup lang="ts" generic="T extends string">
import { computed } from 'vue';
import GlisseControl from '../features/glass/GlisseControl.vue';
import type { GlisseItem } from '../features/glass/glisseTypes';
import { surfaceStyle } from '../lib/preferences';

const props = defineProps<{
  modelValue?: T;
  options: Record<string, string>;
  label: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  nativeClass?: string;
}>();
const emit = defineEmits<{ 'update:modelValue': [value: T]; change: [value: T] }>();

// A disabled empty first option keeps required fields invalid until the user
// chooses. An explicit '' key (e.g. all filters) remains a selectable value.
const items = computed(() => {
  const entries: GlisseItem[] = Object.entries(props.options).map(([value, label]) => ({
    value,
    label,
  }));
  if (props.placeholder) entries.unshift({ value: '', label: props.placeholder, disabled: true });
  return entries;
});
function choose(value: string) {
  if (props.disabled || !Object.hasOwn(props.options, value)) return;
  emit('update:modelValue', value as T);
  emit('change', value as T);
}
</script>

<template>
  <GlisseControl
    v-if="surfaceStyle === 'glass'"
    kind="select"
    class="ui-select"
    :model-value="modelValue ?? ''"
    :label="label"
    :items="items"
    :disabled="disabled"
    :required="required"
    @update:model-value="choose"
  />
  <select
    v-else
    :class="nativeClass ?? 'select'"
    :aria-label="label"
    :value="modelValue ?? ''"
    :disabled="disabled"
    :required="required"
    @change="choose(($event.target as HTMLSelectElement).value)"
  >
    <option v-for="item in items" :key="item.value" :value="item.value" :disabled="item.disabled">
      {{ item.label }}
    </option>
  </select>
</template>

<style scoped>
.ui-select,
.ui-select :deep(.lg-select),
.ui-select :deep(select) {
  min-width: 0;
  max-width: 100%;
}
.ui-select :deep(.lg-select),
.ui-select :deep(select) {
  flex: 1 1 auto;
}
</style>
