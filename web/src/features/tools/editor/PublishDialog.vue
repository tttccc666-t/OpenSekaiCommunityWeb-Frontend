<script setup lang="ts">
import { tr } from '../../../i18n';

// SPDX-License-Identifier: AGPL-3.0-only
import {
  computed,
  ref,
  shallowRef,
  watch,
  onMounted,
  onBeforeUnmount,
  nextTick,
  reactive,
  toRaw,
} from 'vue';
import CoauthorPicker from '../../chart-workspace/CoauthorPicker.vue';
import type { WorkspaceUser } from '../../chart-workspace/contract';
import { useRouter } from 'vue-router';
import TurnstileChallenge from '../../account/TurnstileChallenge.vue';
import { recordUsage } from '../../../lib/toolUsage';
import { buildPackage, save } from '../downloads';
import { silenceAtStart } from '../engine/timing';
import {
  difficulties,
  newRelease,
  publicationFields,
  type createRevisionEdits,
  type Release,
} from './community';
import type { SourceVersion } from './remote';
import { useReleaseQueue } from './useReleaseQueue';
import type { EditorChart } from './model';
import { inspectScore } from './assist';
import Icon from './EditorIcon.vue';
import ReplacementPicker from './ReplacementPicker.vue';
import './release.css';
import AgentByline from '../../catalog/AgentByline.vue';
import type { AgentAttribution } from '../../catalog/agentCredits';
import TimingCheck from '../../timing-check/TimingCheck.vue';
import EventImport from '../../publishing/EventImport.vue';
import type { EventSelection } from '../../publishing/contract';
const selectedEvent = ref<EventSelection | null>(null);
const eventBlocked = computed(
  () => !replace.value && !resuming.value && !!selectedEvent.value && !selectedEvent.value.ready,
);
const timing = ref<InstanceType<typeof TimingCheck>>();

const props = defineProps<{
  chart: EditorChart;
  audio: AudioBuffer | null;
  name: string;
  origin?: SourceVersion;
  coauthors?: WorkspaceUser[];
  attribution?: AgentAttribution;
  roomCredits?: boolean;
  revisionEdits: ReturnType<typeof createRevisionEdits>;
  initial?: Release;
  at: number;
}>();
const emit = defineEmits<{
  close: [];
  committed: [source: SourceVersion];
  settings: [value: Release];
  locked: [value: boolean];
  audio: [];
  timing: [];
}>();
const router = useRouter();
const {
  account,
  user,
  sessionKey,
  replace,
  targetId,
  commitMessage,
  target,
  stale,
  token,
  reset,
  upload,
  job,
  committed,
  quotaBlocked,
  resuming,
  ready,
  submit,
} = useReleaseQueue();
const { busy, pending, snapshot, error, locked, percentage, needsLogin, phase } = upload;
const form = reactive<Release>({
  ...newRelease(props.chart, user.value?.username),
  ...props.initial,
});
const modal = ref<HTMLElement>(),
  picker = ref<HTMLInputElement>(),
  challenge = ref<InstanceType<typeof TurnstileChallenge>>();
const art = ref(''),
  problem = ref(''),
  packing = ref(false),
  progress = ref(0),
  message = ref('');
