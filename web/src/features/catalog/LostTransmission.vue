<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import { tr } from '../../i18n';

const emit = defineEmits<{ corrupt: [count: number]; reveal: []; finish: [] }>();
const modal = ref<HTMLDialogElement>();
const elapsed = ref(8);
const stage = ref(0);
const timers: ReturnType<typeof setTimeout>[] = [];
function after(ms: number, action: () => void) {
  timers.push(setTimeout(action, ms));
}
onMounted(() => {
  const el = modal.value;
  if (!el?.showModal) {
    emit('finish');
    return;
  }
  el.showModal();
  for (let i = 1; i <= 4; i++) after(490 + 580 * (i - 1), () => emit('corrupt', i));
  for (let i = 1; i <= 3; i++)
    after(1000 * i, () => {
      elapsed.value = 8 + i;
    });
  after(3280, () => {
    stage.value = 1;
  });
  after(4100, () => {
    stage.value = 2;
    emit('reveal');
  });
  after(4840, () => {
    stage.value = 3;
  });
  after(8000, () => {
    stage.value = 4;
  });
  after(8500, () => emit('finish'));
});
onBeforeUnmount(() => {
  timers.forEach(clearTimeout);
  modal.value?.close();
});
</script>

<template>
  <Teleport to="body">
    <dialog
      ref="modal"
      class="lost-transmission"
      aria-label="#67"
      :class="{ locked: stage > 0, restoring: stage === 4 }"
      @cancel.prevent="emit('finish')"
    >
      <button class="leave" type="button" autofocus @click="emit('finish')">
        <AppIcon name="close" :size="30" />{{ tr('退出') }}
      </button>
      <div v-if="!stage" class="overrun" aria-hidden="true">
        <span>#67</span>
        <span>0:{{ elapsed.toString().padStart(2, '0') }}</span>
        <div class="duration"><i /></div>
        <span>0:08</span>
      </div>
      <div v-else class="signal">
        <article class="report">
          <h2 lang="en">[AUTHORIZED TEST]</h2>
          <dl>
            <div>
              <dt>{{ tr('测试开始时间：') }}</dt>
              <dd class="timestamp">2026-07-24 14:39:05</dd>
            </div>
            <div>
              <dt>{{ tr('测试持续时间：') }}</dt>
              <dd class="hours">
                <span aria-hidden="true"><i v-for="n in 6" :key="n" /></span>{{ tr('小时') }}
              </dd>
            </div>
            <div class="subject">
              <dt>{{ tr('测试对象：') }}</dt>
              <dd aria-live="polite">
                <strong v-if="stage >= 2">{{ tr('你') }}</strong
                ><i />
              </dd>
            </div>
          </dl>
          <p :class="{ visible: stage >= 3 }" lang="en">Safe to delete.</p>
        </article>
      </div>
    </dialog>
  </Teleport>
