<script setup lang="ts">
import { computed, ref } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import UiSelect from '../../components/UiSelect.vue';
import { zoneLabels } from '../catalog/types';
import ConfirmationImage from '../charts/ConfirmationImage.vue';
import { isReviewAnnotation, type ReviewAnnotation } from '../charts/reviewAnnotation';
import type { AdminListing } from './contract';

const props = defineProps<{ request: AdminListing; busy: boolean }>();
const emit = defineEmits<{ submitReview: [fields: Record<string, unknown>] }>();
const annotations = ref<ReviewAnnotation[]>([]);
const decision = ref('');
const note = ref('');
const incomplete = computed(() => annotations.value.some((a) => !isReviewAnnotation(a)));

function submit() {
  if (props.busy || incomplete.value || !decision.value) return;
  emit('submitReview', {
    requestId: props.request.id,
    revision: props.request.revision,
    decision: decision.value,
    note: note.value,
    annotations: annotations.value,
  });
}
</script>

<template>
  <article class="admin-review admin-record">
    <div>
      <RouterLink :to="`/chart?id=${request.chartId}`"
        ><h3>{{ request.chartTitle }}</h3></RouterLink
      >
      <p class="admin-muted">{{ request.username }} · {{ request.createdAt }}</p>
      <p>
        {{ request.difficulty.toUpperCase() }} · {{ request.playLevel }} ·
        {{ zoneLabels[request.zone] }}
      </p>
      <blockquote>{{ request.statement }}</blockquote>
      <div class="admin-listing-media">
        <ConfirmationImage
          v-if="request.imageUrl"
          :src="request.imageUrl"
          :title="request.chartTitle"
          v-model:annotations="annotations"
          editable
          compact
        />
        <span v-else class="admin-muted">确认图暂不可用，可填写审核备注</span>
        <UiLink
          v-if="request.previewUrl"
          :to="`/preview?id=${request.chartId}`"
          class="btn btn-outline"
          target="_blank"
          rel="noopener noreferrer"
          title="在新标签页打开 WebSekai"
          ><AppIcon name="play" :size="16" />在线预览</UiLink
        >
      </div>
    </div>

    <form class="admin-review-actions" @submit.prevent="submit">
      <label
        >处理结果<UiSelect
          v-model="decision"
          label="处理结果"
          placeholder="请选择处理结果"
          :options="{ approve: '批准上架', reject: '驳回申请' }"
          required
          :disabled="busy"
      /></label>
      <label
        >审核备注<textarea
          v-model="note"
          class="textarea"
          rows="3"
          maxlength="500"
          placeholder="可选，向谱师说明审核结果"
          :disabled="busy"
        />
      </label>
      <p v-if="annotations.length" role="status" :class="incomplete ? 'text-error' : 'admin-muted'">
        {{
          incomplete
            ? '请在「框选批注」中填写或删除空白批注。'
            : '已标记 ' + annotations.length + ' 处，将随审核结果一起发送。'
        }}
      </p>
      <UiButton
        type="submit"
        variant="filled"
        class="btn btn-primary"
        :disabled="busy || incomplete || !decision"
      >
        {{ annotations.length ? '确认处理并发送批注' : '确认处理' }}
      </UiButton>
    </form>
  </article>
</template>
