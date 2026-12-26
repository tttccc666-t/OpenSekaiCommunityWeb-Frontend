<script setup lang="ts">
import { tr } from '../../i18n';

import UiButton from '../../components/UiButton.vue';

import { computed, nextTick, ref, useId, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import GlisseSurface from '../glass/GlisseSurface.vue';
import GlisseControl from '../glass/GlisseControl.vue';
import { surfaceStyle } from '../../lib/preferences';
import { useAccount } from '../account/useAccount';
import { useChartGovernance } from './useChartGovernance';
const props = defineProps<{ chartId: number }>();
const emit = defineEmits<{ updated: [] }>();
const account = useAccount(),
  api = useChartGovernance(),
  dialog = ref<HTMLDialogElement | InstanceType<typeof GlisseSurface>>();
const glass = computed(() => surfaceStyle.value === 'glass');
const glassOpen = ref(false);
function nativeDialog() {
  return dialog.value instanceof HTMLDialogElement ? dialog.value : undefined;
}
const headingId = useId(),
  reason = ref(''),
  validation = ref(''),
  visibility = ref<'published' | 'draft'>('draft');
const canOpen = computed(
  () => account.session.value?.user?.isAdmin || account.session.value?.user?.isOwner,
);
watch(
  () => api.data.value?.status,
  (value) => {
    if (value) visibility.value = value;
  },
);
function close() {
  if (api.busy.value) return;
  glassOpen.value = false;
  nativeDialog()?.close();
  api.reset();
  reason.value = '';
  validation.value = '';
}
async function open() {
  if (!canOpen.value) return;
  reason.value = '';
  validation.value = '';
  await nextTick();
  if (glass.value) glassOpen.value = true;
  else nativeDialog()?.showModal();
  await api.load(props.chartId);
}
async function save(action: 'visibility' | 'lock') {
  if (!reason.value.trim() || Array.from(reason.value.trim()).length > 200) {
    validation.value = tr('请填写不超过 200 字的操作原因。');
    return;
  }
  validation.value = '';
  const ack = await api.save(
    action,
    reason.value,
    action === 'visibility' ? visibility.value : !api.data.value?.statusLocked,
  );
  if (ack) {
    reason.value = '';
    emit('updated');
  }
}
watch(
  () => [
    props.chartId,
    account.session.value?.user?.id,
    account.session.value?.csrf,
    account.session.value?.user?.isAdmin,
    account.session.value?.user?.isOwner,
  ],
  () => {
    glassOpen.value = false;
    nativeDialog()?.close();
    api.reset();
    reason.value = '';
    validation.value = '';
  },
  { flush: 'sync' },
);
</script>
<template>
  <UiButton v-if="canOpen" class="btn btn-outline" @click="open">
    <AppIcon name="shield" :size="16" />{{ tr('可见性与锁定') }}
  </UiButton>
  <component
    :is="glass ? GlisseSurface : 'dialog'"
    ref="dialog"
    :class="glass ? 'governance-glass-dialog' : 'governance-dialog'"
    v-bind="
      glass
        ? {
            kind: 'modal',
            open: glassOpen,
            title: tr('管理作品可见性'),
            closeButton: false,
            dismissible: !api.busy.value,
          }
        : {}
    "
    @update:open="(value: boolean) => !value && close()"
    :aria-labelledby="glass ? undefined : headingId"
    @cancel.prevent="close"
  >
    <header class="governance-heading">
      <div>
        <h2 v-if="!glass" :id="headingId">{{ tr('管理作品可见性') }}</h2>
        <p>{{ api.data.value?.title ?? tr('谱面 #{0}', chartId) }}</p>
      </div>
      <UiButton
        class="btn btn-ghost btn-square"
        :aria-label="tr('关闭可见性管理')"
        :disabled="api.busy.value"
        @click="close"
      >
        <AppIcon name="close" />
      </UiButton>
    </header>
    <p v-if="api.pending.value" role="status">{{ tr('正在检查最新权限和作品状态…') }}</p>
    <p v-if="api.error.value" role="alert" class="governance-error">{{ api.error.value }}</p>
    <p v-if="api.notice.value" role="status" class="governance-notice">{{ api.notice.value }}</p>
    <template v-if="api.data.value">
      <p class="governance-status">
        <AppIcon :name="api.data.value.status === 'draft' ? 'lock' : 'eye'" :size="16" />{{
          tr('当前为')
        }}{{ api.data.value.status === 'draft' ? tr('私有作品') : tr('公开作品')
        }}<span
          >{{ tr('· 可见性') }}{{ api.data.value.statusLocked ? tr('已锁定') : tr('未锁定') }}</span
        >
      </p>
      <p v-if="api.data.value.statusLocked" class="governance-help">
        {{ tr('锁定原因：') }}{{ api.data.value.lockReason || tr('旧记录未填写原因') }}
      </p>
      <p v-if="!api.data.value.canManage" class="governance-error" role="alert">
        {{ api.data.value.protectionReason }}
      </p>
      <div v-else class="governance-fields">
        <p class="governance-help">
          {{
            tr(
              '公开/私有与分区独立。私有作品仍向上传者、已接受的共同作者和管理员开放；解锁不会自动公开。已经签出的短时资源链接无法立即撤回。',
            )
          }}
        </p>
        <label
          >{{ tr('操作原因')
          }}<textarea
            v-model="reason"
            class="textarea"
            rows="3"
            maxlength="200"
            :disabled="api.busy.value || api.pending.value"
            :placeholder="tr('说明本次处理的原因（必填，不超过 200 字）')"
          />
        </label>
        <p v-if="validation" role="alert" class="governance-error">{{ validation }}</p>
        <label
          >{{ tr('公开状态')
          }}<GlisseControl
            v-if="glass"
            v-model="visibility"
            kind="select"
            :label="tr('公开状态')"
            :disabled="api.busy.value || api.pending.value"
            :items="[
              { value: 'published', label: tr('公开作品'), disabled: !api.data.value.canPublish },
              { value: 'draft', label: tr('私有作品') },
            ]"
          /><select
            v-else
            v-model="visibility"
            class="select"
            :disabled="api.busy.value || api.pending.value"
          >
            <option value="published" :disabled="!api.data.value.canPublish">
              {{ tr('公开作品') }}
            </option>
            <option value="draft">{{ tr('私有作品') }}</option>
          </select></label
        >
        <p v-if="!api.data.value.canPublish" class="governance-help">
          {{ tr('当前账号或资源尚不满足公开条件；可设为私有，先通过替换流程修复资源。') }}
        </p>
        <div class="governance-actions">
          <UiButton
            variant="filled"
            class="btn btn-primary"
            :disabled="
              api.busy.value ||
              api.pending.value ||
              (visibility === 'published' && !api.data.value.canPublish)
            "
            @click="save('visibility')"
          >
            <AppIcon name="eye" :size="16" />{{ tr('保存可见性') }}</UiButton
          ><UiButton
            class="btn btn-outline"
            :disabled="api.busy.value || api.pending.value"
            @click="save('lock')"
          >
            <AppIcon name="lock" :size="16" />{{
              api.data.value.statusLocked ? tr('解除可见性锁定') : tr('锁定可见性')
            }}
          </UiButton>
        </div>
      </div>
    </template>
    <footer>
      <UiButton
        class="btn btn-ghost"
        :disabled="api.pending.value || api.busy.value"
        @click="api.load(chartId)"
      >
        <AppIcon name="refresh" :size="16" />{{ tr('刷新最新状态') }}
      </UiButton>
    </footer>
  </component>
