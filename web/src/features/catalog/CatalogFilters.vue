<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import CatalogAdvancedForm from './CatalogAdvancedForm.vue';
import GlisseControl from '../glass/GlisseControl.vue';
import GlisseSurface from '../glass/GlisseSurface.vue';
import { surfaceStyle } from '../../lib/preferences';
import { defaultFilter, MAX_CHART_LEVEL, zoneLabels, type CatalogFilter } from './types';

const model = defineModel<CatalogFilter>({ required: true });
const props = defineProps<{ applied: CatalogFilter }>();
const emit = defineEmits<{
  submit: [];
  remove: [key: 'q' | 'zone' | 'difficulty_mode' | 'sort'];
  reset: [];
}>();
const dialog = ref<HTMLDialogElement>();
const advanced = ref({ ...defaultFilter });
const mobile = ref(false);
const mobileQuery = typeof matchMedia === 'function' ? matchMedia('(max-width: 560px)') : null;
function syncMobile() {
  mobile.value = mobileQuery?.matches ?? false;
}
onMounted(() => {
  syncMobile();
  mobileQuery?.addEventListener('change', syncMobile);
});
const validation = ref('');
const dialogOpen = ref(false);
let opener: HTMLElement | null = null;
let unmounting = false;
let previousOverflow: string | undefined;
function unlockScroll() {
  if (previousOverflow !== undefined) {
    document.documentElement.style.overflow = previousOverflow;
    previousOverflow = undefined;
  }
}
watch(
  dialogOpen,
  (open) => {
    if (open) {
      previousOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = 'hidden';
    } else unlockScroll();
  },
  { flush: 'sync' },
);
const sortLabels: Record<CatalogFilter['sort'], string> = {
  new: '最新发布',
  hot: '热度优先',
  level_asc: '定数从低到高',
  level_desc: '定数从高到低',
};
const chips = computed(() => {
  const active: { key: 'q' | 'zone' | 'difficulty_mode' | 'sort'; label: string }[] = [];
  if (props.applied.q) active.push({ key: 'q', label: `搜索：${props.applied.q}` });
  if (props.applied.zone !== 'all')
    active.push({ key: 'zone', label: zoneLabels[props.applied.zone] });
  if (props.applied.difficulty_mode === 'type')
    active.push({ key: 'difficulty_mode', label: props.applied.difficulty.toUpperCase() });
  if (props.applied.difficulty_mode === 'level')
    active.push({
      key: 'difficulty_mode',
      label: `定数 ${props.applied.level_min}–${props.applied.level_max}`,
    });
  if (props.applied.sort !== 'new')
    active.push({ key: 'sort', label: sortLabels[props.applied.sort] });
  return active;
});
const advancedCount = computed(
  () => Number(props.applied.difficulty_mode !== 'none') + Number(props.applied.sort !== 'new'),
);
function openDialog(event: MouseEvent) {
  opener = event.target instanceof Element ? event.target.closest<HTMLElement>('button') : null;
  Object.assign(advanced.value, model.value);
  validation.value = '';
  if (surfaceStyle.value !== 'glass') dialog.value?.showModal();
  dialogOpen.value = true;
}
function closeDialog() {
  dialog.value?.close();
  dialogOpen.value = false;
}
async function restoreFocus() {
  dialogOpen.value = false;
  await nextTick();
  if (!unmounting && opener?.isConnected) opener.focus({ preventScroll: true });
}
function applyAdvanced() {
  if (
    advanced.value.difficulty_mode === 'level' &&
    (!Number.isInteger(advanced.value.level_min) ||
      !Number.isInteger(advanced.value.level_max) ||
      advanced.value.level_min < 1 ||
      advanced.value.level_max > MAX_CHART_LEVEL ||
      advanced.value.level_min > advanced.value.level_max)
  ) {
    validation.value = `定数应为 1–${MAX_CHART_LEVEL} 的整数，最低定数不能大于最高定数。`;
    return;
  }
  model.value = { ...model.value, ...advanced.value, q: model.value.q, zone: model.value.zone };
  emit('submit');
  closeDialog();
}
function resetAdvanced() {
  Object.assign(advanced.value, {
    ...defaultFilter,
    q: model.value.q,
    zone: model.value.zone,
  });
  validation.value = '';
}
onBeforeUnmount(() => {
  mobileQuery?.removeEventListener('change', syncMobile);
  unmounting = true;
  if (dialog.value?.open) dialog.value.close();
  unlockScroll();
});
</script>

