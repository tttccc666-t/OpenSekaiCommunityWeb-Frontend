// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { analysisScore, makeArchive, readChart } from '../tools/engine/timing';
import { levelLabel, parseLevel } from '../catalog/types';
import { gradeLabel, parseAnalysis, ratingTime, type Analysis } from './contract';
import { readDraftFile } from './file';
import { scoreView, audioPosition } from './scoreView';
import { graph, standout, sampleCurve } from './readout';

const score = {
  MusicId: 123456789,
  MusicScoreEventDataList: [{ eventType: 0, ticks: 0, changeValue: 120 }],
  NoteList: [2, 7, 5, 1].map((noteBaseType, i) => ({
    id: i + 1,
    ticks: [0, 240, 480, 960][i],
    noteBaseType,
    category: [1, 2, 2, 1][i],
    laneStart: i === 1 ? -1 : 3,
    laneEnd: i === 1 ? -1 : 5,
    guideColor: 'redact-me',
    previousConnectionId: i === 0 ? -1 : i,
    nextConnectionId: i === 3 ? -1 : i + 2,
  })),
};
const json = (value: unknown) => new Blob([JSON.stringify(value)], { type: 'application/json' });

describe('difficulty inputs', () => {
  it('preserves half levels and rejects arbitrary fractional and invalid levels', () => {
    for (const input of ['31+', '31.5', ' 31＋ ']) {
      expect(parseLevel(input)).toEqual({ playLevel: 31, isPlus: true });
      expect(levelLabel(parseLevel(input)!)).toBe('31+');
    }
    expect(parseLevel('31')).toEqual({ playLevel: 31, isPlus: false });
    for (const invalid of ['', '0', '-5', '31.4', '31++', '31.5+', '31foo', '  +', '2147483648'])
      expect(parseLevel(invalid)).toBeNull();
    expect(gradeLabel(31.5)).toBe('31+');
    expect(gradeLabel(31)).toBe('31');
    expect(ratingTime(119.99)).toBe('1:59.9');
    expect(ratingTime(120)).toBe('2:00.0');
  });
  it('leaves generated --combo checkpoints to the solver without losing visible relays', async () => {
    const { chart } = await readChart(new File([json(score)], 'test.json'));
    const body = analysisScore(chart) as {
      NoteList: { noteBaseType: number; nextConnectionId: number; previousConnectionId: number }[];
    };
    expect(body.NoteList.map((p) => p.noteBaseType)).toEqual([2, 5, 1]);
    expect(body.NoteList.map((p) => [p.previousConnectionId, p.nextConnectionId])).toEqual([
      [-1, 2],
      [1, 3],
      [2, -1],
    ]);
    expect(Object.keys(body).sort()).toEqual(['MusicScoreEventDataList', 'NoteList']);
    expect(JSON.stringify(body)).not.toMatch(/guideColor|redact-me|123456789|music_file/);
  });
  it('reads a 31+ package with no audio or artwork, rejects missing score', async () => {
    const manifest = json({ musicDifficultyType: 'APPEND', playLevel: 31, isPlus: true });
    const file = async (withScore: boolean) => {
      const entries: [string, Blob][] = [['manifest.json', manifest]];
      if (withScore) entries.push(['score.json', json(score)]);
      return new File([await makeArchive(entries)], 'draft.zip');
    };
    const signal = new AbortController().signal;
    const parsed = await readDraftFile(await file(true), signal);
    expect(parsed).toMatchObject({ difficulty: 'append', level: '31+' });
    expect(parsed.chart.notes).toHaveLength(1);
    await expect(readDraftFile(await file(false), signal)).rejects.toThrow('score.json');
  });
});
describe('analysis response guard', () => {
  const sample: Analysis = {
    summary: {
      model: 'local',
      difficulty: 'master',
      level: 31.5,
      estimate: 31.43,
      grade: 31.5,
      combo: 1,
      multi: false,
      required: false,
      tags: [],
      fc: null,
      ap: null,
    },
    axes: [['密度', 1, 7]],
    curve: [0, 1, 0],
    start: 0,
    end: 1,
    windows: [],
    traits: [],
    plans: [],
    fingers: ['L', 'R'],
    points: [[500, 2, 4, 0, 3, 'tap', 0, 480]],
  };
  it('keeps the music offset out of the score clock and does not invent missing meter or hand judgements', async () => {
    const { chart } = await readChart(new File([json(score)], 'test.json'));
    expect(audioPosition(12, -9000)).toBe(21);
    expect(audioPosition(12, 250)).toBe(11.75);
    expect(scoreView(sample).section(0)).toBeNull();
    expect(scoreView(sample, chart).section(2)).toEqual({ measure: 2, signature: '4/4', bpm: 120 });
    const view = scoreView({
      ...sample,
      points: [
        ...sample.points,
        [520, 1, 4, 0, 2, 'relay', 0, 500],
        [550, 3, 7, 1, 6, 'tick', 0, 528],
        [800, 6, 9, 1, 7, 'flick', 0, 768],
      ],
    });
    expect(view.hands).toEqual({ L: 1, R: 1 });
  });
  it('interpolates quarter-second load samples and jumps only to a labelled matching window', () => {
    expect(sampleCurve(sample, 0.125)).toBe(0.5);
    expect(sampleCurve(sample, 100)).toBe(0);
    expect(graph({ ...sample, curve: [4, 4, 4] }).path).not.toMatch(/NaN|Infinity/);
    const hard = { time: 0.25, value: 1, tags: ['切分'] };
    const rows = standout({
      ...sample,
      summary: { ...sample.summary, tags: ['切分'] },
      traits: [
        ['交互', 89],
        ['切分', 35],
      ],
      windows: [hard],
    });
    expect(rows.map((r) => r.example)).toEqual([hard, undefined]);
  });
  it('requires a complete, in-bounds finger assignment and finite curve samples', () => {
    expect(parseAnalysis(sample)).toBe(sample);
    for (const invalid of [
      { points: [] },
      { points: [[500, 2, 13, 0, 3, 'tap', 0, 480]] },
      { points: [[500, 2, 4, 2, 3, 'tap', 0, 480]] },
      { curve: [NaN] },
      { axes: [['x', 12, 0]] },
      { end: 0 },
    ])
      expect(() => parseAnalysis({ ...sample, ...invalid })).toThrow('格式');
  });
});
