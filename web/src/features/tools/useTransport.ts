import { ref, computed, onBeforeUnmount, watch, type Ref } from 'vue';
import type { Clock } from './engine/timing';

interface Loop {
  start: number;
  end: number;
  clicks: number[];
}
// Measure age in playback time, not from the metronome's look-ahead scheduler.
export function beatPulse(clock: Clock, seconds: number, rate: number, clicks?: number[]) {
  let last = -Infinity;
  if (clicks) {
    // Audition loops can include swing, rests and preview-only timing changes.
    for (const at of clicks) if (at <= seconds && at > last) last = at;
  } else {
    let beat = Math.floor(clock.tick(seconds) / 480) * 480;
    // The inverse clock rounds to the nearest tick, sometimes just ahead of playback.
    if (clock.seconds(beat) > seconds) beat -= 480;
    if (beat >= 0) last = clock.seconds(beat);
  }
  return Math.max(0, 1 - (seconds - last) / (rate * 0.15));
}

export function useTransport(
  audio: Ref<AudioBuffer | null>,
  padding: Ref<number>,
  clock: Ref<Clock>,
  filler: Ref<boolean>,
) {
  const cursor = ref(0),
    pulse = ref(0),
    playing = ref(false),
    metro = ref(false),
    speed = ref('1'),
    playError = ref('');
  const duration = computed(() => (audio.value ? audio.value.duration + padding.value : 0));
  let context: AudioContext | undefined,
    source: AudioBufferSourceNode | undefined,
    bus: GainNode | undefined;
  let start = 0,
    rate = 1,
    frame = 0,
    serial = 0,
    loop: Loop | undefined,
    scheduledUntil = 0;
  const position = () =>
    context && playing.value
      ? Math.min(duration.value, Math.max(0, (context.currentTime - start) * rate))
      : cursor.value;
  function pause() {
    serial++;
    cursor.value = position();
    playing.value = false;
    pulse.value = 0;
    cancelAnimationFrame(frame);
    source?.stop();
    bus?.disconnect();
    source = undefined;
    bus = undefined;
    loop = undefined;
  }
  function schedule(ctx: AudioContext, at: number, strong = false) {
    if (!bus || at < cursor.value - 0.02 || at >= duration.value) return;
    const node = ctx.createOscillator(),
      volume = ctx.createGain();
    const time = Math.max(ctx.currentTime, start + at / rate);
    node.frequency.value = strong ? 1320 : 880;
    volume.gain.setValueAtTime(0.21, time);
    volume.gain.exponentialRampToValueAtTime(0.001, time + 0.055);
    node.connect(volume).connect(bus);
    node.start(time);
    node.stop(time + 0.06);
  }
  function draw() {
    if (!context || !playing.value) return;
    cursor.value = position();
    if (loop && cursor.value >= loop.end) {
      void play(loop);
      return;
    }
    if (cursor.value >= duration.value) {
      pause();
      return;
    }
    if (!filler.value) pulse.value = beatPulse(clock.value, cursor.value, rate, loop?.clicks);
    const end = cursor.value + 0.16 * rate;
    if (loop) {
      for (const t of loop.clicks) if (t >= scheduledUntil && t < end) schedule(context, t);
    } else if (metro.value && !filler.value) {
      const grid = clock.value;
      const first = Math.max(0, Math.floor(grid.tick(scheduledUntil) / 480) * 480);
      for (let index = 0; index <= 16; index++) {
        const tick = first + index * 480;
        const at = grid.seconds(tick);
        if (at >= end) break;
        if (at >= scheduledUntil) schedule(context, at, tick % 1920 === 0);
      }
    }
    scheduledUntil = end;
    frame = requestAnimationFrame(draw);
  }
  async function play(segment?: Loop) {
    pause();
    if (!audio.value) return;
    const id = serial;
    try {
      const ctx = (context ??= new AudioContext());
      if (ctx.state !== 'running') await ctx.resume();
      if (id !== serial || !audio.value) return;
      loop = segment;
      if (segment) cursor.value = segment.start;
      else if (cursor.value >= duration.value) cursor.value = 0;
      scheduledUntil = cursor.value;
      rate = Number(speed.value);
      start = ctx.currentTime - cursor.value / rate;
      bus = ctx.createGain();
      bus.connect(ctx.destination);
      source = ctx.createBufferSource();
      source.buffer = audio.value;
      source.playbackRate.value = rate;
      source.connect(bus);
      source.start(
        ctx.currentTime + Math.max(0, padding.value - cursor.value) / rate,
        Math.max(0, cursor.value - padding.value),
      );
      playing.value = true;
      playError.value = '';
      draw();
    } catch {
      if (id === serial) {
        pause();
        playError.value = '无法播放，请检查浏览器音频权限。';
      }
    }
  }
  function seek(seconds: number) {
    const resume = playing.value;
    pause();
    cursor.value = Math.min(duration.value, Math.max(0, seconds));
    if (resume && cursor.value < duration.value) void play();
  }
  function reset() {
    pause();
    cursor.value = 0;
    playError.value = '';
  }
  watch([audio, padding], reset, { flush: 'sync' });
  watch(speed, () => {
    if (playing.value) void play(loop);
  });
  onBeforeUnmount(() => {
    pause();
    void context?.close();
  });
  return { cursor, playing, pulse, metro, speed, playError, duration, pause, play, seek, reset };
}
