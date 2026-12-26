import { tr } from '../../../i18n';
// SPDX-License-Identifier: AGPL-3.0-only
import type { Target } from '../../publishing/replacement';
import type { ZipSettings } from '../downloads';
import { readChart, type Chart } from '../engine/timing';
import { asEditorChart } from './model';
import { openZip } from './zip';

export const difficulties = ['easy', 'normal', 'hard', 'expert', 'master', 'append'] as const;
export interface Release extends ZipSettings {
  originalTitle: string;
  translatedTitle: string;
  zone: 'abstract' | 'beginner';
}

export function publicationFields(
  form: Pick<Release, 'description' | 'originalTitle' | 'translatedTitle' | 'previewStartSec'>,
) {
  return {
    description: form.description ?? '',
    originalTitle: form.originalTitle,
    translatedTitle: form.translatedTitle,
    previewStartSec: typeof form.previewStartSec === 'number' ? form.previewStartSec : null,
  };
}

// A publication dialog can be closed to check the chart. Keep each target's
// edits for this document only; never put account/version bindings in a draft.
type Revision = Pick<Target, 'id' | 'version'>;
export function createRevisionEdits() {
  const edits = new Map<string, ReturnType<typeof publicationFields>>();
  const key = (target: Revision) => target.id + ':' + target.version;
  return {
    clear: () => edits.clear(),
    forgetAudio() {
      for (const fields of edits.values()) fields.previewStartSec = null;
    },
    remember(target: Revision, form: Release) {
      edits.set(key(target), publicationFields(form));
    },
    read(target: Target, form: Release, originalTrack: boolean) {
      // The server's preview time includes the OLD audio's padding. A new
      // track instead uses its own local position before ZIP padding.
      return {
        ...publicationFields(target),
        previewStartSec: originalTrack ? target.previewStartSec : (form.previewStartSec ?? null),
        ...edits.get(key(target)),
      };
    },
  };
}

export function newRelease(chart: Chart, username = ''): Release {
  const { title, designer, artist } = chart.metadata;
  return {
    title,
    score: '',
    user: designer || username,
    composer: artist,
    difficulty: 'expert',
    level: 26,
    choice: 'auto',
    description: '',
    previewStartSec: null,
    zone: 'beginner',
    originalTitle: '',
    translatedTitle: '',
    format: 'ogg',
  };
}

// Follow edits made in the property inspector unless the author explicitly
// overrode the corresponding field in the publish dialog.
export function syncDetails(
  fields: Release,
  prev: Chart['metadata'],
  next: Chart['metadata'],
): Release {
  const result = { ...fields };
  for (const [property, field] of [
    ['title', 'title'],
    ['designer', 'user'],
    ['artist', 'composer'],
  ] as const) {
    if (prev[property] !== next[property] && (!fields[field] || fields[field] === prev[property]))
      result[field] = next[property];
  }
  return result;
}

// Only read conventional files in one folder, never a path or URL supplied by the manifest.
export async function readPackage(file: File, signal: AbortSignal, reviewed?: Target['fields']) {
  const zip = await openZip(file, signal);
  let data: unknown;
  const text = await (await zip.get('manifest.json', 'application/json')).text();
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw Error(tr('无法解析 manifest.json。'));
  }
  if (!data || typeof data !== 'object' || Array.isArray(data))
    throw Error(tr('谱面包清单格式不正确。'));
  const manifest = data as Record<string, unknown>;
  if (reviewed) {
    const {
      difficulty,
      title,
      scoreTitle,
      playLevel,
      isPlus,
      composer,
      singer,
      lyricist,
      arranger,
    } = reviewed;
    Object.assign(manifest, {
      musicDifficultyType: difficulty,
      title,
      scoreTitle,
      playLevel,
      isPlus,
      composer,
      singer,
      lyricist,
      arranger,
    });
  }
  function field(key: string, max = 128) {
    const value = manifest[key] ?? '';
    if (typeof value !== 'string' || Array.from(value).length > max)
      throw Error(tr('清单字段无效：') + key);
    return value;
  }
  function seconds(key: string) {
    const n = manifest[key] ?? 0;
    if (typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > 86400)
      throw Error(tr('清单时间无效：') + key);
    return n;
  }
  function media(pattern: RegExp, label: string) {
    const matches = zip.names.filter((x) => pattern.test(x));
    if (matches.length !== 1) throw Error(tr('谱面包需包含且仅包含一个') + label + '。');
    return matches[0];
  }
  const audioName = media(/^audio\.(mp3|wav|ogg)$/, tr('音频'));
  const coverName = media(/^jacket\.(jpe?g|png)$/, tr('封面'));
  const filler = seconds('fillerSec'),
    title = field('title'),
    composer = field('composer'),
    user = field('userName', 64);
  const level = manifest.playLevel,
    difficulty = field('musicDifficultyType').toLowerCase();
  if (
    (manifest.isPlus !== undefined && typeof manifest.isPlus !== 'boolean') ||
    !title.trim() ||
    typeof level !== 'number' ||
    !Number.isSafeInteger(level) ||
    level < 1 ||
    level > 2147483647 ||
    !difficulties.some((d) => d === difficulty)
  )
    throw Error(tr('请检查清单的曲名、难度和定数。'));
  const scoreFile = await zip.get('score.json', 'application/json');
  const source = await readChart(scoreFile);
  if (source.kind !== 'Maker JSON') throw Error(tr('社区 ZIP 中的 score.json 应为 Maker 格式。'));
  // Maker timestamps are relative to the score origin. The editor clock uses milliseconds
  // subtracted from beat time, whereas the app adds fillerSec seconds to it.
  const chart = asEditorChart({
    ...source.chart,
    metadata: {
      ...source.chart.metadata,
      title,
      artist: composer,
      designer: user,
      offset_ms: filler === 0 ? 0 : -1000 * filler,
      music_file: audioName,
      jacket_file: coverName,
    },
  });
  const cover = await zip.get(coverName, coverName.endsWith('.png') ? 'image/png' : 'image/jpeg');
  const audio = await zip.get(
    audioName,
    audioName.endsWith('.mp3')
      ? 'audio/mpeg'
      : audioName.endsWith('.wav')
        ? 'audio/wav'
        : 'audio/ogg',
  );
  const video = zip.names.includes('video.mp4')
    ? await zip.get('video.mp4', 'video/mp4')
    : undefined;
  signal.throwIfAborted();
  const details: Release = {
    ...newRelease(chart),
    title,
    composer,
    user,
    score: field('scoreTitle'),
    lyricist: field('lyricist'),
    arranger: field('arranger'),
    singer: field('singer'),
    collaborationLabel: field('collaborationLabel'),
    description: field('description', 2000),
    difficulty,
    level,
    isPlus: manifest.isPlus === true,
    previewStartSec: manifest.previewStartTimeSec == null ? null : seconds('previewStartTimeSec'),
    choice: 'none',
    cover,
    originalAudio: audio,
    video,
    source: {
      chart,
      id: typeof manifest.id === 'string' ? manifest.id : '',
      score: scoreFile,
      cover,
    },
  };
  return { chart, details, audio };
}
