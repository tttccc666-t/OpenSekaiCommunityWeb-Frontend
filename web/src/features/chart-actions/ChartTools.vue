<script setup lang="ts">
import { tr } from '../../i18n';

import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { surfaceStyle } from '../../lib/preferences';
import GlisseControl from '../glass/GlisseControl.vue';
import GlisseSurface from '../glass/GlisseSurface.vue';
import AppIcon from '../../components/AppIcon.vue';
import InteractionIcon from '../interactions/InteractionIcon.vue';
import { useAccount } from '../account/useAccount';
import {
  chartReportReasons,
  translationReportReasons,
  chartToolRequestId,
  type ChartToolAction,
  type ChartToolState,
} from './contract';
import { useChartTools } from './useChartTools';
const props = defineProps<{ chartId: number }>();
const emit = defineEmits<{ updated: [state: ChartToolState] }>();
const account = useAccount(),
  tools = useChartTools();
const glass = computed(() => surfaceStyle.value === 'glass');
const dialog = ref<HTMLDialogElement | InstanceType<typeof GlisseSurface>>(),
  kind = ref<ChartToolAction | null>(null),
  description = ref(''),
  translatedTitle = ref(''),
  note = ref(''),
  reason = ref(''),
  details = ref(''),
  requestId = ref(chartToolRequestId()),
  localError = ref('');
const data = tools.result,
  user = computed(() => account.session.value?.user),
  locked = computed(() => tools.pending.value || tools.busy.value || account.busy.value),
  count = computed(() => Array.from(description.value).length);
