<script setup lang="ts">
import { tr } from '../../i18n';

import UiButton from '../../components/UiButton.vue';

import AppIcon from '../../components/AppIcon.vue';
defineProps<{
  pending: boolean;
  error: string;
  empty: boolean;
  emptyTitle: string;
  emptyDescription: string;
  icon?: string;
}>();
defineEmits<{ retry: [] }>();
</script>
<template>
  <div class="community-results" :aria-busy="pending">
    <div v-if="error" class="error-state" role="alert">
      <AppIcon name="info" :size="30" />
      <h2>{{ tr('暂时没有加载成功') }}</h2>
      <p>{{ error }}</p>
      <UiButton class="btn btn-outline" @click="$emit('retry')">{{ tr('重新加载') }}</UiButton>
    </div>
    <div v-else-if="pending" class="loading-row" role="status">
      <span class="loading loading-spinner" />{{ tr('正在加载…') }}
    </div>
    <div v-else-if="empty" class="empty-state">
      <AppIcon :name="icon ?? 'info'" :size="32" />
      <h2>{{ emptyTitle }}</h2>
      <p>{{ emptyDescription }}</p>
    </div>
    <slot v-else />
  </div>
</template>
<style scoped>
.community-results {
  min-height: 200px;
}
</style>
