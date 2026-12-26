<script setup lang="ts">
import { tr } from '../../i18n';

import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import { theme } from '../../lib/preferences';
import { vGlassPanel } from '../glass/glassPanel';
import { rememberVisit, tourOpen, welcomeVisitor } from './tour';
import { tourSteps } from './steps';
import { locateStep, type Placement } from './placement';

const route = useRoute();
const router = useRouter();
const steps = computed(() => tourSteps(route.path, theme.value === 'game'));
const index = ref(0);
const step = computed(() => steps.value[index.value]);
const last = computed(() => index.value === steps.value.length - 1);
const dialog = ref<HTMLDialogElement>();
const stage = ref<HTMLElement>();
const card = ref<HTMLElement>();
const primary = ref<{ focus: (options?: FocusOptions) => void }>();
const placement = ref<Placement>();
const plazaDemo = ref(false);
let sizeObserver: ResizeObserver | undefined;
let contentObserver: MutationObserver | undefined;
let trigger: HTMLElement | null = null;
let frame: number | undefined;
let disposed = false;

function place() {
  if (!dialog.value?.open || !stage.value || !card.value) return;
  placement.value = locateStep(stage.value, card.value, step.value.targets);
}
function queuePlacement(event?: Event) {
  if (event?.target instanceof Node && dialog.value?.contains(event.target)) return;
  if (frame !== undefined) return;
  frame = requestAnimationFrame(() => {
    frame = undefined;
    place();
  });
}

// The first catalog response, route transitions and the optional glass runtime
// can all replace a target after showModal. Don't pull the page under the user.
function trackLayout() {
  if (typeof ResizeObserver !== 'undefined') {
    sizeObserver = new ResizeObserver(() => queuePlacement());
    for (const node of [stage.value, card.value, document.querySelector('main')]) {
      if (node) sizeObserver.observe(node);
    }
  }
  contentObserver = new MutationObserver((records) => {
    if (
      records.some(
        (record) =>
          !dialog.value?.contains(record.target) &&
          [...record.addedNodes, ...record.removedNodes].some((node) => node instanceof Element),
      )
    )
      queuePlacement();
  });
  contentObserver.observe(document.body, { childList: true, subtree: true });
  window.addEventListener('resize', queuePlacement);
  window.addEventListener('scroll', queuePlacement, true);
  window.addEventListener('animationend', queuePlacement, true);
  window.addEventListener('transitionend', queuePlacement, true);
}
function dismiss() {
  if (!tourOpen.value) return;
  sizeObserver?.disconnect();
  contentObserver?.disconnect();
  window.removeEventListener('resize', queuePlacement);
  window.removeEventListener('scroll', queuePlacement, true);
  window.removeEventListener('animationend', queuePlacement, true);
  window.removeEventListener('transitionend', queuePlacement, true);
  if (frame !== undefined) cancelAnimationFrame(frame);
  frame = undefined;
  dialog.value?.close();
  tourOpen.value = false;
  placement.value = undefined;
  plazaDemo.value = false;
  if (trigger?.isConnected) trigger.focus({ preventScroll: true });
  trigger = null;
}
function go(to: number) {
  if (to < 0 || to >= steps.value.length) return;
  index.value = to;
  if (!to) primary.value?.focus({ preventScroll: true });
}
async function demonstrate() {
  if (plazaDemo.value) return;
  plazaDemo.value = true;
  try {
    await router.push('/');
  } finally {
    if (route.path !== '/') plazaDemo.value = false;
  }
}

