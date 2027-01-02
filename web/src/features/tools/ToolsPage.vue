<script setup lang="ts">
import { tr } from '../../i18n';

import { onMounted, onBeforeUnmount, ref, computed, watch, defineAsyncComponent } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { parseInvitation, type Invitation } from './editor/live/invitation';
import type { Project } from './editor/project';
import { chartIdFromQuery } from '../charts/query';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import UiSelect from '../../components/UiSelect.vue';
import { vGlassPanel } from '../glass/glassPanel';
import sourceUrl from 'virtual:frontend-source';
import { timecode } from './analysis';
import { useStudio } from './useStudio';
import WaveTimeline from './WaveTimeline.vue';
import LiveControls from './LiveControls.vue';
import TimingAdvanced from './TimingAdvanced.vue';
import ChartExport from './ChartExport.vue';
import './tools.css';

const {
  audio,
  name,
  chartName,
  kind,
  chart,
  live,
  setLive,
  hits,
  filler,
  seconds,
  quality,
  zoom,
  advanced,
  outputs,
  notice,
  error,
  task,
  progress,
  scanning,
  fixed,
  setTempoMode,
  shiftBar,
  validBlank,
  padding,
  base,
  leading,
  clock,
  current,
  cancel,
  clear,
  scan,
  load,
  switchTool,
  apply,
  acceptProject,
  setValue,
  tap,
  download,
  exportChart,
  resetChart,
  cursor,
  playing,
  pulse,
  metro,
  speed,
  playError,
  duration,
  pause,
  play,
  seek,
  reset,
} = useStudio();
const DraftRating = defineAsyncComponent(() => import('../rating/DraftRating.vue'));
const ratingOpen = ref(false);
const ChartEditor = defineAsyncComponent(() => import('./editor/ChartEditor.vue'));
const router = useRouter();
const route = useRoute();
const editorOpen = computed(() => route.query.editor === '1');
watch(
  () => route.query.tab,
  (tab) => {
    if (!editorOpen.value && tab === 'analysis') {
      pause();
      ratingOpen.value = true;
    }
  },
  { immediate: true },
);
const sourceId = computed(() => chartIdFromQuery(route.query.chart) ?? undefined);
const invitation = ref<Invitation>();
watch(
  [editorOpen, sourceId, () => route.hash],
  ([editor, source, hash], previous) => {
    if (!editor || source !== previous[1]) invitation.value = undefined;
    if (!editor || !/^#(room|session|watch)=/.test(hash)) return;
    invitation.value = parseInvitation(hash, source);
    // Never persist an invite or pass the fragment on to another screen.
    void router.replace({ path: route.path, query: route.query, hash: '' });
  },
  { immediate: true },
);
const initial = computed<Project | undefined>(() =>
  audio.value ? { chart: chart.value, audio: audio.value, name: name.value } : undefined,
);
watch(editorOpen, (open) => {
  if (open) {
    ratingOpen.value = false;
    pause();
  }
});
function closeEditor(project?: Project) {
  if (project) acceptProject(project);
  void router.replace({
    path: route.path,
    query: { ...route.query, editor: undefined, chart: undefined, timing: undefined },
  });
}
const picker = ref<HTMLInputElement>(),
  sheet = ref<HTMLInputElement>();
const dragging = ref(false);
const advancedReady = ref(false);
watch(advanced, (open) => {
  if (open) advancedReady.value = true;
});
watch(audio, () => {
  advancedReady.value = false;
});
const numbers = computed(() => ({
  bpm: chart.value.bpms[current.value].bpm,
  offset: chart.value.metadata.offset_ms,
}));
const labels = {
  bpm: 'BPM',
  get offset() {
    return tr('偏移 (ms)');
  },
};
const media =
  'audio/*,video/mp4,video/quicktime,.mp3,.wav,.m4a,.aac,.flac,.ogg,.opus,.webm,.mp4,.m4v,.mov';
function select(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (file) void load(file);
}
function drop(event: DragEvent) {
  dragging.value = false;
  const file = event.dataTransfer?.files[0];
  if (file && !task.value) void load(file);
}
function toggle() {
  if (playing.value) pause();
  else void play();
}
function key(event: KeyboardEvent) {
  if (
    editorOpen.value ||
    ratingOpen.value ||
    !audio.value ||
    task.value ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.repeat ||
    event.defaultPrevented
  )
    return;
  if (
    (event.target as Element)?.closest(
      'input,button,a,textarea,select,summary,[contenteditable],[role="button"]',
    )
  )
    return;
  if (event.code === 'Space') {
    event.preventDefault();
    toggle();
  }
  if (live.enabled.value) return;
  if (!filler.value && event.code === 'KeyT') tap();
  if (!filler.value && event.code === 'KeyJ') advanced.value = !advanced.value;
}
function changeNumber(event: Event, key: 'bpm' | 'offset') {
  const el = event.target as HTMLInputElement;
  setValue(key, el.valueAsNumber);
  el.value = String(+numbers.value[key].toFixed(3));
}
function sample() {
  // A local, synthetic 120 BPM drum loop for trying the actual analysis pipeline.
  const rate = 44100,
    length = rate * 24;
  const bytes = new ArrayBuffer(44 + length * 4),
    v = new DataView(bytes);
  function text(at: number, s: string) {
    for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i));
  }
  text(0, 'RIFF');
  v.setUint32(4, bytes.byteLength - 8, true);
  text(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 2, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 4, true);
  v.setUint16(32, 4, true);
  v.setUint16(34, 16, true);
  text(36, 'data');
  v.setUint32(40, length * 4, true);
  for (let i = 0; i < length; i++) {
    const pos = i / rate - 0.125;
    if (pos < 0) continue;
    const x = pos % 0.5,
      f = [220, 261.63, 329.63, 392][Math.floor(pos / 2) % 4];
    const s =
      Math.exp(-x * 22) * Math.sin(x * (650 - 500 * x)) * 0.5 +
      Math.exp(-x * 10) * Math.sin(x * 2 * Math.PI * f) * 0.23;
    v.setInt16(44 + i * 4, Math.round(s * 32767), true);
    v.setInt16(46 + i * 4, Math.round(s * 32767), true);
  }
  void load(new File([bytes], 'Pulse.wav', { type: 'audio/wav' }));
}
onMounted(() => window.addEventListener('keydown', key));
onBeforeUnmount(() => window.removeEventListener('keydown', key));
</script>

