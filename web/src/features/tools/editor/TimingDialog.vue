<script setup lang="ts">
import { tr } from '../../../i18n';

// SPDX-License-Identifier: AGPL-3.0-only
import { computed, onMounted, ref } from 'vue';
import { timecode } from '../analysis';
import { useStudio } from '../useStudio';
import WaveTimeline from '../WaveTimeline.vue';
import LiveControls from '../LiveControls.vue';
import Icon from './EditorIcon.vue';
import type { EditorChart } from './model';
import { timingChange } from './project';

const props = defineProps<{ chart: EditorChart; audio: AudioBuffer; name: string; at: number }>();
const emit = defineEmits<{ close: []; apply: [chart: EditorChart] }>();
const dialog = ref<HTMLElement>();
const hasNotes = props.chart.notes.length > 0;
const offsetOnly = ref(hasNotes);

// Keep the worker, playhead and proposed grid local to this dialog. The studio
// shares the decoded audio by reference and cancels its worker on unmount.
const {
  chart: trial,
  live,
  setLive,
  acceptProject,
  scan,
  setTempoMode,
  fixed,
  setValue,
  shiftBar,
  tap,
  current,
  clock,
  hits,
  task,
  progress,
  notice,
  error,
  playError,
  pause,
  play,
  playing,
  seek,
  cursor,
  metro,
  pulse,
} = useStudio({ offsetPreview: props.chart });
const zoom = ref(8);
const proposed = computed(() =>
  live.enabled.value && !live.beat.value
    ? null
    : timingChange(props.chart, trial.value, offsetOnly.value && !live.enabled.value),
);
function mode(match: boolean) {
  setLive(false);
  if (match !== offsetOnly.value) analyze(match);
}
const bpm = computed(() => trial.value.bpms[current.value].bpm);
const short = (n: number) => +n.toFixed(3);

function analyze(match: boolean, position = cursor.value) {
  offsetOnly.value = match;
  acceptProject({
    chart: match ? props.chart : { ...props.chart, notes: [] },
    audio: props.audio,
    name: props.name,
  });
  seek(position);
  void scan();
}
function edit(e: Event, field: 'bpm' | 'offset') {
  const el = e.target as HTMLInputElement;
  pause();
  setValue(field, el.valueAsNumber);
  el.value = String(short(field === 'bpm' ? bpm.value : trial.value.metadata.offset_ms));
}
function toggle() {
  if (playing.value) pause();
  else if (!task.value) void play();
}
function space(e: KeyboardEvent) {
  if (e.repeat || (e.target as Element).closest('button, input, select')) return;
  e.preventDefault();
  toggle();
}
function apply() {
  if (!task.value && !error.value && proposed.value) emit('apply', proposed.value);
}
onMounted(() => {
  dialog.value?.focus();
  metro.value = true;
  analyze(hasNotes, props.at);
});
</script>

