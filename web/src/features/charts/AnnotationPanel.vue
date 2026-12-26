<script setup lang="ts">
import { tr } from '../../i18n';

import { nextTick, ref, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import { maxAnnotations, maxAnnotationText, type ReviewAnnotation } from './reviewAnnotation';

const props = defineProps<{ marks: ReviewAnnotation[]; active: number; editable: boolean }>();
const emit = defineEmits<{
  select: [index: number];
  edit: [text: string];
  remove: [];
  finish: [];
}>();
const list = ref<HTMLOListElement>();
watch([() => props.active, () => props.marks.length], async ([index, count], [, previous]) => {
  await nextTick();
  const row = list.value?.children[index];
  row?.scrollIntoView?.({ block: 'nearest' });
  if (props.editable && count > previous)
    row?.querySelector('textarea')?.focus({ preventScroll: true });
});
</script>
<template>
  <aside :aria-label="tr('审核批注')" class="review-panel">
    <header>
      <h3>
        <AppIcon name="comment" :size="18" />{{ tr('审核批注') }}
        <small>{{ marks.length }}{{ editable ? ' / ' + maxAnnotations : ' ' + tr('处') }}</small>
      </h3>
      <UiButton
        v-if="editable"
        type="button"
        class="finish"
        size="sm"
        variant="filled"
        @click="emit('finish')"
        ><AppIcon name="check" :size="16" />{{ tr('完成') }}</UiButton
      >
    </header>
    <p v-if="!marks.length" class="instruction">
      {{ tr('在确认图上拖出矩形，填写这处的修改建议。可以标记多处，批注将随审核结果一起发送。') }}
    </p>
    <ol v-else ref="list">
      <li v-for="(mark, index) in marks" :key="index" :class="{ selected: active === index }">
        <button
          class="locate"
          type="button"
          :aria-current="active === index ? 'true' : undefined"
          :aria-label="tr('定位批注') + ' ' + (index + 1) + '：' + (mark.text || tr('待填写'))"
          @click="emit('select', index)"
        >
          <span>{{ index + 1 }}</span>
          <strong v-if="editable && active === index">{{ tr('批注说明') }}</strong>
          <span v-else class="mark-text">{{ mark.text.trim() || tr('待填写批注') }}</span>
          <AppIcon name="expand" :size="16" />
        </button>
        <div v-if="editable && active === index" class="editor">
          <textarea
            :maxlength="maxAnnotationText"
            rows="3"
            :value="mark.text"
            :aria-label="tr('批注说明')"
            :placeholder="tr('描述这里的问题或修改建议…')"
            @input="emit('edit', ($event.target as HTMLTextAreaElement).value)"
          ></textarea>
          <div>
            <small>{{ mark.text.length }} / {{ maxAnnotationText }}</small>
            <UiButton type="button" class="remove" size="sm" destructive @click="emit('remove')"
              ><AppIcon name="trash" :size="15" />{{ tr('删除此处') }}</UiButton
            >
          </div>
        </div>
      </li>
    </ol>
  </aside>
</template>
<style scoped>
.review-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
  background: #21202b;
  color: #f7f6fc;
  border-left: 1px solid #ffffff18;
  font-size: 0.875rem;
}
header,
h3,
.editor div,
.finish,
.remove {
  display: flex;
  align-items: center;
  gap: 8px;
}
header,
.editor div {
  justify-content: space-between;
}
header {
  padding: 12px 16px;
  min-height: 56px;
}
h3 {
  font-size: 0.94rem;
  font-weight: 650;
  margin: 0;
}
small,
.instruction {
  color: #c2bdd4;
}
.instruction {
  line-height: 1.75;
  padding: 4px 18px;
  overflow: auto;
}
.review-panel ol {
  list-style: none;
  overflow: auto;
  overscroll-behavior: contain;
  margin: 0;
  padding: 0 12px 16px;
}
li {
  border-radius: 12px;
  border: 1px solid transparent;
  margin-bottom: 4px;
}
li:hover {
  background: #ffffff08;
}
li.selected {
  background: #322e43;
  border-color: #b9a5ff70;
}
.locate {
  width: 100%;
  display: grid;
  grid-template-columns: 26px minmax(0, 1fr) 16px;
  align-items: start;
  text-align: left;
  gap: 10px;
  padding: 12px 10px;
  line-height: 1.65;
  color: inherit;
  cursor: pointer;
  border-radius: inherit;
}
.locate > span:first-child {
  display: grid;
  place-items: center;
  height: 26px;
  border-radius: 50%;
  font-size: 0.76rem;
  font-weight: 750;
  background: #484257;
  color: white;
}
.selected .locate > span:first-child {
  background: #d1bfff;
  color: #26154a;
}
.locate svg {
  margin-top: 4px;
  color: #c4bed4;
}
.mark-text {
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
.editor {
  padding: 0 10px 8px;
}
.editor textarea {
  background: #171620;
  border: 1px solid #ffffff38;
  border-radius: 8px;
  width: 100%;
  padding: 9px 12px;
  line-height: 1.5;
  color: inherit;
  resize: vertical;
}
.editor textarea:focus-visible {
  outline: 2px solid #cdbaff;
}
.review-panel button:focus-visible {
  outline: 2px solid #ddcdff;
  outline-offset: -2px;
}
.finish,
.remove {
  cursor: pointer;
  min-height: 34px;
  padding: 0 10px;
  border-radius: 18px;
  font-size: 0.8125rem;
}
.finish {
  background: #d1bfff;
  color: #26154a;
  font-weight: 650;
}
.remove {
  color: #ffb8c1;
}
.remove:hover {
  background: #ffb8c111;
}
@media (max-width: 760px) {
  .review-panel {
    border: 0;
    border-top: 1px solid #ffffff20;
  }
  header {
    padding: 8px 16px;
    min-height: 46px;
  }
  .editor textarea {
    font-size: 16px;
    height: 72px;
  }
  .locate {
    padding-block: 8px;
  }
  .review-panel ol {
    padding-bottom: max(12px, env(safe-area-inset-bottom));
  }
}
</style>
