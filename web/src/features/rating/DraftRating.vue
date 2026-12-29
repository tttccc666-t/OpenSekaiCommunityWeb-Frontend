<script setup lang="ts">
import { tr } from '../../i18n';
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { useAccount } from '../account/useAccount';
import { difficulties, parseLevel, type Difficulty } from '../catalog/types';
import { analysisScore, gridClock, type Chart } from '../tools/engine/timing';
import { readDraftFile } from './file';
import { analyzeDraft, type Analysis } from './contract';
import AppIcon from '../../components/AppIcon.vue';
import RatingPanel from './RatingPanel.vue';
import TimingCheck from '../timing-check/TimingCheck.vue';

const props = defineProps<{
  chart?: Chart;
  audio?: AudioBuffer | null;
  active?: boolean;
  archive?: File;
  difficulty?: string;
  level?: number;
  isPlus?: boolean;
}>();
const emit = defineEmits<{ locate: [tick: number]; result: [analysis: Analysis | undefined] }>();
const account = useAccount();
const picked = shallowRef<Chart>(),
  analysis = shallowRef<Analysis>();
const source = computed(() => props.chart ?? picked.value);
const localZip = shallowRef<File>();
const localAudio = shallowRef<File>();
function pickAudio(event: Event) {
  const input = event.target as HTMLInputElement;
  localAudio.value = input.files?.[0];
}
watch(
  () => props.chart,
  () => {
    localAudio.value = undefined;
  },
);
watch(analysis, (value) => emit('result', value), { flush: 'sync' });
const category = ref<Difficulty>(difficulties.find((d) => d === props.difficulty) ?? 'master');
const level = ref(props.level ? String(props.level) + (props.isPlus ? '+' : '') : '');
const filename = ref(''),
  error = ref(''),
  loading = ref(''),
  changed = ref(false);
const parsed = computed(() => parseLevel(level.value));
let job: AbortController | undefined;
function clear() {
  job?.abort();
  job = undefined;
  analysis.value = undefined;
  loading.value = error.value = '';
}
watch(
  [source, category, level, () => account.session.value?.csrf],
  () => {
    changed.value = !!analysis.value;
    clear();
  },
  { flush: 'sync' },
);
watch([() => props.difficulty, () => props.level, () => props.isPlus], () => {
  if (!props.chart) return;
  category.value = difficulties.find((d) => d === props.difficulty) ?? 'master';
  level.value = props.level ? String(props.level) + (props.isPlus ? '+' : '') : '';
});
onBeforeUnmount(clear);

