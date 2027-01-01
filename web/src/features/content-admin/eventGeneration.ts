import { tr } from '../../i18n';
import { themeReleasesFirst } from '../community/eventPolicy';
import { parseCampaignCss } from '../community/campaignCss';
import { postJson, RequestError } from '../../lib/http';
import { isEventDesign, type EventDesign } from '../community/eventDesign';
import { requestKey } from './contract';
import type { EventDraft } from './eventDraft';

export const tasks = {
  summary: {
    get generate() {
      return tr('生成简介');
    },
    get apply() {
      return tr('使用简介');
    },
    get prompt() {
      return tr('用 Gemini 写简介');
    },
  },
  campaign: {
    get generate() {
      return tr('设计宣传页');
    },
    get apply() {
      return tr('使用宣传页');
    },
    get prompt() {
      return tr('描述宣传页风格');
    },
  },
  stylesheet: {
    get generate() {
      return tr('生成 CSS');
    },
    get apply() {
      return tr('使用样式表');
    },
    get prompt() {
      return tr('描述想要的配色、排版或手机样式');
    },
  },
  teaser: {
    get generate() {
      return tr('生成预告头图');
    },
    get apply() {
      return tr('使用预告头图');
    },
    get prompt() {
      return tr('只描述预告氛围，不要写入未公布的曲名或主题');
    },
  },
  banner: {
    get generate() {
      return tr('生成头图');
    },
    get apply() {
      return tr('使用头图');
    },
    get prompt() {
      return tr('描述头图画面');
    },
  },
  title: {
    get generate() {
      return tr('生成标题图');
    },
    get apply() {
      return tr('使用标题图');
    },
    get prompt() {
      return tr('描述标题字样式');
    },
  },
} as const;
export type Task = keyof typeof tasks;
export type Target = 'summary' | 'art' | 'teaser' | 'campaign';
export type ReviewTarget = Target | 'patch';
export type AssistantContext = {
  draft: EventDraft;
  csrf?: string;
  locked: boolean;
  title: string;
  startsAt: string;
  endsAt: string;
  summary: string;
};
export type Proposal =
  | { kind: 'summary'; text: string }
  | { kind: 'campaign' | 'stylesheet'; design: EventDesign; warning: string }
  | { kind: 'banner' | 'title' | 'teaser'; file: File; url: string; warning: string };

