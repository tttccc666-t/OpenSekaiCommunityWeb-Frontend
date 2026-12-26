<script setup lang="ts">
import { tr } from '../../../i18n';

import Icon from './EditorIcon.vue';
const value = defineModel<number>({ required: true });
withDefaults(
  defineProps<{ min: number; max: number; step?: number; unit?: string; label: string }>(),
  { step: 1, unit: '' },
);
</script>
<template>
  <div class="pulse-adjust">
    <span>{{ label }}</span>
    <div>
      <button
        :aria-label="tr('减小') + label"
        :disabled="value <= min"
        @click="value = Math.max(min, value - step)"
      >
        <Icon name="minus" />
      </button>
      <output :aria-label="label">{{ value }}{{ unit }}</output>
      <button
        :aria-label="tr('增大') + label"
        :disabled="value >= max"
        @click="value = Math.min(max, value + step)"
      >
        <Icon name="plus" />
      </button>
    </div>
  </div>
</template>