<template>
  <div class="catalog-toolbar">
    <form class="catalog-search-form" role="search" @submit.prevent="emit('submit')">
      <GlisseControl
        v-if="surfaceStyle === 'glass'"
        id="catalog-search"
        v-model="model.q"
        kind="search"
        label="搜索曲名、谱师或标签"
        placeholder="曲名、谱师或 #标签"
        :max-length="100"
        class="catalog-glass-search"
      />
      <label v-else class="catalog-search-input input">
        <AppIcon name="search" />
        <input
          id="catalog-search"
          v-model="model.q"
          maxlength="100"
          type="search"
          placeholder="曲名、谱师或 #标签"
          aria-label="搜索曲名、谱师或标签"
        />
      </label>
      <GlisseControl
        v-if="surfaceStyle === 'glass'"
        kind="button"
        label="搜索"
        type="submit"
        variant="filled"
      />
      <button v-else class="btn btn-primary catalog-search-submit" type="submit">搜索</button>
      <GlisseControl
        v-if="surfaceStyle === 'glass'"
        kind="button"
        label="筛选"
        icon="filter"
        class="catalog-glass-filter"
        aria-haspopup="dialog"
        :aria-expanded="dialogOpen"
        @activate="openDialog"
      />
      <button
        v-else
        class="btn btn-outline catalog-filter-toggle"
        type="button"
        aria-haspopup="dialog"
        aria-controls="catalog-filter-dialog"
        :aria-expanded="dialogOpen"
        @click="openDialog"
      >
        <AppIcon name="filter" />筛选
        <span v-if="advancedCount" class="catalog-filter-count">{{ advancedCount }}</span>
      </button>
    </form>
    <div class="catalog-filter-summary">
      <label class="catalog-zone-select">
        <span class="sr-only">分区</span>
        <GlisseControl
          v-if="surfaceStyle === 'glass'"
          v-model="model.zone"
          kind="select"
          label="分区"
          :items="[
            { value: 'all', label: '全部分区' },
            { value: 'quality', label: '上架' },
            { value: 'beginner', label: '未上架' },
            { value: 'abstract', label: '仅抽象区' },
          ]"
          @update:model-value="emit('submit')"
        />
        <select v-else v-model="model.zone" aria-label="分区" @change="emit('submit')">
          <option value="all">全部分区</option>
          <option value="quality">上架</option>
          <option value="beginner">未上架</option>
          <option value="abstract">仅抽象区</option>
        </select>
      </label>
      <div class="catalog-applied-filters" aria-label="已应用的筛选">
        <UiButton
          v-for="chip in chips"
          :key="chip.key"
          type="button"
          size="md"
          layout-class="catalog-glass-chip"
          class="catalog-filter-chip"
          :aria-label="`移除筛选：${chip.label}`"
          @click="emit('remove', chip.key)"
        >
          <span>{{ chip.label }}</span
          ><AppIcon name="close" :size="14" />
        </UiButton>
        <span v-if="!chips.length" class="catalog-default-summary">全部难度 · 最新发布</span>
        <UiButton
          v-else
          type="button"
          size="md"
          class="catalog-clear-filters"
          @click="emit('reset')"
        >
          清除筛选
        </UiButton>
      </div>
    </div>
  </div>
  <GlisseSurface
    v-if="surfaceStyle === 'glass'"
    v-model:open="dialogOpen"
    :kind="mobile ? 'sheet' : 'modal'"
    title="筛选谱面"
    class="catalog-glisse-overlay"
  >
    <CatalogAdvancedForm
      v-model="advanced"
      :validation="validation"
      @apply="applyAdvanced"
      @reset="resetAdvanced"
    />
  </GlisseSurface>
  <dialog
    v-else
    id="catalog-filter-dialog"
    ref="dialog"
    class="catalog-filter-dialog"
    aria-labelledby="catalog-filter-title"
    @cancel.prevent="closeDialog"
    @close="restoreFocus"
    @click="$event.target === $event.currentTarget && closeDialog()"
  >
    <div class="catalog-dialog-surface">
      <header class="catalog-dialog-heading">
        <div>
          <h2 id="catalog-filter-title">筛选谱面</h2>
          <p>按难度和排序，找到下一首想玩的谱面。</p>
        </div>
        <button
          class="btn btn-ghost btn-square"
          type="button"
          aria-label="关闭筛选"
          @click="closeDialog"
        >
          <AppIcon name="close" />
        </button>
      </header>
      <CatalogAdvancedForm
        v-model="advanced"
        :validation="validation"
        @apply="applyAdvanced"
        @reset="resetAdvanced"
      />
    </div>
  </dialog>
</template>

