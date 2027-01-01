<script setup lang="ts">
// SPDX-License-Identifier: AGPL-3.0-only
import { computed } from 'vue';
import { tr } from '../../../i18n';
import { isGuide, type Note, type Point } from './model';
import { extent } from './batch';
import { holdShape, bend } from './roll';

const props = defineProps<{
  notes: Note[];
  samples?: { tick: number; value: number }[];
  unit?: string;
}>();
const curve = computed(() => {
  const points = props.samples;
  if (!points?.length) return;
  const { tick: start } = points[0];
  const end = points[points.length - 1].tick;
  const values = points.map((p) => p.value);
  const min = Math.min(...values),
    max = Math.max(...values);
  const x = (tick: number) => Math.round(12 + (276 * (tick - start)) / (end - start));
  const y = (v: number) => (max === min ? 80 : Math.round(142 - (124 * (v - min)) / (max - min)));
  const path = points
    .map((p, i) => (i ? 'H' + x(p.tick) + 'V' + y(p.value) : 'M12 ' + y(p.value)))
    .join('');
  return {
    start,
    end,
    path,
    first: y(values[0]),
    last: y(values[values.length - 1]),
    zero: min < 0 && max > 0 ? y(0) : null,
  };
});

// Use the timeline's skip-node projection and easing. Limit the *thumbnail*
// only; the plan is validated and applied to all nodes in the selection.
const roll = computed(() => {
  const shown: Note[] = [];
  let count = 0;
  for (const note of [...props.notes].sort((a, b) => a.tick - b.tick || a.lane - b.lane)) {
    count += note.type === 'hold' ? 2 + note.steps.length : 1;
    if (count > 512) {
      // A single dense hold can fill the entire budget. Finish this prefix at
      // its next real anchor so skipped points still follow the original curve.
      if (!shown.length && note.type === 'hold') {
        const next = note.steps.find((s, i) => i >= 510 && s.type !== 'skip');
        shown.push({
          ...note,
          steps: note.steps.slice(0, 510),
          end: next ? { ...next, type: 'hidden' as const } : note.end,
        });
      }
      break;
    }
    shown.push(note);
  }
  const { from, to } = extent(shown);
  const y = (tick: number) =>
    to === from ? 80 : Math.round(148 - (136 * (tick - from)) / (to - from));
  const marks: { x: number; y: number; w: number; color: string; outline: boolean }[] = [];
  const paths: { d: string; color: string }[] = [];
  for (const n of shown) {
    const guide = isGuide(n);
    const color = n.critical
      ? '#ffce64'
      : guide
        ? '#aaa1ff'
        : n.type === 'hold'
          ? '#70e4bc'
          : n.type === 'flick'
            ? '#ff91b9'
            : '#8edbff';
    function mark(p: Point, outline = false) {
      marks.push({ x: 20 + p.lane * 22, y: y(p.tick), w: p.width * 22 - 4, color, outline });
    }
    if (n.type !== 'hold') mark(n);
    else {
      const { points, anchors } = holdShape(n);
      const left: string[] = [],
        right: string[] = [];
      for (let j = 1; j < anchors.length; j++) {
        const a = anchors[j - 1],
          b = anchors[j];
        const steps = a.ease === 'linear' ? 1 : 10;
        for (let i = j === 1 ? 0 : 1; i <= steps; i++) {
          const t = i / steps,
            p = bend(a, b, t),
            row = ' ' + y(a.tick + t * (b.tick - a.tick));
          left.push(Math.round(20 + p.lane * 22) + row);
          right.push(Math.round(16 + (p.lane + p.width) * 22) + row);
        }
      }
      paths.push({ d: 'M' + [...left, ...right.reverse()].join('L') + 'Z', color });
      mark(n, n.start_type !== 'normal');
      n.steps.forEach((p, i) => mark(points[i + 1], guide || p.type === 'hidden'));
      mark(n.end, n.end.type !== 'normal');
    }
  }
  return { marks, paths, from, to, partial: count > 512 };
});
</script>
<template>
  <div class="batch-preview">
    <template v-if="curve && samples">
      <div class="scale">
        <span>{{ +samples[0].value.toFixed(4) }}{{ unit }}</span>
        <span>{{ samples.length }} {{ tr('个事件') }}</span>
        <span>{{ +samples[samples.length - 1].value.toFixed(4) }}{{ unit }}</span>
      </div>
      <svg viewBox="0 0 300 160" preserveAspectRatio="none" aria-hidden="true">
        <path v-for="i in 5" :key="i" :d="'M12 ' + (18 + 31 * (i - 1)) + 'H288'" stroke="#343845" />
        <path
          v-if="curve.zero !== null"
          :d="'M12 ' + curve.zero + 'H288'"
          stroke="#b6bfce"
          stroke-dasharray="4 3"
        />
        <path :d="curve.path + 'V156H12Z'" fill="#68e8cf" opacity=".08" />
        <path
          :d="curve.path"
          fill="none"
          stroke="#68e8cf"
          stroke-width="2"
          stroke-linejoin="round"
        />
        <circle cx="12" :cy="curve.first" r="4" fill="#72ead9" />
        <circle cx="288" :cy="curve.last" r="4" fill="#72ead9" />
      </svg>
      <div class="scale">
        <span>{{ curve.start }}</span
        >Tick<span>{{ curve.end }}</span>
      </div>
    </template>
    <template v-else>
      <div class="scale">
        <span>{{ tr('轨道') }} 1</span><span>{{ roll.to }} Tick</span><span>12</span>
      </div>
      <svg viewBox="0 0 300 160" preserveAspectRatio="none" aria-hidden="true">
        <path
          v-for="i in 13"
          :key="i"
          :d="'M' + (18 + (i - 1) * 22) + ' 0V160'"
          :stroke="(i - 1) % 3 ? '#2a2d37' : '#464a55'"
        />
        <path v-for="(p, i) in roll.paths" :key="'p' + i" :d="p.d" :fill="p.color" opacity=".38" />
        <rect
          v-for="(p, i) in roll.marks"
          :key="'n' + i"
          :x="p.x"
          :y="p.y - 3"
          :width="p.w"
          height="6"
          rx="1.5"
          :fill="p.outline ? '#20232c' : p.color"
          :stroke="p.color"
        />
      </svg>
      <div class="scale">
        <span>{{ roll.partial ? tr('仅预览前段') : tr('起点') }}</span>
        <span>{{ roll.from }} Tick</span><span>{{ notes.length }} {{ tr('个音符') }}</span>
      </div>
    </template>
  </div>
</template>
<style scoped>
.batch-preview {
  background: #15161b;
  border: 1px solid #343741;
  border-radius: 6px;
  overflow: hidden;
}
.batch-preview .scale {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  padding: 7px 12px;
  font-size: 12px;
  color: #abb4c4;
}
.batch-preview svg {
  display: block;
  width: 100%;
  height: clamp(118px, 22dvh, 175px);
}
@media (max-height: 520px), (max-width: 620px) {
  .batch-preview svg {
    height: 102px;
  }
}
</style>
