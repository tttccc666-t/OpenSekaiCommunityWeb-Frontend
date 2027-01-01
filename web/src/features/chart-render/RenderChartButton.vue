<script setup lang="ts">
import { allowed } from '../account/staff';
import { tr } from '../../i18n';

import UiButton from '../../components/UiButton.vue';
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { surfaceStyle } from '../../lib/preferences';
import AppIcon from '../../components/AppIcon.vue';
import { useAccount } from '../account/useAccount';
import { renderLabels, renderProblem } from './contract';
import { useChartRender } from './useChartRender';
const props = defineProps<{ chartId: number }>();
const emit = defineEmits<{ regenerated: [version: number] }>();
const account = useAccount(),
  render = useChartRender(),
  expanded = ref(false);
const active = computed(
  () => !!render.job.value && ['pending', 'processing'].includes(render.job.value.status),
);
const canManage = computed(() => allowed(account.session.value?.user, 'charts'));
let poll: ReturnType<typeof setTimeout> | undefined,
  requestId = '',
  requestAction = '',
  completed = '';
function stop() {
  clearTimeout(poll);
  poll = undefined;
}
function schedule() {
  stop();
  if (expanded.value && active.value && !render.busy.value && !render.error.value)
    poll = setTimeout(() => void status(), 5000);
}
function key() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}
async function status() {
  await render.load(props.chartId);
  schedule();
}
async function start() {
  stop();
  expanded.value = true;
  const action =
    render.job.value?.status === 'failed' && render.job.value.canRetry ? 'retry' : 'request';
  if (!requestId || requestAction !== action) {
    requestId = key();
    requestAction = action;
  }
  if (await render.submit(props.chartId, action, requestId)) {
    requestId = '';
    requestAction = '';
  }
  schedule();
}
watch(
  () => render.job.value,
  (job) => {
    if (job?.status === 'done') {
      requestId = '';
      requestAction = '';
      const marker = `${job.chartId}:${job.imageVersion}:${job.updatedAt}`;
      if (completed !== marker) {
        completed = marker;
        emit('regenerated', job.imageVersion);
      }
    }
  },
);
watch(
  () => [
    props.chartId,
    account.session.value?.user?.id,
    account.session.value?.csrf,
    account.session.value?.user?.isAdmin,
    account.session.value?.user?.isOwner,
  ],
  () => {
    stop();
    render.reset();
    expanded.value = false;
    requestId = '';
    requestAction = '';
    completed = '';
  },
  { flush: 'sync' },
);
onBeforeUnmount(stop);
</script>
<template>
  <div v-if="canManage" class="chart-render-control">
    <div class="chart-render-buttons">
      <UiButton
        type="button"
        class="btn btn-outline"
        :loading="active || render.busy.value"
        :disabled="render.busy.value || active"
        @click="start"
      >
        <span
          v-if="(active || render.busy.value) && surfaceStyle !== 'glass'"
          class="loading loading-spinner loading-xs"
        /><AppIcon v-else name="refresh" :size="16" />{{
          active
            ? tr('后台重绘中')
            : render.job.value?.status === 'failed' && render.job.value.canRetry
              ? tr('重试确认图')
              : tr('重绘确认图')
        }}
      </UiButton>
      <UiButton
        type="button"
        class="btn btn-ghost"
        :disabled="render.busy.value"
        @click="
          expanded = true;
          status();
        "
      >
        {{ tr('查看状态') }}
      </UiButton>
    </div>
    <div v-if="expanded" class="chart-render-status" role="status" aria-live="polite">
      <b v-if="render.job.value">{{ renderLabels[render.job.value.status] }}</b>
      <p v-if="render.job.value?.status === 'failed'">{{ renderProblem(render.job.value) }}</p>
      <p v-else-if="active">{{ tr('在后台独立处理，可以离开页面。完成前保留原确认图。') }}</p>
      <p v-else-if="render.job.value?.status === 'done'">{{ tr('新的确认图已保存。') }}</p>
      <p v-else-if="!render.busy.value && !render.error.value">
        {{ tr('尚无重绘任务。新请求不会覆盖原文件。') }}
      </p>
      <p v-if="render.error.value" role="alert" class="chart-render-error">
        {{ render.error.value }}
      </p>
    </div>
  </div>
</template>
<style scoped>
.chart-render-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.chart-render-buttons .btn {
  min-height: 44px;
}
.chart-render-status {
  padding: 10px 12px;
  margin-top: 8px;
  border-radius: 10px;
  background: var(--color-base-200);
  font-size: 0.75rem;
  line-height: 1.75;
  overflow-wrap: anywhere;
}
.chart-render-status b {
  font-weight: 650;
}
.chart-render-status p {
  margin: 4px 0 0;
}
.chart-render-error {
  color: var(--color-error);
}
</style>