const packet = shallowRef<Awaited<ReturnType<typeof buildPackage>> | null>(null);
// Freeze the exact roster at review time; an agent must not change a
// public name or picture after the publisher has checked this screen.
const signed = props.attribution;
const ownerId = user.value?.id;
const receipt = computed(() =>
  ownerId === user.value?.id &&
  signed &&
  (!signed.chart || (replace.value && signed.chart === target.value?.id))
    ? signed
    : undefined,
);
const names = computed(() => {
  const existing = replace.value ? target.value : undefined;
  if (replace.value && (!existing || existing.editingForOther)) return [];
  const rows = [...(existing?.aiCredits ?? []), ...(receipt.value?.items ?? [])];
  return [...new Map(rows.map((a) => [a.profile + ':' + a.name, a])).values()].slice(-16);
});
const showAI = ref(true);
watch(
  [replace, () => target.value?.id, () => target.value?.showAI],
  () => {
    showAI.value = replace.value ? (target.value?.showAI ?? true) : true;
  },
  { immediate: true },
);
let controller: AbortController | undefined;
// Seed the publish form once. Roster refreshes must not re-add a person
// the publisher explicitly removed or alter a snapshot mid-upload.
const collaborators = ref<WorkspaceUser[]>(
  props.roomCredits && user.value
    ? (props.coauthors ?? []).filter((p) => p.id !== user.value?.id).slice(0, 10)
    : [],
);
watch(
  () => props.coauthors,
  (next, previous) => {
    if (!props.roomCredits || packing.value || locked.value) return;
    const remaining = new Set(next?.map((p) => p.id));
    const removed = new Set(previous?.filter((p) => !remaining.has(p.id)).map((p) => p.id));
    collaborators.value = collaborators.value.filter((person) => !removed.has(person.id));
  },
);
watch(
  () => user.value?.id,
  () => (collaborators.value = []),
);
const chooseTarget = computed(() => replace.value && !!user.value && !target.value);
const encodable = computed(() => !!props.audio && !!props.chart.notes.length);
const findings = computed(() => inspectScore(props.chart, props.audio?.duration));
const leading = computed(() => (props.audio ? silenceAtStart(props.audio) : 0));
const loggedIn = computed(() => !!user.value && !needsLogin.value);

const advanced = ref(false);
const title = computed(() =>
  packet.value ? (replace.value ? tr('确认重传') : tr('确认发布')) : tr('发布到社区'),
);
const labels = {
  get uploading() {
    return tr('正在上传');
  },
  get pending() {
    return tr('已进入队列');
  },
  get processing() {
    return tr('正在处理');
  },
  get done() {
    return tr('发布完成');
  },
  get cancel_requested() {
    return tr('正在撤销');
  },
  get cancelled() {
    return tr('已撤销');
  },
  get failed() {
    return tr('处理失败');
  },
};
const state = computed(() =>
  job.value
    ? job.value.status === 'done' && replace.value
      ? tr('重传完成')
      : labels[job.value.status]
    : busy.value
      ? tr('准备上传')
      : phase.value === 'uncertain'
        ? tr('等待确认')
        : tr('等待提交'),
);
const login = router.resolve('/login').href;
watch(committed, (current) => {
  const from = props.origin;
  if (
    current &&
    from &&
    from.chartId === current.id &&
    from.viewer === user.value?.id &&
    from.version === target.value?.version
  ) {
    emit('committed', { ...from, version: current.version });
  }
});
function duration(seconds: number) {
  const n = Math.max(0, Math.floor(seconds));
  return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
}
function onToken(value: string) {
  token.value = value;
}
function rememberRevision() {
  if (replace.value && target.value && !stale.value) {
    props.revisionEdits.remember(target.value, form);
  }
}
function store() {
  rememberRevision();
  emit('settings', { ...toRaw(form), ...(replace.value ? previous : {}) });
}
function close() {
  if (busy.value) {
    problem.value = tr('上传中，请先撤销任务或等待传输结束。');
    return;
  }
  if (
    locked.value &&
    !window.confirm(tr('此任务还没有确认入队。离开后请在上传任务中核对状态，是否继续？'))
  )
    return;
  controller?.abort();
  store();
  emit('close');
}
function top() {
  void nextTick(() => {
    if (modal.value) {
      modal.value.scrollTop = 0;
      modal.value.focus({ preventScroll: true });
    }
  });
}
function back() {
  if (locked.value) return;
  packet.value = null;
  problem.value = message.value = token.value = '';
  upload.clearSelection();
  top();
}
let previous = publicationFields(form);
function mode(replacing: boolean) {
  if (locked.value || packing.value || replacing === replace.value) return;
  if (replacing) previous = publicationFields(form);
  else {
    rememberRevision();
    Object.assign(form, previous);
  }
  targetId.value = 0;
  replace.value = replacing;
  back();
}
function pickTarget(id: number) {
  if (locked.value) return;
  back();
  rememberRevision();
  if (!id) Object.assign(form, previous);
  if (targetId.value === id) reset();
  else targetId.value = id;
}
watch(target, (t) => {
  if (!t) return;
  if (
    props.origin?.chartId === t.id &&
    props.origin.viewer === user.value?.id &&
    props.origin.version !== t.version
  )
    stale.value = true;
  const originalTrack = !!form.originalAudio && props.origin?.chartId === t.id && !stale.value;
  Object.assign(form, props.revisionEdits.read(t, form, originalTrack));
  top();
});
watch(
  () => form.cover,
  (file, _, cleanup) => {
    const url = file ? URL.createObjectURL(file) : '';
    art.value = url;
    cleanup(() => {
      if (url) URL.revokeObjectURL(url);
    });
  },
  { immediate: true },
);
watch(user, (u, before) => {
  if (u && !form.user) form.user = u.username;
  if (before && u?.id !== before.id) {
    controller?.abort();
    if (replace.value) {
      Object.assign(form, previous);
      targetId.value = 0;
    }
    back();
    problem.value = tr('登录状态已变化，请重新确认提交目标。');
  }
});
watch(sessionKey, () => {
  token.value = '';
});
watch(
  () => locked.value || packing.value,
  (v) => emit('locked', v),
);
onMounted(() => {
  top();
  if (!account.session.value) void account.refresh();
  if (props.origin && user.value?.id === props.origin.viewer) {
    mode(true);
    pickTarget(props.origin.chartId);
  }
});
onBeforeUnmount(() => {
  controller?.abort();
  emit('locked', false);
});
function media(e: Event, video = false) {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  input.value = '';
  if (!f) return;
  problem.value = '';
  message.value = '';
  if (video) {
    if (!/\.mp4$/i.test(f.name) || !f.size || f.size > 200 * 1024 * 1024) {
      problem.value = tr('请选择 200 MB 以内的 MP4。');
      return;
    }
    form.video = f;
  } else {
    if (!/^image\/(png|jpeg|webp)$/.test(f.type) || !f.size || f.size > 10 * 1024 * 1024) {
      problem.value = tr('请使用 10 MB 以内的 PNG、JPEG 或 WebP 封面。');
      return;
    }
    form.cover = f;
  }
}

