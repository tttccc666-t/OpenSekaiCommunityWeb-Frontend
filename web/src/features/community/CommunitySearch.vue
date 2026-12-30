<script setup lang="ts">
import { tr } from '../../i18n';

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
  get announcements() {
    return tr('搜索公告');
  },
  get events() {
    return tr('搜索活动、主题或曲名');
  },
  get friends() {
    return tr('搜索友情链接');
  },
  get sponsors() {
    return tr('搜索赞助者');
  },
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
  <form class="community-filters" :data-kind="kind" role="search" @submit.prevent="emit('apply')">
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
      ><span>{{ tr('排序') }}</span
      ><GlisseControl
        v-if="surfaceStyle === 'glass'"
        :model-value="modelValue.sort"
        kind="select"
        :label="tr('排序')"
        :items="[
          { value: 'new', label: kind === 'events' ? tr('最晚结束') : tr('最新发布') },
          { value: 'old', label: kind === 'events' ? tr('最早结束') : tr('最早发布') },
        ]"
        @update:model-value="updateValue('sort', $event)"
      /><select v-else class="select" :value="modelValue.sort" @change="update('sort', $event)">
        <option value="new">{{ kind === 'events' ? tr('最晚结束') : tr('最新发布') }}</option>
        <option value="old">{{ kind === 'events' ? tr('最早结束') : tr('最早发布') }}</option>
      </select></label
    >
    <label v-if="kind === 'events'" class="filter-field"
      ><span>{{ tr('活动状态') }}</span
      ><GlisseControl
        v-if="surfaceStyle === 'glass'"
        :model-value="modelValue.state"
        kind="select"
        :label="tr('活动状态')"
        :items="[
          { value: 'all', label: tr('全部状态') },
          { value: 'upcoming', label: tr('即将开始') },
          { value: 'active', label: tr('进行中') },
          { value: 'ended', label: tr('已结束') },
        ]"
        @update:model-value="updateValue('state', $event)"
      /><select v-else class="select" :value="modelValue.state" @change="update('state', $event)">
        <option value="all">{{ tr('全部状态') }}</option>
        <option value="upcoming">{{ tr('即将开始') }}</option>
        <option value="active">{{ tr('进行中') }}</option>
        <option value="ended">{{ tr('已结束') }}</option>
      </select></label
    >
    <UiButton variant="filled" class="btn btn-primary" type="submit" :disabled="pending">
      <AppIcon name="search" />{{ tr('搜索') }}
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
.community-filters .filter-field {
  font-size: 0.81rem;
}
@media (min-width: 561px) {
  .community-filters:not(:lang(zh)):not(:lang(ja)):not(:lang(ko)) .filter-field {
    flex-basis: 10rem;
  }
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
    flex: 1 1 6.5rem;
    min-width: min-content;
  }
  .community-filters .select {
    width: 100%;
    padding-inline: 10px 28px;
    background-position:
      calc(100% - 13px) 50%,
      calc(100% - 8px) 50%;
    font-size: 0.9rem;
  }
  .community-filters[data-kind='events']:not(:lang(zh))
    :is(.search-field, .community-glass-search) {
    flex: 1 1 50%;
    min-width: 0;
  }
  .community-filters[data-kind='events']:not(:lang(zh)) .filter-field {
    order: 1;
    flex: 1 1 calc(50% - 5px);
    min-width: 0;
  }
}
</style>
