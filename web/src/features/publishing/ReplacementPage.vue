<script setup lang="ts">
import UiProgress from '../../components/UiProgress.vue';
import { tr } from '../../i18n';

import { vGlassPanel } from '../glass/glassPanel';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';

import { computed, onMounted, reactive, ref, shallowRef, watch } from 'vue';
import { useRoute } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import { postJson } from '../../lib/http';
import { useAccount } from '../account/useAccount';
import TurnstileChallenge from '../account/TurnstileChallenge.vue';
import { chartIdFromQuery } from '../charts/query';
import UploadJobCard from './UploadJobCard.vue';
import ArchiveRating from '../rating/ArchiveRating.vue';
import TimingCheck from '../timing-check/TimingCheck.vue';
const timing = ref<InstanceType<typeof TimingCheck>>();
import RevisionLinks from '../chart-history/RevisionLinks.vue';
import type { UploadFields, UploadJob } from './contract';
import { readReplacement, type Target } from './replacement';
import { useUploads } from './useUploads';

const account = useAccount(),
  route = useRoute();
const id = computed(() => chartIdFromQuery(route.query.id));
const target = shallowRef<Target | null>(null),
  stale = ref(false),
  token = ref(''),
  challenge = ref<InstanceType<typeof TurnstileChallenge>>();
const identityKey = () =>
  `${account.session.value?.user?.id ?? ''}:${account.session.value?.csrf ?? ''}:${id.value ?? ''}`;
const upload = useUploads({
  read: async (_url, signal) => {
    const marker = identityKey(),
      expected = id.value;
    const result = await readReplacement(expected, account.session.value?.user?.id, signal);
    if (signal?.aborted || marker !== identityKey())
      throw new DOMException('Aborted', 'AbortError');
    if (!target.value) target.value = result.target;
    else if (target.value.version !== result.target.version) stale.value = true;
    return result.snapshot;
  },
  post: (_url, body, _action, signal) =>
    postJson('/web-api/chart-replacements.php', body, 'chart-replacements', signal),
});
const fields = reactive<
  UploadFields & { replaceChartId: number; replaceVersion: string; commitMessage: string }
