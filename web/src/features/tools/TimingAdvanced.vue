<script setup lang="ts">
import { tr } from '../../i18n';

import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import UiSelect from '../../components/UiSelect.vue';
import { timecode } from './analysis';
import {
  chartPoints,
  gridClock,
  rhythmBridge,
  rhythmEvidence,
  rhythmFindings,
  rhythmMoves,
  rhythmPreset,
  rhythmSteps,
  type Attack,
  type Chart,
  type Mode,
} from './engine/timing';

const props = defineProps<{
  chart: Chart;
  attacks: Attack[];
  cursor: number;
  duration: number;
  playing: boolean;
}>();
const emit = defineEmits<{
  change: [chart: Chart];
  seek: [seconds: number];
  loop: [segment: { start: number; end: number; clicks: number[] }];
  pause: [];
}>();

const beat = 480,
  maxTick = 2147483647;
const clock = computed(() => gridClock(props.chart.bpms, props.chart.metadata.offset_ms));
function atCursor() {
  return Math.max(0, Math.round(clock.value.tick(props.cursor) / beat) * beat);
}
function inAudio(time: number) {
  return time >= 0 && time < props.duration;
}
function stamp(tick: number) {
  const time = clock.value.seconds(tick);
  return (time < 0 ? '−' : '') + timecode(Math.abs(time), true);
}

// Keep the parent's unmodified objects for undo; discard them when a new analysis
// or chart arrives. Only the affected tempo events or single starts are copied.
const history = shallowRef<Chart[]>([]);
let pending: Chart | undefined;
const status = ref('');
function replace(next: Chart, message: string) {
  emit('pause');
  pending = next;
  status.value = message;
  emit('change', next);
}
function commit(next: Chart, message: string) {
  history.value = [...history.value.slice(-9), props.chart];
  replace(next, message);
}
function undo() {
  const previous = history.value.at(-1);
  if (!previous) return;
  history.value = history.value.slice(0, -1);
  replace(previous, tr('已撤销上一步修改。'));
}

const tempoKey = ref('0'),
  tempoTick = ref(0),
  bpm = ref(120);
const tempos = computed(() =>
  Object.fromEntries(
    props.chart.bpms.map((e) => [
      e.tick,
      stamp(e.tick) + ' · ' + Number(e.bpm.toFixed(4)) + ' BPM',
    ]),
  ),
);
function editTempo(key: string) {
  const row = props.chart.bpms.find((e) => String(e.tick) === key) ?? props.chart.bpms[0];
  tempoKey.value = String(row.tick);
  tempoTick.value = row.tick;
  bpm.value = row.bpm;
}
function newTempo() {
  const tick = atCursor();
  const current = props.chart.bpms.filter((e) => e.tick <= tick).at(-1)!;
  if (current.tick === tick) {
    editTempo(String(tick));
    status.value = tr('这里已有变速点，已选中。');
    return;
  }
  tempoKey.value = '';
  tempoTick.value = tick;
  bpm.value = current.bpm;
  status.value = '';
}
const tempoError = computed(() => {
  if (
    !Number.isInteger(tempoTick.value) ||
    tempoTick.value < (tempoKey.value === '0' ? 0 : 1) ||
    tempoTick.value > maxTick
  )
    return tr('请输入有效的整数 Tick。');
  if (props.chart.bpms.some((e) => e.tick === tempoTick.value && String(e.tick) !== tempoKey.value))
    return tr('此位置已有变速点。');
  if (!Number.isFinite(bpm.value) || bpm.value < 20 || bpm.value > 1000)
    return tr('BPM 范围为 20～1000。');
  return '';
});
function saveTempo(remove = false) {
  if (remove ? !tempoKey.value || tempoKey.value === '0' : tempoError.value) return;
  const bpms = props.chart.bpms.filter((e) => String(e.tick) !== tempoKey.value);
  if (!remove) bpms.push({ tick: tempoTick.value, bpm: bpm.value });
  bpms.sort((a, b) => a.tick - b.tick);
  tempoKey.value = remove ? '0' : String(tempoTick.value);
  commit({ ...props.chart, bpms }, remove ? tr('已删除变速点。') : tr('已保存变速点。'));
}
watch(
  () => props.chart,
  (next) => {
    if (next !== pending) {
      history.value = [];
      status.value = '';
      tempoKey.value = '0';
    }
    pending = undefined;
    editTempo(tempoKey.value);
  },
  { immediate: true },
);

