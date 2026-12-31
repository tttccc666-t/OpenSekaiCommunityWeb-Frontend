<script setup lang="ts">
import { tr } from '../i18n';

import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import AppIcon from './AppIcon.vue';

// Keep this input independent of an event, a provider, or an API client.
defineProps<{
  action: string;
  hint: string;
  disabled?: boolean;
  required?: boolean;
  limit: number;
  describedBy?: string;
}>();
const message = defineModel<string>({ required: true });
const emit = defineEmits<{ collapse: []; generate: [] }>();
const host = ref<HTMLElement>();
const input = ref<HTMLTextAreaElement>();
const docked = ref(false);
let frame = 0;
let observer: ResizeObserver | undefined;
let lastLayout = '';
function resize() {
  const el = input.value;
  if (!el) return;
  const before = el.style.height;
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 108) + 'px';
  // Reposition in the same render as a line wrap, before the next paint.
  if (docked.value && before !== el.style.height) {
    cancelAnimationFrame(frame);
    place();
  }
}
// Make room in the nearest scrolling sheet when the keyboard opens, or when
// the prompt grows. Never fight manual scrolling while the keyboard stays up.
function makeRoom(wrap: HTMLElement, distance: number) {
  if (distance < 1) return;
  for (let parent = wrap.parentElement; parent; parent = parent.parentElement) {
    if (
      parent.scrollHeight > parent.clientHeight &&
      /^(auto|scroll)$/.test(getComputedStyle(parent).overflowY)
    ) {
      parent.scrollTop += distance;
      return;
    }
  }
}
function place() {
  frame = 0;
  const wrap = host.value,
    viewport = window.visualViewport;
  if (!wrap) return;
  // A zoomed page also has a smaller visual viewport. Don't treat it as a keyboard.
  const attached =
    !!viewport &&
    document.activeElement === input.value &&
    Math.abs(viewport.scale - 1) < 0.05 &&
    window.innerHeight - viewport.height > 100;
  if (attached !== docked.value) {
    docked.value = attached;
    if (attached) {
      schedule();
      return;
    }
  }
  if (!attached || !viewport) {
    lastLayout = '';
    wrap.style.removeProperty('--keyboard-shift');
    return;
  }
  const bottom = viewport.offsetTop + viewport.height - 6;
  const layout = viewport.height + ':' + wrap.offsetHeight;
  if (layout !== lastLayout) {
    lastLayout = layout;
    makeRoom(wrap, wrap.getBoundingClientRect().bottom - bottom);
  }
  wrap.style.setProperty(
    '--keyboard-shift',
    Math.round(bottom - wrap.getBoundingClientRect().bottom) + 'px',
  );
}
function schedule() {
  if (!frame) frame = requestAnimationFrame(place);
}
onMounted(() => {
  if (!document.activeElement?.matches('input, textarea, [contenteditable=true]'))
    input.value?.focus({ preventScroll: true });
  resize();
  window.visualViewport?.addEventListener('resize', schedule);
  window.visualViewport?.addEventListener('scroll', schedule);
  window.addEventListener('scroll', schedule, true);
  if (typeof ResizeObserver !== 'undefined' && host.value) {
    observer = new ResizeObserver(schedule);
    observer.observe(host.value);
  }
});
onBeforeUnmount(() => {
  window.visualViewport?.removeEventListener('resize', schedule);
  window.visualViewport?.removeEventListener('scroll', schedule);
  window.removeEventListener('scroll', schedule, true);
  observer?.disconnect();
  if (frame) cancelAnimationFrame(frame);
});
watch(message, resize, { flush: 'post' });
</script>
<template>
  <div ref="host" class="composer-anchor" :class="{ docked }">
    <div class="composer">
      <button
        type="button"
        @pointerdown="docked && $event.preventDefault()"
        class="composer-back"
        :aria-label="tr('收起 AI 助手')"
        @click="emit('collapse')"
      >
        <AppIcon name="arrow" :size="24" />
      </button>
      <div class="prompt-pill">
        <AppIcon class="prompt-star" name="sparkles" :size="20" />
        <textarea
          ref="input"
          v-model="message"
          rows="1"
          :maxlength="limit"
          :placeholder="hint"
          :aria-label="required ? hint : action + tr('的补充要求（可选）')"
          :aria-required="required || undefined"
          :disabled="disabled"
          @focus="schedule"
          @blur="schedule"
        />
        <button
          type="button"
          @pointerdown="docked && $event.preventDefault()"
          class="composer-run"
          :disabled="disabled || (required && !message.trim())"
          :aria-label="action"
          :aria-describedby="describedBy"
          :title="action"
          @click="emit('generate')"
        >
          <AppIcon name="right" :size="21" /><span>{{ action }}</span>
        </button>
      </div>
    </div>
  </div>