async function readFile(e: Event) {
  const el = e.target as HTMLInputElement;
  const file = el.files?.[0];
  el.value = '';
  if (file) void read(file);
}
watch(
  () => props.archive,
  (file) => {
    if (file) void read(file);
  },
  { immediate: true },
);
async function read(file: File) {
  picked.value = undefined;
  localZip.value = localAudio.value = undefined;
  filename.value = '';
  clear();
  const req = new AbortController();
  job = req;
  loading.value = '正在读取谱面…';
  try {
    const result = await readDraftFile(file, req.signal);
    if (req.signal.aborted) return;
    job = undefined;
    loading.value = '';
    if (result.difficulty) category.value = result.difficulty;
    level.value = result.level;
    picked.value = result.chart;
    if (/\.zip$/i.test(file.name)) localZip.value = file;
    filename.value = file.name;
    changed.value = false;
  } catch (reason) {
    if (!req.signal.aborted)
      error.value = reason instanceof Error ? reason.message : '无法读取这份谱面。';
  } finally {
    if (job === req) loading.value = '';
  }
}
async function analyze() {
  const csrf = account.session.value?.csrf;
  if (loading.value || !source.value || !csrf || !account.session.value?.user) return;
  clear();
  if (level.value.trim() && !parsed.value) {
    error.value = '请输入如 31 或 31+ 的定数，也可留空。';
    return;
  }
  const req = new AbortController();
  job = req;
  changed.value = false;
  loading.value = '正在分析谱面与推荐指法…';
  const timer = setTimeout(() => req.abort(), 26000);
  try {
    const result = await analyzeDraft(
      analysisScore(source.value),
      category.value,
      parsed.value,
      csrf,
      req.signal,
    );
    if (job === req && !req.signal.aborted) analysis.value = result;
  } catch (reason) {
    if (job === req)
      error.value = req.signal.aborted
        ? '本次分析超时，请稍后重试。'
        : reason instanceof Error
          ? reason.message
          : '分析失败，请重试。';
  } finally {
    clearTimeout(timer);
    if (job === req) loading.value = '';
  }
}
function jump(t: number) {
  if (props.chart) emit('locate', Math.round(gridClock(props.chart.bpms, 0).tick(t)));
}
</script>
<template>
  <div class="draft-rating">
    <div v-if="!chart && !archive" class="file-zone">
      <AppIcon name="waveform" :size="32" />
      <strong>{{ filename || tr('选择一张谱面') }}</strong>
      <span>{{
        picked
          ? tr('{0} 个音符组 · 点击重新选择', picked.notes.length)
          : tr('支持 SUS、谱面 JSON、GZ 和社区 ZIP')
      }}</span>
      <input
        :aria-label="tr('选择待分析的谱面')"
        type="file"
        accept=".sus,.json,.gz,.zip"
        :disabled="!!loading"
        @change="readFile"
      />
    </div>
    <div class="rating-settings">
      <label
        >{{ tr('难度类别')
        }}<select v-model="category" :aria-label="tr('分析难度')" :disabled="!!loading">
          <option v-for="d in difficulties" :key="d" :value="d">{{ d.toUpperCase() }}</option>
        </select></label
      >
      <label
        >{{ tr('当前定数（可选）')
        }}<input
          v-model="level"
          :aria-label="tr('分析定数')"
          type="text"
          maxlength="12"
          :placeholder="tr('例如 31+')"
          :disabled="!!loading"
          @keydown.enter.prevent.stop="analyze"
      /></label>
      <button
        type="button"
        class="analyze-button"
        :disabled="!account.session.value?.user || !source?.notes.length || !!loading"
        @click="analyze"
      >
        <AppIcon name="waveform" :size="18" />{{ analysis ? tr('重新分析') : tr('开始分析') }}
      </button>
    </div>
    <small>{{
      tr('仅在点击分析时发送音符和时间轴事件到本站，不发送音频、图片，也不保存草稿。')
    }}</small>
    <template v-if="source && !archive">
      <label v-if="!localZip && !audio" class="check-audio">
        {{ tr('选择配套音频检查踩音（可选）') }}
        <input type="file" accept="audio/*,.ogg,.flac" @change="pickAudio" />
      </label>
      <TimingCheck
        :archive="localZip"
        :chart="source"
        :audio="audio ?? localAudio"
        :edit="localZip ? 'file' : undefined"
      />
    </template>
    <p v-if="!account.session.value?.user" role="status">
      {{ tr('请登录后分析谱面。') }}
    </p>
    <p v-else-if="source && !source.notes.length" role="status">
      {{ tr('请先导入谱面或在时间轴添加音符。') }}
    </p>
    <p v-if="error" role="alert" class="analysis-error">{{ tr(error) }}</p>
    <p v-else-if="loading" role="status">{{ tr(loading) }}</p>
    <p v-else-if="changed" role="status">{{ tr('谱面或参数已变化，请重新分析。') }}</p>
    <slot v-if="analysis" name="result" />
    <RatingPanel
      v-if="analysis"
      :analysis
      :source
      :audio
      :active
      :jump-label="chart ? tr('定位拍线') : undefined"
      @jump="jump"
    />
  </div>
</template>
<style scoped>
.check-audio {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-wrap: wrap;
  font-size: 0.85rem;
}
.check-audio input {
  min-width: 0;
  max-width: 100%;
}
.draft-rating {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.9rem;
  line-height: 1.5;
  color: var(--color-base-content);
}
.file-zone {
  position: relative;
  display: grid;
  justify-items: center;
  gap: 0.4rem;
  padding: 2rem 1rem;
  text-align: center;
  background: color-mix(in srgb, var(--color-primary) 6%, transparent);
  color: var(--color-primary);
  border-radius: 1.35rem;
  border: 1px dashed color-mix(in srgb, var(--color-primary) 55%, transparent);
}
.file-zone:focus-within,
.file-zone:hover {
  outline: 2px solid var(--color-primary);
}
.file-zone strong {
  font-size: 1.07rem;
  overflow-wrap: anywhere;
}
.file-zone span,
.draft-rating small {
  font-size: 0.8rem;
  opacity: 0.8;
}
.file-zone input {
  cursor: pointer;
  position: absolute;
  inset: 0;
  opacity: 0;
  width: 100%;
  height: 100%;
}
.rating-settings {
  display: grid;
  align-items: end;
  gap: 0.8rem;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr));
}
.rating-settings label {
  display: grid;
  gap: 0.42rem;
  font-size: 0.82rem;
  font-weight: 600;
}
.rating-settings select,
.rating-settings input {
  font-size: 1rem;
  width: 100%;
  height: 2.8rem;
  min-width: 0;
  border-radius: 0.86rem;
  border: 1px solid var(--color-base-300);
  padding: 0 0.75rem;
  background: color-mix(in srgb, var(--color-base-200) 78%, transparent);
  color: inherit;
}
.rating-settings .analyze-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  padding: 0.65rem 0.94rem;
  min-height: 2.8rem;
  border-radius: 1.4rem;
  cursor: pointer;
  background: var(--color-primary);
  color: var(--color-primary-content);
  font-size: 0.92rem;
  font-weight: 650;
  border: none;
}
.analyze-button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.analysis-error {
  color: var(--color-error);
}
</style>
