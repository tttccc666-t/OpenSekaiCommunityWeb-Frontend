<script setup lang="ts">
import { computed, ref } from 'vue';
import { tr } from '../../i18n';
import UiButton from '../../components/UiButton.vue';
import { banDate, durationLabel } from '../account/staff';
import type { BanCase } from './contract';
const props = defineProps<{ item: BanCase; busy: boolean }>();
const emit = defineEmits<{ review: [fields: Record<string, unknown>] }>();
const note = ref('');
const choice = ref<'approve' | 'decline' | ''>('');
const state = computed(
  () =>
    ({
      pending: tr('待审批'),
      active: tr('封禁中'),
      declined: tr('已驳回'),
      expired: tr('已到期'),
      lifted: tr('已解除'),
      void: tr('已失效'),
    })[props.item.state],
);
function apply() {
  if (!choice.value || props.busy || props.item.state !== 'pending') return;
  emit('review', { caseId: props.item.id, decision: choice.value, note: note.value.trim() });
}
</script>
<template>
  <article class="admin-review admin-record staff-case">
    <div>
      <div class="case-title">
        <span :class="{ waiting: item.state === 'pending' }">{{ state }}</span>
        <h3>
          {{ item.username }} <small class="admin-muted">#{{ item.userId }}</small>
        </h3>
      </div>
      <p class="admin-muted">
        #{{ item.id }} · {{ item.requestedBy }} · {{ banDate(item.requestedAt) }}
      </p>
      <blockquote>{{ item.reason }}</blockquote>
      <p>
        {{ tr('封禁时长') }} · <strong>{{ durationLabel(item.minutes) }}</strong>
        <span v-if="item.state === 'active' && item.expiresAt">
          · {{ tr('预计解除时间') }} {{ banDate(item.expiresAt) }}</span
        >
        <span v-if="item.state === 'pending'" class="admin-muted">
          · {{ tr('批准后开始计时') }}</span
        >
      </p>
      <p v-if="item.note">{{ tr('审批意见') }} · {{ item.note }}</p>
    </div>
    <div v-if="item.state === 'pending'" class="admin-review-actions">
      <label
        >{{ tr('审批意见（可选）')
        }}<textarea
          v-model="note"
          class="textarea"
          rows="2"
          :disabled="busy || !!choice"
          maxlength="300"
        />
      </label>
      <div v-if="!choice" class="admin-action-wrap">
        <UiButton class="btn btn-outline" :disabled="busy" @click="choice = 'decline'">{{
          tr('驳回')
        }}</UiButton>
        <UiButton class="btn btn-primary" :disabled="busy" @click="choice = 'approve'">{{
          tr('批准封禁')
        }}</UiButton>
      </div>
      <div v-else role="group">
        <p role="status">
          {{ choice === 'approve' ? tr('确认封禁') : tr('确认驳回') }} · {{ item.username }} #{{
            item.userId
          }}
          · {{ durationLabel(item.minutes) }}
        </p>
        <div class="admin-action-wrap">
          <UiButton class="btn btn-ghost" :disabled="busy" @click="choice = ''">{{
            tr('取消')
          }}</UiButton>
          <UiButton class="btn btn-primary" :disabled="busy" @click="apply">{{
            choice === 'approve' ? tr('确认封禁') : tr('确认驳回')
          }}</UiButton>
        </div>
      </div>
    </div>
  </article>
</template>
<style scoped>
.case-title {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  align-items: center;
}
.case-title h3 {
  overflow-wrap: anywhere;
}
.case-title > span {
  font-size: 0.81rem;
  border-radius: 8px;
  padding: 4px 9px;
  background: color-mix(in srgb, currentColor 8%, transparent);
}
.case-title .waiting {
  background: color-mix(in srgb, var(--color-primary) 14%, transparent);
  color: var(--color-primary);
}
.staff-case .admin-action-wrap {
  gap: 8px;
  margin-top: 6px;
}
.staff-case textarea {
  resize: vertical;
}
.staff-case .admin-review-actions {
  min-width: 0;
}
</style>
