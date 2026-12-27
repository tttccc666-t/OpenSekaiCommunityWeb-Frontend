// SPDX-License-Identifier: AGPL-3.0-only
import type { ReplayData } from './decode';

type Recording = Pick<ReplayData, 'chartId' | 'revision' | 'duration' | 'level'>;

// iPadOS also ships a desktop UA. Leave native media seeking untouched on
// Chromium/Gecko; the iOS wrappers use the same WebKit media stack as Safari.
export function useSampleClock(run: Recording, ua: string) {
  return (
    typeof AudioContext !== 'undefined' &&
    /AppleWebKit\//i.test(ua) &&
    !/(?:Chrome|Chromium|Edg|OPR|Android)[/ ]/i.test(ua) &&
    run.duration + Math.max(0, run.level.bgmOffset) <= 420
  );
}

export function replayMusic(run: Recording) {
  let pending: Promise<AudioBuffer> | undefined;
  let request: AbortController | undefined;
  let buffer: AudioBuffer | undefined;
  let source: AudioBufferSourceNode | undefined;
  let volume: GainNode | undefined;

  async function decode(ctx: AudioContext, abort: AbortController) {
    // Only the current public Sonolus revision. Neither replay ids nor
    // private sharing keys belong in an audio request.
    const url =
      '/web-api/chart-media.php?id=' + run.chartId + '&kind=audio&revision=' + run.revision;
    const response = await fetch(url, {
      headers: { 'X-OpenSekai-Replay': '1' },
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      signal: abort.signal,
    });
    if (!response.ok || !response.headers.get('Content-Type')?.startsWith('audio/'))
      throw Error('Replay audio unavailable');
    const bytes = await response.arrayBuffer();
    if (abort.signal.aborted || !bytes.byteLength || bytes.byteLength > 16 * 1024 * 1024)
      throw Error('Invalid replay audio size');
    const clip = await ctx.decodeAudioData(bytes);
    if (abort.signal.aborted) throw Error('Replay closed');
    buffer = clip;
    return clip;
  }

  function prepare(ctx: AudioContext) {
    if (pending) return pending;
    const abort = new AbortController();
    request = abort;
    const timer = window.setTimeout(() => abort.abort(), 18000);
    pending = Promise.race([
      decode(ctx, abort),
      new Promise<never>((_, reject) =>
        abort.signal.addEventListener('abort', () => reject(Error('Replay audio cancelled')), {
          once: true,
        }),
      ),
    ]).finally(() => {
      window.clearTimeout(timer);
      request = undefined;
    });
    return pending;
  }

  function stop() {
    source?.stop();
    source?.disconnect();
    source = undefined;
    volume?.disconnect();
    volume = undefined;
  }
  function mute(value: boolean) {
    if (volume) volume.gain.value = value ? 0 : 1;
  }
  function start(ctx: AudioContext, from: number, fileStart: number, rate: number, muted: boolean) {
    if (!buffer) throw Error('Missing replay audio');
    stop();
    // Start in the near future so the first hit and BGM can be queued
    // together. A negative file position is preroll, not a negative seek.
    const origin = ctx.currentTime + 0.045;
    const position = from - fileStart;
    if (position < buffer.duration) {
      volume = ctx.createGain();
      mute(muted);
      volume.connect(ctx.destination);
      source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      source.connect(volume);
      source.start(origin + Math.max(0, -position) / rate, Math.max(0, position));
    }
    return {
      running: () => ctx.state === 'running',
      at: (time: number) => origin + (time - from) / rate,
      read: () => {
        const now = ctx.currentTime;
        const stamp = ctx.getOutputTimestamp?.().contextTime;
        const latency =
          stamp && stamp <= now && now - stamp < 0.25
            ? now - stamp
            : Math.min(0.085, (ctx.baseLatency || 0) + (ctx.outputLatency || 0));
        return from + Math.max(0, now - latency - origin) * rate;
      },
    };
  }
  function dispose() {
    request?.abort();
    stop();
    buffer = undefined;
    pending = undefined;
  }
  return { prepare, start, stop, mute, dispose };
}
