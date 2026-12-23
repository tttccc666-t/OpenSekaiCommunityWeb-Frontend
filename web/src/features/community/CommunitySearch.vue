<script setup lang="ts">
import UiButton from '../../components/UiButton.vue';

import AppIcon from '../../components/AppIcon.vue';
import GlisseControl from '../glass/GlisseControl.vue';
import { surfaceStyle } from '../../lib/preferences';
import type { ListFilter } from './types';
const props = defineProps<{
  modelValue: ListFilter;
  kind: 'announcements' | 'events' | 'friends' | 'sponsors';
  pending: boolean;
}>();
const emit = defineEmits<{ 'update:modelValue': [value: ListFilter]; apply: [] }>();
const labels = {
  announcements: '搜索公告',
  events: '搜索活动、主题或曲名',
  friends: '搜索友情链接',
  sponsors: '搜索赞助者',
};
function update(key: keyof ListFilter, event: Event) {
  updateValue(key, (event.target as HTMLInputElement).value);
}
function updateValue(key: keyof ListFilter, value: string) {
  emit('update:modelValue', {
    ...props.modelValue,
    [key]: value,
  });
}
</script>
<template>
  <form class="community-filters" role="search" @submit.prevent="emit('apply')">
    <GlisseControl
      v-if="surfaceStyle === 'glass'"
      :model-value="modelValue.q"
      kind="search"
      class="community-glass-search"
      :label="labels[kind]"
      :placeholder="labels[kind]"
      :max-length="100"
      @update:model-value="updateValue('q', $event)"
    />
    <label v-else class="search-field input"
      ><AppIcon name="search" /><input
        :value="modelValue.q"
        type="search"
        maxlength="100"
        :placeholder="labels[kind]"
        :aria-label="labels[kind]"
        @input="update('q', $event)"
    /></label>
    <label v-if="kind === 'announcements' || kind === 'events'" class="filter-field"
      ><span>排序</span
      ><GlisseControl
        v-if="surfaceStyle === 'glass'"
        :model-value="modelValue.sort"
        kind="select"
        label="排序"
        :items="[
          { value: 'new', label: kind === 'events' ? '最晚结束' : '最新发布' },
          { value: 'old', label: kind === 'events' ? '最早结束' : '最早发布' },
        ]"
        @update:model-value="updateValue('sort', $event)"
      /><select v-else class="select" :value="modelValue.sort" @change="update('sort', $event)">
        <option value="new">{{ kind === 'events' ? '最晚结束' : '最新发布' }}</option>
        <option value="old">{{ kind === 'events' ? '最早结束' : '最早发布' }}</option>
      </select></label
    >
    <label v-if="kind === 'events'" class="filter-field"
      ><span>活动状态</span
      ><GlisseControl
        v-if="surfaceStyle === 'glass'"
        :model-value="modelValue.state"
        kind="select"
        label="活动状态"
        :items="[
          { value: 'all', label: '全部状态' },
          { value: 'upcoming', label: '即将开始' },
          { value: 'active', label: '进行中' },
          { value: 'ended', label: '已结束' },
        ]"
        @update:model-value="updateValue('state', $event)"
      /><select v-else class="select" :value="modelValue.state" @change="update('state', $event)">
        <option value="all">全部状态</option>
        <option value="upcoming">即将开始</option>
        <option value="active">进行中</option>
        <option value="ended">已结束</option>
      </select></label
    >
    <UiButton variant="filled" class="btn btn-primary" type="submit" :disabled="pending">
      <AppIcon name="search" />搜索
    </UiButton>
  </form>
</template>
<style scoped>
.community-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: 12px;
  margin-block: 24px;
}
.community-filters .search-field {
  flex: 1;
  min-width: min(260px, 100%);
}
.community-glass-search {
  flex: 1;
  min-width: min(260px, 100%);
}
.community-glass-search :deep(.lg-input) {
  width: 100%;
  max-width: none;
}
@media (max-width: 560px) {
  .community-filters {
    gap: 10px;
  }
  .community-filters .search-field {
    flex-basis: 100%;
  }
  .community-glass-search {
    flex-basis: 100%;
  }
  .community-glass-search :deep(input) {
    font-size: 1rem;
  }
  .community-filters .filter-field {
    flex: 1;
  }
  .community-filters .select {
    width: 100%;
  }
}
</style>
