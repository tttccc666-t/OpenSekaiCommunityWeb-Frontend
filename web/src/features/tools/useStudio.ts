import { recordUsage } from '../../lib/toolUsage';
import { tr } from '../../i18n';
import { ref, shallowRef, computed, onBeforeUnmount, watch } from 'vue';
import {
  blankChart,
  readChart,
  gridClock,
  meterGrid,
  silenceAtStart,
  type Chart,
  type Attack,
} from './engine/timing';
import { analyze, tapBpm } from './analysis';
import { checkAlignment } from '../timing-check/alignment';
import { useTransport } from './useTransport';
import { useLiveTiming } from './useLiveTiming';
import type { Project } from './editor/project';
import { decodeMedia, exportAudio, outputName, type AudioFormat } from './audioFiller';
import { chartDownload, save, type ZipSettings, type Output } from './downloads';

export function useStudio({ offsetPreview }: { offsetPreview?: Chart } = {}) {
  const audio = shallowRef<AudioBuffer | null>(null),
    name = ref(''),
    chartName = ref(''),
    kind = ref(''),
    chart = shallowRef<Chart>(blankChart()),
    hits = shallowRef<Attack[]>([]);
  const filler = ref(false),
    seconds = ref<number | string>(3),
    quality = ref('0.5'),
    zoom = ref('0'),
    advanced = ref(false),
    outputs = ref(false);
  const notice = ref(''),
    error = ref(''),
    task = ref(''),
    progress = ref(0),
    scanning = ref(false),
    fixed = ref(false),
    manual = ref(false);
  const validBlank = computed(
    () =>
      seconds.value !== '' &&
      Number.isFinite(+seconds.value) &&
      +seconds.value >= 0 &&
      +seconds.value <= 600,
  );
  const padding = computed(() => (filler.value && validBlank.value ? +seconds.value : 0));
  const base = computed(() => name.value.replace(/\.[^.]+$/, '') || 'audio');
  const leading = computed(() => (audio.value ? silenceAtStart(audio.value) : 0));
  const live = useLiveTiming(chart, audio, hits);
  const { trial } = live;
  const clock = computed(() => gridClock(trial.value.bpms, trial.value.metadata.offset_ms));
  const player = useTransport(
    audio,
    padding,
    clock,
    filler,
    computed(() => chart.value.meters),
  );
  let controller: AbortController | undefined;
  let taps: number[] = [];
  let original: Chart | undefined;
  let savedZoom = '0';
  function setLive(on: boolean) {
    if (task.value || !audio.value || live.enabled.value === on) return;
    player.pause();
    clearStatus();
    advanced.value = false;
    if (on) {
      savedZoom = zoom.value;
      zoom.value = '4';
    } else zoom.value = savedZoom;
    live.toggle(on, player.cursor.value);
    const target = live.beat.value?.time;
    if (
      on &&
      target !== undefined &&
      Math.floor(target / 4) !== Math.floor(player.cursor.value / 4)
    )
      player.seek(target);
  }
  function cancel() {
    controller?.abort();
    controller = undefined;
    task.value = '';
    progress.value = 0;
    scanning.value = false;
  }
  function clearStatus() {
    error.value = '';
    notice.value = '';
    player.playError.value = '';
  }
  function resetChart() {
    chartName.value = '';
    kind.value = '';
    chart.value = blankChart(base.value);
    original = undefined;
    manual.value = false;
    fixed.value = false;
    outputs.value = false;
    advanced.value = false;
    taps = [];
  }
  function clear() {
    cancel();
    player.reset();
    name.value = '';
    audio.value = null;
    hits.value = [];
    zoom.value = '0';
    resetChart();
    clearStatus();
  }
  async function perform(
    label: string,
    work: (signal: AbortSignal, update: (value: number) => void) => Promise<void>,
  ) {
    cancel();
    player.pause();
    clearStatus();
    const local = (controller = new AbortController());
    task.value = label;
    try {
      await work(local.signal, (value) => {
        if (controller === local) progress.value = value;
      });
      return controller === local && !local.signal.aborted;
    } catch (e) {
      if (controller === local)
        error.value = e instanceof Error ? tr(e.message) : tr('处理未完成，请换一个文件重试。');
    } finally {
      if (controller === local) {
        controller = undefined;
        task.value = '';
        scanning.value = false;
      }
    }
  }
  function scan() {
    if (live.enabled.value) {
      player.pause();
      live.detect(player.cursor.value);
      return;
    }
    return scanTempo(fixed.value);
  }
  async function scanTempo(lock: boolean) {
    const buffer = audio.value;
    if (!buffer) return;
    advanced.value = false;
    outputs.value = false;
    await perform(tr('分析节奏'), async (signal, update) => {
      scanning.value = true;
      const input = (original ??= chart.value);
      const fixedBpm = lock && !input.notes.length ? input.bpms[0].bpm : null;
      const { attacks, fit, tempo } = await analyze(
        buffer,
        input,
        leading.value,
        kind.value,
        manual.value,
        signal,
        (label, fraction) => {
          if (!signal.aborted) {
            task.value = label;
            update(fraction);
          }
        },
        fixedBpm,
      );
      signal.throwIfAborted();
      hits.value = attacks;
      // Never change the standalone tool's behavior or displace a manual edit.
      if (input === offsetPreview && input.notes.length) {
        const match = checkAlignment(input, attacks, buffer.duration, fit?.offset);
        const offset = input.metadata.offset_ms + match.offsetMs;
        if (
          match.status === 'offset' &&
          Math.abs(match.offsetMs) <= 320 &&
          match.tested >= 24 &&
          match.corrected >= match.tested * 0.7 &&
          match.corrected - match.matched >= match.tested * 0.4 &&
          match.corrected - (match.alternative ?? 0) >= match.tested * 0.2 &&
          Math.abs(offset) <= 3600000
        ) {
          chart.value = { ...input, metadata: { ...input.metadata, offset_ms: offset } };
          void recordUsage('timing');
          return;
        }
      }
      if (fit || tempo) {
        void recordUsage('timing');
        fixed.value = fixedBpm !== null;
        chart.value = {
          ...input,
          bpms:
            tempo && !input.notes.length && fixedBpm === null
              ? tempo.events.map(({ tick, bpm }) => ({ tick, bpm }))
              : input.bpms,
          metadata: { ...input.metadata, offset_ms: (fit ?? tempo!).offset },
        };
        if (fit)
          notice.value =
            tr('已匹配') +
            ' ' +
            fit.matched +
            ' / ' +
            fit.tested +
            ' ' +
            tr('组起手，中位误差') +
            ' ' +
            fit.median_abs_ms.toFixed(1) +
            ' ms。';
        else {
          if (tempo?.events.some((e) => e.review))
            notice.value = tr('检测到可能的变速，请在「变速与跳拍」中试听复核。');
          if (tempo?.downbeatReview)
            notice.value += tr('小节起点不确定。打开节拍器试听，若重拍错位，可前后移动一拍。');
        }
      } else {
        notice.value = input.notes.length
          ? tr('没有可靠的整体偏移，请手动定位首拍。')
          : tr('节拍证据不足，请连续跟拍至少 4 次，再定位首拍。');
      }
    });
  }

  async function load(file: File) {
    let loaded: boolean | undefined;
    if (/\.(sus|json|gz)$/i.test(file.name)) {
      if (!audio.value) {
        error.value = tr('先导入音频，再选择要校准的谱面。');
        return;
      }
      loaded = await perform(tr('读取谱面'), async (signal) => {
        const result = await readChart(file);
        signal.throwIfAborted();
        const { bpms, metadata } = result.chart;
        if (
          bpms.some((b) => b.bpm < 0.001 || b.bpm > 1_000_000) ||
          Math.abs(metadata.offset_ms) > 3_600_000
        )
          throw Error(tr('谱面的 BPM 或偏移超出可处理范围。'));
        resetChart();
        kind.value = result.kind;
        chartName.value = file.name;
        chart.value = result.chart;
      });
    } else {
      loaded = await perform(tr('读取音频'), async (signal, update) => {
        const decoded = await decodeMedia(file, signal, update);
        signal.throwIfAborted();
        name.value = file.name;
        audio.value = decoded;
        hits.value = [];
        zoom.value = '0';
        resetChart();
      });
    }
    if (loaded && audio.value && !filler.value && !task.value) await scan();
  }
  function switchTool(next: boolean) {
    if (next === filler.value || task.value) return;
    clearStatus();
    player.reset();
    filler.value = next;
    if (!next && audio.value && !original && !manual.value) void scan();
  }
  function acceptProject(project: Project) {
    clear();
    audio.value = project.audio;
    name.value = project.name;
    filler.value = false;
    kind.value = tr('编辑器');
    chartName.value = project.chart.metadata.title || tr('未命名');
    apply(project.chart);
    notice.value = tr('已接收编辑器中的谱面和音频。');
  }
  function apply(next: Chart) {
    clearStatus();
    manual.value = true;
    if (next.bpms.length !== 1 || next.notes.length) fixed.value = false;
    original = undefined;
    chart.value = next;
  }
  const current = computed(() => {
    const tick = clock.value.tick(player.cursor.value),
      rows = trial.value.bpms;
    let begin = 0,
      end = rows.length;
    while (begin + 1 < end) {
      const mid = (begin + end) >>> 1;
      if (rows[mid].tick <= tick) begin = mid;
      else end = mid;
    }
    return begin;
  });
  function setTempoMode(lock: boolean) {
    if (task.value || chart.value.notes.length || fixed.value === lock) return;
    if (!lock) return scanTempo(false);
    const bpm = chart.value.bpms[current.value].bpm;
    if (bpm < 20 || bpm > 1000) {
      error.value = tr('请先将当前 BPM 设在 20 到 1000 之间。');
      return;
    }
    player.pause();
    apply({ ...chart.value, bpms: [{ tick: 0, bpm }] });
    fixed.value = true;
    notice.value = tr('已将全曲设为固定速度。可直接修改 BPM，或重新分析首拍。');
  }
  function shiftBar(direction: -1 | 1) {
    const c = chart.value;
    if (task.value || c.notes.length) return;
    const delta = direction * meterGrid(c.meters).beatAt(0).next;
    if (c.meters.length > 1 || (c.bpms[1] && c.bpms[1].tick <= delta)) {
      error.value = tr('移动会改变变拍或变速位置，请手动调整。');
      return;
    }
    const offset = c.metadata.offset_ms - (delta / 480) * (60000 / c.bpms[0].bpm);
    if (Math.abs(offset) > 3600000 || offset < -player.duration.value * 1000) {
      error.value = tr('移动后首拍超出音频或偏移范围。');
      return;
    }
    player.pause();
    // A later bar origin means fewer elapsed ticks to each real tempo change.
    apply({
      ...c,
      metadata: { ...c.metadata, offset_ms: offset },
      bpms: c.bpms.map((row, i) => (i ? { ...row, tick: row.tick - delta } : row)),
    });
  }
  function setValue(field: 'bpm' | 'offset', n: number) {
    const limits = field === 'bpm' ? [20, 1000] : [-3600000, 3600000];
    if (!Number.isFinite(n) || n < limits[0] || n > limits[1]) {
      error.value =
        field === 'bpm'
          ? tr('BPM 请填写 20 到 1000 之间的数。')
          : tr('偏移请填写 ±3600000 毫秒内的数。');
      return;
    }
    const c = chart.value;
    apply(
      field === 'bpm'
        ? { ...c, bpms: c.bpms.map((b, i) => (i === current.value ? { ...b, bpm: n } : b)) }
        : { ...c, metadata: { ...c.metadata, offset_ms: n } },
    );
  }
  function tap() {
    const now = performance.now();
    if (now - (taps.at(-1) ?? 0) > 3000) taps = [];
    taps = [...taps.slice(-7), now];
    const bpm = tapBpm(taps);
    if (bpm) setValue('bpm', bpm);
    else notice.value = tr('继续跟着音乐点击，还需') + ' ' + (4 - taps.length) + ' ' + tr('次。');
  }
  function download(format: AudioFormat) {
    const buffer = audio.value;
    if (!buffer || !validBlank.value) return;
    const pad = padding.value;
    return perform(tr('导出') + ' ' + format.toUpperCase(), async (signal, update) => {
      const blob = await exportAudio(buffer, pad, format, +quality.value, signal, update);
      signal.throwIfAborted();
      save(blob, outputName(name.value, pad, format));
    });
  }
  function exportChart(type: Output, details: ZipSettings, preroll: boolean) {
    const buffer = audio.value;
    if (!buffer) return;
    return perform(tr('准备下载'), (signal, progress) =>
      chartDownload(
        type,
        base.value,
        buffer,
        trial.value,
        leading.value,
        { ...details },
        preroll,
        signal,
        progress,
      ),
    );
  }
  watch(advanced, (value) => {
    if (!value) player.pause();
  });
  onBeforeUnmount(cancel);
  return {
    acceptProject,
    audio,
    name,
    chartName,
    kind,
    chart: trial,
    live,
    setLive,
    hits,
    filler,
    seconds,
    quality,
    zoom,
    advanced,
    outputs,
    notice,
    error,
    task,
    progress,
    scanning,
    fixed,
    setTempoMode,
    shiftBar,
    validBlank,
    padding,
    base,
    leading,
    clock,
    current,
    cancel,
    clear,
    scan,
    load,
    switchTool,
    apply,
    setValue,
    tap,
    download,
    exportChart,
    resetChart,
    ...player,
  };
}
