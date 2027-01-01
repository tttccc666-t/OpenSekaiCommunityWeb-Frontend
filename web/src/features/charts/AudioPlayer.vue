<script setup lang="ts">
import { tr } from '../../i18n';

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { createNowPlaying, type NowPlayingTrack } from './nowPlaying';
import { usePlaybackFocus } from '../../lib/playbackFocus';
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
  startSec?: number | null;
  startMiddle?: boolean;
  autoplay?: boolean;
  smoothPosition?: boolean;
  nowPlaying?: NowPlayingTrack | null;
}>();
const emit = defineEmits<{ position: [seconds: number]; ended: [] }>();
const audio = ref<HTMLAudioElement>();
const system = createNowPlaying({
  play: () => {
    if (audio.value?.paused) void toggle();
  },
  pause,
  seek: seekTo,
  skip,
});
const focus = usePlaybackFocus(relinquish);
function relinquish() {
  system.clear();
  focus.release();
  pause();
}
function otherPlayer(event: Event) {
  const media = event.target;
  if (
    media instanceof HTMLMediaElement &&
    media !== audio.value &&
    !media.muted &&
    media.volume > 0 &&
    !media.paused
  )
    relinquish();
}
// A decoded recording length wins over the browser's provisional bitrate estimate.
// Route every seek, initial offset and both progress controls through this clock.
const mediaDuration = ref<number | null>(null);
const duration = computed(() => finiteDuration(props.durationSec) ?? mediaDuration.value);
const current = ref(0);
const engaged = ref(false);
let pendingSeek: number | null = null;
let playAttempt = 0;
const playing = ref(false);
const waiting = ref(false);
const ready = ref(false);
const error = ref('');
const unsupported = ref(false);
const volume = ref(audioVolume.value);
const muted = defineModel<boolean>('muted', { default: false });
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
function syncSystem(force = false) {
  const media = audio.value;
  if (media)
    system.sync(media, duration.value, playing.value && !waiting.value && !media.paused, force);
}
function mediaPlay() {
  focus.claim();
  playing.value = true;
  if (props.nowPlaying !== undefined) system.claim(props.nowPlaying);
  syncSystem(true);
}
function buffering() {
  waiting.value = true;
  syncSystem(true);
}
function mediaStarted() {
  waiting.value = false;
  syncSystem(true);
  startClock();
}
function visibilityChanged() {
  syncSystem(true);
  if (document.hidden) stopClock();
  else if (playing.value) startClock();
}

