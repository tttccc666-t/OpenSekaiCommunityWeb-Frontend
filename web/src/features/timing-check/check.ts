import { tr } from '../../i18n';
import { analyze } from '../tools/analysis';
import { decodeMedia } from '../tools/audioFiller';
import { readChart, type Chart } from '../tools/engine/timing';
import { openZip } from '../tools/editor/zip';
import { checkAlignment } from './alignment';

type Input = { chart: Chart; audio: AudioBuffer | File };
export type TimingSource = { archive: File } | { chartId: number; revision?: number } | Input;

async function fromFiles(score: File, audio: File, filler: unknown): Promise<Input> {
  if (typeof filler !== 'number' || !Number.isFinite(filler) || filler < 0 || filler > 86400)
    throw Error(tr('清单时间无效：') + 'fillerSec');
  const { chart, kind } = await readChart(score);
  if (kind !== 'Maker JSON') throw Error(tr('社区 ZIP 中的 score.json 应为 Maker 格式。'));
  chart.metadata.offset_ms = -1000 * filler;
  return { chart, audio };
}

async function local(archive: File, signal: AbortSignal) {
  const zip = await openZip(archive, signal);
  const files = zip.names.filter((n) => /^audio\.(ogg|wav|mp3)$/.test(n));
  if (files.length !== 1) throw Error(tr('谱面包需包含且仅包含一个') + tr('音频'));
  const name = files[0];
  const raw = await (await zip.get('manifest.json', 'application/json')).text();
  let manifest;
  try {
    manifest = JSON.parse(raw.replace(/^\uFEFF/, ''));
  } catch {
    throw Error(tr('无法解析 manifest.json。'));
  }
  const score = await zip.get('score.json', 'application/json');
  const audio = await zip.get(
    name,
    name.endsWith('.ogg') ? 'audio/ogg' : name.endsWith('.mp3') ? 'audio/mpeg' : 'audio/wav',
  );
  return fromFiles(score, audio, manifest?.fillerSec ?? 0);
}

async function published(id: number, expected: number | undefined, signal: AbortSignal) {
  const options = {
    signal,
    credentials: 'same-origin',
    cache: 'no-store',
    redirect: 'error',
  } as const;
  const base = '/web-api/chart-score.php?id=' + id;
  const score = await fetch(base, options);
  if (!score.ok) throw Error(tr('谱面暂时无法读取，请稍后重试'));
  const revision = Number(score.headers.get('X-OJSK-Revision'));
  if (
    !Number.isSafeInteger(revision) ||
    revision < 1 ||
    (expected !== undefined && revision !== expected)
  )
    throw Error(tr('谱面已更新，请刷新后重试'));
  const data = await score.blob();
  const res = await fetch(base + '&view=timing-audio&revision=' + revision, options);
  if (res.status === 409) throw Error(tr('谱面已更新，请刷新后重试'));
  if (!res.ok || !res.headers.has('X-OJSK-Filler'))
    throw Error(tr('无法读取音频，可下载后在本地检查。'));
  const blob = await res.blob();
  const audio = new File(
    [blob],
    'audio.' + ({ 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/wav': 'wav' }[blob.type] ?? 'mp3'),
    { type: blob.type },
  );
  return fromFiles(new File([data], 'score.json'), audio, Number(res.headers.get('X-OJSK-Filler')));
}

export async function runTimingCheck(
  source: TimingSource,
  signal: AbortSignal,
  progress: (part: number) => void,
) {
  const { chart, audio } =
    'archive' in source
      ? await local(source.archive, signal)
      : 'chartId' in source
        ? await published(source.chartId, source.revision, signal)
        : source;
  signal.throwIfAborted();
  const buffer =
    audio instanceof File
      ? await decodeMedia(audio, signal, (p) => progress(0.18 * p), 16000)
      : audio;
  const result = await analyze(
    buffer,
    chart,
    0,
    '',
    false,
    signal,
    (_, p) => progress(0.18 + 0.8 * Math.min(1, p / 0.65)),
    null,
    true,
  );
  signal.throwIfAborted();
  return checkAlignment(chart, result.attacks, buffer.duration);
}
