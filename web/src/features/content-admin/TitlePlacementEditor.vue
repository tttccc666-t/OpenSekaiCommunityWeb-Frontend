<script setup lang="ts">
import { computed } from 'vue';
import type { TitlePlacement } from '../community/eventProfile';
import AppIcon from '../../components/AppIcon.vue';

const placement = defineModel<TitlePlacement>();
const points = ['左上', '上中', '右上', '左中', '居中', '右中', '左下', '下中', '右下'].map(
  (name, i) => ({
    name,
    x: (i % 3) * 50,
    y: Math.floor(i / 3) * 50,
  }),
);
const current = computed(() => placement.value ?? { x: 50, y: 50, width: 54 });
const width = computed({
  get: () => current.value.width,
  set: (width: number) => {
    placement.value = { ...current.value, width };
  },
});
</script>
<template>
  <div class="placement-editor">
    <section aria-label="首屏标题图位置">
      <div class="anchors" role="group" aria-label="标题图对齐">
        <button
          v-for="p in points"
          :key="p.name"
          type="button"
          :aria-label="'标题图' + p.name"
          :title="p.name"
          :aria-pressed="placement?.x === p.x && placement?.y === p.y"
          @click="placement = { x: p.x, y: p.y, width }"
        ></button>
      </div>
      <div class="adjust">
        <div class="heading">
          <b>首屏标题图位置</b>
          <button type="button" class="reset" @click="placement = placement ? undefined : current">
            <AppIcon :name="placement ? 'refresh' : 'edit'" :size="15" />
            {{ placement ? '恢复默认' : '自定义' }}
          </button>
        </div>
        <label v-if="placement">
          <span>宽度</span>
          <input
            v-model.number="width"
            type="range"
            min="20"
            max="100"
            step="1"
            aria-label="标题图宽度"
            :aria-valuetext="width + '%'"
          />
          <output>{{ width }}%</output>
        </label>
        <p>
          {{ placement ? '拖动上方标题图或用方向键微调。' : '选择对齐方式后可拖动和缩放。' }}
        </p>
      </div>
    </section>
  </div>
</template>
<style scoped>
.placement-editor {
  container-type: inline-size;
}
section {
  display: flex;
  gap: 18px;
  align-items: center;
}
.anchors {
  display: grid;
  grid-template-columns: repeat(3, 34px);
  border-radius: 14px;
  padding: 3px;
  background: color-mix(in srgb, var(--color-primary) 7%, transparent);
  border: 1px solid var(--surface-border);
}
button {
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.anchors button {
  height: 34px;
  border-radius: 10px;
}
.anchors button::before {
  content: '';
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--color-base-content) 45%, transparent);
}
.anchors button:hover {
  background: color-mix(in srgb, var(--color-primary) 18%, transparent);
}
.anchors button[aria-pressed='true'] {
  background: var(--color-primary);
}
.anchors button[aria-pressed='true']::before {
  background: var(--color-primary-content);
}
.adjust {
  flex: 1;
  min-width: 0;
}
.heading,
label {
  display: flex;
  align-items: center;
  gap: 10px;
}
.heading {
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0;
}
.reset {
  min-height: 36px;
  gap: 5px;
  color: var(--color-primary);
}
.reset:hover {
  text-decoration: underline;
}
input {
  flex: 1;
  min-width: 0;
  width: 100%;
  height: 34px;
  cursor: pointer;
  accent-color: var(--color-primary);
}
output {
  min-width: 4ch;
  font-variant-numeric: tabular-nums;
  text-align: end;
}
p {
  margin: 4px 0 0;
  color: color-mix(in srgb, var(--color-base-content) 72%, transparent);
  line-height: 1.6;
}
@container (max-width:330px) {
  section {
    gap: 12px;
  }
  .heading {
    align-items: start;
    flex-direction: column;
  }
  label span {
    display: none;
  }
}
</style>
