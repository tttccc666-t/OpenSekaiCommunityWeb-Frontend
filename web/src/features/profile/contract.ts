import { tr } from '../../i18n';
export interface EditableProfile {
  viewerId: number;
  username: string;
  bio: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  version: string;
  artistUrl: string | null;
}
function media(value: unknown): value is string | null {
  if (value === null) return true;
  if (
    typeof value !== 'string' ||
    !value ||
    value.length > 4096 ||
    /[\\\u0000-\u0020\u007f]/.test(value)
  )
    return false;
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.hash;
  } catch {
    return false;
  }
}
export function parseEditableProfile(value: unknown, userId: number): EditableProfile {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new Error(tr('个人资料格式异常，请重新加载。'));
  const row = value as Record<string, unknown>;
  if (
    Object.keys(row).length !== 7 ||
    row.viewerId !== userId ||
    !Number.isSafeInteger(row.viewerId) ||
    typeof row.username !== 'string' ||
    !row.username.trim() ||
    Array.from(row.username).length > 32 ||
    /[\u0000-\u001f\u007f]/.test(row.username) ||
    typeof row.bio !== 'string' ||
    Array.from(row.bio).length > 2000 ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(row.bio) ||
    !media(row.avatarUrl) ||
    !media(row.bannerUrl) ||
    typeof row.version !== 'string' ||
    !/^[a-f0-9]{64}$/.test(row.version) ||
    (row.artistUrl !== null && row.artistUrl !== `/next/artist?id=${userId}`)
  )
    throw new Error(tr('个人资料格式异常，请重新加载。'));
  return Object.freeze({ ...row }) as unknown as EditableProfile;
}
export type ProfileMedia = 'avatar' | 'banner';
export function profileFileProblem(file: Pick<File, 'size' | 'type'>, kind: ProfileMedia): string {
  if (!Number.isSafeInteger(file.size) || file.size < 16) return tr('请选择有效的图片文件。');
  if (file.size > (kind === 'avatar' ? 10 : 40) * 1024 * 1024)
    return kind === 'avatar' ? tr('头像不能超过 10MB。') : tr('头图不能超过 40MB。');
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
    return tr('请选择 JPG、PNG 或 WebP 图片，不支持 SVG。');
  return '';
}
