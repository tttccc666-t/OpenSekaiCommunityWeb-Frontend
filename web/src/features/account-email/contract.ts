import { tr } from '../../i18n';
export interface EmailChangeState {
  userId: number;
  email: string;
  canChange: boolean;
  reason: string;
}
export type EmailChangeAction = 'send-current' | 'verify-current' | 'send-new' | 'complete';
export interface EmailChangeChallenge {
  userId: number;
  action: 'send-current' | 'send-new';
  challengeId: string;
  email: string;
  expiresAt: number;
  retryAfter: 60;
}
export type EmailChangeAck =
  | EmailChangeChallenge
  | { userId: number; action: 'verify-current'; currentChallengeId: string; verified: true }
  | { userId: number; action: 'complete'; changed: true };
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const exact = (value: Record<string, unknown>, names: string[]) =>
  Object.keys(value).length === names.length && names.every((name) => name in value);
const id = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) > 0;
const codeId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const email = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const invalid = () => new Error(tr('邮箱更换数据格式异常，请重新检查账户状态。'));
export function parseEmailChangeState(value: unknown, userId: number): EmailChangeState {
  if (
    !record(value) ||
    !exact(value, ['userId', 'email', 'canChange', 'reason']) ||
    !id(value.userId) ||
    value.userId !== userId ||
    !email(value.email) ||
    typeof value.canChange !== 'boolean' ||
    typeof value.reason !== 'string' ||
    value.reason.length > 500 ||
    /[\u0000-\u001f]/.test(value.reason)
  )
    throw invalid();
  return Object.freeze({ ...value }) as unknown as EmailChangeState;
}
export function parseEmailChangeAck(
  value: unknown,
  action: EmailChangeAction,
  userId: number,
  fields: Record<string, string>,
): EmailChangeAck {
  if (!record(value) || value.userId !== userId || !id(value.userId) || value.action !== action)
    throw invalid();
  if (action === 'send-current' || action === 'send-new') {
    if (
      !exact(value, ['userId', 'action', 'challengeId', 'email', 'expiresAt', 'retryAfter']) ||
      !codeId(value.challengeId) ||
      !email(value.email) ||
      !Number.isSafeInteger(value.expiresAt) ||
      Number(value.expiresAt) < 1 ||
      value.retryAfter !== 60 ||
      (fields.expectedEmail && value.email.toLowerCase() !== fields.expectedEmail.toLowerCase())
    )
      throw invalid();
  } else if (action === 'verify-current') {
    if (
      !exact(value, ['userId', 'action', 'currentChallengeId', 'verified']) ||
      value.verified !== true ||
      !codeId(value.currentChallengeId) ||
      value.currentChallengeId !== fields.currentChallengeId
    )
      throw invalid();
  } else if (!exact(value, ['userId', 'action', 'changed']) || value.changed !== true)
    throw invalid();
  return Object.freeze({ ...value }) as unknown as EmailChangeAck;
}
