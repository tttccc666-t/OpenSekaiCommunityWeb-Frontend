import { tr } from '../../i18n';
import { validAccess, type StaffAccess } from './staff';
export interface AccountUser {
  id: number;
  username: string;
  email: string;
  avatarUrl: string | null;
  hasPassword: boolean;
  isAdmin: boolean;
  isOwner: boolean;
  staff?: StaffAccess;
  artistUrl: string | null;
  createdAt: string;
}
export interface AccountSession {
  ban?: { until: number | null };
  user: AccountUser | null;
  csrf: string;
  turnstile: { siteKey: string };
  capabilities: {
    passwordLogin: true;
    emailCode: boolean;
    registration: boolean;
    passwordReset: boolean;
    github: boolean;
    sonolus?: true;
  };
}
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown, maximum: number): value is string =>
  typeof value === 'string' && value.length <= maximum && !/[\u0000-\u001f]/.test(value);
const exact = (value: Record<string, unknown>, names: string[]) =>
  Object.keys(value).length === names.length && names.every((name) => name in value);
export function isAvatarUrl(value: unknown): value is string | null {
  if (value === null) return true;
  if (!text(value, 4096) || !value || /[\\\s]/.test(value)) return false;
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.hash;
  } catch {
    return false;
  }
}
export function parseAccountSession(value: unknown): AccountSession {
  const invalid = () => new Error(tr('账户数据格式异常，请重新检查登录状态。'));
  if (
    !object(value) ||
    !exact(value, [
      'user',
      'csrf',
      'turnstile',
      'capabilities',
      ...('ban' in value ? ['ban'] : []),
    ]) ||
    ('ban' in value &&
      (value.user !== null ||
        !object(value.ban) ||
        !exact(value.ban, ['until']) ||
        (value.ban.until !== null &&
          (!Number.isSafeInteger(value.ban.until) ||
            Number(value.ban.until) < 1 ||
            Number(value.ban.until) > 253402300799)))) ||
    typeof value.csrf !== 'string' ||
    !/^[a-f0-9]{48,128}$/.test(value.csrf) ||
    !object(value.turnstile) ||
    !exact(value.turnstile, ['siteKey']) ||
    typeof value.turnstile.siteKey !== 'string' ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(value.turnstile.siteKey) ||
    !object(value.capabilities) ||
    !exact(value.capabilities, [
      'passwordLogin',
      'emailCode',
      'registration',
      'passwordReset',
      'github',
      ...(value.capabilities.sonolus === true ? ['sonolus'] : []),
    ]) ||
    value.capabilities.passwordLogin !== true ||
    ['emailCode', 'registration', 'passwordReset', 'github'].some(
      (key) => typeof (value.capabilities as Record<string, unknown>)[key] !== 'boolean',
    )
  )
    throw invalid();
  let user: AccountUser | null = null;
  if (value.user !== null) {
    const u = value.user;
    if (
      !object(u) ||
      !exact(u, [
        'id',
        'username',
        'email',
        'avatarUrl',
        'hasPassword',
        'isAdmin',
        'isOwner',
        ...('staff' in u ? ['staff'] : []),
        'artistUrl',
        'createdAt',
      ]) ||
      !Number.isSafeInteger(u.id) ||
      Number(u.id) < 1 ||
      !text(u.username, 128) ||
      !u.username.trim() ||
      !text(u.email, 254) ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(u.email) ||
      !isAvatarUrl(u.avatarUrl) ||
      ['hasPassword', 'isAdmin', 'isOwner'].some((name) => typeof u[name] !== 'boolean') ||
      ('staff' in u && (!u.isAdmin || !validAccess(u.staff))) ||
      (u.isOwner && !u.isAdmin) ||
      !(u.artistUrl === null || u.artistUrl === `/next/artist?id=${u.id}`) ||
      !text(u.createdAt, 40) ||
      !/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:?\d{2})?$/.test(u.createdAt)
    )
      throw invalid();
    user = Object.freeze({ ...u }) as unknown as AccountUser;
  }
  return Object.freeze({
    user,
    ...(value.ban ? { ban: Object.freeze({ ...value.ban }) } : {}),
    csrf: value.csrf,
    turnstile: Object.freeze({ siteKey: value.turnstile.siteKey }),
    capabilities: Object.freeze({ ...value.capabilities }),
  }) as AccountSession;
}