const canWrite = computed(() =>
  Boolean(user.value && data.value?.viewer.userId === user.value.id && !locked.value),
);
const title = computed(() =>
  kind.value === 'edit-description'
    ? tr('编辑谱面简介')
    : kind.value === 'contribute-translation'
      ? tr('贡献中文译名')
      : kind.value === 'report-translation'
        ? tr('举报中文译名')
        : tr('举报谱面'),
);
const reasons = computed(() =>
  kind.value === 'report-translation' ? translationReportReasons : chartReportReasons,
);
const login = computed(() => ({ path: '/login', query: { return: `/chart?id=${props.chartId}` } }));
function nativeDialog() {
  return dialog.value instanceof HTMLDialogElement ? dialog.value : undefined;
}
function close() {
  if (tools.busy.value) return;
  nativeDialog()?.close();
  kind.value = null;
  localError.value = '';
}
function forceClose() {
  nativeDialog()?.close();
  kind.value = null;
  description.value = '';
  translatedTitle.value = '';
  note.value = '';
  details.value = '';
  localError.value = '';
}
function open(action: ChartToolAction) {
  if (!canWrite.value) return;
  if (action === 'edit-description' && !data.value?.viewer.canEdit) return;
  kind.value = action;
  description.value = data.value?.description ?? '';
  translatedTitle.value = '';
  note.value = '';
  reason.value =
    action === 'report-translation' ? translationReportReasons[0] : chartReportReasons[0];
  details.value = '';
  requestId.value = chartToolRequestId();
  localError.value = '';
  nativeDialog()?.showModal();
}
async function submit() {
  const action = kind.value,
    snapshot = data.value;
  if (!action || !snapshot || !canWrite.value) return;
  localError.value = '';
  let fields: Record<string, unknown>;
  if (action === 'edit-description') {
    if (count.value > 2000) {
      localError.value = tr('简介最多 2000 个字符。');
      return;
    }
    fields = { description: description.value, version: snapshot.version };
  } else if (action === 'contribute-translation') {
    if (
      !translatedTitle.value.trim() ||
      Array.from(translatedTitle.value).length > 200 ||
      Array.from(note.value).length > 500
    ) {
      localError.value = tr('译名需为 1–200 字，说明最多 500 字。');
      return;
    }
    fields = { translatedTitle: translatedTitle.value.trim(), note: note.value.trim() };
  } else {
    if (
      Array.from(details.value).length > 500 ||
      (reason.value === '其他' && !details.value.trim())
    ) {
      localError.value = tr('请填写具体说明（最多 500 字）。');
      return;
    }
    fields = { reason: reason.value, details: details.value.trim() };
  }
  const ack = await tools.mutate(action, fields, requestId.value);
  if (!ack) return;
  if (ack.chartId !== props.chartId || ack.state.viewer.userId !== account.session.value?.user?.id)
    return;
  nativeDialog()?.close();
  kind.value = null;
  if (action === 'edit-description') emit('updated', ack.state);
}
watch(
  [description, translatedTitle, note, reason, details],
  () => {
    requestId.value = chartToolRequestId();
    localError.value = '';
  },
  { flush: 'sync' },
);
watch(
  () => [props.chartId, account.session.value?.user?.id ?? null, account.session.value?.csrf],
  () => {
    forceClose();
    void tools.load(props.chartId);
  },
  { immediate: true },
);
onBeforeUnmount(forceClose);
</script>
<template>
  <section class="chart-tools" :aria-label="tr('谱面信息与反馈')">
    <div class="chart-tools-row">
      <span class="chart-tools-label"
        ><AppIcon name="settings" :size="16" />{{ tr('信息与反馈') }}</span
      >
      <template v-if="user && data">
        <UiButton
          type="button"
          v-if="data.viewer.canEdit"
          class="btn btn-ghost"
          :disabled="!canWrite"
          @click="open('edit-description')"
        >
          <AppIcon name="settings" :size="16" />{{ tr('编辑简介与标签') }}
        </UiButton>
        <UiButton
          type="button"
          class="btn btn-ghost"
          :disabled="!canWrite || data.viewer.translationPending"
          @click="open('contribute-translation')"
        >
          <AppIcon name="plus" :size="16" />{{
            data.viewer.translationPending ? tr('译名建议审核中') : tr('贡献中文译名')
          }}
        </UiButton>
        <UiButton
          type="button"
          v-if="!data.viewer.canEdit"
          class="btn btn-ghost"
          :disabled="!canWrite || data.viewer.chartReported"
          @click="open('report-chart')"
        >
          <InteractionIcon name="report" :size="16" />{{
            data.viewer.chartReported ? tr('已举报谱面') : tr('举报谱面')
          }}
        </UiButton>
        <UiButton
          type="button"
          v-if="data.translatedTitle"
          class="btn btn-ghost"
          :disabled="!canWrite || data.viewer.translationReported"
          @click="open('report-translation')"
        >
          <InteractionIcon name="report" :size="16" />{{
            data.viewer.translationReported ? tr('已举报译名') : tr('举报译名')
          }}
        </UiButton>
      </template>
      <UiLink v-else-if="!user" class="btn btn-ghost" :to="login"
        ><AppIcon name="login" :size="16" />{{ tr('登录后贡献译名或反馈问题') }}</UiLink
      >
      <span v-else-if="tools.pending.value" role="status" class="chart-tools-loading">{{
        tr('正在读取操作权限…')
      }}</span>
    </div>
    <p v-if="tools.notice.value" class="chart-tools-notice" role="status">
      <AppIcon name="check" :size="16" />{{ tools.notice.value }}
    </p>
    <p v-if="tools.error.value && !kind" class="chart-tools-error" role="alert">
      {{ tools.error.value
      }}<UiButton
        type="button"
        class="btn btn-ghost"
        :disabled="locked"
        @click="tools.load(chartId)"
      >
        {{ tr('重新检查') }}
      </UiButton>
    </p>
    <component
      :is="glass ? GlisseSurface : 'dialog'"
      ref="dialog"
      :class="glass ? 'chart-tools-glass' : 'chart-tools-dialog'"
      v-bind="
        glass
          ? {
              kind: 'modal',
              open: kind !== null,
              title,
              closeButton: !tools.busy.value,
              dismissible: !tools.busy.value,
            }
          : {}
      "
      :aria-labelledby="glass ? undefined : `chart-tools-title-${chartId}`"
      @update:open="
        (open: boolean) => {
          if (!open) close();
        }
      "
      @cancel="tools.busy.value ? $event.preventDefault() : close()"
      @close="kind = null"
    >
      <form class="chart-tools-content" @submit.prevent="submit">
        <header v-if="!glass">
          <span class="chart-tools-symbol"
            ><AppIcon v-if="kind === 'edit-description'" name="settings" :size="25" /><AppIcon
              v-else-if="kind === 'contribute-translation'"
              name="plus"
              :size="25" /><InteractionIcon v-else name="report" :size="25" /></span
          ><UiButton
            type="button"
            class="btn btn-ghost btn-square"
            :disabled="tools.busy.value"
            :aria-label="tr('关闭谱面操作窗口')"
            @click="close"
          >
            <AppIcon name="close" />
          </UiButton>
        </header>
        <h2 v-if="!glass" :id="`chart-tools-title-${chartId}`">{{ title }}</h2>
        <template v-if="kind === 'edit-description'"
          ><p class="chart-tools-help">
            {{ tr('介绍创作思路，也可以用 #标签 帮助其他玩家找到作品。标签到空格或换行结束。') }}
          </p>
          <label :for="`chart-tools-description-${chartId}`">{{ tr('简介与标签') }}</label
          ><textarea
            :id="`chart-tools-description-${chartId}`"
            v-model="description"
            class="textarea"
            rows="7"
            maxlength="4000"
            :disabled="tools.busy.value"
          /><small :class="{ 'too-long': count > 2000 }">{{ count }} / 2000</small></template
        >
        <template v-else-if="kind === 'contribute-translation'"
          ><p class="chart-tools-help">
            {{ tr('提供中文译名或常用译法。管理员审核采纳后才会展示，原曲名不受影响。') }}
          </p>
          <blockquote v-if="data?.translatedTitle">
            {{ tr('当前译名：') }}{{ data.translatedTitle }}
          </blockquote>
          <label :for="`chart-tools-translation-${chartId}`">{{ tr('建议的中文译名') }}</label
          ><GlisseControl
            v-if="glass"
            :id="`chart-tools-translation-${chartId}`"
            v-model="translatedTitle"
            kind="input"
            :label="tr('建议的中文译名')"
            :max-length="200"
            required
            :disabled="tools.busy.value"
            :placeholder="tr('填写建议采用的中文译名')"
          /><input
            v-else
            :id="`chart-tools-translation-${chartId}`"
            v-model="translatedTitle"
            class="input"
            maxlength="200"
            required
            :disabled="tools.busy.value"
            :placeholder="tr('填写建议采用的中文译名')"
          /><label :for="`chart-tools-note-${chartId}`">{{ tr('说明（可选）') }}</label
          ><textarea
            :id="`chart-tools-note-${chartId}`"
            v-model="note"
            class="textarea"
            rows="3"
            maxlength="500"
            :disabled="tools.busy.value"
            :placeholder="tr('例如出处、常用译法或翻译依据…')"
          />
        </template>
        <template v-else
          ><p class="chart-tools-help">
            {{ tr('请指出具体问题。举报不会自动隐藏内容，管理员审核后会通过站内消息通知你。') }}
          </p>
          <blockquote v-if="kind === 'report-translation'">{{ data?.translatedTitle }}</blockquote>
          <label :for="`chart-tools-reason-${chartId}`">{{ tr('举报理由') }}</label
          ><GlisseControl
            v-if="glass"
            :id="`chart-tools-reason-${chartId}`"
            v-model="reason"
            kind="select"
            :label="tr('举报理由')"
            :items="reasons.map((value) => ({ value, label: tr(value) }))"
            :disabled="tools.busy.value"
          /><select
            v-else
            :id="`chart-tools-reason-${chartId}`"
            v-model="reason"
            class="select"
            :disabled="tools.busy.value"
          >
            <option v-for="item in reasons" :key="item" :value="item">
              {{ tr(item) }}
            </option></select
          ><label :for="`chart-tools-detail-${chartId}`"
            >{{ tr('补充说明') }}{{ reason === '其他' ? tr('（必填）') : tr('（可选）') }}</label
          ><textarea
            :id="`chart-tools-detail-${chartId}`"
            v-model="details"
            class="textarea"
            rows="4"
            maxlength="500"
            :required="reason === '其他'"
            :disabled="tools.busy.value"
            :placeholder="tr('提供具体位置或问题，方便管理员判断…')"
          />
        </template>
        <p v-if="localError || tools.error.value" class="chart-tools-error" role="alert">
          {{ localError || tools.error.value }}
        </p>
        <footer>
          <UiButton type="button" class="btn btn-ghost" :disabled="tools.busy.value" @click="close">
            {{ tr('取消') }}</UiButton
          ><UiButton
            type="submit"
            class="btn btn-primary"
            :loading="tools.busy.value"
            :disabled="!canWrite || (kind === 'edit-description' && count > 2000)"
          >
            <span
              v-if="tools.busy.value && !glass"
              class="loading loading-spinner loading-xs"
            /><AppIcon v-else name="check" :size="17" />{{
              kind === 'edit-description'
                ? tr('保存修改')
                : kind === 'contribute-translation'
                  ? tr('提交译名建议')
                  : tr('提交举报')
            }}
          </UiButton>
        </footer>
      </form>
    </component>
  </section>
