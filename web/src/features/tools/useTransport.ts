import { ref, computed, onBeforeUnmount, watch, type Ref } from 'vue';
import { meterGrid, type Clock, type Meter } from './engine/timing';

interface Loop {
  start: number;
  end: number;
  clicks?: number[];
}
type Cue = { at: number; pitch: number; gain: number; flick: boolean };
export interface Audition {
  // Editor-only clock for a score opened without its recording. The timing
  // and padding tools never supply it and continue to require real audio.
  scoreLength?: Ref<number>;
  music: Ref<number>;
  effects: Ref<number>;
  cues: Ref<(from: number, until: number) => Cue[]>;
}
const commonTime = meterGrid();

// Measure age in playback time, not from the metronome's look-ahead scheduler.
export function beatPulse(
  clock: Clock,
  seconds: number,
  rate: number,
  clicks?: number[],
  bars = commonTime,
) {
  let last = -Infinity;
  if (clicks) {
    // Audition loops can include swing, rests and preview-only timing changes.
    for (const at of clicks) if (at <= seconds && at > last) last = at;
  } else {
    let beat = bars.beatAt(Math.max(0, clock.tick(seconds))).start;
    // The inverse clock rounds to the nearest tick, sometimes just ahead of playback.
    if (clock.seconds(beat) > seconds) beat = beat > 0 ? bars.beatAt(beat - 1).start : -1;
    if (beat >= 0) last = clock.seconds(beat);
  }
  return Math.max(0, 1 - (seconds - last) / (rate * 0.15));
}

export function metronomeBeats(
  clock: Clock,
  bars: ReturnType<typeof meterGrid>,
  from: number,
  until: number,
  clicks?: number[],
) {
  const result: { at: number; strong: boolean }[] = [];
  if (clicks) {
    // Keep preview-only timing and rests intact; accent only actual bar boundaries.
    for (const at of clicks) {
      if (at < from || at >= until) continue;
      const tick = clock.tick(at);
      result.push({ at, strong: tick >= 0 && bars.atTick(tick).offset === 0 });
    }
    return result;
  }
  let beat = bars.beatAt(Math.max(0, clock.tick(from)));
  // Bound scheduling even with extreme imported tempos or tiny meter divisions.
  for (let index = 0; index <= 16; index++) {
    const at = clock.seconds(beat.start);
    if (at >= until) break;
    if (at >= from) result.push({ at, strong: beat.downbeat });
    beat = bars.beatAt(beat.next);
  }
  return result;
}