</template>
<style scoped>
.governance-dialog {
  margin: auto;
  width: min(590px, calc(100vw - 28px));
  max-height: calc(100dvh - 28px);
  overflow-y: auto;
  padding: 24px;
  border: 1px solid var(--color-base-300);
  border-radius: 22px;
  background: var(--color-base-100);
  color: var(--color-base-content);
  box-shadow: 0 24px 80px #0003;
}
.governance-dialog::backdrop {
  background: #10101d88;
  backdrop-filter: blur(5px);
}
.governance-status,
.governance-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}
.governance-heading {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 10px;
  align-items: start;
}
.governance-heading h2 {
  font-size: 1.375rem;
  margin: 0;
}
.governance-heading p,
.governance-help {
  margin: 10px 0;
  color: color-mix(in srgb, var(--color-base-content) 65%, transparent);
  font-size: 0.8125rem;
  line-height: 1.8;
  overflow-wrap: anywhere;
}
.governance-status {
  flex-wrap: wrap;
  margin: 18px 0 8px;
  font-size: 0.875rem;
}
.governance-fields {
  display: grid;
  gap: 12px;
}
.governance-fields label {
  display: grid;
  gap: 8px;
  font-size: 0.875rem;
}
.governance-fields :is(textarea, select) {
  width: 100%;
  max-width: 100%;
}
.governance-actions {
  flex-wrap: wrap;
}
.governance-actions button {
  min-height: 44px;
  flex: 1 1 190px;
  white-space: normal;
}
.governance-error {
  color: var(--color-error);
  line-height: 1.7;
  margin: 10px 0;
  overflow-wrap: anywhere;
}
.governance-notice {
  color: var(--color-primary);
  line-height: 1.7;
  margin: 10px 0;
}
footer {
  margin-top: 20px;
  padding-top: 12px;
  border-top: 1px solid var(--color-base-300);
}
@media (max-width: 520px) {
  .governance-dialog {
    padding: 18px;
    border-radius: 18px;
  }
  .governance-heading h2 {
    font-size: 1.25rem;
  }
}
</style>
