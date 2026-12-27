import { recordUsage } from '../../lib/toolUsage';
import { tr } from '../../i18n';
// SPDX-License-Identifier: AGPL-3.0-only
import { computed, ref, shallowRef, watch, type Ref } from 'vue';
import { type Attack, type Chart } from './engine/timing';
import {
  MAX_BEATS,
  liveChart,
  moveBeat,
  nearest,
  closestBeat,
  refineGrid,
  resnap,
  trackLive,
  type Beat,
  type Precision,
} from './engine/liveBeats';

export type LiveTiming = ReturnType<typeof useLiveTiming>;
export function useLiveTiming(
  source: Ref<Chart>,
  audio: Ref<AudioBuffer | null>,
  hits: Ref<Attack[]>,
) {
  const enabled = ref(false),
    points = shallowRef<Beat[]>([]),
    selected = ref(0),
    message = ref('');
  const hint = ref<number | string>(''),
    precision = ref<Precision>('beat'),
    tolerance = ref(10);
  const duration = computed(() => audio.value?.duration ?? 0);
  const beat = computed(() => points.value[selected.value]);
  const reviews = computed(() => points.value.filter((p) => p.review).length);
  const locks = computed(() => points.value.filter((p) => p.locked).length);
  const trial = computed(() =>
    enabled.value
      ? liveChart(source.value, {
          points: points.value,
          precision: precision.value,
          tolerance: tolerance.value,
        })
      : source.value,
  );
  type Snapshot = { points: Beat[]; selected: number };
  const undoStack = shallowRef<Snapshot[]>([]),
    redoStack = shallowRef<Snapshot[]>([]);
  function reset() {
    enabled.value = false;
    points.value = [];
    selected.value = 0;
    undoStack.value = [];
    redoStack.value = [];
    message.value = '';
    hint.value = '';
    precision.value = 'beat';
    tolerance.value = 10;
  }
  watch([source, audio, hits], reset, { flush: 'sync' });
  function snapshot() {
    return { points: points.value, selected: selected.value };
  }
  function restore(redo = false) {
    const from = redo ? redoStack : undoStack,
      to = redo ? undoStack : redoStack;
    const frame = from.value.at(-1);
    if (!frame) return;
    to.value = [...to.value, snapshot()];
    from.value = from.value.slice(0, -1);
    points.value = frame.points;
    selected.value = frame.selected;
    message.value = '';
  }
  function commit(next: Beat[], index: number) {
    if (next === points.value) return;
    if (points.value.length) undoStack.value = [...undoStack.value.slice(-49), snapshot()];
    redoStack.value = [];
    points.value = next;
    selected.value = index;
    message.value = '';
  }

  function detect(at: number, mode: 'auto' | 'grid' | 'free' = 'auto') {
    const chart = source.value,
      seconds = duration.value;
    const reference = hint.value === '' ? undefined : +hint.value;
    if (reference !== undefined && !(reference >= 20 && reference <= 1000)) {
      message.value = tr('参考 BPM 请填写 20 到 1000 之间的数。');
      return;
    }
    try {
      const pinned = locks.value > 0;
      const keep = mode === 'grid' || (mode === 'auto' && chart.notes.length && !reference);
      const next = pinned
        ? resnap(points.value, hits.value, seconds)
        : keep
          ? refineGrid(hits.value, seconds, chart)
          : trackLive(hits.value, seconds, chart, reference);
      commit(next, closestBeat(next, at, seconds));
      if (next.length > 1) void recordUsage('live-timing');
      if (pinned) message.value = tr('已保留手动锁定的拍线，仅重新吸附其余拍线。');
      else if (keep) message.value = tr('已按原谱网格就近匹配起音，拍间变速点保留。');
    } catch (e) {
      message.value = e instanceof Error ? tr(e.message) : tr('没有找到可靠拍点。');
      if (!points.value.length) {
        try {
          points.value = refineGrid([], seconds, chart);
          selected.value = closestBeat(points.value, at, seconds);
          message.value += ' ' + tr('目前显示原网格。');
        } catch {
          return;
        }
      }
    }
  }

  function toggle(on: boolean, at: number) {
    enabled.value = on;
    if (!on) return;
    if (!points.value.length) detect(at);
    else selected.value = closestBeat(points.value, at, duration.value);
  }
  function move(index: number, time: number) {
    commit(moveBeat(points.value, index, time, duration.value), index);
  }
  function unlock(all = false) {
    commit(
      points.value.map((p, i) =>
        p.locked && (all || selected.value === i) ? { ...p, locked: false } : p,
      ),
      selected.value,
    );
  }
  function jump(direction: 1 | -1, review = false) {
    const size = points.value.length;
    for (let i = 1; i <= size; i++) {
      const j = (selected.value + direction * i + size) % size,
        p = points.value[j];
      if (!p.boundary && p.time >= 0 && p.time <= duration.value && (!review || p.review)) {
        selected.value = j;
        return;
      }
    }
  }
  // Inserting or removing a beat reassigns the following ticks. That is safe
  // only in a blank, constant-meter project, never on top of existing notes.
  const canRegrid = computed(
    () =>
      !source.value.notes.length &&
      source.value.meters.length === 1 &&
      points.value.length >= 2 &&
      !points.value.some((p) => p.boundary),
  );
  function regrid(action: 'first' | 'remove' | 'insert', at: number) {
    if (!canRegrid.value) return;
    const before = points.value,
      which = selected.value;
    const step = before[1].tick - before[0].tick;
    const list = action === 'first' ? before.slice(which) : before.slice();
    let target = 0;
    if (action === 'remove') {
      list.splice(which, 1);
      target = closestBeat(list, before[which].time, duration.value);
    }
    if (action === 'insert') {
      target = list.findIndex((p) => p.time > at);
      if (target < 0) target = list.length;
      if (
        list.length >= MAX_BEATS ||
        at < 0 ||
        at > duration.value ||
        Math.abs(list[nearest(list, at)].time - at) < (0.06 * step) / 480
      ) {
        message.value = tr('请先将播放头移到两条拍线之间的缺拍位置。');
        return;
      }
      list.splice(target, 0, { time: at, tick: 0, locked: true });
    }
    if (list.length < 2 || target < 0) {
      message.value = tr('请至少保留两拍。');
      return;
    }
    commit(
      list.map((p, i) => ({ ...p, tick: step * i })),
      target,
    );
  }
  return {
    enabled,
    points,
    selected,
    beat,
    message,
    hint,
    precision,
    tolerance,
    duration,
    reviews,
    locks,
    trial,
    canUndo: computed(() => !!undoStack.value.length),
    canRedo: computed(() => !!redoStack.value.length),
    canRegrid,
    reset,
    restore,
    detect,
    toggle,
    move,
    unlock,
    jump,
    regrid,
  };
}
