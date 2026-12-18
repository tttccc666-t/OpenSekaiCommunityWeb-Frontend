<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import GlisseControl from '../glass/GlisseControl.vue';
import { audioVolume, autoplayPreview, skipFiller, surfaceStyle } from '../../lib/preferences';
import { finiteDuration, formatAudioTime, initialAudioPosition } from './query';
import { middleAudioPosition } from '../game/audio';

const props = defineProps<{
  src: string;
  mimeType: string | null;
  durationSec: number | null;
  fillerSec: number;
  startMiddle?: boolean;
  autoplay?: boolean;
  smoothPosition?: boolean;
}>();
const emit = defineEmits<{ position: [seconds: number] }>();
const audio = ref<HTMLAudioElement>();
const actualDuration = ref<number | null>(null);
const duration = computed(() => actualDuration.value ?? finiteDuration(props.durationSec));
const current = ref(0);
const playing = ref(false);
const waiting = ref(false);
const ready = ref(false);
const error = ref('');
const unsupported = ref(false);
const volume = ref(audioVolume.value);
const muted = ref(false);
const deviceVolume = ref(false);
const silent = computed(() => muted.value || volume.value === 0);
let lastAudibleVolume = audioVolume.value > 0 ? audioVolume.value : 0.5;
let settingVolume = false;
let requested = false;
let positioned = false;
let resumePosition: number | null = null;
let clock = 0;
function stopClock() {
  if (clock) cancelAnimationFrame(clock);
  clock = 0;
}
function startClock() {
  if (!props.smoothPosition || clock || document.hidden) return;
  const tick = () => {
    clock = 0;
    if (!audio.value || audio.value.paused || document.hidden) return;
    updateTime();
    clock = requestAnimationFrame(tick);
  };
  clock = requestAnimationFrame(tick);
}
function mediaStarted() {
  waiting.value = false;
  startClock();
}
function visibilityChanged() {
  if (document.hidden) stopClock();
  else if (playing.value) startClock();
}