</template>
<style>
html:has(.lost-transmission[open]) {
  overflow: hidden;
}
html:has(.lost-transmission[open]) #app {
  filter: grayscale(1) brightness(0.6);
}
@media (prefers-reduced-motion: no-preference) {
  html:not([data-motion='reduced']):has(.lost-transmission[open]) #app {
    transition: filter 2.4s ease-in;
  }
}
</style>
<style scoped>
.lost-transmission {
  position: fixed;
  inset: 0;
  padding: 0;
  border: none;
  width: 100%;
  height: 100%;
  max-width: none;
  max-height: none;
  margin: 0;
  overflow: auto;
  color: #f5f6fa;
  background: transparent;
  isolation: isolate;
  color-scheme: dark;
}
.lost-transmission::backdrop {
  background: transparent;
}
.lost-transmission[open] {
  display: grid;
}
.leave {
  position: fixed;
  top: calc(env(safe-area-inset-top) + clamp(8px, 2.7vh, 28px));
  right: calc(env(safe-area-inset-right) + clamp(10px, 2vw, 32px));
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 0.36em;
  min-height: 44px;
  padding: 0 0.55em;
  cursor: pointer;
  color: #f5f6fa;
  background: #060709e6;
  border-radius: 7px;
  font-size: clamp(15px, 1.5vw, 23px);
}
.locked .leave {
  background: transparent;
  color: #b3b6bd;
}
.leave:hover {
  color: white;
}
.leave:focus-visible {
  outline: 1px solid currentColor;
}
.overrun {
  align-self: end;
  justify-self: center;
  display: grid;
  grid-template-columns: auto auto 1fr auto;
  align-items: center;
  gap: clamp(12px, 2vw, 28px);
  width: min(94%, 900px);
  margin-bottom: max(calc(5vh + env(safe-area-inset-bottom)), 32px);
  padding: 22px clamp(16px, 2.5vw, 32px);
  border: 1px solid #505359;
  background: #08090bf7;
  font:
    clamp(14px, 1.5vw, 20px) / 1.4 ui-monospace,
    monospace;
  letter-spacing: 0.04em;
}
.duration {
  margin-right: 24%;
  background: #f2f2f5;
  height: 2px;
}
.duration i {
  display: block;
  width: 31%;
  background: #ff4b51;
  height: 100%;
  margin-left: 100%;
  transform-origin: left;
}
.signal {
  --size: clamp(12px, min(3.65vw, 5.25vh), 32px);
  display: grid;
  place-items: center;
  position: relative;
  min-height: 100%;
  background: repeating-linear-gradient(#ffffff03 0 1px, transparent 1px 4px), #050608;
  padding: max(50px, env(safe-area-inset-top)) 0 max(20px, env(safe-area-inset-bottom));
  font-size: var(--size);
}
.signal::before,
.signal::after {
  content: '';
  position: absolute;
  inset: 1.75% 0 auto;
  height: 1px;
  background: repeating-linear-gradient(
    90deg,
    #65687044 0 3%,
    #25272930 4% 12%,
    #94959d38 15% 17%,
    transparent 18% 23%
  );
  box-shadow: 0 -4px #83858912;
}
.signal::after {
  inset: auto 0 1.8%;
  transform: scaleX(-1);
}
.report {
  width: min(24.6em, 90vw);
  padding-bottom: 1.6em;
  font-weight: 400;
  line-height: 1.48;
}
.report :is(h2, .timestamp, p) {
  font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', monospace;
  letter-spacing: 0.04em;
}
.report h2 {
  position: relative;
  font-size: 1.65em;
  font-weight: 500;
  letter-spacing: 0.035em;
  line-height: 1.16;
  padding-bottom: 0.47em;
  margin: 0 0 0.55em;
  border-bottom: 1px solid #45474c;
  text-shadow:
    0.028em 0 #9a373c,
    -0.028em 0 #417087;
}
.report h2::after {
  content: '';
  position: absolute;
  bottom: -1px;
  left: 0;
  width: 0.9em;
  height: 2px;
  background: #ff4249;
}
.report dl {
  margin: 0;
}
.report dl div {
  display: grid;
  grid-template-columns: 42% 1fr;
  align-items: center;
  margin-top: 0.4em;
}
.report dt,
.report p {
  color: #acb2bd;
}
.report dd {
  margin: 0;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.hours,
.hours span,
.subject dd {
  display: flex;
  align-items: center;
}
.hours span {
  gap: 0.18em;
  margin-right: 0.5em;
}
.hours i {
  width: 0.65em;
  aspect-ratio: 1;
  background: currentColor;
}
.report .subject {
  margin-top: 1em;
}
.subject dd {
  min-height: 1.8em;
  color: #ff4048;
}
.subject dd strong {
  font-weight: 700;
  font-size: 1.39em;
  line-height: 1.2;
}
.subject dd i {
  background: currentColor;
  width: 2px;
  height: 1.3em;
  margin-left: 0.52em;
}
.report p {
  margin: 2.1em 0 0;
  opacity: 0;
}
.report p.visible {
  opacity: 1;
}
@media (prefers-reduced-motion: no-preference) {
  html:not([data-motion='reduced']) .duration i {
    animation: overshoot 3.28s linear;
  }
  html:not([data-motion='reduced']) .signal {
    animation: acquire 0.31s ease-out;
  }
  html:not([data-motion='reduced']) .restoring .signal {
    animation: cut 0.5s ease-in both;
  }
  html:not([data-motion='reduced']) .subject dd i {
    animation: cursor 1.2s ease-in-out infinite;
  }
  html:not([data-motion='reduced']) .report p {
    transition: opacity 0.4s;
  }
}
@keyframes cursor {
  50% {
    opacity: 0.18;
  }
}
@keyframes overshoot {
  from {
    transform: scaleX(0);
  }
}
@keyframes acquire {
  from {
    opacity: 0;
  }
}
@keyframes cut {
  0% {
    opacity: 1;
  }
  46% {
    transform: scaleY(0.004);
    opacity: 1;
  }
  100% {
    transform: scale(0.08, 0.004);
    opacity: 0;
  }
}
@media (max-width: 560px) and (orientation: portrait) {
  .report {
    padding-bottom: 2em;
  }
  .report h2 {
    font-size: 1.82em;
    padding-bottom: 0.8em;
    margin-bottom: 1em;
  }
  .report dl div {
    margin-top: 0.8em;
  }
  .report .subject {
    margin-top: 1.6em;
  }
  .report p {
    margin-top: 3em;
  }
}
</style>
