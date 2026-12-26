import { tr } from '../../../i18n';
// SPDX-License-Identifier: AGPL-3.0-only
import { meterGrid } from '../engine/timing';
import type { EventTool, EditorChart } from './model';

export const eventLabels = {
  bpm: 'BPM',
  get meter() {
    return tr('拍号');
  },
  get speed() {
    return tr('流速');
  },
  get volume() {
    return tr('音效音量');
  },
};
export const eventColors = {
  bpm: '#84df59',
  meter: '#dfbb28',
  speed: '#67ccff',
  volume: '#f495c6',
};
export interface EventPoint {
  kind: EventTool;
  tick: number;
  value: number;
  denominator?: number;
}
export function events(chart: EditorChart): EventPoint[] {
  const grid = meterGrid(chart.meters);
  const rows: EventPoint[] = [
    ...chart.bpms.map(({ tick, bpm }) => ({ kind: 'bpm' as const, tick, value: bpm })),
    ...chart.meters.map((m) => ({
      kind: 'meter' as const,
      tick: grid.atMeasure(m.measure).start,
      value: m.numerator,
      denominator: m.denominator,
    })),
    ...(chart.hi_speeds ?? []).map(({ tick, speed }) => ({
      kind: 'speed' as const,
      tick,
      value: speed,
    })),
    ...(chart.se_volumes ?? []).map(({ tick, volume }) => ({
      kind: 'volume' as const,
      tick,
      value: volume,
    })),
  ];
  return rows.sort((a, b) => a.tick - b.tick);
}

export function atEvent(chart: EditorChart, kind: EventTool, tick: number) {
  const bar = meterGrid(chart.meters).atTick(tick);
  if (kind === 'meter') tick -= bar.offset;
  const entries = events(chart).filter((row) => row.kind === kind && row.tick <= tick);
  const last = entries.at(-1);
  return {
    point: { kind, tick, value: last?.value ?? 1, denominator: last?.denominator },
    exists: last?.tick === tick,
  };
}

export function changeEvent(chart: EditorChart, point: EventPoint, remove = false): EditorChart {
  const { tick, value, kind, denominator = 4 } = point;
  if (!Number.isSafeInteger(tick) || tick < 0 || tick > 2147483647)
    throw Error(tr('事件位置无效。'));
  if (remove && !tick && (kind === 'meter' || kind === 'bpm'))
    throw Error(tr('起始 BPM 与拍号不能删除。'));
  if (!remove && !Number.isFinite(value)) throw Error(tr('请填写事件数值。'));
  const update = <T extends { tick: number }>(rows: T[], item: T) => {
    const result = rows.filter((r) => r.tick !== tick);
    if (!remove) result.push(item);
    return result.sort((a, b) => a.tick - b.tick);
  };
  if (kind === 'bpm') {
    if (!remove && (value <= 0 || value > 100000))
      throw Error(tr('BPM 必须大于 0 且不超过 100000。'));
    return { ...chart, bpms: update(chart.bpms, { tick, bpm: value }) };
  }
  if (kind === 'meter') {
    const { measure, offset } = meterGrid(chart.meters).atTick(tick);
    if (offset !== 0) throw Error(tr('拍号只能在小节起点设置。'));
    const meters = chart.meters.filter((m) => m.measure !== measure);
    if (!remove) {
      if (
        !Number.isSafeInteger(value) ||
        value < 1 ||
        value > 128 ||
        !Number.isSafeInteger(denominator) ||
        denominator < 1 ||
        denominator > 128 ||
        !Number.isInteger((1920 * value) / denominator)
      )
        throw Error(tr('请输入可表示为整 Tick 的有效拍号。'));
      meters.push({ measure, numerator: value, denominator });
    }
    meters.sort((a, b) => a.measure - b.measure);
    meterGrid(meters);
    return { ...chart, meters };
  }
  if (kind === 'speed') {
    if (!remove && Math.abs(value) > 1000) throw Error(tr('流速应在 -1000 到 1000 倍之间。'));
    return { ...chart, hi_speeds: update(chart.hi_speeds ?? [], { tick, speed: value }) };
  }
  if (!remove && (value < 0 || value > 1)) throw Error(tr('音效音量应在 0 至 100% 之间。'));
  return { ...chart, se_volumes: update(chart.se_volumes ?? [], { tick, volume: value }) };
}
export function eventLabel(point: EventPoint) {
  const v = +point.value.toFixed(4);
  return point.kind === 'bpm'
    ? v + ' BPM'
    : point.kind === 'meter'
      ? v + '/' + point.denominator
      : point.kind === 'speed'
        ? '×' + v
        : Math.round(100 * v) + '%';
}

// Moving a tempo point onto another is not a request to replace it. Remove and
// insert in one immutable snapshot so the user can undo both as a single edit.
export function placeEvent(
  chart: EditorChart,
  point: EventPoint,
  exists: boolean,
  destination: number,
): EditorChart {
  const { tick, kind } = point;
  if (!Number.isInteger(destination) || destination < 0 || destination > 2147483647)
    throw Error(tr('事件位置无效。'));
  if (kind === 'meter') {
    const grid = meterGrid(chart.meters);
    const measure = grid.atTick(destination).measure;
    if (measure === grid.atTick(tick).measure) return changeEvent(chart, point);
    if (chart.meters.some((m) => m.measure === measure)) throw Error(tr('目标小节已设置拍号。'));
    const base = exists ? changeEvent(chart, point, true) : chart;
    return changeEvent(base, { ...point, tick: meterGrid(base.meters).atMeasure(measure).start });
  }
  if (destination === tick) return changeEvent(chart, point);
  if (atEvent(chart, kind, destination).exists) throw Error(tr('目标位置已有同类事件。'));
  return changeEvent(exists ? changeEvent(chart, point, true) : chart, {
    ...point,
    tick: destination,
  });
}
