<script setup lang="ts">
// SPDX-License-Identifier: AGPL-3.0-only
import { computed, onMounted, ref, watch } from 'vue';
import { tr } from '../../../i18n';
import Icon from './EditorIcon.vue';
import BatchPreview from './BatchPreview.vue';
import type { BatchKey } from '../../../lib/toolUsage';
import type { EditorChart, Note } from './model';
import {
  arrange,
  defaultRamp,
  extent,
  interpolate,
  placePattern,
  reshapeSelection,
  type Automation,
  type NotePlan,
  type Pattern,
  type Ramp,
  type Tab,
  type Tidy,
} from './batch';

const props = defineProps<{
  chart: EditorChart;
  selected: Note[];
  width: number;
  tick: number;
  step: number;
  tab: Tab;
  stale: boolean;
  event?: Automation;
}>();
const emit = defineEmits<{
  close: [];
  apply: [result: NotePlan | EditorChart, action: BatchKey];
}>();
const dialog = ref<HTMLDialogElement>();
onMounted(() => dialog.value?.showModal());
const tabs = [
  { id: 'hold', icon: 'hold', name: '长按工具' },
  { id: 'ramp', icon: 'speed', name: '流速插值' },
  { id: 'pattern', icon: 'copy', name: '批量排键' },
  { id: 'arrange', icon: 'snap', name: '选区整理' },
] as const;
const tab = ref<Tab>(props.tab);
const span = extent(props.selected);
const split = ref(props.tick);
const holdMode = ref<'join' | 'split'>(
  props.selected.length > 1 &&
    !props.selected.every(
      (n) => n.type === 'hold' && n.tick < props.tick && n.end.tick > props.tick,
    )
    ? 'join'
    : 'split',
);
const isHold =
  props.selected.length === 1 && props.selected[0].type === 'hold' ? props.selected[0] : null;
const ramp = ref<Ramp>(
  defaultRamp(
    props.chart,
    props.event ?? 'speed',
    props.tick,
    props.event ? [] : props.selected,
    props.step,
  ),
);
const volume = computed(() => ramp.value.kind === 'volume');
function changeRamp(kind: Automation, useSelection = true) {
  ramp.value = defaultRamp(
    props.chart,
    kind,
    props.tick,
    useSelection ? props.selected : [],
    props.step,
  );
}
const percent = (value: number) => (typeof value === 'number' ? +(value * 100).toFixed(6) : value);
const endpoint = (name: 'start' | 'end') =>
  computed({
    get: () => (volume.value ? percent(ramp.value[name]) : ramp.value[name]),
    set: (value: number) => {
      ramp.value[name] = volume.value && typeof value === 'number' ? value / 100 : value;
    },
  });
const first = endpoint('start'),
  last = endpoint('end');
const repeatStep = Math.ceil((span.to - span.from + 1) / props.step) * props.step;
const pattern = ref<Pattern>({
  mode: props.selected.length ? 'repeat' : 'alternate',
  count: props.selected.length ? 1 : 8,
  spacing: props.selected.length ? repeatStep : props.step,
  laneStep: 0,
  alternateMirror: false,
  tick: props.tick,
  lane: 1,
  width: props.width,
  kind: 'tap',
  critical: false,
});
const repeating = computed(() => pattern.value.mode === 'repeat');
watch(
  () => pattern.value.mode,
  (mode, prev) => {
    if (mode === 'repeat' || prev === 'repeat') {
      pattern.value.spacing = mode === 'repeat' ? repeatStep : props.step;
      pattern.value.count = mode === 'repeat' ? 1 : 8;
    }
    pattern.value.laneStep = mode === 'stairs' ? 1 : 0;
  },
);
const tidy = ref<Tidy>({
  mode: props.selected.length ? 'packStart' : 'filter',
  spacing: props.step,
  factor: 50,
  lane: 1,
  filter: 'tap',
});
const overwrite = ref(false);
watch(
  ramp,
  () => {
    overwrite.value = false;
  },
  { deep: true, flush: 'sync' },
);
watch(tab, () => {
  overwrite.value = false;
  if (dialog.value) dialog.value.querySelector('.batch-body')!.scrollTop = 0;
});

