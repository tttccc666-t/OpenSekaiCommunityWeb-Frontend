import {
  archiveManifest,
  archiveTiming,
  communityId,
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
async function jacket(file: File) {
  if (
    !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
    file.size > 10 * 1024 * 1024
  )
    throw Error('封面请使用 10 MB 以内的 PNG、JPEG 或 WebP。');
  const bitmap = await createImageBitmap(file);
  try {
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
      canvas.toBlob((b) => (b ? resolve(b) : reject(Error('封面转换失败。'))), 'image/png'),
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
    if (!details.cover) throw Error('请选择谱面封面。');
    const plan = archiveTiming({ audio, chart: source, leading }, details.choice),
      id = communityId();
    const manifest = archiveManifest({ ...details, title: details.title.trim() }, plan, id);
    const score = communityScore(source, plan, id);
    const image = await jacket(details.cover);
    const wav = await exportAudio(audio, plan.padding, 'wav', 0.5, signal, (n) =>
      progress(n * 0.85),
    );
    const zip = await makeArchive(
      [
        ['manifest.json', json(manifest)],
        ['score.json', json(score)],
        ['jacket.png', image],
        ['audio.wav', wav],
      ],
      () => signal.throwIfAborted(),
    );
    signal.throwIfAborted();
    if (zip.size > 200 * 1024 * 1024) throw Error('压缩包超过社区的 200 MB 上限。');
    save(zip, details.title + '_' + id + '.zip');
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