</template>
<style scoped>
.composer-anchor {
  min-width: 0;
  position: relative;
  container: ai-compose / inline-size;
  --shine: linear-gradient(108deg, #ffac57 0%, #f79688 28%, #b88afc 70%, #78c7ff 100%);
}
.composer {
  display: flex;
  gap: 9px;
  align-items: flex-end;
  position: relative;
  isolation: isolate;
}
.docked .composer {
  transform: translateY(var(--keyboard-shift, 0px));
  z-index: 6;
  padding: 12px 10px;
  margin-inline: -10px;
  border-radius: 28px;
  background: color-mix(in srgb, var(--color-base-100) 86%, transparent);
  backdrop-filter: blur(24px) saturate(150%);
  box-shadow:
    0 10px 38px #11092a33,
    inset 0 1px 1px #fff4;
}
.composer-back,
.composer-run {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 44px;
  height: 44px;
  padding: 0;
  border-radius: 50%;
  cursor: pointer;
}
.composer-back {
  background: color-mix(in srgb, var(--color-base-content) 7%, var(--color-base-100));
  margin-bottom: 3px;
  color: var(--color-primary);
}
.composer-back svg {
  transform: rotate(180deg);
}

.prompt-pill {
  display: flex;
  min-width: 0;
  flex: 1;
  align-items: center;
  position: relative;
  isolation: isolate;
  border-radius: 25px;
  padding: 3px 3px 3px 15px;
  gap: 10px;
  background: var(--shine);
}
.prompt-pill::before,
.prompt-pill::after {
  position: absolute;
  content: '';
  border-radius: inherit;
  z-index: -1;
  pointer-events: none;
}
.prompt-pill::before {
  inset: 0;
  background: var(--shine);
  filter: blur(9px);
  opacity: 0.44;
}
.prompt-pill::after {
  inset: 1.25px;
  background: linear-gradient(110deg, #fba6620d, #966df609), var(--color-base-100);
  box-shadow: inset 0 1px 3px #fff3;
}
.prompt-pill:focus-within::before {
  opacity: 0.75;
}
.prompt-star {
  color: #b66a15;
  flex: none;
}
.prompt-pill textarea {
  display: block;
  padding: 0;
  flex: 1;
  min-width: 0;
  width: 0;
  margin-block: 8px;
  font: inherit;
  font-size: 1rem;
  line-height: 22px;
  min-height: 22px;
  resize: none;
  border: none;
  outline: none;
  box-shadow: none;
  background: transparent;
  color: var(--color-base-content);
  scrollbar-width: thin;
  caret-color: var(--color-primary);
}
.prompt-pill textarea::placeholder {
  opacity: 1;
  color: color-mix(in srgb, var(--color-base-content) 65%, transparent);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.composer-run {
  color: var(--color-primary-content);
  background: var(--color-primary);
  gap: 6px;
  border-radius: 22px;
  font-weight: 650;
  align-self: flex-end;
}
.composer-run svg {
  transform: rotate(-90deg);
}
.composer-run span {
  display: none;
}
.composer-run:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
html[data-theme='ojsk-dark'] .composer-back,
html[data-theme='ojsk-dark'] .prompt-star {
  color: #ffcb79;
}
html[data-theme='ojsk-dark'] .prompt-pill::after {
  background: linear-gradient(107deg, #49352a, #322839 80%, #27283a);
  box-shadow: inset 0 0 14px #ffffff19;
}
html[data-theme='ojsk-dark'] .prompt-pill:focus-within::before {
  opacity: 0.92;
}
@container ai-compose (min-width: 456px) {
  .composer-run {
    width: auto;
    padding-inline: 16px;
  }
  .composer-run span {
    display: inline;
  }
}
@container ai-compose (max-width: 300px) {
  .composer {
    gap: 5px;
  }
  .prompt-pill {
    gap: 6px;
    padding-left: 10px;
  }
  .prompt-star {
    display: none;
  }
}
@media (prefers-reduced-motion: no-preference) {
  html:not([data-motion='reduced']) .prompt-pill::before {
    transition: opacity 0.22s ease;
  }
  html:not([data-motion='reduced']) .prompt-pill:focus-within::before {
    animation: shimmer 4s ease-in-out infinite alternate;
  }
  html:not([data-motion='reduced']) .composer button {
    transition: transform 0.18s ease;
  }
  .composer button:active {
    transform: scale(0.91);
  }
}
@keyframes shimmer {
  from {
    transform: translateX(-2px) scaleY(0.88);
  }
  to {
    transform: translateX(2px) scaleY(1.08);
  }
}
</style>