type Review = { plan?: NotePlan; ramp?: ReturnType<typeof interpolate>; error?: string };
const preview = computed<Review>(() => {
  if (props.stale) return { error: tr('谱面已更新。请关闭工具并重新检查选区。') };
  try {
    const { chart, selected } = props;
    switch (tab.value) {
      case 'ramp':
        return { ramp: interpolate(chart, ramp.value) };
      case 'hold':
        return { plan: reshapeSelection(chart, selected, holdMode.value, split.value) };
      case 'pattern':
        return { plan: placePattern(chart, selected, pattern.value) };
      case 'arrange':
        return { plan: arrange(chart, selected, tidy.value) };
    }
  } catch (err) {
    return { error: err instanceof Error ? err.message : tr('请检查参数。') };
  }
});
const plot = computed(() =>
  preview.value.ramp?.samples.map((p) => (volume.value ? { ...p, value: percent(p.value) } : p)),
);
const ready = computed(() => {
  const r = preview.value.ramp;
  return !!preview.value.plan || (!!r && !r.unchanged && (!r.replaced || overwrite.value));
});
function apply() {
  if (!ready.value) return;
  const { ramp: automation, plan } = preview.value;
  if (plan) {
    const mode =
      tab.value === 'hold'
        ? holdMode.value
        : tab.value === 'pattern'
          ? pattern.value.mode
          : tidy.value.mode;
    emit('apply', plan, mode);
  } else if (automation) emit('apply', automation.chart, ramp.value.kind);
}
</script>
<template>
  <dialog
    ref="dialog"
    class="batch-dialog"
    :aria-label="tr('制谱工具箱')"
    @keydown.stop
    @cancel.prevent.stop="emit('close')"
    @click.self="emit('close')"
  >
    <form @submit.prevent="apply" novalidate>
      <div class="batch-title">
        <Icon name="sliders" />
        <strong>{{ tr('制谱工具箱') }}</strong>
        <span
          >{{ tr('已选') }} {{ selected.length
          }}<span> · 1/{{ 1920 / step }} · {{ tick }} Tick</span></span
        >
        <button type="button" :aria-label="tr('关闭工具箱')" @click="emit('close')">
          <Icon name="close" />
        </button>
      </div>
      <div class="batch-tabs" role="group" :aria-label="tr('工具类型')">
        <button
          v-for="item in tabs"
          :key="item.id"
          type="button"
          :aria-pressed="tab === item.id"
          @click="tab = item.id"
        >
          <Icon :name="item.icon" />{{ tr(item.name) }}
        </button>
      </div>
      <div class="batch-body">
        <div class="batch-controls">
          <template v-if="tab === 'hold'">
            <div class="segments">
              <button type="button" :aria-pressed="holdMode === 'join'" @click="holdMode = 'join'">
                {{ tr('依次连接') }}
              </button>
              <button
                type="button"
                :aria-pressed="holdMode === 'split'"
                @click="holdMode = 'split'"
              >
                {{ tr('按位置拆分') }}
              </button>
            </div>
            <template v-if="holdMode === 'split'">
              <label
                >{{ tr('拆分位置') }} (Tick)<input
                  type="number"
                  v-model.number="split"
                  min="0"
                  step="1"
              /></label>
              <div class="presets">
                <button type="button" @click="split = tick">{{ tr('播放线') }}</button>
                <button
                  v-if="selected.length"
                  type="button"
                  @click="split = Math.round((span.from + span.to) / 2)"
                >
                  {{ tr('选区中点') }}
                </button>
                <select
                  v-if="isHold && isHold.steps.length"
                  :aria-label="tr('选择中继点')"
                  @change="split = +($event.target as HTMLSelectElement).value"
                  :value="isHold.steps.some((p) => p.tick === split) ? split : ''"
                >
                  <option value="" disabled>{{ tr('选择中继点') }}</option>
                  <option
                    v-for="(p, i) in isHold.steps"
                    :key="i"
                    :value="p.tick"
                    :disabled="p.type === 'skip'"
                  >
                    #{{ i + 1 }} · {{ p.tick }}
                  </option>
                </select>
              </div>
              <p>
                {{
                  tr(
                    '可同时拆分多条长按。没有中继点时，按曲线取整到轨道，拆分处设为隐藏，不增加判定。',
                  )
                }}
              </p>
            </template>
            <template v-else>
              <p>{{ tr('按时间顺序连接所选长按，保留中继点和最后的尾键。空隙用直线连接。') }}</p>
              <p>{{ tr('引导线可单独连接。相接的两个端点需要对齐轨道和宽度。') }}</p>
            </template>
          </template>
          <template v-else-if="tab === 'ramp'">
            <div class="segments">
              <button type="button" :aria-pressed="!volume" @click="changeRamp('speed')">
                {{ tr('流速') }} ×
              </button>
              <button type="button" :aria-pressed="volume" @click="changeRamp('volume')">
                {{ tr('音效音量') }} %
              </button>
            </div>
            <div class="fields">
              <label
                >{{ tr('起点') }} (Tick)<input type="number" min="0" v-model.number="ramp.from"
              /></label>
              <label
                >{{ tr('终点') }} (Tick)<input type="number" min="1" v-model.number="ramp.to"
              /></label>
              <label
                >{{ tr('起始值') }} {{ volume ? '%' : '×'
                }}<input type="number" step="any" v-model.number="first"
              /></label>
              <label
                >{{ tr('结束值') }} {{ volume ? '%' : '×'
                }}<input type="number" step="any" v-model.number="last"
              /></label>
              <label
                >{{ tr('曲线')
                }}<select v-model="ramp.curve">
                  <option value="linear">{{ tr('线性') }}</option>
                  <option value="in">{{ tr('缓入') }}</option>
                  <option value="out">{{ tr('缓出') }}</option>
                  <option value="smooth">{{ tr('平滑') }}</option>
                </select></label
              >
              <label
                >{{ tr('段数') }} (1–512)<input
                  type="number"
                  v-model.number="ramp.segments"
                  min="1"
                  max="512"
              /></label>
            </div>
            <div class="presets">
              <button type="button" @click="changeRamp(ramp.kind, false)">
                {{ tr('相邻事件') }}
              </button>
              <button type="button" :disabled="span.from >= span.to" @click="changeRamp(ramp.kind)">
                {{ tr('选区范围') }}
              </button>
              <button
                type="button"
                @click="
                  ramp.from = tick;
                  ramp.to = tick + 1920;
                  ramp.segments = 1920 / step;
                "
              >
                {{ tr('从此处起 4 拍') }}
              </button>
            </div>
            <p>{{ tr('包含两端。末值持续到下一个同类事件。') }}</p>
          </template>
          <template v-else-if="tab === 'pattern'">
            <label
              >{{ tr('排键方式') }}
              <select v-model="pattern.mode">
                <option value="repeat">{{ tr('重复选区') }}</option>
                <option value="straight">{{ tr('直列') }}</option>
                <option value="alternate">{{ tr('左右交替') }}</option>
                <option value="stairs">{{ tr('阶梯') }}</option>
              </select>
            </label>
            <div class="fields">
              <template v-if="!repeating">
                <label
                  >{{ tr('音符类型')
                  }}<select v-model="pattern.kind">
                    <option value="tap">{{ tr('单点') }}</option>
                    <option value="flick">{{ tr('滑键') }}</option>
                    <option value="trace">{{ tr('描点') }}</option>
                  </select></label
                >
                <label
                  >{{ tr('起点') }} (Tick)<input
                    type="number"
                    min="0"
                    v-model.number="pattern.tick"
                /></label>
                <label
                  >{{ tr('起始轨道') }} (1–12)<input
                    type="number"
                    min="1"
                    max="12"
                    v-model.number="pattern.lane"
                /></label>
                <label
                  >{{ tr('宽度')
                  }}<input type="number" min="1" max="12" v-model.number="pattern.width"
                /></label>
              </template>
              <label
                >{{ repeating ? tr('复制次数') : tr('音符数量')
                }}<input type="number" min="1" max="256" v-model.number="pattern.count"
              /></label>
              <label
                >{{ tr('间隔') }} (Tick)<input
                  type="number"
                  min="1"
                  v-model.number="pattern.spacing"
              /></label>
              <label v-if="repeating || pattern.mode === 'stairs'"
                >{{ tr('每次位移') }} ({{ tr('轨') }})<input
                  type="number"
                  min="-11"
                  max="11"
                  v-model.number="pattern.laneStep"
              /></label>
              <label v-if="repeating" class="inline"
                ><input type="checkbox" v-model="pattern.alternateMirror" />{{
                  tr('交替镜像')
                }}</label
              >
              <label v-else class="inline"
                ><input type="checkbox" v-model="pattern.critical" />{{ tr('金键') }}</label
              >
            </div>
            <div class="presets">
              <button v-if="repeating" type="button" @click="pattern.spacing = repeatStep">
                {{ tr('接在选区后') }}
              </button>
              <button
                v-for="v in [...new Set([step, 480, 1920])]"
                :key="v"
                type="button"
                @click="pattern.spacing = v"
              >
                1/{{ 1920 / v }}
              </button>
            </div>
            <p>
              {{
                repeating
                  ? tr('保留原选区。间隔指每一组起点之间的距离。')
                  : tr('按当前吸附间隔排键，间隔可改。一次最多 256 个。')
              }}
            </p>
          </template>
          <template v-else>
            <label
              >{{ tr('整理方式') }}
              <select v-model="tidy.mode">
                <option value="packStart">{{ tr('等距排列 · 固定首组') }}</option>
                <option value="packEnd">{{ tr('等距排列 · 固定末组') }}</option>
                <option value="scale">{{ tr('时间缩放') }}</option>
                <option value="alignLeft">{{ tr('左边缘对齐到轨道') }}</option>
                <option value="alignRight">{{ tr('右边缘对齐到轨道') }}</option>
                <option value="quantize">{{ tr('吸附到当前网格') }}</option>
                <option value="filter">{{ tr('按类型筛选') }}</option>
                <option value="dedup">{{ tr('去除完全重复的音符') }}</option>
              </select>
            </label>
            <template v-if="tidy.mode === 'packStart' || tidy.mode === 'packEnd'">
              <label
                >{{ tr('间隔') }} (Tick)<input type="number" min="1" v-model.number="tidy.spacing"
              /></label>
              <p>{{ tr('同一时刻的音符按一组移动，长按的时长和形状不变。') }}</p>
            </template>
            <template v-else-if="tidy.mode === 'scale'">
              <label
                >{{ tr('时长比例') }} (%)<input
                  type="number"
                  min="1"
                  max="1600"
                  v-model.number="tidy.factor"
              /></label>
              <div class="presets">
                <button
                  v-for="v in [50, 75, 150, 200]"
                  :key="v"
                  type="button"
                  @click="tidy.factor = v"
                >
                  {{ v }}%
                </button>
              </div>
              <p>{{ tr('以首个音符为起点，连同长按节点一起缩放，不改变 BPM。') }}</p>
            </template>
            <template v-else-if="tidy.mode === 'alignLeft' || tidy.mode === 'alignRight'">
              <label
                >{{ tr('目标轨道') }} (1–12)<input
                  type="number"
                  min="1"
                  max="12"
                  v-model.number="tidy.lane"
              /></label>
              <p>{{ tr('按头键位置移动整条长按，不压缩路径。') }}</p>
            </template>
            <template v-else-if="tidy.mode === 'filter'">
              <label
                >{{ tr('音符类型')
                }}<select v-model="tidy.filter">
                  <option value="tap">{{ tr('单点') }}</option>
                  <option value="flick">{{ tr('滑键') }}</option>
                  <option value="hold">{{ tr('长按') }}</option>
                  <option value="guide">{{ tr('引导线') }}</option>
                  <option value="critical">{{ tr('金键') }}</option>
                  <option value="trace">{{ tr('描点') }}</option>
                </select></label
              >
              <p>
                {{
                  selected.length
                    ? tr('仅筛选当前选区，不修改谱面。')
                    : tr('从全谱筛选，不修改谱面。')
                }}
              </p>
            </template>
            <p v-else-if="tidy.mode === 'dedup'">
              {{ tr('只移除选区内所有属性完全相同的副本，保留第一份。') }}
            </p>
            <p v-else>{{ tr('按小节对齐所有选中节点。') }} 1/{{ 1920 / step }}</p>
          </template>
        </div>
        <div class="batch-review" aria-live="polite">
          <strong>{{ tr('结果预览') }}</strong>
          <div v-if="preview.error" class="problem"><Icon name="help" />{{ preview.error }}</div>
          <template v-else-if="preview.ramp">
            <BatchPreview :notes="[]" :samples="plot" :unit="volume ? '%' : '×'" />
            <p v-if="preview.ramp.unchanged">{{ tr('当前区间已符合设置。') }}</p>
            <label v-else-if="preview.ramp.replaced" class="inline warn">
              <input type="checkbox" v-model="overwrite" />
              {{ tr('允许替换区间内已有事件') }} ({{ preview.ramp.replaced }})
            </label>
          </template>
          <template v-else-if="preview.plan">
            <BatchPreview :notes="preview.plan.selected" />
            <p v-if="preview.plan.removed" class="warn">
              {{ tr('将移除重复音符') }} · {{ preview.plan.removed }}
            </p>
            <p v-else-if="preview.plan.selectionOnly">
              {{ tr('匹配') }} {{ preview.plan.selected.length }} / {{ preview.plan.before.length }}
            </p>
            <p v-else>
              {{ tr('全谱音符数') }} · {{ chart.notes.length }} →
              {{ preview.plan.chart.notes.length }}
            </p>
          </template>
        </div>
      </div>
      <div class="batch-foot">
        <span v-if="!preview.plan?.selectionOnly">{{ tr('可一次撤销') }}</span>
        <button type="button" @click="emit('close')">{{ tr('取消') }}</button>
        <button class="apply" type="submit" :disabled="!ready">
          <Icon name="check" />{{ preview.plan?.selectionOnly ? tr('选中匹配项') : tr('应用') }}
        </button>
      </div>
    </form>
  </dialog>
