<script setup lang="ts">
import { tr } from '../../i18n';

import { levelLabel } from '../catalog/types';
import { ref, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import { zoneLabels, type Zone } from '../catalog/types';
import { eventChartRoute, type EventChartSummary } from './contract';
const props = defineProps<{ chart: EventChartSummary; selected?: boolean }>();
const failed = ref(false);
watch(
  () => props.chart.coverUrl,
  () => {
    failed.value = false;
  },
);
</script>
<template>
  <div class="event-chart-summary" :class="{ selected }">
    <div class="event-chart-cover">
      <img
        v-if="chart.available && chart.coverUrl && !failed"
        :src="chart.coverUrl"
        alt=""
        loading="lazy"
        @error="failed = true"
      /><AppIcon v-else name="music" :size="25" />
    </div>
    <div class="event-chart-copy">
      <template v-if="chart.available"
        ><RouterLink
          v-if="eventChartRoute(chart.detailUrl, chart.id, chart.private ? 'my-chart' : 'chart')"
          :to="eventChartRoute(chart.detailUrl, chart.id, chart.private ? 'my-chart' : 'chart')!"
          class="event-chart-title"
          >{{ chart.title }}</RouterLink
        ><strong v-else class="event-chart-title">{{ chart.title }}</strong>
        <p v-if="chart.scoreTitle && chart.scoreTitle !== chart.title">{{ chart.scoreTitle }}</p>
        <div class="event-chart-labels">
          <span class="event-chart-difficulty"
            >{{ chart.difficulty?.toUpperCase() }} · {{ levelLabel(chart) }}</span
          ><span>{{
            chart.private ? tr('私有谱面') : (zoneLabels[chart.zone as Zone] ?? chart.zone)
          }}</span>
        </div></template
      ><template v-else
        ><strong>{{ tr('谱面 #') }}{{ chart.id }} {{ tr('已不可用') }}</strong>
        <p>{{ tr('谱面已删除、不可见或归属发生变化，不展示资源，也不能评审。') }}</p></template
      >
    </div>
  </div>
</template>
<style scoped>
.event-chart-summary {
  display: flex;
  align-items: center;
  gap: 13px;
  min-width: 0;
}
.event-chart-cover {
  display: grid;
  place-items: center;
  flex: 0 0 64px;
  width: 64px;
  height: 64px;
  border-radius: 12px;
  overflow: hidden;
  background: var(--color-secondary);
  color: var(--color-primary);
}
.event-chart-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.event-chart-copy {
  min-width: 0;
  flex: 1;
}
.event-chart-title,
.event-chart-copy > strong {
  display: block;
  font-size: 0.8125rem;
  font-weight: 650;
  line-height: 1.75;
  color: inherit;
  overflow-wrap: anywhere;
}
.event-chart-title[href]:hover {
  color: var(--color-primary);
}
.event-chart-copy p {
  font-size: 0.6875rem;
  opacity: 0.6;
  line-height: 1.8;
  overflow-wrap: anywhere;
  margin-top: 3px;
}
.event-chart-labels {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
  font-size: 0.625rem;
}
.event-chart-labels span {
  padding: 3px 7px;
  border-radius: 6px;
  background: var(--color-base-200);
  color: color-mix(in srgb, var(--color-base-content) 65%, transparent);
}
.event-chart-labels .event-chart-difficulty {
  background: var(--color-secondary);
  color: var(--color-primary);
}
@media (max-width: 500px) {
  .event-chart-cover {
    width: 54px;
    height: 54px;
    flex-basis: 54px;
    border-radius: 10px;
  }
  .event-chart-summary {
    gap: 10px;
  }
}
</style>