function positionInitialPlayback() {
  if (!audio.value || positioned || !ready.value || !requested) return;
  if (props.startMiddle && duration.value === null) return;
  positioned = true;
  const start =
    resumePosition !== null && duration.value !== null && resumePosition < duration.value
      ? resumePosition
      : props.startMiddle
        ? middleAudioPosition(duration.value, props.fillerSec, skipFiller.value)
        : initialAudioPosition(props.fillerSec, duration.value, skipFiller.value);
  resumePosition = null;
  if (start > 0) {
    audio.value.currentTime = start;
    current.value = start;
  }
}
function metadata() {
  if (!audio.value) return;
  actualDuration.value = finiteDuration(audio.value.duration);
  ready.value = audio.value.readyState >= 1;
  positionInitialPlayback();
}
function updateTime() {
  const value = audio.value?.currentTime;
  current.value = typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;
  emit('position', current.value);
}
async function toggle() {
  const media = audio.value;
  if (!media) return;
  if (!media.paused) {
    media.pause();
    return;
  }
  if (media.error || error.value) {
    // Re-resolve the no-store media endpoint rather than reusing an expired signed redirect.
    resumePosition = current.value > 0 ? current.value : null;
    ready.value = false;
    actualDuration.value = null;
    positioned = false;
    media.load();
  }
  requested = true;
  error.value = '';
  positionInitialPlayback();
  waiting.value = true;
  try {
    await media.play();
  } catch {
    error.value = '音频暂时无法播放，请重试或前往旧版详情检查资源。';
  } finally {
    waiting.value = false;
  }
}
function seek(event: Event) {
  const value = Number((event.target as HTMLInputElement).value);
  seekTo(value);
}
function seekTo(value: number) {
  if (!audio.value || !ready.value || duration.value === null || !Number.isFinite(value)) return;
  positioned = true; // A deliberate seek must not be replaced by the initial filler skip.
  audio.value.currentTime = Math.max(0, Math.min(duration.value, value));
  updateTime();
}
function failed() {
  stopClock();
  playing.value = false;
  waiting.value = false;
  error.value = unsupported.value
    ? '当前浏览器不支持此音频格式，请更换浏览器或前往旧版详情。'
    : '音频资源暂时不可用，其他公开谱面信息仍可浏览。';
}
function checkSupport() {
  unsupported.value = Boolean(props.mimeType && audio.value?.canPlayType(props.mimeType) === '');
  if (unsupported.value) failed();
}
function paused() {
  stopClock();
  playing.value = false;
  waiting.value = false;
}
function volumeChanged() {
  const media = audio.value;
  if (!media) return;
  volume.value = media.volume;
  muted.value = media.muted;
  if (media.volume > 0) lastAudibleVolume = media.volume;
  // Some mobile browsers expose a read-only element volume. Keep the UI honest
  // without replacing the user's saved preference with the device's fixed value.
  if (!settingVolume && !deviceVolume.value && audioVolume.value !== media.volume)
    audioVolume.value = media.volume;
}
function applyVolume(value: number) {
  const media = audio.value;
  if (!media || !Number.isFinite(value)) return;
  const desired = Math.max(0, Math.min(1, value));
  settingVolume = true;
  try {
    media.volume = desired;
    deviceVolume.value = Math.abs(media.volume - desired) > 0.001;
  } catch {
    deviceVolume.value = true;
  } finally {
    settingVolume = false;
  }
  volumeChanged();
}
function changeVolume(event: Event) {
  setVolumePercent(Number((event.target as HTMLInputElement).value));
}
function setVolumePercent(value: number) {
  const desired = value / 100;
  if (!Number.isFinite(desired)) return;
  if (audio.value && desired > 0) audio.value.muted = false;
  applyVolume(desired);
}
function toggleMute() {
  const media = audio.value;
  if (!media) return;
  if (silent.value) {
    if (media.volume === 0) applyVolume(lastAudibleVolume);
    media.muted = false;
  } else media.muted = true;
  volumeChanged();
}
function seekWithKeyboard(event: KeyboardEvent) {
  const increments: Record<string, number> = {
    ArrowLeft: -5,
    ArrowDown: -5,
    ArrowRight: 5,
    ArrowUp: 5,
    PageDown: -10,
    PageUp: 10,
  };
  if (event.key === 'Home' || event.key === 'End' || event.key in increments) {
    event.preventDefault();
    seekTo(
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? (duration.value ?? 0)
          : current.value + increments[event.key]!,
    );
  }
}
watch(audioVolume, applyVolume);
watch(
  () => props.src,
  () => {
    stopClock();
    audio.value?.pause();
    actualDuration.value = null;
    current.value = 0;
    ready.value = false;
    playing.value = false;
    waiting.value = false;
    error.value = '';
    requested = false;
    positioned = false;
    resumePosition = null;
  },
);
onMounted(() => {
  applyVolume(audioVolume.value);
  checkSupport();
  if (props.smoothPosition) document.addEventListener('visibilitychange', visibilityChanged);
  if (props.autoplay && autoplayPreview.value && !unsupported.value) void toggle();
});
defineExpose({ seekTo, toggle });
onBeforeUnmount(() => {
  stopClock();
  document.removeEventListener('visibilitychange', visibilityChanged);
  audio.value?.pause();
  audio.value?.removeAttribute('src');
  audio.value?.load();
});
</script>
<template>
  <section class="detail-audio" aria-label="谱面音频试听">
    <audio
      ref="audio"
      :src="src"
      preload="metadata"
      @loadedmetadata="metadata"
      @durationchange="metadata"
      @timeupdate="updateTime"
      @play="playing = true"
      @playing="mediaStarted"
      @waiting="waiting = true"
      @pause="paused"
      @ended="paused"
      @error="failed"
      @volumechange="volumeChanged"
    />
    <div class="detail-audio-heading">
      <h2><AppIcon name="music" :size="18" />音频试听</h2>
      <label v-if="fillerSec > 0" class="detail-audio-preference"
        ><GlisseControl
          v-if="surfaceStyle === 'glass'"
          v-model="skipFiller"
          kind="switch"
          label="跳过前置静音"
        /><input
          v-else
          v-model="skipFiller"
          class="checkbox checkbox-xs"
          type="checkbox"
        />跳过前置静音</label
      >
    </div>
    <div class="detail-audio-controls">
      <GlisseControl
        v-if="surfaceStyle === 'glass'"
        class="detail-audio-glass-button"
        kind="button"
        icon-only
        variant="filled"
        :label="playing ? '暂停音频' : '播放音频'"
        :icon="playing ? 'pause' : 'play'"
        :disabled="unsupported"
        :loading="waiting"
        :aria-pressed="playing"
        @activate="toggle"
      />
      <button
        v-else
        type="button"
        class="btn btn-primary btn-square"
        :disabled="unsupported"
        :aria-label="playing ? '暂停音频' : '播放音频'"
        :aria-pressed="playing"
        @click="toggle"
      >
        <span v-if="waiting" class="loading loading-spinner loading-xs" /><AppIcon
          v-else
          :name="playing ? 'pause' : 'play'"
          :size="19"
        />
      </button>
      <div class="detail-audio-track">
        <GlisseControl
          v-if="surfaceStyle === 'glass'"
          class="detail-audio-glass-range"
          kind="slider"
          label="音频播放进度"
          :model-value="Math.min(current, duration ?? current)"
          :min="0"
          :max="duration ?? 0"
          :step="0.1"
          :disabled="duration === null || !ready || unsupported"
          :aria-valuetext="`${formatAudioTime(current)} / ${formatAudioTime(duration)}`"
          @update:model-value="seekTo"
          @keydown="seekWithKeyboard"
        />
        <input
          v-else
          :value="Math.min(current, duration ?? current)"
          class="range range-xs range-primary"
          type="range"
          min="0"
          :max="duration ?? 0"
          step="0.1"
          :disabled="duration === null || !ready || unsupported"
          aria-label="音频播放进度"
          :aria-valuetext="`${formatAudioTime(current)} / ${formatAudioTime(duration)}`"
          @input="seek"
          @keydown="seekWithKeyboard"
        />
        <div class="detail-audio-time">
          <span>{{ formatAudioTime(current) }}</span
          ><span>{{ formatAudioTime(duration) }}</span>
        </div>
      </div>
    </div>
    <div class="detail-audio-volume">
      <GlisseControl
        v-if="surfaceStyle === 'glass'"
        class="detail-audio-glass-button"
        kind="button"
        icon-only
        :label="silent ? '取消静音' : '静音音频'"
        :icon="silent ? 'volume-off' : 'volume'"
        :aria-pressed="silent"
        @activate="toggleMute"
      />
      <button
        v-else
        type="button"
        class="btn btn-ghost detail-audio-mute"
        :aria-label="silent ? '取消静音' : '静音音频'"
        :aria-pressed="silent"
        @click="toggleMute"
      >
        <AppIcon :name="silent ? 'volume-off' : 'volume'" :size="19" />
      </button>
      <label class="detail-audio-volume-label">
        <span class="detail-audio-volume-caption">音量</span>
        <GlisseControl
          v-if="surfaceStyle === 'glass'"
          class="detail-audio-glass-range"
          kind="slider"
          label="音频音量"
          :model-value="Math.round(volume * 100)"
          :min="0"
          :max="100"
          :step="1"
          :disabled="deviceVolume"
          :aria-valuetext="silent ? '已静音' : `${Math.round(volume * 100)}%`"
          @update:model-value="setVolumePercent"
        />
        <input
          v-else
          :value="Math.round(volume * 100)"
          class="range range-xs range-primary"
          type="range"
          min="0"
          max="100"
          step="1"
          :disabled="deviceVolume"
          aria-label="音频音量"
          :aria-valuetext="silent ? '已静音' : `${Math.round(volume * 100)}%`"
          @input="changeVolume"
        />
      </label>
      <output class="detail-audio-volume-value" aria-live="off">{{
        silent ? '静音' : `${Math.round(volume * 100)}%`
      }}</output>
    </div>
    <p v-if="deviceVolume" class="detail-audio-note">
      此浏览器的音量由设备控制，请使用系统音量键。
    </p>
    <p v-if="error" class="detail-audio-error" role="alert">{{ error }}</p>
    <p v-else-if="duration === null" class="detail-audio-note">读取音频后显示实际时长。</p>
  </section>