function positionInitialPlayback() {
  if (!audio.value || positioned || !ready.value || !requested) return;
  if ((props.startMiddle || props.startSec != null) && duration.value === null) return;
  positioned = true;
  const start =
    resumePosition !== null && duration.value !== null && resumePosition < duration.value
      ? resumePosition
      : props.startMiddle
        ? middleAudioPosition(duration.value, props.fillerSec, skipFiller.value)
        : props.startSec != null &&
            Number.isFinite(props.startSec) &&
            props.startSec >= 0 &&
            props.startSec < (duration.value ?? 0)
          ? props.startSec
          : initialAudioPosition(props.fillerSec, duration.value, skipFiller.value);
  resumePosition = null;
  if (start > 0) {
    audio.value.currentTime = start;
    current.value = start;
  }
}
function metadata() {
  if (!audio.value) return;
  const media = audio.value;
  ready.value = media.readyState >= 1;
  if (!ready.value) return;
  // Some legacy/private recordings have no measurement. Ignore transient
  // unknown lengths and upward re-estimates unless playback proves them.
  const next = finiteDuration(media.duration);
  const last = mediaDuration.value;
  if (
    next !== null &&
    next >= media.currentTime &&
    (last === null || next <= last + 1 || media.currentTime > last)
  ) {
    mediaDuration.value = next;
  }
  if (pendingSeek !== null && ready.value && duration.value !== null) seekTo(pendingSeek);
  positionInitialPlayback();
  syncSystem(true);
}
function updateTime() {
  const value = audio.value?.currentTime;
  current.value = typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;
  if (
    duration.value !== null &&
    current.value > duration.value &&
    finiteDuration(props.durationSec) === null
  ) {
    const next = finiteDuration(audio.value?.duration);
    if (next !== null && next >= current.value) mediaDuration.value = next;
  }
  emit('position', current.value);
  syncSystem();
}
async function toggle() {
  const media = audio.value;
  if (!media || unsupported.value) return;
  engaged.value = true;
  const attempt = ++playAttempt;
  if (!media.paused && !media.error && !error.value) {
    media.pause();
    return;
  }
  if (media.error || error.value) {
    // Re-resolve the no-store media endpoint rather than reusing an expired signed redirect.
    resumePosition = current.value > 0 ? current.value : null;
    ready.value = false;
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
    if (attempt === playAttempt && !error.value)
      error.value = tr('音频暂时无法播放，请点播放重试。');
  } finally {
    if (attempt === playAttempt) waiting.value = false;
  }
}
function pause() {
  playAttempt++;
  audio.value?.pause();
}
function seek(event: Event) {
  const value = Number((event.target as HTMLInputElement).value);
  seekTo(value);
}
function seekTo(value: number) {
  if (!audio.value || !Number.isFinite(value)) return;
  engaged.value = true;
  if (!ready.value || duration.value === null) {
    pendingSeek = value;
    return;
  }
  pendingSeek = null;
  positioned = true; // A deliberate seek must not be replaced by the initial filler skip.
  audio.value.currentTime = Math.max(0, Math.min(duration.value, value));
  updateTime();
  syncSystem(true);
}
function failed() {
  system.clear();
  focus.release();
  paused();
  error.value = unsupported.value
    ? tr('当前浏览器不支持此音频格式。')
    : tr('音频资源暂时不可用，请点播放重试。');
}
function checkSupport() {
  unsupported.value = Boolean(props.mimeType && audio.value?.canPlayType(props.mimeType) === '');
  if (unsupported.value) failed();
}
function paused() {
  // Keep lock-screen controls while paused; a different player taking
  // playback focus will explicitly release them, even between tracks.
  stopClock();
  playing.value = false;
  waiting.value = false;
  syncSystem(true);
}
function ended() {
  system.clear();
  focus.release();
  paused();
  requested = false;
  positioned = false;
  emit('ended');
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
  () => props.nowPlaying,
  (track) => {
    if (track === undefined) system.clear();
    else system.identify(track);
  },
);
watch(
  () => props.smoothPosition,
  (smooth) => {
    if (smooth && playing.value) startClock();
    else stopClock();
  },
);
watch(
  () => props.src,
  () => {
    stopClock();
    relinquish();
    engaged.value = false;
    pendingSeek = null;
    mediaDuration.value = null;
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
  document.addEventListener('visibilitychange', visibilityChanged);
  document.addEventListener('play', otherPlayer, true);
  if (props.autoplay && autoplayPreview.value && !unsupported.value) void toggle();
});
const bar = ref<HTMLElement>();
const optionsButton = ref<HTMLButtonElement>();
const expanded = ref(false);
const percent = computed(() =>
  duration.value ? Math.min(100, (current.value / duration.value) * 100) : 0,
);
function collapse() {
  if (!expanded.value) return;
  expanded.value = false;
  optionsButton.value?.focus();
}
function outside(event: Event) {
  if (event.target instanceof Node && !bar.value?.contains(event.target)) expanded.value = false;
}
watch(expanded, (open, _, cleanup) => {
  if (!open) return;
  document.addEventListener('pointerdown', outside);
  document.addEventListener('focusin', outside);
  cleanup(() => {
    document.removeEventListener('pointerdown', outside);
    document.removeEventListener('focusin', outside);
  });
});
function skip(seconds: number) {
  if (audio.value && ready.value) seekTo(audio.value.currentTime + seconds);
}
defineExpose({ seekTo, toggle, pause, playing, engaged, current });
onBeforeUnmount(() => {
  stopClock();
  document.removeEventListener('visibilitychange', visibilityChanged);
  document.removeEventListener('play', otherPlayer, true);
  relinquish();
  audio.value?.removeAttribute('src');
  audio.value?.load();
});
</script>
<template>
  <section
    ref="bar"
    class="audio-bar"
    :class="{ expanded, 'has-error': !!error }"
    @keydown.esc="collapse"
    :aria-label="tr('谱面音频试听')"
  >
    <audio
      ref="audio"
      :src="src"
      :muted="muted"
      preload="metadata"
      @loadedmetadata="metadata"
      @durationchange="metadata"
      @timeupdate="updateTime"
      @play="mediaPlay"
      @playing="mediaStarted"
      @waiting="buffering"
      @seeked="syncSystem(true)"
      @ratechange="syncSystem(true)"
      @pause="paused"
      @ended="ended"
      @error="failed"
      @volumechange="volumeChanged"
    />
    <slot name="identity" :playing="playing" :waiting="waiting" />
    <div class="audio-transport">
      <GlisseControl
        v-if="surfaceStyle === 'glass'"
        class="audio-play glass-play"
        kind="button"
        icon-only
        variant="filled"
        :label="playing ? tr('暂停音频') : tr('播放音频')"
        :icon="playing ? 'pause' : 'play'"
        :disabled="unsupported"
        :loading="waiting"
        :aria-pressed="playing"
        @activate="toggle"
      />
      <button
        v-else
        type="button"
        class="audio-play"
        :disabled="unsupported"
        :aria-label="playing ? tr('暂停音频') : tr('播放音频')"
        :aria-pressed="playing"
        @click="toggle"
      >
        <span v-if="waiting" class="loading loading-spinner loading-xs" /><AppIcon
          v-else
          :name="playing ? 'pause' : 'play'"
          :size="19"
        />
      </button>

      <button
        v-for="step in [-10, 10]"
        :key="step"
        type="button"
        class="audio-icon audio-step"
        :class="{ back: step < 0 }"
        :aria-label="step < 0 ? tr('后退 10 秒') : tr('前进 10 秒')"
        :disabled="!ready || unsupported || duration === null"
        @click="skip(step)"
      >
        <svg
          viewBox="0 0 24 24"
          width="24"
          height="24"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path
            :transform="step < 0 ? 'translate(24 0) scale(-1 1)' : undefined"
            d="M14 2l3 3-3 3M17 5h-5a8.5 8.5 0 1 0 8 5"
          />
          <path
            stroke-width="1.5"
            d="M7.8 12l1.8-1v5.3m6.5-3.5a1.7 1.7 0 0 0-3.4 0v1.9a1.7 1.7 0 0 0 3.4 0Z"
          />
        </svg>
      </button>
    </div>
    <div class="audio-track">
      <span class="audio-time">{{ formatAudioTime(current) }}</span>
      <GlisseControl
        v-if="surfaceStyle === 'glass'"
        class="detail-audio-glass-range"
        kind="slider"
        :label="tr('音频播放进度')"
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
        class="audio-slider"
        :style="{ '--played': percent + '%' }"
        type="range"
        min="0"
        :max="duration ?? 0"
        step="0.1"
        :disabled="duration === null || !ready || unsupported"
        :aria-label="tr('音频播放进度')"
        :aria-valuetext="`${formatAudioTime(current)} / ${formatAudioTime(duration)}`"
        @input="seek"
        @keydown="seekWithKeyboard"
      />

      <span class="audio-time">{{ formatAudioTime(duration) }}</span>
    </div>
    <button
      ref="optionsButton"
      class="audio-options"
      type="button"
      :aria-expanded="expanded"
      :aria-label="tr('试听设置')"
      :title="tr('试听设置')"
      @click="expanded = !expanded"
    >
      <AppIcon name="more" :size="21" />
    </button>
    <div class="audio-settings">
      <div class="detail-audio-volume">
        <GlisseControl
          v-if="surfaceStyle === 'glass'"
          class="detail-audio-glass-button"
          kind="button"
          icon-only
          :label="silent ? tr('取消静音') : tr('静音音频')"
          :icon="silent ? 'volume-off' : 'volume'"
          :aria-pressed="silent"
          @activate="toggleMute"
        />
        <button
          v-else
          type="button"
          class="audio-icon detail-audio-mute"
          :aria-label="silent ? tr('取消静音') : tr('静音音频')"
          :aria-pressed="silent"
          @click="toggleMute"
        >
          <AppIcon :name="silent ? 'volume-off' : 'volume'" :size="19" />
        </button>
        <label class="detail-audio-volume-label">
          <span class="detail-audio-volume-caption">{{ tr('音量') }}</span>
          <GlisseControl
            v-if="surfaceStyle === 'glass'"
            class="detail-audio-glass-range"
            kind="slider"
            :label="tr('音频音量')"
            :model-value="Math.round(volume * 100)"
            :min="0"
            :max="100"
            :step="1"
            :disabled="deviceVolume"
            :aria-valuetext="silent ? tr('已静音') : `${Math.round(volume * 100)}%`"
            @update:model-value="setVolumePercent"
          />
          <input
            v-else
            :value="Math.round(volume * 100)"
            class="audio-slider"
            :style="{ '--played': (silent ? 0 : volume * 100) + '%' }"
            type="range"
            min="0"
            max="100"
            step="1"
            :disabled="deviceVolume"
            :aria-label="tr('音频音量')"
            :aria-valuetext="silent ? tr('已静音') : `${Math.round(volume * 100)}%`"
            @input="changeVolume"
          />
        </label>

        <output aria-live="off">{{ silent ? tr('静音') : `${Math.round(volume * 100)}%` }}</output>
      </div>
      <div v-if="fillerSec > 0 || deviceVolume" class="audio-preferences">
        <label v-if="fillerSec > 0" class="detail-audio-preference"
          ><GlisseControl
            v-if="surfaceStyle === 'glass'"
            v-model="skipFiller"
            kind="switch"
            :label="tr('跳过前置静音')"
          /><input v-else v-model="skipFiller" class="checkbox checkbox-xs" type="checkbox" />{{
            tr('跳过前置静音')
          }}</label
        >

        <p v-if="deviceVolume">{{ tr('此浏览器的音量由设备控制，请使用系统音量键。') }}</p>
      </div>
    </div>
    <slot name="close" />
    <p v-if="error" class="audio-error" role="alert">{{ error }} <slot name="fallback" /></p>
  </section>
</template>
<style scoped src="./audioBar.css"></style>
