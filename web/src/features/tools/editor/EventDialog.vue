<script setup lang="ts">
import { tr } from '../../../i18n';

import { computed, ref, onMounted } from 'vue';
import { meterGrid } from '../engine/timing';
import { atEvent, eventLabels, changeEvent, eventColors, placeEvent } from './events';
import type { EditorChart, EventTool } from './model';
import Icon from './EditorIcon.vue';
const props = defineProps<{ chart: EditorChart; kind: EventTool; tick: number }>();
const emit = defineEmits<{
  close: [];
  interpolate: [kind: 'speed' | 'volume'];
  save: [chart: EditorChart];
}>();
const { point, exists } = atEvent(props.chart, props.kind, props.tick);
const value = ref(point.kind === 'volume' ? +(point.value * 100).toFixed(4) : point.value);
const denominator = ref(point.denominator ?? 4);
const error = ref('');
const measure = meterGrid(props.chart.meters).atTick(point.tick).measure + 1;
const position = ref(point.kind === 'meter' ? measure : point.tick);
const pinned = exists && !point.tick && (point.kind === 'meter' || point.kind === 'bpm');
const input = ref<HTMLInputElement>();
onMounted(() => {
  input.value?.focus();
  input.value?.select();
});
const label = computed(() => eventLabels[props.kind] + (point.kind === 'volume' ? ' (%)' : ''));
function apply(remove = false) {
  try {
    if (
      !remove &&
      (typeof value.value !== 'number' ||
        (props.kind === 'meter' && typeof denominator.value !== 'number'))
    )
      throw Error(tr('请填写事件数值。'));
    if (remove) emit('save', changeEvent(props.chart, point, true));
    else {
      const destination =
        props.kind === 'meter'
          ? meterGrid(props.chart.meters).atMeasure(position.value - 1).start
          : position.value;
      emit(
        'save',
        placeEvent(
          props.chart,
          {
            ...point,
            value: props.kind === 'volume' ? value.value / 100 : value.value,
            denominator: denominator.value,
          },
          exists,
          destination,
        ),
      );
    }
    emit('close');
  } catch (err) {
    error.value = err instanceof Error ? err.message : tr('无法保存事件。');
  }
}
</script>
<template>
  <div
    class="pulse-shade"
    @pointerdown.self.prevent="emit('close')"
    @keydown.stop
    @keydown.esc.prevent="emit('close')"
  >
    <form
      class="pulse-event"
      role="dialog"
      aria-modal="true"
      :aria-label="eventLabels[kind]"
      @submit.prevent="apply()"
    >
      <header>
        <Icon :name="kind" :style="{ color: eventColors[kind] }" /><strong
          >{{ exists ? tr('编辑') : tr('添加') }}{{ eventLabels[kind] }}</strong
        >
        <button type="button" :aria-label="tr('关闭事件')" @click="emit('close')">
          <Icon name="close" />
        </button>
      </header>
      <p>{{ tr('第') }} {{ measure }} {{ tr('小节 · Tick') }} {{ point.tick }}</p>
      <div>
        <label
          >{{ label }}<input type="number" step="any" v-model.number="value" ref="input" required
        /></label>
        <template v-if="kind === 'meter'">
          /
          <label
            >{{ tr('分母')
            }}<input
              type="number"
              min="1"
              max="128"
              step="1"
              required
              v-model.number="denominator" /></label
        ></template>
      </div>

      <label v-if="!pinned"
        >{{ kind === 'meter' ? tr('目标小节') : tr('事件位置 (Tick)')
        }}<input
          v-model.number="position"
          type="number"
          :min="kind === 'meter' ? 1 : 0"
          max="2147483647"
          step="1"
          required
      /></label>
      <p v-if="kind === 'meter'">{{ tr('应用到本小节起点，音符 Tick 不变。') }}</p>
      <button
        v-if="kind === 'speed' || kind === 'volume'"
        type="button"
        @click="emit('interpolate', kind)"
      >
        <Icon :name="kind" />{{ kind === 'speed' ? tr('流速插值') : tr('音量插值') }}…
      </button>
      <p v-if="error" role="alert">{{ error }}</p>
      <footer>
        <button
          v-if="exists && (point.tick || kind === 'speed' || kind === 'volume')"
          formnovalidate
          class="remove"
          type="button"
          @click="apply(true)"
        >
          <Icon name="delete" />{{ tr('删除') }}
        </button>
        <button type="button" @click="emit('close')">{{ tr('取消') }}</button>
        <button type="submit" class="pulse-primary">{{ tr('确定') }}</button>
      </footer>
    </form>
  </div>
</template>
<style scoped>
.pulse-event {
  display: grid;
  gap: 12px;
  width: min(350px, 96%);
  border: 1px solid #565961;
  background: #23252b;
  border-radius: 6px;
  padding: 14px 18px;
  overflow: auto;
  max-height: 95dvh;
}
header,
footer,
form > div {
  display: flex;
  align-items: center;
  gap: 10px;
}
header button {
  margin-left: auto;
}
label {
  display: grid;
  gap: 8px;
  flex: 1;
  min-width: 0;
}
input {
  width: 100%;
}
footer {
  justify-content: end;
}
.remove,
p[role='alert'] {
  margin-right: auto;
  color: #ffa3af;
}
</style>
