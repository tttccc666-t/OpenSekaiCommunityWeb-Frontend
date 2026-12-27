// SPDX-License-Identifier: AGPL-3.0-only
import { expect, it } from 'vitest';
import { analyzeReplay, noteKind } from './analysis';
import type { Hit, Judgment } from './judgments';

const note = (time: number, result: Judgment, delta: number | null = 0, hidden = false): Hit => ({
  id: time,
  entity: 0,
  target: time,
  time,
  result,
  combo: 0,
  delta,
  hidden,
});
function analyze(hits: Hit[], duration = 55) {
  return analyzeReplay({
    hits,
    duration,
    level: { events: new Map([[0, { type: 'NormalTapNote', hidden: false, at: 0 }]]) },
  });
}
it('separates hold endpoints, flicks, traces and invisible ticks', () => {
  const names = [
    'NormalTap',
    'CriticalTraceFlick',
    'NormalTrace',
    'CriticalHeadTrace',
    'CriticalTailTraceFlick',
    'NormalTick',
    'TransientHiddenTick',
  ];
  expect(names.map((type) => noteKind(type + 'Note', type === 'TransientHiddenTick'))).toEqual([
    '单点',
    '滑键',
    '描点',
    '长按起点',
    '尾判',
    '中继',
    '隐藏中继',
  ]);
});
it('uses signed median and nearest-rank P90 of absolute error, with symmetric inclusive bins', () => {
  const samples = [-51, -50, -31, -30, -11, -10, 0, 10, 11, 30, 31, 50, 88, 99];
  const hits = samples.map((d, i) => note(i, 1, d));
  const { timing, rows, practice } = analyze([...hits, note(18, 0, 999), note(19, 1, 100, true)]);
  expect(timing).toMatchObject({
    total: 14,
    early: 6,
    late: 7,
    median: 5,
    p90: 88,
    bins: [1, 2, 2, 3, 2, 2, 2],
  });
  expect(rows.map((r) => r.total)).toEqual([15, 1]);
  expect(practice).toHaveLength(1);
});

it('keeps a simultaneous boundary together, ranks breaks first and pads within the replay', () => {
  const hits = [
    note(0, 0, null),
    note(0.5, 3, -90),
    note(9.9, 2),
    note(10, 0),
    note(10, 0),
    note(20, 2),
    note(21, 2),
    note(22, 2),
    note(30, 3),
  ];
  const { practice, rows } = analyze(hits, 30.5);
  expect(practice.map((p) => [p.start, p.end, p.from, p.to])).toEqual([
    [10, 20, 9, 20.5],
    [0, 10, 0, 10.5],
    [30, 30.5, 29, 30.5],
  ]);
  expect(practice.map((p) => p.counts)).toEqual([
    [2, 0, 0, 0],
    [1, 0, 1, 1],
    [0, 0, 0, 1],
  ]);
  expect(rows[0].worst).toBe(hits[0]);
  expect(rows[0].counts).toEqual([3, 0, 4, 2]);
});
it('includes taps on zero, never fabricates a timing for timeouts or a practice loop for AP', () => {
  expect(analyze([note(0, 1)]).timing).toMatchObject({ median: 0, peak: 1, p90: 0, total: 1 });
  expect(analyze([note(0, 1)]).practice).toEqual([]);
  expect(analyze([note(0, 1)]).rows[0].worst).toBeUndefined();
  expect(analyze([note(0, 0, null), note(1, 0, null, true)]).timing).toBeNull();
  expect(analyze([])).toMatchObject({ timing: null, practice: [], rows: [] });
});
it('selects the worst judgment per type without reordering the replay', () => {
  const hits = [note(1, 2), note(2, 3), note(3, 0), note(3.2, 0)];
  const { rows } = analyze(hits);
  expect(rows[0].worst?.time).toBe(3);
  expect(hits.map((h) => h.time)).toEqual([1, 2, 3, 3.2]);
});