watch(
  [snapshot, packet],
  ([session, prepared]) => {
    if (
      session &&
      prepared &&
      !upload.file.value &&
      !job.value &&
      !locked.value &&
      phase.value === 'idle'
    )
      upload.choose(prepared.file);
  },
  { flush: 'post' },
);

async function prepare(download: boolean) {
  if (locked.value || packing.value || packet.value) return;
  problem.value = message.value = '';
  controller = new AbortController();
  const { signal } = controller;
  try {
    if (!props.audio) throw Error(tr('请先导入音频。'));
    if (!props.chart.notes.length) throw Error(tr('请至少放置一个音符。'));
    if (!form.cover) throw Error(tr('请选择谱面封面。'));
    if (!form.title.trim()) throw Error(tr('请填写曲名。'));
    if (!Number.isInteger(form.level) || form.level < 1 || form.level > 2147483647)
      throw Error(tr('定数应为 1 至 2147483647 的整数。'));
    const start: unknown = Reflect.get(form, 'previewStartSec');
    if (start === '' || start == null) form.previewStartSec = null;
    else if (
      typeof start !== 'number' ||
      !Number.isFinite(start) ||
      start < 0 ||
      start >= props.audio.duration
    )
      throw Error(tr('试听起点须在音频时长内，或留空自动选择。'));
    if (!download && replace.value && (!target.value || stale.value))
      throw Error(tr('请重新选择并确认目标谱面。'));
    form.title = form.title.trim();
    form.score = form.score.trim();
    store();
    packing.value = true;
    progress.value = 0;
    const result = await buildPackage(
      props.audio,
      props.chart,
      leading.value,
      { ...toRaw(form), keepSourceId: download || replace.value },
      signal,
      (p) => (progress.value = Math.round(p * 100)),
    );
    signal.throwIfAborted();
    if (download) {
      save(result.file, result.file.name);
      void recordUsage('export-zip');
      message.value = tr('已导出 ZIP ·') + ' ' + (result.file.size / 1048576).toFixed(2) + ' MB';
    } else {
      packet.value = result;
      top();
    }
  } catch (e) {
    if (!signal.aborted)
      problem.value = e instanceof Error ? tr(e.message) : tr('打包失败，请检查文件。');
  } finally {
    packing.value = false;
  }
}
async function send() {
  if (!packet.value || !ready.value || timing.value?.blocked || eventBlocked.value) return;
  problem.value = '';
  const start = form.previewStartSec == null ? null : packet.value.manifest.previewStartTimeSec;
  await submit(
    { ...toRaw(form) },
    start,
    collaborators.value.map((p) => p.id),
    names.value.length ? { showAI: showAI.value, aiReceipt: receipt.value?.receipt } : undefined,
    selectedEvent.value?.ready && selectedEvent.value.eventVersion
      ? { eventId: selectedEvent.value.eventId, eventVersion: selectedEvent.value.eventVersion }
      : undefined,
  );
  challenge.value?.reset();
}
function refresh() {
  if (!loggedIn.value) {
    void account.refresh().then(() => {
      if (user.value && needsLogin.value) reset();
    });
  } else void upload.refresh();
}
</script>

