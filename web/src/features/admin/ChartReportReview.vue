<script setup lang="ts">
import { tr } from '../../i18n';

import { levelLabel } from '../catalog/types';
import { computed, nextTick, ref, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import UiSelect from '../../components/UiSelect.vue';
import { surfaceStyle } from '../../lib/preferences';
import { zoneLabels } from '../catalog/types';
import ConfirmationImage from '../charts/ConfirmationImage.vue';
import GlisseControl from '../glass/GlisseControl.vue';
import type { AdminChartReport } from './contract';

const props = defineProps<{
  report: AdminChartReport;
  restrictChartChanges?: boolean;
  busy: boolean;
  saving: boolean;
  error: string;
}>();
const emit = defineEmits<{ submitReview: [fields: Record<string, unknown>]; refresh: [] }>();
const decision = ref('');
const reason = ref('');
const group = ref(false);
const confirming = ref(false);
const summary = ref<HTMLElement>();
const form = ref<HTMLFormElement>();
const choices = computed(() => {
  const r = props.report;
  const items: Record<string, string> = {
    get keep() {
      return tr('驳回举报，维持现状');
    },
    get resolved() {
      return tr('举报成立，已处理');
    },
  };
  if (r.status !== 'published' && r.status !== 'draft') return items;
  if (r.canWarn) items.warn = tr('通知作者整改');
  if (props.restrictChartChanges) return items;
  if (r.status === 'published') {
    for (const [zone, label] of Object.entries(zoneLabels)) {
      if (zone !== r.zone) items[zone] = tr('转到') + label;
    }
    items.private = tr('转为私有');
    if (!r.statusLocked) items['private-lock'] = tr('转为私有并锁定');
  }
  if (r.statusLocked) items.unlock = tr('解除可见性锁定');
  else items.lock = tr('锁定当前可见性');
  return items;
});
const hints: Record<string, string> = {
  get keep() {
    return tr('举报不成立，保留谱面当前状态。');
  },
  get resolved() {
    return tr('问题已解决，只记录举报成立，不再改动谱面。');
  },
  get warn() {
    return tr('向作者发送整改通知，不改变谱面状态。');
  },
  get private() {
    return tr('从公开页面隐藏，保留当前锁定状态。');
  },
  'private-lock': tr('从公开页面隐藏，作者不能自行重新公开。'),
  get lock() {
    return tr('保持当前公开或私有状态，作者不能自行切换。');
  },
  get unlock() {
    return tr('恢复作者切换权限，不会自动公开作品。');
  },
};
const needsReason = computed(() =>
  ['warn', 'private', 'private-lock', 'lock', 'unlock'].includes(decision.value),
);
const count = computed(() => (group.value ? props.report.pendingCount : 1));
const valid = computed(
  () =>
    props.report.canReview &&
    Object.hasOwn(choices.value, decision.value) &&
    (!needsReason.value || (reason.value.trim() !== '' && reason.value.length <= 200)),
);
watch(decision, () => {
  reason.value = '';
  confirming.value = false;
});
watch(
  () => props.error,
  (error) => {
    if (error) edit();
  },
);
function edit() {
  confirming.value = false;
  void nextTick(() => form.value?.querySelector('select')?.focus());
}
function submit() {
  if (props.busy || !valid.value) return;
  if (!confirming.value) {
    confirming.value = true;
    void nextTick(() => {
      summary.value?.focus({ preventScroll: true });
      summary.value?.scrollIntoView?.({ block: 'nearest' });
    });
    return;
  }
  const r = props.report;
  emit('submitReview', {
    chartId: r.chartId,
    reportId: r.id,
    version: r.version,
    decision: decision.value,
    ...(group.value ? { throughId: r.lastReportId, pendingCount: r.pendingCount } : {}),
    ...(needsReason.value ? { reason: reason.value.trim() } : {}),
  });
}
</script>
<template>
  <article
    class="admin-review admin-record report-review"
    :aria-label="tr('谱面举报 #{0}', report.id)"
  >
    <div class="evidence">
      <div class="track">
        <img v-if="report.coverUrl" :src="report.coverUrl" loading="lazy" alt="" />
        <div>
          <h3>
            <RouterLink
              v-if="report.chartUrl"
              :to="`/chart?id=${report.chartId}`"
              target="_blank"
              rel="noopener noreferrer"
              >{{ report.chartTitle }} <AppIcon name="external" :size="15"
            /></RouterLink>
            <template v-else>{{ report.chartTitle }}</template>
          </h3>
          <p class="admin-muted">
            #{{ report.chartId }} · {{ report.authorName }} · {{ report.difficulty.toUpperCase() }}
            {{ levelLabel(report) }}
          </p>
        </div>
      </div>
      <div class="state">
        <span>{{ zoneLabels[report.zone] }}</span>
        <span
          ><AppIcon :name="report.status === 'published' ? 'eye' : 'eye-off'" :size="15" />
          {{
            report.status === 'published'
              ? tr('公开')
              : report.status === 'draft'
                ? tr('私有')
                : tr('不可用')
          }}
        </span>
        <span v-if="report.statusLocked"
          ><AppIcon name="lock" :size="14" />{{ tr('可见性已锁定') }}</span
        >
      </div>
      <div class="report-copy">
        <strong>{{ report.reason }}</strong>
        <p v-if="report.details">{{ report.details }}</p>
        <p class="admin-muted">
          {{ tr('举报 #') }}{{ report.id }} · {{ report.reporterName }} · {{ report.createdAt }}
        </p>
      </div>
      <div class="evidence-links">
        <ConfirmationImage
          v-if="report.imageUrl"
          :src="report.imageUrl"
          :title="report.chartTitle"
          compact
        />
        <UiLink
          v-if="report.previewUrl"
          :to="`/preview?id=${report.chartId}`"
          class="btn btn-outline"
          target="_blank"
          rel="noopener noreferrer"
        >
          <AppIcon name="play" :size="16" />{{ tr('在线预览') }}
        </UiLink>
        <UiLink
          v-if="report.chartUrl || (report.canReview && report.status === 'draft')"
          :to="`/chart-history?id=${report.chartId}`"
          target="_blank"
          rel="noopener noreferrer"
          class="btn btn-ghost"
          ><AppIcon name="history" :size="16" />{{ tr('版本记录') }}</UiLink
        >
        <UiLink
          v-if="report.canReview"
          :to="{ path: '/admin', query: { tab: 'charts', q: '#' + report.chartId } }"
          class="btn btn-ghost"
          target="_blank"
          rel="noopener noreferrer"
          ><AppIcon name="settings" :size="16" />{{ tr('谱面管理') }}</UiLink
        >
      </div>
    </div>

    <p v-if="!report.canReview" class="admin-muted protected">
      <AppIcon name="shield" />{{ tr('管理员作品，仅站长可处理举报。') }}
    </p>
    <form v-else ref="form" class="admin-review-actions report-actions" @submit.prevent="submit">
      <template v-if="!confirming">
        <label
          >{{ tr('处理结果') }}
          <UiSelect
            v-model="decision"
            :options="choices"
            :label="tr('处理结果')"
            :placeholder="tr('请选择处理方式')"
            required
            :disabled="busy"
          />
        </label>
        <span v-if="decision" class="hint" role="status">{{
          hints[decision] ?? tr('仅调整谱面分区，不改变公开状态。')
        }}</span>
        <label v-if="needsReason"
          >{{ decision === 'warn' ? tr('整改要求') : tr('处理原因')
          }}{{ report.ownChart ? tr('（记录在审核日志）') : tr('（将发送给作者）') }}
          <textarea
            v-model="reason"
            class="textarea"
            rows="3"
            maxlength="200"
            required
            :disabled="busy"
            :placeholder="tr('必填，请勿包含举报人信息，最多 200 字')"
          />
        </label>
        <label v-if="report.pendingCount > 1" class="scope">
          <GlisseControl
            v-if="surfaceStyle === 'glass'"
            v-model="group"
            kind="switch"
            :label="tr('合并处理同一谱面的待处理举报')"
            :disabled="busy"
          />
          <input
            v-else
            v-model="group"
            type="checkbox"
            class="checkbox checkbox-sm"
            :disabled="busy"
          />
          {{ tr('合并处理该谱面的') }} {{ report.pendingCount }} {{ tr('条举报') }}
        </label>
        <div v-if="error" role="alert" class="review-error">
          <span>{{ error }}</span>
          <UiButton type="button" class="btn btn-ghost" :disabled="busy" @click="emit('refresh')">{{
            tr('刷新记录')
          }}</UiButton>
        </div>
      </template>
      <div v-if="confirming" ref="summary" class="confirm" tabindex="-1">
        <strong><AppIcon name="shield" :size="17" />{{ choices[decision] }}</strong>
        <p>《{{ report.chartTitle }}{{ tr('》 · 将关闭') }} {{ count }} {{ tr('条举报') }}</p>
        <p class="hint">{{ hints[decision] ?? tr('仅调整谱面分区，不改变公开状态。') }}</p>
        <p v-if="needsReason" class="message">
          <b>{{ report.ownChart ? tr('处理原因') : tr('发送给作者') }}</b
          >{{ reason.trim() }}
        </p>
        <div class="confirm-actions">
          <UiButton type="button" :disabled="busy" class="btn btn-outline" @click="edit">{{
            tr('返回修改')
          }}</UiButton>
          <UiButton
            type="submit"
            variant="filled"
            class="btn btn-primary"
            :disabled="busy || !valid"
            :loading="saving"
            >{{ saving ? tr('提交中…') : tr('确认处理') }}</UiButton
          >
        </div>
      </div>
      <UiButton
        v-else
        type="submit"
        variant="filled"
        class="btn btn-primary"
        :disabled="busy || !valid"
      >
        <AppIcon name="shield" :size="16" />{{ tr('核对处理') }}
      </UiButton>
    </form>
  </article>
</template>
<style scoped>
.report-review {
  grid-template-columns: minmax(0, 1fr) minmax(16rem, 32%);
  align-items: start;
}
.track,
.state,
.state span,
.evidence-links,
.protected,
.confirm-actions,
.report-actions label.scope {
  display: flex;
  align-items: center;
  gap: 10px;
}
.evidence,
.track > div,
.report-actions,
.report-actions label,
.report-copy {
  min-width: 0;
  overflow-wrap: anywhere;
}
.track {
  gap: 14px;
}
.track img {
  width: 3.5rem;
  aspect-ratio: 1;
  object-fit: cover;
  border-radius: 10px;
}
.track a:hover {
  text-decoration: underline;
}
.track svg {
  display: inline;
  vertical-align: baseline;
  color: var(--color-primary);
}
.state,
.evidence-links,
.confirm-actions {
  flex-wrap: wrap;
}
.state {
  margin-block: 12px;
  gap: 8px 12px;
  font-size: 0.8125rem;
}
.state span {
  gap: 5px;
}
.state span:first-child {
  background: color-mix(in srgb, var(--color-primary) 12%, transparent);
  color: var(--color-primary);
  font-weight: 600;
  padding: 3px 9px;
  border-radius: 6px;
}
.report-copy {
  padding: 12px 14px;
  border-inline-start: 3px solid var(--color-primary);
  background: color-mix(in srgb, var(--color-base-content) 5%, transparent);
  border-radius: 0 10px 10px 0;
  font-size: 0.875rem;
}
.report-copy p {
  white-space: pre-wrap;
}
.evidence-links {
  margin-top: 14px;
  gap: 8px;
}
.evidence-links > :deep(.confirmation-trigger) {
  max-width: 9rem;
}
.evidence-links .btn {
  padding-inline: 12px;
  font-size: 0.8125rem;
}
.report-actions {
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
}
.report-actions .textarea {
  min-width: 0;
  resize: vertical;
}
.hint,
.review-error,
.confirm {
  font-size: 0.8125rem;
  line-height: 1.6;
}
.hint {
  color: color-mix(in srgb, var(--color-base-content) 75%, transparent);
}
.scope {
  cursor: pointer;
  min-height: 2.5rem;
}
.scope > * {
  flex-shrink: 0;
}
.review-error {
  color: var(--color-error);
}
.confirm {
  scroll-margin-block: 100px;
  border-radius: 14px;
  padding: 16px;
  background: color-mix(in srgb, var(--color-primary) 8%, transparent);
}
.confirm strong {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--color-primary);
  font-size: 0.9375rem;
}
.confirm .message {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  border-top: 1px solid color-mix(in srgb, var(--color-base-content) 15%, transparent);
  padding-top: 10px;
  margin-top: 12px;
}
.message b {
  display: block;
  margin-bottom: 4px;
}
.confirm-actions {
  margin-top: 12px;
}
.confirm-actions > * {
  flex: 1 1 auto;
}
.protected svg {
  flex-shrink: 0;
}
@media (max-width: 780px) {
  .report-review {
    grid-template-columns: minmax(0, 1fr);
    gap: 18px;
  }
  .report-actions .textarea {
    font-size: 1rem;
  }
}
@media (max-width: 520px) {
  .evidence-links {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .evidence-links > :deep(.confirmation-trigger) {
    grid-row: span 3;
    max-width: 100%;
    align-content: center;
    height: 100%;
  }
  .evidence-links .btn {
    padding-inline: 6px;
  }
  .confirm {
    padding: 12px;
  }
  .confirm-actions .btn {
    padding-inline: 8px;
  }
}
</style>