export function useTransport(
  audio: Ref<AudioBuffer | null>,
  padding: Ref<number>,
  clock: Ref<Clock>,
  filler: Ref<boolean>,
  meters?: Ref<Meter[]>,
  audition?: Audition,
) {
  const bars = computed(() => meterGrid(meters?.value));
  const cursor = ref(0),
    pulse = ref(0),
    playing = ref(false),
    metro = ref(false),
    speed = ref('1'),
    playError = ref('');
  const duration = computed(() =>
    audio.value ? audio.value.duration + padding.value : (audition?.scoreLength?.value ?? 0),
  );
  let context: AudioContext | undefined,
    source: AudioBufferSourceNode | undefined,
    musicBus: GainNode | undefined,
    bus: GainNode | undefined;
  if (audition)
    watch(audition.music, (level) => {
      if (musicBus && context)
        musicBus.gain.setTargetAtTime(level / 100, context.currentTime, 0.012);
    });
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
    musicBus?.disconnect();
    musicBus = undefined;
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
    const release = time + (strong ? 0.08 : 0.05);
    node.type = strong ? 'triangle' : 'sine';
    node.frequency.value = strong ? 1320 : 880;
    volume.gain.setValueAtTime(strong ? 0.27 : 0.18, time);
    volume.gain.exponentialRampToValueAtTime(0.001, release);
    node.connect(volume).connect(bus);
    node.start(time);
    node.stop(release + 0.005);
  }
  function hit(ctx: AudioContext, cue: Cue) {
    if (!bus || !audition || cue.at < cursor.value - 0.02 || cue.at >= duration.value) return;
    const node = ctx.createOscillator(),
      gain = ctx.createGain();
    const when = Math.max(ctx.currentTime, start + cue.at / rate);
    const stop = when + (cue.flick ? 0.11 : 0.065);
    node.type = 'triangle';
    node.frequency.setValueAtTime(cue.pitch, when);
    node.frequency.exponentialRampToValueAtTime(cue.pitch * (cue.flick ? 2.4 : 0.55), stop);
    gain.gain.setValueAtTime(Math.max(0.0002, cue.gain * audition.effects.value * 0.0026), when);
    gain.gain.exponentialRampToValueAtTime(0.0001, stop);
    node.connect(gain).connect(bus);
    node.start(when);
    node.stop(stop + 0.003);
  }
  function draw() {
    if (!context || !playing.value) return;
    cursor.value = position();
    if (loop && cursor.value >= loop.end) {
      if (!source?.loop) {
        void play(loop);
        return;
      }
      // Let Web Audio loop sample-accurately, independently of display refresh.
      const length = loop.end - loop.start;
      const elapsed = (context.currentTime - start) * rate;
      start += (Math.max(1, Math.floor((elapsed - loop.start) / length)) * length) / rate;
      cursor.value = position();
      scheduledUntil = loop.start;
    }
    if (cursor.value >= duration.value) {
      pause();
      return;
    }
    if (!filler.value)
      pulse.value = beatPulse(clock.value, cursor.value, rate, loop?.clicks, bars.value);
    const end = cursor.value + 0.16 * rate;
    if (audition && audition.effects.value > 0) {
      const to = loop ? Math.min(end, loop.end) : end;
      for (const cue of audition.cues.value(scheduledUntil, to)) hit(context, cue);
    }
    if (loop?.clicks || (metro.value && !filler.value)) {
      const clicks = metronomeBeats(
        clock.value,
        bars.value,
        scheduledUntil,
        loop ? Math.min(end, loop.end) : end,
        loop?.clicks,
      );
      for (const { at, strong } of clicks) schedule(context, at, strong);
    }
    scheduledUntil = end;
    frame = requestAnimationFrame(draw);
  }
  async function play(segment?: Loop, resumeAt?: number) {
    pause();
    if (!(duration.value > 0)) return;
    const id = serial;
    try {
      const ctx = (context ??= new AudioContext());
      if (ctx.state !== 'running') await ctx.resume();
      if (id !== serial || !(duration.value > 0)) return;
      loop = segment;
      if (segment)
        cursor.value =
          resumeAt !== undefined && resumeAt >= segment.start && resumeAt < segment.end
            ? resumeAt
            : segment.start;
      else if (cursor.value >= duration.value) cursor.value = 0;
      scheduledUntil = cursor.value;
      rate = Number(speed.value);
      start = ctx.currentTime - cursor.value / rate;
      bus = ctx.createGain();
      bus.connect(ctx.destination);
      if (audio.value) {
        source = ctx.createBufferSource();
        source.buffer = audio.value;
        if (audition && segment && segment.end > segment.start && padding.value === 0) {
          source.loop = true;
          source.loopStart = segment.start;
          source.loopEnd = segment.end;
        }
        source.playbackRate.value = rate;
        if (audition) {
          musicBus = ctx.createGain();
          musicBus.gain.value = audition.music.value / 100;
          source.connect(musicBus).connect(bus);
        } else source.connect(bus);
        source.start(
          ctx.currentTime + Math.max(0, padding.value - cursor.value) / rate,
          Math.max(0, cursor.value - padding.value),
        );
      }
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
    if (playing.value) void play(loop, position());
  });
  onBeforeUnmount(() => {
    pause();
    void context?.close();
  });
  return { cursor, playing, pulse, metro, speed, playError, duration, pause, play, seek, reset };
}
