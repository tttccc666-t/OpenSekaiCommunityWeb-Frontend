import { tr } from '../../i18n';
import { parseCampaignCss } from '../community/campaignCss';
import { isEventDesign, type EventDesign } from '../community/eventDesign';
import { reactive, ref, onScopeDispose } from 'vue';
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

type MediaKind = 'banner' | 'title';
function artwork(kind: MediaKind, reference = '', url = '') {
  return {
    kind,
    label: kind === 'banner' ? tr('活动头图') : tr('标题图片'),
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
export function validRef(value: unknown, kind: MediaKind) {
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
  if (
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
function eventDraft(item?: EventItem) {
  const p = item?.profile;
  return {
    mode: (p?.mode ?? 'open') as EventMode,
    theme: p?.theme ?? '',
    songs: p?.songs.join('\n') ?? '',
    rulesMarkdown: p?.rulesMarkdown ?? '',
    campaign: (isEventDesign(p?.campaign) ? JSON.parse(JSON.stringify(p.campaign)) : undefined) as
      | EventDesign
      | undefined,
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
  if (!file) return;
  if (!crypto.subtle) throw Error(tr('图片上传需要 HTTPS 安全环境。'));
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
  if (signal.aborted) return;
  const data = await requestJson<{ reference: string; url: string }>(
    '/web-api/profile.php?event_media=' + art.kind,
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
  clearArt(art);
  art.reference = data.reference;
  art.url = data.url;
}
export function useEventDraft() {
  const settings = reactive(eventDraft());
  const uploading = ref(false),
    mediaError = ref('');
  let controller: AbortController | undefined;
  function reset(item?: EventItem) {
    controller?.abort();
    controller = undefined;
    clearArt(settings.banner);
    clearArt(settings.logo);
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
  function serializeLayout() {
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
      ? JSON.stringify({ ...campaign, titlePlacement: placement, titleSlots })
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
        new TextEncoder().encode(serializeLayout()).length > 16384
      ) {
        mediaError.value = issue
          ? tr('宣传页 CSS：') + issue
          : tr('请检查宣传页文案和排版，总大小不超过 16 KiB。');
        return false;
      }
    }
    const images = [settings.banner, settings.logo];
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
    const timer = setTimeout(() => request.abort(), 180000);
    uploading.value = true;
    try {
      for (const art of images) if (!signal.aborted) await upload(art, csrf, signal);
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
    const layout = serializeLayout();
    return {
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
