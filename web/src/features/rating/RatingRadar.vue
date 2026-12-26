<script setup lang="ts">
import { computed } from 'vue';
import { tr } from '../../i18n';
import type { Analysis } from './contract';
const props = defineProps<{ axes: Analysis['axes'] }>();
const points = computed(() =>
  props.axes.map(([name, value, max], i) => {
    const a = (i * 2 * Math.PI) / props.axes.length,
      x = Math.sin(a),
      y = -Math.cos(a);
    return {
      x,
      y,
      name,
      value,
      max,
      ratio: Math.min(1, Math.max(0, value / max)),
      label: tr(name),
    };
  }),
);
function polygon(r?: number) {
  return points.value
    .map((p) => [150 + p.x * 84 * (r ?? p.ratio), 124 + p.y * 84 * (r ?? p.ratio)].join(','))
    .join(' ');
}
</script>
<template>
  <svg
    v-if="points.length >= 3"
    class="radar"
    viewBox="0 0 300 256"
    role="img"
    :aria-label="points.map((p) => p.label + ' ' + p.value.toFixed(1) + ' / ' + p.max).join(' · ')"
  >
    <g stroke="currentColor" opacity=".25" fill="none">
      <polygon v-for="i in 5" :key="i" :points="polygon(i / 5)" />
      <line
        v-for="p in points"
        :key="p.name"
        x1="150"
        y1="124"
        :x2="150 + p.x * 84"
        :y2="124 + p.y * 84"
      />
    </g>
    <polygon
      :points="polygon()"
      fill="var(--ink)"
      fill-opacity=".24"
      stroke="var(--ink)"
      stroke-width="2.5"
    />
    <g v-for="p in points" :key="p.name">
      <title>{{ p.label }} {{ p.value.toFixed(1) }} / {{ p.max }}</title>
      <circle
        :cx="150 + p.x * p.ratio * 84"
        :cy="124 + p.y * p.ratio * 84"
        r="4"
        fill="var(--ink)"
        stroke="var(--color-base-100)"
      />
      <text
        text-anchor="middle"
        :x="150 + p.x * 107"
        :y="121 + p.y * 103"
        fill="currentColor"
        :font-size="p.label.length > 9 ? 10 : 13"
        :textLength="p.label.length > 11 ? 72 : undefined"
        lengthAdjust="spacingAndGlyphs"
      >
        {{ p.label }}
      </text>
      <text
        text-anchor="middle"
        :x="150 + p.x * 107"
        :y="138 + p.y * 103"
        font-size="15"
        font-weight="750"
        fill="var(--ink)"
      >
        {{ p.value.toFixed(1) }}
      </text>
    </g>
  </svg>
  <div v-else v-for="p in points" :key="p.name">
    {{ p.label }} {{ p.value.toFixed(1) }} / {{ p.max }}
  </div>
</template>
<style scoped>
.radar {
  display: block;
  width: 100%;
  max-width: 22rem;
  margin: auto;
  overflow: visible;
}
</style>
