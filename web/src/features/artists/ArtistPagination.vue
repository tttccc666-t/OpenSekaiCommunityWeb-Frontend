<script setup lang="ts">
import { tr } from '../../i18n';

import UiButton from '../../components/UiButton.vue';

import { computed, ref, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import GlisseControl from '../glass/GlisseControl.vue';
import { surfaceStyle } from '../../lib/preferences';
import { isPageTarget, paginationItems } from './query';
const props = defineProps<{ page: number; pages: number; pending: boolean; label: string }>();
const emit = defineEmits<{ navigate: [page: number] }>();
const jump = ref(props.page);
const validation = ref('');
const items = computed(() => paginationItems(props.page, props.pages));
watch(
  () => props.page,
  (page) => {
    jump.value = page;
    validation.value = '';
  },
);
function go(target: number) {
  if (!isPageTarget(target, props.pages)) {
    validation.value = tr('请输入 1–{0} 之间的整数页码。', props.pages);
    return;
  }
  validation.value = '';
  if (target !== props.page && !props.pending) emit('navigate', target);
}
</script>
<template>
  <div v-if="pages > 1" class="artist-pagination">
    <div class="pagination-row">
      <nav class="pagination" :aria-label="label">
        <UiButton
          class="btn btn-square"
          :disabled="page <= 1 || pending"
          :aria-label="tr('上一页')"
          @click="go(page - 1)"
        >
          <AppIcon name="arrow" class="rotate-arrow" />
        </UiButton>
        <template v-for="(item, index) in items" :key="item"
          ><span
            v-if="index > 0 && item > items[index - 1]! + 1"
            class="page-ellipsis"
            aria-hidden="true"
            >…</span
          ><UiButton
            class="btn btn-square"
            :class="{ 'btn-primary': item === page }"
            :aria-current="item === page ? 'page' : undefined"
            :aria-label="tr('第 {0} 页', item)"
            :disabled="pending"
            @click="go(item)"
          >
            {{ item }}
          </UiButton></template
        >
        <UiButton
          class="btn btn-square"
          :disabled="page >= pages || pending"
          :aria-label="tr('下一页')"
          @click="go(page + 1)"
        >
          <AppIcon name="arrow" />
        </UiButton>
      </nav>
      <form class="page-jump" @submit.prevent="go(jump)">
        <label
          >{{ tr('跳至') }}
          <GlisseControl
            v-if="surfaceStyle === 'glass'"
            v-model="jump"
            kind="input"
            type="number"
            class="glass-page-target"
            :label="tr('目标页码')"
            :min="1"
            :max="pages"
            :step="1"
            required
            :disabled="pending" /><input
            v-else
            v-model.number="jump"
            class="input"
            type="number"
            min="1"
            :max="pages"
            step="1"
            required
            :aria-label="tr('目标页码')"
            :disabled="pending" /></label
        ><span>/ {{ pages }} {{ tr('页') }}</span
        ><UiButton class="btn btn-ghost" type="submit" :disabled="pending">{{
          tr('前往')
        }}</UiButton>
      </form>
    </div>
    <p v-if="validation" class="inline-error" role="alert">{{ validation }}</p>
  </div>
</template>
<style scoped>
.artist-pagination .pagination {
  flex-wrap: wrap;
}
.artist-pagination .pagination .btn {
  width: auto;
  min-width: 36px;
  padding-inline: 9px;
}
.artist-pagination .page-jump label {
  display: flex;
  align-items: center;
  gap: 8px;
}
.glass-page-target {
  width: 80px;
}
.glass-page-target :deep(.lg-input) {
  max-width: 100%;
}
</style>
