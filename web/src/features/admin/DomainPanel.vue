<script setup lang="ts">
import { tr } from '../../i18n';

import UiButton from '../../components/UiButton.vue';

import { ref, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import type { AdminDomain } from './contract';
defineProps<{ items: AdminDomain[]; busy: boolean }>();
const emit = defineEmits<{ save: [action: string, fields: Record<string, unknown>] }>();
const domain = ref(''),
  reason = ref(''),
  banExisting = ref(false),
  confirm = ref<number | null>(null),
  requestId = ref('');
function newId() {
  requestId.value = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}
watch([domain, reason, banExisting], newId, { immediate: true });
function add() {
  emit('save', 'domain-add', {
    domain: domain.value,
    reason: reason.value,
    banExisting: banExisting.value,
    requestId: requestId.value,
  });
}
</script>
<template>
  <form class="domain-form" @submit.prevent="add">
    <h2><AppIcon name="shield" />{{ tr('添加邮箱域黑名单') }}</h2>
    <p class="admin-muted">
      {{
        tr(
          '同时匹配子域。规则会限制使用该域的账号登录与注册；不能影响自己、站长或无权管理的管理员。',
        )
      }}
    </p>
    <div class="admin-fields">
      <label
        >{{ tr('邮箱域')
        }}<input
          v-model="domain"
          class="input"
          placeholder="spam.example"
          maxlength="253"
          required
          :disabled="busy" /></label
      ><label
        >{{ tr('原因（可选）')
        }}<input v-model="reason" class="input" maxlength="200" :disabled="busy"
      /></label>
    </div>
    <label class="domain-checkbox"
      ><input
        v-model="banExisting"
        type="checkbox"
        class="checkbox checkbox-sm"
        :disabled="busy"
      />{{ tr('同时封禁匹配的已有账号（默认不勾选）') }}</label
    >
    <UiButton variant="filled" class="btn btn-primary" :disabled="busy">
      <AppIcon name="plus" :size="16" />{{ tr('添加规则') }}
    </UiButton>
  </form>
  <div class="domain-list">
    <article v-for="item in items" :key="item.id" class="domain-record admin-record">
      <div>
        <h3>{{ item.domain }}</h3>
        <p class="admin-muted">{{ item.reason || tr('未填写原因') }} · {{ item.createdAt }}</p>
      </div>
      <UiButton
        v-if="confirm !== item.id"
        class="btn btn-outline"
        :disabled="busy"
        @click="confirm = item.id"
      >
        {{ tr('移出黑名单') }}
      </UiButton>
      <div v-else class="domain-remove-confirm">
        <p>{{ tr('移出规则不会解除账号已有的封禁。') }}</p>
        <div class="admin-action-wrap">
          <UiButton class="btn btn-ghost" :disabled="busy" @click="confirm = null">{{
            tr('取消')
          }}</UiButton
          ><UiButton
            class="btn btn-secondary"
            :disabled="busy"
            @click="emit('save', 'domain-remove', { domainId: item.id })"
          >
            {{ tr('确认移出') }}
          </UiButton>
        </div>
      </div>
    </article>
  </div>
</template>
<style scoped>
.domain-form {
  display: grid;
  gap: 14px;
  padding: 8px 0 24px;
}
.domain-form h2 {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 1.0625rem;
}
.domain-form label {
  display: grid;
  gap: 6px;
  font-size: 0.8125rem;
}
.domain-form .admin-fields {
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
}
.domain-form .input {
  width: 100%;
}
.domain-form .domain-checkbox {
  display: flex;
  gap: 8px;
  align-items: flex-start;
}
.domain-form > .btn {
  justify-self: start;
}
.domain-record {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  padding: 20px 4px;
  border-top: 1px solid var(--color-base-300);
}
.domain-record > div {
  min-width: 0;
  overflow-wrap: anywhere;
}
.domain-remove-confirm {
  font-size: 0.75rem;
}
@media (max-width: 600px) {
  .domain-record {
    align-items: flex-start;
    flex-direction: column;
  }
  .domain-form .admin-fields {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
