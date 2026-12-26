import { tr } from '../../../i18n';
// SPDX-License-Identifier: AGPL-3.0-only
import {
  checkNote,
  putStep,
  updateNote,
  type HoldNote,
  type Note,
  type Point,
  type Tool,
} from './model';

export interface Brush {
  key: string;
  label: string;
  tool: 'tap' | 'hold' | 'step' | 'flick' | 'trace' | 'guide';
  direction?: Point['flick'];
  trace?: boolean;
  node?: HoldNote['steps'][number]['type'];
}

const brushes: Brush[] = [
  {
    key: 'tap',
    get label() {
      return tr('单点');
    },
    tool: 'tap',
  },
  {
    key: 'hold',
    get label() {
      return tr('长按');
    },
    tool: 'hold',
  },
  {
    key: 'skip',
    get label() {
      return tr('跳过中继');
    },
    tool: 'step',
    node: 'skip',
  },
  {
    key: 'step',
    get label() {
      return tr('中继');
    },
    tool: 'step',
    node: 'normal',
  },
  {
    key: 'up',
    get label() {
      return tr('上滑');
    },
    tool: 'flick',
    direction: 'up',
  },
  {
    key: 'left',
    get label() {
      return tr('左滑');
    },
    tool: 'flick',
    direction: 'left',
  },
  {
    key: 'right',
    get label() {
      return tr('右滑');
    },
    tool: 'flick',
    direction: 'right',
  },
  {
    key: 'trace',
    get label() {
      return tr('描点');
    },
    tool: 'trace',
    trace: true,
  },
  {
    key: 'waypoint',
    get label() {
      return tr('引导线节点');
    },
    tool: 'step',
    node: 'hidden',
  },
  {
    key: 'trace-up',
    get label() {
      return tr('上滑描点');
    },
    tool: 'flick',
    direction: 'up',
    trace: true,
  },
  {
    key: 'trace-left',
    get label() {
      return tr('左滑描点');
    },
    tool: 'flick',
    direction: 'left',
    trace: true,
  },
  {
    key: 'trace-right',
    get label() {
      return tr('右滑描点');
    },
    tool: 'flick',
    direction: 'right',
    trace: true,
  },
  {
    key: 'guide',
    get label() {
      return tr('引导线');
    },
    tool: 'guide',
  },
  {
    key: 'hidden',
    get label() {
      return tr('隐藏中继');
    },
    tool: 'step',
    node: 'hidden',
  },
];
export type Stamp = Brush & { gold: boolean; id: string };
export const palette = brushes.flatMap((brush) =>
  [false, true].map(
    (gold): Stamp => ({
      ...brush,
      gold,
      id: brush.key + (gold ? '-gold' : ''),
      label: (gold ? tr('金色') : '') + brush.label,
    }),
  ),
);

export function stampFor(tool: Tool) {
  if (tool === 'critical') return palette[1];
  if (tool === 'step') return palette.find((item) => item.key === 'step');
  return palette.find((item) => item.tool === tool);
}

export function stampNote(note: Note, stamp: Stamp): Note {
  if (stamp.node) throw Error(tr('请点按长按或引导线路径放置节点。'));
  if (note.type === 'hold') return updateNote(note, { critical: stamp.gold });
  return updateNote(note, {
    critical: stamp.gold,
    friction: !!stamp.trace,
    flick: stamp.direction ?? 'none',
  });
}

export function stampStep(note: HoldNote, tick: number, lane: number, width: number, stamp: Stamp) {
  const withPoint = putStep(note, tick, lane, width);
  const type = note.start_type === 'guide' ? 'hidden' : (stamp.node ?? 'normal');
  return {
    ...withPoint,
    steps: withPoint.steps.map((s) => (s.tick === tick ? { ...s, type, critical: stamp.gold } : s)),
  };
}

// A 30° cone around vertical scrolling leaves diagonal drags for selection.
export function isPan(tool: Tool, dx: number, dy: number, hit: boolean, locked: boolean) {
  if (locked) return true;
  if (tool === 'erase') return false;
  if (tool === 'step') return true;
  if (hit || tool === 'hold' || tool === 'guide') return false;
  return tool !== 'select' || Math.abs(dx) * Math.sqrt(3) < Math.abs(dy);
}

// Reverse time, including the interior control points and segment easing.
// Flicks are legal only on playable tails, never at the new head.
export function reverseTime(selection: Note[]) {
  const start = selection.reduce((min, n) => Math.min(min, n.tick), Infinity);
  const end = selection.reduce(
    (max, n) => Math.max(max, n.type === 'hold' ? n.end.tick : n.tick),
    0,
  );
  return (n: Note): Note => {
    const time = (p: Point) => start + end - p.tick;
    if (n.type !== 'hold') return { ...n, tick: time(n) };
    if (n.start_type !== 'normal' && n.end.flick !== 'none')
      throw Error(tr('翻转后隐藏端点无法保留滑键方向。'));
    const path = [n, ...n.steps];
    const ease = (p: Point) => (p.ease === 'in' ? 'out' : p.ease === 'out' ? 'in' : 'linear');
    const { type: start_type, ...tail } = n.end;
    const { id, start_type: type, steps, end: oldEnd, type: kind, ease: oldEase, ...head } = n;
    const reversed: HoldNote = {
      ...tail,
      type: kind,
      id,
      tick: time(tail),
      flick: 'none',
      start_type,
      ease: ease(path[path.length - 1]),
      steps: steps
        .map((p, i) => ({ ...p, tick: time(p), ease: ease(path[i]) as HoldNote['ease'] }))
        .reverse(),
      end: { ...head, type, tick: time(head), flick: oldEnd.flick },
    };
    return checkNote(reversed);
  };
}
