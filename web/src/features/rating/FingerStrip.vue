<script setup lang="ts">
import { tr } from '../../i18n';
import { computed } from 'vue';
import type { Analysis } from './contract';
import { ratingTime } from './contract';
import { handOf, handColors } from './hands';
const props = defineProps<{ analysis: Analysis; time: number; twoTone?: boolean }>();
const emit = defineEmits<{ select: [time: number] }>();
const base = computed(() => Math.max(0, props.time - 0.4));
const windowPoints = computed(() =>
  props.analysis.points.filter((p) => p[0] >= base.value * 1000 && p[0] < (base.value + 2) * 1000),
);
const fingers = computed(() =>
  [...new Set(windowPoints.value.map((p) => p[3]))].sort((a, b) => a - b),
);
function fingerLabel(index: number) {
  const finger = props.analysis.fingers[index];
  // The compact model labels also name positions in the event layout picker.
  return tr(finger === '左中' ? '左手中指' : finger === '右中' ? '右手中指' : finger);
}
function color(index: number) {
  const hand = handOf(props.analysis.fingers[index]);
  if (props.twoTone && hand) return handColors[hand];
  return (
    [
      '#85cfff',
      '#56dce4',
      '#57e6b5',
      '#ff96ad',
      '#ffbd77',
      '#dbc1ff',
      '#93acff',
      '#eb88ff',
      '#b6f072',
      '#ffea8b',
    ][index] || '#fff'
  );
}
function y(time: number) {
  return 225 - (time - base.value) * 105;
}
function move(t: number) {
  emit('select', Math.max(props.analysis.start, Math.min(props.analysis.end, props.time + t)));
}
</script>
<template>
  <div class="finger-panel">
    <div class="controls">
      <button type="button" :disabled="time <= analysis.start" @click="move(-1)">
        {{ tr('前 1 秒') }}
      </button>
      <strong>{{ ratingTime(time) }}</strong
      ><button type="button" :disabled="time >= analysis.end" @click="move(1)">
        {{ tr('后 1 秒') }}
      </button>
    </div>
    <svg
      viewBox="0 0 396 240"
      role="img"
      :aria-label="tr('推荐指法示意图，音符由下至上排列，圆点为建议落指位置')"
    >
      <path
        v-for="i in 13"
        :key="i"
        :d="'M' + (18 + (i - 1) * 30) + ' 0v240'"
        stroke="#a5aed5"
        :stroke-opacity="i % 2 ? 0.26 : 0.1"
      />
      <path
        :d="'M0 ' + y(time) + 'h396'"
        stroke="#fff"
        stroke-opacity=".6"
        stroke-dasharray="4 4"
      />
      <g
        v-for="([ms, lane, end, finger, aim, kind, risk], i) in windowPoints"
        :key="i"
        :transform="'translate(18 ' + y(ms / 1000) + ')'"
        :color="color(finger)"
      >
        <title>
          {{ ratingTime(ms / 1000) }} · {{ fingerLabel(finger)
          }}{{ risk ? ' · ' + tr('风险点') : '' }}
        </title>
        <rect
          :x="lane * 30 + 1"
          y="-3.5"
          :width="Math.max(1, (end - lane) * 30 - 2)"
          height="7"
          rx="3.5"
          fill="currentColor"
          :opacity="kind === 'tick' || kind === 'relay' ? 0.32 : 0.84"
        />
        <circle
          :cx="Math.min(12, Math.max(0, aim)) * 30"
          cy="0"
          r="4.4"
          stroke="#151625"
          stroke-width="1.6"
          fill="currentColor"
        />
        <circle
          v-if="risk"
          :cx="Math.min(12, Math.max(0, aim)) * 30"
          r="7"
          stroke="#fff"
          fill="none"
        />
      </g>
    </svg>
    <div class="hand-key">
      <span v-for="i in fingers" :key="i"
        ><i :style="{ backgroundColor: color(i) }" />{{ fingerLabel(i) }}</span
      >
      <span v-if="!fingers.length">{{ tr('此段无判定点') }}</span>
    </div>
    <small>{{
      tr('由下向上读谱，圆点表示建议落指，白圈表示风险点。淡色中继和持续点无需重复起手。')
    }}</small>
  </div>
</template>
<style scoped>
.finger-panel {
  display: grid;
  gap: 0.6rem;
}
.controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
  font-variant-numeric: tabular-nums;
}
.controls button {
  background: var(--wash);
  color: var(--ink);
  padding: 0.45rem 0.6rem;
  border-radius: 0.7rem;
  border: 0;
  cursor: pointer;
  font-size: 0.81rem;
}
.controls button:disabled {
  opacity: 0.5;
}
.finger-panel svg {
  display: block;
  width: 100%;
  max-height: 20rem;
  border-radius: 0.85rem;
  background: #151625;
}
.hand-key {
  display: flex;
  gap: 0.6rem;
  flex-wrap: wrap;
  font-size: 0.8rem;
}
.hand-key span {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
}
.hand-key i {
  display: inline-block;
  border-radius: 50%;
  height: 0.59rem;
  width: 0.59rem;
  box-shadow: 0 0 0 1px #20243230;
}
.finger-panel small {
  opacity: 0.78;
  line-height: 1.6;
}
</style>
