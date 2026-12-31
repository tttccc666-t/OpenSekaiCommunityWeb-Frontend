<script setup lang="ts">
import { computed } from 'vue';
import { sortLabels } from './filterChips';
import { tr } from '../../i18n';

import { surfaceStyle } from '../../lib/preferences';
import GlisseControl from '../glass/GlisseControl.vue';
import { traitChoices } from '../rating/traits';
import { difficulties, MAX_CHART_LEVEL, type CatalogFilter } from './types';
const model = defineModel<CatalogFilter>({ required: true });
defineProps<{ validation: string }>();
defineEmits<{ apply: []; reset: [] }>();
const sorts = computed(() =>
  Object.entries(sortLabels).map(([value, label]) => ({ value, label })),
);
const types = computed(() => [
  { value: '', label: tr('全部难度') },
  ...difficulties.map((value) => ({ value, label: value.toUpperCase() })),
]);
const excludeChoices = computed(() => [{ value: '', label: tr('无') }, ...traitChoices.slice(1)]);
const modes = [
  {
    value: 'none',
    get label() {
      return tr('全部难度');
    },
  },
  {
    value: 'type',
    get label() {
      return tr('按难度类型');
    },
  },
  {
    value: 'level',
    get label() {
      return tr('按定数区间');
    },
  },
  {
    value: 'estimate',
    get label() {
      return tr('按估计难度');
    },
  },
];
</script>
<template>
  <form class="catalog-advanced-form" @submit.prevent="$emit('apply')">
    <label class="catalog-dialog-field">
      <span>{{ tr('难度筛选') }}</span>
      <GlisseControl
        v-if="surfaceStyle === 'glass'"
        v-model="model.difficulty_mode"
        kind="select"
        :label="tr('难度筛选')"
        :items="modes"
        autofocus
      />
      <select
        v-else
        v-model="model.difficulty_mode"
        name="difficulty_mode"
        class="select"
        autofocus
      >
        <option v-for="mode in modes" :key="mode.value" :value="mode.value">
          {{ mode.label }}
        </option>
      </select>
    </label>
    <label v-if="model.difficulty_mode === 'type'" class="catalog-dialog-field">
      <span>{{ tr('难度') }}</span>
      <GlisseControl
        v-if="surfaceStyle === 'glass'"
        v-model="model.difficulty"
        kind="select"
        :label="tr('难度')"
        :items="difficulties.map((value) => ({ value, label: value.toUpperCase() }))"
      />
      <select v-else v-model="model.difficulty" name="difficulty" class="select">
        <option v-for="difficulty in difficulties" :key="difficulty" :value="difficulty">
          {{ difficulty.toUpperCase() }}
        </option>
      </select>
    </label>
    <div
      v-if="model.difficulty_mode === 'level' || model.difficulty_mode === 'estimate'"
      class="catalog-pair"
    >
      <label class="catalog-dialog-field">
        <span>{{ tr('难度') }}</span>
        <GlisseControl
          v-if="surfaceStyle === 'glass'"
          v-model="model.level_type"
          kind="select"
          :label="tr('难度')"
          :items="types"
        />
        <select v-else name="level_type" v-model="model.level_type" class="select">
          <option v-for="entry in types" :key="entry.value" :value="entry.value">
            {{ entry.label }}
          </option>
        </select>
      </label>
      <label v-if="model.difficulty_mode === 'level'" class="catalog-half">
        <input v-model="model.level_plus" name="level_plus" type="checkbox" />
        {{ tr('仅半级（+）') }}
      </label>
    </div>
    <div
      v-if="model.difficulty_mode === 'level' || model.difficulty_mode === 'estimate'"
      class="catalog-level-range"
    >
      <label class="catalog-dialog-field"
        ><span>{{ tr('最低定数') }}</span>
        <GlisseControl
          v-if="surfaceStyle === 'glass'"
          v-model="model.level_min"
          kind="input"
          type="number"
          :label="tr('最低定数')"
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
        ><span>{{ tr('最高定数') }}</span>
        <GlisseControl
          v-if="surfaceStyle === 'glass'"
          v-model="model.level_max"
          kind="input"
          type="number"
          :label="tr('最高定数')"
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
    <div class="catalog-pair">
      <label class="catalog-dialog-field"
        ><span>{{ tr('配置标签') }}</span>
        <GlisseControl
          v-if="surfaceStyle === 'glass'"
          v-model="model.trait"
          kind="select"
          :label="tr('配置标签')"
          :items="traitChoices"
        />
        <select v-else v-model="model.trait" name="trait" class="select">
          <option v-for="tag in traitChoices" :key="tag.value" :value="tag.value">
            {{ tag.label }}
          </option>
        </select>
      </label>
      <label class="catalog-dialog-field">
        <span>{{ tr('排除配置') }}</span>
        <GlisseControl
          v-if="surfaceStyle === 'glass'"
          v-model="model.exclude_trait"
          kind="select"
          :label="tr('排除配置')"
          :items="excludeChoices"
        />
        <select v-else v-model="model.exclude_trait" name="exclude_trait" class="select">
          <option v-for="tag in excludeChoices" :key="tag.value" :value="tag.value">
            {{ tag.label }}
          </option>
        </select>
      </label>
    </div>
    <small v-if="model.trait || model.exclude_trait || model.difficulty_mode === 'estimate'">{{
      tr('仅匹配已分析的谱面。估计难度按整数段筛选，如 31 包含 31.0 至不足 32 的结果。')
    }}</small>
    <label class="catalog-dialog-field"
      ><span>{{ tr('排序') }}</span>
      <GlisseControl
        v-if="surfaceStyle === 'glass'"
        v-model="model.sort"
        kind="select"
        :label="tr('排序')"
        :items="sorts"
      />
      <select v-else v-model="model.sort" name="sort" class="select">
        <option v-for="sort in sorts" :key="sort.value" :value="sort.value">
          {{ sort.label }}
        </option>
      </select>
    </label>
    <p v-if="validation" class="inline-error" role="alert">{{ validation }}</p>
    <footer class="catalog-dialog-actions">
      <template v-if="surfaceStyle === 'glass'">
        <GlisseControl kind="button" :label="tr('重置条件')" @activate="$emit('reset')" />
        <GlisseControl kind="button" :label="tr('应用筛选')" variant="filled" type="submit" />
      </template>
      <template v-else
        ><button class="btn btn-ghost" type="button" @click="$emit('reset')">
          {{ tr('重置条件') }}</button
        ><button class="btn btn-primary" type="submit">{{ tr('应用筛选') }}</button></template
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
.catalog-pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  align-items: end;
}
.catalog-half {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  font-size: 0.875rem;
  cursor: pointer;
}
.catalog-half input {
  width: 18px;
  height: 18px;
  accent-color: var(--color-primary);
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
