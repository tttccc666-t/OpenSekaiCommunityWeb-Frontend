import { tr } from '../../i18n';
import { makeArchive } from '../tools/engine/timing';
import { openZip } from '../tools/editor/zip';
import type { EventTrack } from '../community/eventProfile';
import { fileProblem } from './contract';

type Kind = 'audio' | 'cover';
async function download(track: EventTrack, kind: Kind, signal: AbortSignal) {
  const url = kind === 'audio' ? track.audioUrl : track.coverUrl;
  if (!url || !url.startsWith('/web-api/chart-media.php?event=')) throw Error(tr('活动素材不可用'));
  const response = await fetch(url + '&download=1', {
    signal,
    credentials: 'same-origin',
    redirect: 'error',
  });
  const max = (kind === 'audio' ? 32 : 8) * 1024 * 1024;
  const type = response.headers.get('content-type')?.split(';')[0];
  if (
    !response.ok ||
    Number(response.headers.get('content-length')) > max ||
    !(
      kind === 'audio' ? ['audio/ogg', 'audio/wav', 'audio/mpeg'] : ['image/jpeg', 'image/png']
    ).includes(type ?? '')
  )
    throw Error(tr('曲目素材已更新，请刷新后重试'));
  const blob = await response.blob();
  if (!blob.size || blob.size > max) throw Error(tr('活动素材不可用'));
  return blob;
}

/** Always build a new local file. Never follow manifest paths, edit the score,
 * convert the original audio, or initialize a server upload here. */
export async function eventPackage(
  file: File,
  track: EventTrack,
  replace: Record<Kind, boolean>,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const zip = await openZip(file, signal);
  const manifestFile = await zip.get('manifest.json', 'application/json');
  const manifest = JSON.parse((await manifestFile.text()).replace(/^\uFEFF/, ''));
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest))
    throw Error(tr('无法解析 manifest.json。'));
  const files: [string, Blob][] = [['score.json', await zip.get('score.json', 'application/json')]];
  manifest.title = track.title;
  for (const kind of ['audio', 'cover'] as const) {
    const isAudio = kind === 'audio';
    const key = isAudio ? 'audioFileName' : 'jacketFileName';
    const existing = zip.names.filter((name) =>
      (isAudio ? /^audio\.(wav|ogg|mp3)$/ : /^jacket\.(png|jpe?g)$/).test(name),
    );
    if (replace[kind]) {
      const ext = isAudio ? track.audioExt : track.coverExt;
      if (!ext) throw Error(tr('活动素材不可用'));
      manifest[key] = (isAudio ? 'audio.' : 'jacket.') + ext;
      files.push([manifest[key], await download(track, kind, signal)]);
    } else {
      if (existing.length !== 1)
        throw Error(
          isAudio
            ? tr('请选择一份自备音频或使用活动音频。')
            : tr('请选择一份自备封面或使用活动封面。'),
        );
      manifest[key] = existing[0];
      files.push([existing[0], await zip.get(existing[0], 'application/octet-stream')]);
    }
  }
  if (zip.names.includes('video.mp4'))
    files.push(['video.mp4', await zip.get('video.mp4', 'video/mp4')]);
  files.push(['manifest.json', new Blob([JSON.stringify(manifest)])]);
  const blob = await makeArchive(files, () => signal.throwIfAborted());
  signal.throwIfAborted();
  const result = new File(
    [blob],
    Array.from(file.name.slice(0, -4)).slice(0, 188).join('') + '-event.zip',
    { type: 'application/zip' },
  );
  const problem = fileProblem(result);
  if (problem) throw Error(problem);
  return result;
}