<template>
  <div class="studio">
    <header class="row between">
      <h1>{{ tr('制谱工具') }}</h1>
      <span class="row privacy"
        ><AppIcon name="shield" />{{ ratingOpen ? tr('按需分析') : tr('本机处理') }}</span
      >
    </header>
    <div class="studio-tabs row">
      <button
        v-for="tab in [false, true]"
        :key="String(tab)"
        type="button"
        :aria-pressed="!ratingOpen && tab === filler"
        :disabled="!!task"
        @click="
          ratingOpen = false;
          switchTool(tab);
        "
      >
        <AppIcon :name="tab ? 'music' : 'waveform'" />{{ tab ? tr('音频补白') : tr('自动踩音') }}
      </button>
      <button
        type="button"
        :disabled="!!task"
        :aria-pressed="ratingOpen"
        @click="
          pause();
          ratingOpen = true;
        "
      >
        <AppIcon name="layers" />{{ tr('难度分析') }}
      </button>
      <button
        type="button"
        :disabled="!!task"
        @click="router.replace({ path: route.path, query: { ...route.query, editor: '1' } })"
      >
        <AppIcon name="music" />{{ tr('谱面编辑器') }}
      </button>
    </div>
    <ChartEditor
      v-if="editorOpen"
      :key="sourceId"
      :source-id
      :invitation
      :initial
      @close="closeEditor()"
      @transfer="closeEditor"
    />
    <input
      hidden
      type="file"
      :aria-label="tr('选择音频或视频')"
      ref="picker"
      :accept="media"
      @change="select"
    />
    <input
      hidden
      type="file"
      :aria-label="tr('选择谱面')"
      ref="sheet"
      accept=".sus,.json,.gz"
      @change="select"
    />
    <section
      v-if="ratingOpen"
      v-glass-panel
      class="desk rating-desk"
      :aria-label="tr('谱面难度分析')"
    >
      <h2>{{ tr('谱面难度分析') }}</h2>
      <DraftRating />
    </section>
    <section
      v-show="!ratingOpen"
      v-glass-panel
      class="desk"
      :class="{ dragging }"
      :aria-label="tr('音频工作区')"
      @dragover.prevent="dragging = true"
      @dragleave.self="dragging = false"
      @drop.prevent="drop"
    >
      <div v-if="!audio && !task" class="drop-zone">
        <AppIcon :name="filler ? 'music' : 'waveform'" :size="46" />
        <h2>{{ filler ? tr('为音频添加前置静音') : tr('导入音频，自动识别 BPM 和首拍') }}</h2>
        <p>
          {{
            tr(
              '拖入 MP3、WAV、OGG、FLAC 或 MP4 等文件，最大 200 MB。音频在本机处理，只有在编辑器确认投稿后才会上传。',
            )
          }}
        </p>
        <div class="row">
          <UiButton class="btn btn-primary" @click="picker?.click()"
            ><AppIcon name="upload" />{{ tr('导入音频') }}</UiButton
          >
          <UiButton class="btn" @click="sample"
            ><AppIcon name="play" />{{ tr('试用示例') }}</UiButton
          >
        </div>
      </div>

      <div v-if="task" class="progress-row" role="status">
        <span>{{ task }} · {{ Math.round(progress * 100) }}%</span
        ><progress class="progress progress-primary" :value="progress" max="1"></progress
        ><UiButton size="sm" class="btn btn-sm" @click="cancel">{{ tr('取消') }}</UiButton>
      </div>
      <template v-if="audio">
        <div class="row file-head">
          <span class="symbol"><AppIcon name="waveform" :size="26" /></span>
          <div class="file-summary">
            <h2 :title="name">{{ name }}</h2>
            <p>
              {{ timecode(audio.duration) }} · {{ audio.sampleRate / 1000 }} kHz ·
              {{
                audio.numberOfChannels === 2
                  ? tr('立体声')
                  : audio.numberOfChannels === 1
                    ? tr('单声道')
                    : audio.numberOfChannels + ' ' + tr('声道')
              }}
            </p>
          </div>
          <UiButton size="md" class="btn" :disabled="!!task" @click="picker?.click()"
            ><AppIcon name="refresh" />{{ tr('更换音频') }}</UiButton
          >
          <UiButton
            size="md"
            class="btn btn-circle"
            :aria-label="tr('清空')"
            :title="tr('清空')"
            @click="clear"
            ><AppIcon name="close"
          /></UiButton>
        </div>
        <WaveTimeline
          :audio="audio"
          :padding="padding"
          :clock="clock"
          :meters="chart.meters"
          :cursor="cursor"
          :hits="hits"
          :zoom="+zoom"
          :scan="scanning ? progress : null"
          :beats="!filler"
          :live="!filler && live.enabled.value ? live : undefined"
          @pause="pause"
          @seek="seek"
        />

        <div class="transport row between">
          <div class="row transport-left">
            <UiButton
              size="md"
              class="btn btn-square"
              :disabled="!!task"
              :aria-label="tr('后退 50 毫秒')"
              @click="seek(cursor - 0.05)"
              ><AppIcon name="rewind"
            /></UiButton>
            <UiButton
              size="lg"
              class="btn btn-circle btn-primary studio-play"
              :disabled="!!task || (filler && !validBlank)"
              :aria-label="playing ? tr('暂停') : tr('播放')"
              @click="toggle"
              ><AppIcon :name="playing ? 'pause' : 'play'"
            /></UiButton>
            <UiButton
              size="md"
              class="btn btn-square"
              :disabled="!!task"
              :aria-label="tr('前进 50 毫秒')"
              @click="seek(cursor + 0.05)"
              ><AppIcon name="forward"
            /></UiButton>
            <button
              class="timecode"
              :title="tr('停止并回到开头')"
              :aria-label="tr('停止并回到开头')"
              @click="reset"
            >
              {{ timecode(cursor, true) }} / {{ timecode(duration, true) }}
            </button>
          </div>
          <div class="row transport-right">
            <label
              v-if="!filler"
              class="row studio-metronome"
              :title="tr('小点随节拍闪动，开关控制节拍声')"
            >
              <span aria-hidden="true" class="beat-dot" :style="{ '--pulse': pulse }"></span>
              {{ tr('节拍器')
              }}<input type="checkbox" class="toggle toggle-primary" v-model="metro"
            /></label>
            <UiSelect
              v-model="zoom"
              :label="tr('波形范围')"
              :options="{
                '0': tr('全曲'),
                '30': tr('30 秒'),
                '10': tr('10 秒'),
                '4': tr('4 秒'),
                '2': tr('2 秒'),
              }"
            />
            <UiSelect
              v-model="speed"
              :label="tr('播放速度')"
              :options="{ '0.5': '0.5×', '0.75': '0.75×', '1': '1×', '1.25': '1.25×' }"
            />
          </div>
        </div>
        <template v-if="filler">
          <div class="controls row">
            <label class="row"
              >{{ tr('前置静音（秒）')
              }}<input
                type="number"
                v-model.number="seconds"
                min="0"
                step=".01"
                max="600"
                class="input"
                :disabled="!!task"
            /></label>
            <label class="row"
              >{{ tr('OGG 音质')
              }}<UiSelect
                v-model="quality"
                :label="tr('OGG 音质')"
                :disabled="!!task"
                :options="{
                  '0.25': tr('较小'),
                  '0.5': tr('标准'),
                  '0.7': tr('较高'),
                  '0.9': tr('很高'),
                }"
            /></label>
          </div>
          <p v-if="!validBlank" role="alert">{{ tr('请输入 0 到 600 秒。') }}</p>
          <div class="row between output-row">
            <p>{{ tr('补白后') }} {{ timecode(duration, true) }}</p>
            <div class="row">
              <UiButton class="btn" :disabled="!!task || !validBlank" @click="download('wav')"
                ><AppIcon name="download" />{{ tr('导出 WAV') }}</UiButton
              >
              <UiButton
                class="btn btn-primary"
                :disabled="!!task || !validBlank"
                @click="download('ogg')"
                ><AppIcon name="download" />{{ tr('导出 OGG') }}</UiButton
              >
            </div>
          </div>
        </template>
        <div v-show="!filler">
          <div class="tempo-row row between" v-if="!scanning">
            <div class="tempo-switch" role="group" :aria-label="tr('速度模式')">
              <button
                v-if="chart.notes.length"
                :aria-pressed="!live.enabled.value"
                :disabled="!!task"
                @click="setLive(false)"
              >
                {{ tr('常规校准') }}
              </button>
              <button
                v-else
                type="button"
                :aria-pressed="!live.enabled.value && !fixed"
                :disabled="!!task"
                :title="tr('重新检测全曲的速度与小节起点')"
                @click="
                  setLive(false);
                  setTempoMode(false);
                "
              >
                {{ tr('自动变速') }}
              </button>
              <button
                v-if="!chart.notes.length"
                type="button"
                :aria-pressed="!live.enabled.value && fixed"
                :disabled="!!task"
                :title="tr('使用当前 BPM 替换全曲变速点')"
                @click="
                  setLive(false);
                  setTempoMode(true);
                "
              >
                {{ tr('固定 BPM') }}
              </button>
              <button
                type="button"
                :aria-pressed="live.enabled.value"
                :disabled="!!task"
                :title="tr('逐拍识别并拖动校准')"
                @click="setLive(true)"
              >
                {{ tr('实录曲') }}
              </button>
            </div>
            <div
              v-if="!live.enabled.value && !chart.notes.length"
              class="row bar-align"
              role="group"
              :aria-label="tr('移动小节起点')"
            >
              <b>{{ tr('小节起点') }}</b>
              <div class="row">
                <UiButton class="btn" size="md" :disabled="!!task" @click="shiftBar(-1)">
                  <AppIcon name="rewind" :size="16" />{{ tr('前移一拍') }}
                </UiButton>
                <UiButton class="btn" size="md" :disabled="!!task" @click="shiftBar(1)">
                  {{ tr('后移一拍') }}<AppIcon name="forward" :size="16" />
                </UiButton>
              </div>
            </div>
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
          <div class="controls row" v-else-if="!scanning">
            <div class="row" v-for="(label, key) in labels" :key="key">
              <b>{{ fixed && key === 'bpm' ? tr('全曲 BPM') : label }}</b>
              <div class="stepper">
                <button
                  :aria-label="tr('减小') + label"
                  :disabled="!!task"
                  @click="setValue(key, numbers[key] - 1)"
                >
                  <AppIcon name="minus" :size="16" />
                </button>
                <input
                  type="number"
                  :aria-label="label"
                  :value="+numbers[key].toFixed(3)"
                  step="any"
                  :disabled="!!task"
                  @change="changeNumber($event, key)"
                />
                <button
                  :aria-label="tr('增加') + label"
                  :disabled="!!task"
                  @click="setValue(key, numbers[key] + 1)"
                >
                  <AppIcon name="plus" :size="16" />
                </button>
              </div>
            </div>
            <div class="row quick-actions">
              <UiButton
                class="btn"
                size="md"
                :disabled="!!task"
                :title="tr('跟拍至少 4 次（T）')"
                @click="tap"
                ><AppIcon name="beat" :size="17" />{{ tr('跟拍') }}</UiButton
              >
              <UiButton
                class="btn"
                size="md"
                :disabled="!!task"
                @click="setValue('offset', -cursor * 1000)"
                ><AppIcon name="flag" :size="17" />{{ tr('设为首拍') }}</UiButton
              >
              <UiButton class="btn btn-secondary" size="md" :disabled="!!task" @click="scan"
                ><AppIcon name="sparkles" :size="17" />{{ tr('重新分析') }}</UiButton
              >
            </div>
          </div>
          <div v-if="!live.enabled.value" v-show="!task" class="advanced">
            <button class="row" :aria-expanded="advanced" @click="advanced = !advanced">
              <AppIcon name="arrow" :size="16" />{{ tr('变速与跳拍')
              }}{{ chart.bpms.length > 1 ? ' · ' + chart.bpms.length + ' ' + tr('段 BPM') : '' }}
            </button>
            <TimingAdvanced
              v-if="advancedReady"
              v-show="advanced"
              :chart="chart"
              :attacks="hits"
              :cursor="cursor"
              :duration="duration"
              :playing="playing"
              @change="apply"
              @seek="seek"
              @loop="play"
              @pause="pause"
            />
          </div>

          <div v-if="!scanning" class="row between output-row">
            <UiButton
              class="btn"
              :disabled="!!task"
              :title="tr('支持 SUS、Maker JSON、MCP 工程')"
              @click="sheet?.click()"
              ><AppIcon name="upload" />{{ chartName ? tr('更换谱面') : tr('导入谱面') }}</UiButton
            >
            <UiButton
              class="btn btn-primary"
              :disabled="!!task"
              :aria-expanded="outputs"
              @click="outputs = !outputs"
              ><AppIcon name="download" />{{ tr('导出结果') }}<AppIcon name="arrow" :size="14"
            /></UiButton>
          </div>
          <div v-if="chartName" class="row chart-file">
            <span
              >{{ tr(kind) }} · {{ chartName }} · {{ chart.notes.length }} {{ tr('个音符') }}</span
            >
            <UiButton
              size="sm"
              class="btn btn-sm"
              :aria-label="tr('移除谱面')"
              :disabled="!!task"
              @click="
                resetChart();
                scan();
              "
              ><AppIcon name="close" :size="16"
            /></UiButton>
          </div>
          <ChartExport
            v-if="outputs"
            :chart="chart"
            :audio="audio"
            :leading="leading"
            :name="base"
            :disabled="!!task"
            @download="exportChart"
          />
        </div>
      </template>
      <p v-if="error || playError" role="alert" class="message">{{ error || playError }}</p>
      <p v-if="notice" role="status" class="message">{{ notice }}</p>
    </section>
    <footer class="row between">
      <span v-if="!ratingOpen && !filler && audio">{{
        tr('橙点为起音，绿色菱形为节拍，粗线为小节起点。偏移 = 谱面时间 − 音频时间。')
      }}</span>
      <a :href="sourceUrl" download>{{ tr('踩音引擎 AGPL-3.0 · 下载前端源码') }}</a>
    </footer>
  </div>
</template>
<style scoped>
.studio .rating-desk {
  display: grid;
  gap: 1.2rem;
  min-width: 0;
  width: min(100%, 58rem);
  margin-inline: auto;
  padding: clamp(1rem, 3vw, 2rem);
}
.rating-desk h2 {
  font-size: 1.25rem;
  font-weight: 700;
}
</style>
