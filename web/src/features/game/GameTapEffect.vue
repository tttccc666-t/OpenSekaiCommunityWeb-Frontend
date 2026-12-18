<script setup lang="ts">
import { onMounted, onBeforeUnmount, shallowRef } from 'vue';

type Tap = { id: number; x: number; y: number };
const taps = shallowRef<Tap[]>([]);
let sequence = 0;
function tap(event: MouseEvent) {
  // Native clicks, not pointerdown: swiping the list or seeking is not a tap.
  if (
    !event.detail ||
    !(event.target instanceof Element) ||
    !event.target.closest('button, a, summary') ||
    event.target.closest('dialog, [popover], [aria-disabled=true]') ||
    document.documentElement.dataset.motion === 'reduced' ||
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  )
    return;
  taps.value = [...taps.value.slice(-4), { id: ++sequence, x: event.clientX, y: event.clientY }];
}
function finish(id: number) {
  taps.value = taps.value.filter((item) => item.id !== id);
}
onMounted(() => document.addEventListener('click', tap, true));
onBeforeUnmount(() => document.removeEventListener('click', tap, true));
</script>

<template>
  <Teleport to="body">
    <div v-if="taps.length" class="game-feedback" aria-hidden="true">
      <div
        v-for="item in taps"
        :key="item.id"
        class="game-tap"
        :style="{ left: item.x + 'px', top: item.y + 'px' }"
        @animationend.self="finish(item.id)"
        @animationcancel.self="finish(item.id)"
      >
        <i v-for="n in 7" :key="n" :style="{ '--angle': n * 51.43 + item.id * 29 + 'deg' }" />
      </div>
    </div>
  </Teleport>
</template>
<style scoped>
.game-feedback {
  position: fixed;
  inset: 0;
  overflow: hidden;
  z-index: 90;
  pointer-events: none;
}
.game-tap {
  position: absolute;
  color: #85ffdf;
  animation: tap-fade 0.65s linear forwards;
}
.game-tap:before,
.game-tap:after {
  content: '';
  position: absolute;
  inset: -52px;
  border-radius: 50%;
  border: 2px solid;
  animation: tap-ring 0.42s ease-out forwards;
}
.game-tap:after {
  inset: -34px;
  animation-duration: 0.32s;
}
.game-tap i {
  position: absolute;
  width: 10px;
  height: 12px;
  left: -5px;
  top: -6px;
  background: linear-gradient(125deg, white, currentColor);
  clip-path: polygon(0 0, 100% 42%, 45% 100%);
  animation: tap-facet 0.62s ease-out forwards;
}
.game-tap i:nth-child(even) {
  color: #ffb5df;
  --reach: 48px;
}
.game-tap i:nth-child(3n) {
  color: #c5c8ff;
  --reach: 62px;
}
@keyframes tap-fade {
  0%,
  55% {
    opacity: 1;
  }
  to {
    opacity: 0;
  }
}
@keyframes tap-ring {
  from {
    transform: scale(0.05);
    border-width: 10px;
    opacity: 0.25;
  }
  48% {
    opacity: 0.85;
    border-width: 4px;
  }
  to {
    transform: scale(1.05);
    border-width: 1px;
    color: #fff;
    opacity: 0;
  }
}
@keyframes tap-facet {
  from {
    transform: rotate(var(--angle)) translateX(12px) scale(0.12);
  }
  38% {
    transform: rotate(var(--angle)) translateX(var(--reach, 54px)) rotate(22deg);
    opacity: 0.7;
  }
  to {
    transform: rotate(var(--angle)) translateX(calc(var(--reach, 54px) + 8px)) rotateY(165deg);
    opacity: 0;
  }
}
</style>