<template>
  <div class="release-shade" @keydown.stop @keydown.esc.prevent="close" @drop.prevent.stop>
    <section
      ref="modal"
      class="release-dialog"
      tabindex="-1"
      role="dialog"
      aria-modal="true"
      :aria-label="title"
    >
      <header>
        <Icon name="export" />
        <h2>{{ job ? state : title }}</h2>
        <button :aria-label="tr('关闭发布窗口')" :disabled="busy" @click="close">
          <Icon name="close" />
        </button>
      </header>
      <template v-if="!packet">
        <div class="release-tabs" role="group" :aria-label="tr('发布方式')">
          <button :aria-pressed="!replace" :disabled="packing" @click="mode(false)">
            {{ tr('发布新谱') }}
          </button>
          <button :aria-pressed="replace" :disabled="packing" @click="mode(true)">
            {{ tr('重传已有谱面') }}
          </button>
        </div>
        <div v-if="replace && !loggedIn" class="release-account">
          {{
            account.error.value
              ? tr('暂时无法连接社区，请稍后重试登录。')
              : tr('请先登录以选择可重传的作品。')
          }}
          <a :href="login" target="_blank" rel="noopener">{{ tr('登录社区') }}</a>
          <button @click="refresh" :disabled="account.pending.value">{{ tr('我已登录') }}</button>
        </div>
        <template v-else-if="chooseTarget">
          <ReplacementPicker v-if="!targetId" @pick="pickTarget" />
          <div v-else class="release-account">
            <span v-if="pending">{{ tr('正在核对权限和版本…') }}</span>
            <span v-else>{{ tr('无法选择 #') }}{{ targetId }}</span>
            <button @click="pickTarget(0)">{{ tr('重新选择') }}</button>
          </div>
        </template>

        <template v-else>
          <div v-if="target" class="release-account">
            <span
              >{{ tr('替换 #') }}{{ target.id }} · {{ target.title }} {{ tr('· 版本') }}
              {{ target.revision }}</span
            >
            <button :disabled="packing" @click="pickTarget(0)">{{ tr('换一首') }}</button>
          </div>
          <fieldset :disabled="packing">
            <label v-if="target"
              >{{ tr('更新说明（可选）') }}
              <input
                v-model="commitMessage"
                maxlength="200"
                :placeholder="tr('例如：修正副歌的滑键和 BPM')"
              />
              <small
                >{{
                  target.status === 'published'
                    ? tr('本次说明与改动公开可见。')
                    : tr('本次改动仅有编辑权限的人可见。')
                }}{{
                  target.editingForOther
                    ? tr('提交后将通知作者') + ' ' + target.ownerName + '。'
                    : ''
                }}</small
              >
            </label>
            <div class="release-song">
              <input
                type="file"
                ref="picker"
                hidden
                accept="image/png,image/jpeg,image/webp"
                :aria-label="tr('封面图片')"
                @change="media($event)"
              />
              <button
                class="release-art"
                :aria-label="tr('选择封面')"
                :title="tr('选择封面 · 将居中裁成正方形')"
                @click="picker?.click()"
              >
                <img v-if="art" :src="art" :alt="tr('谱面封面')" />
                <template v-else><Icon name="image" />{{ tr('选择封面') }}</template>
              </button>
              <div class="release-info">
                <label
                  >{{ tr('曲名')
                  }}<input v-model="form.title" maxlength="128" :placeholder="tr('必填')"
                /></label>
                <label
                  >{{ tr('谱面标题')
                  }}<input
                    v-model="form.score"
                    :placeholder="form.title || tr('同曲名')"
                    maxlength="128"
                /></label>
                <label
                  >{{ tr('难度')
                  }}<select v-model="form.difficulty">
                    <option v-for="d in difficulties" :key="d" :value="d">
                      {{ d.toUpperCase() }}
                    </option>
                  </select></label
                >
                <div class="release-level">
                  <label
                    >{{ tr('定数')
                    }}<input
                      type="number"
                      min="1"
                      max="2147483647"
                      step="1"
                      v-model.number="form.level"
                  /></label>
                  <label class="release-plus">
                    <input type="checkbox" v-model="form.isPlus" />
                    <span>{{
                      tr(
                        '半级（{0}+）',
                        Number.isInteger(form.level) && form.level > 0 ? form.level : '–',
                      )
                    }}</span>
                  </label>
                </div>
              </div>
            </div>
            <small v-if="form.isPlus" class="release-plus-note">{{
              tr('导出时保留半级。不支持 isPlus 的客户端仅显示整数。')
            }}</small>
            <div class="release-columns">
              <label>{{ tr('谱师') }}<input v-model="form.user" maxlength="64" /></label>
              <label>{{ tr('作曲') }}<input v-model="form.composer" maxlength="128" /></label>
              <small v-if="!replace && collaborators.length" class="release-credits"
                >{{ tr('联合署名（待确认）：')
                }}{{ collaborators.map((p) => p.username).join('、') }}</small
              >
            </div>
            <label
              >{{ tr('简介与标签')
              }}<textarea
                v-model="form.description"
                rows="3"
                maxlength="2000"
                :placeholder="tr('写下制谱想法，用 # 添加标签')"
              ></textarea>
            </label>
            <div class="release-choices">
              <label v-if="!replace"
                >{{ tr('分区')
                }}<select v-model="form.zone">
                  <option value="beginner">{{ tr('未上架') }}</option>
                  <option value="abstract">{{ tr('抽象区') }}</option>
                </select></label
              >
              <label
                >{{ tr('前置静音')
                }}<select v-model="form.choice">
                  <option value="auto">{{ tr('自动') }}</option>
                  <option value="none">{{ tr('保持原样') }}</option>
                  <option value="add">{{ tr('补 9 秒') }}</option>
                </select></label
              >
              <button :aria-expanded="advanced" @click="advanced = !advanced">
                {{ tr('更多设置') }}<Icon name="down" />
              </button>
            </div>
            <p v-if="!replace && roomCredits && coauthors?.length" class="release-credits">
              {{
                coauthors.length > 10
                  ? tr('超过 10 人，已预选前 10 位。请核对共创名单。')
                  : tr('已带入协作成员，可在联合投稿中调整。')
              }}
              {{ tr('发布成功后自动发邀请，接受后才会署名并获得编辑和重传权限。') }}
            </p>
            <div v-if="names.length && loggedIn" class="ai-publish">
              <label>
                <input type="checkbox" v-model="showAI" :disabled="packing || locked" />
                {{ tr('在谱师栏展示 AI 署名') }}
              </label>
              <AgentByline :items="names" />
              <small>{{
                tr('仅署名，不授予账号权限。关闭后仅自己可见，可在「我的作品」调整。')
              }}</small>
            </div>
            <CoauthorPicker
              v-if="!replace && loggedIn"
              v-model="collaborators"
              :suggestions="coauthors"
              :disabled="packing || locked"
            />
            <div v-if="advanced" class="release-columns release-advanced">
              <label
                >{{ tr('原曲名') }}<input v-model="form.originalTitle" maxlength="200"
              /></label>
              <label
                >{{ tr('中文译名') }}<input v-model="form.translatedTitle" maxlength="200"
              /></label>
              <label>{{ tr('填词') }}<input v-model="form.lyricist" maxlength="128" /></label>
              <label>{{ tr('编曲') }}<input v-model="form.arranger" maxlength="128" /></label>
              <label>{{ tr('歌手') }}<input v-model="form.singer" maxlength="128" /></label>
              <label
                >{{ tr('联动标签') }}<input v-model="form.collaborationLabel" maxlength="128"
              /></label>
              <div class="release-seek">
                <label
                  >{{ tr('试听起点（原音频秒数）')
                  }}<input
                    v-model.number="form.previewStartSec"
                    type="number"
                    min="0"
                    step="0.001"
                    :max="audio?.duration"
                    :placeholder="tr('自动选段')"
                /></label>
                <button :disabled="!audio" @click="form.previewStartSec = +at.toFixed(3)">
                  {{ tr('取播放线') }}
                </button>
              </div>
              <label
                >{{ tr('音频格式') }}
                <select
                  v-model="form.format"
                  :disabled="!!form.originalAudio && form.choice === 'none'"
                >
                  <option value="ogg">{{ tr('OGG · 体积较小') }}</option>
                  <option value="wav">{{ tr('WAV · 无损 PCM') }}</option>
                </select>
                <small v-if="form.originalAudio"
                  >{{ tr('不补静音时复用原文件') }} {{ form.originalAudio.name }}</small
                >
              </label>
              <label
                >{{ tr('背景视频（可选）')
                }}<input type="file" accept="video/mp4,.mp4" @change="media($event, true)"
              /></label>
              <button v-if="form.video" @click="form.video = undefined">
                {{ tr('移除视频 ·') }} {{ form.video.name }}
              </button>
            </div>
          </fieldset>
          <div class="release-audio">
            <Icon name="music" /><span v-if="audio"
              >{{ name }} · {{ duration(audio.duration) }} · {{ chart.notes.length }}
              {{ tr('个音符') }}</span
            >
            <template v-else
              >{{ tr('此工程没有音频') }}
              <button
                @click="
                  store();
                  emit('audio');
                "
              >
                {{ tr('导入音频') }}
              </button></template
            >
          </div>
        </template>
      </template>

      <template v-else>
        <div class="release-review">
          <img v-if="art" :src="art" :alt="tr('封面预览')" />
          <div>
            <h3>{{ form.title }}</h3>
            <p>
              {{ form.score || form.title }} · {{ form.difficulty.toUpperCase() }} {{ form.level
              }}{{ form.isPlus ? '+' : '' }}
            </p>
            <p>
              {{ duration(packet.plan.seconds) }} · {{ chart.notes.length }} {{ tr('个音符 ·') }}
              {{ (packet.file.size / 1048576).toFixed(2) }} MB
            </p>
          </div>
        </div>
        <EventImport
          v-if="!replace && loggedIn && !job"
          editor
          v-model="selectedEvent"
          :owner-id="user?.id"
          :file="packet.file"
          :locked="locked"
        />
        <TimingCheck
          ref="timing"
          v-if="!job"
          :archive="packet.file"
          guard
          edit="editor"
          @edit="emit('timing')"
        />
        <p v-if="!replace && collaborators.length">
          {{ tr('联合投稿 ·') }} {{ collaborators.map((p) => p.username).join('、')
          }}{{ tr('（接受后署名）') }}
        </p>
        <p v-if="job?.status === 'done'" role="status">
          <template v-if="target"
            >{{ tr('谱面 #') }}{{ target.id }}
            {{ tr('已更新。原链接、分区、可见性、评论和统计均保留。') }}</template
          >
          <template v-else-if="job.eventId">{{
            job.eventSealed ? tr('已报名，截止自动公开') : tr('已公开并完成报名')
          }}</template>
          <template v-else
            >{{ tr('谱面已发布到') }}{{ form.zone === 'abstract' ? tr('抽象区') : tr('未上架')
            }}{{ tr('，可以在广场查看。') }}</template
          >
        </p>
        <p v-else-if="target" class="release-warning">
          {{ tr('将替换 #') }}{{ target.id }}《{{ target.title }}{{ tr('》版本') }}
          {{ target.revision }}（{{ target.status === 'draft' ? tr('草稿') : tr('已发布')
          }}{{ tr('）。保留链接、分区、可见性、评论及统计，处理成功后才切换文件。') }}
          {{ target.editingForOther ? tr('将通知作者') + ' ' + target.ownerName + '。' : '' }}
          {{
            target.status === 'published'
              ? tr('更新说明与改动公开可见。')
              : tr('仅有编辑权限的人可见。')
          }}
          <span v-if="commitMessage.trim()">{{ tr('更新说明：') }}{{ commitMessage.trim() }}</span>
        </p>
        <p v-else>
          {{ form.zone === 'abstract' ? tr('抽象区') : tr('未上架') }}
          {{
            (job?.eventSealed ?? selectedEvent?.sealed)
              ? tr('· 封谱投稿，活动截止自动公开。')
              : tr('· 处理成功后，谱面将在广场公开可见。')
          }}
        </p>
        <div class="release-check">
          <p v-if="form.source && !job">
            {{
              replace
                ? tr('重传保持来源乐曲标识。')
                : tr('新发会生成独立乐曲标识，避免与原包冲突。')
            }}
          </p>
          <p>
            {{ tr('音频增加') }} {{ +packet.plan.padding.toFixed(3) }} {{ tr('秒静音 · 起拍') }}
            {{ +packet.plan.filler.toFixed(3) }} {{ tr('秒 · 试听') }}
            {{
              form.previewStartSec == null
                ? tr('自动选段')
                : duration(packet.manifest.previewStartTimeSec)
            }}
          </p>
          <p v-if="packet.plan.cut">
            {{ tr('已校准开头') }} {{ packet.plan.cut }} {{ tr('Tick 的空小节，音符位置不变。') }}
          </p>
          <p v-if="packet.plan.endSec > packet.plan.seconds + 0.05" class="release-warning">
            {{ tr('末尾音符超出音频') }}
            {{ (packet.plan.endSec - packet.plan.seconds).toFixed(2) }}
            {{ tr('秒，请检查时间轴。') }}
          </p>
          <p v-if="findings.length" class="release-warning">
            {{ tr('发现') }} {{ findings.length }} {{ tr('处制谱提示（') }}{{ findings[0].message
            }}{{ tr('等）。可回到「检查」逐项查看，不影响提交。') }}
          </p>
          <p v-if="form.description">{{ form.description }}</p>
        </div>
        <div v-if="!loggedIn" class="release-account">
          {{
            account.error.value
              ? tr('社区暂时无法连接，仍可下载本地 ZIP。')
              : tr('登录后可提交，当前可下载 ZIP。')
          }}
          <a :href="login" target="_blank" rel="noopener">{{ tr('登录社区') }}</a>
          <button @click="refresh" :disabled="account.pending.value">{{ tr('我已登录') }}</button>
        </div>

        <template v-else-if="snapshot">
          <p class="release-user">
            {{ user?.username }} ·
            {{
              replace
                ? tr('重传不占新谱次数')
                : tr('今日还可上传') + ' ' + snapshot.quota.remaining + ' ' + tr('首')
            }}
            {{ tr('· 队列中') }} {{ snapshot.queueCount }} {{ tr('首') }}
          </p>
          <template v-if="job">
            <p v-if="job.status !== 'done' && job.stage && tr(job.stage) !== state" role="status">
              {{ tr(job.stage) }}
            </p>
            <p v-if="job.error" role="alert">{{ tr(job.error) }}</p>
            <a
              v-if="job.status === 'done' && job.chartId"
              :href="
                router.resolve(
                  job.committedRevision
                    ? {
                        path: '/chart-history',
                        query: { id: job.chartId, revision: job.committedRevision },
                      }
                    : (job.eventSealed ? '/my-chart?id=' : '/chart?id=') + job.chartId,
                ).href
              "
              target="_blank"
              rel="noopener"
              >{{ job.committedRevision ? tr('查看本次版本差异') : tr('查看谱面') }}</a
            >
            <a
              v-else
              :href="router.resolve(target ? '/replace-chart?id=' + target.id : '/upload').href"
              target="_blank"
              rel="noopener"
              >{{ tr('查看上传任务') }}</a
            >
          </template>
          <p v-else-if="quotaBlocked" role="alert">
            {{ tr('今日上传次数已用完，仍可以保存本地 ZIP。') }}
          </p>
          <TurnstileChallenge
            v-else-if="!resuming && !stale"
            :key="sessionKey"
            ref="challenge"
            :site-key="snapshot.turnstile.siteKey"
            action="upload"
            v-on="{ token: onToken }"
          />
          <p v-if="upload.note.value && !job">{{ upload.note.value }}</p>
        </template>
        <div v-else class="release-account">
          {{ pending ? tr('正在获取发布权限…') : tr('获取上传配置失败')
          }}<button :disabled="pending" @click="refresh">{{ tr('刷新') }}</button>
        </div>
      </template>

      <div
        v-if="packing || busy || job?.status === 'uploading'"
        class="release-progress"
        role="status"
      >
        <progress :value="packing ? progress : percentage" max="100"></progress>
        <span
          >{{ packing ? tr('打包') : phase === 'finishing' ? tr('确认入队') : tr('上传') }}
          {{ Math.round(packing ? progress : percentage) }}%</span
        >
      </div>
      <p v-if="!job && stale" role="alert">
        {{ tr('原谱面已更新，请重新打开最新作品并合并你的改动，或另存为新谱。') }}
      </p>
      <p v-if="problem || ((packet || targetId) && error)" role="alert">
        {{ problem || error }}
      </p>
      <p v-else-if="message" role="status">{{ message }}</p>
      <footer v-if="!chooseTarget && (!replace || loggedIn)">
        <template v-if="packing">
          <button @click="controller?.abort()">{{ tr('取消打包') }}</button>
        </template>
        <template v-else-if="!packet">
          <button :disabled="!encodable" @click="prepare(true)">
            <Icon name="download" /> {{ tr('导出 ZIP') }}
          </button>
          <button class="release-primary" :disabled="!encodable || stale" @click="prepare(false)">
            {{ tr('下一步') }} <Icon name="forward" />
          </button>
        </template>
        <template v-else>
          <button v-if="!locked && !job" @click="back">
            <Icon name="back" />{{ tr('上一步') }}
          </button>
          <button v-if="!busy" @click="save(packet.file, packet.file.name)">
            <Icon name="download" />{{ tr('导出 ZIP') }}
          </button>
          <button
            v-if="job?.canCancel"
            :disabled="upload.cancelling.value"
            @click="upload.mutate('cancel', job)"
          >
            {{ tr('撤销上传') }}
          </button>
          <button v-if="job?.canRetry" :disabled="busy" @click="upload.mutate('retry', job)">
            {{ tr('重试处理') }}
          </button>
          <button
            v-if="job && job.status !== 'uploading'"
            class="release-primary"
            :disabled="busy"
            @click="close"
          >
            {{ tr('返回编辑器') }}
          </button>
          <button
            v-else-if="loggedIn"
            class="release-primary"
            :disabled="!ready || timing?.blocked || eventBlocked"
            @click="send"
          >
            {{
              busy
                ? tr('提交中…')
                : resuming
                  ? tr('继续此任务')
                  : replace
                    ? tr('确认重传')
                    : selectedEvent
                      ? tr('上传并报名')
                      : tr('确认发布')
            }}
            <Icon name="cloud" />
          </button>
        </template>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.ai-publish {
  margin: 0.75rem 0;
  display: grid;
  gap: 0.55rem;
  border: 1px solid #9082cb63;
  border-radius: 0.7rem;
  padding: 0.8rem;
}
.ai-publish label {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 0.52rem;
  color: inherit;
  cursor: pointer;
}
.ai-publish label input[type='checkbox'] {
  width: 1.12rem;
  height: 1.12rem;
  min-height: 0;
  flex: none;
  margin: 0;
  accent-color: #ac96ff;
}
.ai-publish small {
  color: #c0c3d5;
  line-height: 1.45;
}
</style>
