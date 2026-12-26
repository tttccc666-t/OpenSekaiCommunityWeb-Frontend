<script setup lang="ts">
// MikuMikuWorld 5.0.1 res/editor/spr/timeline_tools.txt: 8 columns, 64px cells.
import type { Tool } from './model';
import Icon from './EditorIcon.vue';
import sheet from './chartmaker/editor/timeline_tools.png';
defineProps<{ tool: Tool }>();
const index = {
  bpm: 0,
  critical: 1,
  flick: 2,
  guide: 5,
  speed: 6,
  hold: 7,
  step: 9,
  select: 11,
  tap: 12,
  meter: 13,
  trace: 14,
} as const;
</script>
<template>
  <Icon v-if="tool === 'volume' || tool === 'erase'" :name="tool" />
  <i
    v-else
    aria-hidden="true"
    :style="{
      backgroundImage: 'url(' + sheet + ')',
      backgroundPosition: ((index[tool] % 8) * 100) / 7 + '% ' + (index[tool] >= 8 ? 100 : 0) + '%',
    }"
  />
</template>
<style scoped>
i {
  display: block;
  flex: none;
  width: 22px;
  height: 22px;
  background-size: 800% 200%;
  background-repeat: no-repeat;
  filter: drop-shadow(0 1px 1px #0007);
}
@media (max-width: 800px) {
  i {
    width: 19px;
    height: 19px;
  }
}
</style>
