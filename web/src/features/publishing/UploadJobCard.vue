<script setup lang="ts">
import UiProgress from '../../components/UiProgress.vue';
import { tr } from '../../i18n';

import { vGlassPanel } from '../glass/glassPanel';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';

import AppIcon from '../../components/AppIcon.vue';
import type { UploadJob, UploadStatus } from './contract';
defineProps<{ job: UploadJob; busy: boolean }>();
defineEmits<{ action: [action: 'continue' | 'cancel' | 'retry' | 'dismiss', job: UploadJob] }>();
const labels: Record<UploadStatus, string> = {
  get uploading() {
    return tr('接收文件');
  },
  get pending() {
    return tr('队列中');
  },
  get processing() {
    return tr('正在处理');
  },
  get cancel_requested() {
    return tr('等待撤销');
  },
  get done() {
    return tr('已发布');
  },
  get failed() {
    return tr('处理失败');
  },
  get cancelled() {
    return tr('已撤销');
  },
};
const icons: Record<UploadStatus, string> = {
  uploading: 'upload',
  pending: 'clock',
  processing: 'settings',
  cancel_requested: 'clock',
  done: 'check',
  failed: 'info',
  cancelled: 'close',
};
const size = (bytes: number) => `${(bytes / 1_048_576).toFixed(1)} MiB`;
</script>
<template>
  <article v-glass-panel class="upload-job" :class="`upload-job-${job.status}`">
    <div class="upload-job-heading">
      <span class="upload-job-icon"><AppIcon :name="icons[job.status]" :size="21" /></span>
      <div>
        <h3 :title="job.fileName">{{ job.fileName }}</h3>
        <p>{{ size(job.bytesTotal) }} <span>·</span> {{ job.createdAt }}</p>
      </div>
      <span class="upload-status">{{
        job.status === 'done' && job.eventId ? tr('已报名') : labels[job.status]
      }}</span>
    </div>
    <p v-if="job.eventId" class="upload-job-hint">
      <RouterLink :to="{ path: '/event', query: { id: job.eventId, view: 'join' } }">{{
        tr('活动 #{0} · 我的参赛记录', job.eventId)
      }}</RouterLink>
      <span v-if="job.eventSealed">{{ tr(' · 截止自动公开') }}</span>
    </p>
    <div class="upload-job-stage">
      <span>{{ job.stage ? tr(job.stage) : labels[job.status] }}</span
      ><span v-if="['uploading', 'processing'].includes(job.status)"
        >{{ Math.floor(job.progress) }}%</span
      >
    </div>
    <UiProgress
      v-if="['uploading', 'processing'].includes(job.status)"
      class="upload-progress"
      :value="job.progress"
      :label="`${job.fileName}：${labels[job.status]}`"
    />
    <p v-if="job.error" class="upload-job-error">{{ tr(job.error) }}</p>
    <p v-if="job.status === 'cancel_requested'" class="upload-job-hint">
      {{ tr('后台正在安全停止；收到最终撤销状态前，请勿重复创建相同任务。') }}
    </p>
    <div class="upload-job-actions">
      <UiLink
        variant="filled"
        v-if="job.status === 'done' && job.chartId && job.committedRevision"
        class="btn btn-primary btn-sm"
        :to="{
          path: '/chart-history',
          query: { id: job.chartId, revision: job.committedRevision },
        }"
        ><AppIcon name="history" :size="16" />{{ tr('查看第') }} {{ job.committedRevision }}
        {{ tr('版差异') }}</UiLink
      >
      <UiLink
        v-else-if="job.status === 'done' && job.chartId"
        variant="filled"
        class="btn btn-primary btn-sm"
        :to="{ path: job.eventSealed ? '/my-chart' : '/chart', query: { id: job.chartId } }"
        ><AppIcon name="music" :size="16" />{{ tr('查看谱面') }}</UiLink
      >
      <UiButton
        v-if="job.status === 'uploading'"
        class="btn btn-outline btn-sm"
        :disabled="busy"
        @click="$emit('action', 'continue', job)"
      >
        <AppIcon name="upload" :size="15" />{{
          job.bytesReceived === job.bytesTotal ? tr('继续入队') : tr('继续传输')
        }}
      </UiButton>
      <UiButton
        v-if="job.canRetry"
        class="btn btn-outline btn-sm"
        :disabled="busy"
        @click="$emit('action', 'retry', job)"
      >
        <AppIcon name="shuffle" :size="15" />{{ tr('重试处理') }}
      </UiButton>
      <UiButton
        v-if="job.canCancel"
        class="btn btn-ghost btn-sm"
        :disabled="busy"
        @click="$emit('action', 'cancel', job)"
      >
        <AppIcon name="close" :size="15" />{{ tr('撤销') }}
      </UiButton>
      <UiButton
        v-if="job.canDismiss"
        class="btn btn-ghost btn-sm"
        :disabled="busy"
        @click="$emit('action', 'dismiss', job)"
      >
        <AppIcon name="close" :size="15" />{{ tr('关闭记录') }}
      </UiButton>
    </div>
  </article>
