// SPDX-License-Identifier: AGPL-3.0-only
import { readLevel } from './level';
import { judgments, replayFrames, type InputData } from './judgments';
import { touchTrack } from './touches';
import { emptyInputs, holdTrack, laneLights, streamIndex } from './feedback';
import { readReplay, type Descriptor } from './contract';

async function unpack(data: string, limit: number, signal: AbortSignal) {
  signal.throwIfAborted();
  if (data.length > 2 * limit) throw Error('Packed replay too large');
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
  const stream = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream('gzip'), { signal })
    .getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0,
    text = '';
  for (;;) {
    const { done, value } = await stream.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await stream.cancel();
      throw Error('Oversized replay');
    }
    text += decoder.decode(value, { stream: true });
  }
  signal.throwIfAborted();
  return JSON.parse(text + decoder.decode());
}
export async function decodeReplay(descriptor: Descriptor, signal: AbortSignal) {
  const { options } = (await unpack(descriptor.options, 65536, signal)) as { options: number[] };
  if (!Array.isArray(options) || !options.every(Number.isFinite) || !(options[0] > 0))
    throw Error('Invalid options');
  const level = readLevel(await unpack(descriptor.levelData, 16 * 1024 * 1024, signal), options);
  const input = (await unpack(descriptor.replayData, 8 * 1024 * 1024, signal)) as InputData;
  const hands = touchTrack(input);
  const hits = judgments(input, level, descriptor.score);
  const streams = streamIndex(input);
  const lanes = emptyInputs(input, streams, hands, hits, options);
  const holds = holdTrack(level, hits, streams);
  const fade = 0.27 / Math.max(0.25, Math.min(options[28] || 1, 4));
  const duration = Math.max(input.duration, hits.at(-1)!.time + 0.45);
  if (!Number.isFinite(duration) || duration <= 0 || duration > 86460)
    throw Error('Invalid duration');
  const {
    owner,
    shareKey,
    id,
    chartId,
    revision,
    origin,
    title,
    difficulty,
    score,
    level: levelText,
  } = descriptor;
  const name = owner ? 'own-' + id : 'share-' + shareKey;
  const resources = origin + '/resources/levels/' + chartId + '/' + revision + '/';
  return {
    owner,
    shareKey,
    id,
    chartId,
    revision,
    origin,
    title,
    levelText,
    score,
    difficulty,
    native: 'sonolus://' + origin.slice(8) + '/replays/' + name,
    media: resources + 'bgm',
    cover: resources + 'cover',
    options,
    level,
    hands,
    hits,
    lanes,
    holds,
    frames: replayFrames(hits, (time) => ({
      held: (p) => holds.held(p, time),
      laneLights: options[14] === 0 ? undefined : laneLights(lanes, time, fade),
    })),
    duration,
  };
}
export type ReplayData = Awaited<ReturnType<typeof decodeReplay>>;
export async function loadReplay(name: unknown, signal: AbortSignal) {
  return decodeReplay(await readReplay(name, signal), signal);
}
