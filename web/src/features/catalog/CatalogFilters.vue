<script setup lang="ts">
import { tr } from '../../i18n';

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
  remove: [key: 'q' | 'zone' | 'difficulty_mode' | 'sort' | 'trait'];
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
  get new() {
    return tr('最新发布');
  },
  get hot() {
    return tr('热度优先');
  },
  get level_asc() {
    return tr('定数从低到高');
  },
  get level_desc() {
    return tr('定数从高到低');
  },
};
const chips = computed(() => {
  const active: { key: 'q' | 'zone' | 'difficulty_mode' | 'sort' | 'trait'; label: string }[] = [];
  if (props.applied.q) active.push({ key: 'q', label: tr('搜索：{0}', props.applied.q) });
  if (props.applied.zone !== 'all')
    active.push({ key: 'zone', label: zoneLabels[props.applied.zone] });
  if (props.applied.difficulty_mode === 'type')
    active.push({ key: 'difficulty_mode', label: props.applied.difficulty.toUpperCase() });
  if (props.applied.trait)
    active.push({ key: 'trait', label: tr('配置：{0}', tr(props.applied.trait)) });
  if (props.applied.difficulty_mode === 'level' || props.applied.difficulty_mode === 'estimate')
    active.push({
      key: 'difficulty_mode',
      label: tr(
        props.applied.difficulty_mode === 'estimate' ? '估计难度 {0}–{1}' : '定数 {0}–{1}',
        props.applied.level_min,
        props.applied.level_max,
      ),
    });
  if (props.applied.sort !== 'new')
    active.push({ key: 'sort', label: sortLabels[props.applied.sort] });
  return active;
});
const advancedCount = computed(
  () =>
    Number(props.applied.difficulty_mode !== 'none') +
    Number(props.applied.sort !== 'new') +
    Number(!!props.applied.trait),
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
    (advanced.value.difficulty_mode === 'level' || advanced.value.difficulty_mode === 'estimate') &&
    (!Number.isInteger(advanced.value.level_min) ||
      !Number.isInteger(advanced.value.level_max) ||
      advanced.value.level_min < 1 ||
      advanced.value.level_max > MAX_CHART_LEVEL ||
      advanced.value.level_min > advanced.value.level_max)
  ) {
    validation.value = tr('定数应为 1–{0} 的整数，最低定数不能大于最高定数。', MAX_CHART_LEVEL);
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
    <GlisseControl
      v-if="surfaceStyle === 'glass'"
      kind="button"
      :label="tr('筛选')"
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
      <AppIcon name="filter" />{{ tr('筛选') }}
      <span v-if="advancedCount" class="catalog-filter-count">{{ advancedCount }}</span>
    </button>
    <div class="catalog-filter-summary">
      <label class="catalog-zone-select">
        <span class="sr-only">{{ tr('分区') }}</span>
        <GlisseControl
          v-if="surfaceStyle === 'glass'"
          v-model="model.zone"
          kind="select"
          :label="tr('分区')"
          :items="[
            { value: 'all', label: tr('全部分区') },
            { value: 'quality', label: tr('上架') },
            { value: 'beginner', label: tr('未上架') },
            { value: 'abstract', label: tr('仅抽象区') },
          ]"
          @update:model-value="emit('submit')"
        />
        <select v-else v-model="model.zone" :aria-label="tr('分区')" @change="emit('submit')">
          <option value="all">{{ tr('全部分区') }}</option>
          <option value="quality">{{ tr('上架') }}</option>
          <option value="beginner">{{ tr('未上架') }}</option>
          <option value="abstract">{{ tr('仅抽象区') }}</option>
        </select>
      </label>
      <div class="catalog-applied-filters" :aria-label="tr('已应用的筛选')">
        <UiButton
          v-for="chip in chips"
          :key="chip.key"
          type="button"
          size="md"
          layout-class="catalog-glass-chip"
          class="catalog-filter-chip"
          :aria-label="tr('移除筛选：{0}', chip.label)"
          @click="emit('remove', chip.key)"
        >
          <span>{{ chip.label }}</span
          ><AppIcon name="close" :size="14" />
        </UiButton>
        <span v-if="!chips.length" class="catalog-default-summary">{{
          tr('全部难度 · 最新发布')
        }}</span>
        <UiButton
          v-else
          type="button"
          size="md"
          class="catalog-clear-filters"
          @click="emit('reset')"
        >
          {{ tr('清除筛选') }}
        </UiButton>
      </div>
    </div>
  </div>
  <GlisseSurface
    v-if="surfaceStyle === 'glass'"
    v-model:open="dialogOpen"
    :kind="mobile ? 'sheet' : 'modal'"
    :title="tr('筛选谱面')"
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
          <h2 id="catalog-filter-title">{{ tr('筛选谱面') }}</h2>
          <p>{{ tr('按难度和排序，找到下一首想玩的谱面。') }}</p>
        </div>
        <button
          class="btn btn-ghost btn-square"
          type="button"
          :aria-label="tr('关闭筛选')"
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
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 10px 14px;
  flex: 1 1 375px;
  min-width: 0;
}
.catalog-glisse-overlay :deep([data-glisse-vue-slot]) {
  padding: 20px;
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
  order: -1;
  max-width: 100%;
}
.catalog-zone-select {
  min-width: 0;
  max-width: 100%;
}
@media (width < 960px) {
  .catalog-filter-summary {
    flex: 1 1 180px;
  }
}
.tablet-layout .catalog-filter-summary .catalog-default-summary {
  font-size: 1rem;
}
.tablet-layout .catalog-zone-select select {
  min-height: 42px;
  font-size: 0.9375rem;
}
.catalog-zone-select select,
.catalog-filter-chip {
  min-height: 38px;
  border: 0;
  border-radius: 9px;
  color: var(--color-primary);
  background: var(--color-secondary);
  font-size: calc(13px * var(--ui-font-scale, 1));
}
.catalog-zone-select select {
  padding: 5px 26px 5px 12px;
  min-width: 0;
  text-overflow: ellipsis;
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
  font-size: calc(13px * var(--ui-font-scale, 1));
  min-height: 32px;
  padding: 0 4px;
  cursor: pointer;
}
.catalog-default-summary {
  font-size: calc(13px * var(--ui-font-scale, 1));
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
@media (max-width: 380px) {
  .catalog-default-summary {
    display: none;
  }
}
@media (max-width: 560px) {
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
