import { tr } from '../../../i18n';
// SPDX-License-Identifier: AGPL-3.0-only
import { meterGrid, gridClock } from '../engine/timing';
import { snapped, controls, moveBounds } from './roll';
import { moveNote, type Note, type Point, type EditorChart } from './model';

export function quantize(notes: Note[], chart: EditorChart, step: number) {
  if (!Number.isInteger(step) || step < 1) throw Error(tr('请先设置吸附精度。'));
  const grid = meterGrid(chart.meters);
  const snap = <T extends Point>(p: T) => ({ ...p, tick: snapped(grid, p.tick, step) });
  return notes.map((n) => {
    const start = snap(n);
    if (start.type !== 'hold') return start.tick === n.tick ? n : start;
    const next = { ...start, steps: start.steps.map(snap), end: snap(start.end) };
    const pts = controls(next);
    if (pts.some((p, i) => i > 0 && p.tick <= pts[i - 1].tick))
      throw Error(tr('量化会使长按节点重叠。请改用更细的网格。'));
    return next;
  });
}
export function nudge(notes: Note[], tick: number, lane: number) {
  const { dt, dl } = moveBounds(notes, tick, lane);
  if (dt !== tick || dl !== lane) throw Error(tr('已到达时间轴或轨道边界。'));
  return notes.map((n) => moveNote(n, dt, dl));
}
export type Finding = { tick: number; ids: string[]; message: string };
export function inspectScore(chart: EditorChart, duration?: number) {
  const found: Finding[] = [];
  const clock = gridClock(chart.bpms, chart.metadata.offset_ms);
  const slots = new Map<number, { ids: string[]; lanes: number; conflict: boolean }>();
  for (const note of chart.notes) {
    if (note.type === 'hold' && note.start_type === 'guide') continue;
    const end = note.type === 'hold' ? note.end : note;
    if (clock.seconds(note.tick) < -0.001)
      found.push({
        tick: note.tick,
        ids: [note.id],
        get message() {
          return tr('早于音频起点');
        },
      });
    if (duration != null && clock.seconds(end.tick) > duration + 0.05)
      found.push({
        tick: end.tick,
        ids: [note.id],
        get message() {
          return tr('超出音频末尾');
        },
      });
    const points =
      note.type === 'hold'
        ? [
            ...(note.start_type === 'normal' ? [note] : []),
            ...note.steps.filter((p) => p.type === 'normal'),
            ...(note.end.type === 'normal' ? [note.end] : []),
          ]
        : [note];

    for (const point of points) {
      const mask = ((1 << point.width) - 1) << point.lane;
      const row = slots.get(point.tick) ?? { ids: [] as string[], lanes: 0, conflict: false };
      row.conflict ||= !!(row.lanes & mask);
      row.lanes |= mask;
      row.ids.push(note.id);
      slots.set(point.tick, row);
    }
  }
  for (const [tick, { ids, conflict }] of slots) {
    if (conflict)
      found.push({
        tick,
        ids: [...new Set(ids)],
        get message() {
          return tr('同一位置存在重叠音符');
        },
      });
    if (ids.length >= 3)
      found.push({ tick, ids: [...new Set(ids)], message: ids.length + ' ' + tr('键同时判定') });
  }
  return found.sort((a, b) => a.tick - b.tick);
}
