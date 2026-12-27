// SPDX-License-Identifier: AGPL-3.0-only
import { describe, it, expect } from 'vitest';
import { parseBoard, replayQuery, sharedPath } from './contract';
import { judgments, replayFrames, type InputData } from './judgments';
import { readLevel } from './level';
import { touchTrack } from './touches';
import { previewScore } from '../../tools/editor/previewScore';
import { formatTime } from './transport';

function entity(name: string, archetype: string, fields: Record<string, string | number>) {
  return {
    name,
    archetype,
    data: Object.entries(fields).map(([key, v]) =>
      typeof v === 'string' ? { name: key, ref: v } : { name: key, value: v },
    ),
  };
}
const bpm = entity('tempo', '#BPM_CHANGE', { '#BEAT': 0, '#BPM': 120 });
const tap = (n: number) => entity('tap' + n, 'NormalTapNote', { '#BEAT': n, lane: 0, size: 1 });
const raw = { bgmOffset: 0, entities: [bpm, tap(4), tap(5), tap(6)] };
const summary = {
  standard: true,
  combo: 1,
  grade: 'pass',
  arcadeScore: 500000,
  accuracyScore: 924907,
  total: 3,
} as const;
const points = { ...summary, perfect: 1, great: 0, good: 1, miss: 1 };
const data: InputData = {
  duration: 5,
  inputOffset: 0,
  playArea: { width: 1356, height: 720 },
  inputs: {
    entityIndex: [1, 1, 1],
    time: [2.09063721, 0.550018311, 0.316650391],
    judgment: [3, 0, 1],
    accuracy: [0.0840148926, 0.108333334, -0.0329284668],
  },
  touches: { l: [2, 1], x: [-10, 4, 339], y: [-172, 0, 180], t: [-30, 100, 60] },
};

