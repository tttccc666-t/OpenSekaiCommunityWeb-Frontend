<script setup lang="ts">
import { tr } from '../../i18n';

import UiButton from '../../components/UiButton.vue';
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue';
import { surfaceStyle } from '../../lib/preferences';
import GlisseSurface from '../glass/GlisseSurface.vue';
import InteractionIcon from '../interactions/InteractionIcon.vue';
import { useChartDelete } from './useChartDelete';
const props = defineProps<{ chartIds: readonly number[]; title?: string; label?: string }>();
const emit = defineEmits<{ deleted: [chartIds: number[]] }>();
const removal = useChartDelete(),
  dialog = ref<HTMLDialogElement>(),
  confirmationOpen = ref(false),
  notice = ref(''),
  confirmedIds = ref<number[]>([]);
const titleId = useId();
const glass = computed(() => surfaceStyle.value === 'glass');
const confirmationTitle = computed(() =>
  tr(
    '确认删除{0}？',
    confirmedIds.value.length > 1 ? tr('这 {0} 个谱面', confirmedIds.value.length) : tr('此谱面'),
  ),
);
const confirmationDescription = computed(() =>
  [
    props.title,
    tr(
      '谱面会立即从社区移除，云端文件由独立后台任务清理，不能自行恢复。当天提交并发布的谱面会返还对应上传次数，隔天删除不返还。',
    ),
    tr('共用资源会保留；云端暂时故障不会让已删除的谱面重新出现。'),
    removal.error.value,
  ]
    .filter(Boolean)
    .join('\n'),
);
const ids = computed(() =>
  [...new Set(props.chartIds)]
    .filter((id) => Number.isSafeInteger(id) && id > 0)
    .sort((a, b) => a - b),
);
const valid = computed(
  () =>
    ids.value.length > 0 && ids.value.length <= 20 && ids.value.length === props.chartIds.length,
);
let requestId = '',
  requestSignature = '';
function key() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
}
watch(
  () => ids.value.join(','),
  () => {
    if (removal.busy.value) return;
    notice.value = '';
    confirmationOpen.value = false;
    dialog.value?.close();
    removal.reset();
  },
);
function open() {
  if (!valid.value || removal.busy.value) return;
  confirmedIds.value = [...ids.value];
  const signature = confirmedIds.value.join(',');
  if (!requestId || requestSignature !== signature) {
    requestId = key();
    requestSignature = signature;
  }
  notice.value = '';
  confirmationOpen.value = true;
  if (!glass.value) dialog.value?.showModal();
}
function close() {
  if (!removal.busy.value) {
    confirmationOpen.value = false;
    dialog.value?.close();
  }
}
function backdrop(event: MouseEvent) {
  if (event.target === dialog.value) close();
}
async function submit() {
  const selected = [...confirmedIds.value];
  const ack = await removal.remove(selected, requestId);
  if (!ack) return;
  requestId = '';
  confirmationOpen.value = false;
  dialog.value?.close();
  notice.value = tr(
    '已从社区移除 {0} 个谱面。{1}{2}',
    ack.items.length,
    ack.refundedCount ? tr('本次返还 {0} 次今日上传次数。', ack.refundedCount) : '',
    ack.items.some((item) => item.status === 'failed')
      ? tr('部分历史资源清理需要管理员核对。')
      : tr('云端资源将由后台任务清理。'),
  );
  emit('deleted', selected);
}
onBeforeUnmount(() => dialog.value?.close());
</script>
<template>
  <div class="chart-delete-control">
    <UiButton
      type="button"
      class="btn btn-ghost chart-delete-trigger"
      :disabled="!valid || removal.busy.value"
      @click="open"
    >
      <InteractionIcon name="delete" :size="18" />{{
        label || (ids.length > 1 ? tr('删除所选 {0} 个谱面', ids.length) : tr('删除谱面'))
      }}
    </UiButton>
    <p v-if="notice" class="chart-delete-notice" role="status">{{ notice }}</p>
    <GlisseSurface
      v-if="glass"
      kind="dialog"
      :open="confirmationOpen"
      :title="confirmationTitle"
      :description="confirmationDescription"
      :dismissible="!removal.busy.value"
      aria-live="polite"
      @update:open="
        (open: boolean) => {
          if (!open) close();
        }
      "
    >
      <UiButton type="button" class="btn btn-ghost" :disabled="removal.busy.value" @click="close">{{
        tr('暂不删除')
      }}</UiButton>
      <UiButton
        type="button"
        class="btn btn-error"
        destructive
        :loading="removal.busy.value"
        :disabled="removal.busy.value || !confirmedIds.length"
        @click="submit"
        >{{ removal.busy.value ? tr('正在移除…') : tr('确认删除') }}</UiButton
      >
    </GlisseSurface>
    <Teleport v-else to="body"
      ><dialog
        ref="dialog"
        class="chart-delete-dialog"
        :aria-labelledby="titleId"
        @cancel="removal.busy.value ? $event.preventDefault() : undefined"
        @close="confirmationOpen = false"
        @click="backdrop"
      >
        <section>
          <div class="chart-delete-warning">
            <svg
              viewBox="0 0 24 24"
              width="26"
              height="26"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              aria-hidden="true"
            >
              <path d="m12 3 10 18H2L12 3Zm0 6v5m0 3v1" />
            </svg>
          </div>
          <h2 :id="titleId">
            {{ tr('确认删除')
            }}{{
              confirmedIds.length > 1 ? tr('这 {0} 个谱面', confirmedIds.length) : tr('此谱面')
            }}？
          </h2>
          <p v-if="title" class="chart-delete-chart-title">{{ title }}</p>
          <p>
            {{
              tr(
                '谱面会立即从社区移除，云端文件由独立后台任务清理，不能自行恢复。当天提交并发布的谱面会返还对应上传次数，隔天删除不返还。',
              )
            }}
          </p>
          <p class="chart-delete-subtle">
            {{ tr('共用资源会保留；云端暂时故障不会让已删除的谱面重新出现。') }}
          </p>
          <p v-if="removal.error.value" class="chart-delete-error" role="alert">
            {{ removal.error.value }}
          </p>
          <footer>
            <UiButton
              type="button"
              class="btn btn-ghost"
              :disabled="removal.busy.value"
              @click="close"
            >
              {{ tr('暂不删除') }}</UiButton
            ><UiButton
              type="button"
              class="btn btn-error"
              destructive
              :loading="removal.busy.value"
              :disabled="removal.busy.value || !confirmedIds.length"
              @click="submit"
            >
              {{ removal.busy.value ? tr('正在移除…') : tr('确认删除') }}
            </UiButton>
          </footer>
        </section>
      </dialog></Teleport
    >
  </div>
