<script setup lang="ts">
import { tr } from '../../i18n';

import { surfaceStyle } from '../../lib/preferences';
import GlisseControl from '../glass/GlisseControl.vue';
import { traitChoices } from '../rating/traits';
import { difficulties, MAX_CHART_LEVEL, type CatalogFilter } from '../catalog/types';
const model = defineModel<CatalogFilter>({ required: true });
defineProps<{ validation?: string }>();
defineEmits<{ apply: [] }>();
const zones = [
  {
    value: 'all',
    get label() {
      return tr('全部分区');
    },
  },
  {
    value: 'quality',
    get label() {
      return tr('上架');
    },
  },
  {
    value: 'beginner',
    get label() {
      return tr('未上架');
    },
  },
  {
    value: 'abstract',
    get label() {
      return tr('抽象区');
    },
  },
];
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
      return tr('难度类型');
    },
  },
  {
    value: 'level',
    get label() {
      return tr('定数区间');
    },
  },
  {
    value: 'estimate',
    get label() {
      return tr('按估计难度');
    },
  },
];
const sorts = [
  {
    value: 'new',
    get label() {
      return tr('最新发布');
    },
  },
  {
    value: 'hot',
    get label() {
      return tr('热度优先');
    },
  },
  {
    value: 'level_asc',
    get label() {
      return tr('定数从低到高');
    },
  },
  {
    value: 'level_desc',
    get label() {
      return tr('定数从高到低');
    },
  },
];
</script>
<template>
  <form
    class="game-filter-fields"
    :class="{ 'is-glass': surfaceStyle === 'glass' }"
    @submit.prevent="$emit('apply')"
  >
    <label
      >{{ tr('分区') }}
      <GlisseControl
        v-if="surfaceStyle === 'glass'"
        v-model="model.zone"
        kind="select"
        :label="tr('分区')"
        :items="zones"
      />
      <select v-else v-model="model.zone" class="select">
        <option v-for="zone in zones" :key="zone.value" :value="zone.value">
          {{ zone.label }}
        </option>
      </select>
    </label>
    <label
      >{{ tr('难度方式') }}
      <GlisseControl
        v-if="surfaceStyle === 'glass'"
        v-model="model.difficulty_mode"
        kind="select"
        :label="tr('难度方式')"
        :items="modes"
      />
      <select v-else v-model="model.difficulty_mode" class="select">
        <option v-for="mode in modes" :key="mode.value" :value="mode.value">
          {{ mode.label }}
        </option>
      </select>
    </label>
    <label v-if="model.difficulty_mode === 'type'"
      >{{ tr('难度') }}
      <GlisseControl
        v-if="surfaceStyle === 'glass'"
        v-model="model.difficulty"
        kind="select"
        :label="tr('难度')"
        :items="difficulties.map((value) => ({ value, label: value.toUpperCase() }))"
      />
      <select v-else v-model="model.difficulty" class="select">
        <option v-for="item in difficulties" :key="item" :value="item">
          {{ item.toUpperCase() }}
        </option>
      </select>
    </label>
    <template v-if="model.difficulty_mode === 'level' || model.difficulty_mode === 'estimate'">
      <label
        >{{ tr('最低定数') }}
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
        />
      </label>
      <label
        >{{ tr('最高定数') }}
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
    </template>
    <label
      ><span>{{ tr('配置标签') }}</span>
      <GlisseControl
        v-if="surfaceStyle === 'glass'"
        v-model="model.trait"
        kind="select"
        :label="tr('配置标签')"
        :items="traitChoices"
      />
      <select v-else v-model="model.trait" class="select">
        <option v-for="tag in traitChoices" :key="tag.value" :value="tag.value">
          {{ tag.label }}
        </option>
      </select>
    </label>
    <small v-if="model.trait || model.difficulty_mode === 'estimate'">{{
      tr('仅匹配已分析的谱面。估计难度按整数段筛选，如 31 包含 31.0 至不足 32 的结果。')
    }}</small>
    <label
      >{{ tr('排序') }}
      <GlisseControl
        v-if="surfaceStyle === 'glass'"
        v-model="model.sort"
        kind="select"
        :label="tr('排序')"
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
      :label="tr('应用筛选')"
      variant="filled"
      type="submit"
      class="game-filter-submit"
    />
    <button v-else class="btn btn-primary" type="submit">{{ tr('应用筛选') }}</button>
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
