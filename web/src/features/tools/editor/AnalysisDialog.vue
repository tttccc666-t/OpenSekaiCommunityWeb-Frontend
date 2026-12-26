<script setup lang="ts">
import { tr } from '../../../i18n';
import { onMounted, ref, watch } from 'vue';
import DraftRating from '../../rating/DraftRating.vue';
import type { Analysis } from '../../rating/contract';
import { handColors } from '../../rating/hands';
import AppIcon from '../../../components/AppIcon.vue';
import type { Chart } from '../engine/timing';
import type { Release } from './community';
const props = defineProps<{
  open: boolean;
  chart: Chart;
  audio?: AudioBuffer | null;
  release?: Release;
}>();
const emit = defineEmits<{
  close: [];
  locate: [tick: number];
  result: [analysis: Analysis | undefined];
  showHands: [];
}>();
const modal = ref<HTMLDialogElement>();
function sync() {
  if (props.open) modal.value?.showModal();
  else modal.value?.close();
}
onMounted(sync);
watch(() => props.open, sync);
</script>
<template>
  <Teleport to="body">
    <dialog
      ref="modal"
      :aria-label="tr('当前谱面难度分析')"
      class="editor-analysis"
      @cancel.prevent="emit('close')"
      @keydown.stop
    >
      <header>
        <h2>{{ tr('当前谱面难度分析') }}</h2>
        <button
          class="btn btn-ghost btn-circle"
          type="button"
          :aria-label="tr('关闭难度分析')"
          @click="emit('close')"
        >
          <AppIcon name="close" />
        </button>
      </header>
      <DraftRating
        :chart
        :audio
        :active="open"
        :difficulty="release?.difficulty"
        :level="release?.level"
        :is-plus="release?.isPlus"
        @result="emit('result', $event)"
        @locate="emit('locate', $event)"
      >
        <template #result>
          <button class="view-hands" type="button" @click="emit('showHands')">
            <b aria-hidden="true" :style="{ background: handColors.L }">L</b>
            <b aria-hidden="true" :style="{ background: handColors.R }">R</b>
            {{ tr('在时间轴和预览中查看手序') }}<AppIcon name="right" :size="18" />
          </button>
        </template>
      </DraftRating>
    </dialog>
  </Teleport>
</template>
<style scoped>
.editor-analysis {
  background: var(--color-base-100);
  color: var(--color-base-content);
  margin: auto;
  border: 1px solid var(--color-base-300);
  border-radius: 1.6rem;
  --roll-top: 3.3rem;
  width: min(76rem, calc(100vw - 1.5rem));
  height: fit-content;
  max-height: 90dvh;
  overflow: auto;
  overscroll-behavior: contain;
  padding: 0 clamp(0.9rem, 3vw, 1.6rem) 1.4rem;
  box-shadow: 0 1.5rem 6rem #06062155;
}
.editor-analysis::backdrop {
  background: #0c102597;
}
.editor-analysis header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.85rem 0;
  background: var(--color-base-100);
  position: sticky;
  top: 0;
  z-index: 1;
}
.editor-analysis h2 {
  font-size: 1.1rem;
  font-weight: 700;
}
.view-hands {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 42px;
  cursor: pointer;
  padding: 8px 12px;
  font-size: 14px;
  font-weight: 650;
  background: #252944;
  color: white;
  text-align: start;
  border-radius: 11px;
}
.view-hands b {
  width: 20px;
  line-height: 20px;
  flex: none;
  text-align: center;
  color: #0c1630;
  border-radius: 50%;
}
.view-hands svg {
  margin-inline-start: auto;
  flex: none;
}
.view-hands:hover {
  background: #343960;
}
</style>
