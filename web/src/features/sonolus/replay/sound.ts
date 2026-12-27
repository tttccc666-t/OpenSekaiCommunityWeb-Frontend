// SPDX-License-Identifier: AGPL-3.0-only
import { playHit, sustainVoices, warmHits, type SoundCue } from '../../tools/editor/hitAudio';
import type { ReplayData } from './decode';
import { upper } from './judgments';

type Event = SoundCue & { time: number };
type Score = Pick<ReplayData, 'level' | 'hits' | 'lanes' | 'options'>;

// MMW bank 01: tap = empty stage. A scored tap is perfect/critical.
// Use actual outcomes, never the editor's autoplay track (especially MISS).
export function replayCues({ level, hits, lanes, options }: Score) {
  const auto = !!options[4];
  const cues: Event[] = [];
  for (const hit of hits) {
    if (!hit.result || hit.hidden || hit.played === false) continue;
    const type = level.events.get(hit.entity)?.type;
    if (!type) continue;
    const kind = type.includes('Flick')
      ? 'flick'
      : type.includes('Trace')
        ? 'trace'
        : type.includes('Tick')
          ? 'step'
          : 'tap';
    const critical =
      type.startsWith('Critical') && !(kind === 'tap' && /Head|Tail|Release/.test(type));
    const grade = !auto && !critical && (kind === 'tap' || kind === 'flick');
    const clip =
      grade && hit.result === 2 ? 'great' : grade && hit.result === 3 ? 'good' : undefined;
    cues.push({
      time: auto ? hit.target : hit.time,
      kind,
      point: { critical },
      clip,
      gain: kind === 'step' ? 0.5 : 1,
    });
  }
  for (const { time } of lanes)
    cues.push({ time, kind: 'tap', point: { critical: false }, clip: 'tap', gain: 0.8 });
  return cues.sort((a, b) => a.time - b.time);
}

const skin = 'custom01';
export function replaySound(run: Pick<ReplayData, 'holds'> & Score) {
  const events = replayCues(run);
  let ctx: AudioContext | undefined;
  let output: GainNode | undefined;
  let sustain: ReturnType<typeof sustainVoices> | undefined;
  let next = upper(events, -1e-7);
  let volume = 0;
  const active = new Set<AudioBufferSourceNode>();
  void warmHits(skin);

  function stop() {
    for (const voice of active) voice.stop();
    active.clear();
    sustain?.stop();
    sustain = undefined;
    output?.disconnect();
    output = undefined;
  }

  // All queued nodes belong to one uninterrupted segment. Scrubbing and
  // looping throw them away, rather than playing the intervening notes.
  function reset(time: number, includeStart = true) {
    stop();
    next = upper(events, time - (includeStart ? 1e-7 : 0));
  }

  function unlock(forMusic = false) {
    if ((!volume && !forMusic) || typeof AudioContext === 'undefined') return;
    try {
      ctx ??= new AudioContext({ latencyHint: 'interactive' });
      if (ctx.state !== 'running') void ctx.resume().catch(() => {});
      return ctx;
    } catch {
      // A restricted webview can still play the song and show the replay.
    }
  }
  function setLevel(value: number, time: number) {
    // Resume from the current chart position, not the last queued sample
    // before muting. A pending hit may have been cancelled just before it rang.
    if (!volume && value) next = upper(events, time - 1e-7);
    volume = value / 100;
    if (!volume) stop();
    else if (output && ctx) output.gain.setTargetAtTime(volume, ctx.currentTime, 0.01);
  }

  function schedule(time: number, rate: number, end: number, bufferedIntro = 0, sampleAt?: number) {
    if (!ctx || !volume || ctx.state !== 'running') return;
    if (!output) {
      output = ctx.createGain();
      output.gain.value = volume;
      output.connect(ctx.destination);
    }
    const level = run.holds.at(time);
    if (!sustain && (level?.normal || level?.gold)) sustain = sustainVoices(ctx, output, skin);
    sustain?.mix(level?.normal ?? 0, level?.gold ?? 0);

    const delay = Math.min(0.085, (ctx.baseLatency || 0) + (ctx.outputLatency || 0));
    // For fully decoded songs there is no network stall past the current
    // frame. Queue through occasional slow canvas frames, still respecting B.
    const ahead = sampleAt === undefined ? 0.055 : 0.18;
    const limit = Math.min(end, Math.max(bufferedIntro, time + (ahead + delay) * rate));
    // Skip stale cues after a dropped frame or an interrupted audio device.
    if (events[next]?.time < time - 0.08 * rate) next = upper(events, time - 0.08 * rate);
    let budget = 32;
    while (next < events.length && events[next].time < limit && budget > 0) {
      const at = events[next].time;
      let last = next + 1;
      while (last < events.length && events[last].time === at) last++;
      const weight = Math.min(1, 1.45 / (last - next));
      // A decoded BGM and its cues share the same graph. Subtracting device
      // latency from a cue alone would make it precede the music.
      const when = Math.max(
        ctx.currentTime,
        (sampleAt ?? ctx.currentTime - delay) + (at - time) / rate,
      );
      for (; next < last && budget > 0; next++, budget--) {
        const cue = events[next];
        const node = playHit(ctx, output, { ...cue, gain: cue.gain * weight }, when, skin);
        if (node) {
          active.add(node);
          node.onended = () => active.delete(node);
        }
      }
      next = last;
    }
  }
  function dispose() {
    stop();
    void ctx?.close().catch(() => {});
    ctx = undefined;
  }
  return { unlock, reset, setLevel, schedule, dispose };
}
