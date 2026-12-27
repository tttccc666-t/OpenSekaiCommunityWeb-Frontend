// SPDX-License-Identifier: AGPL-3.0-only
import { describe, it, expect, afterEach, vi } from 'vitest';
import { emptyInputs, streamIndex, laneLights, holdTrack } from './feedback';
import { judgments, type InputData, type Hit } from './judgments';
import { replayCues, replaySound } from './sound';
import { touchTrack } from './touches';
import { readLevel } from './level';

const data: InputData = {
  duration: 5,
  inputOffset: 0,
  playArea: { width: 1356, height: 720 },
  inputs: {
    entityIndex: [1, 1, 1],
    time: [2.11700439, 0.333343506, 0.683319092],
    judgment: [0, 2, 0],
    accuracy: [0.108333334, -0.053527832, 0.108333334],
  },
  touches: { l: [2, 2], t: [350, 17, 2450, 33], x: [-10, 0, -10, 0], y: [-172, 0, -172, 0] },
};
const score = {
  standard: true,
  combo: 1,
  grade: 'pass',
  arcadeScore: 250000,
  accuracyScore: 300000,
  total: 3,
  perfect: 0,
  great: 1,
  good: 0,
  miss: 2,
} as const;
function entity(
  name: string,
  archetype: string,
  beat: number,
  extra: Record<string, string | number> = {},
) {
  return {
    name,
    archetype,
    data: Object.entries({ '#BEAT': beat, ...extra }).map(([name, v]) =>
      typeof v === 'string' ? { name, ref: v } : { name, value: v },
    ),
  };
}
const bpm = entity('bpm', '#BPM_CHANGE', 0, { '#BPM': 120 });
const level = readLevel(
  {
    bgmOffset: 9,
    entities: [
      bpm,
      ...[4, 5, 6].map((n) => entity(String(n), 'NormalTapNote', n, { lane: 0, size: 1 })),
    ],
  },
  [1],
);
const hits = judgments(data, level, score);
const options = [1, 6];
const lanes = (input: InputData) =>
  emptyInputs(input, streamIndex(input), touchTrack(input), hits, options);

describe('Next SEKAI stage feedback', () => {
  it('decodes the separate count and lane delta streams without re-triggering judged touches or mirroring twice', () => {
    const keys = [-0.5, 0.5, 0.35, 0.65];
    const input = {
      ...data,
      streams: [
        { id: 1, keys, values: [1, 1, -1, 1] },
        { id: 2, keys, values: [-0.5, 0, 1, 4] },
        { id: 3, keys, values: [0, 0.5, 0, 5] },
        { id: 18, keys, values: [1, 1, 0, 0] },
      ],
    };
    const empty = emptyInputs(input, streamIndex(input), touchTrack(input), hits, [1, 6, 1]);
    expect(empty).toEqual([
      { time: -0.5, mask: 32 },
      { time: 0, mask: 96 },
      { time: 0.35, mask: 64 },
      { time: 1, mask: 3072 },
    ]);
    expect(laneLights(empty, 0.135, 0.27)?.slice(5, 7)).toEqual([0.5, 0.5]);
    expect(laneLights(empty, 0.34, 0.27)).toBeUndefined();
    expect(laneLights(empty, 1, 0.27)?.slice(10)).toEqual([1, 1]);
    expect(laneLights(empty, 0, 0.27)?.slice(5, 7)).toEqual([1, 1]);
    expect(
      lanes({ ...data, entities: [{ data: [{ name: 'replayRevision', value: 1 }] }] }),
    ).toEqual([]);
    expect(lanes({ ...data, streams: [{ id: 1, keys: [0.4], values: [300] }] })).toEqual([]);
  });
  it('only uses new unconsumed contacts for legacy data, not trails or a judged finger', () => {
    expect(lanes(data)).toEqual([{ time: 0.35, mask: 32 }]);
    expect(lanes({ ...data, touches: { l: [], x: [], y: [], t: [] } })).toEqual([]);
  });
  it('follows real long-note release and re-grab streams, including seeking back', () => {
    const chart = readLevel(
      {
        bgmOffset: 0,
        entities: [
          bpm,
          entity('head', 'NormalHeadTapNote', 0, { lane: 0, size: 1, next: 'end' }),
          entity('end', 'NormalTailReleaseNote', 8, { lane: 0, size: 1 }),
        ],
      },
      options,
    );
    const states = holdTrack(
      chart,
      [],
      streamIndex({
        streams: [
          {
            id: 1000019,
            keys: [0.1, 1, 1, 1],
            values: [1, -1, 2, -2],
          },
        ],
      }),
    );
    const [head] = chart.chart.notes;
    expect(states.at(0.5)).toMatchObject({ normal: 1, gold: 0 });
    expect(states.held(head, 2)).toBe(false);
    expect(states.at(2.2)).toMatchObject({ normal: 0, gold: 1 });
    expect(states.held(head, 3.5)).toBe(false);
    expect(states.held(head, 0.9)).toBe(true);
  });
  it('matches separate Great/Good, empty, flick, trace and tick voices and skips silent outcomes', () => {
    const types = [
      'NormalTap',
      'NormalTap',
      'NormalTap',
      'CriticalFlick',
      'CriticalTrace',
      'NormalTick',
      'NormalFlick',
    ];
    const events = new Map(
      types.map((kind, i) => [i, { type: kind + 'Note', at: i, hidden: false }]),
    );
    const results = [1, 2, 3, 1, 1, 1, 3] as const;
    const tests: Hit[] = types.map((_, i) => ({
      ...hits[1],
      entity: i,
      time: i + 0.02,
      target: i,
      result: results[i],
    }));
    tests.push(
      { ...tests[0], hidden: true },
      { ...tests[0], result: 0 },
      { ...tests[0], played: false },
    );
    const run = {
      level: { ...level, events },
      hits: tests,
      lanes: [{ time: 9, mask: 3 }],
      options,
    };
    const cues = replayCues(run);
    expect(cues.map((c) => c.clip || c.kind + (c.point.critical ? '+' : ''))).toEqual([
      'tap',
      'great',
      'good',
      'flick+',
      'trace+',
      'step',
      'good',
      'tap',
    ]);
    expect(cues[1].time).toBe(1.02);
    expect(replayCues({ ...run, options: [1, 6, 0, 1, 1] })[1]).toMatchObject({
      time: 1,
      clip: undefined,
    });
  });
});