// Older image models render the requested white lettering on a green matte.
// Require a green background around the edges before touching the foreground.
export function unmatte(pixels: Uint8ClampedArray, width: number, height: number) {
  const green = (i: number) => pixels[i + 1]! - Math.max(pixels[i]!, pixels[i + 2]!);
  let matches = 0,
    total = 0;
  for (let y = 0; y < height; y += Math.max(1, height >> 6)) {
    for (let x = 0; x < width; x += Math.max(1, width >> 6)) {
      if (y > 0.08 * height && y < 0.92 * height && x > 0.08 * width && x < 0.92 * width) continue;
      const i = (y * width + x) * 4;
      matches += Number(green(i) > 115 && pixels[i + 3]! > 230);
      total++;
    }
  }
  if (matches < total * 0.68) return false;
  for (let i = 0; i < pixels.length; i += 4) {
    const spill = green(i);
    if (spill < 18) continue;
    const alpha = Math.max(0, 1 - (spill - 18) / 182);
    pixels[i + 3] = Math.round(pixels[i + 3]! * alpha);
    pixels[i + 1] = Math.max(pixels[i]!, pixels[i + 2]!);
  }
  return true;
}
async function imageDraft(
  kind: 'banner' | 'title' | 'teaser',
  response: Record<string, unknown>,
  signal: AbortSignal,
): Promise<Proposal> {
  const { base64, mime, removeGreen } = response;
  const err = new Error(tr('生成图片无效或超过 10 MiB，已保留原图。'));
  if (
    typeof base64 !== 'string' ||
    base64.length > 13981016 ||
    typeof mime !== 'string' ||
    !['image/png', 'image/jpeg', 'image/webp'].includes(mime) ||
    typeof removeGreen !== 'boolean'
  )
    throw err;
  let blob: Blob;
  try {
    blob = new Blob([Uint8Array.from(atob(base64), (s) => s.charCodeAt(0))], { type: mime });
  } catch {
    throw err;
  }
  if (!blob.size || blob.size > 10485760) throw err;
  const image = new Image();
  image.src = URL.createObjectURL(blob);
  let warning = '';
  try {
    await image.decode();
    signal.throwIfAborted();
    const width = image.naturalWidth,
      height = image.naturalHeight;
    if (!width || !height || width > 8192 || height > 8192 || width * height > 33554432) throw err;
    if (kind === 'title' && removeGreen) {
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 3072 / Math.max(width, height));
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw err;
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
      if (unmatte(frame.data, canvas.width, canvas.height)) {
        ctx.putImageData(frame, 0, 0);
        const result = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/png'),
        );
        if (!result || result.size > 10485760) throw err;
        blob = result;
      } else warning = tr('没有检测到统一绿幕，已保留原图。请检查背景是否遮住头图。');
    }
  } catch {
    throw err;
  } finally {
    URL.revokeObjectURL(image.src);
  }
  signal.throwIfAborted();
  const file = new File([blob], kind + '.' + blob.type.slice(6), { type: blob.type });
  return { kind, file, url: URL.createObjectURL(file), warning };
}
export async function generate(
  kind: Task,
  draft: EventDraft,
  title: string,
  summary: string,
  brief: string,
  csrf: string | undefined,
  signal: AbortSignal,
): Promise<Proposal> {
  if (!csrf) throw new Error(tr('请重新登录管理员账号。'));
  if (kind === 'teaser') {
    title = draft.policy.teaserTitle.trim() || tr('活动预告');
    summary = '';
  }
  if (!title.trim()) throw new Error(tr('请先填写活动标题。'));
  if (kind !== 'teaser' && draft.mode === 'theme' && !draft.theme.trim())
    throw new Error(tr('请填写创作主题，方便设计活动。'));
  if (kind !== 'teaser' && draft.mode === 'limited' && !draft.songs.trim())
    throw new Error(tr('请先填写指定曲目。'));
  const embargo =
    kind !== 'teaser' &&
    draft.mode === 'limited' &&
    themeReleasesFirst(draft.policy.revealAt, draft.policy.songsRevealAt);
  if (kind === 'stylesheet' && !draft.campaign) throw new Error(tr('请先创建活动宣传页。'));
  const data = await postJson<Record<string, unknown>>(
    '/web-api/content-admin.php',
    {
      resource: 'events',
      action: 'generate',
      kind,
      csrf,
      requestId: requestKey(),
      title,
      mode: kind === 'teaser' ? 'open' : embargo ? 'limited-preview' : draft.mode,
      theme: kind !== 'teaser' && draft.mode === 'theme' ? draft.theme : '',
      songs: kind !== 'teaser' && !embargo && draft.mode === 'limited' ? draft.songs : '',
      summary,
      brief,
    },
    'content-admin',
    signal,
  ).catch((error: unknown) => {
    if (
      error instanceof RequestError &&
      (error.code === 'INCOMPLETE_RESPONSE' ||
        (error.code === 'NON_JSON_RESPONSE' && error.status >= 500))
    )
      throw new Error(
        tr('未收到完整的生成结果（HTTP') +
          ' ' +
          error.status +
          tr('）。原稿已保留，服务端可能已计费，请勿连续重试。'),
      );
    throw error;
  });
  signal.throwIfAborted();
  if (data.kind === kind) {
    if (
      kind === 'summary' &&
      typeof data.text === 'string' &&
      data.text.trim() &&
      Array.from(data.text).length <= 2000
    )
      return { kind, text: data.text };
    const warning = typeof data.warning === 'string' ? data.warning : '';
    if (kind === 'campaign' && isEventDesign(data.design) && !data.design.font)
      return { kind, design: data.design, warning };
    if (
      kind === 'stylesheet' &&
      draft.campaign &&
      typeof data.css === 'string' &&
      parseCampaignCss(data.css).count
    )
      return { kind, design: { ...draft.campaign, css: data.css }, warning };
    if (kind === 'title' || kind === 'banner' || kind === 'teaser')
      return imageDraft(kind, data, signal);
  }
  throw new Error(tr('生成内容不完整，原稿已保留。'));
}
