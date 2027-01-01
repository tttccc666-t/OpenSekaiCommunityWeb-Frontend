<script setup lang="ts">
import { tr } from '../../i18n';

import AppIcon from '../../components/AppIcon.vue';
import GlisseControl from '../glass/GlisseControl.vue';
import { surfaceStyle } from '../../lib/preferences';
defineProps<{ expanded: boolean }>();
defineEmits<{ submit: [] }>();
const query = defineModel<string>({ required: true });
</script>

<template>
  <form
    class="catalog-search-form"
    :class="{ expanded }"
    role="search"
    @submit.prevent="$emit('submit')"
  >
    <template v-if="surfaceStyle === 'glass'">
      <GlisseControl
        id="catalog-search"
        v-model="query"
        kind="search"
        :label="tr('搜索曲名、谱师或标签')"
        :placeholder="tr('曲名、谱师或 #标签')"
        :max-length="100"
        class="catalog-glass-search"
      />
      <GlisseControl kind="button" icon-only icon="search" :label="tr('搜索')" type="submit" />
    </template>
    <div v-else class="catalog-search-input">
      <button type="submit" :aria-label="tr('搜索')"><AppIcon name="search" :size="22" /></button>
      <input
        id="catalog-search"
        v-model="query"
        maxlength="100"
        type="search"
        enterkeyhint="search"
        :placeholder="tr('曲名、谱师或 #标签')"
        :aria-label="tr('搜索曲名、谱师或标签')"
      />
    </div>
  </form>
</template>
<style scoped>
.catalog-search-form {
  display: flex;
  flex: 1;
  gap: 8px;
  align-items: center;
  max-width: 600px;
  min-width: 0;
  margin: 0;
}
.catalog-glass-search,
.catalog-search-input {
  flex: 1;
  min-width: 0;
}
.catalog-glass-search :deep(.lg-input) {
  width: 100%;
  max-width: none;
}
.catalog-search-input {
  display: flex;
  align-items: center;
  background: color-mix(in srgb, var(--color-base-content) 5%, var(--color-base-100));
  border: 1px solid color-mix(in srgb, var(--color-base-content) 21%, transparent);
  border-radius: 12px;
  transition:
    border-color 0.16s,
    box-shadow 0.16s;
}
.catalog-search-input button {
  display: grid;
  place-items: center;
  color: var(--color-base-content);
  height: 42px;
  width: 44px;
  cursor: pointer;
  flex: none;
  border-radius: inherit;
}
.catalog-search-input button:hover {
  color: var(--color-primary);
}
.catalog-search-input input {
  min-width: 0;
  width: 100%;
  height: 42px;
  padding-right: 16px;
  color: var(--color-base-content);
  border: 0;
  background: none;
  outline: none;
  font-size: 1rem;
}
.catalog-search-input input::placeholder {
  color: color-mix(in srgb, currentColor 72%, transparent);
}
.catalog-search-input:focus-within {
  border-color: var(--color-primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 18%, transparent);
}
#catalog-search {
  scroll-margin-top: 88px;
}
@media (width<700px) {
  .catalog-search-form {
    display: none;
  }
  .catalog-search-form.expanded,
  .catalog-search-form:focus-within {
    display: flex;
    order: 4;
    flex: 0 0 100%;
    max-width: none;
  }
}
</style>