afterEach(() => vi.unstubAllGlobals());
it('schedules on the song clock at playback rate; cancels pending hits at pause/seek and respects B', () => {
  const nodes: { start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }[] = [];
  const close = vi.fn();
  vi.stubGlobal(
    'AudioContext',
    class {
      state = 'running';
      currentTime = 20;
      sampleRate = 44100;
      close = async () => {
        close();
      };
      createGain() {
        return { gain: { value: 0 }, connect: vi.fn(), disconnect: vi.fn() };
      }
      createBuffer(_n: number, length: number) {
        return { getChannelData: () => new Float32Array(length) };
      }
      createBufferSource() {
        const s = { start: vi.fn(), stop: vi.fn(), connect: (node: unknown) => node };
        nodes.push(s);
        return s;
      }
    },
  );
  const fx = replaySound({
    level,
    hits,
    lanes: lanes(data),
    options,
    holds: holdTrack(level, hits, new Map()),
  });
  fx.setLevel(70, 0);
  fx.unlock();
  fx.schedule(0.27, 2, 5);
  fx.schedule(0.28, 2, 5);
  expect(nodes).toHaveLength(1);
  expect(nodes[0].start).toHaveBeenCalledWith(20.04);
  fx.reset(2.41);
  expect(nodes[0].stop).toHaveBeenCalledOnce();
  fx.schedule(2.41, 1, 2.43);
  expect(nodes).toHaveLength(1);
  fx.schedule(2.43, 1, 5);
  expect(nodes).toHaveLength(2);
  fx.setLevel(0, 2.44);
  expect(nodes[1].stop).toHaveBeenCalledOnce();
  fx.reset(0.3);
  fx.schedule(0.34, 1, 5);
  expect(nodes).toHaveLength(2);
  fx.setLevel(70, 0.36);
  fx.schedule(0.36, 1, 5);
  expect(nodes).toHaveLength(2);
  fx.reset(2.41);
  fx.schedule(2.41, 1, 5);
  fx.setLevel(0, 2.42);
  fx.setLevel(70, 2.43);
  fx.schedule(2.43, 1, 5);
  expect(nodes[2].stop).toHaveBeenCalledOnce();
  fx.schedule(4, 1, 5);
  expect(nodes).toHaveLength(4);
  fx.reset(0);
  fx.schedule(0.01, 1, 0.3, 0.4);
  expect(nodes).toHaveLength(4);
  fx.schedule(0.02, 1, 5, 0.4);
  expect(nodes[4].start).toHaveBeenCalledWith(20.33);
  fx.schedule(0.33, 1, 5);
  expect(nodes).toHaveLength(5);
  fx.reset(0.13);
  expect(nodes[4].stop).toHaveBeenCalledOnce();
  fx.reset(0);
  fx.schedule(0.02, 1, 5, 0.4, 20.06);
  expect(nodes[5].start.mock.calls[0][0]).toBeCloseTo(20.39, 6);
  fx.dispose();
  expect(close).toHaveBeenCalledOnce();
});
