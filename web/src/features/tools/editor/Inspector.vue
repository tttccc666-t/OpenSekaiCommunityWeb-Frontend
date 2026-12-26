<script setup lang="ts">
import { tr } from '../../../i18n';

// SPDX-License-Identifier: AGPL-3.0-only
import { computed, ref, watch } from 'vue';
import HoldControls from './HoldControls.vue';
import { events, eventLabel, eventLabels, eventColors } from './events';
import type { EventTool } from './model';
import EditorIcon from './EditorIcon.vue';
import { updateNote, type EditorChart, type Note, type Point } from './model';

const props = defineProps<{
  chart: EditorChart;
  selected: Note[];
  tick: number;
  name: string;
  expanded: boolean;
}>();
const timelineEvents = computed(() => events(props.chart));
const showEvents = ref(false);
const noteSection = ref<HTMLDetailsElement>();
watch(
  [() => props.selected[0]?.id, () => props.expanded],
  ([id]) => {
    const panel = noteSection.value;
    if (!panel) return;
    if (id) {
      panel.open = true;
      panel.scrollIntoView({ block: 'start' });
    } else panel.closest('.pulse-pane')?.scrollTo({ top: 0 });
  },
  { flush: 'post' },
);
const emit = defineEmits<{
  event: [kind: EventTool, at: number];
  locate: [tick: number];
  change: [chart: EditorChart];
  modify: [update: (note: Note) => Note];
  music: [];
  copy: [];
  split: [index: number];
  join: [];
  mirror: [];
  remove: [];
  error: [message: string];
}>();

const single = computed(() => (props.selected.length === 1 ? props.selected[0] : null));
const hold = computed(() => (single.value?.type === 'hold' ? single.value : null));
const critical = computed(() => props.selected.every((note) => note.critical));
const mixed = computed(() => !critical.value && props.selected.some((note) => note.critical));
const width = computed(() => {
  const first = props.selected[0]?.width;
  return props.selected.every((n) => n.width === first) ? first : undefined;
});
const canWiden = computed(() => props.selected.some((n) => n.lane + n.width < 12));
const canNarrow = computed(() => props.selected.some((n) => n.width > 1));
const direction = computed(() => hold.value?.end.flick ?? single.value?.flick);
const tempo = computed(() => {
  let bpm = props.chart.bpms[0].bpm;
  for (const row of props.chart.bpms) {
    if (row.tick > props.tick) break;
    bpm = row.bpm;
  }
  return bpm;
});
const changes = computed(() => props.chart.bpms.slice(1));
const tempoOpen = ref(false);

// Match the desktop editor's ScoreStats.cpp: totals count every stored node,
// while combo excludes guides and hidden nodes and adds each internal half beat.
const stats = computed(() => {
  const counts = { 单点: 0, 滑键: 0, 长按: 0, 中间点: 0, 描点: 0, 音符总数: 0, 连击: 0 };
  function count(point: Point) {
    counts.音符总数++;
    if (point.flick !== 'none') counts.滑键++;
    if (point.friction) counts.描点++;
  }
  for (const note of props.chart.notes) {
    count(note);
    if (note.type !== 'hold') {
      if (note.flick === 'none' && !note.friction) counts.单点++;
      counts.连击++;
      continue;
    }
    counts.长按++;
    count(note.end);
    counts.中间点 += note.steps.length;
    const guide = note.start_type === 'guide' || note.end.type === 'guide';
    for (const step of note.steps) {
      count(step);
      if (!guide && step.type !== 'hidden') counts.连击++;
    }
    if (guide) continue;
    if (note.start_type === 'normal') counts.连击++;
    if (note.end.type === 'normal') counts.连击++;
    counts.连击 += Math.floor((note.end.tick - 1) / 240) - Math.floor(note.tick / 240);
  }
  return counts;
});

function commitInput(event: KeyboardEvent) {
  if (!event.isComposing && event.target instanceof HTMLInputElement) event.target.blur();
}