const modes: Record<Mode, string> = {
  get swing() {
    return tr('长短拍');
  },
  get shift() {
    return tr('整段错位');
  },
  get gaps() {
    return tr('空拍与反拍');
  },
};
const mode = ref<Mode>('swing'),
  tick = ref(atCursor());
const cycle = ref(beat),
  split = ref(320),
  shift = ref(0);
const div = ref(4),
  mask = ref(rhythmPreset('off', 4));
const findings = computed(() =>
  rhythmFindings(rhythmEvidence(clock.value, props.attacks, chartPoints(props.chart)), clock.value),
);
const candidates = computed(() => findings.value[mode.value]);
const picked = ref('');
const currentCandidate = computed(() => {
  const item = candidates.value[Number(picked.value)];
  if (!item || item.tick !== tick.value) return '';
  if (item.cycle && (cycle.value !== item.cycle || split.value !== item.split)) return '';
  if (item.mask && (div.value !== 4 || !item.mask.every((v, i) => v === mask.value[i]))) return '';
  if (item.ms !== undefined && shift.value !== item.ms) return '';
  return picked.value;
});
const options = computed(() =>
  Object.fromEntries(
    candidates.value.map((c, i) => {
      const label =
        c.ms !== undefined
          ? c.ms + ' ms'
          : c.kind
            ? tr(c.kind)
            : c.split + ' / ' + c.cycle + ' Tick';
      return [i, stamp(c.tick) + ' · ' + label];
    }),
  ),
);
function chooseCandidate(key: string) {
  const item = candidates.value[Number(key)];
  if (!item) return;
  picked.value = key;
  tick.value = item.tick;
  if (item.cycle && item.split) {
    cycle.value = item.cycle;
    split.value = item.split;
  }
  if (item.mask) {
    div.value = 4;
    mask.value = [...item.mask];
  }
  if (item.ms !== undefined) shift.value = item.ms;
  emit('pause');
  emit('seek', Math.max(0, clock.value.seconds(item.tick)));
}
function setTick() {
  tick.value = Math.max(mode.value === 'shift' ? beat : 0, atCursor());
}
function setShift(beats: number) {
  const time = clock.value.seconds(tick.value + beat) - clock.value.seconds(tick.value);
  shift.value = Number((time * 1000 * beats).toFixed(3));
}
watch(mode, (value) => {
  picked.value = '';
  if (value === 'shift' && !tick.value) tick.value = beat;
});
function setCycle(value: string) {
  split.value = Math.round((split.value * Number(value)) / cycle.value);
  cycle.value = Number(value);
}
const presets = computed<Record<string, string>>(() => ({
  get off() {
    return tr('反拍');
  },
  ...(div.value === 4
    ? {
        get sync() {
          return tr('切分');
        },
        get one() {
          return tr('空一格');
        },
        get two() {
          return tr('空两格');
        },
      }
    : {}),
  get all() {
    return tr('全选');
  },
  get none() {
    return tr('清空');
  },
}));
const selectedPreset = computed(
  () =>
    Object.keys(presets.value).find((key) =>
      rhythmPreset(key, div.value).every((v, i) => mask.value[i] === v),
    ) ?? '',
);
function preset(name: string) {
  mask.value = rhythmPreset(name, div.value);
}
function setDiv(value: string) {
  div.value = Number(value);
  preset('off');
}

