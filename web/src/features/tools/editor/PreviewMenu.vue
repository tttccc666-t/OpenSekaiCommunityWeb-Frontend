<script setup lang="ts">
import { tr } from '../../../i18n';

// SPDX-License-Identifier: AGPL-3.0-only
import { onMounted, onBeforeUnmount, ref, watch } from 'vue';
import Icon from './EditorIcon.vue';

const props = defineProps<{
  point: { x: number; y: number };
  items: { label: string; checked: boolean; action: () => void; shortcut?: string }[];
}>();
const emit = defineEmits<{ close: [] }>();
const menu = ref<HTMLElement>();

function position() {
  const el = menu.value;
  if (!el) return;
  const width = el.ownerDocument.documentElement.clientWidth;
  const height = el.ownerDocument.documentElement.clientHeight;
  el.style.left = Math.max(4, Math.min(width - el.offsetWidth - 4, props.point.x)) + 'px';
  el.style.top = Math.max(4, Math.min(height - el.offsetHeight - 4, props.point.y)) + 'px';
}
function key(event: KeyboardEvent) {
  const items = Array.from(menu.value!.querySelectorAll('button'));
  const current = items.indexOf(document.activeElement as HTMLButtonElement);
  if (event.key === 'Escape' || event.key === 'Tab') {
    event.preventDefault();
    emit('close');
    return;
  }
  const i =
    event.key === 'ArrowDown'
      ? (current + 1) % items.length
      : event.key === 'ArrowUp'
        ? (current + items.length - 1) % items.length
        : event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? items.length - 1
            : -1;
  if (i !== -1) {
    event.preventDefault();
    items[i].focus();
  }
}
watch(() => props.point, position, { flush: 'post' });
onMounted(() => {
  position();
  menu.value?.querySelector('button')?.focus({ preventScroll: true });
  window.addEventListener('resize', position);
});
onBeforeUnmount(() => window.removeEventListener('resize', position));
</script>

<template>
  <div
    class="preview-menu"
    ref="menu"
    role="menu"
    :aria-label="tr('全屏预览菜单')"
    @contextmenu.prevent
    @keydown.stop="key"
    @pointerdown.stop
  >
    <button
      v-for="item in items"
      :key="item.label"
      role="menuitemcheckbox"
      :aria-checked="item.checked"
      @click="
        emit('close');
        item.action();
      "
    >
      <span>{{ item.label }}</span
      ><small v-if="item.shortcut">{{ item.shortcut }}</small
      ><Icon v-if="item.checked" name="check" />
    </button>
  </div>
</template>

<style scoped>
.preview-menu {
  position: fixed;
  z-index: 8;
  max-height: calc(100dvh - 8px);
  max-width: calc(100vw - 8px);
  min-width: min(209px, calc(100vw - 8px));
  overflow: auto;
  overscroll-behavior: contain;
  padding: 4px;
  border: 1px solid var(--edge);
  background: var(--panel);
  border-radius: 5px;
  box-shadow: 0 6px 16px #0006;
}
.preview-menu button {
  display: grid;
  grid-template-columns: 1fr auto 17px;
  width: 100%;
  padding: 4px 9px;
  min-height: 27px;
  font-size: 13px;
  text-align: left;
  border-radius: 3px;
}
.preview-menu svg {
  grid-column: 3;
  width: 15px;
  height: 15px;
}
.preview-menu button:focus-visible {
  outline-offset: -2px;
  background: #3c5571;
}
.preview-menu small {
  color: #c8c9d0;
}
@media (pointer: coarse) {
  .preview-menu button {
    min-height: 38px;
  }
}
</style>