// The document may reject a change (e.g. a collision). Reset the native input
// first, so only the committed document can leave a new value on screen.
function numeric(event: Event, previous: number, apply: (value: number) => void) {
  const input = event.target as HTMLInputElement;
  const value = input.valueAsNumber;
  const valid = Number.isFinite(value) && input.validity.valid;
  input.value = String(previous);
  if (!valid) {
    emit('error', tr('请输入范围内的有效数值。'));
    return;
  }
  if (value !== previous) apply(value);
}

function metadata(patch: Partial<EditorChart['metadata']>) {
  emit('change', { ...props.chart, metadata: { ...props.chart.metadata, ...patch } });
}

function setTempo(at: number, bpm?: number) {
  if (!at && bpm === undefined) return;
  const bpms = props.chart.bpms.filter((row) => row.tick !== at);
  if (bpm !== undefined) bpms.push({ tick: at, bpm });
  emit('change', { ...props.chart, bpms: bpms.sort((a, b) => a.tick - b.tick) });
}

function modify(patch: Partial<Point>) {
  emit('modify', (note) => updateNote(note, patch));
}

function selectLane(event: Event) {
  if (!single.value) return;
  const select = event.target as HTMLSelectElement;
  const lane = Number(select.value);
  select.value = String(single.value.lane);
  modify({ lane });
}

function adjustWidth(delta: number) {
  emit('modify', (note) => updateNote(note, { width: note.width + delta }));
}

function endPoint(patch: Partial<Point>) {
  emit('modify', (note) =>
    note.type === 'hold' ? { ...note, end: { ...note.end, ...patch } } : note,
  );
}
</script>

