<script setup lang="ts">
import { computed } from 'vue';
import { tr } from '../../i18n';
import UiField from '../../components/UiField.vue';
import UiCheckbox from '../../components/UiCheckbox.vue';
import { eventInstant } from '../community/eventPolicy';
import type { EventDraft } from './eventDraft';

const props = defineProps<{ draft: EventDraft; locked: boolean; endsAt: string }>();
const disabled = computed(() => props.locked || props.draft.hasEntries);
const policy = computed(() => props.draft.policy);
const revealLabel = computed(() =>
  props.draft.mode === 'theme' ? tr('主题公布时间') : tr('曲目公布时间'),
);
</script>

<template>
  <fieldset class="policy" :disabled="disabled">
    <legend>{{ tr('公布与参赛规则') }}</legend>
    <p v-if="draft.hasEntries" class="content-muted">{{ tr('已有参赛作品，公平规则已锁定。') }}</p>
    <div v-if="draft.mode !== 'open'" class="content-field-pair">
      <label
        >{{ revealLabel }}
        <UiField
          type="datetime-local"
          :step="1"
          v-model="policy.revealAt"
          :disabled="disabled"
          :label="revealLabel"
        />
        <small class="content-muted">{{
          tr('留空则立即公布。公布前隐藏正式标题、简介、规则、素材和宣传页，不能投稿。')
        }}</small>
      </label>
      <label v-if="policy.revealAt"
        >{{ tr('公布前显示的题目') }}
        <UiField
          v-model="policy.teaserTitle"
          required
          :disabled="disabled"
          :max-length="120"
          :label="tr('公布前显示的题目')"
          :placeholder="tr('例如：第 3 期限时制谱挑战')"
        />
        <small v-if="eventInstant(policy.revealAt) >= eventInstant(endsAt)" role="alert">{{
          tr('公布时间必须早于截止时间。')
        }}</small>
      </label>
    </div>
    <label class="option">
      <UiCheckbox v-model="policy.sealed" :disabled="disabled" :label="tr('截止前封谱')" />
      <span
        >{{ tr('截止前封谱')
        }}<small class="content-muted">{{
          tr(
            '只收新投稿或从未公开的私有作品。截止前仅作者、已接受共创的成员和有权限的管理可见，截止自动公开。',
          )
        }}</small></span
      >
    </label>
    <label class="option">
      <UiCheckbox v-model="policy.newOnly" :disabled="disabled" :label="tr('仅限新作')" />
      <span
        >{{ tr('仅限新作')
        }}<small class="content-muted">{{
          tr('只接收活动开始且题目公布后首次上传的谱面。')
        }}</small></span
      >
    </label>
    <label class="quota"
      ><span
        >{{ tr('每人投稿上限')
        }}<small class="content-muted">{{ tr('按上传者计数，0 为不限，最多 50。') }}</small></span
      >
      <UiField
        v-model="policy.entryLimit"
        type="number"
        :min="0"
        :max="50"
        :step="1"
        required
        :disabled="disabled"
        :label="tr('每人投稿上限')"
      />
    </label>
    <p v-if="!draft.hasEntries" class="content-muted">
      {{ tr('收到首份投稿后，公平规则将锁定。启用上述设置时，起止时间与主题也将一并锁定。') }}
    </p>
  </fieldset>
</template>

<style scoped>
.policy {
  display: grid;
  gap: 14px;
  min-inline-size: 0;
  padding-block: 12px;
  border-block: 1px solid var(--color-base-300);
}
.policy legend {
  font-weight: 700;
  padding-inline-end: 10px;
}
.policy .content-field-pair {
  align-items: start;
}
.policy .option,
.policy .quota {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 12px;
  align-items: center;
  cursor: pointer;
}
.policy .quota {
  grid-template-columns: minmax(0, 1fr) 6rem;
}
.policy small {
  display: block;
  font-weight: 400;
  line-height: 1.55;
  margin-top: 3px;
}
.policy [role='alert'] {
  color: var(--color-error);
}
.policy .option > input[type='checkbox'] {
  width: 18px;
  height: 18px;
  accent-color: var(--color-primary);
}
</style>