<style scoped>
.catalog-applied-filters :deep(.catalog-glass-chip [data-glisse-button-content] > span) {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.catalog-toolbar {
  margin: 0 0 22px;
}
.catalog-search-form {
  display: flex;
  align-items: stretch;
  gap: 10px;
}
.catalog-glass-search {
  flex: 1;
  min-width: 0;
}
.catalog-glass-search :deep(.lg-input) {
  max-width: none;
}
.catalog-glisse-overlay :deep([data-glisse-vue-slot]) {
  padding: 20px;
}
.catalog-search-input {
  display: flex;
  align-items: center;
  flex: 1;
  min-width: 0;
  gap: 10px;
  color: var(--color-primary);
  background: var(--color-base-100);
}
.catalog-search-input input {
  min-width: 0;
  width: 100%;
  background: transparent;
  color: var(--color-base-content);
  outline: none;
  border: 0;
  font: inherit;
}
.catalog-search-input:focus-within {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.catalog-filter-toggle {
  color: var(--color-primary);
  border-color: color-mix(in srgb, var(--color-primary) 24%, var(--color-base-300));
  background: var(--color-secondary);
}
.catalog-filter-count {
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--color-primary);
  color: var(--color-primary-content);
  font-size: calc(11px * var(--ui-font-scale, 1));
}
.catalog-filter-summary,
.catalog-applied-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.catalog-filter-summary {
  margin-top: 10px;
}
.tablet-layout .catalog-filter-summary {
  margin-top: 14px;
}
.tablet-layout .catalog-toolbar {
  margin-bottom: 28px;
}
.tablet-layout .catalog-search-form :is(.btn, .input),
.tablet-layout .catalog-filter-summary .catalog-default-summary {
  font-size: 1rem;
}
.tablet-layout .catalog-zone-select select {
  min-height: 42px;
  font-size: 0.9375rem;
}
.catalog-zone-select select,
.catalog-filter-chip {
  min-height: 32px;
  border: 0;
  border-radius: 9px;
  color: var(--color-primary);
  background: var(--color-secondary);
  font-size: calc(12px * var(--ui-font-scale, 1));
}
.catalog-zone-select select {
  padding: 5px 26px 5px 12px;
  max-width: 100%;
  cursor: pointer;
}
.catalog-filter-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 10px;
  max-width: 100%;
  cursor: pointer;
}
.catalog-filter-chip > span {
  overflow-wrap: anywhere;
  text-align: left;
}
.catalog-filter-chip > svg {
  flex-shrink: 0;
}
.catalog-clear-filters {
  border: 0;
  background: none;
  color: var(--color-primary);
  font-size: calc(12px * var(--ui-font-scale, 1));
  min-height: 32px;
  padding: 0 4px;
  cursor: pointer;
}
.catalog-default-summary {
  font-size: calc(12px * var(--ui-font-scale, 1));
  color: color-mix(in srgb, var(--color-base-content) 60%, transparent);
}
.catalog-filter-dialog {
  padding: 0;
  width: min(480px, calc(100% - 32px));
  max-height: calc(100dvh - 48px);
  margin: auto;
  border: 1px solid var(--color-base-300);
  border-radius: 20px;
  color: var(--color-base-content);
  background: var(--color-base-100);
  box-shadow: 0 24px 90px #15112b2b;
  overflow-y: auto;
}
.catalog-filter-dialog::backdrop {
  background: #1b183b66;
  backdrop-filter: blur(3px);
}
.catalog-dialog-surface {
  padding: 24px;
}
.catalog-dialog-heading {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 24px;
}
.catalog-dialog-heading h2 {
  font-size: calc(22px * var(--ui-font-scale, 1));
  margin: 0;
}
.catalog-dialog-heading p {
  margin: 7px 0 0;
  font-size: calc(13px * var(--ui-font-scale, 1));
  line-height: 1.7;
  color: color-mix(in srgb, var(--color-base-content) 60%, transparent);
}
.catalog-dialog-heading .btn {
  flex-shrink: 0;
}
.catalog-advanced-form {
  display: grid;
  gap: 20px;
}
.catalog-dialog-field {
  display: grid;
  gap: 8px;
  min-width: 0;
  font-size: calc(13px * var(--ui-font-scale, 1));
  font-weight: 500;
}
.catalog-dialog-field > .select,
.catalog-dialog-field > .input {
  width: 100%;
  min-width: 0;
  min-height: 44px;
  font-size: calc(14px * var(--ui-font-scale, 1));
  font-weight: 400;
}
.catalog-level-range {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  gap: 10px;
  align-items: end;
}
.catalog-level-range > span {
  padding-bottom: 11px;
}
.catalog-dialog-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding-top: 8px;
}
@media (max-width: 560px) {
  .catalog-glass-search :deep(input) {
    font-size: 1rem;
  }
  .catalog-search-form {
    gap: 8px;
  }
  .catalog-search-input {
    min-height: 44px;
  }
  .catalog-search-input input {
    font-size: max(16px, 1rem);
  }
  .catalog-search-submit,
  .catalog-filter-toggle {
    padding-inline: 10px;
  }
  .catalog-zone-select select {
    min-height: 40px;
  }
  .catalog-filter-dialog {
    position: fixed;
    inset: auto 0 0;
    width: 100%;
    max-width: none;
    max-height: 88dvh;
    margin: 0;
    border-radius: 22px 22px 0 0;
    border-bottom: 0;
  }
  .catalog-dialog-surface {
    padding: 22px 20px max(24px, env(safe-area-inset-bottom));
  }
  .catalog-dialog-field > .select,
  .catalog-dialog-field > .input {
    font-size: calc(16px * var(--ui-font-scale, 1));
  }
}
</style>
