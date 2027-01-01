<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { tr } from '../../i18n';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import UiSelect from '../../components/UiSelect.vue';
import { allowed, banPolicy, banDate, durationLabel } from '../account/staff';
import type { AccountUser } from '../account/contract';
import type { AdminUser } from './contract';
const props = defineProps<{ user: AdminUser; actor?: AccountUser | null; busy: boolean }>();
const emit = defineEmits<{ save: [action: string, fields: Record<string, unknown>] }>();
const policy = computed(() => banPolicy(props.actor));
const custom = ref<number | string>(2),
  unit = ref('1440'),
  period = ref('1440'),
  reason = ref(''),
  confirm = ref(false);
const minutes = computed(() =>
  period.value === 'custom'
    ? Number(custom.value) * Number(unit.value)
    : period.value === 'permanent'
      ? 0
      : Number(period.value),
);
const valid = computed(
  () =>
    Number.isSafeInteger(minutes.value) &&
    minutes.value <= 5256000 &&
    (minutes.value > 0 || period.value === 'permanent') &&
    (period.value !== 'custom' || Number.isSafeInteger(Number(custom.value))),
);
const options = computed(() => ({
  '60': tr('1 小时'),
  '1440': tr('1 天'),
  '4320': tr('3 天'),
  '10080': tr('7 天'),
  '43200': tr('30 天'),
  custom: tr('自定义时长'),
  permanent: tr('永久'),
}));
const requestId = ref('');
watch(
  [reason, period, unit, custom, policy],
  () => {
    confirm.value = false;
    requestId.value = '';
  },
  { flush: 'sync' },
);
const canUnban = computed(() => allowed(props.actor, 'unban') && allowed(props.actor, 'users'));
const canBan = computed(
  () => policy.value !== 'deny' && !props.user.banPending && !props.user.isBanned,
);
const active = computed(() =>
  props.user.isBanned ? canUnban.value : canBan.value && valid.value && !!reason.value.trim(),
);
function send() {
  if (!confirm.value || props.busy || !props.user.canManage || !active.value) return;
  if (props.user.isBanned) {
    emit('save', 'user-ban', { banned: false });
    return;
  }
  if (!requestId.value)
    requestId.value = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
      b.toString(16).padStart(2, '0'),
    ).join('');
  emit('save', 'user-ban', {
    banned: true,
    reason: reason.value.trim(),
    minutes: minutes.value,
    requestId: requestId.value,
  });
}
</script>
<template>
  <section
    v-if="user.canManage && !user.isOwner && actor?.id !== user.id"
    class="admin-form-section staff-ban"
  >
    <h3><AppIcon name="lock" />{{ tr('账号封禁') }}</h3>
    <template v-if="user.isBanned">
      <p class="admin-danger-text">
        {{ tr('此账号已被封禁') }} ·
        {{ user.banUntil ? tr('预计解除时间') + ' ' + banDate(user.banUntil) : tr('永久') }}
      </p>
    </template>
    <p v-else-if="user.banPending" class="admin-muted" role="status">
      {{ tr('封禁申请已提交，正在等待站长审批。') }}
    </p>
    <p v-else-if="!canBan" class="admin-muted">{{ tr('你没有封禁权限。') }}</p>
    <template v-else>
      <p class="admin-muted">
        {{
          policy === 'approval'
            ? tr('提交后由站长审批，批准前不会限制账号。')
            : tr('确认后立即封禁，并使当前登录失效。')
        }}
      </p>
      <label
        >{{ tr('封禁时长')
        }}<UiSelect v-model="period" :label="tr('封禁时长')" :disabled="busy" :options="options"
      /></label>
      <div v-if="period === 'custom'" class="staff-period">
        <input
          v-model="custom"
          :aria-label="tr('自定义时长')"
          class="input"
          type="number"
          step="1"
          min="1"
          inputmode="numeric"
          :max="Math.floor(5256000 / Number(unit))"
          :disabled="busy"
        />
        <UiSelect
          v-model="unit"
          :label="tr('时长单位')"
          :disabled="busy"
          :options="{ '1': tr('分钟'), '60': tr('小时'), '1440': tr('天') }"
        />
      </div>
      <p v-if="!valid" class="admin-danger-text">
        {{ tr('请输入整数，时长须在 1 分钟到 3650 天之间。') }}
      </p>
      <label
        >{{ tr('封禁理由')
        }}<textarea
          v-model="reason"
          :disabled="busy"
          class="textarea"
          :placeholder="tr('说明违规行为和依据，仅供内部审批和追溯')"
          required
          maxlength="500"
          rows="3"
        />
      </label>
    </template>
    <template v-if="user.isBanned ? canUnban : canBan">
      <label class="staff-check"
        ><input
          v-model="confirm"
          class="checkbox checkbox-sm"
          type="checkbox"
          :disabled="busy || !active"
        />
        {{ user.isBanned ? tr('确认解封') : tr('确认封禁') }} · {{ user.username }} #{{ user.id }}
        {{ !user.isBanned && valid ? ' · ' + durationLabel(minutes) : '' }}
      </label>
      <UiButton
        type="button"
        class="btn btn-outline"
        :disabled="busy || !active || !confirm"
        @click="send"
      >
        {{
          user.isBanned
            ? tr('解除封禁')
            : policy === 'approval'
              ? tr('提交封禁申请')
              : tr('执行封禁')
        }}
      </UiButton>
    </template>
  </section>
</template>
<style scoped>
.staff-period {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(100px, 0.7fr);
  gap: 12px;
}
.staff-ban label.staff-check {
  display: flex;
  gap: 9px;
  align-items: center;
  overflow-wrap: anywhere;
}
.staff-check .checkbox {
  flex: none;
  width: 18px;
  height: 18px;
}
.staff-ban textarea {
  resize: vertical;
}
</style>