const plan = computed(() => {
  const start = tick.value,
    original = clock.value,
    shifting = mode.value === 'shift';
  if (!Number.isInteger(start) || start < (shifting ? 1 : 0) || start > maxTick - 4 * beat)
    return { error: shifting ? tr('请在第 0 Tick 之后选择起点。') : tr('请输入有效的起始 Tick。') };
  try {
    if (shifting && !Number.isFinite(shift.value))
      return {
        get error() {
          return tr('请输入位移毫秒数。');
        },
      };
    const bridge =
      shifting && shift.value !== 0
        ? rhythmBridge(props.chart.bpms, props.chart.metadata.offset_ms, start, shift.value)
        : undefined;
    const adjusted = bridge?.clock ?? original;
    const first = shifting ? Math.max(0, start - 2 * beat) : start;
    const last = start + beat * (shifting ? 3 : 4);
    const from = Math.max(0, Math.min(original.seconds(first), adjusted.seconds(first)));
    const to = Math.min(props.duration, Math.max(original.seconds(last), adjusted.seconds(last)));
    if (to - from < 0.04 || (bridge && !inAudio(adjusted.seconds(start))))
      return {
        get error() {
          return tr('选段超出音频，请重新选择起点。');
        },
      };
    const steps = shifting
      ? Array.from({ length: 5 }, (_, i) => ({
          tick: start + (i - 2) * beat,
          active: true,
        })).filter((e) => e.tick >= 0)
      : rhythmSteps(start, mode.value, {
          cycle: cycle.value,
          split: split.value,
          div: div.value,
          mask: mask.value,
        });
    const clicks = steps
      .filter((e) => e.active)
      .map((e) => adjusted.seconds(e.tick))
      .filter(inAudio);
    const straight =
      mode.value === 'swing'
        ? rhythmSteps(start, 'swing', {
            cycle: cycle.value,
            split: cycle.value / 2,
            div: div.value,
            mask: mask.value,
          })
        : steps;
    const before = straight.map((e) => original.seconds(e.tick)).filter(inAudio);
    const { moves, blocked } = shifting
      ? { moves: [], blocked: 0 }
      : rhythmMoves(
          props.chart,
          original,
          mode.value,
          steps.filter((e) => inAudio(original.seconds(e.tick))),
        );
    const hint = shifting
      ? bridge
        ? tr('从此处起，后续拍线') +
          (shift.value < 0 ? tr('提前') + ' ' : tr('延后') + ' ') +
          Math.abs(shift.value) +
          ' ms。'
        : tr('正值延后，负值提前。曲目总偏移不变。')
      : !props.chart.notes.length
        ? tr('可试听节奏；导入带音符的谱面后才能移动落点。')
        : moves.length
          ? tr('将移动') + ' ' + moves.length + ' ' + tr('组落点。长条和引导线保持原位。')
          : tr('当前选段暂无可移动的落点。');
    return {
      from,
      to,
      clicks,
      before,
      bridge,
      moves,
      hint: hint + (blocked ? ' ' + tr('已跳过') + ' ' + blocked + ' ' + tr('组冲突。') : ''),
    };
  } catch (error) {
    return { error: error instanceof Error ? tr(error.message) : tr('当前节奏不可用。') };
  }
});
const looping = ref<'before' | 'after'>();
function listen(which: 'before' | 'after') {
  const p = plan.value;
  if ('error' in p) return;
  if (looping.value === which && props.playing) {
    stopLoop();
    return;
  }
  looping.value = which;
  emit('loop', { start: p.from, end: p.to, clicks: which === 'before' ? p.before : p.clicks });
}
function stopLoop() {
  if (looping.value) emit('pause');
  looping.value = undefined;
}
watch(
  () => props.playing,
  (v) => {
    if (!v) looping.value = undefined;
  },
);
watch(plan, stopLoop);
onBeforeUnmount(stopLoop);

