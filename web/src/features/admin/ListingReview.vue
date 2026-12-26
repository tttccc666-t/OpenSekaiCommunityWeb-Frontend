<script setup lang="ts">
import { tr } from '../../i18n';

import { computed, ref, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import UiSelect from '../../components/UiSelect.vue';
import { creditLabels, changedFields, type ListingFields } from '../listings/edits';
import ListingDiff from '../listings/ListingDiff.vue';
import PublishedRating from '../rating/PublishedRating.vue';
import { difficulties, levelLabel, parseLevel, zoneLabels } from '../catalog/types';
import ConfirmationImage from '../charts/ConfirmationImage.vue';
import { isReviewAnnotation, type ReviewAnnotation } from '../charts/reviewAnnotation';
import type { AdminListing } from './contract';

const props = defineProps<{ request: AdminListing; busy: boolean }>();
const emit = defineEmits<{ submitReview: [fields: Record<string, unknown>] }>();
const fields = ref<ListingFields>();
const level = ref('');
const options = Object.fromEntries(difficulties.map((d) => [d, d.toUpperCase()]));
const reset = () => {
  fields.value = props.request.fields ? { ...props.request.fields } : undefined;
  level.value = levelLabel(props.request);
};
watch(() => [props.request.id, props.request.editVersion], reset, { immediate: true });
const proposed = computed(() => {
  if (!fields.value || !props.request.fields) return null;
  const parsed = parseLevel(level.value);
  if (!parsed || !fields.value.title.trim()) return null;
  const original = props.request.fields;
  return { ...original, ...changedFields(original, { ...fields.value, ...parsed }) };
});
const edits = computed(() =>
  props.request.fields && proposed.value ? changedFields(props.request.fields, proposed.value) : {},
);
const modified = computed(() => Object.keys(edits.value).length > 0);
const invalid = computed(
  () => !!fields.value && (!proposed.value || (modified.value && decision.value === 'reject')),
);
const annotations = ref<ReviewAnnotation[]>([]);
const decision = ref('');
const note = ref('');
const incomplete = computed(() => annotations.value.some((a) => !isReviewAnnotation(a)));

function submit() {
  if (props.busy || incomplete.value || invalid.value || !decision.value) return;
  emit('submitReview', {
    requestId: props.request.id,
    revision: props.request.revision,
    decision: decision.value,
    note: note.value,
    annotations: annotations.value,
    ...(modified.value ? { edits: edits.value, editVersion: props.request.editVersion } : {}),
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
        {{ request.difficulty.toUpperCase() }} · {{ levelLabel(request) }} ·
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
        <span v-else class="admin-muted">{{ tr('确认图暂不可用，可填写审核备注') }}</span>
        <UiLink
          v-if="request.previewUrl"
          :to="`/preview?id=${request.chartId}`"
          class="btn btn-outline"
          target="_blank"
          rel="noopener noreferrer"
          :title="tr('在新标签页打开 WebSekai')"
          ><AppIcon name="play" :size="16" />{{ tr('在线预览') }}</UiLink
        >
      </div>
      <PublishedRating
        :chart-id="request.chartId"
        :revision="request.revision"
        :summary="request.analysis"
        :level="request.playLevel + (request.isPlus ? 0.5 : 0)"
        compact
      />
      <details v-if="fields && request.fields" class="edit-fields">
        <summary>
          <AppIcon name="edit" :size="16" />{{ tr('调整上架资料')
          }}<span>{{ modified ? tr('已修改') : tr('可选') }}</span>
        </summary>
        <fieldset :disabled="busy">
          <label
            >{{ tr('难度')
            }}<UiSelect
              v-model="fields.difficulty"
              :label="tr('难度')"
              :options="options"
              :disabled="busy"
          /></label>
          <label
            >{{ tr('定数')
            }}<input
              v-model="level"
              class="input"
              inputmode="text"
              maxlength="12"
              :placeholder="tr('如 31 或 31+')"
              :aria-invalid="!parseLevel(level)"
          /></label>
          <label v-for="(caption, key) in creditLabels" :key="key"
            >{{ tr(caption)
            }}<input
              v-model="fields[key]"
              class="input"
              maxlength="128"
              :placeholder="key === 'title' ? tr('必填') : tr('未填写')"
          /></label>
        </fieldset>
        <UiButton type="button" class="btn btn-ghost" :disabled="busy" @click="reset">{{
          tr('恢复原资料')
        }}</UiButton>
      </details>
      <ListingDiff
        v-if="modified && request.fields && proposed"
        :before="request.fields"
        :after="proposed"
      />
    </div>

    <form class="admin-review-actions" @submit.prevent="submit">
      <label
        >{{ tr('处理结果')
        }}<UiSelect
          v-model="decision"
          :label="tr('处理结果')"
          :placeholder="tr('请选择处理结果')"
          :options="{
            approve: modified ? tr('修改后请投稿人确认') : tr('批准上架'),
            reject: tr('驳回申请'),
          }"
          required
          :disabled="busy"
      /></label>
      <label
        >{{ tr('审核备注')
        }}<textarea
          v-model="note"
          class="textarea"
          rows="3"
          maxlength="500"
          :placeholder="tr('可选，向谱师说明审核结果')"
          :disabled="busy"
        />
      </label>
      <p v-if="annotations.length" role="status" :class="incomplete ? 'text-error' : 'admin-muted'">
        {{
          incomplete
            ? tr('请在「框选批注」中填写或删除空白批注。')
            : tr('已标记') + ' ' + annotations.length + ' ' + tr('处，将随审核结果一起发送。')
        }}
      </p>
      <p v-if="invalid" role="alert" class="text-error">
        {{
          !proposed
            ? tr('曲名不能为空，定数请填整数或半级（如 31+）。')
            : tr('驳回申请不会更改资料，请先恢复原资料。')
        }}
      </p>
      <p v-else-if="modified" role="status">{{ tr('将发送红绿对比，等投稿人同意后再上架。') }}</p>
      <UiButton
        type="submit"
        variant="filled"
        class="btn btn-primary"
        :disabled="busy || incomplete || invalid || !decision"
      >
        {{
          modified
            ? tr('发送修改提议')
            : annotations.length
              ? tr('确认处理并发送批注')
              : tr('确认处理')
        }}
      </UiButton>
    </form>
  </article>
</template>
<style scoped>
.edit-fields {
  margin-top: 1rem;
  padding: 0.8rem 1rem;
  border: 1px solid var(--color-base-300);
  border-radius: 1rem;
  min-width: 0;
}
.edit-fields summary {
  display: flex;
  align-items: center;
  gap: 0.46rem;
  cursor: pointer;
  font-weight: 650;
  font-size: 0.9rem;
}
.edit-fields summary span {
  margin-left: auto;
  color: var(--color-primary);
  font-size: 0.8rem;
}
.edit-fields summary::after {
  content: '';
  width: 0.5rem;
  height: 0.5rem;
  border: solid currentColor;
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
  margin: 0 0.12rem 0.2rem;
}
.edit-fields[open] summary::after {
  transform: rotate(225deg);
  margin-top: 0.35rem;
}
.edit-fields fieldset {
  display: grid;
  gap: 0.8rem;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 13rem), 1fr));
  margin: 1rem 0;
  min-width: 0;
}
.edit-fields label {
  font-size: 0.82rem;
  display: grid;
  gap: 0.4rem;
  min-width: 0;
}
.edit-fields input {
  min-width: 0;
  width: 100%;
}
@media (min-width: 701px) and (max-width: 970px) {
  .admin-review {
    grid-template-columns: minmax(0, 1fr);
    gap: 1rem;
  }
  .admin-review-actions {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .admin-review-actions > label:nth-child(2) {
    grid-column: 2;
    grid-row: 1 / 3;
  }
  .admin-review-actions > p {
    grid-column: 1 / -1;
  }
}
</style>
