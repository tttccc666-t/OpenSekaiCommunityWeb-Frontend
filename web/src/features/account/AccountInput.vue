<script setup lang="ts">
import AppIcon from '../../components/AppIcon.vue';
import { surfaceStyle } from '../../lib/preferences';
import GlisseControl from '../glass/GlisseControl.vue';

defineOptions({ inheritAttrs: false });
defineProps<{ icon: string; label: string; maxLength: number }>();
const value = defineModel<string>({ required: true });
</script>

<template>
  <div :class="surfaceStyle === 'glass' ? 'account-glass-field' : 'account-input'">
    <GlisseControl
      v-if="surfaceStyle === 'glass'"
      v-bind="$attrs"
      v-model="value"
      kind="input"
      :icon="icon"
      :label="label"
      :max-length="maxLength"
      required
    />
    <template v-else>
      <AppIcon :name="icon" />
      <input v-bind="$attrs" v-model="value" :maxlength="maxLength" required />
    </template>
    <slot />
  </div>
</template>
