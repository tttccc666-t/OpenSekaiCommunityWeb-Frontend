<script setup lang="ts">
import { recordUsage, type BatchKey } from '../../../lib/toolUsage';
import { locale, tr } from '../../../i18n';

import './editor.css';
import type { Analysis } from '../../rating/contract';
import { handHints } from './handHints';
import PredictionDock from './PredictionDock.vue';
import {
  computed,
  defineAsyncComponent,
  h,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch,
} from 'vue';
import { useRoute, onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router';
import { takeTimingFile } from '../../timing-check/handoff';
import { timecode } from '../analysis';
import { decodeMedia } from '../audioFiller';
import { save } from '../downloads';
import { blankChart, gridClock, meterGrid } from '../engine/timing';
import { useTransport } from '../useTransport';
import sourceUrl from 'virtual:frontend-source';
import PresetPanel from './PresetPanel.vue';
import OpenCommunity from './OpenCommunity.vue';
import TimingDialog from './TimingDialog.vue';
import { useAccount } from '../../account/useAccount';
import type { SourceVersion } from './remote';
import PublishDialog from './PublishDialog.vue';
import { createRevisionEdits, readPackage, syncDetails, type Release } from './community';
import { stepTick } from './previewScore';

import PreviewMenu from './PreviewMenu.vue';
import PreviewSettings from './PreviewSettings.vue';
import { inspectScore, quantize, nudge, type Finding } from './assist';
import { useDrafts, loadDraft, type Draft } from './useDrafts';
import { soundIndex, selectionRange, editHit, sustainIndex, type HitCue } from './audition';
import type { Point } from './model';
import EventDialog from './EventDialog.vue';
import BatchTools from './BatchTools.vue';
import type { Automation, NotePlan, Tab } from './batch';
import { asEditorChart, joinHolds, splitHold, type Note, type Tool, type EventTool } from './model';
import {
  emptyProject,
  formats,
  openChart,
  serialize,
  waveform,
  type Format,
  type Project,
} from './project';
import { divisions, useEditorOptions } from './preferences';
import { useDocument } from './useDocument';
import type { Invitation } from './live/invitation';
import { useCollaboration } from './live/useCollaboration';
import LiveToasts from './live/LiveToasts.vue';
import LiveToggle from './live/LiveToggle.vue';
import LivePanel from './live/LivePanel.vue';
import WatchStage from './live/WatchStage.vue';
import FollowStrip from './live/FollowStrip.vue';
import ReplayStrip from './live/ReplayStrip.vue';
import type { LocalState } from './live/studioJobs';
import { snapped } from './roll';
import RollCanvas from './RollCanvas.vue';
import SplitHandle from './SplitHandle.vue';
import SekaiControls from './SekaiControls.vue';
import { stampFor, reverseTime, type Stamp } from './sekai';
import Inspector from './Inspector.vue';
import Icon from './EditorIcon.vue';
import TimelineMenu, { type TimelineTarget } from './TimelineMenu.vue';
import TimelineToolIcon from './TimelineToolIcon.vue';
import Stepper from './Stepper.vue';

const props = defineProps<{ initial?: Project; sourceId?: number; invitation?: Invitation }>();
const emit = defineEmits<{ close: []; transfer: [project: Project] }>();
const route = useRoute();
const shell = ref<HTMLDialogElement>(),
  scorePicker = ref<HTMLInputElement>(),
  timingPicker = ref<HTMLInputElement>(),
  musicPicker = ref<HTMLInputElement>();
const audioTypes = 'audio/*,.flac,.wav,.ogg,.mp3,.m4a,.opus';
const timingOpen = ref(false);
const AnalysisDialog = defineAsyncComponent(() => import('./AnalysisDialog.vue'));
const ratingOpen = ref(false),
  ratingMounted = ref(false);
const prediction = shallowRef<Analysis>();
const showHands = ref(true);
const markers = computed(() => (prediction.value ? handHints(prediction.value) : undefined));
const hints = computed(() => (showHands.value ? markers.value : undefined));
function openAnalysis() {
  pause();
  notice.value = '';
  inspectorOpen.value = false;
  ratingMounted.value = ratingOpen.value = true;
}
function jumpRating(position: number) {
  ratingOpen.value = false;
  preview.value = false;
  locate(position);
}
const inspectorOpen = ref(false),
  exportOpen = ref(false),
  busy = ref(''),
  notice = ref('');
let timer = 0;
function report(e: unknown) {
  notice.value = e instanceof Error ? tr(e.message) : String(e);
  window.clearTimeout(timer);
  timer = window.setTimeout(() => (notice.value = ''), 4000);
}
const libraryId = ref(props.sourceId),
  library = ref(!!props.sourceId),
  origin = shallowRef<SourceVersion>();
const account = useAccount();
const publishing = ref(false),
  sending = ref(false);
function showLibrary() {
  pause();
  inspectorOpen.value = false;
  libraryId.value = undefined;
  library.value = true;
}
function importOwned(file: File, version: SourceVersion) {
  library.value = false;
  void load(file, true, version);
}
const release = shallowRef<Release>();
const revisionEdits = createRevisionEdits();
watch(() => account.session.value?.user?.id, revisionEdits.clear, { flush: 'sync' });
function publish() {
  if (live.viewing.value) return;
  if (live.active.value && (!live.online.value || live.pending.value))
    return report(tr('请等待协作同步完成后再发布。'));
  publishCopy.value = chart.value;
  pause();
  exportOpen.value = inspectorOpen.value = false;
  notice.value = '';
  publishing.value = true;
}
const start = props.initial ?? emptyProject();
function initialChart() {
  try {
    return asEditorChart(start.chart);
  } catch (e) {
    report(tr('踩音工程无法载入，原谱未修改。') + (e instanceof Error ? tr(e.message) : ''));
    return asEditorChart(blankChart());
  }
}
const audio = shallowRef(start.audio),
  name = ref(start.name);
const {
  chart,
  ids,
  selected,
  saved,
  dirty,
  past,
  future,
  history,
  receive,
  replace,
  properties,
  edit,
  modify,
  mirror,
  remove,
  clips,
  copy,
  paste,
  duplicate,
  insert,
} = useDocument(initialChart(), report);
// Local and remote edits both replace the immutable chart. Do not show
// outdated suggestions, even during a document switch or async import.
watch(
  chart,
  () => {
    prediction.value = undefined;
  },
  { flush: 'sync' },
);
const tools = {
  get select() {
    return tr('选择');
  },
  get tap() {
    return tr('单点');
  },
  get hold() {
    return tr('长按');
  },
  get step() {
    return tr('中继');
  },
  get flick() {
    return tr('滑键');
  },
  get critical() {
    return tr('金键');
  },
  get trace() {
    return tr('描点');
  },
  get guide() {
    return tr('引导');
  },
  bpm: 'BPM',
  get meter() {
    return tr('拍号');
  },
  get speed() {
    return tr('流速');
  },
  get volume() {
    return tr('音量');
  },
  get erase() {
    return tr('橡皮');
  },
} as const;
const webKeys = {
  select: 'V',
  tap: '1',
  hold: '2',
  step: '5',
  flick: '3',
  critical: '6',
  trace: '4',
  guide: '7',
  bpm: 'B',
  meter: 'T',
  speed: 'H',
  volume: 'U',
  erase: 'E',
};
const nativeKeys = {
  ...webKeys,
  select: '1',
  tap: '2',
  hold: '3',
  step: '4',
  flick: '5',
  trace: '7',
  guide: 'G',
  bpm: '8',
  meter: '9',
  speed: '0',
};
const nativeLayout = ref(true);
try {
  nativeLayout.value = localStorage.getItem('ojsk.editor.bindings') !== 'web';
} catch {
  /* optional */
}
const shortcuts = computed(() => (nativeLayout.value ? nativeKeys : webKeys));
function switchLayout() {
  nativeLayout.value = !nativeLayout.value;
  try {
    localStorage.setItem('ojsk.editor.bindings', nativeLayout.value ? 'desktop' : 'web');
  } catch {
    /* session only */
  }
  report(
    nativeLayout.value
      ? tr('桌面键位 · 1 选择，2 单点，3 长按')
      : tr('网页键位 · V 选择，1 单点，2 长按'),
  );
}
const eventEdit = shallowRef<{ kind: EventTool; tick: number } | null>(null);
function openEvent(kind: EventTool, at: number) {
  pause();
  eventEdit.value = { kind, tick: at };
}
const tool = ref<Tool>('tap');
const stamp = shallowRef<Stamp | undefined>(stampFor('tap'));
const locked = ref(false);
const {
  layout,
  auditionEdits,
  width,
  snap,
  zoom,
  previewWidth,
  fall,
  skin,
  simultaneous,
  effects,
  simpleEffects,
  rewindOnPause,
  mirrorPreview,
  laneOpacity,
  laneCover,
  showCombo,
  showPerfect,
  showScore,
  showLife,
  holdAnimation,
  flickAnimation,
  brightness,
  holdAlpha,
  guideAlpha,
  previewControls,
  showHud,
  hideWave,
  showCover,
  musicVolume,
  effectsVolume,
  restoreOptions,
} = useEditorOptions();
const step = computed(() => 1920 / snap.value);
const clock = computed(() => gridClock(chart.value.bpms, chart.value.metadata.offset_ms));
const bars = computed(() => meterGrid(chart.value.meters));
const cues = computed(() => soundIndex(chart.value));
const sustain = computed(() => sustainIndex(chart.value));
const looped = ref(false),
  startAt = ref(0);
// Provide Web Audio with a clock, not a synthetic buffer the size of the
// score. File import, waveform, export and publishing still need actual audio.
const scoreLength = computed(() => {
  const last = chart.value.notes.reduce(
    (max, n) => Math.max(max, n.type === 'hold' ? n.end.tick : n.tick),
    0,
  );
  if (!chart.value.notes.length) return 0;
  return Math.max(0.5, clock.value.seconds(last + 480));
});
let playOrigin = 0;
function fromPosition() {
  if (!duration.value) {
    musicPicker.value?.click();
    return;
  }
  if (!Number.isFinite(startAt.value) || startAt.value < 0 || startAt.value >= duration.value) {
    report(tr('请选择时间轴范围内的试听起点。'));
    return;
  }
  pause();
  playOrigin = startAt.value;
  seek(playOrigin);
  preview.value = true;
  inspectorOpen.value = false;
  void play();
}
function repeatSelection() {
  if (looped.value) {
    pause();
    return;
  }
  const segment = selectionRange(chart.value, selected.value, duration.value);
  if (!segment) {
    report(tr('请先选择时间轴范围内的音符。'));
    return;
  }
  inspectorOpen.value = false;
  playOrigin = segment.start;
  void play(segment).then(() => {
    looped.value = playing.value;
  });
}
const {
  cursor,
  playing,
  metro,
  speed,
  playError,
  duration,
  pause,
  play,
  seek,
  reset,
  auditionHit,
} = useTransport(
  audio,
  ref(0),
  clock,
  ref(false),
  computed(() => chart.value.meters),
  { music: musicVolume, effects: effectsVolume, skin, cues, sustain, scoreLength },
);
const strike = shallowRef<HitCue>();
function rollEdit(notes: Note[], selection: string[], note?: Note, point?: Point) {
  if (!edit(notes, note && editing.value ? [] : selection) || !note || !point) return;
  const hit = editHit(chart.value, note, point);
  if (!hit) return;
  strike.value = hit;
  if (auditionEdits.value) void auditionHit(hit);
}
watch(
  playing,
  (v) => {
    if (!v) looped.value = false;
  },
  { flush: 'sync' },
);
watch(audio, () => (startAt.value = 0));
const tick = ref(0);
const {
  rows: draftRows,
  state: draftState,
  discard,
  schedule,
  flush,
  fresh,
} = useDrafts(chart, name, release, tick);
const draftsOpen = ref(false);
const restoredName = ref('');
const publishCopy = shallowRef(chart.value);
function studioState(): LocalState {
  return {
    chart: chart.value,
    ids: ids.value,
    snap: snap.value,
    playhead: Math.round(position.value),
    audio: audio.value,
    csrf: account.session.value?.csrf,
    release: release.value,
    replacing: !!origin.value,
    following: !!following.value,
    showRating: (data) => {
      prediction.value = data;
    },
    review: () => {
      if (
        (blocked.value && !liveOpen.value) ||
        busy.value ||
        sending.value ||
        publishing.value ||
        live.pending.value ||
        !live.online.value ||
        !live.host.value
      )
        return false;
      if (!window.confirm(tr('AI 请求打开发布草稿，供你检查。不会自动上传或发布。'))) return false;
      liveOpen.value = false;
      live.replay.skip();
      publish();
      return true;
    },
  };
}
const live = useCollaboration({
  studio: studioState,
  instant: () => playing.value || preview.value,
  chart,
  origin,
  report,
  receive,
  adopt(next) {
    pause();
    fresh();
    revisionEdits.clear();
    if (!origin.value) release.value = undefined;
    replace(next);
    schedule();
  },
});
const { open: liveOpen, online: liveOnline, following, camera } = live;
const watchedChart = live.watchedChart;
const watchTick = ref(0);
const liveBars = computed(() =>
  watchedChart.value ? meterGrid(watchedChart.value.meters) : bars.value,
);
watch(live.viewing, (value) => {
  watchTick.value = 0;
  if (value) pause();
});
function seekRoom(at: number) {
  if (!watchedChart.value) return locate(at);
  live.follow('');
  watchTick.value = Math.max(0, Math.round(at));
}
// Following is a temporary projection, not a seek in the local audio,
// a change to the saved zoom or an edit to the shared chart.
const visibleTick = computed(
  () => camera.value?.tick ?? (watchedChart.value ? watchTick.value : tick.value),
);
watch(
  () => following.value?.id,
  (peer) => {
    if (!peer) return;
    pause();
    inspectorOpen.value = false;
    if (preview.value) showWorkspace('timeline');
  },
);
function onRollInteraction(e: PointerEvent) {
  if (!(e.target instanceof Element && e.target.closest('.replay-strip,.follow-strip')))
    live.replay.skip();
}
function takeOver() {
  live.replay.skip();
  if (camera.value) locate(camera.value.tick);
}
const roomInvite = ref<Invitation>();
watch(
  () => props.invitation,
  (invitation) => {
    if (!invitation || live.active.value) return;
    roomInvite.value = invitation;
    if (invitation.kind !== 'chart') liveOpen.value = true;
  },
  { immediate: true },
);
watch(liveOnline, (v) => {
  if (v) roomInvite.value = undefined;
});
watch(liveOpen, (open) => {
  if (open) {
    inspectorOpen.value = false;
    menu.value = '';
  } else
    void nextTick(() =>
      shell.value?.querySelector<HTMLElement>('.collab-toggle')?.focus({ preventScroll: true }),
    );
});
function saveDetails(settings: Release) {
  release.value = settings;
  schedule();
}
watch(
  () => chart.value.metadata,
  (next, prev) => {
    if (release.value) release.value = syncDetails(release.value, prev, next);
  },
  { flush: 'sync' },
);
function newDoc(next: ReturnType<typeof asEditorChart>) {
  ratingMounted.value = ratingOpen.value = false;
  live.leave();
  fresh();
  revisionEdits.clear();
  origin.value = undefined;
  release.value = undefined;
  restoredName.value = '';
  replace(next);
}
function restoreDraft(draft: Draft) {
  if (!confirmReplace()) return;
  try {
    const value = loadDraft(draft);
    reset();
    newDoc(value.chart);
    release.value = value.release;
    name.value = '';
    restoredName.value = value.name;
    audio.value = null;
    draftsOpen.value = preview.value = inspectorOpen.value = false;
    locate(value.position);
    report(tr('已恢复谱面草稿，请重新选择音频和封面。'));
  } catch (e) {
    report(e);
  }
}
watch(
  chart,
  () => {
    if (dirty.value || draftState.value) schedule();
  },
  { flush: 'post' },
);
function showDrafts() {
  pause();
  flush();
  draftsOpen.value = true;
}
const position = computed(() => snapped(bars.value, tick.value, step.value));
const wave = computed(() => waveform(audio.value));
const title = computed(() => chart.value.metadata.title || '未命名');
const controller = new AbortController();
function sync() {
  tick.value = Math.max(0, clock.value.tick(cursor.value));
}
function locate(t: number) {
  live.follow('');
  pause();
  const target = Math.max(0, Math.round(t));
  seek(clock.value.seconds(target));
  // Let the playhead move beyond the audio end, including in silent projects.
  tick.value = target;
}
// An edit cursor may legitimately be past the end of a short recording.
const previewTime = computed(() => {
  if (camera.value) return clock.value.seconds(camera.value.tick);
  const mark = clock.value.seconds(tick.value);
  return duration.value &&
    (playing.value || tick.value === 0 || Math.abs(mark - cursor.value) < 1e-6)
    ? cursor.value
    : mark;
});
function nudgePreview(direction: number, grid: boolean) {
  const target = grid
    ? stepTick(bars.value, tick.value, step.value, direction)
    : Math.round(tick.value) + direction;
  locate(target);
}
function scrub(time: number) {
  seek(time);
  sync();
}
function toggle() {
  if (playing.value) {
    pause();
    if (rewindOnPause.value) scrub(playOrigin);
  } else if (duration.value) {
    playOrigin = cursor.value >= duration.value ? 0 : cursor.value;
    void play();
  } else musicPicker.value?.click();
}
watch(cursor, sync, { flush: 'sync' });
watch(
  () => [chart.value.bpms, chart.value.metadata.offset_ms] as const,
  (_, prev) => {
    if (prev[0] !== chart.value.bpms || prev[1] !== chart.value.metadata.offset_ms) {
      pause();
      if (audio.value) sync();
      else locate(tick.value);
    }
  },
);
watch(playError, (v) => {
  if (v) report(v);
});

const wideLayout = window.matchMedia('(min-width: 820px)');
const mobileLayout = window.matchMedia(
  '(max-width: 820px), (max-width: 1024px) and (max-height: 540px), (pointer: coarse) and (max-width: 1366px)',
);
const mobileDevice = ref(mobileLayout.matches);
const sekai = computed(() =>
  layout.value === 'auto' ? mobileDevice.value : layout.value === 'sekai',
);
const editing = computed(() => sekai.value && !preview.value);
watch(locked, (active) => {
  if (active) ids.value = [];
});
const playRange = computed(() =>
  Math.max(1920 * 8, clock.value.tick(Math.max(duration.value, scoreLength.value)) + 1920),
);
const meter = computed(() => bars.value.atTick(visibleTick.value));
const canSplit = ref(wideLayout.matches);
const sideBySide = ref(false);
function measureLayout() {
  canSplit.value = wideLayout.matches;
  mobileDevice.value = mobileLayout.matches;
}
function showWorkspace(mode: 'timeline' | 'preview' | 'split') {
  sideBySide.value = mode === 'split';
  preview.value = mode === 'preview';
  previewSettings.value = false;
  if (mode === 'split') inspectorOpen.value = false;
}
function exitFocus() {
  previewMenu.value = undefined;
  previewSettings.value = false;
  focusPreview.value = false;
  if (sideBySide.value || sekai.value) preview.value = false;
}
const focusPreview = ref(false);
const previewSettings = ref(false);
const previewTrigger = ref<HTMLButtonElement>();
const previewMenu = ref<{ x: number; y: number }>();
function contextPreview(e: MouseEvent) {
  if (!focusPreview.value) {
    previewSettings.value = true;
    return;
  }
  previewSettings.value = false;
  previewMenu.value = { x: e.clientX, y: e.clientY };
}
function closePreviewMenu() {
  previewMenu.value = undefined;
  shell.value?.querySelector<HTMLElement>('.pulse-document')?.focus({ preventScroll: true });
}
const previewMenuItems = computed(() => {
  function toggleItem(label: string, option: typeof showLife, hud = false) {
    const checked = option.value && (!hud || showHud.value);
    return {
      label,
      checked,
      action() {
        if (hud) showHud.value = true;
        option.value = !checked;
      },
    };
  }
  return [
    {
      get label() {
        return tr('全屏预览');
      },
      shortcut: nativeLayout.value ? 'F5' : 'F',
      checked: focusPreview.value,
      action: exitFocus,
    },
    toggleItem(tr('绘制预览工具栏'), previewControls),
    ...(markers.value?.size ? [toggleItem(tr('双色手序'), showHands)] : []),
    toggleItem(tr('绘制分数条'), showScore, true),
    toggleItem(tr('绘制 Life'), showLife, true),
    toggleItem(tr('绘制 Combo'), showCombo, true),
    toggleItem(tr('绘制 Perfect 判定'), showPerfect, true),
    toggleItem(tr('返回上一个拍点'), rewindOnPause),
  ];
});
function closePreviewSettings() {
  previewSettings.value = false;
  (focusPreview.value
    ? shell.value?.querySelector<HTMLElement>('.pulse-document')
    : previewTrigger.value
  )?.focus({ preventScroll: true });
}
function focusMode() {
  if (focusPreview.value) return exitFocus();
  inspectorOpen.value = false;
  preview.value = true;
  focusPreview.value = true;
  void nextTick(() =>
    shell.value
      ?.querySelector<HTMLButtonElement>('.pulse-document')
      ?.focus({ preventScroll: true }),
  );
}
const preview = ref(false),
  options = ref('options');
const paired = computed(() => !sekai.value && canSplit.value && sideBySide.value && !preview.value);
const showPreview = computed(() => preview.value || paired.value);
// A full-screen player has no roll canvas. Keep sharing its playhead on
// a virtual timeline rather than leaving peers at a stale beat.
watch([playing, preview], ([running, full]) => {
  if (running || full) live.replay.skip();
});
watch([preview, liveOnline, tick, zoom], ([full, online, at, scale]) => {
  if (!full || !online) return;
  const span = ((sekai.value ? 6000 : 7680) * 100) / scale;
  const first = sekai.value ? at - span * 0.2 : Math.max(0, at - span * 0.14);
  live.presence.camera({ tick: at, first, span });
});
// Editing a score does not need to download the WebGL stage. Even if the
// connection drops, a touch user must be able to leave full-screen preview.
const previewFallback = (message: string) => ({
  render: () =>
    h('div', { class: 'pulse-preview pulse-preview-status' }, [
      h('p', { role: 'status' }, message),
      h(
        'button',
        { class: 'pulse-primary', onClick: () => showWorkspace('timeline') },
        tr('返回编辑'),
      ),
    ]),
});
const PlayPreview = defineAsyncComponent({
  loader: () => import('./PlayPreview.vue'),
  loadingComponent: previewFallback(tr('正在载入预览…')),
  errorComponent: previewFallback(tr('暂时无法载入预览，请检查网络。当前编辑内容仍保留。')),
  timeout: 20000,
});
watch(preview, (on) => {
  previewSettings.value = false;
  if (!on) focusPreview.value = false;
  else notice.value = '';
});
const menu = ref(''),
  help = ref(false);
const presets = ref<InstanceType<typeof PresetPanel>>();
const findings = computed(() => inspectScore(chart.value, audio.value?.duration));
// The desktop inspector has two panes. Touch uses one full-height pane at a
// time; never leave the desktop's lower pane empty after a device rotation.
watch(sekai, (active) => {
  if (!active && options.value === 'chart') options.value = 'options';
});
function inspectTouch() {
  notice.value = '';
  options.value = 'chart';
  inspectorOpen.value = true;
}
function check() {
  notice.value = '';
  options.value = 'issues';
  inspectorOpen.value = true;
}
function jumpIssue(issue: Finding) {
  ids.value = issue.ids;
  preview.value = false;
  locate(issue.tick);
  inspectorOpen.value = false;
}
let lastFinding: Finding | undefined;
function nextIssue() {
  const rows = findings.value;
  if (!rows.length) {
    report(
      chart.value.notes.length ? tr('未发现重叠、三键同押或时间越界。') : tr('请先放置音符。'),
    );
    return;
  }
  const last = lastFinding?.tick === tick.value ? rows.indexOf(lastFinding) : -1;
  const next = last < 0 ? rows.findIndex((f) => f.tick >= tick.value) : last + 1;
  const i = next < 0 || next >= rows.length ? 0 : next;
  lastFinding = rows[i];
  jumpIssue(rows[i]);
  report(`${i + 1}/${rows.length} · ${rows[i].message}`);
}
function adjust(kind: 'quantize' | 'move', dt = 0, dl = 0) {
  try {
    const original = selected.value.length
      ? selected.value
      : kind === 'quantize'
        ? chart.value.notes
        : [];
    if (!original.length) {
      report(tr('请先选择音符。'));
      return;
    }
    if (
      kind === 'quantize' &&
      !selected.value.length &&
      !window.confirm(tr('未选中音符，按 1/') + snap.value + ' ' + tr('网格量化全谱？可以撤销。'))
    )
      return;
    const updated =
      kind === 'quantize' ? quantize(original, chart.value, step.value) : nudge(original, dt, dl);
    const byId = new Map(updated.map((n) => [n.id, n]));
    edit(
      chart.value.notes.map((n) => byId.get(n.id) ?? n),
      ids.value,
    );
  } catch (e) {
    report(e);
  }
}
function makePreset() {
  if (!selected.value.length) {
    report(tr('请先选择一组音符。'));
    return;
  }
  options.value = 'presets';
  inspectorOpen.value = true;
  void nextTick(() => presets.value?.edit());
}
function applyPreset(notes: Note[]) {
  insert(notes, position.value - notes[0].tick);
  inspectorOpen.value = false;
  preview.value = false;
}
const batch = shallowRef<{
  chart: ReturnType<typeof asEditorChart>;
  selected: Note[];
  tick: number;
  tab: Tab;
  event?: Automation;
}>();
function showBatch(tab?: Tab, at = position.value, event?: Automation) {
  if (editing.value && locked.value) {
    report(tr('请先解锁画布。'));
    return;
  }
  if (following.value) takeOver();
  pause();
  eventEdit.value = null;
  menu.value = '';
  inspectorOpen.value = false;
  notice.value = '';
  const notes = selected.value;
  batch.value = {
    chart: chart.value,
    selected: notes,
    tick: at,
    event,
    tab:
      tab ??
      (notes.length && notes.every((n) => n.type === 'hold')
        ? 'hold'
        : tool.value === 'speed'
          ? 'ramp'
          : 'pattern'),
  };
}
function applyBatch(result: NotePlan | ReturnType<typeof asEditorChart>, action: BatchKey) {
  if (!batch.value || chart.value !== batch.value.chart || (editing.value && locked.value)) return;
  if ('selected' in result) {
    const next = result.selected.map((n) => n.id);
    if (result.selectionOnly) ids.value = next;
    else if (!edit(result.chart.notes, next)) return;
    tool.value = 'select';
    stamp.value = stampFor('select');
    preview.value = false;
  } else if (!properties(result)) return;
  void recordUsage(action);
  batch.value = undefined;
}
function reshape(index?: number) {
  try {
    const first = selected.value[0];
    const output =
      index === undefined
        ? [joinHolds(selected.value)]
        : first?.type === 'hold' && selected.value.length === 1
          ? splitHold(first, index)
          : [];
    if (!output.length) return;
    const drop = new Set(ids.value);
    if (
      edit(
        [...chart.value.notes.filter((n) => !drop.has(n.id)), ...output],
        output.map((n) => n.id),
      )
    )
      void recordUsage(index === undefined ? 'join' : 'split');
  } catch (e) {
    report(e);
  }
}
const contextual = shallowRef<TimelineTarget>();
function showContext(target: TimelineTarget) {
  if (blocked.value || playing.value || (editing.value && locked.value)) return;
  menu.value = '';
  if (target.note && !ids.value.includes(target.note.id)) ids.value = [target.note.id];
  contextual.value = target;
}
function closeContext() {
  contextual.value = undefined;
  shell.value?.querySelector<HTMLElement>('.pulse-document')?.focus({ preventScroll: true });
}
// A peer can replace the target or reorder steps while this menu is open.
watch(
  [chart, playing, preview, locked, sekai],
  () => {
    if (contextual.value) closeContext();
  },
  { flush: 'sync' },
);
function removeStep(index: number) {
  const hit = contextual.value?.note;
  if (hit?.type !== 'hold' || hit !== selected.value[0] || !hit.steps[index]) return;
  modify((n) => (n === hit ? { ...hit, steps: hit.steps.filter((_, i) => i !== index) } : n));
}
function cut() {
  copy();
  remove();
}
function selectAll() {
  ids.value = chart.value.notes.map((n) => n.id);
}
function saveProject() {
  download('pjsk.json');
}
function menus() {
  return {
    文件: [
      ['新建', clear],
      ['打开我的作品', showLibrary],
      ['导入谱面', () => scorePicker.value?.click()],
      ['导入音频', () => musicPicker.value?.click()],
      ['最近草稿', showDrafts],
      ['保存工程', saveProject, 'Ctrl+S'],
      ['发布 / 重传', publish],
      ['导出…', () => (exportOpen.value = true)],
      ['返回制谱工具', () => emit('close')],
    ],
    编辑: [
      ['撤销', () => history(), 'Ctrl+Z'],
      ['重做', () => history(true), 'Ctrl+Y'],
      ['自动踩音', showTiming],
      ['剪切', cut, 'Ctrl+X'],
      ['复制', copy, 'Ctrl+C'],
      ['粘贴到播放线', () => paste(position.value), 'Ctrl+V'],
      ['镜像粘贴', () => paste(position.value, true), 'Ctrl+Shift+V'],
      ['全选', selectAll, 'Ctrl+A'],
      ['镜像', mirror, 'M'],
      ['量化…', () => adjust('quantize'), 'Q'],
      ['制谱工具箱', () => showBatch(), 'K'],
      ['连接所选长按', () => reshape()],
      ['检查谱面', check],
      ['难度分析', openAnalysis],
      ['删除', remove, 'Del'],
    ],
    视图: [
      ['音符时间轴', () => showWorkspace('timeline')],
      ['谱面预览', () => showWorkspace('preview')],
      [
        '从播放线预览',
        () => {
          startAt.value = cursor.value;
          fromPosition();
        },
      ],
      ['循环选区', repeatSelection, 'L'],
      ['专注预览', focusMode, 'F'],
      [
        '按键与预览设置',
        () => {
          inspectorOpen.value = false;
          previewSettings.value = true;
        },
      ],
      ['切换桌面 / 网页键位', switchLayout],
      ['显示 / 隐藏波形', () => (hideWave.value = !hideWave.value)],
      [
        '恢复编辑偏好默认值',
        () => {
          restoreOptions();
          report(tr('已恢复吸附、宽度、缩放、预览和音量设置。'));
        },
      ],
      [
        '试听设置',
        () => {
          options.value = 'audio';
          inspectorOpen.value = true;
        },
      ],
      ['放大', () => (zoom.value = Math.min(500, zoom.value + 25))],
      ['缩小', () => (zoom.value = Math.max(50, zoom.value - 25))],
    ],
    预设: [
      ['从选中音符创建', makePreset],
      [
        '查看预设',
        () => {
          options.value = 'presets';
          inspectorOpen.value = true;
        },
      ],
    ],
    帮助: [['使用说明与快捷键', () => (help.value = true)]],
  } satisfies Record<string, [string, () => void, string?][]>;
}
const items: Record<string, [string, () => void, string?][]> = menus();
const desktopMenus: typeof items = {
  ...items,
  视图: [
    ['OpenSekai 触控制谱', () => changeLayout('sekai')],
    ['MikuMikuWorld 桌面制谱', () => changeLayout('mmw')],
    ['根据设备自动布局', () => changeLayout('auto')],
    ...items.视图,
  ],
};
function dismiss(e: Event) {
  if (
    camera.value &&
    !(e.target as Element).closest(
      '.live-shade, .collab-toggle, .follow-strip, .replay-strip, .split-handle, .pulse-roll',
    )
  )
    takeOver();
  previewMenu.value = undefined;
  if (!(e.target as Element)?.closest('.preview-settings, .pulse-preview-trigger'))
    previewSettings.value = false;
  if (!(e.target as Element)?.closest('.pulse-menu')) menu.value = '';
}
function changeLayout(value: typeof layout.value) {
  layout.value = value;
  inspectorOpen.value = false;
  showWorkspace('timeline');
}
function choose(t: Tool, selectedStamp = stampFor(t)) {
  if (editing.value && t !== 'select') ids.value = [];
  stamp.value = selectedStamp;
  tool.value = t;
  preview.value = false;
}

function confirmReplace() {
  if (sending.value) return window.confirm(tr('正在打包或上传，离开会中断传输，确定离开？'));
  if (live.pending.value) return window.confirm(tr('协作改动还未同步，确定离开当前工程？'));
  return !dirty.value || window.confirm(tr('当前谱面尚未保存为工程，确定放弃修改？'));
}
function clear() {
  if (!confirmReplace()) return;
  preview.value = false;
  inspectorOpen.value = false;
  options.value = 'options';
  reset();
  newDoc(asEditorChart(blankChart()));
  audio.value = null;
  name.value = '';
  tick.value = 0;
}
function download(format: Format) {
  try {
    const filename = title.value.replace(/[\\/:*?"<>|]/g, '_').slice(0, 120);
    save(serialize(chart.value, format), filename + '.' + format);
    void recordUsage(`export-${format}`);
    if (format === 'pjsk.json') saved.value = chart.value;
    exportOpen.value = false;
    report(tr('已生成') + ' ' + filename + '.' + format + tr('，音频需单独保留。'));
  } catch (e) {
    report(e);
  }
}
function transfer() {
  if (!audio.value) return;
  if (props.initial && !window.confirm(tr('用当前音频和谱面替换踩音工作区？'))) return;
  saved.value = chart.value;
  emit('transfer', { chart: chart.value, audio: audio.value, name: name.value });
}

function showTiming() {
  pause();
  if (!audio.value) {
    timingPicker.value?.click();
    return;
  }
  inspectorOpen.value = false;
  notice.value = '';
  timingOpen.value = true;
}
function applyTiming(next: ReturnType<typeof asEditorChart>) {
  timingOpen.value = false;
  if (properties(next)) report(tr('已应用踩音结果，可撤销。'));
}

async function load(file: File, score: boolean, version?: SourceVersion) {
  if (busy.value) return;
  if (score && !confirmReplace()) return;
  pause();
  const resume = !score && (restoredName.value || live.active.value) ? tick.value : undefined;
  busy.value = score ? tr('正在读取谱面…') : tr('正在解码音频…');
  try {
    if (score && /\.zip$/i.test(file.name)) {
      const bundle = await readPackage(file, controller.signal, version?.fields);
      const sound = await decodeMedia(bundle.audio, controller.signal, (p) => {
        busy.value = tr('解码音频') + ' ' + Math.round(p * 100) + '%';
      });
      controller.signal.throwIfAborted();
      if (version && account.session.value?.user?.id !== version.viewer)
        throw Error(tr('账号已切换，请重新打开作品。'));
      newDoc(bundle.chart);
      origin.value = version;
      release.value = bundle.details;
      audio.value = sound;
      name.value = bundle.audio.name;
      preview.value = inspectorOpen.value = false;
      if (version && roomInvite.value?.kind === 'chart' && version.chartId === props.sourceId) {
        liveOpen.value = true;
        live.start(false, '', false, roomInvite.value.value);
      } else roomInvite.value = undefined;
    } else if (score) {
      const next = await openChart(file);
      controller.signal.throwIfAborted();
      newDoc(next);
      preview.value = false;
      inspectorOpen.value = false;
    } else {
      const track = await decodeMedia(file, controller.signal, (p) => {
        busy.value = tr('解码音频') + ' ' + Math.round(p * 100) + '%';
      });
      controller.signal.throwIfAborted();
      if (!live.active.value && !chart.value.metadata.title) {
        const named = {
          ...chart.value,
          metadata: { ...chart.value.metadata, title: file.name.replace(/\.[^.]+$/, '') },
        };
        // Name a pristine document without discarding edits from before audio import.
        if (
          !audio.value &&
          !release.value &&
          !restoredName.value &&
          !chart.value.notes.length &&
          !dirty.value &&
          !past.value.length &&
          !future.value.length
        )
          replace(named);
        else properties(named);
      }
      if (release.value && !restoredName.value)
        release.value = {
          ...release.value,
          originalAudio: undefined,
          choice: 'auto',
          previewStartSec: null,
        };
      revisionEdits.forgetAudio();
      audio.value = track;
      name.value = file.name;
      restoredName.value = '';
    }
    reset();
    if (resume !== undefined) locate(resume);
    else sync();
    schedule();
    report(tr('已导入') + ' ' + file.name);
    return true;
  } catch (e) {
    if (!controller.signal.aborted) report(e);
  } finally {
    busy.value = '';
  }
}
async function pick(event: Event, score: boolean, analyze = false) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const loaded = await load(file, score);
  if (loaded && analyze) showTiming();
}
function drop(e: DragEvent) {
  if (liveOpen.value || live.viewing.value) return;
  if (
    ratingOpen.value ||
    timingOpen.value ||
    library.value ||
    draftsOpen.value ||
    publishing.value ||
    eventEdit.value ||
    batch.value ||
    help.value ||
    exportOpen.value
  )
    return;
  const file = e.dataTransfer?.files[0];
  if (file) void load(file, /\.(sus|mmws|unchmmws|json|gz|zip)$/i.test(file.name));
}

function key(e: KeyboardEvent) {
  if (liveOpen.value || contextual.value) return;
  if (live.viewing.value) {
    if (e.key === 'Escape') {
      e.preventDefault();
      live.follow('');
    }
    return;
  }
  if (following.value) {
    if (e.key === 'Escape') {
      e.preventDefault();
      live.follow('');
      return;
    }
    // The room button regains focus on panel close. Its own activation
    // keys still work, but editor shortcuts must use the visible beat.
    if (
      ['Tab', 'Shift', 'Control', 'Meta', 'Alt'].includes(e.key) ||
      e.altKey ||
      e.isComposing ||
      e.defaultPrevented
    )
      return;
    if (['Enter', ' '].includes(e.key) && (e.target as Element).closest('button')) return;
    takeOver();
  }
  if (
    ratingOpen.value ||
    timingOpen.value ||
    library.value ||
    eventEdit.value ||
    batch.value ||
    publishing.value ||
    e.altKey ||
    e.isComposing ||
    e.defaultPrevented
  )
    return;
  if (e.key === 'Escape') {
    e.preventDefault();
    if (previewMenu.value) closePreviewMenu();
    else if (previewSettings.value) closePreviewSettings();
    else if (draftsOpen.value) draftsOpen.value = false;
    else if (menu.value) menu.value = '';
    else if (help.value) help.value = false;
    else if (exportOpen.value) exportOpen.value = false;
    else if (inspectorOpen.value) inspectorOpen.value = false;
    else if (focusPreview.value) exitFocus();
    else ids.value = [];
    return;
  }
  if (
    busy.value ||
    draftsOpen.value ||
    exportOpen.value ||
    help.value ||
    menu.value ||
    (e.target as Element)?.closest('input,select,textarea,[contenteditable]')
  )
    return;
  const k = e.key.toLowerCase();
  const mod = e.ctrlKey || e.metaKey;
  if (!mod && (k === 'f' || (k === 'f5' && nativeLayout.value))) {
    e.preventDefault();
    if (!e.repeat) focusMode();
    return;
  }
  if (!mod && k === 'f1') {
    e.preventDefault();
    help.value = true;
    return;
  }
  // A selection survives switching tabs. Never move invisible notes when
  // stepping through a preview. Split view still edits the visible timeline.
  if (preview.value && !mod && k.startsWith('arrow')) {
    e.preventDefault();
    const grid = k === 'arrowup' || k === 'arrowdown';
    nudgePreview(k === 'arrowup' || k === 'arrowright' ? 1 : -1, grid);
    return;
  }
  if (focusPreview.value) {
    if (!mod && [' ', 'l', 'home'].includes(k)) {
      e.preventDefault();
      if (!e.repeat) {
        if (k === ' ') toggle();
        else if (k === 'home') scrub(0);
        else repeatSelection();
      }
    }
    return;
  }
  const actions: Record<string, () => void> = mod
    ? {
        z: () => history(e.shiftKey),
        y: () => history(true),
        a: selectAll,
        x: cut,
        c: () => {
          if (selected.value.length) {
            copy();
            report(tr('已复制，移动时间线后粘贴。'));
          }
        },
        v: () => paste(position.value, e.shiftKey),
        f: mirror,
        o: () => scorePicker.value?.click(),
        e: () => (exportOpen.value = true),
        d: () => duplicate(step.value),
        s: () => (e.shiftKey ? (exportOpen.value = true) : download('pjsk.json')),
      }
    : {
        ' ': toggle,
        delete: remove,
        backspace: nativeLayout.value
          ? () => {
              pause();
              scrub(0);
            }
          : remove,
        home: () => scrub(0),
        l: repeatSelection,
        q: () => adjust('quantize'),
        k: () => showBatch(),
        arrowleft: () => adjust('move', 0, -1),
        arrowright: () => adjust('move', 0, 1),
        arrowup: () =>
          ids.value.length ? adjust('move', step.value) : locate(position.value + step.value),
        arrowdown: () =>
          ids.value.length ? adjust('move', -step.value) : locate(position.value - step.value),
        m: mirror,
      };
  const choice = (Object.keys(shortcuts.value) as Tool[]).find(
    (t) =>
      shortcuts.value[t].toLowerCase() === k ||
      (nativeLayout.value && !/\d/.test(webKeys[t]) && webKeys[t].toLowerCase() === k),
  );
  if (!mod && choice) choose(choice);
  else if (Object.hasOwn(actions, k)) {
    e.preventDefault();
    if (!e.repeat || k.startsWith('arrow')) actions[k]();
  }
}
// Removing a nested editor can otherwise send keyboard focus to document.body,
// outside the native dialog, until the next mouse click.
watch(
  [
    busy,
    exportOpen,
    help,
    library,
    timingOpen,
    ratingOpen,
    publishing,
    eventEdit,
    batch,
    draftsOpen,
    menu,
    inspectorOpen,
  ],
  () => {
    if (
      busy.value ||
      library.value ||
      ratingOpen.value ||
      timingOpen.value ||
      exportOpen.value ||
      help.value ||
      publishing.value ||
      eventEdit.value ||
      batch.value ||
      draftsOpen.value ||
      menu.value
    )
      return;
    if (!shell.value?.contains(document.activeElement))
      shell.value?.querySelector<HTMLElement>('.pulse-document')?.focus({ preventScroll: true });
  },
  { flush: 'post' },
);
const blocked = computed(
  () =>
    liveOpen.value ||
    !!busy.value ||
    ratingOpen.value ||
    timingOpen.value ||
    exportOpen.value ||
    help.value ||
    publishing.value ||
    !!eventEdit.value ||
    !!batch.value ||
    draftsOpen.value ||
    library.value,
);
function unload(e: BeforeUnloadEvent) {
  if (dirty.value || sending.value || live.pending.value) {
    e.preventDefault();
    e.returnValue = true;
  }
}
onBeforeRouteLeave(confirmReplace);
onBeforeRouteUpdate(
  (to, from) =>
    (to.query.editor === '1' && to.query.chart === from.query.chart) || confirmReplace(),
);
onMounted(() => {
  shell.value?.showModal();
  wideLayout.addEventListener('change', measureLayout);
  mobileLayout.addEventListener('change', measureLayout);
  window.addEventListener('beforeunload', unload);
  const pending = !props.sourceId && !props.invitation && takeTimingFile(route.query.timing);
  if (pending)
    void load(pending, true).then((ok) => {
      if (ok && !controller.signal.aborted) showTiming();
    });
});
onBeforeUnmount(() => {
  wideLayout.removeEventListener('change', measureLayout);
  mobileLayout.removeEventListener('change', measureLayout);
  controller.abort();
  window.clearTimeout(timer);
  window.removeEventListener('beforeunload', unload);
  shell.value?.close();
});
</script>

<template>
  <Teleport to="body">
    <dialog
      class="pulse-editor"
      :class="{
        'preview-focus': !watchedChart && focusPreview,
        'sekai-mode': !watchedChart && editing,
        'sekai-preview': !watchedChart && sekai && preview,
      }"
      ref="shell"
      :aria-label="tr('谱面编辑器')"
      @pointerdown="dismiss"
      @cancel.prevent
      @keydown="key"
      @dragover.prevent
      @drop.prevent="drop"
    >
      <WatchStage
        v-if="watchedChart"
        :inert="liveOpen"
        :live
        :chart="watchedChart"
        :tick="visibleTick"
        :guide-alpha
        :skin
        :snap
        :zoom
        :sekai
        @seek="seekRoom"
        @error="report"
      />
      <template v-else>
        <input
          hidden
          ref="musicPicker"
          type="file"
          :aria-label="tr('编辑器音频')"
          :accept="audioTypes"
          @change="pick($event, false)"
        />
        <input
          hidden
          ref="timingPicker"
          type="file"
          :aria-label="tr('选择自动踩音音频')"
          :accept="audioTypes"
          @change="pick($event, false, true)"
        />
        <input
          hidden
          ref="scorePicker"
          type="file"
          :aria-label="tr('编辑器谱面')"
          accept=".mmws,.unchmmws,.sus,.json,.gz,.zip"
          @change="pick($event, true)"
        />
        <header v-if="!sekai" :inert="blocked">
          <button
            :aria-label="tr('返回制谱工具')"
            :title="tr('返回制谱工具')"
            @click="emit('close')"
          >
            <Icon name="back" />
          </button>
          <i class="pulse-brand" aria-hidden="true"></i>
          <div v-for="(group, label) in desktopMenus" :key="label" class="pulse-menu">
            <button :aria-expanded="menu === label" @click="menu = menu === label ? '' : label">
              {{ tr(label) }}
            </button>
            <div v-if="menu === label">
              <button
                v-for="[text, action, shortcut] in group"
                :key="text"
                @click="
                  menu = '';
                  action();
                "
              >
                {{ tr(text) }}<small>{{ shortcut }}</small>
              </button>
            </div>
          </div>
          <button
            v-if="draftState || draftRows.length"
            class="draft-state"
            :title="tr('查看本地草稿')"
            @click="showDrafts"
          >
            {{ draftState || tr('最近草稿') }}
          </button>
          <h1>
            {{ origin ? '#' + origin.chartId + ' · ' : '' }}{{ title }}{{ dirty ? ' *' : '' }}
            <span>{{ tr('— 谱面编辑器') }}</span>
          </h1>
          <PredictionDock
            v-model="showHands"
            :estimate="prediction?.summary.estimate"
            :available="!!markers?.size"
            @open="openAnalysis"
          />
          <LiveToggle :live />
          <button
            class="pulse-release"
            :aria-label="tr('发布到社区')"
            :title="tr('发布 / 重传 / 导出社区 ZIP')"
            @click="publish"
          >
            <Icon name="cloud" /><span>{{ origin ? tr('重传') : tr('发布') }}</span>
          </button>
        </header>
        <section v-if="!sekai" class="pulse-toolbar" :aria-label="tr('工具栏')" :inert="blocked">
          <button :title="tr('新建空白工程')" :aria-label="tr('新建')" @click="clear">
            <Icon name="new" />
          </button>
          <button
            :title="tr('导入谱面 · ZIP / MMWS / SUS / JSON')"
            :aria-label="tr('导入谱面')"
            @click="scorePicker?.click()"
          >
            <Icon name="folder" />
          </button>
          <button
            :title="tr('保存工程 (Ctrl+S)')"
            :aria-label="tr('保存工程')"
            @click="saveProject"
          >
            <Icon name="save" />
          </button>
          <button :title="tr('导出谱面')" :aria-label="tr('导出')" @click="exportOpen = true">
            <Icon name="export" />
          </button>
          <button
            :title="name || tr('导入音频')"
            :aria-label="tr('导入音频')"
            @click="musicPicker?.click()"
          >
            <Icon name="music" />
          </button>
          <button
            class="pulse-timing"
            :aria-label="tr('自动踩音')"
            :title="audio ? tr('自动踩音') : tr('选择音频并自动踩音')"
            @click="showTiming"
          >
            <Icon name="timing" /><span>{{ tr('自动踩音') }}</span>
          </button>
          <b class="pulse-divider"></b>
          <button
            :title="tr('剪切 (Ctrl+X)')"
            :disabled="!ids.length"
            data-clipboard-action
            :aria-label="tr('剪切')"
            @click="cut"
          >
            <Icon name="cut" />
          </button>
          <button
            :title="tr('复制 (Ctrl+C)')"
            :disabled="!ids.length"
            data-clipboard-action
            :aria-label="tr('复制')"
            @click="copy"
          >
            <Icon name="copy" />
          </button>
          <button
            :title="tr('粘贴到播放线 (Ctrl+V)')"
            data-clipboard-action
            :aria-label="tr('粘贴')"
            @click="paste(position)"
          >
            <Icon name="paste" />
          </button>
          <b class="pulse-divider"></b>
          <button
            :title="tr('撤销 (Ctrl+Z)')"
            :aria-label="tr('撤销')"
            :disabled="!past.length"
            @click="history()"
          >
            <Icon name="undo" />
          </button>
          <button
            :title="tr('重做 (Ctrl+Y)')"
            :aria-label="tr('重做')"
            :disabled="!future.length"
            @click="history(true)"
          >
            <Icon name="redo" />
          </button>
          <b class="pulse-divider"></b>
          <button
            :aria-label="tr('制谱工具箱')"
            :title="tr('制谱工具箱') + ' (K)'"
            @click="showBatch()"
          >
            <Icon name="sliders" /><span>{{ tr('工具箱') }}</span>
          </button>
          <nav :aria-label="tr('音符工具')">
            <button
              v-for="(label, t) in tools"
              :key="t"
              :data-tool="t"
              :aria-label="label + tr('工具')"
              :aria-pressed="!preview && tool === t"
              :title="label + ' (' + shortcuts[t] + ')'"
              @click="choose(t)"
            >
              <TimelineToolIcon :tool="t" /><span>{{ tr(label) }}</span>
            </button>
          </nav>
          <button
            class="pulse-drawer"
            :aria-label="tr('属性')"
            :aria-expanded="inspectorOpen"
            @click="inspectorOpen = !inspectorOpen"
          >
            <Icon name="sliders" />
          </button>
        </section>
        <main :inert="blocked">
          <div
            class="pulse-document"
            :class="{ 'pulse-split': paired }"
            :style="
              paired
                ? {
                    '--roll-share': 100 - previewWidth + 'fr',
                    '--preview-share': previewWidth + 'fr',
                  }
                : undefined
            "
            tabindex="-1"
          >
            <SekaiControls
              v-if="editing"
              :title
              :skin
              :dirty
              :chart
              :tick="visibleTick"
              :meter
              :duration
              :playing
              :range="playRange"
              :time="previewTime"
              :tool
              :stamp
              :undo="!!past.length"
              :redo="!!future.length"
              :selection="ids.length"
              :items
              :layout
              :draft="draftState"
              :clips
              v-model:snap="snap"
              v-model:zoom="zoom"
              v-model:width="width"
              v-model:locked="locked"
              v-model:speed="speed"
              v-model:metro="metro"
              v-model:effects="effects"
              v-model:simple-effects="simpleEffects"
              v-model:effects-volume="effectsVolume"
              v-model:music-volume="musicVolume"
              v-model:audition-edits="auditionEdits"
              @back="emit('close')"
              @history="history"
              @select="choose"
              @seek="locate"
              @play="toggle"
              @save="saveProject"
              @preview="focusMode"
              @inspect="inspectTouch"
              @check="check"
              @next-issue="nextIssue"
              @nudge="nudgePreview($event, true)"
              @batch="showBatch()"
              @reverse="modify(reverseTime(selected))"
              @copy="copy"
              @paste="(index, flipped) => paste(position, flipped, index)"
              @remove="remove"
              @mirror="mirror"
              @deselect="ids = []"
              @event="openEvent($event, position)"
              @timing="showTiming"
              @analyze="openAnalysis"
              @layout="changeLayout"
            >
              <template #room><LiveToggle :live compact /></template>
              <template #rating
                ><PredictionDock
                  v-model="showHands"
                  :estimate="prediction?.summary.estimate"
                  :available="!!markers?.size"
                  @open="openAnalysis"
              /></template>
            </SekaiControls>
            <div v-else class="pulse-tabs">
              <PredictionDock
                v-if="sekai"
                v-model="showHands"
                :estimate="prediction?.summary.estimate"
                :available="!!markers?.size"
                @open="openAnalysis"
              />
              <button :aria-pressed="!showPreview" @click="showWorkspace('timeline')">
                <Icon name="music" />{{ tr('音符时间轴') }}
              </button>
              <button :aria-pressed="preview" @click="showWorkspace('preview')">
                <Icon name="play" />{{ tr('谱面预览') }}
              </button>
              <button
                v-if="!sekai && canSplit && !focusPreview"
                :aria-label="tr('并排预览')"
                :aria-pressed="paired"
                :title="tr('并排编辑与预览')"
                @click="showWorkspace('split')"
              >
                <Icon name="split" />{{ tr('并排预览') }}
              </button>
              <small v-if="!showPreview"
                >{{ tools[tool] }} · {{ chart.notes.length }} {{ tr('个音符 ·') }} {{ ids.length }}
                {{ tr('个选中') }}</small
              >
              <template v-else>
                <button
                  :aria-label="tr('显示预览信息')"
                  :title="tr('显示小节和经过键数')"
                  class="pulse-hud"
                  :aria-pressed="showHud"
                  @click="showHud = !showHud"
                >
                  <Icon name="counter" />
                </button>
                <button
                  v-if="release?.cover"
                  :aria-label="tr('显示封面背景')"
                  :title="tr('显示 / 隐藏封面背景')"
                  :aria-pressed="showCover"
                  @click="showCover = !showCover"
                >
                  <Icon name="image" />
                </button>
              </template>
              <button
                class="pulse-preview-trigger"
                ref="previewTrigger"
                :aria-expanded="previewSettings"
                :aria-label="tr('按键与预览设置')"
                :title="tr('按键与预览设置')"
                @click="previewSettings = !previewSettings"
              >
                <Icon name="sliders" />
              </button>
              <template v-if="showPreview">
                <button
                  class="pulse-focus"
                  :aria-label="focusPreview ? tr('退出专注预览') : tr('专注预览')"
                  :title="focusPreview ? tr('退出专注预览 (Esc)') : tr('专注预览 (F)')"
                  @click="focusMode"
                >
                  <Icon :name="focusPreview ? 'collapse' : 'expand'" />
                </button>
              </template>
            </div>
            <PreviewMenu
              v-if="previewMenu && focusPreview"
              :point="previewMenu"
              :items="previewMenuItems"
              @close="closePreviewMenu"
            />
            <PreviewSettings
              :has-hands="!!markers?.size"
              v-model:show-hands="showHands"
              v-model:show-score="showScore"
              v-model:show-life="showLife"
              v-model:hold-animation="holdAnimation"
              v-model:flick-animation="flickAnimation"
              v-model:brightness="brightness"
              v-model:hold-alpha="holdAlpha"
              v-model:guide-alpha="guideAlpha"
              v-if="previewSettings"
              v-model:skin="skin"
              v-model:speed="fall"
              v-model:simultaneous="simultaneous"
              v-model:effects="effects"
              v-model:simple-effects="simpleEffects"
              v-model:rewind-on-pause="rewindOnPause"
              v-model:mirror="mirrorPreview"
              v-model:lane-opacity="laneOpacity"
              v-model:lane-cover="laneCover"
              v-model:controls="previewControls"
              v-model:show-combo="showCombo"
              v-model:show-perfect="showPerfect"
              @close="closePreviewSettings"
            />
            <SplitHandle v-if="paired" v-model="previewWidth" />
            <PlayPreview
              :hints
              :show-score="showScore"
              :show-life="showLife"
              :hold-animation="holdAnimation"
              :flick-animation="flickAnimation"
              :brightness="brightness"
              :hold-alpha="holdAlpha"
              :guide-alpha="guideAlpha"
              :focus="focusPreview"
              :controls="previewControls"
              :playback="speed"
              @play="toggle"
              @stop="
                pause();
                scrub(0);
              "
              @nudge="nudgePreview"
              @settings="previewSettings = true"
              @focus-mode="focusMode"
              @rate="speed = String(Math.max(0.25, Math.min(1.5, Number(speed) + $event)))"
              v-if="showPreview"
              :chart
              :time="previewTime"
              :tick="visibleTick"
              :playing
              @seek="locate"
              :show-combo="showCombo"
              :show-perfect="showPerfect"
              :lane-cover="laneCover"
              @contextmenu.prevent="contextPreview"
              :skin
              :simultaneous
              :effects
              :simple-effects="simpleEffects"
              :mirror="mirrorPreview"
              :lane-opacity="laneOpacity"
              :speed="fall"
              :hud="showHud"
              :cover="showCover ? release?.cover : undefined"
            />
            <RollCanvas
              v-if="!preview"
              :guide-alpha="guideAlpha"
              :hints
              :sekai
              :locked="sekai && locked"
              :presence="liveOnline ? live.presence : undefined"
              :reveal="live.replay.frame.value"
              @pointerdown.capture="onRollInteraction"
              :camera
              :stamp="sekai ? stamp : undefined"
              :skin
              :chart
              :audio
              :tool
              :width
              :snap
              :zoom
              :tick="visibleTick"
              :playing
              :hide-wave="hideWave"
              :play-time="cursor"
              :effects
              :simple-effects="simpleEffects"
              :strike
              :cues="playing && effects ? cues : undefined"
              :selected="ids"
              @event="openEvent"
              @zoom="zoom = $event"
              @changed="properties"
              @select="ids = $event"
              @edit="rollEdit"
              @context="showContext"
              @error="report"
              @seek="locate"
            >
              <ReplayStrip :live />
              <FollowStrip
                v-if="following"
                :peer="following"
                :src="live.portrait(following)"
                @stop="live.follow('')"
                @locate="takeOver"
              />
            </RollCanvas>
          </div>
          <div v-if="inspectorOpen" class="pulse-scrim" @click="inspectorOpen = false"></div>
          <aside
            :class="{ 'pulse-open': inspectorOpen, 'pulse-picked': sekai && ids.length }"
            :aria-label="tr('编辑属性')"
          >
            <div class="pulse-tabs">
              <strong
                ><Icon name="inspector" />{{
                  sekai && ids.length
                    ? tr('已选') + ' ' + ids.length + ' ' + tr('个音符')
                    : tr('谱面属性')
                }}</strong
              >
              <button
                class="pulse-drawer"
                :aria-label="tr('关闭属性')"
                @click="inspectorOpen = false"
              >
                <Icon name="close" />
              </button>
            </div>
            <div v-show="!sekai || options === 'chart'" class="pulse-pane">
              <Inspector
                :expanded="inspectorOpen && (!sekai || options === 'chart')"
                :chart
                :name
                :selected
                :tick="position"
                @event="openEvent"
                @locate="locate"
                @music="musicPicker?.click()"
                @change="properties"
                @modify="modify"
                @split="reshape"
                @join="reshape()"
                @copy="duplicate(step)"
                @mirror="mirror"
                @remove="remove"
                @error="report"
              />
            </div>
            <div class="pulse-tabs pulse-option-tabs">
              <button v-if="sekai" :aria-pressed="options === 'chart'" @click="options = 'chart'">
                <Icon name="inspector" />{{ tr('属性') }}
              </button>
              <button :aria-pressed="options === 'options'" @click="options = 'options'">
                <Icon name="sliders" />{{ tr('选项') }}
              </button>
              <button :aria-pressed="options === 'presets'" @click="options = 'presets'">
                <Icon name="copy" />{{ tr('预设') }}
              </button>
              <button :aria-pressed="options === 'audio'" @click="options = 'audio'">
                <Icon name="volume" />{{ tr('试听') }}
              </button>
              <button :aria-pressed="options === 'issues'" @click="options = 'issues'">
                <Icon name="check" />{{ tr('检查') }}
              </button>
            </div>
            <div v-if="options === 'options'" class="pulse-pane pulse-options">
              <label
                >{{ tr('吸附')
                }}<select v-model.number="snap" :aria-label="tr('吸附')">
                  <option v-for="n in divisions" :key="n" :value="n">1/{{ n }}</option>
                </select></label
              >
              <Stepper v-model="width" :label="tr('宽度')" :min="1" :max="12" />
              <Stepper
                v-model="zoom"
                :label="tr('缩放')"
                :min="50"
                :max="500"
                :step="25"
                unit="%"
              />
              <Stepper v-model="fall" :label="tr('预览流速')" :min="1" :max="12" :step="0.5" />
            </div>
            <div v-else-if="options === 'audio'" class="pulse-pane pulse-options pulse-mix">
              <label
                >{{ tr('音乐') }}
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  v-model.number="musicVolume"
                /><output>{{ musicVolume }}%</output></label
              >
              <label
                >{{ tr('音效') }}
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  v-model.number="effectsVolume"
                /><output>{{ effectsVolume }}%</output></label
              >
              <label>{{ tr('落键试听') }}<input type="checkbox" v-model="auditionEdits" /></label>
              <label>{{ tr('打击特效') }}<input type="checkbox" v-model="effects" /></label>
              <label
                >{{ tr('简化特效')
                }}<input type="checkbox" v-model="simpleEffects" :disabled="!effects"
              /></label>
              <label
                >{{ tr('起点 (秒)')
                }}<input
                  type="number"
                  min="0"
                  :max="duration"
                  step="0.001"
                  v-model.number="startAt"
                /><button @click="startAt = +cursor.toFixed(3)">{{ tr('取播放线') }}</button></label
              >
              <div>
                <button @click="fromPosition"><Icon name="play" />{{ tr('从此处预览') }}</button>
                <button :aria-pressed="looped" @click="repeatSelection">
                  {{ looped ? tr('停止循环') : tr('循环选区 (L)') }}
                </button>
              </div>
            </div>
            <div v-else-if="options === 'issues'" class="pulse-pane pulse-issues">
              <button type="button" @click="openAnalysis">
                {{ tr('难度分析 · 定位难段与指法') }}
              </button>
              <button @click="adjust('quantize')">
                {{ tr('按 1/') }}{{ snap }} {{ tr('量化')
                }}{{ ids.length ? tr('选区') : tr('全谱') }} (Q)
              </button>
              <p v-if="!chart.notes.length">{{ tr('请先放置音符。') }}</p>
              <p v-else-if="!findings.length">{{ tr('未发现重叠、三键同押或时间越界。') }}</p>
              <p v-else>{{ findings.length }} {{ tr('处提示 · 点击定位') }}</p>
              <button v-for="(item, i) in findings.slice(0, 200)" :key="i" @click="jumpIssue(item)">
                {{ timecode(clock.seconds(item.tick), true) }} · {{ item.message }}
              </button>
              <p v-if="findings.length > 200">{{ tr('仅展示前 200 条') }}</p>
            </div>
            <PresetPanel
              v-else-if="options === 'presets'"
              ref="presets"
              :selection="selected"
              @error="report"
              @insert="applyPreset"
            />
          </aside>
        </main>
        <TimelineMenu
          v-if="contextual"
          :target="contextual"
          :count="ids.length"
          :has-clip="!!clips.length"
          @batch="showBatch(undefined, contextual.tick)"
          :can-join="selected.length >= 2 && selected.every((n) => n.type === 'hold')"
          @close="closeContext"
          @paste="paste"
          @locate="locate"
          @select-all="selectAll"
          @copy="copy"
          @cut="cut"
          @mirror="mirror"
          @quantize="adjust('quantize')"
          @remove="remove"
          @remove-step="removeStep"
          @split="reshape"
          @join="reshape()"
        />
        <div v-if="help" class="pulse-shade" @click.self="help = false">
          <section>
            <button :aria-label="tr('关闭说明')" @click="help = false">
              <Icon name="close" />
            </button>
            <h2>{{ sekai ? tr('触控制谱与快捷键') : tr('制谱快捷键') }}</h2>
            <template v-if="sekai">
              <p>
                {{
                  tr(
                    '滑动工具盘切换音符。点按落键，长按工具拖动可画出长按，轻点放置半拍。点音符选中，拖边缘调宽，拖中间移动。',
                  )
                }}
              </p>
              <p>
                {{
                  tr(
                    '拖左侧小节尺滚动，双指缩放。选择工具下，斜拖框选，竖拖滚动。点剪贴板可镜像粘贴或上下翻转。',
                  )
                }}
              </p>
              <p>
                {{
                  tr(
                    '点时间调打击音效和特效；点宽度数字调缩放。事件工具可点轨道新增，也可拖动右侧事件标记。',
                  )
                }}
              </p>
            </template>
            <p>{{ nativeLayout ? tr('桌面') : tr('网页') }}{{ tr('键位 · 可在「视图」切换') }}</p>
            <p>
              {{
                Object.entries(tools)
                  .map(([id, text]) => shortcuts[id as Tool] + ' ' + text)
                  .join(' · ')
              }}
            </p>
            <p>
              K · {{ tr('制谱工具箱') }} — {{ tr('长按工具') }} / {{ tr('流速插值') }} /
              {{ tr('批量排键') }} / {{ tr('选区整理') }}
            </p>
            <p v-if="!sekai">{{ tr('点按长按路径增加中继点，点按已有音符切换金键或描点。') }}</p>
            <p>{{ tr('选择工具后点击时间轴放置或编辑事件，可拖动右侧标记调整位置。') }}</p>
            <p>
              {{
                tr(
                  '拖动绘制长按，右键打开快捷菜单（可单独删除中继），橡皮工具可拖动擦除。切换到选择工具后框选，Shift 追加选择。M 镜像，Delete 删除。',
                )
              }}
            </p>
            <p>
              {{
                tr(
                  'F 专注预览，Esc 返回。L 循环选区。试听页签可设置音乐、音效音量，输入起点直接预览。',
                )
              }}
            </p>
            <p>
              {{
                tr(
                  '选择「编辑 → 自动踩音」分析配乐。有音符时默认只校准偏移，试听后应用，Ctrl + Z 可撤销。',
                )
              }}
            </p>
            <p>
              {{
                tr(
                  '预览暂停时，滚轮移动半拍，上下拖动微调。在单独预览中 ↑ ↓ 移动一格，← → 微调 1 tick。 点页签右侧的滑杆或右键预览，可换按键贴图、切换镜像和打开逐帧工具栏。宽屏可并排编辑与预览，拖动分隔线调整宽度，双击恢复均分。',
                )
              }}
            </p>
            <p>
              {{
                tr(
                  '选择工具：拖键边缘改变宽度，拖中间单独移动节点，拖连接带或按住 Alt 拖动整条长按。',
                )
              }}
            </p>
            <p>
              {{
                tr(
                  '触屏可双指平移、缩放；滚轮或拖动左侧小节尺定位，未选中时 ↑ ↓ 移动播放线，选中后方向键移动音符，Q 量化。空格播放或暂停，Home 回到开头。',
                )
              }}
            </p>
            <p>
              {{
                tr(
                  'Ctrl + C / X / V 复制、剪切、粘贴到播放线。Ctrl + Shift + V 镜像粘贴。Ctrl + Z 撤销，Ctrl + S 保存到本地。音频不会随工程保存。',
                )
              }}
            </p>
            <p>
              {{
                tr(
                  '可拖入社区 ZIP、MMWS、SUS、Maker JSON 或音频；也可在「文件 → 打开我的作品」修改已有谱面。发布前可先在本地导出 ZIP。',
                )
              }}
            </p>
            <a :href="sourceUrl" download>{{ tr('前端源码 · AGPL-3.0') }}</a>
          </section>
        </div>
        <footer v-if="!sekai" :inert="blocked">
          <button :aria-label="tr('回到开头')" :title="tr('回到开头 (Home)')" @click="scrub(0)">
            <Icon name="home" />
          </button>
          <button
            class="pulse-primary"
            :aria-label="!duration ? tr('选择试听音频') : playing ? tr('暂停') : tr('播放')"
            :title="
              !duration
                ? tr('选择试听音频')
                : audio
                  ? tr('播放 / 暂停 (空格)')
                  : tr('仅播放按键音 / 暂停 (空格)')
            "
            @click="toggle"
          >
            <Icon :name="playing ? 'pause' : 'play'" />
          </button>
          <b class="pulse-divider"></b>
          <div class="pulse-time">
            {{ timecode(camera ? previewTime : cursor, true)
            }}<span> / {{ timecode(duration, true) }}</span>
          </div>
          <div v-if="audio" class="pulse-wave" :title="name">
            <svg viewBox="0 0 720 40" preserveAspectRatio="none" aria-hidden="true">
              <path :d="wave" stroke="currentColor" stroke-width="1.6" />
            </svg>
            <i :style="{ left: (cursor / duration) * 100 + '%' }"></i>
            <input
              type="range"
              min="0"
              :max="duration"
              step="0.001"
              :value="cursor"
              :aria-label="tr('播放位置')"
              @input="scrub(($event.target as HTMLInputElement).valueAsNumber)"
            />
          </div>
          <button v-else class="pulse-audio" @click="musicPicker?.click()">
            {{ restoredName ? tr('重新选择 ·') + ' ' + restoredName : tr('选择音频试听') }}
          </button>
          <b class="pulse-divider"></b>
          <select v-model="speed" :aria-label="tr('播放速度')">
            <option v-for="n in ['0.25', '0.5', '0.75', '1', '1.25', '1.5']" :key="n" :value="n">
              {{ n }}×
            </option>
          </select>
          <button :aria-label="tr('节拍器')" :aria-pressed="metro" @click="metro = !metro">
            <Icon name="metro" /><span>{{ tr('节拍器') }}</span>
          </button>
        </footer>
        <div v-if="exportOpen" class="pulse-shade" @click.self="exportOpen = false">
          <section :aria-label="tr('导出谱面')">
            <button :aria-label="tr('关闭导出')" @click="exportOpen = false">
              <Icon name="close" />
            </button>
            <h2>{{ tr('导出谱面') }}</h2>
            <p>{{ chart.notes.length }} {{ tr('个音符 · 音频需单独保留') }}</p>
            <button v-for="(label, type) in formats" :key="type" @click="download(type)">
              <Icon name="export" />{{ tr(label) }}
            </button>
            <button @click="publish">
              <Icon name="cloud" />{{ tr('社区 ZIP · 含音频与封面') }}
            </button>
            <button v-if="audio" @click="transfer">
              <Icon name="music" />{{ tr('送回自动踩音工具') }}
            </button>
          </section>
        </div>
        <div v-if="busy" class="pulse-shade" role="status">{{ busy }}</div>
        <div v-else-if="notice" class="pulse-notice" role="status">{{ notice }}</div>
        <div v-if="draftsOpen" class="pulse-shade" @click.self="draftsOpen = false">
          <section role="dialog" :aria-label="tr('本地草稿')">
            <button :aria-label="tr('关闭草稿')" @click="draftsOpen = false">
              <Icon name="close" />
            </button>
            <h2>{{ tr('本地草稿') }}</h2>
            <p>
              {{ tr('此浏览器保留最近 5 份谱面和文字设置。恢复后需重新选择音频、封面和视频。') }}
            </p>
            <p v-if="!draftRows.length">
              {{ draftState || tr('还没有草稿。编辑谱面后会自动保存。') }}
            </p>
            <article v-for="d in draftRows" :key="d.id" class="draft-row">
              <strong>{{ d.title }}</strong
              ><small
                >{{ new Date(d.at).toLocaleString(locale) }} · {{ d.chart.notes.length }}
                {{ tr('个音符') }}</small
              >
              <button @click="restoreDraft(d)">{{ tr('恢复') }}</button
              ><button :aria-label="tr('删除草稿')" @click="discard(d.id)">
                <Icon name="delete" />
              </button>
            </article>
          </section>
        </div>
        <BatchTools
          v-if="batch"
          v-bind="batch"
          :step
          :width
          :stale="chart !== batch.chart"
          @close="batch = undefined"
          @apply="applyBatch"
        />
        <EventDialog
          @interpolate="showBatch('ramp', eventEdit.tick, $event)"
          v-if="eventEdit"
          :chart
          :kind="eventEdit.kind"
          :tick="eventEdit.tick"
          @save="properties"
          @close="eventEdit = null"
        />
        <AnalysisDialog
          v-if="ratingMounted"
          :open="ratingOpen"
          :audio
          :chart="chart"
          :release="release"
          @result="prediction = $event"
          @show-hands="
            showHands = true;
            ratingOpen = false;
          "
          @close="ratingOpen = false"
          @locate="jumpRating"
        />
        <TimingDialog
          v-if="timingOpen && audio"
          :audio
          :chart
          :name
          :at="cursor"
          @apply="applyTiming"
          @close="timingOpen = false"
        />
        <OpenCommunity
          v-if="library"
          :initial-id="libraryId"
          :joining="roomInvite?.kind === 'chart'"
          @close="
            library = false;
            roomInvite = undefined;
          "
          @open="importOwned"
        />
      </template>
      <LiveToasts v-if="liveOnline && (!blocked || liveOpen)" :live />
      <LivePanel
        v-if="liveOpen"
        :live
        :bars="liveBars"
        :tick="visibleTick"
        :source="origin?.chartId"
        :invitation="roomInvite"
        :dirty="dirty || !!chart.notes.length"
        @seek="seekRoom"
      />
      <PublishDialog
        v-if="publishing && !live.viewing.value"
        :origin
        :revision-edits="revisionEdits"
        :chart="publishCopy"
        :coauthors="live.coauthors.value"
        :attribution="live.attribution.value"
        :room-credits="live.hasRoomCredits.value"
        :audio
        :name
        :at="cursor"
        :initial="release"
        @committed="origin = $event"
        @settings="saveDetails"
        @locked="sending = $event"
        @audio="
          publishing = false;
          musicPicker?.click();
        "
        @timing="
          publishing = false;
          showTiming();
        "
        @close="publishing = false"
      />
    </dialog>
  </Teleport>
</template>