export function parseGithubAuthorization(value: unknown): string {
  if (!object(value) || !exact(value, ['authorizeUrl']) || !text(value.authorizeUrl, 4096))
    throw new Error(tr('GitHub 授权地址格式异常，请重新发起登录。'));
  const url = new URL(value.authorizeUrl);
  if (
    url.origin !== 'https://github.com' ||
    url.pathname !== '/login/oauth/authorize' ||
    url.username ||
    url.password ||
    url.hash ||
    !/^[a-f0-9]{64}$/.test(url.searchParams.get('state') ?? '') ||
    url.searchParams.get('code_challenge_method') !== 'S256' ||
    !/^[A-Za-z0-9_-]{43}$/.test(url.searchParams.get('code_challenge') ?? '')
  )
    throw new Error(tr('GitHub 授权地址格式异常，请重新发起登录。'));
  return url.href;
}

/** The callback never exposes provider descriptions, codes or tokens. */
export function githubCallbackMessage(value: unknown): string {
  if (typeof value !== 'string') return '';
  return (
    (
      {
        get cancelled() {
          return tr('你取消了 GitHub 授权，可以重新登录或使用邮箱登录。');
        },
        get expired() {
          return tr('GitHub 登录请求已过期或登录状态已变更，请重新发起登录。');
        },
        get conflict() {
          return tr('账号关联存在冲突，请使用原账号登录并通过工单联系管理员。');
        },
        'email-required': tr('GitHub 未提供已验证邮箱，请检查邮箱验证和应用的邮箱读取权限。'),
        get denied() {
          return tr('此账号或邮箱暂不可用，请联系管理员。');
        },
        get unavailable() {
          return tr('GitHub 授权未完成或连接暂时不可用，请重新发起登录。');
        },
      } as Record<string, string>
    )[value] ?? ''
  );
}

export type EmailPurpose = 'login' | 'register' | 'reset';
export interface EmailChallenge {
  challengeId: string;
  email: string;
  purpose: EmailPurpose;
  expiresAt: number;
  retryAfter: 60;
  message: string;
}
/** A send acknowledgement is not a login/session and is bound to its exact
 * target. Keep challenge IDs and entered codes in component memory only. */
export function parseEmailChallenge(
  value: unknown,
  email: string,
  purpose: EmailPurpose,
): EmailChallenge {
  if (
    !object(value) ||
    !exact(value, ['challengeId', 'email', 'purpose', 'expiresAt', 'retryAfter', 'message']) ||
    typeof value.challengeId !== 'string' ||
    !/^[a-f0-9]{64}$/.test(value.challengeId) ||
    value.email !== email.trim().toLowerCase() ||
    value.purpose !== purpose ||
    typeof value.expiresAt !== 'number' ||
    !Number.isSafeInteger(value.expiresAt) ||
    value.expiresAt < 1 ||
    value.retryAfter !== 60 ||
    !text(value.message, 600)
  )
    throw new Error(tr('验证码数据格式异常，请重新申请。'));
  return Object.freeze({ ...value }) as unknown as EmailChallenge;
}

/** Only known Vue routes can be a post-login destination. Never trust a URL
 * supplied through an OAuth/return query or resolve it against document.baseURI. */
export function accountDestination(value: unknown): string {
  if (typeof value !== 'string' || /[\\\u0000-\u0020]/.test(value)) return '/account';
  try {
    const base = 'https://local.invalid';
    const url = new URL(value, base);
    if (
      !value.startsWith('/') ||
      value.startsWith('//') ||
      url.origin !== base ||
      ![
        '/',
        '/account',
        '/repair-artist',
        '/artists',
        '/artist',
        '/chart',
        '/preview',
        '/upload',
        '/announcements',
        '/announcement',
        '/events',
        '/event',
        '/about',
        '/friends',
        '/sponsors',
        '/settings',
        '/admin',
        '/admin-content',
        '/admin-translations',
        '/admin-events',
        '/my-charts',
        '/my-chart',
        '/replace-chart',
        '/chart-history',
        '/tools',
        '/inbox',
        '/following',
        '/tickets',
        '/listings',
      ].includes(url.pathname)
    )
      return '/account';
    return url.pathname + url.search + url.hash;
  } catch {
    return '/account';
  }
}
