<script setup lang="ts">
import { tr } from '../i18n';

import { nextTick, ref, useId, watch } from 'vue';
import AppIcon from './AppIcon.vue';

// The owner keeps the draft and decides when (or whether) to call a model.
// Expanding and collapsing this control must never submit a form.
const props = defineProps<{
  label: string;
  placement: 'text' | 'image' | 'row';
  disabled?: boolean;
  pending?: boolean;
  ready?: boolean;
  failed?: boolean;
}>();
const open = defineModel<boolean>('open', { required: true });
const id = useId();
const trigger = ref<HTMLButtonElement>();
const panel = ref<HTMLElement>();
function collapse() {
  open.value = false;
  void nextTick(() => trigger.value?.focus({ preventScroll: true }));
}
function keydown(event: KeyboardEvent) {
  if (!open.value || event.key !== 'Escape' || event.isComposing) return;
  event.preventDefault();
  event.stopPropagation();
  collapse();
}
function reveal() {
  // Wait for the drawer's final height, including inside a scrolling dialog.
  if (open.value && !panel.value?.querySelector('.docked'))
    panel.value?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}
function deactivate(element: Element) {
  // Vue keeps leaving elements in the DOM until the animation finishes.
  element.setAttribute('inert', '');
}
watch(
  () => props.pending,
  (pending) => {
    if (pending && open.value) trigger.value?.focus({ preventScroll: true });
  },
  { flush: 'post' },
);
watch(
  () => props.ready || props.failed,
  (finished) => {
    const box = panel.value?.getBoundingClientRect();
    if (finished && box && box.top < window.innerHeight && box.bottom > 0) reveal();
  },
  { flush: 'post' },
);
defineExpose({ collapse });
</script>
<template>
  <div class="ai-field" :class="'ai-' + placement" @keydown="keydown">
    <div class="ai-anchor">
      <slot />
      <button
        v-show="!open || pending || ready"
        ref="trigger"
        type="button"
        class="ai-orb"
        :class="{ pending, ready, failed }"
        :aria-label="label"
        :title="label"
        :aria-expanded="open"
        :aria-controls="open ? id : undefined"
        :aria-describedby="pending || ready || failed ? id + '-status' : undefined"
        :disabled="disabled"
        @click="open ? collapse() : (open = true)"
      >
        <span class="ai-pearl">
          <AppIcon :name="open ? 'close' : ready ? 'check' : 'sparkles'" :size="21" />
        </span>
        <span v-if="pending || ready || failed" :id="id + '-status'" class="sr-only">{{
          pending ? tr('正在生成') : ready ? tr('有待确认的草稿') : tr('生成失败')
        }}</span>
      </button>
    </div>
    <Transition name="ai-unfold" @after-enter="reveal" @before-leave="deactivate">
      <section v-if="open" :id="id" ref="panel" class="ai-drawer" :aria-label="label">
        <div class="ai-clip">
          <div class="ai-sheet"><slot name="panel" /></div>
        </div>
      </section>
    </Transition>
  </div>