</template>
<style scoped>
dialog.batch-dialog {
  margin: auto;
  padding: 0;
  border: 1px solid #4b515e;
  background: #212329;
  color: #f0f3f8;
  box-shadow: 0 18px 64px #0008;
  border-radius: 10px;
  width: min(760px, calc(100% - 20px));
  max-width: none;
  max-height: none;
  overflow: hidden;
  font: inherit;
}
.batch-dialog::backdrop {
  background: #050609a8;
}
.batch-dialog form {
  display: flex;
  flex-direction: column;
  max-height: calc(100dvh - 26px - env(safe-area-inset-top) - env(safe-area-inset-bottom));
}
.batch-title,
.batch-foot {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 12px 18px;
}
.batch-title > svg {
  color: #77d8cf;
}
.batch-title strong {
  font-size: 16px;
}
.batch-title span,
.batch-foot span {
  color: #a3aaba;
  font-size: 12px;
  margin-right: auto;
}
.batch-title button {
  margin-left: auto;
}
.batch-tabs,
.segments {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 4px;
}
.batch-tabs {
  background: #1b1d23;
  border-block: 1px solid var(--edge);
  padding: 6px 14px;
}
.batch-dialog button {
  overflow-wrap: anywhere;
  min-height: 34px;
  color: #c3cbd8;
  white-space: normal;
  line-height: 1.3;
}
.batch-dialog button[aria-pressed='true'] {
  color: #ebfffc;
  background: #28545a;
  box-shadow: inset 0 0 0 1px #4d9696;
}
.batch-body {
  display: grid;
  grid-auto-rows: max-content;
  align-content: start;
  grid-template-columns: minmax(0, 1.08fr) minmax(0, 1fr);
  gap: 24px;
  padding: 20px;
  overflow: auto;
  overscroll-behavior: contain;
  align-items: start;
  min-height: min(306px, 40dvh);
}
.batch-controls,
.batch-review {
  display: grid;
  gap: 12px;
  min-width: 0;
}
.batch-controls {
  grid-template-columns: minmax(0, 1fr);
}
.batch-review {
  grid-template-columns: minmax(0, 1fr);
}
.segments,
.fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.segments button {
  background: #30333b;
}
.batch-body label {
  display: grid;
  min-width: 0;
  gap: 5px;
  font-size: 13px;
  color: #c1c8d4;
}
.batch-body :is(input[type='number'], select) {
  width: 100%;
  min-height: 36px;
  color: #f4f6ff;
  font-size: 14px;
}
.batch-body .presets {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.batch-body .presets select {
  flex: 1;
  min-width: 112px;
}
.batch-body .presets button {
  border: 1px solid var(--edge);
  background: #2a2e36;
  min-height: 30px;
  padding: 4px 10px;
  font-size: 12px;
}
.batch-body label.inline {
  display: flex;
  align-items: center;
  gap: 8px;
  align-self: end;
  cursor: pointer;
  min-height: 36px;
}
.batch-dialog .inline input[type='checkbox'] {
  appearance: auto;
  min-height: 0;
  width: 17px;
  height: 17px;
  flex: none;
  accent-color: var(--focus);
  padding: 0;
}
.batch-body p,
.problem {
  font-size: 13px;
  line-height: 1.6;
  margin: 0;
  color: #aeb5c3;
}
.batch-body .warn {
  color: #ffd79d;
}
.problem {
  display: flex;
  gap: 10px;
  color: #ffcf9e;
  background: #30292a;
  border: 1px solid #5a4540;
  border-radius: 6px;
  padding: 15px;
  overflow-wrap: anywhere;
}
.batch-foot {
  border-top: 1px solid var(--edge);
  justify-content: flex-end;
}
.batch-foot button {
  padding: 6px 17px;
}
.batch-foot .apply {
  color: #112625;
  background: #73dcd2;
  font-weight: 650;
}
.batch-foot button.apply:not(:disabled):hover {
  background: #a5efe6;
}
@media (max-width: 640px) {
  .batch-body {
    grid-template-columns: minmax(0, 1fr);
    padding: 14px;
    gap: 14px;
  }
  .batch-title,
  .batch-foot {
    padding: 8px 12px;
  }
  .batch-tabs {
    padding: 5px;
  }
  .batch-tabs button {
    padding: 5px 2px;
    min-height: 40px;
    font-size: 13px;
  }
  .batch-tabs svg,
  .batch-title > svg {
    display: none;
  }
  .batch-dialog .batch-body :is(input[type='number'], select) {
    min-height: 40px;
    font-size: 16px;
  }
  .batch-body .presets button,
  .segments button,
  .batch-foot button {
    min-height: 38px;
  }
  .batch-review {
    gap: 6px;
  }
}
.batch-controls .fields {
  align-items: end;
}
@media (max-width: 480px) {
  .batch-dialog:not(:lang(zh), :lang(ja), :lang(ko)) .batch-tabs {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .batch-dialog:not(:lang(zh), :lang(ja), :lang(ko)) .batch-foot {
    flex-wrap: wrap;
    gap: 6px;
  }
  .batch-dialog:not(:lang(zh), :lang(ja), :lang(ko)) .batch-foot span {
    flex: 1 1 76px;
    min-width: 0;
    line-height: 1.3;
    overflow-wrap: anywhere;
  }
  .batch-dialog:not(:lang(zh), :lang(ja), :lang(ko)) .batch-foot button {
    padding-inline: 10px;
    flex: none;
    max-width: 60%;
  }
}
@media (max-width: 360px) {
  .batch-foot button svg {
    display: none;
  }
  .batch-title span span {
    display: none;
  }
}
@media (max-height: 540px) {
  .batch-title,
  .batch-foot {
    padding: 5px 12px;
  }
  .batch-tabs {
    padding: 4px;
  }
  .batch-body {
    padding: 12px;
    gap: 14px;
  }
}
@media (max-height: 540px), (max-width: 640px) {
  .batch-body {
    min-height: 0;
  }
}
</style>
