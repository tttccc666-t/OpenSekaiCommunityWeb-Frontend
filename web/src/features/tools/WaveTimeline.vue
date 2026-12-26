<script setup lang="ts">
import { tr } from '../../i18n';

import { computed, ref, onMounted, onBeforeUnmount, watch } from 'vue';
import { timecode } from './analysis';
import { meterGrid, type Attack, type Clock, type Meter } from './engine/timing';
import { motion, theme } from '../../lib/preferences';
import BeatHandles from './BeatHandles.vue';
import type { LiveTiming } from './useLiveTiming';
const p = defineProps<{
  audio: AudioBuffer;
  padding: number;
  clock: Clock;
  meters?: Meter[];
  cursor: number;
  hits: Attack[];
  zoom: number;
  scan: number | null;
  beats: boolean;
  live?: LiveTiming;
}>();
const emit = defineEmits<{ seek: [value: number]; pause: [] }>();
const width = ref(0);
const canvas = ref<HTMLCanvasElement>();
const bars = computed(() => meterGrid(p.meters));
const duration = computed(() => p.padding + p.audio.duration);
const span = computed(() => Math.min(p.zoom || Infinity, duration.value));
const left = computed(() =>
  Math.max(
    0,
    Math.min(duration.value - span.value, Math.floor(p.cursor / span.value) * span.value),
  ),
);
const xPos = computed(() => ((p.cursor - left.value) / span.value) * 100);
let observer: ResizeObserver | undefined;
let palette: MutationObserver | undefined;
let frame = 0;
function requestDraw() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(draw);
}
function draw() {
  const el = canvas.value,
    ctx = el?.getContext('2d');
  if (!el || !ctx || !el.clientWidth) return;
  const w = el.clientWidth,
    h = el.clientHeight,
    dpr = Math.min(devicePixelRatio || 1, 2);
  el.width = w * dpr;
  width.value = w;
  el.height = h * dpr;
  ctx.scale(dpr, dpr);
  const base = left.value,
    dt = span.value / w;
  const x = (t: number) => (t - base) / dt;
  const style = getComputedStyle(el),
    color = style.color;
  const fg = style.getPropertyValue('--color-base-content');
  if (p.padding > base) {
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.12;
    ctx.fillRect(0, 0, x(p.padding), h);
    ctx.globalAlpha = 1;
    ctx.fillRect(x(p.padding) - 1, 0, 2, h);
    if (x(p.padding) > 72) {
      ctx.textAlign = 'left';
      ctx.fillText(tr('前置静音'), 8, h - 14);
    }
  }
  const beats: { position: number; downbeat: boolean }[] = [];
  if (p.beats && !p.live) {
    const firstTick = Math.max(0, p.clock.tick(base));
    const lastTick = p.clock.tick(base + span.value);
    const first = bars.value.atTick(firstTick).measure;
    const last = bars.value.atTick(lastTick).measure;
    // At full-song zoom, thin by whole measures, never by an arbitrary beat stride.
    const step = Math.max(1, Math.ceil(((last - first + 1) * 7) / w));
    for (let m = Math.ceil(first / step) * step; m <= last; m += step) {
      const { start, length, beatLength } = bars.value.atMeasure(m);
      const stop = Math.min(start + length - 1, lastTick);
      const firstBeat = Math.max(0, Math.ceil((firstTick - start) / beatLength));
      if (step > 1 && firstBeat > 0) continue;
      for (let tick = start + firstBeat * beatLength; tick <= stop && beats.length < w; ) {
        const position = x(p.clock.seconds(tick));
        beats.push({ position, downbeat: tick === start });
        if (step > 1 || x(p.clock.seconds(tick + beatLength)) - position < 7) break;
        tick += beatLength;
      }
    }
    ctx.fillStyle = color;
    for (const { position, downbeat } of beats) {
      ctx.globalAlpha = downbeat ? 0.6 : 0.16;
      ctx.fillRect(position - (downbeat ? 1 : 0.5), 29, downbeat ? 2 : 1, h - 43);
    }
  }
  ctx.globalAlpha = 0.77;
  ctx.fillStyle = fg;
  ctx.font = '12px system-ui';
  ctx.textAlign = 'center';
  const stamp = (time: number) =>
    timecode(time, true)
      .replace(/(\.\d*?)0+$/, '$1')
      .replace(/\.$/, '');
  const end = base + span.value;
  const firstLabel = stamp(base),
    lastLabel = stamp(end);
  const firstWidth = ctx.measureText(firstLabel).width,
    lastWidth = ctx.measureText(lastLabel).width;
  ctx.fillText(firstLabel, firstWidth / 2 + 9, 18);
  ctx.fillText(lastLabel, w - lastWidth / 2 - 9, 18);
  const spacing = dt * 76;
  const interval =
    [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 20, 30, 60, 120, 300, 600].find((n) => n >= spacing) ??
    span.value;
  // Align the ruler to real seconds and keep the two endpoint labels unobstructed.
  for (let i = Math.ceil(base / interval); i * interval < end; i++) {
    const at = i * interval,
      pos = x(at),
      label = stamp(at),
      half = ctx.measureText(label).width / 2;
    if (pos - half < firstWidth + 20 || pos + half > w - lastWidth - 20) continue;
    ctx.fillText(label, pos, 18);
    ctx.fillRect(pos, 24, 1, 6);
  }
  const data = Array.from({ length: Math.min(2, p.audio.numberOfChannels) }, (_, i) =>
    p.audio.getChannelData(i),
  );
  const samples = dt * p.audio.sampleRate;
  const start = (base - p.padding) * p.audio.sampleRate,
    mid = h * 0.51;
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.86;
  // A bounded peak pass per viewport, never per playback frame.
  for (let i = 0; i < w; i++) {
    const from = Math.max(0, Math.floor(start + i * samples)),
      to = Math.min(p.audio.length, Math.ceil(start + (i + 1) * samples));
    let peak = 0;
    for (const channel of data)
      for (let k = from; k < to; k += Math.max(1, Math.floor(samples / 1600)))
        peak = Math.max(peak, Math.abs(channel[k]));
    const a = Math.max(0.6, peak ** 0.76 * h * 0.27);
    ctx.fillRect(i, mid - a, 1, 2 * a);
  }
  ctx.globalAlpha = 1;
  if (p.beats) {
    ctx.fillStyle = '#eb8935';
    for (const hit of p.hits) {
      if (hit.time < base || hit.time > base + span.value) continue;
      ctx.beginPath();
      ctx.arc(x(hit.time), h - 35, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#0cb99c';
    for (const { position, downbeat } of beats) {
      const r = downbeat ? 4 : 2.5;
      ctx.save();
      ctx.translate(position, h - 14);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.restore();
    }
  }
}
watch(
  () => p.hits,
  (hits) => {
    if (
      hits.length &&
      motion.value !== 'reduced' &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      canvas.value?.parentElement?.querySelector('.sweep')?.animate(
        [
          { transform: 'translateX(-100%)', opacity: 1 },
          { transform: 'translateX(0)', opacity: 0 },
        ],
        { duration: 850, easing: 'ease-out' },
      );
    }
  },
);
watch(
  [
    left,
    span,
    bars,
    () => p.audio,
    () => p.hits,
    () => p.clock,
    () => p.padding,
    () => p.beats,
    () => p.live,
    theme,
  ],
  requestDraw,
);
onMounted(() => {
  observer = new ResizeObserver(requestDraw);
  observer.observe(canvas.value!);
  palette = new MutationObserver(requestDraw);
  palette.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme', 'style'],
  });
  requestDraw();
});
onBeforeUnmount(() => {
  observer?.disconnect();
  palette?.disconnect();
  cancelAnimationFrame(frame);
});
</script>
<template>
  <div class="timeline">
    <canvas ref="canvas" aria-hidden="true" />
    <i class="sweep" aria-hidden="true"></i>
    <i class="needle" :style="{ left: xPos + '%' }"></i>
    <i
      v-if="scan !== null && motion !== 'reduced'"
      class="scan"
      :style="{ left: scan * 100 + '%' }"
    ></i>
    <input
      type="range"
      min="0"
      :max="span"
      step=".001"
      :value="cursor - left"
      :aria-label="tr('波形定位')"
      :aria-valuetext="timecode(cursor, true)"
      @input="emit('seek', left + ($event.target as HTMLInputElement).valueAsNumber)"
    />
    <BeatHandles
      v-if="live && width"
      :live
      :width
      :left
      :span
      :meters
      @pause="emit('pause')"
      @seek="emit('seek', $event)"
    />
  </div>
