import { tr } from '../../i18n';
import {
  archiveManifest,
  archiveTiming,
  communityId,
  stableMusicId,
  communityScore,
  makeArchive,
  writeMaker,
  writeSus,
  withPreroll,
  type Chart,
  type ArchiveFields,
  type ArchiveChoice,
} from './engine/timing';
import { exportAudio } from './audioFiller';

export interface ZipSettings extends ArchiveFields {
  cover?: File;
  choice: ArchiveChoice;
  description?: string;
  lyricist?: string;
  arranger?: string;
  singer?: string;
  collaborationLabel?: string;
  previewStartSec?: number | null;
  video?: File;
  originalAudio?: File;
  source?: { chart: Chart; id: string; score: File; cover: File };
  keepSourceId?: boolean;
  format?: 'wav' | 'ogg';
}
export type Output = 'sus' | 'maker' | 'report' | 'zip' | 'wav';
export function save(blob: Blob, name: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name.replace(/[<>:"/\\|?*]/g, '_');
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
function json(value: unknown) {
  return new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' });
}
async function jacket(file: File, keep = false) {
  if (
    !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
    file.size > 10 * 1024 * 1024
  )
    throw Error(tr('封面请使用 10 MB 以内的 PNG、JPEG 或 WebP。'));
  const bitmap = await createImageBitmap(file);
  try {
    if (keep && /^jacket\.(?:png|jpe?g)$/i.test(file.name)) return file;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 740;
    const side = Math.min(bitmap.width, bitmap.height);
    canvas
      .getContext('2d')!
      .drawImage(
        bitmap,
        (bitmap.width - side) / 2,
        (bitmap.height - side) / 2,
        side,
        side,
        0,
        0,
        740,
        740,
      );
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(Error(tr('封面转换失败。')))), 'image/png'),
    );
  } finally {
    bitmap.close();
  }
}

export async function chartDownload(
  type: Output,
  base: string,
  audio: AudioBuffer,
  source: Chart,
  leading: number,
  details: ZipSettings,
  preroll: boolean,
  signal: AbortSignal,
  progress: (n: number) => void,
) {
  if (type === 'zip') {
    const { file } = await buildPackage(audio, source, leading, details, signal, progress);
    save(file, file.name);
    return;
  }
  const padding = preroll ? 9 : 0;
  const { chart, shift } = withPreroll(source, padding);
  const offset = chart.metadata.offset_ms;
  if (type === 'sus') save(new Blob([writeSus(chart)], { type: 'text/plain' }), base + '.sus');
  if (type === 'maker')
    save(new Blob([writeMaker(chart)], { type: 'application/json' }), base + '.json');
  if (type === 'report')
    save(
      json({
        offset_ms: offset,
        source_offset_ms: source.metadata.offset_ms,
        added_seconds: padding,
        shift_ticks: shift,
        bpms: chart.bpms,
        notes: chart.notes.length,
      }),
      base + '.timing.json',
    );
  if (type === 'wav')
    save(await exportAudio(audio, padding, 'wav', 0.5, signal, progress), base + '.wav');
}

/** One encoder for the local download and the authenticated upload queue. */
export async function buildPackage(
  audio: AudioBuffer,
  chart: Chart,
  leading: number,
  details: ZipSettings,
  signal: AbortSignal,
  progress: (fraction: number) => void,
) {
  signal.throwIfAborted();
  if (!details.cover) throw Error(tr('请选择谱面封面。'));
  const plan = archiveTiming({ audio, chart, leading }, details.choice);
  const source = details.source;
  const reuseId = details.keepSourceId && source && /^[a-z0-9]{12}$/i.test(source.id);
  const id = reuseId && source ? source.id : communityId(),
    title = details.title.trim();
  // Immutable source arrays allow app-specific extensions and original connection
  // identifiers to survive publishing a copy of an unedited score.
  const untouched =
    source &&
    plan.cut === 0 &&
    source.chart.metadata.music_id === chart.metadata.music_id &&
    (['notes', 'meters', 'bpms', 'hi_speeds', 'se_volumes'] as const).every(
      (key) => source.chart[key] === chart[key],
    );
  progress(0.02);
  let score: Blob;
  if (untouched) {
    if (reuseId) score = source.score;
    else {
      const data = JSON.parse((await source.score.text()).replace(/^\uFEFF/, '')) as Record<
        string,
        unknown
      >;
      signal.throwIfAborted();
      data.MusicId = stableMusicId(id);
      score = new Blob([JSON.stringify(data)], { type: 'application/json' });
    }
  } else
    score = json(communityScore(chart, plan, id, reuseId ? chart.metadata.music_id : undefined));
  if (score.size > 16 * 1024 * 1024) throw Error(tr('score.json 不能超过 16 MB。'));
  const image = await jacket(details.cover, source?.cover === details.cover);
  const jacketName = image === details.cover ? details.cover.name : 'jacket.png';
  progress(0.07);
  signal.throwIfAborted();
  // Keep the encoded source when importing an already timed community package.
  const original =
    plan.padding === 0 &&
    details.originalAudio &&
    /^audio\.(wav|mp3|ogg)$/i.test(details.originalAudio.name)
      ? details.originalAudio
      : null;
  const format = details.format ?? 'wav';
  const audioName = original?.name.toLowerCase() ?? 'audio.' + format;
  const sound =
    original ??
    (await exportAudio(audio, plan.padding, format, 0.65, signal, (n) =>
      progress(0.07 + n * 0.73),
    ));
  signal.throwIfAborted();
  const base = archiveManifest({ ...details, title }, plan, id);
  const manifest = {
    ...base,
    jacketFileName: jacketName,
    audioFileName: audioName,
    videoFileName: details.video ? 'video.mp4' : '',
    lyricist: details.lyricist ?? '',
    arranger: details.arranger ?? '',
    singer: details.singer ?? '',
    collaborationLabel: details.collaborationLabel ?? '',
    description: details.description ?? '',
    previewStartTimeSec:
      details.previewStartSec == null
        ? base.previewStartTimeSec
        : +(details.previewStartSec + plan.padding).toFixed(6),
  };
  const entries: [string, Blob][] = [
    ['manifest.json', json(manifest)],
    ['score.json', score],
    [jacketName, image],
    [audioName, sound],
  ];
  if (details.video) entries.push(['video.mp4', details.video]);
  progress(0.85);
  const zip = await makeArchive(entries, () => signal.throwIfAborted());
  signal.throwIfAborted();
  if (zip.size > 200 * 1024 * 1024)
    throw Error(tr('压缩包超过社区的 200 MB 上限。请尝试 OGG 或移除视频。'));
  const name =
    Array.from(title.replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_'))
      .slice(0, 46)
      .join('') +
    '_' +
    id +
    '.zip';
  progress(1);
  return { file: new File([zip], name, { type: 'application/zip' }), plan, manifest };
}