watch(tourOpen, async (open) => {
  if (!open) return;
  index.value = 0;
  trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  await nextTick();
  if (disposed || !dialog.value || !tourOpen.value) return;
  if (typeof dialog.value.showModal !== 'function') {
    tourOpen.value = false;
    return;
  }
  dialog.value.showModal();
  rememberVisit();
  primary.value?.focus({ preventScroll: true });
  place();
  trackLayout();
});
watch(
  step,
  () => {
    if (card.value) card.value.scrollTop = 0;
    place();
  },
  { flush: 'post' },
);
watch(
  () => route.fullPath,
  (path) => {
    // Only an explicit trip from Settings keeps the guide open, including
    // the plaza's one-time restoration of saved filter query parameters.
    if (plazaDemo.value && route.path === '/') {
      go(0);
      return;
    }
    dismiss();
    if (router.currentRoute.value.matched.length) welcomeVisitor(path);
  },
  { flush: 'post' },
);
onMounted(async () => {
  await router.isReady();
  if (!disposed && router.currentRoute.value.matched.length) welcomeVisitor(route.fullPath);
});
onBeforeUnmount(() => {
  disposed = true;
  dismiss();
});
</script>
<template>
  <Teleport to="body">
    <dialog
      v-if="tourOpen"
      ref="dialog"
      class="tour-dialog"
      :aria-label="tr('新手引导')"
      aria-describedby="tour-step-title tour-step-copy"
      @cancel.prevent="dismiss"
      @keydown.stop
      @keydown.esc.prevent="dismiss"
      @keydown.left.prevent="go(index - 1)"
      @keydown.right.prevent="go(index + 1)"
    >
      <div ref="stage" class="tour-stage">
        <div
          v-if="placement"
          class="tour-highlight"
          :style="placement.target"
          :data-side="placement.side"
          aria-hidden="true"
        />
        <div v-else class="tour-shade" aria-hidden="true" />
        <section ref="card" v-glass-panel class="tour-card" :style="placement?.card">
          <header>
            <span class="tour-symbol"><AppIcon :name="step.icon" :size="21" /></span>
            <b>{{ tr('新手引导') }}</b>
            <span class="tour-count">{{ index + 1 }} / {{ steps.length }}</span>
            <UiButton type="button" size="sm" class="btn btn-ghost" @click="dismiss">{{
              last ? tr('关闭') : tr('跳过')
            }}</UiButton>
          </header>
          <nav class="tour-progress" :aria-label="tr('选择引导步骤')">
            <button
              v-for="(item, n) in steps"
              :key="item.label"
              type="button"
              :aria-current="index === n ? 'step' : undefined"
              :aria-label="item.label + tr('，第') + (n + 1) + tr('步：') + item.title"
              @click="go(n)"
            >
              {{ item.label }}
            </button>
          </nav>
          <div aria-live="polite" aria-atomic="true">
            <div :key="step.title" class="tour-copy">
              <span class="sr-only"
                >{{ tr('第') }} {{ index + 1 }} {{ tr('步，共') }} {{ steps.length }}
                {{ tr('步') }}</span
              >
              <h2 id="tour-step-title">{{ step.title }}</h2>
              <p id="tour-step-copy">{{ step.body }}</p>
            </div>
          </div>
          <footer>
            <UiButton v-if="index" type="button" class="btn btn-ghost" @click="go(index - 1)">
              {{ tr('上一步') }}
            </UiButton>
            <UiButton
              v-else-if="route.path === '/settings'"
              type="button"
              class="btn btn-ghost"
              :disabled="plazaDemo"
              @click="demonstrate"
            >
              {{ tr('去广场演示') }}
            </UiButton>
            <UiButton
              ref="primary"
              type="button"
              class="btn btn-primary"
              @click="last ? dismiss() : go(index + 1)"
            >
              {{ last ? tr('完成导览') : tr('下一步')
              }}<AppIcon :name="last ? 'check' : 'arrow'" :size="16" />
            </UiButton>
          </footer>
        </section>
      </div>
    </dialog>
  </Teleport>