</template>
<style scoped>
.sweep {
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0;
  background: linear-gradient(90deg, transparent 74%, #19ccaf44);
  border-right: 2px solid #18b5a4;
}
.timeline {
  position: relative;
  overflow: hidden;
  border-radius: 16px;
  color: var(--color-primary);
  background: color-mix(in srgb, currentColor 8%, var(--color-base-100));
}
.timeline:focus-within {
  outline: 2px solid currentColor;
}
canvas {
  display: block;
  height: clamp(172px, 22vh, 252px);
  width: 100%;
  color: inherit;
}
.timeline input {
  position: absolute;
  inset: 0;
  opacity: 0;
  appearance: none;
  cursor: crosshair;
  width: 100%;
  height: 100%;
  margin: 0;
  touch-action: pan-y;
}
.timeline input::-webkit-slider-thumb {
  appearance: none;
  width: 1px;
  height: 100%;
}
.timeline input::-moz-range-thumb {
  width: 1px;
  border: none;
}
.needle,
.scan {
  position: absolute;
  top: 29px;
  bottom: 4px;
  width: 2px;
  background: currentColor;
  pointer-events: none;
}
.needle:before {
  content: '';
  position: absolute;
  left: -1px;
  top: -4px;
  border-left: 10px solid currentColor;
  border-block: 6px solid transparent;
}
.scan {
  top: 0;
  bottom: 0;
  background: #16caae;
  box-shadow: 0 0 14px #15c3ab;
  transition: left 0.12s linear;
}
@media (prefers-reduced-motion: reduce) {
  .scan {
    display: none;
  }
}
</style>
