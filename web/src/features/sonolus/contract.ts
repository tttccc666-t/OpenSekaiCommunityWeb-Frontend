import { tr } from '../../i18n';
import { postJson, readJson, RequestError } from '../../lib/http';

export type SonolusZone = 'quality' | 'beginner' | 'abstract' | 'private';
export interface SonolusLevel {
  origin: string;
  zone?: SonolusZone;
  eligible: boolean;
  state: 'off' | 'queued' | 'failed' | 'ready';
}
export interface LinkState {
  origin: string;
  linked: { name: string; handle: string; expired: boolean } | null;
  pending: { expires: number } | null;
}
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && !!value && !Array.isArray(value);
export function validOrigin(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 261 &&
    /^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(value)
  );
}
const time = (value: unknown) => Number.isSafeInteger(value) && Number(value) > 0;
export function isSonolusLevel(v: unknown): v is SonolusLevel {
  return (
    object(v) &&
    validOrigin(v.origin) &&
    (v.zone === undefined ||
      v.zone === 'quality' ||
      v.zone === 'beginner' ||
      v.zone === 'abstract' ||
      v.zone === 'private') &&
    typeof v.eligible === 'boolean' &&
    typeof v.state === 'string' &&
    ['off', 'queued', 'failed', 'ready'].includes(v.state)
  );
}
export function parseLink(v: unknown): LinkState {
  if (
    !object(v) ||
    v.enabled !== true ||
    !validOrigin(v.origin) ||
    (v.linked !== null &&
      (!object(v.linked) ||
        typeof v.linked.name !== 'string' ||
        typeof v.linked.handle !== 'string' ||
        typeof v.linked.expired !== 'boolean')) ||
    (v.pending !== null && (!object(v.pending) || !time(v.pending.expires)))
  )
    throw Error(tr('关联信息不可用'));
  return v as unknown as LinkState;
}
export function parseChallenge(v: unknown, origin: string) {
  const prefix = 'sonolus://external-login/' + origin.slice(8) + '/connect/';
  if (
    !validOrigin(origin) ||
    !object(v) ||
    !time(v.expires) ||
    typeof v.url !== 'string' ||
    !v.url.startsWith(prefix) ||
    !/^[a-f0-9]{64}$/.test(v.url.slice(prefix.length))
  )
    throw Error(tr('认证地址无效'));
  return { url: v.url, expires: Number(v.expires) };
}
export const sonolusUrl = (origin: string, id?: number, zone: SonolusZone = 'quality') =>
  'sonolus://' +
  origin.slice(8) +
  (id ? '/levels/ojsk-' + (zone === 'quality' ? '' : zone + '-') + id : '');
export const readLink = async (signal: AbortSignal) =>
  parseLink(await readJson('/web-api/social.php?view=sonolus', signal));
export const changeLink = async (
  action:
    | 'start'
    | 'confirm'
    | 'cancel'
    | 'unlink'
    | 'grant'
    | 'revoke'
    | 'visibility'
    | 'share'
    | 'unshare'
    | 'clear-replay'
    | 'withdraw',
  csrf: string,
  params: Record<string, unknown>,
  signal: AbortSignal,
) => {
  const data = await postJson<unknown>(
    '/web-api/social.php',
    { ...params, csrf, action: 'sonolus-' + action },
    'social',
    signal,
  );
  if (!object(data)) throw Error(tr('服务响应无效'));
  return data;
};
export function linkError(err: unknown) {
  return err instanceof RequestError ? err.message : tr('暂时无法连接 Sonolus 服务，请稍后重试。');
}
