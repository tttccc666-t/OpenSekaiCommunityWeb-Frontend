import { tr } from '../../i18n';
import { parseCampaignCss } from '../community/campaignCss';
import { eventFontRef, isEventDesign, type EventDesign } from '../community/eventDesign';
import { reactive, ref, onScopeDispose, watch } from 'vue';
import { requestJson, RequestError } from '../../lib/http';
import {
  chapterSlots,
  eventImage,
  isTitlePlacement,
  isTitleSlots,
  type EventMode,
  type TitleSlot,
} from '../community/eventProfile';
import type { EventItem } from './contract';

type MediaKind = 'banner' | 'title' | 'audio' | 'cover' | 'teaser' | 'font';
function artwork(kind: MediaKind, reference = '', url = '') {
  return {
    kind,
    label: {
      banner: tr('活动头图'),
      teaser: tr('预告头图'),
      font: tr('自定义字体'),
      title: tr('标题图片'),
      audio: tr('指定音频'),
      cover: tr('曲目封面'),
    }[kind],
    reference,
    url,
    error: '',
    file: null as File | null,
  };
}
type Artwork = ReturnType<typeof artwork>;
export function clearArt(art: Artwork) {
  if (art.file && art.url.startsWith('blob:')) URL.revokeObjectURL(art.url);
  Object.assign(art, artwork(art.kind));
}
export function validRef(value: unknown, kind: MediaKind): boolean {
  if (kind === 'font') return value === '' || eventFontRef(value);
  if (kind === 'teaser') return validRef(value, 'banner');
  if (kind === 'audio' || kind === 'cover') {
    const ext = kind === 'audio' ? 'mp3|ogg|wav' : 'jpg|png';
    return (
      typeof value === 'string' &&
      (value === '' ||
        new RegExp('^event:[1-9][0-9]{0,15}/' + kind + '-[a-f0-9]{32}[.](?:' + ext + ')$').test(
          value,
        ))
    );
  }
  return (
    typeof value === 'string' &&
    (value === '' ||
      eventImage(value) ||
      new RegExp('^event:[1-9][0-9]{0,15}/' + kind + '-[a-f0-9]{32}[.](?:jpg|png|webp)$').test(
        value,
      ))
  );
}
export function chooseArt(art: Artwork, input: HTMLInputElement) {
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  stageArt(art, file);
}
export function stageArt(art: Artwork, file: File) {
  // Some browsers leave WebP MIME empty. The server still checks the actual bytes.
  const knownImage = ['image/png', 'image/webp', 'image/jpeg'].includes(file.type);
  const unknownType = !file.type || file.type === 'application/octet-stream';
  if (art.kind === 'font') {
    if (!/\.(woff2?|ttf|otf)$/i.test(file.name) || file.size < 12 || file.size > 12582912) {
      art.error = tr('请选择 12 MiB 内的 WOFF2、WOFF、TTF 或 OTF 字体。');
      return;
    }
  } else if (art.kind === 'audio') {
    if (!/\.(wav|mp3|ogg)$/i.test(file.name) || !file.size || file.size > 33554432) {
      art.error = tr('请选择 32 MiB 内的 MP3、OGG 或 WAV 音频。');
      return;
    }
  } else if (art.kind === 'cover') {
    if (!/\.(jpe?g|png)$/i.test(file.name) || !file.size || file.size > 8388608) {
      art.error = tr('请选择 8 MiB 内的 JPG 或 PNG 封面。');
      return;
    }
  } else if (
    (!knownImage && !(unknownType && /\.(?:png|webp|jpe?g)$/i.test(file.name))) ||
    file.size === 0 ||
    file.size > 10485760
  ) {
    art.error = art.label + tr('未更换，请选择 10 MiB 内的 PNG、WebP 或 JPEG 图片。');
    return;
  }
  clearArt(art);
  art.file = file;
  art.url = URL.createObjectURL(file);
}
type TrackDraft = { title: string; audio: Artwork; cover: Artwork };
export function selectedTracks(draft: EventDraft) {
  if (draft.mode !== 'limited') return [];
  const titles = [
    ...new Set(
      draft.songs
        .split(/\r?\n/)
        .map((t) => t.trim())
        .filter(Boolean),
    ),
  ];
  return titles.slice(0, 12).flatMap((title) => draft.tracks.get(title) ?? []);
}
function eventDraft(item?: EventItem) {
  const p = item?.profile;
  // Keep the attachment independent of regenerated designs and model payloads.
  const campaign: EventDesign | undefined = isEventDesign(p?.campaign)
    ? JSON.parse(JSON.stringify(p.campaign))
    : undefined;
  const font = campaign?.font;
  if (campaign) delete campaign.font;
  const tracks = new Map<string, TrackDraft>();
  for (const row of p?.tracks ?? []) {
    tracks.set(row.title, {
      title: row.title,
      audio: artwork('audio', row.audioRef, row.audioUrl),
      cover: artwork('cover', row.coverRef, row.coverUrl),
    });
  }
  return {
    tracks,
    hadTracks: !!p?.tracks?.length,
    registrationOpensAt: item?.registrationOpensAt?.replace(' ', 'T') ?? '',
    hadRegistration: !!item?.registrationOpensAt,
    registrationCount: item?.registrationCount ?? 0,
    hadPolicy: !!item?.policy,
    hadTeaser: !!p?.teaserBannerRef,
    teaser: artwork('teaser', p?.teaserBannerRef ?? p?.teaserBannerUrl, p?.teaserBannerUrl),
    policy: {
      // Legacy limited events had one date for both releases. Empty is an explicit immediate release.
      revealAt: (item?.policy?.themeRevealAt ?? item?.policy?.revealAt ?? '').replace(' ', 'T'),
      songsRevealAt: (p?.mode === 'limited'
        ? (item?.policy?.songsRevealAt ?? item?.policy?.revealAt ?? '')
        : ''
      ).replace(' ', 'T'),
      teaserTitle: item?.policy?.teaserTitle ?? '',
      newOnly: item?.policy?.newOnly ?? false,
      sealed: item?.policy?.sealed ?? false,
      entryLimit: item?.policy?.entryLimit ?? 0,
    },
    mode: (p?.mode ?? 'open') as EventMode,
    theme: p?.theme ?? '',
    songs: p?.songs.join('\n') ?? '',
    rulesMarkdown: p?.rulesMarkdown ?? '',
    campaign,
    font: artwork('font', font?.reference, p?.fontUrl),
    fontScope: font?.scope ?? 'title',
    titlePlacement: p?.titlePlacement ? { ...p.titlePlacement } : undefined,
    titleSlots: (p?.titleSlots?.slice() ?? ['hero']) as TitleSlot[],
    hadLayout: !!(p?.campaign || p?.titlePlacement || p?.titleSlots),
    hasEntries: item?.hasEntries ?? false,
    banner: artwork('banner', p?.bannerRef ?? p?.bannerUrl, p?.bannerUrl),
    logo: artwork('title', p?.titleImageRef ?? p?.titleImageUrl, p?.titleImageUrl),
  };
}
export type EventDraft = ReturnType<typeof eventDraft>;
async function upload(art: Artwork, csrf: string, signal: AbortSignal) {
  const file = art.file;
  if (!file || (art.kind === 'font' && art.reference)) return;
  if (!crypto.subtle) throw Error(tr('图片上传需要 HTTPS 安全环境。'));
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
  if (signal.aborted) return;
  const data = await requestJson<{ reference: string; url: string }>(
    '/web-api/profile.php?event_media=' + (art.kind === 'teaser' ? 'banner' : art.kind),
    {
      method: 'POST',
      body: file,
      signal,
      redirect: 'error',
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-OJSK-Action': 'event-media',
        'X-CSRF-Token': csrf,
        'X-File-SHA256': Array.from(hash, (n) => n.toString(16).padStart(2, '0')).join(''),
      },
    },
  );
  if (signal.aborted) return;
  if (
    !eventImage(data.url) ||
    !validRef(data.reference, art.kind) ||
    !data.reference.startsWith('event:')
  )
    throw new Error(tr('图片上传响应异常，请重试。'));
  if (art.kind === 'font') {
    // Keep the local preview until save/reset, never use the signed upload URL in CSS.
    art.reference = data.reference;
    return;
  }
  clearArt(art);
  art.reference = data.reference;
  art.url = data.url;
}
export function useEventDraft() {
  const settings = reactive(eventDraft());
  // Key by exact title, never index: pasting or reordering a list cannot move
  // a recording to a different song. Retain staged files while editing names.
  watch(
    () => [settings.songs, settings.tracks] as const,
    ([songs, tracks]) => {
      const titles = new Set(
        songs
          .split(/\r?\n/)
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 12),
      );
      for (const [key, row] of tracks) {
        if (!titles.has(key) && !row.audio.url && !row.cover.url) tracks.delete(key);
      }
      for (const title of titles)
        if (!tracks.has(title))
          tracks.set(title, { title, audio: artwork('audio'), cover: artwork('cover') });
    },
    { flush: 'sync' },
  );
  const uploading = ref(false),
    mediaError = ref('');
  let controller: AbortController | undefined;
  function reset(item?: EventItem) {
    controller?.abort();
    controller = undefined;
    clearArt(settings.banner);
    clearArt(settings.teaser);
    clearArt(settings.logo);
    clearArt(settings.font);
    for (const row of settings.tracks.values()) {
      clearArt(row.audio);
      clearArt(row.cover);
    }
    Object.assign(settings, eventDraft(item));
    mediaError.value = '';
    uploading.value = false;
  }
  onScopeDispose(() => reset());
  function cancelUpload() {
    if (!controller) return;
    controller.abort();
    controller = undefined;
    uploading.value = false;
    mediaError.value = tr('已停止上传，活动尚未保存。已传成功的图片可继续使用。');
  }
  function serializeLayout(omitCss = false) {
    const { campaign, titlePlacement, logo } = settings;
    const hasImage = !!(logo.reference || logo.file);
    // Only save sections still present after replacing or removing a design.
    const slots = settings.titleSlots.filter(
      (slot) =>
        !slot.startsWith('chapter-') ||
        chapterSlots.slice(0, campaign?.sections.length ?? 0).some((key) => key === slot),
    );
    const titleSlots = hasImage && !(slots.length === 1 && slots[0] === 'hero') ? slots : undefined;
    const placement = hasImage ? titlePlacement : undefined;
    return campaign || placement || titleSlots
      ? JSON.stringify({
          ...campaign,
          font:
            campaign && settings.font.reference
              ? { scope: settings.fontScope, reference: settings.font.reference }
              : undefined,
          ...(omitCss && { css: undefined }),
          titlePlacement: placement,
          titleSlots,
        })
      : '';
  }
  async function prepare(csrf?: string) {
    if (uploading.value) return false;
    mediaError.value = '';
    if (
      !isTitleSlots(settings.titleSlots) ||
      (settings.titlePlacement && !isTitlePlacement(settings.titlePlacement))
    ) {
      mediaError.value = tr('请检查标题图的位置和大小。');
      return false;
    }
    if (settings.campaign) {
      const issue = parseCampaignCss(settings.campaign.css).error;
      if (
        issue ||
        !isEventDesign(settings.campaign) ||
        new TextEncoder().encode(serializeLayout(true)).length > 16384
      ) {
        mediaError.value = issue
          ? tr('宣传页 CSS：') + issue
          : tr('请检查宣传页文案和排版，除 CSS 外不超过 16 KiB。');
        return false;
      }
    }
    const images = [
      settings.banner,
      settings.logo,
      ...(settings.campaign ? [settings.font] : []),
      ...(settings.mode !== 'open' && settings.policy.revealAt ? [settings.teaser] : []),
      ...selectedTracks(settings).flatMap((t) => [t.audio, t.cover]),
    ];
    if (images.some((art) => !validRef(art.reference, art.kind))) {
      mediaError.value = tr('请使用有效的 HTTPS 图片直链。');
      return false;
    }
    if (!images.some((art) => art.file)) return true;
    if (!csrf) {
      mediaError.value = tr('登录状态已失效，请重新登录。');
      return false;
    }
    const request = new AbortController();
    controller = request;
    const signal = request.signal;
    let timer: ReturnType<typeof setTimeout> | undefined;
    uploading.value = true;
    try {
      for (const art of images)
        if (!signal.aborted && art.file) {
          timer = setTimeout(() => request.abort(), 180000);
          await upload(art, csrf, signal);
          clearTimeout(timer);
        }
      return !signal.aborted;
    } catch (reason) {
      if (!signal.aborted)
        mediaError.value =
          reason instanceof RequestError || reason instanceof Error
            ? reason.message
            : tr('活动图片上传失败。');
      return false;
    } finally {
      clearTimeout(timer);
      if (controller === request) {
        if (signal.aborted) mediaError.value = tr('上传超时，活动尚未保存。请检查网络后重试。');
        uploading.value = false;
        controller = undefined;
      }
    }
  }
  function fields() {
    const s = settings;
    const themeRevealAt = s.mode === 'open' ? '' : s.policy.revealAt;
    const songsRevealAt = s.mode === 'limited' ? s.policy.songsRevealAt : '';
    const revealAt = themeRevealAt > songsRevealAt ? themeRevealAt : songsRevealAt;
    const layout = serializeLayout();
    const tracks = selectedTracks(s)
      .filter((t) => t.audio.reference || t.cover.reference)
      .map((t) => [t.title, t.audio.reference, t.cover.reference]);
    return {
      ...(tracks.length || s.hadTracks ? { tracks: JSON.stringify(tracks) } : {}),
      ...(s.registrationOpensAt || s.hadRegistration
        ? { registrationOpensAt: s.registrationOpensAt }
        : {}),
      ...(s.hadPolicy || s.policy.sealed || s.policy.newOnly || s.policy.entryLimit || revealAt
        ? {
            sealed: s.policy.sealed,
            newOnly: s.policy.newOnly,
            revealAt,
            ...(s.mode === 'limited' ? { themeRevealAt, songsRevealAt } : {}),
            teaserTitle: s.mode === 'open' || !s.policy.revealAt ? '' : s.policy.teaserTitle.trim(),
            ...(s.mode !== 'open' && s.policy.revealAt && (s.hadTeaser || s.teaser.reference)
              ? { teaserBannerUrl: s.teaser.reference }
              : {}),
            entryLimit: Number(s.policy.entryLimit),
          }
        : {}),
      mode: s.mode,
      theme: s.mode === 'theme' ? s.theme : '',
      songs: s.mode === 'limited' ? s.songs : '',
      rulesMarkdown: s.rulesMarkdown,
      ...(layout || s.hadLayout ? { campaign: layout } : {}),
      bannerUrl: s.banner.reference,
      titleImageUrl: s.logo.reference,
    };
  }
  return { settings, mediaError, uploading, reset, prepare, cancelUpload, fields };
}
