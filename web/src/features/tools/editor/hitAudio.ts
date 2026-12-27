// SPDX-License-Identifier: AGPL-3.0-only
import type { HitCue, HitKind } from './audition';

import type { SkinId } from './noteSkins';

// Paired with the two texture sets. Vite emits URLs, not audio in the JS chunk.
const clips = import.meta.glob<string>('./chartmaker/sound/*/*.mp3', {
  eager: true,
  query: '?url&no-inline',
  import: 'default',
});
export function voiceName(kind: HitKind | 'long', gold: boolean) {
  if (kind === 'tap' || kind === 'hold' || kind === 'release') return gold ? 'critical' : 'perfect';
  return (kind === 'step' ? 'connect' : kind) + (gold ? '_critical' : '');
}
const banks = new Map<SkinId, { buffers: Map<string, AudioBuffer>; ready: Promise<void> }>();
function bank(skin: SkinId) {
  return banks.get(skin)?.buffers;
}
// Decode only on opening the editor or a replay. OfflineAudioContext doesn't reserve the
// sound output, change the play clock, or require a first user gesture.
export function warmHits(skin: SkinId) {
  const cached = banks.get(skin);
  if (cached) return cached.ready;
  if (typeof OfflineAudioContext === 'undefined') return Promise.resolve();
  const buffers = new Map<string, AudioBuffer>();
  const prefix = './chartmaker/sound/' + (skin === 'custom02' ? '02' : '01') + '/se_live_';
  const ready = (async () => {
    const decoder = new OfflineAudioContext(2, 1, 44100);
    await Promise.allSettled(
      Object.entries(clips)
        .filter(([file]) => file.startsWith(prefix))
        .map(async ([file, url]) => {
          const response = await fetch(url, { credentials: 'same-origin' });
          if (!response.ok) return;
          const sound = await decoder.decodeAudioData(await response.arrayBuffer());
          buffers.set(file.slice(prefix.length, -4), sound);
        }),
    );
  })().catch(() => {
    /* Synthesis is still available in restricted webviews. */
  });
  banks.set(skin, { buffers, ready });
  void ready.then(() => {
    if (!buffers.size) banks.delete(skin);
  });
  return ready;
}

// A bounded wait only before starting the clock, never per scheduled note.
export async function primeBank(skin: SkinId) {
  let timer: number | undefined;
  await Promise.race([
    warmHits(skin),
    new Promise<void>((resolve) => {
      timer = window.setTimeout(resolve, 180);
    }),
  ]);
  clearTimeout(timer);
}

// Fallback percussion voices: a quick noise transient, a pitched body and a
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

export type SoundCue = Pick<HitCue, 'kind' | 'gain'> & {
  point: { critical: boolean };
  // MMW's "tap" is the empty-stage sound, not a scored tap.
  clip?: 'tap' | 'great' | 'good';
};
function sample(ctx: BaseAudioContext, hit: SoundCue, skin?: SkinId) {
  const clip = skin && bank(skin)?.get(hit.clip ?? voiceName(hit.kind, hit.point.critical));
  if (clip) return clip;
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
export function prepareHits(ctx: BaseAudioContext, hits: HitCue[], skin?: SkinId) {
  for (const hit of hits) if (hit.gain) sample(ctx, hit, skin);
}
export function playHit(
  ctx: BaseAudioContext,
  bus: GainNode,
  hit: SoundCue,
  when: number,
  skin?: SkinId,
) {
  if (!hit.gain) return;
  const node = ctx.createBufferSource();
  const gain = ctx.createGain();
  gain.gain.value = hit.gain;
  node.buffer = sample(ctx, hit, skin);
  node.connect(gain).connect(bus);
  node.start(when);
  return node;
}

export function sustainVoices(ctx: AudioContext, bus: GainNode, skin?: SkinId) {
  function voice(gold: boolean) {
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(bus);
    const buffer = skin && bank(skin)?.get(voiceName('long', gold));
    let tone: AudioScheduledSourceNode;
    if (buffer) {
      const loop = ctx.createBufferSource();
      loop.buffer = buffer;
      loop.loop = true;
      tone = loop;
    } else {
      const synth = ctx.createOscillator();
      synth.type = 'sine';
      synth.frequency.value = gold ? 784 : 523.25;
      tone = synth;
    }
    tone.connect(gain);
    tone.start();
    return { tone, gain, level: buffer ? 0.68 : 0.044 };
  }
  const low = voice(false),
    high = voice(true);
  return {
    mix(normal: number, gold: number) {
      const now = ctx.currentTime;
      for (const [node, volume] of [
        [low, normal],
        [high, gold],
      ] as const) {
        const level = node.gain.gain;
        level.cancelScheduledValues(now);
        level.setTargetAtTime(volume * node.level, now, 0.018);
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