function apply() {
  const p = plan.value;
  if ('error' in p) return;
  if (p.bridge) {
    commit({ ...props.chart, bpms: p.bridge.bpms }, tr('已调整后续拍线。'));
    shift.value = 0;
  } else if (p.moves.length) {
    const destinations = new Map(
      p.moves.flatMap((m) => m.notes.map((note) => [note, m.to] as const)),
    );
    const notes = props.chart.notes
      .map((note) => {
        const target = destinations.get(note);
        return target === undefined ? note : { ...note, tick: target };
      })
      .sort((a, b) => a.tick - b.tick);
    commit({ ...props.chart, notes }, tr('已调整') + ' ' + p.moves.length + ' ' + tr('组落点。'));
  }
}
</script>
<template>
  <div class="timing-advanced">
    <div class="workbench">
      <section class="tempo">
        <div class="row spread">
          <h3>{{ tr('变速点 ·') }} {{ chart.bpms.length }}</h3>
          <UiButton class="btn btn-sm btn-ghost" size="sm" @click="newTempo">
            <AppIcon name="plus" :size="16" />{{ tr('从游标新增') }}
          </UiButton>
        </div>
        <UiSelect
          :model-value="tempoKey"
          :options="tempos"
          :label="tr('选择变速点')"
          :placeholder="tr('新增变速点')"
          @change="editTempo"
        />
        <div class="pair">
          <label
            >{{ tr('位置（Tick）')
            }}<input
              class="input"
              type="number"
              v-model.number="tempoTick"
              min="0"
              :max="maxTick"
              :disabled="tempoKey === '0'"
          /></label>
          <label
            >BPM<input
              class="input"
              type="number"
              v-model.number="bpm"
              min="20"
              max="1000"
              step="any"
          /></label>
        </div>
        <small :class="{ problem: tempoError }">{{
          tempoError || tr('每拍 480 Tick，起始变速点的位置固定为 0。')
        }}</small>
        <div class="row">
          <UiButton class="btn btn-outline" @click="saveTempo()" :disabled="!!tempoError">{{
            tr('保存变速')
          }}</UiButton>
          <UiButton
            class="btn btn-ghost"
            destructive
            :disabled="!tempoKey || tempoKey === '0'"
            @click="saveTempo(true)"
            >{{ tr('删除') }}</UiButton
          >
        </div>
      </section>
      <section class="jump">
        <div class="row" role="group" :aria-label="tr('跳拍模式')">
          <UiButton
            v-for="(label, key) in modes"
            :key="key"
            class="btn btn-sm"
            size="sm"
            :class="key === mode ? 'btn-primary' : 'btn-ghost'"
            :aria-pressed="key === mode"
            @click="mode = key"
            >{{ label }}</UiButton
          >
        </div>
        <div class="row">
          <label class="tick-field"
            >{{ tr('起始 Tick') }}
            <input
              class="input"
              type="number"
              v-model.number="tick"
              :min="mode === 'shift' ? 1 : 0"
              :max="maxTick - 4 * beat"
            />
          </label>
          <UiButton class="btn btn-ghost" size="md" @click="setTick">{{ tr('取游标') }}</UiButton>
          <div class="picks">
            <UiSelect
              :key="mode + candidates.length"
              :model-value="currentCandidate"
              :options="options"
              :label="tr('自动识别的跳拍候选')"
              :disabled="!candidates.length"
              :placeholder="
                candidates.length
                  ? tr('自动候选 ·') + ' ' + candidates.length
                  : tr('暂无候选，可手动设置')
              "
              @change="chooseCandidate"
            />
          </div>
        </div>
        <template v-if="mode === 'swing'">
          <div class="row">
            <UiSelect
              :model-value="String(cycle)"
              :options="{ '480': tr('每拍一组'), '240': tr('半拍一组') }"
              :label="tr('长短拍周期')"
              @change="setCycle"
            />
            <UiButton
              v-for="ratio in [2, 3]"
              :key="ratio"
              size="sm"
              class="btn btn-sm"
              @click="split = (cycle * ratio) / (ratio + 1)"
              >{{ ratio }}∶1</UiButton
            >
            <UiButton size="sm" class="btn btn-sm" @click="split = cycle - split">{{
              tr('反转')
            }}</UiButton>
          </div>
          <label class="row">
            <input
              type="range"
              :min="Math.ceil(cycle * 0.16)"
              :max="Math.floor(cycle * 0.84)"
              v-model.number="split"
              :aria-label="tr('第一段长度（Tick）')"
            />
            <span>{{ split }} + {{ cycle - split }} Tick</span>
          </label>
        </template>
        <template v-else-if="mode === 'shift'">
          <label class="tick-field"
            >{{ tr('位移（ms）')
            }}<input type="number" class="input" step="any" v-model.number="shift"
          /></label>
          <div class="row">
            <UiButton
              v-for="amount in [-1, -0.5, 0.5, 1]"
              :key="amount"
              size="sm"
              class="btn btn-sm"
              @click="setShift(amount)"
            >
              {{ amount < 0 ? tr('提前') : tr('延后')
              }}{{ Math.abs(amount) === 1 ? tr('一拍') : tr('半拍') }}
            </UiButton>
          </div>
        </template>
        <template v-else>
          <div class="row">
            <UiSelect
              :label="tr('音符细分')"
              :model-value="String(div)"
              :options="{
                '2': tr('8 分'),
                '3': tr('12 分'),
                '4': tr('16 分'),
                '6': tr('24 分'),
                '8': tr('32 分'),
              }"
              @change="setDiv"
            />
            <UiSelect
              :label="tr('节奏预设')"
              :model-value="selectedPreset"
              :placeholder="tr('选择预设')"
              :options="presets"
              @change="preset"
            />
          </div>
          <div
            class="pads"
            :style="{ '--div': div }"
            role="group"
            :aria-label="tr('点击格子切换落点和空拍')"
          >
            <button
              type="button"
              v-for="(enabled, i) in mask"
              :key="i"
              :aria-pressed="enabled"
              :aria-label="
                tr('第') +
                ' ' +
                (Math.floor(i / div) + 1) +
                ' ' +
                tr('拍第') +
                ' ' +
                ((i % div) + 1) +
                ' ' +
                tr('格')
              "
              @click="mask[i] = !enabled"
            >
              {{ i % div === 0 ? Math.floor(i / div) + 1 : '' }}
            </button>
          </div>
          <small>{{ tr('点击切换落点。只吸附 18 毫秒内的音符，不增删音符。') }}</small>
        </template>
        <small v-if="'error' in plan" class="problem">{{ plan.error }}</small>
        <small v-else
          >{{ timecode(plan.from, true) }} – {{ timecode(plan.to, true) }} · {{ plan.hint }}</small
        >
        <div class="row">
          <UiButton
            v-for="key in ['before', 'after'] as const"
            :key="key"
            size="md"
            class="btn btn-outline"
            :disabled="'error' in plan"
            :aria-pressed="playing && looping === key"
            @click="listen(key)"
          >
            <AppIcon :name="playing && looping === key ? 'pause' : 'play'" :size="16" />
            {{
              playing && looping === key
                ? tr('停止循环')
                : key === 'before'
                  ? tr('试听原拍')
                  : tr('循环试听')
            }}
          </UiButton>
          <UiButton
            class="btn btn-primary"
            :disabled="'error' in plan || (!plan.bridge && !plan.moves.length)"
            @click="apply"
            >{{ tr('确认应用') }}</UiButton
          >
        </div>
      </section>
    </div>
    <div class="row spread feedback">
      <span role="status">{{ status }}</span>
      <UiButton size="sm" class="btn btn-sm btn-ghost" :disabled="!history.length" @click="undo">{{
        tr('撤销上一步')
      }}</UiButton>
    </div>
  </div>
