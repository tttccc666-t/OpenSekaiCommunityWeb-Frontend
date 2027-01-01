import { validExtras } from './eventPolicy';
import { tr } from '../../i18n';
import { isChart } from '../catalog/contract';
import type { CommunityResource, ResourceMap } from './types';
import { safeWebUrl } from './urls';
import { isEventProfile } from './eventProfile';

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const integer = (value: unknown, minimum = 0): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum;
const string = (value: unknown): value is string => typeof value === 'string';
const nullableString = (value: unknown) => value === null || string(value);
const author = (value: unknown) => object(value) && integer(value.id, 1) && string(value.username);
function announcement(value: unknown, detail = false) {
  return (
    object(value) &&
    integer(value.id, 1) &&
    string(value.title) &&
    author(value.author) &&
    string(value.createdAt) &&
    nullableString(value.updatedAt) &&
    (detail ? string(value.bodyMarkdown) : string(value.excerpt))
  );
}
function event(value: unknown) {
  return (
    object(value) &&
    integer(value.id, 1) &&
    ['title', 'summary', 'startsAt', 'endsAt', 'createdAt'].every((key) => string(value[key])) &&
    ['upcoming', 'active', 'ended', 'unknown'].includes(String(value.phase)) &&
    integer(value.entryCount) &&
    (value.participantCount === undefined || integer(value.participantCount)) &&
    validExtras(value) &&
    (value.serverTime === undefined || integer(value.serverTime, 1)) &&
    (value.releasePending === undefined ||
      (value.releasePending === true &&
        value.phase === 'ended' &&
        object(value.policy) &&
        value.policy.sealed === true)) &&
    (value.phase === 'ended' ||
      !object(value.policy) ||
      !value.policy.sealed ||
      value.entryCount === 0) &&
    (!value.concealed ||
      (value.entryCount === 0 && (value.themeConcealed === false || value.summary === ''))) &&
    (!object(value.policy) ||
      value.policy.themeRevealAt === undefined ||
      (object(value.profile) && value.profile.mode === 'limited')) &&
    (value.profile === undefined ||
      isEventProfile(
        value.profile,
        (value.themeConcealed ?? value.concealed) === true,
        (value.songsConcealed ?? value.concealed) === true,
      ))
  );
}
function page(value: unknown, item: (entry: unknown) => boolean) {
  return (
    object(value) &&
    integer(value.page, 1) &&
    integer(value.pages, 1) &&
    integer(value.per_page, 1) &&
    value.per_page <= 30 &&
    integer(value.total) &&
    value.page <= value.pages &&
    Array.isArray(value.items) &&
    value.items.length <= value.per_page &&
    value.items.every(item)
  );
}
function eventDetail(value: unknown) {
  if (!object(value) || !event(value.event) || !object(value.event)) return false;
  const ended = value.event.phase === 'ended';
  const hidden =
    value.event.concealed || (!ended && object(value.event.policy) && value.event.policy.sealed);
  if (
    hidden &&
    (!object(value.entries) ||
      value.entries.total !== 0 ||
      !Array.isArray(value.entries.items) ||
      value.entries.items.length)
  )
    return false;
  return (
    nullableString(value.event.resultsMarkdown) &&
    (ended || value.event.resultsMarkdown === null) &&
    page(
      value.entries,
      (entry) =>
        object(entry) &&
        isChart(entry.chart) &&
        string(entry.submittedAt) &&
        [null, 'pending', 'approved', 'rejected'].includes(entry.reviewStatus as string | null) &&
        (entry.reviewScore === null ||
          (typeof entry.reviewScore === 'number' && Number.isFinite(entry.reviewScore))) &&
        (ended || (entry.reviewStatus === null && entry.reviewScore === null)),
    )
  );
}
const validators: Record<CommunityResource, (value: unknown) => boolean> = {
  announcements: (value) => page(value, (item) => announcement(item)),
  announcement: (value) => object(value) && announcement(value.announcement, true),
  events: (value) => page(value, event),
  event: eventDetail,
  friends: (value) =>
    page(
      value,
      (item) =>
        object(item) &&
        integer(item.id, 1) &&
        string(item.name) &&
        string(item.description) &&
        safeWebUrl(item.url),
    ),
  sponsors: (value) =>
    page(
      value,
      (item) =>
        object(item) &&
        integer(item.id, 1) &&
        string(item.name) &&
        string(item.displayText) &&
        (item.avatarUrl === '' || safeWebUrl(item.avatarUrl, true)),
    ) &&
    object(value) &&
    safeWebUrl(value.sponsorUrl),
};
export function parseCommunityResource<K extends CommunityResource>(
  resource: K,
  value: unknown,
): ResourceMap[K] {
  if (!validators[resource](value)) throw new Error(tr('社区内容格式异常，请稍后重试。'));
  return value as ResourceMap[K];
}
