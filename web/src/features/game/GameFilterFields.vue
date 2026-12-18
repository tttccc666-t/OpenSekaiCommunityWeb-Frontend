<script setup lang="ts">
import { surfaceStyle } from '../../lib/preferences';
import GlisseControl from '../glass/GlisseControl.vue';
import { difficulties, MAX_CHART_LEVEL, type CatalogFilter } from '../catalog/types';
const model = defineModel<CatalogFilter>({ required: true });
defineProps<{ validation?: string }>();
defineEmits<{ apply: [] }>();
const zones = [
  { value: 'all', label: '全部分区' },
  { value: 'quality', label: '上架' },
  { value: 'beginner', label: '未上架' },
  { value: 'abstract', label: '抽象区' },
];
const modes = [
  { value: 'none', label: '全部难度' },
  { value: 'type', label: '难度类型' },
  { value: 'level', label: '定数区间' },
];
const sorts = [
  { value: 'new', label: '最新发布' },
  { value: 'hot', label: '热度优先' },
  { value: 'level_asc', label: '定数从低到高' },
  { value: 'level_desc', label: '定数从高到低' },
];
</script>
<template>
  <form
    class="game-filter-fields"
    :class="{ 'is-glass': surfaceStyle === 'glass' }"
    @submit.prevent="$emit('apply')"
  >
    <label
      >分区
      <GlisseControl
        v-if="surfaceStyle === 'glass'"
        v-model="model.zone"
        kind="select"
        label="分区"
        :items="zones"
      />
      <select v-else v-model="model.zone" class="select">
        <option v-for="zone in zones" :key="zone.value" :value="zone.value">
          {{ zone.label }}
        </option>
      </select>
    </label>
    <label
      >难度方式
      <GlisseControl
        v-if="surfaceStyle === 'glass'"
        v-model="model.difficulty_mode"
        kind="select"
        label="难度方式"
        :items="modes"
      />
      <select v-else v-model="model.difficulty_mode" class="select">
        <option v-for="mode in modes" :key="mode.value" :value="mode.value">
          {{ mode.label }}
        </option>
      </select>
    </label>
    <label v-if="model.difficulty_mode === 'type'"
      >难度
      <GlisseControl
        v-if="surfaceStyle === 'glass'"
        v-model="model.difficulty"
        kind="select"
        label="难度"
        :items="difficulties.map((value) => ({ value, label: value.toUpperCase() }))"
      />
      <select v-else v-model="model.difficulty" class="select">
        <option v-for="item in difficulties" :key="item" :value="item">
          {{ item.toUpperCase() }}
        </option>
      </select>
    </label>
    <template v-if="model.difficulty_mode === 'level'">
      <label
        >最低定数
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
        />
      </label>
      <label
        >最高定数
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
    </template>
    <label
      >排序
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
    <p v-if="validation" class="inline-error game-filter-validation" role="alert">
      {{ validation }}
    </p>
    <GlisseControl
      v-if="surfaceStyle === 'glass'"
      kind="button"
      label="应用筛选"
      variant="filled"
      type="submit"
      class="game-filter-submit"
    />
    <button v-else class="btn btn-primary" type="submit">应用筛选</button>
  </form>
</template>
<style scoped>
.game-filter-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  min-width: 0;
}
.game-filter-fields label {
  display: grid;
  gap: 7px;
  min-width: 0;
}
.game-filter-fields :is(input, select) {
  width: 100%;
  min-width: 0;
}
.game-filter-fields :deep(.glisse-control-host),
.game-filter-fields :deep(.lg-select),
.game-filter-fields :deep(.lg-input),
.game-filter-fields :deep(.lg-select select) {
  width: 100%;
  min-width: 0;
}
.game-filter-submit,
.game-filter-validation,
.game-filter-fields > button {
  grid-column: 1 / -1;
}
@media (max-width: 560px) {
  .game-filter-fields.is-glass {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