>({
  commitMessage: '',
  description: '',
  originalTitle: '',
  translatedTitle: '',
  zone: 'beginner',
  previewStartSec: null,
  replaceChartId: 0,
  replaceVersion: '',
});
const formError = ref('');
watch(target, (value) => {
  if (!value || upload.locked.value) return;
  fields.description = value.description;
  fields.commitMessage = '';
  fields.originalTitle = value.originalTitle;
  fields.translatedTitle = value.translatedTitle;
  fields.previewStartSec = value.previewStartSec;
  fields.replaceChartId = value.id;
  fields.replaceVersion = value.version;
});
watch(
  identityKey,
  () => {
    upload.setOwner(null);
    target.value = null;
    stale.value = false;
    token.value = '';
    formError.value = '';
    if (account.session.value?.user && id.value) {
      upload.setOwner(account.session.value.user.id);
      void upload.refresh();
    }
  },
  { immediate: true, flush: 'sync' },
);
onMounted(() => void account.refresh());
const ready = computed(
  () =>
    !!target.value &&
    !!upload.snapshot.value &&
    !upload.busy.value &&
    !timing.value?.blocked &&
    !upload.pending.value &&
    (upload.selectedJob.value?.status === 'uploading'
      ? !!upload.file.value ||
        upload.selectedJob.value.bytesReceived === upload.selectedJob.value.bytesTotal
      : upload.initUncertain.value || (!stale.value && !!upload.file.value && !!token.value)),
);
function reloadVersion() {
  upload.clearSelection();
  target.value = null;
  stale.value = false;
  token.value = '';
  void upload.refresh();
}
function onToken(value: string) {
  token.value = value;
}
function picked(event: Event) {
  const input = event.target as HTMLInputElement;
  upload.choose(input.files?.[0] ?? null);
  input.value = '';
  formError.value = '';
}
async function submit() {
  if (!ready.value) return;
  formError.value = '';
  if (
    Array.from(fields.description).length > 2000 ||
    Array.from(fields.originalTitle).length > 200 ||
    Array.from(fields.translatedTitle).length > 200
  ) {
    formError.value = tr('简介最多 2000 字符，曲名和译名最多 200 字符。');
    return;
  }
  const rawPreview: unknown = Reflect.get(fields, 'previewStartSec');
  if (
    rawPreview !== null &&
    rawPreview !== '' &&
    (typeof rawPreview !== 'number' ||
      !Number.isFinite(rawPreview) ||
      rawPreview < 0 ||
      rawPreview > 86400)
  ) {
    formError.value = tr('试听起点应为有效秒数，或留空使用自动选段。');
    return;
  }
  const marker = identityKey();
  await upload.submit(
    { ...fields, previewStartSec: typeof rawPreview === 'number' ? rawPreview : null },
    token.value,
  );
  if (marker !== identityKey()) return;
  token.value = '';
  challenge.value?.reset();
}
async function action(kind: 'continue' | 'cancel' | 'retry' | 'dismiss', job: UploadJob) {
  if (kind === 'continue') {
    upload.selectJob(job);
    if (job.bytesReceived === job.bytesTotal) await upload.submit({ ...fields }, '');
  } else await upload.mutate(kind, job);
}
</script>
<template>
  <header class="page-heading">
    <div>
      <h1>{{ tr('更新谱面文件') }}</h1>
      <p class="section-hint">{{ tr('保留原谱面编号、评论与统计；新资源准备完成后才切换。') }}</p>
    </div>
    <UiLink class="btn btn-ghost" :to="id ? `/my-chart?id=${id}` : '/my-charts'"
      ><AppIcon name="arrow" class="rotate-arrow" />{{ tr('返回作品') }}</UiLink
    >
  </header>
  <section v-if="!account.session.value?.user" v-glass-panel class="replacement-panel">
    <h2>{{ tr('登录后更新作品') }}</h2>
    <UiLink
      variant="filled"
      class="btn btn-primary"
      :to="{ path: '/login', query: { return: `/replace-chart?id=${id}` } }"
      >{{ tr('登录社区') }}</UiLink
    >
  </section>
  <template v-else>
    <p v-if="upload.pending.value" role="status">{{ tr('正在检查作品权限与任务…') }}</p>
    <p v-if="upload.error.value" role="alert" class="account-error">{{ upload.error.value }}</p>
    <p v-if="upload.note.value" role="status">{{ upload.note.value }}</p>
    <UiButton
      class="btn btn-ghost"
      :disabled="upload.pending.value || upload.busy.value"
      @click="upload.refresh"
    >
      <AppIcon name="refresh" />{{ tr('检查状态') }}
    </UiButton>
    <form v-if="target" v-glass-panel class="replacement-panel" @submit.prevent="submit">
      <h2>{{ target.title }}</h2>
      <div class="replacement-actions"><RevisionLinks :id="target.id" hide-upload /></div>
      <p v-if="target.editingForOther">
        {{ tr('你正在更新') }} {{ target.ownerName }} {{ tr('的作品。重传成功后将通知作者。') }}
      </p>
      <p>
        {{ tr('基于第') }} {{ target.revision }} {{ tr('版 ·') }}
        {{
          target.status === 'draft'
            ? tr('本次改动仅有编辑权限的人可见')
            : tr('更新说明与改动将公开显示')
        }}{{ tr('。更新不会改变分区或可见性，也不额外扣除每日投稿次数。') }}
      </p>
      <p v-if="target.permission === 'cocreator'" class="section-hint">
        {{ tr('共同作者可更新谱面包和简介；原曲名、译名与试听起点沿用上传者现有设置。') }}
      </p>
      <p v-if="stale" role="status">{{ tr('已有新版本，请载入最新版本后再提交下一次更新。') }}</p>
      <fieldset :disabled="upload.locked.value || (stale && !upload.selectedJob.value)">
        <label class="replacement-file"
          ><AppIcon name="archive" :size="30" /><strong>{{
            upload.file.value?.name ?? tr('选择新的 ZIP 谱面包')
          }}</strong
          ><span>{{ tr('最大 200 MiB，继续使用分片传输与独立后台处理') }}</span
          ><input
            type="file"
            accept=".zip,application/zip"
            :aria-label="tr('选择替换谱面 ZIP')"
            @change="picked"
        /></label>
        <TimingCheck
          ref="timing"
          v-if="upload.file.value && !upload.locked.value"
          :archive="upload.file.value"
          guard
          edit="file"
        />
        <ArchiveRating v-if="upload.file.value && !upload.locked.value" :file="upload.file.value" />
        <label
          >{{ tr('更新说明（可选）')
          }}<input
            v-model="fields.commitMessage"
            class="input"
            maxlength="200"
            :placeholder="tr('例如：修正尾奏的滑键')"
          /> </label
        ><label
          >{{ tr('简介与 #标签')
          }}<textarea v-model="fields.description" class="textarea" maxlength="4000" rows="4" />
        </label>
        <div class="replacement-fields">
          <label
            >{{ tr('原曲名')
            }}<input
              v-model="fields.originalTitle"
              class="input"
              :disabled="target.permission === 'cocreator'"
              maxlength="400" /></label
          ><label
            >{{ tr('中文译名')
            }}<input
              v-model="fields.translatedTitle"
              class="input"
              :disabled="target.permission === 'cocreator'"
              maxlength="400" /></label
          ><label
            >{{ tr('试听起点（秒，可留空）')
            }}<input
              v-model.number="fields.previewStartSec"
              class="input"
              type="number"
              min="0"
              max="86400"
              step="any"
              :disabled="target.permission === 'cocreator'"
          /></label>
        </div>
      </fieldset>
      <TurnstileChallenge
        v-if="upload.snapshot.value && !upload.selectedJob.value && !upload.initUncertain.value"
        ref="challenge"
        :site-key="upload.snapshot.value.turnstile.siteKey"
        action="upload"
        v-on="{ token: onToken }"
      />
      <p v-if="formError" role="alert" class="account-error">{{ formError }}</p>
      <div class="replacement-actions">
        <UiButton variant="filled" class="btn btn-primary" :disabled="!ready">
          <AppIcon name="upload" />{{
            upload.selectedJob.value?.status === 'uploading' ? tr('继续传输并提交') : tr('提交更新')
          }}</UiButton
        ><UiButton
          v-if="upload.selectedJob.value?.canCancel"
          type="button"
          class="btn btn-ghost"
          :disabled="upload.cancelling.value"
          @click="upload.mutate('cancel', upload.selectedJob.value)"
        >
          {{ tr('撤销本次更新') }}</UiButton
        ><UiButton
          v-if="
            !upload.busy.value &&
            !upload.pending.value &&
            !upload.initUncertain.value &&
            (upload.selectedJob.value ? !upload.selectedJob.value.canCancel : stale)
          "
          class="btn btn-ghost"
          type="button"
          @click="reloadVersion"
        >
          {{ stale ? tr('载入最新版本') : tr('开始另一次更新') }}
        </UiButton>
      </div>
      <div v-if="upload.busy.value || upload.phase.value === 'uncertain'" role="status">
        <p>
          {{
            upload.phase.value === 'uploading' ? tr('正在传输新文件') : tr('正在确认服务器任务状态')
          }}
          · {{ upload.percentage.value }}%
        </p>
        <UiProgress
          class="progress progress-primary"
          :value="upload.percentage.value"
          :label="tr('谱面更新传输进度')"
        />
      </div>
    </form>
    <section v-if="upload.snapshot.value" :aria-label="tr('谱面更新任务')">
      <h2 class="replacement-task-heading">
        {{ tr('本谱面的更新任务') }}
        <small>{{ upload.snapshot.value.items.length }} {{ tr('个') }}</small>
      </h2>
      <UploadJobCard
        v-for="job in upload.snapshot.value.items"
        :key="job.id"
        :job="job"
        :busy="upload.busy.value"
        @action="action"
      />
      <p v-if="!upload.snapshot.value.items.length" class="section-hint">
        {{ tr('暂无更新任务。处理失败不会覆盖原谱面。') }}
      </p>
    </section>
  </template>