</template>
<style scoped>
.chart-tools-glass .chart-tools-content {
  display: grid;
  gap: 12px;
  min-width: 0;
}
.chart-tools-glass .chart-tools-content > label {
  display: block;
  font-size: 0.8125rem;
  font-weight: 600;
}
.chart-tools-glass .chart-tools-content > footer {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 12px;
}
.chart-tools-glass .textarea {
  width: 100%;
  min-width: 0;
}
.chart-tools {
  margin: 20px 0;
  min-width: 0;
}
.chart-tools-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px 8px;
}
.chart-tools-label {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 0.6875rem;
  color: color-mix(in srgb, var(--color-base-content) 55%, transparent);
  margin-right: 5px;
}
.chart-tools-row .btn {
  min-width: 0;
  max-width: 100%;
  white-space: normal;
  overflow-wrap: anywhere;
  line-height: 1.45;
  padding-block: 6px;
  min-height: 40px;
  height: auto;
  font-size: 0.6875rem;
  padding-inline: 10px;
  gap: 6px;
}
.chart-tools-row :deep(.ui-link),
.chart-tools-row :deep(.ui-link-content) {
  min-width: 0;
  max-width: 100%;
  white-space: normal;
  overflow-wrap: anywhere;
}
.chart-tools-loading {
  font-size: 0.6875rem;
  opacity: 0.6;
}
.chart-tools-notice,
.chart-tools-error {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  line-height: 1.8;
  font-size: 0.75rem;
  margin-top: 12px;
  overflow-wrap: anywhere;
}
.chart-tools-notice {
  padding: 11px 14px;
  background: var(--color-secondary);
  color: var(--color-primary);
  border-radius: 10px;
}
.chart-tools-error {
  color: var(--color-error, #c55965);
}
.chart-tools-dialog {
  margin: auto;
  color: var(--color-base-content);
  background: var(--color-base-100);
  border: 1px solid var(--color-base-300);
  border-radius: 22px;
  padding: 0;
  width: min(560px, calc(100vw - 32px));
  max-height: min(90dvh, 800px);
  overflow: auto;
  box-shadow: 0 24px 80px #0004;
}
.chart-tools-dialog[open] {
  animation: chart-tools-enter 0.18s ease-out;
}
.chart-tools-dialog::backdrop {
  background: #0b081b80;
  backdrop-filter: blur(5px);
}
.chart-tools-dialog form {
  padding: 28px;
  min-width: 0;
}
.chart-tools-dialog header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}
.chart-tools-symbol {
  display: grid;
  place-items: center;
  width: 48px;
  aspect-ratio: 1;
  border-radius: 15px;
  background: var(--color-secondary);
  color: var(--color-primary);
}
.chart-tools-dialog h2 {
  font-size: 1.4375rem;
  line-height: 1.5;
  margin-bottom: 10px;
}
.chart-tools-help {
  font-size: 0.75rem;
  line-height: 1.9;
  color: color-mix(in srgb, var(--color-base-content) 65%, transparent);
}
.chart-tools-dialog label {
  display: block;
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1.8;
  margin: 18px 0 7px;
}
.chart-tools-dialog .textarea,
.chart-tools-dialog .input,
.chart-tools-dialog .select {
  display: block;
  width: 100%;
  min-width: 0;
  font-size: 0.8125rem;
}
.chart-tools-dialog .textarea {
  resize: vertical;
  line-height: 1.8;
}
.chart-tools-dialog small {
  display: block;
  text-align: right;
  font-size: 0.625rem;
  opacity: 0.65;
  margin-top: 5px;
}
.chart-tools-dialog .too-long {
  color: var(--color-error, #c55965);
  opacity: 1;
}
.chart-tools-dialog blockquote {
  font-size: 0.75rem;
  line-height: 1.8;
  overflow-wrap: anywhere;
  background: var(--color-base-200);
  border-left: 2px solid var(--color-primary);
  border-radius: 0 10px 10px 0;
  padding: 12px 14px;
  margin-top: 16px;
}
.chart-tools-dialog footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 24px;
}
.chart-tools-dialog footer .btn {
  font-size: 0.75rem;
  min-height: 43px;
}
@keyframes chart-tools-enter {
  from {
    opacity: 0;
    transform: translateY(6px) scale(0.99);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@media (max-width: 600px) {
  .chart-tools-row {
    gap: 5px;
  }
  .chart-tools-label {
    flex-basis: 100%;
    margin-bottom: 4px;
  }
  .chart-tools-dialog form {
    padding: 22px 20px;
  }
  .chart-tools-dialog h2 {
    font-size: 1.3125rem;
  }
}
@media (prefers-reduced-motion: reduce) {
  .chart-tools-dialog[open] {
    animation: none;
  }
}
</style>
