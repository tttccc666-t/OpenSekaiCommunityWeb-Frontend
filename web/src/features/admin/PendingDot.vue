<script setup lang="ts">
import { tr } from '../../i18n';

defineProps<{ count?: number }>();
</script>

<template>
  <span
    v-if="count && count > 0"
    class="pending-dot"
    role="img"
    :aria-label="tr('{0} 项待处理', count)"
    :title="tr('{0} 项待处理', count)"
  ></span>
</template>

<style scoped>
.pending-dot {
  display: inline-block;
  flex: none;
  vertical-align: super;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #ff405a;
  box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--color-base-100) 85%, transparent);
  margin-inline: 5px 1px;
}
</style>