</template>
<style scoped>
.upload-job {
  border: 1px solid var(--color-base-300);
  background: var(--color-base-100);
  border-radius: 14px;
  padding: 22px;
  min-width: 0;
}
.upload-job-heading {
  display: flex;
  gap: 12px;
  align-items: start;
}
.upload-job-heading > div {
  flex: 1;
  min-width: 0;
}
.upload-job-heading h3 {
  font-size: 0.875rem;
  line-height: 1.6;
  margin: 0;
  overflow-wrap: anywhere;
}
.upload-job-heading p {
  font-size: 0.6875rem;
  color: color-mix(in srgb, var(--color-base-content) 58%, transparent);
  margin: 4px 0 0;
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.upload-job-icon {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  flex: 0 0 38px;
  border-radius: 11px;
  color: var(--color-primary);
  background: var(--color-secondary);
}
.upload-status {
  font-size: 0.6875rem;
  white-space: nowrap;
  color: var(--color-primary);
  padding: 4px 8px;
  border-radius: 5px;
  background: var(--color-secondary);
}
.upload-job-failed .upload-status,
.upload-job-failed .upload-job-icon {
  background: color-mix(in srgb, var(--color-error) 12%, var(--color-base-100));
  color: var(--color-error);
}
.upload-job-done .upload-status {
  background: color-mix(in srgb, var(--color-success) 12%, var(--color-base-100));
  color: var(--color-success);
}
.upload-job-stage {
  display: flex;
  justify-content: space-between;
  gap: 14px;
  margin-top: 16px;
  font-size: 0.75rem;
  color: color-mix(in srgb, var(--color-base-content) 70%, transparent);
  overflow-wrap: anywhere;
}
.upload-progress {
  width: 100%;
  height: 6px;
  display: block;
  margin-top: 10px;
  border: 0;
  overflow: hidden;
  border-radius: 8px;
  background: var(--color-base-300);
  appearance: none;
}
.upload-progress::-webkit-progress-bar {
  background: var(--color-base-300);
}
.upload-progress::-webkit-progress-value {
  background: var(--color-primary);
  border-radius: 8px;
}
.upload-progress::-moz-progress-bar {
  background: var(--color-primary);
}
.upload-job-error,
.upload-job-hint {
  font-size: 0.75rem;
  line-height: 1.8;
  margin: 12px 0 0;
  overflow-wrap: anywhere;
  white-space: pre-line;
}
.upload-job-error {
  color: var(--color-error);
}
.upload-job-hint {
  color: color-mix(in srgb, var(--color-base-content) 64%, transparent);
}
.upload-job-actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 14px;
}
.upload-job-actions:empty {
  display: none;
}
@media (max-width: 560px) {
  .upload-job {
    padding: 18px 15px;
  }
  .upload-job-heading {
    flex-wrap: wrap;
    gap: 10px;
  }
  .upload-job-heading > div {
    flex-basis: calc(100% - 50px);
  }
  .upload-status {
    margin-left: 48px;
  }
  .upload-job-actions > * {
    white-space: normal;
  }
}
</style>