</template>
<style scoped>
:global(body:has(.tour-dialog[open])) {
  overflow: hidden;
}
.tour-dialog {
  --shade: rgb(7 6 22 / 62%);
  position: fixed;
  inset: 0;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--color-base-content);
  width: 100%;
  height: 100dvh;
  max-width: none;
  max-height: none;
  overflow: hidden;
}
.tour-dialog::backdrop {
  background: transparent;
}
.tour-stage {
  position: absolute;
  inset: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom)
    env(safe-area-inset-left);
  display: grid;
  place-items: center;
}
.tour-highlight,
.tour-shade {
  position: absolute;
  pointer-events: none;
}
.tour-highlight {
  border-radius: var(--radius-panel);
  outline: 2px solid var(--color-primary);
  box-shadow: 0 0 0 150vmax var(--shade);
  transition-property: left, top, width, height;
  transition-duration: var(--motion-enter);
  transition-timing-function: var(--ease-standard);
}
.tour-highlight::after {
  content: '';
  position: absolute;
  border-radius: 2px;
  background: var(--color-primary);
}
.tour-highlight:is([data-side='below'], [data-side='above'])::after {
  left: calc(50% - 1px);
  width: 2px;
  height: 18px;
}
.tour-highlight:is([data-side='right'], [data-side='left'])::after {
  top: calc(50% - 1px);
  height: 2px;
  width: 18px;
}
.tour-highlight[data-side='below']::after {
  top: 100%;
}
.tour-highlight[data-side='above']::after {
  bottom: 100%;
}
.tour-highlight[data-side='right']::after {
  left: 100%;
}
.tour-highlight[data-side='left']::after {
  right: 100%;
}
.tour-shade {
  inset: -100vmax;
  background: var(--shade);
}
.tour-card {
  position: absolute;
  width: min(24rem, calc(100% - 28px));
  max-height: calc(100% - 28px);
  overflow: auto;
  overscroll-behavior: contain;
  padding: clamp(16px, 4vw, 24px);
  border: 1px solid var(--surface-border);
  border-radius: var(--radius-floating);
  background: var(--color-base-100);
  box-shadow: 0 20px 68px rgb(8 7 20 / 25%);
}
.tour-card header,
.tour-card footer,
.tour-progress {
  display: flex;
  align-items: center;
  gap: 10px;
}
.tour-symbol {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  flex: none;
  border-radius: var(--radius-control);
  color: var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 14%, transparent);
}
.tour-count {
  margin-inline-end: auto;
  white-space: nowrap;
  font-size: 0.8125rem;
  font-variant-numeric: tabular-nums;
  color: color-mix(in srgb, var(--color-base-content) 70%, transparent);
}
.tour-progress {
  gap: 6px;
  margin: 12px 0 16px;
}
.tour-progress button {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
  position: relative;
  padding-block: 6px 10px;
  font-size: 0.8125rem;
  font-weight: 600;
  color: color-mix(in srgb, var(--color-base-content) 72%, transparent);
  transition: color var(--motion-fast);
}
.tour-progress button::after {
  content: '';
  position: absolute;
  inset: auto 0 0;
  border-radius: 4px;
  height: 4px;
  background: color-mix(in srgb, currentColor 20%, transparent);
  transition: background var(--motion-fast);
}
.tour-progress button[aria-current],
.tour-progress button:hover {
  color: var(--color-primary);
}
.tour-progress button[aria-current]::after {
  background: currentColor;
}
.tour-copy {
  animation: tour-in var(--motion-enter) var(--ease-standard);
}
.tour-card h2 {
  font-size: 1.325rem;
  letter-spacing: -0.02em;
  font-weight: 750;
  margin-bottom: 0.4rem;
}
.tour-card p {
  line-height: 1.75;
  font-size: 0.9375rem;
  color: color-mix(in srgb, var(--color-base-content) 86%, transparent);
  text-wrap: pretty;
}
.tour-card footer {
  margin-top: 1.25rem;
  flex-wrap: wrap;
  justify-content: flex-end;
}
.tour-card footer > :first-child:not(:only-child) {
  margin-right: auto;
}
html[data-theme='ojsk-game'] .tour-card {
  border-radius: var(--radius-panel);
  border-color: color-mix(in srgb, var(--color-primary) 54%, transparent);
}
@media (max-width: 380px) {
  .tour-symbol {
    display: none;
  }
  .tour-card header {
    flex-wrap: wrap;
  }
  .tour-card header,
  .tour-card footer {
    gap: 6px;
  }
  .tour-card .btn {
    padding-inline: 10px;
  }
}
@media (max-height: 420px) {
  .tour-card {
    padding: 12px 18px;
  }
  .tour-progress {
    margin: 4px 0 10px;
  }
  .tour-card footer {
    margin-top: 10px;
  }
  .tour-card p {
    line-height: 1.5;
  }
}
@keyframes tour-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .tour-highlight,
  .tour-copy {
    animation: none;
    transition: none;
  }
}
</style>