<template>
  <div
    class="release-shade"
    @keydown.stop
    @keydown.esc.prevent="emit('close')"
    @keydown.space="space"
    @drop.prevent.stop
  >
    <section
      ref="dialog"
      tabindex="-1"
      role="dialog"
      aria-modal="true"
      :aria-label="tr('自动踩音')"
      class="release-dialog timing-dialog"
    >
      <header>
        <Icon name="timing" />
        <h2>{{ tr('自动踩音') }}</h2>
        <small :title="name">{{ name }}</small>
        <button :aria-label="tr('关闭自动踩音')" @click="emit('close')">
          <Icon name="close" />
        </button>
      </header>
      <div class="release-tabs">
        <button
          v-if="hasNotes"
          :aria-pressed="offsetOnly && !live.enabled.value"
          :disabled="!!task"
          @click="mode(true)"
        >
          {{ tr('校准偏移') }}
        </button>
        <button
          :aria-pressed="!offsetOnly && !live.enabled.value"
          :disabled="!!task"
          @click="mode(false)"
        >
          {{ hasNotes ? tr('重新识别 BPM') : tr('常规踩音') }}
        </button>
        <button
          :aria-pressed="live.enabled.value"
          :disabled="!!task"
          @click="
            setLive(true);
            zoom = 4;
          "
        >
          {{ tr('实录曲') }}
        </button>
      </div>
      <p v-if="offsetOnly && !live.enabled.value">
        {{ tr('根据现有音符校准偏移，保留全部 BPM 和变速点。') }}
      </p>
      <p v-else-if="hasNotes || props.chart.bpms.length > 1" class="release-warning">
        {{ tr('应用后将替换 BPM 和变速点。音符位置不变，实际播放时间会改变。') }}
      </p>
      <WaveTimeline
        :audio
        :clock
        :meters="trial.meters"
        :cursor
        :hits
        :zoom
        :padding="0"
        :scan="task ? progress : null"
        :live="live.enabled.value ? live : undefined"
        @pause="pause"
        beats
        @seek="seek"
      />
      <fieldset :disabled="!!task" :aria-label="tr('试听和校准')">
        <div class="listening">
          <button
            :aria-label="playing ? tr('暂停试听') : tr('试听踩音')"
            @click="toggle"
            class="pulse-primary"
          >
            <Icon :name="playing ? 'pause' : 'play'" />
          </button>
          <time>{{ timecode(cursor, true) }}</time>
          <button :aria-pressed="metro" @click="metro = !metro">
            <i aria-hidden="true" :style="{ opacity: 0.32 + pulse * 0.68 }"></i>{{ tr('节拍器') }}
          </button>
          <select v-model="zoom" :aria-label="tr('波形范围')">
            <option :value="0">{{ tr('全曲') }}</option>
            <option v-for="n in [16, 8, 4, 2]" :key="n" :value="n">{{ n }} {{ tr('秒') }}</option>
          </select>
        </div>
        <LiveControls
          v-if="live.enabled.value"
          :live
          :cursor
          :playing
          @pause="pause"
          @seek="seek"
          @loop="play"
        />
        <div v-else class="timing-fields">
          <label
            >{{ tr('当前 BPM') }}
            <input
              type="number"
              step="any"
              :readonly="offsetOnly"
              :value="short(bpm)"
              @change="edit($event, 'bpm')"
            />
          </label>
          <label
            >{{ tr('偏移 (ms)') }}
            <input
              type="number"
              step="any"
              :value="short(trial.metadata.offset_ms)"
              @change="edit($event, 'offset')"
            />
          </label>
          <div v-if="!offsetOnly" class="timing-row">
            <button :aria-pressed="fixed" @click="setTempoMode(!fixed)">
              {{ tr('固定 BPM') }}
            </button>
            <button @click="tap">{{ tr('跟拍') }}</button>
          </div>
          <div class="timing-row" :class="{ full: offsetOnly }">
            <button v-if="!offsetOnly" :title="tr('小节线提前一拍')" @click="shiftBar(-1)">
              {{ tr('前移一拍') }}
            </button>
            <button v-if="!offsetOnly" :title="tr('小节线推迟一拍')" @click="shiftBar(1)">
              {{ tr('后移一拍') }}
            </button>
            <button
              @click="
                pause();
                setValue('offset', -cursor * 1000);
              "
            >
              {{ tr('此处为首拍') }}
            </button>
          </div>
        </div>
      </fieldset>
      <div v-if="task" class="release-progress" role="status">
        <span>{{ task }}</span>
        <progress :value="progress" max="1" :aria-label="task"></progress>
        <span>{{ Math.round(progress * 100) }}%</span>
      </div>
      <p v-else-if="error || playError" role="alert">{{ error || playError }}</p>
      <p v-else-if="notice" role="status">{{ notice }}</p>
      <p v-else class="summary" role="status">
        <template v-if="!offsetOnly && !live.enabled.value"
          >{{ trial.bpms.length - 1 }} {{ tr('个变速点 ·') }} </template
        >{{ tr('偏移') }} {{ short(props.chart.metadata.offset_ms) }} →
        {{ short(trial.metadata.offset_ms) }} ms
      </p>
      <footer>
        <button @click="emit('close')">{{ tr('取消') }}</button>
        <button :disabled="!!task" @click="scan">{{ tr('重新分析') }}</button>
        <button class="release-primary" :disabled="!!task || !!error || !proposed" @click="apply">
          <Icon name="check" />{{ tr('应用踩音') }}
        </button>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.timing-dialog {
  width: min(744px, 100%);
  --color-primary: var(--focus);
  --color-base-100: #0c1016;
  --color-base-content: #ecf1f7;
}
header small {
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: #bac2ce;
}
header h2 {
  flex: none;
}
.timing-dialog .timeline {
  margin-top: 16px;
  border: 1px solid #3a4854;
  border-radius: 6px;
}
.timing-dialog :deep(canvas) {
  height: clamp(132px, 20dvh, 196px);
}
.listening,
.timing-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.listening {
  margin-block: 10px 16px;
}
.timing-dialog fieldset {
  gap: 0;
}
.listening button,
.timing-row button {
  min-height: 36px;
  background-color: #333944;
  font-size: 14px;
}
.listening .pulse-primary {
  background: var(--active);
  min-width: 38px;
}
.timing-dialog .listening button[aria-pressed='true'],
.timing-dialog .timing-row button[aria-pressed='true'] {
  background: var(--active);
}
.listening button,
.listening i {
  flex: none;
}
.listening time {
  flex: 1;
  font-size: 14px;
  font-variant-numeric: tabular-nums;
}
.listening i {
  background: var(--aqua);
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
.pulse-editor .timing-dialog .listening select {
  flex: none;
  width: auto;
  min-height: 36px;
  font-size: 14px;
}
.timing-fields {
  display: grid;
  grid-template-columns: 2fr 3fr;
  gap: 9px 20px;
  font-size: 15px;
}
.timing-fields input[readonly] {
  color: #b2bed0;
}
.timing-row button {
  flex: 1;
  min-width: max-content;
}
.timing-row.full {
  grid-column: 2;
}
.timing-dialog footer {
  margin-top: 18px;
}
@media (max-width: 620px) {
  .timing-fields {
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
  .timing-fields .timing-row {
    grid-column: 1 / -1;
  }
  .timing-row,
  .listening {
    gap: 5px;
  }
  .timing-row button,
  .listening button {
    padding-inline: 6px;
  }
  .pulse-editor .timing-dialog .listening select {
    padding-inline: 4px;
  }
  .timing-dialog footer button {
    padding-inline: 10px;
  }
  .timing-dialog input[type='number'] {
    font-size: 16px;
  }
}
@media (max-width: 370px) {
  .timing-row,
  .listening {
    flex-wrap: wrap;
  }
  .timing-dialog footer button {
    flex: 1;
    padding-inline: 5px;
    font-size: 13px;
  }
}
</style>
