<script setup lang="ts">
import { tr } from '../../i18n';

import UiButton from '../../components/UiButton.vue';
import UiSelect from '../../components/UiSelect.vue';

import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import GlisseSurface from '../glass/GlisseSurface.vue';
import { surfaceStyle } from '../../lib/preferences';
import AppIcon from '../../components/AppIcon.vue';
import PublicAvatar from '../../components/PublicAvatar.vue';
import type { AdminUser } from './contract';
const props = defineProps<{ user: AdminUser | null; busy: boolean; error: string }>();
const emit = defineEmits<{ close: []; save: [action: string, fields: Record<string, unknown>] }>();
const glass = computed(() => surfaceStyle.value === 'glass');
const dialog = ref<HTMLDialogElement | InstanceType<typeof GlisseSurface>>();
function nativeDialog() {
  return dialog.value instanceof HTMLDialogElement ? dialog.value : undefined;
}
const type = ref(''),
  description = ref(''),
  usedCount = ref(0),
  title = ref(''),
  body = ref('');
const confirm = ref(false);
const requestId = ref('');
function newRequest() {
  requestId.value = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}
watch([title, body], newRequest);
let previousOverflow = '';
let nativeScrollLocked = false;
function restoreNativeScroll() {
  if (!nativeScrollLocked) return;
  document.body.style.overflow = previousOverflow;
  nativeScrollLocked = false;
}
watch(
  () => props.user,
  async (user) => {
    if (!user) {
      if (nativeDialog()?.open) nativeDialog()?.close();
      return;
    }
    type.value = user.verificationType;
    description.value = user.verificationDescription;
    usedCount.value = user.usedCount;
    title.value = '';
    body.value = '';
    confirm.value = false;
    newRequest();
    await nextTick();
    if (glass.value || props.user?.id !== user.id || nativeDialog()?.open) return;
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    nativeScrollLocked = true;
    nativeDialog()?.showModal();
  },
);
function closed() {
  restoreNativeScroll();
  emit('close');
}
function closeEditor() {
  if (props.busy) return;
  if (glass.value) emit('close');
  else nativeDialog()?.close();
}
onBeforeUnmount(() => {
  if (nativeDialog()?.open) {
    nativeDialog()?.close();
  }
  restoreNativeScroll();
});
function save(action: string, fields: Record<string, unknown>) {
  if (props.user && !props.busy) emit('save', action, { userId: props.user.id, ...fields });
}
</script>
<template>
  <component
    :is="glass ? GlisseSurface : 'dialog'"
    ref="dialog"
    :class="glass ? 'admin-glass-dialog-content' : 'admin-dialog'"
    v-bind="
      glass
        ? {
            kind: 'modal',
            open: !!user,
            title: tr('用户管理'),
            closeButton: false,
            dismissible: !busy,
          }
        : {}
    "
    @update:open="(value: boolean) => !value && closeEditor()"
    aria-labelledby="admin-user-title"
    @close="closed"
    @cancel="busy && $event.preventDefault()"
  >
    <template v-if="user">
      <header class="admin-dialog-heading">
        <div class="admin-identity">
          <PublicAvatar
            :url="user.avatarUrl ?? ''"
            :name="user.username"
            :verification="user.verificationType"
            :size="44"
          />
          <div>
            <h2 id="admin-user-title">{{ user.username }}</h2>
            <p class="admin-muted">#{{ user.id }} · {{ user.email }}</p>
          </div>
        </div>
        <UiButton
          class="btn btn-ghost btn-square"
          :aria-label="tr('关闭用户管理')"
          :disabled="busy"
          @click="closeEditor"
        >
          <AppIcon name="close" />
        </UiButton>
      </header>
      <p v-if="error" class="admin-error" role="alert">{{ error }}</p>
      <p v-if="!user.canManage" class="admin-muted admin-permission">
        <AppIcon name="lock" :size="16" />{{ tr('此账户受权限保护。子管理员不能管理其他管理员。') }}
      </p>
      <form
        class="admin-form-section"
        @submit.prevent="save('send-message', { title, body, chartId: null, requestId })"
      >
        <h3><AppIcon name="mail" />{{ tr('发送站内消息') }}</h3>
        <label
          >{{ tr('消息标题')
          }}<input
            v-model="title"
            class="input"
            maxlength="100"
            required
            :disabled="busy || !user.canManage"
        /></label>
        <label
          >{{ tr('消息内容')
          }}<textarea
            v-model="body"
            class="textarea"
            maxlength="2000"
            rows="3"
            required
            :disabled="busy || !user.canManage"
          />
        </label>
        <UiButton variant="filled" class="btn btn-primary" :disabled="busy || !user.canManage">{{
          tr('发送消息')
        }}</UiButton>
      </form>
      <form
        class="admin-form-section"
        @submit.prevent="save('user-verification', { type, description })"
      >
        <h3><AppIcon name="shield" />{{ tr('谱师认证') }}</h3>
        <div class="admin-fields">
          <label
            >{{ tr('认证类型')
            }}<UiSelect
              v-model="type"
              :label="tr('认证类型')"
              :options="{ '': tr('无认证'), yellow: tr('黄 V'), blue: tr('蓝 V') }"
              :disabled="busy || !user.canManage" /></label
          ><label
            >{{ tr('认证说明')
            }}<input
              v-model="description"
              class="input"
              maxlength="200"
              :disabled="busy || !user.canManage"
          /></label>
        </div>
        <UiButton class="btn btn-secondary" :disabled="busy || !user.canManage">{{
          tr('保存认证')
        }}</UiButton>
      </form>
      <form class="admin-form-section" @submit.prevent="save('user-quota', { usedCount })">
        <h3><AppIcon name="upload" />{{ tr('当日上传次数') }}</h3>
        <p class="admin-muted">{{ tr('修改今天已用次数，不影响历史记录。') }}</p>
        <div class="admin-inline">
          <label
            >{{ tr('已用次数')
            }}<input
              v-model.number="usedCount"
              class="input"
              type="number"
              min="0"
              max="5"
              step="1"
              required
              :disabled="busy || !user.canManage" /></label
          ><UiButton class="btn btn-secondary" :disabled="busy || !user.canManage">{{
            tr('保存次数')
          }}</UiButton>
        </div>
      </form>
      <section class="admin-form-section">
        <h3><AppIcon name="lock" />{{ tr('账户与权限') }}</h3>
        <label class="admin-confirm"
          ><input
            v-model="confirm"
            type="checkbox"
            class="checkbox checkbox-sm"
            :disabled="busy || !user.canManage"
          />{{ tr('确认修改此用户的账户状态或权限') }}</label
        >
        <div class="admin-action-wrap">
          <UiButton
            class="btn btn-outline"
            :disabled="busy || !user.canManage || !confirm"
            @click="save('user-ban', { banned: !user.isBanned })"
          >
            {{ user.isBanned ? tr('解除封禁') : tr('封禁用户') }}
          </UiButton>
          <UiButton
            v-if="user.canSetRole"
            class="btn btn-outline"
            :disabled="busy || !confirm"
            @click="save('user-role', { admin: !user.isAdmin })"
          >
            {{ user.isAdmin ? tr('撤销管理员') : tr('设为管理员') }}
          </UiButton>
        </div>
      </section>
    </template>
  </component>
</template>