</template>
<style scoped>
.detail-audio {
  padding: 22px;
  border: 1px solid var(--color-base-300);
  border-radius: 12px;
  background: var(--color-base-100);
}
.detail-audio-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 18px;
}
.detail-audio-heading h2 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 1rem;
  font-weight: 650;
  line-height: 1.5;
}
.detail-audio-preference {
  display: flex;
  align-items: center;
  min-height: 32px;
  gap: 8px;
  font-size: 0.8125rem;
  line-height: 1.5;
  color: color-mix(in srgb, var(--color-base-content) 65%, transparent);
}
.detail-audio-controls {
  display: flex;
  align-items: center;
  gap: 16px;
}
.detail-audio-track {
  flex: 1;
  min-width: 0;
  padding-top: 4px;
}
.detail-audio-controls > button {
  width: 48px;
  min-height: 48px;
}
.detail-audio-track input {
  width: 100%;
  display: block;
  min-height: 24px;
}
.detail-audio-time {
  display: flex;
  justify-content: space-between;
  margin-top: 4px;
  font-size: 0.75rem;
  line-height: 1.5;
  font-variant-numeric: tabular-nums;
  color: color-mix(in srgb, var(--color-base-content) 65%, transparent);
}
.detail-audio-volume {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid var(--color-base-300);
}
.detail-audio-mute {
  width: 44px;
  min-height: 44px;
  padding: 0;
  flex-shrink: 0;
}
.detail-audio-volume-label {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 12px;
  min-width: 0;
  max-width: 260px;
  font-size: 0.8125rem;
  line-height: 1.5;
}
.detail-audio-volume-caption {
  flex-shrink: 0;
}
.detail-audio-volume-label input {
  flex: 1;
  min-width: 0;
  min-height: 28px;
}
.detail-audio-glass-button {
  width: 40px;
  flex-shrink: 0;
}
.detail-audio-glass-range {
  flex: 1;
  width: 100%;
  min-width: 0;
}
.detail-audio-volume-value {
  width: 4ch;
  font-size: 0.75rem;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.detail-audio-error,
.detail-audio-note {
  margin: 12px 0 0;
  font-size: 0.75rem;
  line-height: 1.6;
}
@media (max-width: 480px) {
  .detail-audio {
    padding: 16px;
  }
  .detail-audio-heading {
    gap: 6px 12px;
    margin-bottom: 12px;
  }
  .detail-audio-controls {
    gap: 12px;
  }
  .detail-audio-volume-label {
    max-width: none;
  }
}
.detail-audio-error {
  color: var(--color-error);
}
.detail-audio-note {
  color: color-mix(in srgb, var(--color-base-content) 60%, transparent);
}
</style>