<template>
  <div class="inspector" @keydown.enter="commitInput" @keydown.space.stop>
    <!-- Playhead changes must not reset text while a field is being edited. -->
    <details open v-memo="[chart.metadata, chart.bpms]">
      <summary><EditorIcon name="play" />{{ tr('谱面信息') }}</summary>
      <section>
        <label
          v-for="(label, key) in { title: '曲名', designer: '谱师', artist: '曲师' }"
          :key="key"
        >
          {{ label }}
          <input
            :value="chart.metadata[key]"
            type="text"
            :placeholder="key === 'title' ? tr('未命名') : tr('未填写')"
            @change="metadata({ [key]: ($event.target as HTMLInputElement).value })"
          />
        </label>
        <label
          >{{ tr('乐曲 ID') }}
          <input
            type="number"
            min="-2147483648"
            max="2147483647"
            step="1"
            :value="chart.metadata.music_id"
            @change="
              numeric($event, chart.metadata.music_id, (value) => metadata({ music_id: value }))
            "
          />
        </label>
        <label
          >BPM
          <input
            :value="chart.bpms[0].bpm"
            type="number"
            min="0.001"
            step="any"
            @change="numeric($event, chart.bpms[0].bpm, (value) => setTempo(0, value))"
          />
        </label>
      </section>
    </details>
    <details open v-memo="[name, chart.metadata.offset_ms]">
      <summary><EditorIcon name="play" />{{ tr('音频') }}</summary>
      <section>
        <div class="row">
          <span>{{ tr('音乐文件') }}</span>
          <button
            class="file"
            :title="name || tr('导入音频')"
            :aria-label="tr('选择音乐文件')"
            type="button"
            @click="emit('music')"
          >
            <span>{{ name || tr('导入音频') }}</span>
            <EditorIcon name="folder" />
          </button>
        </div>
        <label
          >{{ tr('偏移 (ms)') }}
          <input
            :value="chart.metadata.offset_ms"
            type="number"
            step="any"
            @change="
              numeric($event, chart.metadata.offset_ms, (value) => metadata({ offset_ms: value }))
            "
          />
        </label>
      </section>
    </details>
    <details @toggle="tempoOpen = ($event.target as HTMLDetailsElement).open">
      <summary>
        <EditorIcon name="play" />{{ tr('变速点') }}
        <small v-if="changes.length">{{ changes.length }}</small>
      </summary>
      <div v-if="tempoOpen" class="tempo">
        <div class="tempo-row">
          <span>Tick {{ tick }}</span>
          <button
            type="button"
            :disabled="chart.bpms.some((row) => row.tick === tick)"
            @click="setTempo(tick, tempo)"
          >
            <EditorIcon name="plus" />{{ tr('添加变速点') }}
          </button>
        </div>
        <p v-if="!tick">{{ tr('移动播放头，在新的位置添加变速点。') }}</p>
        <div v-if="changes.length" v-memo="[chart.bpms]" class="events">
          <div v-for="row in changes" :key="row.tick" class="tempo-row">
            <label>
              <span>Tick {{ row.tick }}</span>
              <input
                :value="row.bpm"
                type="number"
                min="0.001"
                step="any"
                :aria-label="'Tick ' + row.tick + ' ' + tr('的 BPM')"
                @change="numeric($event, row.bpm, (value) => setTempo(row.tick, value))"
              />
            </label>
            <button
              type="button"
              :aria-label="tr('删除 Tick') + ' ' + row.tick + ' ' + tr('的变速点')"
              :title="tr('删除变速点')"
              @click="setTempo(row.tick)"
            >
              <EditorIcon name="delete" />
            </button>
          </div>
        </div>
      </div>
    </details>

    <details @toggle="showEvents = ($event.target as HTMLDetailsElement).open">
      <summary>
        <EditorIcon name="play" />{{ tr('时间轴事件') }} <small>{{ timelineEvents.length }}</small>
      </summary>
      <section v-if="showEvents">
        <div class="event-tools">
          <button
            v-for="(label, k) in eventLabels"
            :key="k"
            :title="tr('在播放线添加') + label"
            @click="emit('event', k, tick)"
          >
            <EditorIcon :name="k" :style="{ color: eventColors[k] }" />{{
              k === 'volume' ? tr('音量') : label
            }}
          </button>
        </div>
        <div v-memo="[timelineEvents]" class="events">
          <div class="tempo-row" v-for="p in timelineEvents" :key="p.kind + p.tick">
            <button
              :aria-label="tr('定位') + eventLabels[p.kind] + ' ' + p.tick"
              @click="emit('locate', p.tick)"
            >
              <EditorIcon name="snap" />{{ p.tick }}
            </button>
            <button
              :aria-label="tr('编辑') + eventLabels[p.kind] + ' ' + p.tick"
              @click="emit('event', p.kind, p.tick)"
            >
              <EditorIcon :name="p.kind" :style="{ color: eventColors[p.kind] }" />{{
                eventLabel(p)
              }}
            </button>
          </div>
        </div>
      </section>
    </details>
    <details ref="noteSection" class="note-section" open v-memo="[selected, hold ? tick : 0]">
      <summary>
        <EditorIcon name="play" />{{ tr('音符属性') }}
        <small v-if="selected.length > 1"
          >{{ tr('已选') }} {{ selected.length }} {{ tr('个') }}</small
        >
      </summary>
      <section>
        <p v-if="!selected.length">{{ tr('用选择工具点选音符，即可调整位置、轨道和宽度。') }}</p>
        <template v-else>
          <template v-if="single">
            <label
              >{{ tr('位置 (tick)') }}
              <input
                :value="single.tick"
                type="number"
                min="0"
                step="1"
                @change="numeric($event, single.tick, (tick) => modify({ tick }))"
              />
            </label>
            <label
              >{{ tr('轨道') }}
              <select :value="single.lane" @change="selectLane">
                <option v-for="lane in 13 - single.width" :key="lane" :value="lane - 1">
                  {{ single.width === 1 ? lane : lane + ' – ' + (lane + single.width - 1) }}
                </option>
              </select>
            </label>
          </template>
          <div class="row">
            <span>{{ tr('宽度') }}</span>
            <div class="stepper">
              <button
                type="button"
                :disabled="!canNarrow"
                :aria-label="tr('缩小键宽')"
                @click="adjustWidth(-1)"
              >
                <EditorIcon name="minus" />
              </button>
              <output :aria-label="tr('宽度')">{{ width ?? tr('混合') }}</output>
              <button
                type="button"
                :disabled="!canWiden"
                :aria-label="tr('增大键宽')"
                @click="adjustWidth(1)"
              >
                <EditorIcon name="plus" />
              </button>
            </div>
          </div>
          <div class="row">
            <span>{{ tr('金键') }}</span>
            <button
              type="button"
              class="critical"
              :aria-label="tr('金键')"
              :aria-pressed="mixed ? 'mixed' : critical"
              @click="modify({ critical: !critical })"
            ></button>
          </div>
          <label v-if="single"
            >{{ tr('音符流速')
            }}<input
              type="number"
              min="-1000"
              max="1000"
              step=".01"
              :value="single.speed"
              @change="numeric($event, single.speed, (speed) => modify({ speed }))"
          /></label>
          <div v-if="single && (!hold || hold.start_type === 'normal')" class="row">
            <span>{{ hold ? tr('起点描点') : tr('描点') }}</span>
            <button :aria-pressed="single.friction" @click="modify({ friction: !single.friction })">
              <EditorIcon name="trace" />{{ single.friction ? tr('开启') : tr('关闭') }}
            </button>
          </div>
          <template v-if="hold">
            <label
              >{{ tr('缓动') }}
              <select
                :value="hold.ease"
                @change="
                  modify({ ease: ($event.target as HTMLSelectElement).value as Point['ease'] })
                "
              >
                <option value="linear">{{ tr('线性') }}</option>
                <option value="in">{{ tr('缓入') }}</option>
                <option value="out">{{ tr('缓出') }}</option>
              </select>
            </label>
            <label
              >{{ tr('尾部 (tick)') }}
              <input
                :value="hold.end.tick"
                type="number"
                :min="Math.max(hold.tick + 1, hold.steps.at(-1)?.tick ?? 0)"
                step="1"
                @change="numeric($event, hold.end.tick, (tick) => endPoint({ tick }))"
              />
            </label>
            <label
              >{{ tr('尾部轨道') }}
              <input
                :value="hold.end.lane + 1"
                type="number"
                min="1"
                :max="13 - hold.end.width"
                step="1"
                @change="numeric($event, hold.end.lane + 1, (lane) => endPoint({ lane: lane - 1 }))"
              />
            </label>
            <label
              >{{ tr('尾部宽度') }}
              <input
                :value="hold.end.width"
                type="number"
                min="1"
                :max="12 - hold.end.lane"
                step="1"
                @change="numeric($event, hold.end.width, (width) => endPoint({ width }))"
              />
            </label>
          </template>
          <HoldControls
            v-if="hold"
            :hold
            :tick
            @split="emit('split', $event)"
            @modify="emit('modify', $event)"
            @locate="emit('locate', $event)"
          />
          <label v-if="single && (!hold || hold.end.type === 'normal')">
            {{ hold ? tr('尾部方向') : tr('方向') }}
            <select
              :value="direction"
              @change="
                modify({ flick: ($event.target as HTMLSelectElement).value as Point['flick'] })
              "
            >
              <option value="none">{{ tr('无') }}</option>
              <option value="up">{{ tr('向上') }}</option>
              <option value="left">{{ tr('向左') }}</option>
              <option value="right">{{ tr('向右') }}</option>
            </select>
          </label>
        </template>
      </section>
      <button
        v-if="selected.length === 2 && selected.every((n) => n.type === 'hold')"
        @click="emit('join')"
      >
        <EditorIcon name="hold" />{{ tr('连接两条长按') }}
      </button>
      <div class="actions" v-if="selected.length">
        <button type="button" :title="tr('复制')" :aria-label="tr('复制')" @click="emit('copy')">
          <EditorIcon name="copy" />
        </button>
        <button type="button" :title="tr('镜像')" :aria-label="tr('镜像')" @click="emit('mirror')">
          <EditorIcon name="mirror" />
        </button>
        <button type="button" :title="tr('删除')" :aria-label="tr('删除')" @click="emit('remove')">
          <EditorIcon name="delete" />
        </button>
      </div>
    </details>
    <details open v-memo="[chart.notes]">
      <summary><EditorIcon name="play" />{{ tr('统计信息') }}</summary>
      <table :aria-label="tr('谱面统计')">
        <tbody>
          <tr v-for="(count, label) in stats" :key="label">
            <th scope="row">{{ label }}</th>
            <td>{{ count }}</td>
          </tr>
        </tbody>
      </table>
    </details>
  </div>
