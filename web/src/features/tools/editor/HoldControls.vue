<script setup lang="ts">
import { tr } from '../../../i18n';

// SPDX-License-Identifier: AGPL-3.0-only
import { computed, ref, watch } from 'vue';
import { setGuide, putStep, type HoldNote, type Note } from './model';
import Icon from './EditorIcon.vue';
const props = defineProps<{ hold: HoldNote; tick: number }>();
const emit = defineEmits<{
  split: [index: number];
  modify: [update: (note: Note) => Note];
  locate: [tick: number];
}>();
const guide = computed(() => props.hold.start_type === 'guide');
type Step = HoldNote['steps'][number];
const active = ref(0);
const row = computed(() => props.hold.steps[active.value]);
watch(
  () => props.hold.id,
  () => (active.value = 0),
);
watch(
  () => props.hold.steps,
  (list, old) => {
    if (list.length > old.length) {
      const added = list.findIndex((p) => !old.some((o) => p.tick === o.tick));
      if (added >= 0) active.value = added;
    }
    active.value = Math.max(0, Math.min(active.value, list.length - 1));
  },
);
const minimum = computed(() => (props.hold.steps[active.value - 1]?.tick ?? props.hold.tick) + 1);
const maximum = computed(
  () => (props.hold.steps[active.value + 1]?.tick ?? props.hold.end.tick) - 1,
);
function edit(update: (n: HoldNote) => HoldNote) {
  emit('modify', (n) => (n.type === 'hold' ? update(n) : n));
}
function change(patch: Partial<Step>) {
  edit((n) => ({
    ...n,
    steps: n.steps.map((s, i) => (i === active.value ? { ...s, ...patch } : s)),
  }));
}
function numeric(event: Event, key: 'tick' | 'lane' | 'width' | 'speed') {
  const input = event.target as HTMLInputElement;
  const v = input.valueAsNumber;
  input.value = String(row.value[key] + (key === 'lane' ? 1 : 0));
  if (!Number.isFinite(v) || v < Number(input.min) || v > Number(input.max)) return;
  change({ [key]: v - (key === 'lane' ? 1 : 0) });
}
function endpoint(event: Event, end: boolean) {
  const hide = (event.target as HTMLSelectElement).value === 'hidden';
  const type = hide ? 'hidden' : 'normal';
  edit((n) =>
    end
      ? {
          ...n,
          end: {
            ...n.end,
            type,
            flick: hide ? 'none' : n.end.flick,
            friction: !hide && n.end.friction,
          },
        }
      : { ...n, start_type: type, friction: !hide && n.friction },
  );
}
function add() {
  edit((n) => putStep(n, props.tick, n.lane, n.width));
}
</script>
<template>
  <div class="parts">
    <div class="part-toggle">
      <button :aria-pressed="guide" @click="edit((n) => setGuide(n, !guide))">
        <Icon name="guide" />{{ tr('引导线') }}
      </button>
      <button
        v-if="!guide && hold.end.type === 'normal'"
        :aria-pressed="hold.end.friction"
        @click="edit((n) => ({ ...n, end: { ...n.end, friction: !n.end.friction } }))"
      >
        <Icon name="trace" />{{ tr('尾部描点') }}
      </button>
    </div>
    <template v-if="!guide">
      <label
        >{{ tr('起点类型')
        }}<select :value="hold.start_type" @change="endpoint($event, false)">
          <option value="normal">{{ tr('普通') }}</option>
          <option value="hidden">{{ tr('隐藏') }}</option>
        </select></label
      >
      <label
        >{{ tr('终点类型')
        }}<select :value="hold.end.type" @change="endpoint($event, true)">
          <option value="normal">{{ tr('普通') }}</option>
          <option value="hidden">{{ tr('隐藏') }}</option>
        </select></label
      >
    </template>

    <div class="part-toggle">
      <strong>{{ tr('中继点 ·') }} {{ hold.steps.length }}</strong>
      <button
        :disabled="
          tick <= hold.tick || tick >= hold.end.tick || hold.steps.some((p) => p.tick === tick)
        "
        :title="tr('在播放线添加中继点')"
        @click="add"
      >
        <Icon name="plus" />{{ tr('添加') }}
      </button>
    </div>
    <template v-if="row">
      <div class="part-row">
        <select v-model.number="active" :aria-label="tr('编辑中继点')">
          <option v-for="(p, i) in hold.steps" :key="i" :value="i">
            {{ i + 1 }} · Tick {{ p.tick }}
          </option>
        </select>
        <button :aria-label="tr('定位中继点')" @click="emit('locate', row.tick)">
          <Icon name="snap" />
        </button>
        <button
          :aria-label="tr('在此中继点分割长按')"
          :title="tr('在此中继点分割长按')"
          @click="emit('split', active)"
        >
          <Icon name="cut" />
        </button>
        <button
          :aria-label="tr('删除中继点')"
          @click="edit((n) => ({ ...n, steps: n.steps.filter((_, i) => i !== active) }))"
        >
          <Icon name="delete" />
        </button>
      </div>
      <label
        >{{ tr('节点类型')
        }}<select
          :value="row.type"
          @change="change({ type: ($event.target as HTMLSelectElement).value as Step['type'] })"
        >
          <option value="normal">{{ tr('普通') }}</option>
          <option value="hidden">{{ tr('隐藏') }}</option>
          <option value="skip">{{ tr('跳过') }}</option>
        </select></label
      >
      <label
        >{{ tr('节点位置')
        }}<input
          type="number"
          :min="minimum"
          :max="maximum"
          :value="row.tick"
          @change="numeric($event, 'tick')"
      /></label>
      <label
        >{{ tr('节点轨道')
        }}<input
          type="number"
          min="1"
          :max="13 - row.width"
          :value="row.lane + 1"
          @change="numeric($event, 'lane')"
      /></label>
      <label
        >{{ tr('节点宽度')
        }}<input
          type="number"
          min="1"
          :max="12 - row.lane"
          :value="row.width"
          @change="numeric($event, 'width')"
      /></label>
      <label
        >{{ tr('节点流速')
        }}<input
          type="number"
          min="-1000"
          max="1000"
          step=".01"
          :value="row.speed"
          @change="numeric($event, 'speed')"
      /></label>
      <label
        >{{ tr('节点缓动')
        }}<select
          :value="row.ease"
          @change="change({ ease: ($event.target as HTMLSelectElement).value as Step['ease'] })"
        >
          <option value="linear">{{ tr('线性') }}</option>
          <option value="in">{{ tr('缓入') }}</option>
          <option value="out">{{ tr('缓出') }}</option>
        </select></label
      >
    </template>
  </div>
</template>
<style scoped>
.parts {
  display: grid;
  gap: 5px;
  min-width: 0;
  grid-template-columns: minmax(0, 1fr);
  padding-top: 6px;
  border-top: 1px solid #42464d;
}
.parts label {
  display: grid;
  grid-template-columns: max(34%, 76px) minmax(0, 1fr);
  align-items: center;
}
.parts :is(input, select) {
  min-width: 0;
  width: 100%;
}
.part-row,
.part-toggle {
  display: flex;
  gap: 4px;
  align-items: center;
  justify-content: space-between;
}
.part-row select {
  flex: 1;
}
.part-toggle strong {
  font-size: 13px;
}
</style>