describe('Sonolus replay', () => {
  it('reads the 1.1.5 offline three-tap result, retaining timeout and signed hit errors separately', () => {
    const level = readLevel(raw, [1]);
    const hits = judgments(data, level, points);
    expect(hits.map((h) => [h.target, h.delta, h.combo])).toEqual([
      [2, 84, 0],
      [2.5, null, 0],
      [3, -33, 1],
    ]);
    expect(hits.map((h) => formatTime(h.time, true))).toEqual(['0:02.091', '0:02.641', '0:02.957']);
    const render = previewScore(level.chart, 6);
    const adjust = replayFrames(hits);
    const frame = (sec: number) => adjust(render.at(sec), render.keys);
    expect(frame(2.04).upcoming.some((k) => k.p.tick === 1920)).toBe(true);
    expect(frame(2.12).recent.map((k) => k.p.tick)).toEqual([1920]);
    expect(frame(2.66).effects.find((k) => k.p.tick === 2400)).toBeUndefined();
    expect(frame(2.97).upcoming.some((k) => k.p.tick === 2880)).toBe(false);
    expect(frame(2.97).combo).toBe(1);
    expect(frame(2.05).combo).toBe(0);
    expect(frame(1).played).toBe(0);
    expect(() => judgments(data, level, { ...points, great: 1 })).toThrow();
  });
  it('uses independent contact deltas and the source play area, including a negative start', () => {
    const fingers = touchTrack(data);
    expect(fingers.aspect).toBeCloseTo(1356 / 720);
    expect(fingers.points.map((p) => [p.id, p.time])).toEqual([
      [0, -0.03],
      [1, 0.06],
      [0, 0.07],
    ]);
    expect(fingers.points[1]).toMatchObject({ x: 0.75, y: 0.25 });
    expect(fingers.points[2].x).toBeCloseTo(0.5 - 6 / 1356);
    expect(() => touchTrack({ ...data, touches: { ...data.touches, l: [2] } })).toThrow();
  });

  it('restores tempo, scroll groups, slides, attached nodes, flicks and guides from the submitted version', () => {
    const note = (id: string, kind: string, t: number, extra: Record<string, number | string>) =>
      entity(id, kind + 'Note', {
        '#BEAT': t,
        lane: -1,
        size: 1,
        '#TIMESCALE_GROUP': 'fast',
        ...extra,
      });
    const chart = {
      bgmOffset: 1.5,
      entities: [
        bpm,
        entity('tempo2', '#BPM_CHANGE', { '#BEAT': 2, '#BPM': 60 }),
        entity('default', '#TIMESCALE_GROUP', {}),
        entity('fast', '#TIMESCALE_GROUP', {}),
        entity('c', '#TIMESCALE_CHANGE', {
          '#BEAT': 0,
          '#TIMESCALE': 0.5,
          '#TIMESCALE_GROUP': 'default',
        }),
        entity('d', '#TIMESCALE_CHANGE', {
          '#BEAT': 0,
          '#TIMESCALE': 1,
          '#TIMESCALE_GROUP': 'fast',
        }),
        note('a', 'CriticalHeadTap', 1, { next: 'b', connectorEase: 2 }),
        note('b', 'NormalTick', 1.5, { next: 'c1', size: 0, isAttached: 1 }),
        note('c1', 'CriticalTailTraceFlick', 3, { direction: 1 }),
        entity('hidden', 'TransientHiddenTickNote', { '#BEAT': 2 }),
        note('d1', 'Anchor', 4, { next: 'e', isSeparator: 1, segmentKind: 105 }),
        note('e', 'Anchor', 5, { isSeparator: 1, segmentKind: 105 }),
        note('ghost', 'FakeNormalTap', 6, {}),
      ],
    };
    const level = readLevel(chart, [1]);
    expect(level.chart.hi_speeds).toEqual([{ tick: 0, speed: 0.5 }]);
    expect(level.events.get(8)?.at).toBe(2);
    expect(level.chart.notes).toHaveLength(3);
    expect(level.chart.notes[0]).toMatchObject({
      type: 'hold',
      critical: true,
      lane: 4,
      width: 2,
      speed: 2,
      ease: 'in',
      steps: [{ type: 'skip' }],
      end: { flick: 'left', friction: true },
    });
    expect(level.chart.notes[1]).toMatchObject({ start_type: 'guide', critical: true });
    expect(Array.from(level.events.keys())).toEqual([6, 7, 8, 9]);
    const options = Array(32).fill(0);
    options[30] = options[31] = 1;
    const simple = readLevel(chart, options);
    expect(simple.chart.hi_speeds).toEqual([]);
    expect(simple.chart.notes).toHaveLength(2);
    expect(simple.chart.notes[0].speed).toBe(1);
    const hits = judgments(
      { ...data, inputs: { ...data.inputs, entityIndex: [6, 3, -1], judgment: [1, 1, 2] } },
      level,
      { ...points, perfect: 2, great: 1, miss: 0, good: 0, combo: 3 },
    );
    expect(hits[1]).toMatchObject({ hidden: true, delta: null, combo: 2 });
    expect(hits[2].entity).toEqual(8);
  });
  it('only maps bounded owner IDs or 48-hex share capabilities to API requests', () => {
    expect(replayQuery('own-4')).toBe('id=4');
    const k = 'df'.repeat(24);
    expect(replayQuery('share-' + k)).toBe('key=' + k);
    const link = new URL(sharedPath(k), 'https://example.test');
    expect(link.search).toBe('?replay=share');
    expect(link.hash).toBe('#' + k);
    for (const invalid of [
      'own-0',
      'own-1&id=2',
      'own-9999999999999999',
      'share-' + k + '0',
      'share-' + k.toUpperCase(),
      ['own-1'],
      null,
    ])
      expect(() => replayQuery(invalid)).toThrow();
  });
  it('keeps public leaderboard data distinct from private picks', () => {
    const pick = { ...summary, id: 7, playedAt: 12, shareKey: null };
    const row = { ...summary, userId: 4, name: 'Tester', rank: 1 };
    const board = { viewerId: 4, total: 1, page: 1, pages: 1, items: [row], mine: [pick] };
    expect(parseBoard(board).mine[0].id).toBe(7);
    expect(() => parseBoard({ ...board, viewerId: null })).toThrow();
    for (const invalid of [
      { standard: false },
      { grade: 'fail' },
      { shareKey: 'd'.repeat(48) },
      { id: 7 },
      { rank: 0 },
    ])
      expect(() => parseBoard({ ...board, items: [{ ...row, ...invalid }] })).toThrow();
  });
});