</template>
<style scoped>
.ai-field,
.ai-anchor {
  position: relative;
  min-width: 0;
}
.ai-anchor {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
}
.ai-text .ai-anchor :slotted(textarea) {
  padding-inline-end: 60px;
}
.ai-row .ai-anchor {
  align-items: center;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 10px;
}
.ai-orb {
  position: relative;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  cursor: pointer;
  touch-action: manipulation;
  isolation: isolate;
  color: white;
  -webkit-tap-highlight-color: transparent;
}
.ai-field:not(.ai-row) .ai-orb {
  position: absolute;
  inset-inline-end: 8px;
  top: 7px;
  z-index: 1;
}
.ai-image .ai-orb {
  background: #17144666;
  backdrop-filter: blur(10px);
}
.ai-pearl {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  color: white;
  background:
    radial-gradient(85% 78% at 20% 8%, #69edff 0%, transparent 75%),
    radial-gradient(85% 64% at 82% 93%, #ff97d4 0%, transparent 75%),
    linear-gradient(135deg, #2787e8, #5641ce 53%, #8835ca);
  box-shadow:
    inset 0 1px 2px #ffffffaa,
    0 2px 9px #5039b645;
}
.ai-orb:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.ai-image .ai-orb:focus-visible {
  outline-color: white;
}
.ai-orb:disabled {
  cursor: not-allowed;
  opacity: 0.56;
}
.ai-orb[aria-expanded='true'] .ai-pearl {
  transform: scale(0.9) rotate(90deg);
}
.ai-orb::after {
  content: '';
  position: absolute;
  inset: 1px;
  border-radius: inherit;
  border: 2px solid transparent;
}
.ai-orb.pending::after {
  border-color: #8c75fa #82daff transparent #f1ace5;
}
.ai-orb.ready .ai-pearl {
  background: var(--color-primary);
  color: var(--color-primary-content);
}
.ai-orb.failed::before {
  content: '';
  position: absolute;
  z-index: 1;
  width: 11px;
  height: 11px;
  top: 4px;
  right: 4px;
  border-radius: 50%;
  background: var(--color-error);
  border: 2px solid var(--color-base-100);
}
.ai-drawer {
  display: grid;
  grid-template-rows: 1fr;
  scroll-margin-block: 12px 88px;
}
.ai-clip {
  min-height: 0;
}
.ai-unfold-enter-active .ai-clip,
.ai-unfold-leave-active .ai-clip {
  overflow: hidden;
}
.ai-sheet {
  margin-top: 10px;
  background: color-mix(in srgb, var(--color-primary) 5%, var(--color-base-100));
  border: 1px solid color-mix(in srgb, var(--color-primary) 20%, transparent);
  border-radius: 16px;
  padding: clamp(12px, 2vw, 18px);
  min-width: 0;
}
.ai-sheet:has(.composer-anchor) {
  border-radius: 23px;
  border-color: color-mix(in srgb, var(--color-base-content) 9%, transparent);
  background: linear-gradient(110deg, #f6b56e10, #bd86fb12 62%, #6dabff0d);
  box-shadow: inset 0 1px 1px #ffffff35;
}
.ai-field:has(.docked) {
  z-index: 5;
}
.ai-image .ai-sheet:has(.composer-anchor) {
  margin-top: -8px;
  position: relative;
  backdrop-filter: blur(18px);
}
html[data-surface='glass'] .ai-sheet {
  background: color-mix(in srgb, var(--color-primary) 10%, transparent);
}
@media (hover: hover) {
  .ai-orb:not(:disabled):hover .ai-pearl {
    transform: scale(1.09) rotate(-10deg);
    box-shadow:
      inset 0 1px 2px #ffffffaa,
      0 2px 15px #5039b65c;
  }
}
.ai-orb:not(:disabled):active .ai-pearl {
  transform: scale(0.86);
}
@media (prefers-reduced-motion: no-preference) {
  html:not([data-motion='reduced']) .ai-pearl {
    transition:
      transform 280ms cubic-bezier(0.2, 0.9, 0.25, 1.42),
      box-shadow 180ms ease;
  }
  html:not([data-motion='reduced']) .ai-orb.pending::after {
    animation: orbit 1s linear infinite;
  }
  html:not([data-motion='reduced']) .ai-unfold-enter-active,
  html:not([data-motion='reduced']) .ai-unfold-leave-active {
    /* Reveal from the orb without moving the keyboard anchor's coordinates. */
    clip-path: inset(0 round 16px);
    transition:
      grid-template-rows 230ms ease,
      opacity 170ms ease,
      clip-path 230ms cubic-bezier(0.2, 0.8, 0.2, 1);
  }
  .ai-unfold-enter-from,
  .ai-unfold-leave-to {
    grid-template-rows: 0fr;
    opacity: 0;
    clip-path: inset(0 7px 0 calc(100% - 52px) round 24px);
  }
  .ai-unfold-leave-active {
    pointer-events: none;
  }
}
@keyframes orbit {
  to {
    transform: rotate(360deg);
  }
}
</style>
