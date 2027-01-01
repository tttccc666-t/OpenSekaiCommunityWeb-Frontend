<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { tr } from '../../i18n';
import UiButton from '../../components/UiButton.vue';
import AppIcon from '../../components/AppIcon.vue';
import {
  modules,
  moduleText,
  banModesText,
  banModes,
  type BanMode,
  type StaffModule,
} from '../account/staff';
import type { AdminUser } from './contract';
const props = defineProps<{ user: AdminUser; busy: boolean }>();
const emit = defineEmits<{ save: [action: string, fields: Record<string, unknown>] }>();
const grants = ref<StaffModule[]>(
  props.user.access?.modules.slice() ?? modules.filter((m) => m !== 'unban' && m !== 'domains'),
);
const mode = ref<BanMode>(props.user.access?.banMode ?? 'approval');
const confirm = ref(false);
const revoke = ref(false);
const open = ref(props.user.isAdmin);
const users = computed(() => grants.value.includes('users'));
const canUse = (key: StaffModule) =>
  key === 'domains' ? users.value && mode.value === 'direct' : key === 'unban' ? users.value : true;
function toggle(key: StaffModule) {
  if (!canUse(key) || props.busy) return;
  grants.value = grants.value.includes(key)
    ? grants.value.filter((m) => m !== key)
    : [...grants.value, key];
}
watch([mode, users], () => {
  if (!users.value) mode.value = 'approval';
  grants.value = grants.value.filter(canUse);
});
watch([mode, grants, revoke], () => {
  confirm.value = false;
});
const changed = computed(
  () =>
    !props.user.isAdmin ||
    !!(
      props.user.access &&
      (props.user.access.banMode !== mode.value ||
        modules.some((m) => grants.value.includes(m) !== props.user.access?.modules.includes(m)))
    ),
);
function submit() {
  if (!confirm.value || props.busy || !props.user.canSetRole) return;
  if (revoke.value && props.user.isAdmin) {
    emit('save', 'user-role', { admin: false });
    return;
  }
  if (!changed.value || (!props.user.isAdmin && props.user.isBanned)) return;
  const fields = { modules: grants.value, banMode: mode.value };
  if (props.user.isAdmin && props.user.access)
    emit('save', 'user-access', { ...fields, revision: props.user.access.revision });
  else if (!props.user.isAdmin) emit('save', 'user-role', { ...fields, admin: true });
}
</script>
<template>
  <section v-if="user.canSetRole" class="admin-form-section staff-access">
    <button class="staff-toggle" type="button" :aria-expanded="open" @click="open = !open">
      <AppIcon name="shield" />{{ user.isAdmin ? tr('管理员权限') : tr('设为管理员')
      }}<AppIcon class="caret" name="chevron-right" :size="18" />
    </button>
    <template v-if="open">
      <p v-if="!user.isAdmin && user.isBanned" class="admin-muted">{{ tr('请先解除封禁。') }}</p>
      <template v-else>
        <template v-if="!revoke">
          <p class="admin-muted">{{ tr('勾选允许管理的模块。未授权的入口会隐藏。') }}</p>
          <div class="grants" role="group" :aria-label="tr('管理模块')">
            <button
              v-for="m in modules"
              :key="m"
              type="button"
              :disabled="busy || !canUse(m)"
              :aria-pressed="grants.includes(m)"
              @click="toggle(m)"
            >
              <span><AppIcon v-if="grants.includes(m)" name="check" :size="14" /></span
              >{{ moduleText()[m] }}
            </button>
          </div>
          <h3>{{ tr('封禁权限') }}</h3>
          <div class="modes" role="group" :aria-label="tr('封禁权限')">
            <button
              v-for="m in banModes"
              :key="m"
              type="button"
              :disabled="busy || !users"
              :aria-pressed="users && mode === m"
              @click="mode = m"
            >
              {{ banModesText()[m] }}
            </button>
          </div>
          <p class="admin-muted">
            {{
              !users
                ? tr('启用用户管理后才可配置封禁。')
                : mode === 'direct'
                  ? tr('直接封禁立即生效。邮箱域管理可能批量限制账号，需另行勾选。')
                  : mode === 'approval'
                    ? tr('管理员须填写理由和时长，站长批准后才生效。')
                    : tr('该管理员不能申请或执行封禁。')
            }}
          </p>
        </template>
        <p v-else class="admin-danger-text">
          {{ tr('撤销后会立即失去管理权限，未处理的申请失效。') }}
        </p>
        <label v-if="changed || revoke" class="staff-check"
          ><input
            v-model="confirm"
            class="checkbox checkbox-sm"
            type="checkbox"
            :disabled="busy"
          />{{ tr('确认修改管理员权限') }} · {{ user.username }} #{{ user.id }}</label
        >
        <div class="admin-action-wrap">
          <UiButton
            v-if="changed || revoke"
            type="button"
            class="btn btn-primary"
            :disabled="busy || !confirm"
            @click="submit"
            >{{
              revoke ? tr('确认撤销') : user.isAdmin ? tr('保存权限') : tr('确认任命')
            }}</UiButton
          >
          <UiButton
            v-if="user.isAdmin"
            type="button"
            class="btn btn-outline"
            :disabled="busy"
            @click="revoke = !revoke"
            >{{ revoke ? tr('取消') : tr('撤销管理员') }}</UiButton
          >
        </div>
      </template>
    </template>
  </section>
</template>
<style scoped>
.staff-toggle,
.grants button,
.modes button {
  display: flex;
  align-items: center;
  gap: 8px;
  text-align: left;
  min-width: 0;
  cursor: pointer;
  overflow-wrap: anywhere;
}
.staff-toggle {
  font-size: 1rem;
  font-weight: 650;
  min-height: 34px;
}
.caret {
  margin-left: auto;
  transition: transform 0.2s;
}
.staff-toggle[aria-expanded='true'] .caret {
  transform: rotate(90deg);
}
.grants,
.modes {
  display: grid;
  gap: 6px;
  grid-template-columns: repeat(auto-fit, minmax(min(152px, 100%), 1fr));
}
.grants button,
.modes button {
  border: 1px solid var(--color-base-300);
  border-radius: 11px;
  font-size: 0.85rem;
  min-height: 44px;
  padding: 8px 9px;
}
.grants button > span {
  display: grid;
  place-items: center;
  flex: none;
  width: 17px;
  height: 17px;
  border-radius: 5px;
  border: 1px solid color-mix(in srgb, currentColor 45%, transparent);
}
.grants button[aria-pressed='true'] > span,
.modes button[aria-pressed='true'] {
  background: var(--color-primary);
  color: var(--color-primary-content);
  border-color: transparent;
}
.grants button[aria-pressed='true'] {
  background: color-mix(in srgb, var(--color-primary) 9%, transparent);
  border-color: color-mix(in srgb, var(--color-primary) 30%, transparent);
}
.grants button:disabled,
.modes button:disabled {
  opacity: 0.48;
  cursor: not-allowed;
}
.modes button {
  justify-content: center;
  text-align: center;
}
.modes {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.staff-access label.staff-check {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  overflow-wrap: anywhere;
}
.staff-check .checkbox {
  flex: none;
  width: 18px;
  height: 18px;
}
@media (max-width: 510px) {
  .grants {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