</template>
<style scoped>
.timing-advanced {
  container-type: inline-size;
  font-variant-numeric: tabular-nums;
  font-size: 0.875rem;
}
.workbench {
  display: grid;
  grid-template-columns: minmax(250px, 0.8fr) minmax(0, 1.6fr);
  gap: 24px;
  padding-block: 12px;
}
section {
  display: grid;
  gap: 12px;
  min-width: 0;
  align-content: start;
  grid-template-columns: minmax(0, 1fr);
}
.jump {
  border-inline-start: 1px solid var(--surface-border);
  padding-inline-start: 24px;
}
.row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.spread {
  justify-content: space-between;
}
.row :is(.btn, .ui-action) {
  max-width: 100%;
}
.pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.pair label {
  display: grid;
  min-width: 0;
  gap: 6px;
}
.tick-field {
  display: flex;
  gap: 8px;
  align-items: center;
}
.input,
.tempo :is(.select, .ui-select),
.picks :is(.select, .ui-select) {
  min-width: 0;
  width: 100%;
}
.tick-field input {
  width: 108px;
}
.row > :is(.select, .ui-select) {
  width: auto;
}
.picks {
  flex: 1 1 186px;
  min-width: 0;
}
input[type='range'] {
  flex: 1 1 112px;
  min-width: 0;
  accent-color: var(--color-primary);
  min-height: 36px;
}
.pads {
  display: grid;
  grid-template-columns: repeat(var(--div), minmax(0, 1fr));
  gap: 4px;
}
.pads button {
  min-height: 34px;
  background: color-mix(in srgb, var(--color-base-content) 8%, transparent);
  border-radius: 7px;
  transition:
    background var(--motion-fast),
    transform var(--motion-fast);
}
.pads [aria-pressed='true'] {
  background: var(--color-primary);
  color: var(--color-primary-content);
}
.pads button:active {
  transform: scale(0.94);
}
small,
.feedback {
  font-size: 0.8125rem;
  color: color-mix(in srgb, var(--color-base-content) 75%, transparent);
  line-height: 1.6;
}
.problem {
  color: var(--color-error);
}
.feedback {
  border-top: 1px solid var(--surface-border);
  padding-block: 8px;
}
@container (width < 750px) {
  .workbench {
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
  }
  .jump {
    border-inline-start: 0;
    padding-inline-start: 0;
    border-top: 1px solid var(--surface-border);
    padding-top: 16px;
  }
}
@container (width < 520px) {
  .row {
    gap: 6px;
  }
  .btn {
    padding-inline: 10px;
  }
  .btn-sm {
    padding-inline: 8px;
  }
  .pads button {
    min-height: 42px;
  }
  input.input {
    font-size: 1rem;
  }
}
</style>
