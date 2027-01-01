<script setup lang="ts">
import { tr } from '../../../i18n';

// SPDX-License-Identifier: AGPL-3.0-only
import { onBeforeUnmount, onMounted, ref } from 'vue';
import Icon from './EditorIcon.vue';
import type { Note } from './model';

export type TimelineTarget = { x: number; y: number; tick: number; note?: Note; step?: number };
const props = defineProps<{
  target: TimelineTarget;
  count: number;
  hasClip: boolean;
  canJoin: boolean;
}>();
const emit = defineEmits<{
  close: [];
  copy: [];
  cut: [];
  mirror: [];
  remove: [];
  quantize: [];
  selectAll: [];
  paste: [tick: number, flip: boolean];
  locate: [tick: number];
  split: [index: number];
  removeStep: [index: number];
  join: [];
  batch: [];
}>();
const popup = ref<HTMLElement>();
const step = props.target.step;
const hit = props.target.note;
const single = props.count === 1;
const heading = !hit
  ? tr('时间轴')
  : !single
    ? tr('已选') + ' ' + props.count + ' ' + tr('个音符')
    : step !== undefined
      ? tr('长按中继')
      : hit.type === 'hold'
        ? tr('长按')
        : tr('音符');
function close() {
  emit('close');
}
function focusItem(index: number) {
  const items = Array.from(
    popup.value!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'),
  );
  items[(index + items.length) % items.length]?.focus({ preventScroll: true });
}
function key(e: KeyboardEvent) {
  const items = Array.from(
    popup.value!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'),
  );
  const index = items.indexOf(document.activeElement as HTMLButtonElement);
  switch (e.key) {
    case 'Escape':
    case 'Tab':
      close();
      break;
    case 'Home':
      focusItem(0);
      break;
    case 'End':
      focusItem(-1);
      break;
    case 'ArrowDown':
      focusItem(index + 1);
      break;
    case 'ArrowUp':
      focusItem(index - 1);
      break;
    default:
      return;
  }
  e.preventDefault();
  (document.activeElement as HTMLElement)?.scrollIntoView?.({ block: 'nearest' });
}
onMounted(() => {
  const el = popup.value!;
  const { x, y } = props.target;
  el.style.left = Math.max(6, Math.min(x, innerWidth - el.offsetWidth - 6)) + 'px';
  el.style.top = Math.max(6, Math.min(y, innerHeight - el.offsetHeight - 6)) + 'px';
  focusItem(0);
  window.addEventListener('resize', close);
  window.addEventListener('blur', close);
});
onBeforeUnmount(() => {
  window.removeEventListener('resize', close);
  window.removeEventListener('blur', close);
});
</script>

<template>
  <div
    class="timeline-dismiss"
    @pointerdown.self.prevent="close"
    @contextmenu.prevent
    @keydown.stop="key"
  >
    <section
      role="menu"
      :aria-label="tr('时间轴快捷菜单')"
      ref="popup"
      @click="($event.target as HTMLElement).closest('button') && close()"
    >
      <header>
        {{ heading }} <small>{{ target.tick }} tick</small>
      </header>
      <template v-if="hit">
        <button role="menuitem" @click="emit('copy')">
          <Icon name="copy" />{{ tr('复制') }}<small>Ctrl+C</small>
        </button>
        <button role="menuitem" @click="emit('cut')">
          <Icon name="cut" />{{ tr('剪切') }}<small>Ctrl+X</small>
        </button>
        <button role="menuitem" @click="emit('mirror')">
          <Icon name="mirror" />{{ tr('镜像') }}<small>M</small>
        </button>
        <button role="menuitem" @click="emit('quantize')">
          <Icon name="snap" />{{ tr('量化选区') }}<small>Q</small>
        </button>
        <button v-if="canJoin" role="menuitem" @click="emit('join')">
          <Icon name="hold" />{{ tr('连接所选长按') }}
        </button>
        <button
          v-if="
            single && hit.type === 'hold' && step !== undefined && hit.steps[step]?.type !== 'skip'
          "
          role="menuitem"
          @click="emit('split', step)"
        >
          <Icon name="split" />{{ tr('在此分割长按') }}
        </button>
        <hr />
      </template>
      <button role="menuitem" :disabled="!hasClip" @click="emit('paste', target.tick, false)">
        <Icon name="paste" />{{ tr('粘贴到此处') }}
      </button>
      <button role="menuitem" :disabled="!hasClip" @click="emit('paste', target.tick, true)">
        <Icon name="mirror" />{{ tr('镜像粘贴到此处') }}
      </button>
      <button role="menuitem" @click="emit('batch')">
        <Icon name="sliders" />{{ tr('制谱工具箱') }}<small>K</small>
      </button>
      <button role="menuitem" @click="emit('locate', target.tick)">
        <Icon name="forward" />{{ tr('播放线移到此处') }}
      </button>
      <button v-if="!hit" role="menuitem" @click="emit('selectAll')">
        <Icon name="select" />{{ tr('全选') }}<small>Ctrl+A</small>
      </button>
      <template v-else>
        <hr />
        <button
          v-if="single && step !== undefined"
          role="menuitem"
          class="danger"
          @click="emit('removeStep', step)"
        >
          <Icon name="step" />{{ tr('仅删除此中继') }}
        </button>
        <button role="menuitem" class="danger" @click="emit('remove')">
          <Icon name="delete" />{{
            !single
              ? tr('删除选中音符')
              : hit.type === 'hold'
                ? tr('删除整条长按')
                : tr('删除音符')
          }}<small>Del</small>
        </button>
      </template>
    </section>
  </div>
</template>
<style scoped>
.timeline-dismiss {
  position: fixed;
  inset: 0;
  z-index: 110;
  isolation: isolate;
}
section {
  position: absolute;
  max-height: calc(100dvh - 12px);
  width: min(224px, calc(100vw - 12px));
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  padding: 5px;
  color: #f2f4fa;
  background: #24252c;
  border: 1px solid #535762;
  border-radius: 10px;
  box-shadow:
    0 10px 34px #0008,
    0 2px 5px #0005;
}
header,
.timeline-dismiss button {
  display: flex;
  justify-content: flex-start;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 6px 9px;
  font-size: 14px;
  min-height: 32px;
}
header {
  font-size: 12px;
  color: #76e4dc;
}
small {
  margin-left: auto;
  color: #adb2c1;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
svg {
  width: 17px;
  height: 17px;
}
hr {
  height: 1px;
  background: #ffffff22;
  border: 0;
  margin: 4px 7px;
}
.timeline-dismiss .danger {
  color: #ffabb1;
}
.timeline-dismiss button:focus-visible {
  background: #245b86;
  outline-offset: -2px;
}
@media (pointer: coarse) {
  .timeline-dismiss button {
    min-height: 42px;
  }
}
</style>
