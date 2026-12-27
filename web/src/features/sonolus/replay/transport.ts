import { nextTick, ref, useTemplateRef, onBeforeUnmount, watch } from 'vue';
import type { ReplayData } from './decode';
import { usePlaybackFocus } from '../../../lib/playbackFocus';
import { replaySound } from './sound';
import { replayMusic, useSampleClock } from './music';

export const formatTime = (sec: number, precise = false) => {
  const ms = Math.max(0, precise ? Math.round(sec * 1000) : Math.floor(sec) * 1000);
  return (
    Math.floor(ms / 60000) +
    ':' +
    String(Math.floor(ms / 1000) % 60).padStart(2, '0') +
    (precise ? '.' + String(ms % 1000).padStart(3, '0') : '')
  );
};
const syncKey = 'ojsk.replay.audio-delay-ms';

function readDelay() {
  try {
    const ms = Number(localStorage.getItem(syncKey));
    if (Number.isInteger(ms) && Math.abs(ms) <= 1000) return ms;
  } catch {
    // Storage may be disabled in a private browser.
  }
  return 0;
}

export function useTransport(run: ReplayData) {
  const audio = useTemplateRef<HTMLAudioElement>('audio');
  const focus = usePlaybackFocus(pause);
  const sounds = replaySound(run);
  let music = useSampleClock(run, navigator.userAgent) ? replayMusic(run) : undefined;
  let clock: ReturnType<ReturnType<typeof replayMusic>['start']> | undefined;
  const stream = ref(music ? undefined : run.media);
  const preparing = ref(false);
  const retry = ref(false);
  const effects = ref(run.options[3] === 0 ? 0 : 70);
  const playing = ref(false),
    silent = ref(false),
    muted = ref(false);
  const time = ref(0),
    rate = ref(1);
  const a = ref<number>(),
    b = ref<number>();
  let frame = 0,
    watchdog = 0,
    lastFrame = 0,
    anchor = 0,
    stamp = 0,
    sequence = 0;
  let syncing = false;
  let positioned = false;
  const delay = ref(readDelay());
  let waiting = 0;
  // The converter stores fillerSec in bgmOffset. Chart time 0 is at
  // +fillerSec in the file, i.e. the file starts at -fillerSec on the chart.
  // A positive correction delays the song, not the recorded judgments.
  // Convert wall-clock milliseconds to file seconds at the current speed.
  const bgmStart = () => -run.level.bgmOffset + (delay.value * speed()) / 1000;
  const speed = () => Math.max(0.25, Math.min(4, rate.value * run.options[0]));
  const limit = (sec: number) => Math.max(0, Math.min(run.duration, sec));
  const reset = () => {
    stamp = performance.now();
    anchor = time.value;
    waiting = 0;
  };
  function stopSegment() {
    sequence++;
    syncing = false;
    preparing.value = false;
    clock = undefined;
    music?.stop();
    audio.value?.pause();
  }
  function pause() {
    playing.value = false;
    focus.release();
    sounds.reset(time.value, time.value === 0);
    stopSegment();
    cancelAnimationFrame(frame);
    window.clearInterval(watchdog);
  }
  function fallback() {
    if (music) return;
    sequence++;
    silent.value = true;
    audio.value?.pause();
    syncing = false;
    reset();
  }
  function align() {
    const el = audio.value;
    if (music || !el?.readyState || silent.value || (playing.value && (!syncing || positioned)))
      return;
    const position = time.value - bgmStart();
    if (position < 0) return;
    if (position >= el.duration) {
      sequence++;
      el.pause();
      syncing = false;
      reset();
      return;
    }
    try {
      if (Math.abs(el.currentTime - position) > 0.001) el.currentTime = position;
      // A decoder may silently ignore a seek made before it has data.
      positioned = Math.abs(el.currentTime - position) < 0.08;
    } catch {
      // Some media cannot seek at HAVE_METADATA. Retry on the next frame.
    }
  }

  function startStream(): void {
    music?.dispose();
    music = undefined;
    clock = undefined;
    preparing.value = false;
    // Let Vue set src exactly once: a second assignment aborts play() on WebKit.
    stream.value = run.media;
    const segment = ++sequence;
    void nextTick(() => {
      if (playing.value && segment === sequence) startSound();
    });
  }
  function startSound(): void {
    if (music) {
      const ctx = sounds.unlock(true);
      if (!ctx) return startStream();
      const segment = ++sequence;
      const track = music;
      preparing.value = true;
      void track
        .prepare(ctx)
        .then(() => {
          if (segment !== sequence) return;
          preparing.value = false;
          clock = track.start(ctx, time.value, bgmStart(), speed(), muted.value);
          sounds.schedule(
            time.value,
            speed(),
            b.value ?? run.duration,
            time.value + 0.4 * speed(),
            clock.at(time.value),
          );
        })
        .catch(() => {
          if (segment === sequence) startStream();
        });
      return;
    }
    const el = audio.value;
    const position = time.value - bgmStart();
    if (!el || silent.value || syncing || position >= el.duration) return;
    if (position < 0) {
      // A device delay may put file zero after chart zero. Unlock the
      // element in this tap; seek back to the real start before unmuting.
      if (delay.value > 0 && run.level.bgmOffset >= 0) {
        el.muted = true;
        void el.play().catch(() => {}); // normal startup below handles errors
      }
      return;
    }
    const session = ++sequence;
    syncing = true;
    positioned = false;
    waiting = performance.now();
    try {
      el.playbackRate = speed();
      align();
      // Keep play() in the tap, but do not let an unpositioned stream play
      // its beginning while loading the requested offset.
      el.muted = muted.value || !positioned || el.seeking;
      void el.play().catch((error) => {
        if (session !== sequence) return;
        if (error?.name === 'NotAllowedError') {
          pause();
          retry.value = true;
        } else fallback();
      });
    } catch {
      fallback();
    }
  }
  function seek(sec: number) {
    if (!Number.isFinite(sec)) return;
    stopSegment();
    time.value = limit(sec);
    sounds.reset(time.value);
    reset();
    if (playing.value) startSound();
  }
  function onWaiting() {
    if (!music && playing.value) sounds.reset(time.value, time.value === 0);
  }
  function checkEnd() {
    if (playing.value && a.value != null && b.value != null && time.value >= b.value) seek(a.value);
    if (time.value >= run.duration) pause();
  }
  function advance(now: number) {
    if (!playing.value) return;
    if (music) {
      if (!clock) return;
      // Calls and audio-route changes can interrupt WebKit without hiding
      // the page. Never advance silently or leave a frozen “pause” button.
      if (!clock.running()) {
        if (!waiting) waiting = now;
        else if (now - waiting > 1500) {
          pause();
          retry.value = true;
        }
        return;
      }
      waiting = 0;
      time.value = limit(Math.max(time.value, clock.read()));
      checkEnd();
      if (clock && playing.value)
        sounds.schedule(time.value, speed(), b.value ?? run.duration, 0, clock.at(time.value));
      return;
    }
    const el = audio.value;
    if (syncing && !positioned && !el?.seeking) align();
    const start = bgmStart();
    const soundTime = time.value - start;
    let advancing = false;
    const useClock =
      !el || silent.value || soundTime < 0 || soundTime >= el.duration || (el.ended && !syncing);
    if (useClock) {
      if (el?.ended && !silent.value && soundTime >= 0 && soundTime < el.duration) {
        time.value = limit(el.duration + start);
        reset();
      }
      time.value = limit(anchor + (Math.max(0, now - stamp) / 1000) * speed());
      if (soundTime < 0 && time.value >= start) startSound();
    } else if (positioned && !el.paused && !el.seeking && el.readyState >= 2) {
      // The media clock can be advancing for several frames before WebKit
      // settles play(). Sample it directly; never integrate a second clock.
      if (syncing) {
        syncing = false;
        el.muted = muted.value;
      }
      // WebKit can keep reporting HAVE_CURRENT_DATA while actually playing.
      // A moving media position is also valid evidence for scheduling hits.
      advancing = start + el.currentTime > time.value;
      time.value = limit(start + el.currentTime);
      reset();
    } else if (waiting && now - waiting > 8000) fallback();
    else if (!syncing && el.paused) pause();
    else if (!waiting) waiting = now;
    checkEnd();
    if (
      playing.value &&
      !syncing &&
      (useClock || advancing || (!el.seeking && el.readyState >= 3))
    ) {
      // The first canvas upload can block JS after the song starts. Let Web
      // Audio handle the opening cues, only up to data already in the buffer.
      const rate = speed();
      const intro = 0.4 * rate;
      let through = 0;
      if (!useClock && time.value > 0 && time.value < intro) {
        const ranges = el.buffered;
        for (let i = 0; i < ranges.length; i++) {
          if (ranges.start(i) <= el.currentTime && ranges.end(i) > el.currentTime) {
            through = Math.min(intro, ranges.end(i) + start);
            break;
          }
        }
      }
      sounds.schedule(time.value, rate, b.value ?? run.duration, through);
    }
  }
  function renderFrame() {
    lastFrame = performance.now();
    advance(lastFrame);
    if (playing.value) frame = requestAnimationFrame(renderFrame);
  }
  function play() {
    if (playing.value) return;
    if (a.value != null && b.value != null && (time.value < a.value || time.value >= b.value))
      seek(a.value);
    else if (time.value >= run.duration) seek(0);
    focus.claim();
    retry.value = false;
    if (!music) sounds.unlock();
    playing.value = true;
    reset();
    startSound();
    lastFrame = performance.now();
    frame = requestAnimationFrame(renderFrame);
    // Compositing may hold the first frames while media already plays.
    // Only sample a missed frame; never run a separate playback clock.
    watchdog = window.setInterval(() => {
      const now = performance.now();
      if (now - lastFrame >= 36) advance(now);
    }, 20);
  }
  function toggle() {
    if (playing.value) pause();
    else play();
  }
  function step(direction: number) {
    pause();
    seek(time.value + direction / 60);
  }
  function clear() {
    a.value = b.value = undefined;
  }
  function jump(target: number) {
    const start = limit(target - 0.85);
    if (a.value != null && b.value != null && (start < a.value || target >= b.value)) clear();
    seek(start);
    play();
  }
  function markA() {
    a.value = Math.min(time.value, run.duration - 0.05);
    if (b.value != null && b.value <= a.value + 0.04) b.value = undefined;
  }
  function markB() {
    if (time.value < 0.05) return;
    if (a.value == null || a.value >= time.value - 0.04) a.value = 0;
    b.value = time.value;
    seek(a.value);
  }
  function practice(start: number, end: number) {
    if (!Number.isFinite(start) || !Number.isFinite(end) || limit(end) - limit(start) < 0.05)
      return;
    a.value = limit(start);
    b.value = limit(end);
    seek(a.value);
    play();
  }
  watch(
    delay,
    (ms) => {
      try {
        localStorage.setItem(syncKey, String(ms));
      } catch {
        // Keep the correction for this player only.
      }
      seek(time.value);
    },
    { flush: 'sync' },
  );
  watch(rate, () => {
    if ((music || delay.value) && playing.value) {
      seek(time.value);
      return;
    }
    sounds.reset(time.value, time.value === 0);
    reset();
    if (audio.value) audio.value.playbackRate = speed();
  });
  watch(
    [effects, muted],
    () => {
      music?.mute(muted.value);
      if (audio.value && !syncing && time.value >= bgmStart()) audio.value.muted = muted.value;
      sounds.setLevel(muted.value ? 0 : effects.value, time.value);
      if (playing.value && effects.value && !muted.value) sounds.unlock();
    },
    { immediate: true, flush: 'sync' },
  );
  onBeforeUnmount(() => {
    pause();
    music?.dispose();
    sounds.dispose();
    if (audio.value) {
      audio.value.removeAttribute('src');
      audio.value.load();
    }
  });
  return {
    stream,
    preparing,
    retry,
    time,
    rate,
    playing,
    silent,
    muted,
    effects,
    delay,
    practice,
    align,
    onWaiting,
    a,
    b,
    seek,
    play,
    pause,
    toggle,
    step,
    clear,
    markA,
    markB,
    jump,
    fallback,
  };
}
