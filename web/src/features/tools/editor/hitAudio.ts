// SPDX-License-Identifier: AGPL-3.0-only
import type { HitCue, HitKind } from './audition';

// Original percussion voices: a quick noise transient, a pitched body and a
// bright overtone. Pre-render once per voice instead of running an audio
// graph full of oscillators for every note in a dense slide.
const voices: Record<HitKind, [number, number, number]> = {
  // start Hz, end Hz, decay in seconds
  tap: [1060, 516, 0.026],
  hold: [786, 360, 0.042],
  release: [730, 1180, 0.033],
  step: [1490, 960, 0.015],
  trace: [2080, 1650, 0.019],
  flick: [520, 2420, 0.047],
};
export function hitSamples(kind: HitKind, gold: boolean, rate: number) {
  const [hz, end, decay] = voices[kind];
  const life = decay * 5 + (gold ? 0.055 : 0);
  const samples = new Float32Array(Math.ceil(rate * life));
  const scale = (2 * Math.PI * (gold ? 1.27 : 1)) / rate;
  let phase = 0,
    seed = 73,
    last = 0;
  const swipe = kind === 'flick';
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    const envelope = Math.min(t * 1100, 1, (life - t) * 220);
    const sweep = 1 - Math.exp(-t / (swipe ? 0.06 : 0.009));
    phase += scale * (hz + (end - hz) * sweep);
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 2147483648 - 1;
    const click = (noise - last) * 0.13 * Math.exp(-t / (swipe ? 0.046 : 0.006));
    last = noise;
    const body = (0.3 * Math.sin(phase) + 0.12 * Math.sin(phase * 2.03)) * Math.exp(-t / decay);
    const chime = gold ? 0.11 * Math.sin(2 * Math.PI * 2637 * t) * Math.exp(-t / 0.053) : 0;
    samples[i] = (body + click + chime) * envelope;
  }
  return samples;
}

const cache = new WeakMap<BaseAudioContext, Map<string, AudioBuffer>>();

function sample(ctx: BaseAudioContext, hit: HitCue) {
  let buffers = cache.get(ctx);
  if (!buffers) cache.set(ctx, (buffers = new Map()));
  const key = hit.kind + Number(hit.point.critical);
  let buffer = buffers.get(key);
  if (!buffer) {
    const samples = hitSamples(hit.kind, hit.point.critical, ctx.sampleRate);
    buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    buffer.getChannelData(0).set(samples);
    buffers.set(key, buffer);
  }
  return buffer;
}
// Compile voices needed in the first scheduler window before anchoring the
// audio clock. Otherwise a dense first chord may be late on a cold phone.
export function prepareHits(ctx: BaseAudioContext, hits: HitCue[]) {
  for (const hit of hits) if (hit.gain) sample(ctx, hit);
}
export function playHit(ctx: BaseAudioContext, bus: GainNode, hit: HitCue, when: number) {
  if (!hit.gain) return;
  const node = ctx.createBufferSource();
  const gain = ctx.createGain();
  gain.gain.value = hit.gain;
  node.buffer = sample(ctx, hit);
  node.connect(gain).connect(bus);
  node.start(when);
}

export function sustainVoices(ctx: AudioContext, bus: GainNode) {
  function voice(hz: number) {
    const tone = ctx.createOscillator();
    const gain = ctx.createGain();
    tone.type = 'sine';
    tone.frequency.value = hz;
    gain.gain.value = 0;
    tone.connect(gain).connect(bus);
    tone.start();
    return { tone, gain };
  }
  const low = voice(523.25),
    high = voice(784);
  return {
    mix(normal: number, gold: number) {
      const now = ctx.currentTime;
      for (const [node, volume] of [
        [low, normal],
        [high, gold],
      ] as const) {
        const level = node.gain.gain;
        level.cancelScheduledValues(now);
        level.setTargetAtTime(volume * 0.044, now, 0.018);
        // Do not get stuck on a note if the screen locks and rAF is suspended.
        level.setTargetAtTime(0, now + 0.14, 0.015);
      }
    },
    stop() {
      low.tone.stop();
      high.tone.stop();
    },
  };
}
