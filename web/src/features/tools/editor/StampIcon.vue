<script setup lang="ts">
import { ref, onMounted, watch } from 'vue';
import type { Stamp } from './sekai';
import { useNoteSkin, type SkinId } from './noteSkins';
import { paintStamp } from './sekaiPainter';

const props = defineProps<{ stamp: Stamp; skin: SkinId }>();
const el = ref<HTMLCanvasElement>();
const skin = useNoteSkin(() => props.skin, draw);

function draw() {
  if (el.value) paintStamp(el.value, props.stamp, skin);
}
onMounted(draw);
watch(() => props.stamp, draw);
</script>
<template>
  <canvas ref="el" class="sk-key" aria-hidden="true"></canvas>
</template>
<style scoped>
.sk-key {
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  object-fit: contain;
  pointer-events: none;
}
</style>