</template>

<style scoped>
.event-tools {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 3px;
}
.event-tools button {
  background: #30333a;
}
.inspector {
  --line: #43464c;
  --accent: #64e2d4;
  font-size: 14px;
  color: #f1f2f3;
  font-variant-numeric: tabular-nums;
}
.inspector section {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 5px;
  padding: 7px 3px;
}
.inspector small,
.inspector p {
  font-size: 13px;
  font-weight: 400;
  margin: 0;
  color: #b5bac4;
  line-height: 1.5;
}
.inspector label,
.row {
  display: grid;
  align-items: center;
  grid-template-columns: max(34%, 76px) minmax(0, 1fr);
}
.inspector :is(input, select, button) {
  min-width: 0;
  font-size: 14px;
  border-radius: 3px;
}
.inspector :is(input, select) {
  width: 100%;
  padding-inline: 7px;
}
.inspector details {
  margin-bottom: 5px;
}
.inspector summary {
  display: flex;
  align-items: center;
  min-height: 29px;
  gap: 6px;
  padding: 0 7px;
  background: #34373e;
  border-radius: 2px;
  cursor: pointer;
  list-style: none;
  font-weight: 550;
  user-select: none;
}
.inspector summary:hover {
  background: #40444b;
}
.inspector summary small {
  margin-left: auto;
  color: var(--accent);
}
summary::-webkit-details-marker {
  display: none;
}
.inspector summary svg {
  width: 12px;
  height: 12px;
  color: var(--accent);
}
details[open] summary svg {
  transform: rotate(90deg);
}
.inspector .file {
  justify-content: space-between;
  background: #191a1f;
  padding-inline: 7px;
  gap: 6px;
  border: 1px solid var(--line);
}
.inspector .file:hover {
  border-color: var(--accent);
}
.file span {
  text-overflow: ellipsis;
  white-space: nowrap;
  overflow: hidden;
}
.file svg {
  color: var(--accent);
  flex: none;
}
.inspector table {
  width: 100%;
  table-layout: fixed;
  margin-top: 4px;
  border-collapse: collapse;
  font-size: 13px;
}
.inspector tr:nth-child(even) {
  background: #2a2c31;
}
.inspector th,
.inspector td {
  padding: 3px 10px;
  line-height: 18px;
  font-weight: 400;
  text-align: left;
}
.inspector td {
  text-align: right;
  border-left: 1px solid var(--line);
}
.inspector tr:last-child td {
  color: var(--accent);
}
.tempo {
  padding: 6px 3px;
}
.tempo-row,
.stepper {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.tempo-row {
  font-size: 13px;
  overflow-wrap: anywhere;
  margin-bottom: 4px;
}
.events {
  overflow-y: auto;
  max-height: 204px;
}
.tempo-row label {
  grid-template-columns: 46% minmax(0, 1fr);
  flex: 1;
  min-width: 0;
}
.tempo-row button {
  font-size: 13px;
  min-width: 30px;
  flex: none;
  gap: 4px;
}
.stepper {
  border: 1px solid var(--line);
  border-radius: 3px;
}
.stepper button {
  width: 30px;
  height: 28px;
  background: #363941;
}
.row .critical {
  justify-self: start;
  width: 23px;
  height: 23px;
  padding: 3px;
  border: 1px solid #626672;
  background: #191a1f;
}
.critical[aria-pressed='true']::before {
  content: '';
  width: 8px;
  height: 13px;
  border: solid var(--accent);
  border-width: 0 2px 2px 0;
  transform: translateY(-1px) rotate(45deg);
}
.critical[aria-pressed='mixed']::before {
  content: '';
  width: 12px;
  border-bottom: 2px solid var(--accent);
}
.actions {
  padding: 0 3px 7px;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 5px;
}
.actions button {
  height: 30px;
  border: 1px solid var(--line);
}
.actions button:last-child:hover {
  color: #ff92a6;
}
@media (prefers-reduced-motion: no-preference) {
  summary svg {
    transition: transform 150ms ease;
  }
}
</style>