</template>
<style scoped>
.chart-delete-trigger {
  color: var(--color-error);
}
.chart-delete-trigger svg {
  flex: none;
}
.chart-delete-notice {
  font-size: 0.8125rem;
  line-height: 1.7;
  color: var(--color-base-content);
  margin-top: 12px;
}
.chart-delete-dialog {
  margin: auto;
  padding: 0;
  border: 1px solid var(--color-base-300);
  border-radius: 24px;
  width: min(520px, calc(100vw - 32px));
  max-height: calc(100dvh - 40px);
  overflow: auto;
  background: var(--color-base-100);
  color: var(--color-base-content);
  box-shadow: 0 24px 100px #0005;
}
.chart-delete-dialog::backdrop {
  background: #12101b77;
  backdrop-filter: blur(7px);
}
.chart-delete-dialog section {
  padding: 30px;
}
.chart-delete-warning {
  width: 54px;
  height: 54px;
  border-radius: 17px;
  display: grid;
  place-items: center;
  background: color-mix(in oklab, var(--color-error) 12%, transparent);
  color: var(--color-error);
  margin-bottom: 20px;
}
.chart-delete-dialog h2 {
  font-size: 1.4375rem;
  font-weight: 700;
  line-height: 1.5;
}
.chart-delete-dialog p {
  font-size: 0.875rem;
  line-height: 1.9;
  margin-top: 16px;
  overflow-wrap: anywhere;
}
.chart-delete-chart-title {
  font-weight: 600;
}
.chart-delete-dialog .chart-delete-subtle {
  font-size: 0.75rem;
  opacity: 0.65;
}
.chart-delete-error {
  padding: 12px 14px;
  border-radius: 12px;
  background: color-mix(in oklab, var(--color-error) 10%, transparent);
  color: var(--color-error);
}
.chart-delete-dialog footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 28px;
}
.chart-delete-dialog button:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 3px;
}
@media (max-width: 520px) {
  .chart-delete-dialog section {
    padding: 24px;
  }
  .chart-delete-dialog h2 {
    font-size: 1.3125rem;
  }
  .chart-delete-dialog footer {
    flex-direction: column-reverse;
  }
  .chart-delete-dialog footer > .btn {
    width: 100%;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .chart-delete-dialog[open] {
    animation: delete-dialog-in 0.18s ease-out;
  }
  @keyframes delete-dialog-in {
    from {
      opacity: 0;
      transform: translateY(12px) scale(0.98);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }
}
</style>
