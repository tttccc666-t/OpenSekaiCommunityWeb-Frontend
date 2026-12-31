<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import UiButton from '../../components/UiButton.vue';
import AppIcon from '../../components/AppIcon.vue';
import { tr } from '../../i18n';
import { motion } from '../../lib/preferences';
import { usePlaybackFocus } from '../../lib/playbackFocus';

const emit = defineEmits<{ close: [] }>();
const reduced =
  motion.value === 'reduced' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const fly = !reduced && Math.random() < 0.25;
const probe = document.createElement('video');
const webm =
  !probe.canPlayType('video/mp4; codecs="avc1.4D401F, mp4a.40.2"') &&
  probe.canPlayType('video/webm; codecs="vp8, vorbis"');
const url = '/web-api/cover.php?plaza=' + (fly ? 'fly' : 'festival') + (webm ? '-webm-v1' : '-v1');
const video = ref<HTMLVideoElement>();
const portrait = ref<HTMLCanvasElement>();
const muted = ref(true),
  blocked = ref(false),
  ready = ref(false);
let timer: ReturnType<typeof setTimeout>,
  frame = 0;
let disposed = false;
const focus = usePlaybackFocus(() => {
  if (video.value) video.value.muted = muted.value = true;
});

function close() {
  if (disposed) return;
  disposed = true;
  cancelAnimationFrame(frame);
  clearTimeout(timer);
  video.value?.pause();
  focus.release();
  emit('close');
}

// Both planes share one video frame: no alpha-codec dependency or second clock.
function paintPlayer(v: HTMLVideoElement, output: HTMLCanvasElement) {
  const width = v.videoWidth,
    height = v.videoHeight / 2;
  if (width !== 528 || height !== 400) return close();
  const scratch = document.createElement('canvas');
  scratch.width = output.width = width;
  scratch.height = height * 2;
  output.height = height;
  const input = scratch.getContext('2d', { willReadFrequently: true });
  const result = output.getContext('2d');
  if (!input || !result) return close();
  let tick = -1;
  const paint = () => {
    if (disposed) return;
    try {
      const time = v.currentTime;
      const index = Math.floor(time * 25);
      if (index !== tick && v.readyState >= 2) {
        input.drawImage(v, 0, 0);
        const pair = input.getImageData(0, 0, width, height * 2);
        const pixels = pair.data;
        const size = width * height * 4;
        for (let i = 0; i < size; i += 4) {
          const alpha = pixels[size + i]!;
          pixels[i + 3] = alpha <= 9 ? 0 : alpha >= 246 ? 255 : alpha;
        }
        result.putImageData(pair, 0, 0, 0, 0, width, height);
        tick = index;
      }
      if (Number.isFinite(v.duration) && v.duration > 0) {
        // Start well in frame even on low-power devices that require a manual play.
        const p = blocked.value ? 0.22 : Math.min(1, time / v.duration);
        const t = p + 0.075 * Math.sin(2 * Math.PI * p);
        output.style.transform =
          'translate3d(calc(' +
          (98 - 99 * t) +
          'vw - ' +
          (6 + 96 * t) +
          '%),' +
          (-12 - 17 * Math.sin(Math.PI * p) + 6 * Math.sin(3 * Math.PI * p)) +
          'vh,0)';
      }
      frame = requestAnimationFrame(paint);
    } catch {
      close();
    }
  };
  paint();
}
function loaded() {
  if (ready.value || disposed || !video.value) return;
  ready.value = true;
  if (fly && portrait.value) paintPlayer(video.value, portrait.value);
}
async function play(v: HTMLVideoElement) {
  try {
    await v.play();
    blocked.value = false;
  } catch {
    if (disposed) return;
    blocked.value = true;
    v.muted = muted.value = true;
    focus.release();
  }
}
function toggle() {
  const v = video.value;
  if (!v) return;
  v.muted = muted.value = !v.muted;
  if (!v.muted) focus.claim();
  else focus.release();
  if (v.paused) void play(v);
}
function escape(event: KeyboardEvent) {
  if (event.key === 'Escape' && !event.defaultPrevented) close();
}
function background() {
  if (document.hidden && ready.value) close();
}
onMounted(() => {
  const v = video.value!;
  v.muted = true;
  timer = setTimeout(close, 18000);
  document.addEventListener('keydown', escape);
  document.addEventListener('visibilitychange', background);
  void play(v);
});
onBeforeUnmount(() => {
  document.removeEventListener('keydown', escape);
  document.removeEventListener('visibilitychange', background);
  disposed = true;
  clearTimeout(timer);
  cancelAnimationFrame(frame);
  video.value?.pause();
});
</script>
<template>
  <aside
    class="new-year-greeting"
    :class="{ fly, ready: ready || blocked, reduced }"
    :aria-label="tr('新年快乐')"
    @keydown.esc.stop="close"
  >
    <video
      ref="video"
      :src="url"
      muted
      playsinline
      preload="auto"
      disablepictureinpicture
      disableremoteplayback
      aria-hidden="true"
      @loadeddata="loaded"
      @playing="loaded"
      @ended="close"
      @error="close"
    ></video>
    <canvas v-if="fly" ref="portrait" aria-hidden="true" />
    <div class="greeting-bar">
      <strong>{{ tr('新年快乐') }}</strong>
      <UiButton
        type="button"
        :aria-label="tr(blocked ? '播放' : muted ? '取消静音' : '静音音频')"
        :title="tr(blocked ? '播放' : muted ? '取消静音' : '静音音频')"
        class="greeting-control"
        layout-class="greeting-control"
        @click="toggle"
      >
        <AppIcon :name="blocked ? 'play' : muted ? 'volume-off' : 'volume'" />
      </UiButton>
      <UiButton
        type="button"
        class="greeting-control dismiss"
        layout-class="greeting-control dismiss"
        :aria-label="tr('关闭')"
        :title="tr('关闭')"
        @click="close"
      >
        <AppIcon name="close" />
      </UiButton>
    </div>
  </aside>
