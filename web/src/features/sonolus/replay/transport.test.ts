// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { createApp, h, nextTick } from 'vue';
import { useTransport } from './transport';
import { useSampleClock } from './music';
import type { ReplayData } from './decode';

afterEach(() => {
  localStorage.removeItem('ojsk.replay.audio-delay-ms');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
function fixture(offset = 9, cold = false) {
  const state = {
    paused: true,
    readyState: cold ? 0 : 4,
    ended: false,
    seeking: false,
    duration: 40,
  };
  const proto = HTMLMediaElement.prototype;
  for (const name of Object.keys(state) as (keyof typeof state)[])
    vi.spyOn(proto, name, 'get').mockImplementation(() => state[name]);
  vi.spyOn(proto, 'play').mockImplementation(async () => {
    state.paused = false;
  });
  vi.spyOn(proto, 'pause').mockImplementation(() => {
    state.paused = true;
  });
  vi.spyOn(proto, 'load').mockImplementation(() => {});
  let draw: FrameRequestCallback;
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => {
    draw = f;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  let player!: ReturnType<typeof useTransport>;
  const app = createApp({
    setup() {
      player = useTransport({
        media: 'https://sonolus.example.test/resources/levels/12/21/bgm',
        chartId: 12,
        revision: 21,
        level: { bgmOffset: offset },
        options: [1, 6],
        hits: [],
        lanes: [],
        duration: 48,
      } as unknown as ReplayData);
      return () => h('audio', { ref: 'audio', onLoadedmetadata: player.align });
    },
  });
  const el = document.createElement('div');
  app.mount(el);
  const audio = el.querySelector('audio')!;
  return {
    player,
    audio,
    state,
    draw: () => draw(performance.now()),
    unmount: () => app.unmount(),
  };
}
it.each([0, 1.625, 9, 12.345])(
  'maps a %s s file lead-in both ways without delaying the chart',
  async (offset) => {
    const { player, audio, draw, unmount } = fixture(offset);
    try {
      player.play();
      expect(audio.currentTime).toBeCloseTo(offset);
      expect(audio.play).toHaveBeenCalledOnce();
      player.seek(12);
      expect(audio.currentTime).toBeCloseTo(12 + offset);
      await nextTick();
      audio.currentTime = offset + 12.375;
      draw();
      expect(player.time.value).toBeCloseTo(12.375);
      player.rate.value = 0.5;
      await nextTick();
      expect(audio.playbackRate).toBe(0.5);
      player.markA();
      player.seek(16);
      player.markB();
      expect(audio.currentTime).toBeCloseTo(offset + 12.375);
      await nextTick();
      audio.currentTime = offset + 16.1;
      draw();
      expect(audio.currentTime).toBeCloseTo(offset + 12.375);
      player.pause();
      player.step(1);
      expect(player.playing.value).toBe(false);
      player.play();
      expect(audio.currentTime).toBeCloseTo(offset + 12.375 + 1 / 60);
    } finally {
      unmount();
    }
  },
);

it('applies the latest seek on late metadata and never rewinds on a stale event', async () => {
  const { player, audio, state, draw, unmount } = fixture(9, true);
  try {
    player.play();
    player.seek(12);
    expect(audio.currentTime).toBe(0);
    state.readyState = 4;
    audio.dispatchEvent(new Event('loadedmetadata'));
    expect(audio.currentTime).toBe(21);
    await nextTick();
    audio.currentTime = 21.5;
    audio.dispatchEvent(new Event('loadedmetadata'));
    draw();
    expect(player.time.value).toBe(12.5);
    player.seek(34);
    expect(audio.paused).toBe(true);
    draw();
    expect(player.time.value).toBeGreaterThanOrEqual(34);
  } finally {
    unmount();
  }
});

it('retries an ignored metadata seek before letting the song through', () => {
  const { player, audio, draw, unmount } = fixture();
  try {
    let position = 0,
      attempts = 0;
    Object.defineProperty(audio, 'currentTime', {
      get: () => position,
      set: (value: number) => {
        if (attempts++ > 0) position = value;
      },
    });
    player.play();
    expect(audio.muted).toBe(true);
    expect(audio.currentTime).toBe(0);
    draw();
    expect(audio.currentTime).toBe(9);
    expect(audio.muted).toBe(false);
    expect(player.time.value).toBe(0);
  } finally {
    unmount();
  }
});
it('unlocks a zero-offset song inside the gesture without sounding during positive calibration', () => {
  const { player, audio, draw, unmount } = fixture(0);
  try {
    let clock = 500;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    player.delay.value = 200;
    player.play();
    expect(audio.play).toHaveBeenCalledOnce();
    expect(audio.muted).toBe(true);
    clock += 100;
    audio.currentTime = 0.1;
    draw();
    expect(player.time.value).toBeCloseTo(0.1);
    expect(audio.muted).toBe(true);
    clock += 110;
    audio.currentTime = 0.21;
    draw();
    expect(audio.currentTime).toBeCloseTo(0.01);
    draw();
    expect(player.time.value).toBeCloseTo(0.21);
    expect(audio.muted).toBe(false);
  } finally {
    unmount();
  }
});
it('keeps a negative file offset as chart-only preroll', () => {
  const { player, audio, unmount } = fixture(-1.5);
  try {
    player.play();
    expect(audio.play).not.toHaveBeenCalled();
    player.seek(2);
    expect(audio.currentTime).toBe(0.5);
  } finally {
    unmount();
  }
});

it('follows audible progress even when the play promise is still pending', async () => {
  const { player, audio, draw, state, unmount } = fixture();
  try {
    let resolve!: () => void;
    vi.mocked(audio.play).mockImplementationOnce(() => {
      state.paused = false;
      return new Promise<void>((r) => {
        resolve = r;
      });
    });
    audio.dispatchEvent(new Event('loadedmetadata'));
    expect(audio.currentTime).toBe(9);
    expect(audio.play).not.toHaveBeenCalled();
    player.play();
    audio.currentTime = 9.247;
    draw();
    expect(player.time.value).toBeCloseTo(0.247);
    player.pause();
    resolve();
    await nextTick();
    draw();
    expect(audio.paused).toBe(true);
    expect(player.playing.value).toBe(false);
    expect(player.silent.value).toBe(false);
  } finally {
    unmount();
  }
});

it('keeps late metadata and unfinished seeks inaudible, even after play resolves', async () => {
  const { player, audio, state, draw, unmount } = fixture(9, true);
  try {
    player.play();
    await nextTick();
    audio.currentTime = 0.24;
    draw();
    expect(audio.muted).toBe(true);
    expect(player.time.value).toBe(0);
    state.readyState = 1;
    state.seeking = true;
    audio.dispatchEvent(new Event('loadedmetadata'));
    expect(audio.currentTime).toBe(9);
    player.seek(4);
    await nextTick();
    state.readyState = 3;
    draw();
    expect(audio.muted).toBe(true);
    expect(audio.currentTime).toBe(13);
    expect(player.time.value).toBe(4);
    player.muted.value = true;
    state.seeking = false;
    audio.currentTime = 13.033;
    draw();
    expect(audio.muted).toBe(true);
    expect(player.time.value).toBeCloseTo(4.033);
    player.muted.value = false;
    expect(audio.muted).toBe(false);
  } finally {
    unmount();
  }
});

it('ignores a stale play failure after jumping to another practice window', async () => {
  const { player, audio, draw, unmount } = fixture();
  try {
    vi.mocked(audio.play).mockRejectedValueOnce(new Error('aborted'));
    player.play();
    player.practice(9, 20.5);
    await nextTick();
    expect(player.silent.value).toBe(false);
    expect(audio.currentTime).toBe(18);
    audio.currentTime = 29.51;
    draw();
    expect(player.time.value).toBe(9);
    expect(audio.currentTime).toBe(18);
    player.jump(26);
    expect(player.a.value).toBeUndefined();
    expect(player.b.value).toBeUndefined();
    expect(audio.currentTime).toBeCloseTo(34.15);
  } finally {
    unmount();
  }
});

it('delays early music by the same wall time at each speed, without moving judgments', async () => {
  const { player, audio, draw, unmount } = fixture();
  try {
    player.delay.value = 240;
    expect(audio.play).not.toHaveBeenCalled();
    player.play();
    expect(audio.currentTime).toBeCloseTo(8.76);
    player.seek(7.8);
    expect(audio.currentTime).toBeCloseTo(16.56);
    player.rate.value = 0.5;
    await nextTick();
    expect(audio.currentTime).toBeCloseTo(16.68);
    player.delay.value = -120;
    expect(audio.currentTime).toBeCloseTo(16.86);
    draw();
    expect(player.time.value).toBeCloseTo(7.8);
    player.pause();
    expect(localStorage.getItem('ojsk.replay.audio-delay-ms')).toBe('-120');
  } finally {
    unmount();
  }
  const next = fixture();
  try {
    expect(next.player.delay.value).toBe(-120);
  } finally {
    next.unmount();
  }
});
it('samples advancing media during a frame stall and cancels the watchdog on pause', () => {
  vi.useFakeTimers();
  const { player, audio, draw, unmount } = fixture();
  try {
    player.play();
    audio.currentTime = 9.04;
    vi.advanceTimersByTime(40);
    expect(player.time.value).toBeCloseTo(0.04);
    vi.advanceTimersByTime(400);
    expect(player.time.value).toBeCloseTo(0.04);
    audio.currentTime = 9.48;
    vi.advanceTimersByTime(40);
    expect(player.time.value).toBeCloseTo(0.48);
    audio.currentTime = 9.51;
    draw();
    expect(player.time.value).toBeCloseTo(0.51);
    player.pause();
    audio.currentTime = 9.75;
    vi.advanceTimersByTime(250);
    expect(player.time.value).toBeCloseTo(0.51);
    expect(vi.getTimerCount()).toBe(0);
    player.play();
    expect(vi.getTimerCount()).toBe(1);
  } finally {
    unmount();
    const remaining = vi.getTimerCount();
    vi.useRealTimers();
    expect(remaining).toBe(0);
  }
});
it('ignores invalid saved calibration and cannot create a zero-length loop', () => {
  localStorage.setItem('ojsk.replay.audio-delay-ms', '99999');
  const { player, unmount } = fixture();
  try {
    expect(player.delay.value).toBe(0);
    player.practice(3, 3);
    player.practice(88, 90);
    player.practice(0, Infinity);
    expect(player.playing.value).toBe(false);
    expect(player.a.value).toBeUndefined();
  } finally {
    unmount();
  }
});

const iosUA = 'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Version/26.0 Mobile Safari/604.1';

function webKitFixture(offset = 9) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(iosUA);
  const sources: {
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    playbackRate: { value: number };
  }[] = [];
  const clock = { currentTime: 12, outputLatency: 0.028, state: 'running' };
  const decode = vi.fn(async () => ({ duration: 40 }));
  const close = vi.fn(async () => {});
  const gains: { value: number }[] = [];
  vi.stubGlobal(
    'AudioContext',
    class {
      get state() {
        return clock.state;
      }
      get currentTime() {
        return clock.currentTime;
      }
      get outputLatency() {
        return clock.outputLatency;
      }
      getOutputTimestamp() {
        return { contextTime: clock.currentTime - clock.outputLatency };
      }
      decodeAudioData = decode;
      close = close;
      createGain() {
        const gain = { value: 1 };
        gains.push(gain);
        return { gain, connect: vi.fn(), disconnect: vi.fn() };
      }
      createBufferSource() {
        const node = {
          playbackRate: { value: 1 },
          connect: vi.fn(),
          disconnect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
        };
        sources.push(node);
        return node;
      }
    },
  );
  const read = vi.fn(
    async () => new Response('fixture', { headers: { 'Content-Type': 'audio/ogg' } }),
  );
  vi.stubGlobal('fetch', read);
  const result = fixture(offset);
  result.player.effects.value = 0;
  return { ...result, clock, sources, gains, read, decode, close };
}

const settled = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

it('keeps Chromium and long files on the existing stream, including in a desktop-sized viewport', () => {
  vi.stubGlobal('AudioContext', class {});
  const run = { duration: 150, level: { bgmOffset: 9 } } as ReplayData;
  expect(useSampleClock(run, iosUA)).toBe(true);
  expect(useSampleClock(run, 'Macintosh AppleWebKit/605.1.15 Version/26 Safari/605.1')).toBe(true);
  expect(useSampleClock(run, 'AppleWebKit/537.36 Chrome/151.0 Safari/537.36')).toBe(false);
  expect(useSampleClock({ ...run, duration: 420 }, iosUA)).toBe(false);
});

it('stops after a sustained interruption and allows a fresh gesture without shifting the chart', async () => {
  const { player, draw, clock, unmount } = webKitFixture();
  try {
    player.play();
    await settled();
    clock.state = 'interrupted';
    const perf = vi.spyOn(performance, 'now').mockReturnValue(1000);
    draw();
    perf.mockReturnValue(2600);
    draw();
    expect(player.playing.value).toBe(false);
    expect(player.retry.value).toBe(true);
    clock.state = 'running';
    player.play();
    await settled();
    expect(player.retry.value).toBe(false);
    expect(player.time.value).toBe(0);
  } finally {
    unmount();
  }
});

it('holds WebKit until decoded, then maps chart, music and a seek to one sample clock even with effects off', async () => {
  const { player, audio, sources, clock, gains, read, draw, unmount } = webKitFixture();
  try {
    player.play();
    draw();
    expect(player.preparing.value).toBe(true);
    expect(player.time.value).toBe(0);
    await settled();
    expect(audio.play).not.toHaveBeenCalled();
    expect(sources[0].start).toHaveBeenCalledWith(12.045, 9);
    clock.currentTime = 13.073;
    draw();
    expect(player.time.value).toBeCloseTo(1, 6);
    player.muted.value = true;
    expect(gains[0].value).toBe(0);
    player.muted.value = false;
    expect(gains[0].value).toBe(1);
    player.seek(20);
    await settled();
    expect(sources[0].stop).toHaveBeenCalledOnce();
    expect(sources[1].start.mock.calls[0][1]).toBe(29);
    player.rate.value = 0.5;
    player.delay.value = 250;
    await settled();
    expect(sources.at(-1)!.start.mock.calls[0][1]).toBe(28.875);
    expect(sources.at(-1)!.playbackRate.value).toBe(0.5);
    expect(read).toHaveBeenCalledOnce();
    player.pause();
    expect(sources.at(-1)!.stop).toHaveBeenCalledOnce();
  } finally {
    unmount();
  }
});

it('cancels stale preparation at pause, reuses one decode and schedules a real negative-offset preroll', async () => {
  const { player, sources, read, unmount } = webKitFixture(-1.25);
  try {
    player.play();
    player.seek(0.2);
    player.pause();
    await settled();
    expect(sources).toHaveLength(0);
    expect(player.preparing.value).toBe(false);
    player.play();
    await settled();
    expect(sources[0].start.mock.calls[0][0]).toBeCloseTo(13.095);
    expect(sources[0].start.mock.calls[0][1]).toBe(0);
    expect(read).toHaveBeenCalledOnce();
    player.seek(47);
    await settled();
    expect(sources[0].stop).toHaveBeenCalledOnce();
    expect(sources).toHaveLength(1);
    expect(player.playing.value).toBe(true);
  } finally {
    unmount();
  }
});
it('keeps the chart and decoded file aligned on loop restart without a second media player', async () => {
  const { player, clock, draw, sources, unmount } = webKitFixture();
  try {
    player.practice(1, 2);
    await settled();
    clock.currentTime += 1.25;
    draw();
    await settled();
    expect(player.time.value).toBe(1);
    expect(sources[0].stop).toHaveBeenCalledOnce();
    expect(sources[1].start.mock.calls[0][1]).toBe(10);
    player.step(1);
    expect(sources[1].stop).toHaveBeenCalledOnce();
    expect(player.playing.value).toBe(false);
  } finally {
    unmount();
  }
});
it('uses the current Sonolus stream if a browser cannot decode a valid file', async () => {
  const { player, audio, decode, sources, unmount } = webKitFixture();
  try {
    decode.mockRejectedValueOnce(new Error('codec'));
    player.play();
    await settled();
    expect(sources).toHaveLength(0);
    expect(player.stream.value).toMatch(/\/bgm$/);
    expect(player.preparing.value).toBe(false);
    expect(audio.play).toHaveBeenCalledOnce();
    expect(audio.currentTime).toBe(9);
    expect(player.silent.value).toBe(false);
  } finally {
    unmount();
  }
});
it('aborts an in-flight fetch on disposal; no sound can start afterwards', async () => {
  const { player, unmount, sources, close } = webKitFixture();
  let signal: AbortSignal | undefined;
  vi.stubGlobal(
    'fetch',
    vi.fn((_url, options) => {
      signal = options.signal;
      return new Promise(() => {});
    }),
  );
  player.play();
  unmount();
  await settled();
  expect(signal?.aborted).toBe(true);
  expect(close).toHaveBeenCalledOnce();
  expect(sources).toHaveLength(0);
});
