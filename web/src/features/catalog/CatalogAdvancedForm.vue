<script setup lang="ts">
import { surfaceStyle } from '../../lib/preferences';
import GlisseControl from '../glass/GlisseControl.vue';
import { difficulties, MAX_CHART_LEVEL, type CatalogFilter } from './types';
const model = defineModel<CatalogFilter>({ required: true });
defineProps<{ validation: string }>();
defineEmits<{ apply: []; reset: [] }>();
const sorts = [
  { value: 'new', label: '最新发布' },
  { value: 'hot', label: '热度优先' },
  { value: 'level_asc', label: '定数从低到高' },
  { value: 'level_desc', label: '定数从高到低' },
];
const modes = [
  { value: 'none', label: '全部难度' },
  { value: 'type', label: '按难度类型' },
  { value: 'level', label: '按定数区间' },
];
</script>
<template>
  <form class="catalog-advanced-form" @submit.prevent="$emit('apply')">
    <label class="catalog-dialog-field">
      <span>难度筛选</span>
      <GlisseControl
        v-if="surfaceStyle === 'glass'"
        v-model="model.difficulty_mode"
        kind="select"
        label="难度筛选"
        :items="modes"
        autofocus
      />
      <select v-else v-model="model.difficulty_mode" class="select" autofocus>
        <option v-for="mode in modes" :key="mode.value" :value="mode.value">
          {{ mode.label }}
        </option>
      </select>
    </label>
    <label v-if="model.difficulty_mode === 'type'" class="catalog-dialog-field">
      <span>难度</span>
      <GlisseControl
        v-if="surfaceStyle === 'glass'"
        v-model="model.difficulty"
        kind="select"
        label="难度"
        :items="difficulties.map((value) => ({ value, label: value.toUpperCase() }))"
      />
      <select v-else v-model="model.difficulty" class="select">
        <option v-for="difficulty in difficulties" :key="difficulty" :value="difficulty">
          {{ difficulty.toUpperCase() }}
        </option>
      </select>
    </label>
    <div v-if="model.difficulty_mode === 'level'" class="catalog-level-range">
      <label class="catalog-dialog-field"
        ><span>最低定数</span>
        <GlisseControl
          v-if="surfaceStyle === 'glass'"
          v-model="model.level_min"
          kind="input"
          type="number"
          label="最低定数"
          :min="1"
          :max="MAX_CHART_LEVEL"
          required
        />
        <input
          v-else
          v-model.number="model.level_min"
          class="input"
          type="number"
          min="1"
          :max="MAX_CHART_LEVEL"
          required
        /> </label
      ><span aria-hidden="true">–</span>
      <label class="catalog-dialog-field"
        ><span>最高定数</span>
        <GlisseControl
          v-if="surfaceStyle === 'glass'"
          v-model="model.level_max"
          kind="input"
          type="number"
          label="最高定数"
          :min="1"
          :max="MAX_CHART_LEVEL"
          required
        />
        <input
          v-else
          v-model.number="model.level_max"
          class="input"
          type="number"
          min="1"
          :max="MAX_CHART_LEVEL"
          required
        />
      </label>
    </div>
    <label class="catalog-dialog-field"
      ><span>排序</span>
      <GlisseControl
        v-if="surfaceStyle === 'glass'"
        v-model="model.sort"
        kind="select"
        label="排序"
        :items="sorts"
      />
      <select v-else v-model="model.sort" class="select">
        <option v-for="sort in sorts" :key="sort.value" :value="sort.value">
          {{ sort.label }}
        </option>
      </select>
    </label>
    <p v-if="validation" class="inline-error" role="alert">{{ validation }}</p>
    <footer class="catalog-dialog-actions">
      <template v-if="surfaceStyle === 'glass'">
        <GlisseControl kind="button" label="重置条件" @activate="$emit('reset')" />
        <GlisseControl kind="button" label="应用筛选" variant="filled" type="submit" />
      </template>
      <template v-else
        ><button class="btn btn-ghost" type="button" @click="$emit('reset')">重置条件</button
        ><button class="btn btn-primary" type="submit">应用筛选</button></template
      >
    </footer>
  </form>
</template>
<style scoped>
.catalog-advanced-form {
  display: grid;
  gap: 20px;
  min-width: 0;
}
.catalog-dialog-field {
  display: grid;
  gap: 8px;
  min-width: 0;
  font-size: calc(14px * var(--ui-font-scale, 1));
}
.catalog-dialog-field > :is(.select, .input) {
  width: 100%;
  min-width: 0;
  min-height: 44px;
}
.catalog-dialog-field :deep(.glisse-control-host) {
  width: 100%;
}
.catalog-dialog-field :deep(.lg-select) {
  max-width: 100%;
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
  .catalog-dialog-field > :is(.select, .input) {
    font-size: 1rem;
  }
}
</style>
