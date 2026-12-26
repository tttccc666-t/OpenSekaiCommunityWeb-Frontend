<script setup lang="ts">
import { tr } from '../i18n';

import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useId } from 'vue';
import { vGlassPanel } from '../features/glass/glassPanel';
import AppIcon from './AppIcon.vue';
import { canOpen, choicesFor, popupPlacement } from './selectOptions';

// The native field stays in its form and keeps DOM focus. Only its flyout
// changes, so Vue v-model, React's Glisse Select and form validation all see
// the same field. There is at most one menu, even in a long admin table.
const id = 'select-list-' + useId();
const trigger = shallowRef<HTMLSelectElement>();
const label = computed(() => {
  const select = trigger.value;
  if (!select) return;
  const explicit = select.getAttribute('aria-label');
  if (explicit) return explicit;
  // Implicit labels often also wrap the select and a longer help sentence.
  const copy = select.labels[0]?.cloneNode(true) as HTMLLabelElement | undefined;
  copy?.querySelectorAll('select,small').forEach((node) => node.remove());
  return copy?.textContent?.trim() || tr('可选项');
});
const choices = shallowRef<ReturnType<typeof choicesFor>>([]);
const panel = ref<HTMLElement>();
const list = ref<HTMLElement>();
const active = ref(-1);
let cleanup: (() => void) | undefined;
let typed = '';
let lastTyped = 0;

function close() {
  cleanup?.();
  cleanup = undefined;
  choices.value = [];
  trigger.value = undefined;
  typed = '';
  active.value = -1;
}

function move(index: number, scroll = true) {
  const entry = choices.value[index];
  if (!entry || entry.disabled || (!scroll && index === active.value)) return;
  active.value = index;
  const optionId = id + '-' + index;
  trigger.value?.setAttribute('aria-activedescendant', optionId);
  if (!scroll || !list.value) return;
  const option = document.getElementById(optionId);
  if (!option) return;
  const { offsetTop: top, offsetHeight: height } = option;
  const { scrollTop, clientHeight } = list.value;
  if (top < scrollTop) list.value.scrollTop = top;
  else if (top + height > scrollTop + clientHeight)
    list.value.scrollTop = top + height - clientHeight;
}