</template>
<style scoped>
.replacement-panel {
  padding: 26px;
  margin: 20px 0;
  border: 1px solid var(--color-base-300);
  border-radius: 22px;
  background: var(--color-base-100);
  min-width: 0;
}
.replacement-panel h2 {
  font-size: 1.5rem;
  overflow-wrap: anywhere;
}
.replacement-panel p {
  line-height: 1.75;
  margin: 12px 0;
}
.replacement-panel label {
  display: grid;
  gap: 8px;
  margin: 18px 0;
  min-width: 0;
  font-size: 0.875rem;
}
.replacement-panel input,
.replacement-panel textarea {
  width: 100%;
  min-width: 0;
}
.replacement-panel fieldset {
  min-width: 0;
}
.replacement-file {
  padding: 28px;
  border: 1px dashed var(--color-primary);
  border-radius: 18px;
  align-items: center;
  text-align: center;
  justify-items: center;
  overflow-wrap: anywhere;
}
.replacement-file span {
  opacity: 0.6;
  font-size: 0.75rem;
}
.replacement-file input {
  max-width: 320px;
}
.replacement-fields {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0 18px;
}
.replacement-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin: 20px 0;
}
.replacement-task-heading {
  display: flex;
  justify-content: space-between;
  font-size: 1.375rem;
  margin: 26px 0 16px;
}
.replacement-task-heading small {
  font-size: 0.875rem;
  opacity: 0.5;
}
@media (max-width: 600px) {
  .replacement-panel {
    padding: 18px;
  }
  .replacement-fields {
    grid-template-columns: 1fr;
  }
  .replacement-actions .btn {
    min-height: 44px;
  }
  .replacement-file {
    padding: 18px;
  }
}
</style>