</template>
<style scoped>
.new-year-greeting {
  position: fixed;
  inset: auto max(20px, env(safe-area-inset-right))
    calc(var(--preview-space, 24px) + env(safe-area-inset-bottom)) auto;
  width: min(368px, calc(100vw - 36px), 60vh);
  z-index: 32;
  pointer-events: none;
  color: #fff4e1;
  visibility: hidden;
}
.new-year-greeting.ready {
  visibility: visible;
}
.new-year-greeting:not(.fly) {
  background: #291016;
  border: 1px solid #f9cd76;
  box-shadow:
    0 14px 42px #20061038,
    0 2px 6px #1a050a25;
  border-radius: 22px;
  overflow: hidden;
  aspect-ratio: 16 / 9;
  pointer-events: auto;
}
.new-year-greeting:not(.fly).ready:not(.reduced) {
  animation: greet 0.46s cubic-bezier(0.2, 0.7, 0.22, 1) both;
}
@keyframes greet {
  from {
    opacity: 0;
    transform: translateY(16px) scale(0.96);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
video {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.fly {
  width: fit-content;
  max-width: calc(100vw - 36px);
}
.fly video {
  position: absolute;
  width: 2px;
  height: 2px;
  opacity: 0.001;
}
canvas {
  position: fixed;
  inset: auto auto 0 0;
  width: min(78vw, 77vh, 860px);
  height: auto;
  aspect-ratio: 1.32;
  transform: translateX(110vw);
  will-change: transform;
  filter: drop-shadow(0 12px 16px #23050930);
  pointer-events: none;
}
.greeting-bar {
  display: flex;
  align-items: end;
  gap: 6px;
  padding: 10px;
  pointer-events: auto;
}
.greeting-bar strong {
  font-size: clamp(0.95rem, 1.45vw, 1.22rem);
  text-shadow: 0 1px 6px #1b0006;
  font-weight: 760;
  margin: 0 auto 3px 8px;
  overflow-wrap: anywhere;
}
.new-year-greeting:not(.fly) .greeting-bar {
  position: absolute;
  inset: 0;
  background: linear-gradient(transparent 70%, #22010be3);
}
.fly .greeting-bar {
  position: relative;
  background: rgb(51 17 19 / 90%);
  border: 1px solid #ffdf974d;
  backdrop-filter: blur(18px);
  border-radius: 32px;
  padding: 5px;
  align-items: center;
}
.fly .greeting-bar strong {
  margin: 0 4px 0 14px;
  font-size: 0.9375rem;
}
.greeting-control {
  flex: 0 0 auto;
  width: 40px;
  height: 40px;
}
button.greeting-control {
  display: grid;
  place-items: center;
  background: #33182591;
  backdrop-filter: blur(12px);
  border: 1px solid #ffffff47;
  color: white;
  cursor: pointer;
  border-radius: 50%;
}
button.greeting-control:is(:hover, :focus-visible) {
  background: #721d2b;
}
.new-year-greeting:not(.fly) .dismiss {
  position: absolute;
  top: 9px;
  right: 9px;
}
@media (max-width: 700px) {
  .new-year-greeting {
    right: max(12px, env(safe-area-inset-right));
    bottom: calc(var(--preview-space, 0px) + env(safe-area-inset-bottom) + 86px);
    width: min(75vw, 310px, 53vh);
    border-radius: 16px;
  }
  .new-year-greeting.fly {
    width: fit-content;
  }
}
</style>