function choose(index: number) {
  const select = trigger.value;
  const entry = choices.value[index];
  close();
  if (!canOpen(select) || !entry || entry.disabled || !select.contains(entry.option)) return;
  if (entry.option.selected) return;
  select.selectedIndex = entry.option.index;
  select.dispatchEvent(new Event('input', { bubbles: true }));
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

function place() {
  const select = trigger.value;
  const menu = panel.value;
  const items = list.value;
  if (!select || !menu || !items) return;
  const viewport = window.visualViewport ?? {
    offsetLeft: 0,
    offsetTop: 0,
    width: window.innerWidth,
    height: window.innerHeight,
  };
  const rect = select.getBoundingClientRect();
  if (
    rect.bottom < viewport.offsetTop ||
    rect.top > viewport.offsetTop + viewport.height ||
    rect.right < viewport.offsetLeft ||
    rect.left > viewport.offsetLeft + viewport.width
  ) {
    close();
    return;
  }
  const maxWidth = viewport.width - 20;
  menu.style.minWidth = Math.min(maxWidth, Math.max(172, rect.width)) + 'px';
  menu.style.maxWidth = maxWidth + 'px';
  const width = menu.offsetWidth;
  const { top, left, available, flipped } = popupPlacement(rect, viewport, {
    width,
    height: Math.min(336, items.scrollHeight + 2),
  });
  // On the right (e.g. Settings), line up a wider glass menu with its
  // trigger's trailing edge instead of extending out past the panel.
  const alignEnd =
    document.documentElement.dataset.surface === 'glass' &&
    rect.left >= viewport.offsetLeft + viewport.width / 2 &&
    width > rect.width &&
    rect.right - width >= viewport.offsetLeft + 10;
  menu.style.left = (alignEnd ? Math.min(left, rect.right - width) : left) + 'px';
  menu.style.top = top + 'px';
  menu.style.setProperty('--menu-height', available - 2 + 'px');
  menu.dataset.side = flipped ? 'above' : 'below';
  move(active.value);
}

function open(select: HTMLSelectElement) {
  close();
  const items = choicesFor(select);
  if (!items.length) return;
  select.focus({ preventScroll: true });
  trigger.value = select;
  choices.value = items;
  const saved = ['aria-expanded', 'aria-controls', 'aria-activedescendant'].map(
    (key) => [key, select.getAttribute(key)] as const,
  );
  select.setAttribute('aria-expanded', 'true');
  select.setAttribute('aria-controls', id);
  const selected = items.findIndex((item) => item.option.selected && !item.disabled);
  move(selected < 0 ? items.findIndex((item) => !item.disabled) : selected);

  const controls = new AbortController();
  const { signal } = controls;
  const outside = (event: Event) => {
    if (event.target !== select && !panel.value?.contains(event.target as Node)) close();
  };
  document.addEventListener('pointerdown', outside, { capture: true, signal });
  document.addEventListener('focusin', outside, { capture: true, signal });
  // A delayed scroll from focus or a route transition can arrive after click.
  // Follow the field rather than immediately dismissing the newly opened list.
  const reposition = (event: Event) => {
    if (!panel.value?.contains(event.target as Node)) place();
  };
  document.addEventListener('scroll', reposition, { capture: true, passive: true, signal });
  select.addEventListener('change', close, { signal });
  select.form?.addEventListener('reset', close, { signal });
  select.closest('dialog')?.addEventListener('close', close, { signal });
  window.addEventListener('blur', close, { signal });
  window.addEventListener('resize', place, { signal });
  window.visualViewport?.addEventListener('resize', place, { signal });
  window.visualViewport?.addEventListener('scroll', place, { signal });
  // AJAX filter changes can replace an active select or its options.
  const observer = new MutationObserver((records) => {
    if (!canOpen(select) || records.some((record) => select.contains(record.target))) close();
  });
  observer.observe(document.body, { childList: true, subtree: true });
  observer.observe(select, {
    attributes: true,
    subtree: true,
    characterData: true,
    attributeFilter: ['disabled', 'hidden', 'label', 'multiple', 'size'],
  });
  cleanup = () => {
    observer.disconnect();
    controls.abort();
    for (const [key, value] of saved) {
      if (value === null) select.removeAttribute(key);
      else select.setAttribute(key, value);
    }
  };
  void nextTick(() => {
    if (controls.signal.aborted || !panel.value) return;
    // Top-layer positioning escapes overflow and transformed ancestors. Keep
    // the portal physically in its dialog so it never becomes inert.
    if (panel.value.showPopover && !panel.value.matches(':popover-open')) panel.value.showPopover();
    place();
  });
}

function onMouseDown(event: MouseEvent) {
  // Desktop browsers open their own menu on mousedown; wait for click so a
  // touch scroll passing through the field never opens our list.
  if (event.button === 0 && canOpen(event.target)) event.preventDefault();
}
function onClick(event: MouseEvent) {
  if (!canOpen(event.target) || event.button !== 0) return;
  event.preventDefault();
  if (event.target === trigger.value) close();
  else open(event.target);
}

function onKey(event: KeyboardEvent) {
  const select = event.target;
  if (!canOpen(select) || event.isComposing || event.metaKey || event.ctrlKey) return;
  const key = event.key;
  const wasOpen = select === trigger.value;
  if (key === 'Tab') {
    if (wasOpen) close();
    return;
  }
  const typeahead = !event.altKey && key.length === 1 && key !== ' ';
  const toggle = [' ', 'Enter', 'F4'].includes(key);
  const direction = ['ArrowDown', 'ArrowUp', 'Home', 'End', 'PageDown', 'PageUp'].includes(key);
  if (!typeahead && !toggle && !direction && !(key === 'Escape' && wasOpen)) return;
  event.preventDefault();
  event.stopPropagation();
  if (key === 'Escape') return close();
  if (toggle || (event.altKey && direction)) {
    if (!wasOpen) open(select);
    else if (!event.repeat) choose(active.value);
    return;
  }
  if (!wasOpen) open(select);
  const entries = choices.value;
  if (typeahead) {
    const now = Date.now();
    const letter = key.toLocaleLowerCase();
    typed = now - lastTyped > 700 || typed === letter ? letter : typed + letter;
    lastTyped = now;
    const start = active.value + (typed === letter ? 1 : 0);
    for (let n = 0; n < entries.length; n++) {
      const index = (n + start + entries.length) % entries.length;
      const item = entries[index];
      if (!item.disabled && item.label.toLocaleLowerCase().startsWith(typed)) return move(index);
    }
    return;
  }
  const step = key === 'ArrowUp' || key === 'End' || key === 'PageUp' ? -1 : 1;
  let index = key === 'Home' ? 0 : key === 'End' ? entries.length - 1 : active.value + step;
  let remaining = key.startsWith('Page') ? 6 : 1;
  for (; entries[index]; index += step) {
    if (entries[index].disabled) continue;
    move(index);
    if (!--remaining) break;
  }
}

const events = new AbortController();
onMounted(() => {
  const options = { capture: true, signal: events.signal };
  document.addEventListener('mousedown', onMouseDown, options);
  document.addEventListener('click', onClick, options);
  document.addEventListener('keydown', onKey, options);
});
onBeforeUnmount(() => {
  events.abort();
  close();
});
</script>

<template>
  <Teleport v-if="trigger" :to="trigger.closest('dialog') ?? 'body'">
    <div ref="panel" v-glass-panel popover="manual" class="select-popover" @mousedown.prevent>
      <div
        ref="list"
        :id="id"
        class="select-options"
        role="listbox"
        :aria-labelledby="
          trigger.getAttribute('aria-labelledby') || trigger.labels[0]?.id || undefined
        "
        :aria-label="label"
      >
        <template v-for="(entry, index) in choices" :key="index">
          <div v-if="entry.heading" class="select-heading" role="presentation">
            {{ entry.heading }}
          </div>
          <div
            :id="id + '-' + index"
            role="option"
            class="select-option"
            :class="{ active: index === active }"
            :aria-selected="entry.option.selected"
            :aria-disabled="entry.disabled"
            @pointermove="$event.pointerType !== 'touch' && move(index, false)"
            @click.stop="!entry.disabled && choose(index)"
          >
            <span>{{ entry.label }}</span>
            <AppIcon v-if="entry.option.selected" name="check" :size="18" />
          </div>
        </template>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.select-popover {
  position: fixed;
  inset: auto;
  margin: 0;
  padding: 0;
  width: max-content;
  box-sizing: border-box;
  /* The UA popover scroll box clips the material. Only the list scrolls;
     the top layer handles stacking, including inside a native dialog. */
  overflow: visible;
  border: 1px solid transparent;
  border-radius: 18px;
  background: transparent;
  color: var(--color-base-content);
  font-size: calc(14px * var(--ui-font-scale, 1));
  line-height: 1.45;
  font-weight: 500;
  text-align: start;
  user-select: none;
}
.select-popover:where(:not(:has(> [data-panel-material] > .lg-glass))) {
  /* Standard theme or unavailable Glisse chunk: retain a legible paper menu. */
  border-color: color-mix(in srgb, var(--color-base-content) 14%, transparent);
  background: var(--color-base-100);
  box-shadow:
    0 12px 42px #09071830,
    0 3px 10px #0907180c;
}
html[data-surface='glass'] .select-popover {
  border-radius: 24px;
}
.select-options {
  position: relative;
  display: grid;
  padding: 6px;
  gap: 2px;
  max-height: min(334px, var(--menu-height, 334px));
  box-sizing: border-box;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}
.select-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  gap: 14px;
  min-height: 40px;
  overflow-wrap: anywhere;
  border-radius: 12px;
  cursor: pointer;
}
.select-option svg {
  flex: none;
}
.select-heading {
  padding: 8px 12px 3px;
  font-size: 0.85em;
  color: color-mix(in srgb, var(--color-base-content) 70%, transparent);
}
.select-option[aria-disabled='true'] {
  cursor: not-allowed;
  opacity: 0.5;
}
.select-option[aria-selected='true'] {
  color: color-mix(in srgb, var(--color-primary) 72%, var(--color-base-content));
  font-weight: 650;
}
.select-option[aria-selected='true'] svg {
  color: var(--color-primary);
}
.select-option.active {
  background: color-mix(in srgb, var(--color-primary) 13%, transparent);
}
html[data-surface='glass'] .select-option {
  border-radius: 18px;
}
html[data-surface='glass'] .select-option[aria-selected='true'] {
  color: color-mix(in srgb, var(--color-primary) 36%, var(--color-base-content));
}
html[data-surface='glass'] .select-option.active {
  background: color-mix(in srgb, var(--color-base-content) 10%, transparent);
}
html[data-surface='glass'] .select-option.active[aria-selected='true'] {
  background: color-mix(in srgb, var(--color-primary) 20%, transparent);
}
@media (pointer: coarse) {
  .select-option {
    min-height: 44px;
  }
}
@media (prefers-reduced-motion: no-preference) {
  html:not([data-motion='reduced']) .select-options {
    animation: menu-open 130ms ease-out;
  }
}
.select-popover[data-side='above'] .select-options {
  --enter-shift: 3px;
}
@keyframes menu-open {
  from {
    opacity: 0;
    transform: translateY(var(--enter-shift, -3px));
  }
}
@media (forced-colors: active) {
  .select-option.active {
    outline: 2px solid Highlight;
    outline-offset: -2px;
  }
}
</style>
