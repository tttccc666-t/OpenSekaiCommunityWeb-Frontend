import { ref, shallowRef, computed, onBeforeUnmount, watch } from 'vue';
import {
  blankChart,
  readChart,
  gridClock,
  silenceAtStart,
  type Chart,
  type Attack,
} from './engine/timing';
import { analyze, tapBpm } from './analysis';
import { useTransport } from './useTransport';
import { decodeMedia, exportAudio, outputName, type AudioFormat } from './audioFiller';
import { chartDownload, save, type ZipSettings, type Output } from './downloads';

export function useStudio() {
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
  const clock = computed(() => gridClock(chart.value.bpms, chart.value.metadata.offset_ms));
  const player = useTransport(audio, padding, clock, filler);
  let controller: AbortController | undefined;
  let taps: number[] = [];
  let original: Chart | undefined;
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
        error.value = e instanceof Error ? e.message : '处理未完成，请换一个文件重试。';
    } finally {
      if (controller === local) {
        controller = undefined;
        task.value = '';
        scanning.value = false;
      }
    }
  }
  async function scan() {
    const buffer = audio.value;
    if (!buffer) return;
    advanced.value = false;
    outputs.value = false;
    await perform('分析节奏', async (signal, update) => {
      scanning.value = true;
      const input = (original ??= chart.value);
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
      );
      signal.throwIfAborted();
      hits.value = attacks;
      if (fit || tempo) {
        chart.value = {
          ...input,
          bpms: tempo ? tempo.events.map(({ tick, bpm }) => ({ tick, bpm })) : input.bpms,
          metadata: { ...input.metadata, offset_ms: (fit ?? tempo!).offset },
        };
        if (fit)
          notice.value =
            '已匹配 ' +
            fit.matched +
            ' / ' +
            fit.tested +
            ' 组起手，中位误差 ' +
            fit.median_abs_ms.toFixed(1) +
            ' ms。';
        else if (tempo?.events.some((e) => e.review))
          notice.value = '检测到可能的变速，请在「变速与跳拍」中试听复核。';
      } else
        notice.value = input.notes.length
          ? '没有可靠的整体偏移，请手动定位首拍。'
          : '节拍证据不足，请连续跟拍至少 4 次，再定位首拍。';
    });
  }

  async function load(file: File) {
    let loaded: boolean | undefined;
    if (/\.(sus|json|gz)$/i.test(file.name)) {
      if (!audio.value) {
        error.value = '先导入音频，再选择要校准的谱面。';
        return;
      }
      loaded = await perform('读取谱面', async (signal) => {
        const result = await readChart(file);
        signal.throwIfAborted();
        const { bpms, metadata } = result.chart;
        if (
          bpms.some((b) => b.bpm < 0.001 || b.bpm > 1_000_000) ||
          Math.abs(metadata.offset_ms) > 3_600_000
        )
          throw Error('谱面的 BPM 或偏移超出可处理范围。');
        resetChart();
        kind.value = result.kind;
        chartName.value = file.name;
        chart.value = result.chart;
      });
    } else {
      loaded = await perform('读取音频', async (signal, update) => {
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
  function apply(next: Chart) {
    clearStatus();
    manual.value = true;
    original = undefined;
    chart.value = next;
  }
  const current = computed(() => {
    const tick = clock.value.tick(player.cursor.value),
      rows = chart.value.bpms;
    let begin = 0,
      end = rows.length;
    while (begin + 1 < end) {
      const mid = (begin + end) >>> 1;
      if (rows[mid].tick <= tick) begin = mid;
      else end = mid;
    }
    return begin;
  });
  function setValue(field: 'bpm' | 'offset', n: number) {
    const limits = field === 'bpm' ? [20, 1000] : [-3600000, 3600000];
    if (!Number.isFinite(n) || n < limits[0] || n > limits[1]) {
      error.value =
        field === 'bpm' ? 'BPM 请填写 20 到 1000 之间的数。' : '偏移请填写 ±3600000 毫秒内的数。';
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
    else notice.value = '继续跟着音乐点击，还需 ' + (4 - taps.length) + ' 次。';
  }
  function download(format: AudioFormat) {
    const buffer = audio.value;
    if (!buffer || !validBlank.value) return;
    const pad = padding.value;
    return perform('导出 ' + format.toUpperCase(), async (signal, update) => {
      const blob = await exportAudio(buffer, pad, format, +quality.value, signal, update);
      signal.throwIfAborted();
      save(blob, outputName(name.value, pad, format));
    });
  }
  function exportChart(type: Output, details: ZipSettings, preroll: boolean) {
    const buffer = audio.value;
    if (!buffer) return;
    return perform('准备下载', (signal, progress) =>
      chartDownload(
        type,
        base.value,
        buffer,
        chart.value,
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
    audio,
    name,
    chartName,
    kind,
    chart,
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
