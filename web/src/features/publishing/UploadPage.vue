<script setup lang="ts">
import UiProgress from '../../components/UiProgress.vue';
import { tr } from '../../i18n';

import CoauthorPicker from '../chart-workspace/CoauthorPicker.vue';
import type { WorkspaceUser } from '../chart-workspace/contract';
import { vGlassPanel } from '../glass/glassPanel';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import UiSelect from '../../components/UiSelect.vue';
import { surfaceStyle } from '../../lib/preferences';

import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import { useAccount } from '../account/useAccount';
import TurnstileChallenge from '../account/TurnstileChallenge.vue';
import type { EventSelection, UploadFields, UploadJob } from './contract';
import UploadJobCard from './UploadJobCard.vue';
import ArchiveRating from '../rating/ArchiveRating.vue';
import EventImport from './EventImport.vue';
import { useRoute } from 'vue-router';
import { useUploads } from './useUploads';
import TimingCheck from '../timing-check/TimingCheck.vue';
const timing = ref<InstanceType<typeof TimingCheck>>();
const account = useAccount();
const route = useRoute();
const importing = ref(false);
const selectedEvent = ref<EventSelection | null>(null);
const upload = useUploads();
const {
  snapshot,
  file,
  selectedJob,
  cancelling,
  initUncertain,
  pending,
  busy,
  error,
  note,
  needsLogin,
  phase,
  sentBytes,
  percentage,
  locked,
} = upload;
const user = computed(() => account.session.value?.user);
const challenge = ref<InstanceType<typeof TurnstileChallenge>>();
const token = ref('');
function onToken(value: string) {
  token.value = value;
}
const picker = ref<HTMLInputElement>();
const collaborators = ref<WorkspaceUser[]>([]);
const fields = reactive<UploadFields>({
  description: '',
  originalTitle: '',
  translatedTitle: '',
  zone: 'beginner',
  previewStartSec: null,
});
// Vue's number input emits a number when filled and an empty string when cleared.
const startTime = ref<number | ''>('');
const formError = ref('');
const dragging = ref(false);
let disposed = false;
onBeforeUnmount(() => {
  disposed = true;
  token.value = '';
});
const tags = computed(() =>
  [...new Set(Array.from(fields.description.matchAll(/(?:^|\s)#([^\s#]+)/gu), (m) => m[1]))].slice(
    0,
    12,
  ),
);
const ready = computed(
  () =>
    !!snapshot.value &&
    !importing.value &&
    (locked.value || !selectedEvent.value || selectedEvent.value.ready) &&
    !timing.value?.blocked &&
    !pending.value &&
    !busy.value &&
    (selectedJob.value?.status === 'uploading'
      ? !!file.value || selectedJob.value.bytesReceived === selectedJob.value.bytesTotal
      : initUncertain.value ||
        (!!file.value && !!token.value && snapshot.value.quota.remaining > 0)),
);
const phaseLabel = computed(
  () =>
    ({
      get idle() {
        return tr('准备上传');
      },
      get preparing() {
        return tr('正在创建上传任务');
      },
      get uploading() {
        return tr('正在传输文件');
      },
      get finishing() {
        return tr('正在确认并提交队列');
      },
      get uncertain() {
        return tr('需要检查任务状态');
      },
      get queued() {
        return tr('已提交后台处理');
      },
      get error() {
        return tr('任务处理失败');
      },
    })[phase.value],
);
const size = (bytes: number) => `${(bytes / 1_048_576).toFixed(1)} MiB`;
watch(
  () => user.value?.id ?? null,
  (id) => {
    collaborators.value = [];
    upload.setOwner(id);
    token.value = '';
    if (id) void upload.refresh();
  },
  { immediate: true },
);
watch(needsLogin, (required) => {
  if (required) {
    token.value = '';
    void account.refresh();
  }
});
onMounted(() => {
  void account.refresh();
});
function choose(next: File | null) {
  formError.value = '';
  upload.choose(next);
  if (picker.value) picker.value.value = '';
}
function picked(event: Event) {
  choose((event.target as HTMLInputElement).files?.[0] ?? null);
}
function dropped(event: DragEvent) {
  dragging.value = false;
  if (!busy.value && event.dataTransfer?.files.length === 1) choose(event.dataTransfer.files[0]!);
  else if (event.dataTransfer?.files.length) formError.value = tr('每次请选择一个 ZIP 谱面包。');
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
  const seconds = startTime.value === '' ? null : startTime.value;
  if (seconds !== null && (!Number.isFinite(seconds) || seconds < 0 || seconds > 86400)) {
    formError.value = tr('试听起点应为 0–86400 秒，或留空。');
    return;
  }
  const identity = user.value?.id;
  await upload.submit(
    {
      ...fields,
      previewStartSec: seconds,
      ...(selectedEvent.value?.ready
        ? { eventId: selectedEvent.value.eventId, eventVersion: selectedEvent.value.eventVersion }
        : {}),
      ...(collaborators.value.length ? { coauthorIds: collaborators.value.map((p) => p.id) } : {}),
    },
    token.value,
  );
  if (disposed || user.value?.id !== identity) return;
  if (phase.value === 'queued') collaborators.value = [];
  token.value = '';
  challenge.value?.reset();
}
async function jobAction(action: 'continue' | 'cancel' | 'retry' | 'dismiss', job: UploadJob) {
  formError.value = '';
  if (action === 'continue') {
    upload.selectJob(job);
    if (job.bytesReceived === job.bytesTotal) await upload.submit(fields, '');
    else picker.value?.focus();
  } else await upload.mutate(action, job);
}
</script>
<template>
  <header class="page-heading">
    <div>
      <h1>{{ tr('发布谱面') }}</h1>
      <p class="upload-subtitle">{{ tr('把新的创作，交给下一个发现它的人。') }}</p>
    </div>
    <UiLink class="btn btn-ghost" to="/"
      ><AppIcon name="music" :size="17" />{{ tr('浏览谱面') }}</UiLink
    >
  </header>
  <section v-if="account.pending.value && !user" v-glass-panel class="upload-gate" role="status">
    <span class="loading loading-spinner" />
    <h2>{{ tr('正在检查登录状态') }}</h2>
  </section>
  <section v-else-if="!user || needsLogin" v-glass-panel class="upload-gate">
    <span class="upload-gate-icon"><AppIcon name="upload" :size="30" /></span>
    <h2>{{ tr('登录后发布你的作品') }}</h2>
    <p>{{ tr('使用社区账号上传、查看处理进度，并随时撤销尚未发布的任务。') }}</p>
    <p v-if="account.error.value" class="account-error" role="alert">{{ account.error.value }}</p>
    <UiLink
      variant="filled"
      class="btn btn-primary"
      :to="{ path: '/login', query: { return: route.fullPath } }"
      ><AppIcon name="login" :size="18" />{{ tr('登录并返回上传') }}</UiLink
    ><UiButton v-if="account.error.value" class="btn btn-ghost" @click="account.refresh">
      {{ tr('重新检查登录状态') }}
    </UiButton>
  </section>
  <template v-else>
    <div class="upload-summary" :aria-label="tr('上传额度与队列')">
      <div v-glass-panel>
        <span>{{ tr('今日投稿') }}</span
        ><strong>{{ snapshot ? `${snapshot.quota.used} / ${snapshot.quota.limit}` : '—' }}</strong
        ><small v-if="snapshot"
          >{{ tr('剩余') }} {{ snapshot.quota.remaining }} {{ tr('次 · 预留') }}
          {{ snapshot.quota.reserved }} {{ tr('次') }}</small
        >
      </div>
      <div v-glass-panel>
        <span>{{ tr('后台队列') }}</span
        ><strong
          >{{ snapshot?.queueCount ?? '—' }}<small> {{ tr('个谱面') }}</small></strong
        ><small>{{ tr('文件传完后由独立后台处理') }}</small>
      </div>
      <div v-glass-panel>
        <span>{{ tr('文件传输') }}</span
        ><strong
          >1 MiB<small> {{ tr('/ 片') }}</small></strong
        ><small>{{ tr('最大 200 MiB · 断线可继续') }}</small>
      </div>
    </div>
    <p v-if="error || formError" class="upload-alert upload-alert-error" role="alert">
      <AppIcon name="info" :size="18" /><span>{{ formError || error }}</span>
    </p>
    <p v-if="note" class="upload-alert" role="status">
      <AppIcon name="info" :size="18" /><span>{{ note }}</span>
    </p>
    <div v-if="pending && !snapshot" v-glass-panel class="upload-gate" role="status">
      <span class="loading loading-spinner" />
      <p>{{ tr('正在获取上传任务与额度…') }}</p>
    </div>
    <UiButton v-if="!snapshot && !pending" class="btn btn-outline" @click="upload.refresh">
      <AppIcon name="shuffle" :size="17" />{{ tr('重新检查上传服务') }}
    </UiButton>
    <div v-if="snapshot" class="upload-workspace">
      <section v-glass-panel class="upload-editor" aria-labelledby="upload-form-heading">
        <div class="upload-section-title">
          <div>
            <span class="upload-eyebrow">NEW CHART</span>
            <h2 id="upload-form-heading">
              {{
                selectedJob?.status === 'uploading' ? tr('继续接收谱面包') : tr('准备你的谱面包')
              }}
            </h2>
          </div>
          <AppIcon name="upload" :size="24" />
        </div>
        <form @submit.prevent="submit" :aria-busy="busy">
          <label
            class="upload-drop"
            :class="{ dragging }"
            @dragover.prevent="dragging = true"
            @dragleave.prevent="dragging = false"
            @drop.prevent="dropped"
            ><AppIcon name="archive" :size="34" /><strong>{{
              file?.name ||
              (selectedJob?.status === 'uploading'
                ? tr('重新选择：{0}', selectedJob.fileName)
                : tr('选择 ZIP 谱面包'))
            }}</strong
            ><span>{{ file ? size(file.size) : tr('支持点击选择或拖入一个文件') }}</span
            ><input
              ref="picker"
              type="file"
              accept=".zip,application/zip"
              :disabled="busy"
              :aria-label="tr('选择 ZIP 谱面包')"
              @change="picked"
          /></label>
          <EventImport
            v-model="selectedEvent"
            :owner-id="user?.id"
            :file="file"
            :locked="locked"
            @working="importing = $event"
            @choose="choose"
          />
          <TimingCheck ref="timing" v-if="file && !locked" :archive="file" guard edit="file" />
          <ArchiveRating v-if="file && !locked" :file="file" />
          <p v-if="selectedJob?.status === 'uploading'" class="upload-small">
            {{ tr('任务') }} {{ selectedJob.id }} {{ tr('· 已接收') }}
            {{ size(selectedJob.bytesReceived) }} / {{ size(selectedJob.bytesTotal)
            }}{{ tr('。沿用服务器保存的投稿信息。') }}
          </p>
          <fieldset class="upload-fields" :disabled="locked">
            <label for="upload-description"
              >{{ tr('谱面简介与标签') }} <small>{{ tr('可选') }}</small></label
            ><textarea
              id="upload-description"
              v-model="fields.description"
              rows="5"
              maxlength="2000"
              :placeholder="tr('介绍你的制作思路。可用 #标签 让作品更容易被发现。')"
            />
            <div class="upload-field-hint">
              <span>{{ tr('标签从 # 开始，到空格或换行结束') }}</span
              ><span>{{ Array.from(fields.description).length }} / 2000</span>
            </div>
            <div v-if="tags.length" class="upload-tag-preview">
              <span v-for="tag in tags" :key="tag">#{{ tag }}</span>
            </div>
            <label for="upload-zone">{{ tr('投稿分区') }}</label>
            <div class="upload-select">
              <AppIcon v-if="surfaceStyle !== 'glass'" name="grid" :size="18" />
              <UiSelect
                id="upload-zone"
                v-model="fields.zone"
                :label="tr('投稿分区')"
                :options="{ beginner: tr('未上架 · 默认'), abstract: tr('抽象区') }"
                :disabled="locked"
                native-class=""
              />
            </div>
            <p class="upload-small">
              {{
                selectedEvent?.sealed || selectedJob?.eventSealed
                  ? tr('本次为封谱投稿，所选分区在活动截止后生效。')
                  : tr(
                      '未上架作品发布后也能公开浏览。抽象区用于整活、纯抽象或无理谱面；上架仍需管理员处理。',
                    )
              }}
            </p>
            <details class="upload-more">
              <summary>
                <AppIcon name="settings" :size="17" />{{ tr('补充曲名与试听设置') }}
                <span>{{ tr('可选') }}</span
                ><AppIcon class="upload-more-chevron" name="arrow" :size="16" />
              </summary>
              <div>
                <label for="upload-original">{{ tr('原曲名') }}</label
                ><input
                  id="upload-original"
                  v-model="fields.originalTitle"
                  maxlength="200"
                  :placeholder="tr('留空时使用谱面包信息')"
                /><label for="upload-translated">{{ tr('中文译名') }}</label
                ><input
                  id="upload-translated"
                  v-model="fields.translatedTitle"
                  maxlength="200"
                  :placeholder="tr('可填写歌曲的中文译名')"
                /><label for="upload-preview-start">{{ tr('试听起点（秒）') }}</label
                ><input
                  id="upload-preview-start"
                  v-model.number="startTime"
                  type="number"
                  min="0"
                  max="86400"
                  step="any"
                  :placeholder="tr('留空使用自动试听起点')"
                />
              </div>
            </details>
            <CoauthorPicker
              v-if="!selectedJob"
              v-model="collaborators"
              :disabled="locked || initUncertain"
            />
          </fieldset>
          <div v-if="!selectedJob" class="upload-verification">
            <p><AppIcon name="shield" :size="17" />{{ tr('发布前验证') }}</p>
            <TurnstileChallenge
              ref="challenge"
              :site-key="snapshot.turnstile.siteKey"
              action="upload"
              :disabled="busy"
              v-on="{ token: onToken }"
            />
          </div>
          <div
            v-if="selectedJob || busy || phase === 'uncertain'"
            class="upload-transfer"
            role="status"
            aria-live="polite"
          >
            <div>
              <strong>{{ phaseLabel }}</strong
              ><span v-if="selectedJob && ['uploading', 'finishing'].includes(phase)"
                >{{ percentage }}%</span
              >
            </div>
            <UiProgress
              v-if="selectedJob && ['uploading', 'finishing'].includes(phase)"
              class="upload-progress"
              :value="percentage"
              :label="tr('谱面文件传输进度')"
            />
            <p v-if="selectedJob && ['uploading', 'finishing'].includes(phase)">
              {{ size(sentBytes) }} / {{ size(selectedJob.bytesTotal) }} ·
              {{
                phase === 'finishing'
                  ? tr('正在确认完整文件，尚未发布')
                  : tr('服务器确认后才进入后台队列')
              }}
            </p>
            <UiButton
              v-if="selectedJob?.canCancel"
              type="button"
              class="btn btn-ghost btn-sm"
              :disabled="cancelling"
              @click="upload.mutate('cancel', selectedJob)"
            >
              <AppIcon name="close" :size="16" />{{
                cancelling ? tr('正在请求撤销') : tr('撤销当前任务')
              }}
            </UiButton>
          </div>
          <div class="upload-form-actions">
            <UiButton
              variant="filled"
              class="btn btn-primary"
              type="submit"
              :disabled="!ready"
              :loading="busy"
            >
              <span
                v-if="busy && surfaceStyle !== 'glass'"
                class="loading loading-spinner loading-xs"
              /><AppIcon v-else name="upload" :size="18" />{{
                busy
                  ? tr('请稍候')
                  : initUncertain
                    ? tr('重新确认并继续')
                    : selectedJob?.status === 'uploading'
                      ? tr('继续传输并提交')
                      : selectedEvent
                        ? selectedEvent.sealed
                          ? tr('封谱上传并报名')
                          : tr('上传并报名')
                        : tr('上传并提交队列')
              }}</UiButton
            ><UiButton
              type="button"
              class="btn btn-ghost"
              :disabled="busy || pending"
              @click="upload.refresh"
            >
              <AppIcon name="shuffle" :size="16" />{{ tr('检查状态') }}
            </UiButton>
          </div>
        </form>
      </section>
      <aside class="upload-guide">
        <div v-glass-panel>
          <AppIcon name="archive" :size="22" />
          <h2>{{ tr('包内需要什么？') }}</h2>
          <ul>
            <li>
              <code>manifest.json</code><span>{{ tr('歌曲与谱面信息') }}</span>
            </li>
            <li>
              <code>score.json</code><span>{{ tr('谱面 JSON') }}</span>
            </li>
            <li>
              <code>jacket.jpg / png / jpeg</code><span>{{ tr('歌曲封面') }}</span>
            </li>
            <li>
              <code>audio.ogg / wav / mp3</code><span>{{ tr('完整歌曲音频') }}</span>
            </li>
            <li>
              <code>video.mp4</code><span>{{ tr('可选 2DMV') }}</span>
            </li>
          </ul>
          <p>
            <RouterLink class="upload-tools" to="/tools" target="_blank" rel="noopener">
              <AppIcon name="waveform" :size="17" />{{ tr('踩音与音频补白')
              }}<AppIcon name="external" :size="14" />
            </RouterLink>
          </p>
        </div>
        <div v-glass-panel>
          <AppIcon name="clock" :size="22" />
          <h2>{{ tr('不必一直等待') }}</h2>
          <p>{{ tr('传输期间请保留页面。文件传完并入队后可以离开，任务会由后台继续处理。') }}</p>
          <p>
            {{ tr('网络中断时先检查任务，再选择原文件继续同一任务。失败任务可以重试或关闭记录。') }}
          </p>
        </div>
      </aside>
    </div>
    <section class="upload-jobs" aria-labelledby="upload-jobs-heading">
      <div class="section-heading">
        <div>
          <h2 id="upload-jobs-heading">{{ tr('我的上传任务') }}</h2>
          <p class="upload-subtitle">{{ tr('发布、失败和撤销状态都保留在这里') }}</p>
        </div>
        <UiButton
          class="btn btn-ghost btn-square"
          :disabled="busy || pending"
          :aria-label="tr('刷新上传任务')"
          @click="upload.refresh"
        >
          <AppIcon name="shuffle" :size="18" />
        </UiButton>
      </div>
      <div v-if="snapshot?.items.length" class="upload-job-list">
        <UploadJobCard
          v-for="job in snapshot.items"
          :key="job.id"
          :job="job"
          :busy="busy"
          @action="jobAction"
        />
      </div>
      <div v-else-if="snapshot" v-glass-panel class="upload-gate upload-empty">
        <AppIcon name="upload" :size="28" />
        <h3>{{ tr('还没有上传任务') }}</h3>
        <p>{{ tr('从一个 ZIP 开始，你的下一份作品会出现在这里。') }}</p>
      </div>
    </section>
  </template>
</template>
<style scoped>
.upload-subtitle {
  margin: 7px 0 0;
  font-size: 0.8125rem;
  color: color-mix(in srgb, var(--color-base-content) 64%, transparent);
}
.upload-gate {
  padding: 48px 24px;
  text-align: center;
  border: 1px solid var(--color-base-300);
  border-radius: 14px;
  background: var(--color-base-100);
}
.upload-gate h2,
.upload-gate h3 {
  margin: 18px 0 12px;
}
.upload-gate p {
  max-width: 540px;
  margin: 0 auto 24px;
  line-height: 1.9;
  font-size: 0.8125rem;
  color: color-mix(in srgb, var(--color-base-content) 65%, transparent);
}
.upload-gate-icon {
  display: grid;
  place-items: center;
  width: 64px;
  height: 64px;
  border-radius: 18px;
  background: var(--color-secondary);
  color: var(--color-primary);
  margin: auto;
}
.upload-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  margin-bottom: 24px;
}
.upload-summary > div {
  padding: 20px 22px;
  background: var(--color-base-100);
  border: 1px solid var(--color-base-300);
  border-radius: 12px;
}
.upload-summary span,
.upload-summary small {
  display: block;
  font-size: 0.6875rem;
  color: color-mix(in srgb, var(--color-base-content) 60%, transparent);
}
.upload-summary strong {
  display: block;
  font-size: 1.5rem;
  margin: 6px 0;
  font-weight: 650;
}
.upload-summary strong small {
  display: inline;
  font-weight: 400;
}
.upload-alert {
  display: flex;
  gap: 10px;
  align-items: start;
  padding: 15px 18px;
  background: var(--color-secondary);
  color: var(--color-secondary-content);
  border-radius: 10px;
  font-size: 0.8125rem;
  line-height: 1.8;
  overflow-wrap: anywhere;
  margin-bottom: 20px;
}
.upload-alert .app-icon {
  flex-shrink: 0;
  margin-top: 3px;
}
.upload-alert-error {
  color: var(--color-error);
  background: color-mix(in srgb, var(--color-error) 8%, var(--color-base-100));
}
.upload-workspace {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 270px;
  align-items: start;
  gap: 24px;
}
.upload-editor {
  min-width: 0;
  background: var(--color-base-100);
  border: 1px solid var(--color-base-300);
  border-radius: 14px;
  padding: 28px;
}
.upload-section-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 24px;
  gap: 15px;
}
.upload-section-title > .app-icon {
  color: var(--color-primary);
}
.upload-section-title h2 {
  margin: 7px 0 0;
  font-size: 1.25rem;
}
.upload-eyebrow {
  color: var(--color-primary);
  font-size: 0.625rem;
  font-weight: 700;
  letter-spacing: 0.12em;
}
.upload-drop {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  text-align: center;
  padding: 32px 18px 20px;
  border: 1px dashed color-mix(in srgb, var(--color-primary) 50%, var(--color-base-300));
  border-radius: 12px;
  background: color-mix(in srgb, var(--color-primary) 4%, var(--color-base-100));
  transition:
    background 0.18s,
    border-color 0.18s;
  cursor: pointer;
}
.upload-drop:focus-within,
.upload-drop.dragging {
  outline: 2px solid var(--color-primary);
  outline-offset: 3px;
  background: var(--color-secondary);
}
.upload-drop > .app-icon {
  color: var(--color-primary);
}
.upload-drop strong {
  max-width: 100%;
  overflow-wrap: anywhere;
  font-size: 0.875rem;
}
.upload-drop span {
  font-size: 0.6875rem;
  color: color-mix(in srgb, var(--color-base-content) 60%, transparent);
}
.upload-drop input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  cursor: pointer;
  opacity: 0;
}
.upload-fields {
  min-width: 0;
  margin: 24px 0 0;
  padding: 0;
  border: 0;
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.upload-fields > label {
  display: flex;
  gap: 8px;
  align-items: baseline;
  font-size: 0.8125rem;
  font-weight: 600;
}
.upload-fields label small {
  font-size: 0.6875rem;
  font-weight: 400;
  color: color-mix(in srgb, var(--color-base-content) 50%, transparent);
}
.upload-fields textarea,
.upload-fields input,
.upload-fields select {
  width: 100%;
  min-width: 0;
  padding: 12px 14px;
  border: 1px solid var(--color-base-300);
  border-radius: 8px;
  background: var(--color-base-100);
  color: var(--color-base-content);
  font: inherit;
  font-size: 0.8125rem;
  outline-offset: 3px;
}
.upload-fields textarea {
  resize: vertical;
  line-height: 1.8;
}
.upload-fields textarea:focus,
.upload-fields input:focus,
.upload-fields select:focus {
  outline: 2px solid var(--color-primary);
}
.upload-fields:disabled {
  opacity: 0.72;
}
.upload-field-hint {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px;
  font-size: 0.625rem;
  color: color-mix(in srgb, var(--color-base-content) 55%, transparent);
}
.upload-tag-preview {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.upload-tag-preview span {
  padding: 4px 8px;
  background: var(--color-secondary);
  color: var(--color-primary);
  border-radius: 5px;
  font-size: 0.6875rem;
  overflow-wrap: anywhere;
  max-width: 100%;
}
.upload-select {
  display: flex;
  align-items: center;
  position: relative;
  margin-top: 2px;
}
.upload-select > .app-icon {
  position: absolute;
  left: 13px;
  color: var(--color-primary);
  pointer-events: none;
}
.upload-select select {
  padding-left: 40px;
}
.upload-select .ui-select {
  flex: 1;
}
.upload-small {
  font-size: 0.6875rem;
  line-height: 1.9;
  margin: 2px 0 12px;
  color: color-mix(in srgb, var(--color-base-content) 58%, transparent);
  overflow-wrap: anywhere;
}
.upload-more {
  border-top: 1px solid var(--color-base-300);
  margin-top: 6px;
  padding-top: 16px;
}
.upload-more summary {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.75rem;
  cursor: pointer;
  list-style: none;
}
.upload-more summary > span {
  margin-left: auto;
  color: color-mix(in srgb, var(--color-base-content) 50%, transparent);
  font-size: 0.625rem;
}
.upload-more summary::-webkit-details-marker {
  display: none;
}
.upload-more-chevron {
  transform: rotate(90deg);
  color: var(--color-primary);
}
.upload-more[open] .upload-more-chevron {
  transform: rotate(-90deg);
}
.upload-more > div {
  display: grid;
  gap: 9px;
  margin-top: 16px;
}
.upload-more label {
  font-size: 0.75rem;
  margin-top: 6px;
}
.upload-verification {
  margin-top: 22px;
  border-top: 1px solid var(--color-base-300);
  padding-top: 20px;
}
.upload-verification > p {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 0.75rem;
  margin: 0 0 12px;
}
.upload-transfer {
  margin-top: 22px;
  padding: 17px;
  background: var(--color-base-200);
  border-radius: 10px;
}
.upload-transfer > div {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 0.75rem;
}
.upload-transfer p {
  font-size: 0.6875rem;
  line-height: 1.8;
  color: color-mix(in srgb, var(--color-base-content) 60%, transparent);
  margin: 10px 0 0;
}
.upload-progress {
  display: block;
  width: 100%;
  height: 7px;
  margin-top: 12px;
  border: 0;
  border-radius: 8px;
  overflow: hidden;
  appearance: none;
  background: var(--color-base-300);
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
.upload-form-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 22px;
}
.upload-form-actions > .btn {
  white-space: normal;
  text-align: center;
}
.upload-guide {
  display: grid;
  gap: 18px;
}
.upload-guide > div {
  padding: 23px;
  border: 1px solid var(--color-base-300);
  border-radius: 12px;
  background: var(--color-base-100);
}
.upload-guide > div > .app-icon {
  color: var(--color-primary);
}
.upload-guide h2 {
  margin: 14px 0 18px;
  font-size: 0.9375rem;
}
.upload-guide ul {
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  gap: 15px;
}
.upload-guide li code {
  font-size: 0.6875rem;
  overflow-wrap: anywhere;
}
.upload-guide li span {
  display: block;
  margin-top: 3px;
  font-size: 0.625rem;
  color: color-mix(in srgb, var(--color-base-content) 55%, transparent);
}
.upload-guide p {
  font-size: 0.75rem;
  line-height: 1.9;
  color: color-mix(in srgb, var(--color-base-content) 64%, transparent);
  margin: 12px 0 0;
}
.upload-tools {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 40px;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--color-primary);
}
.upload-tools:hover {
  text-decoration: underline;
}
.upload-jobs {
  margin-top: 36px;
}
.upload-job-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.upload-empty > .app-icon {
  color: var(--color-primary);
}
@media (max-width: 1150px) {
  .upload-workspace {
    grid-template-columns: minmax(0, 1fr) 230px;
    gap: 18px;
  }
  .upload-editor {
    padding: 24px;
  }
  .upload-guide > div {
    padding: 20px;
  }
}
@media (max-width: 900px) {
  .upload-workspace {
    grid-template-columns: 1fr;
  }
  .upload-guide {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .upload-job-list {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 560px) {
  .upload-summary {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  .upload-summary > div {
    padding: 16px 14px;
  }
  .upload-summary > div:last-child {
    grid-column: 1/-1;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 3px 10px;
  }
  .upload-summary strong {
    font-size: 1.3125rem;
  }
  .upload-editor {
    padding: 20px 16px;
  }
  .upload-guide {
    grid-template-columns: 1fr;
  }
  .upload-drop {
    padding: 25px 12px 16px;
  }
  .upload-form-actions {
    gap: 8px;
  }
  .upload-form-actions > .btn {
    flex: 1 1 auto;
  }
  .upload-alert {
    padding: 14px;
  }
  .page-heading > .btn {
    padding-inline: 10px;
    font-size: 0.75rem;
  }
}
@media (prefers-reduced-motion: reduce) {
  .upload-drop {
    transition: none;
  }
}
</style>
