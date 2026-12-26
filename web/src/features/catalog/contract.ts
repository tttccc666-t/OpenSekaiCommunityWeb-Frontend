import { tr } from '../../i18n';
import { difficulties, type CatalogPage, type Chart } from './types';
import { isSummary } from '../rating/contract';
import { hasValidCredits } from './agentCredits';
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const integer = (value: unknown, minimum = 0) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum;
const string = (value: unknown) => typeof value === 'string';
const time = (value: unknown) =>
  value === null || (typeof value === 'number' && Number.isFinite(value) && value >= 0);
const url = (value: unknown) =>
  typeof value === 'string' &&
  (value === '' || /^\/(?!\/)/.test(value) || /^https?:\/\//i.test(value));
export function isChart(value: unknown): value is Chart {
  if (!object(value) || !object(value.author)) return false;
  const group = value.eventGroup;
  if (
    group !== undefined &&
    (!object(group) ||
      !integer(group.eventId, 1) ||
      !integer(group.track, 1) ||
      Number(group.track) > 12 ||
      !integer(group.count, 1) ||
      !string(group.title))
  )
    return false;
  const author = value.author;
  return (
    integer(value.id, 1) &&
    integer(value.playLevel) &&
    (value.isPlus === undefined || typeof value.isPlus === 'boolean') &&
    (value.analysis === undefined || isSummary(value.analysis)) &&
    integer(value.likes) &&
    integer(value.ratingCount) &&
    ['title', 'scoreTitle', 'translatedTitle', 'createdAt'].every((key) => string(value[key])) &&
    difficulties.includes(value.difficulty as (typeof difficulties)[number]) &&
    ['quality', 'beginner', 'abstract'].includes(String(value.zone)) &&
    url(value.coverUrl) &&
    url(value.webUrl) &&
    integer(author.id, 1) &&
    string(author.username) &&
    url(author.avatarUrl) &&
    string(author.verificationType) &&
    (value.ratingAverage === null ||
      (typeof value.ratingAverage === 'number' &&
        Number.isFinite(value.ratingAverage) &&
        value.ratingAverage >= 0 &&
        value.ratingAverage <= 5)) &&
    Array.isArray(value.tags) &&
    value.tags.every(string) &&
    hasValidCredits(value) &&
    Array.isArray(value.cocreators) &&
    value.cocreators.every(
      (person) =>
        object(person) &&
        integer(person.id, 1) &&
        string(person.username) &&
        (person.avatarUrl === undefined || url(person.avatarUrl)) &&
        (person.verificationType === undefined || string(person.verificationType)),
    ) &&
    time(value.previewStartSec) &&
    time(value.previewClimaxSec) &&
    time(value.audioDurationSec)
  );
}
export function parseCatalogPage(value: unknown): CatalogPage {
  if (
    !object(value) ||
    !integer(value.page, 1) ||
    !integer(value.pages, 1) ||
    !integer(value.per_page, 1) ||
    !integer(value.total) ||
    (value.merged_count !== undefined && !integer(value.merged_count)) ||
    Number(value.per_page) > 30 ||
    Number(value.page) > Number(value.pages) ||
    !Array.isArray(value.items) ||
    value.items.length > Number(value.per_page) ||
    !value.items.every(isChart)
  ) {
    throw new Error(tr('谱面数据格式异常，请稍后重试。'));
  }
  return value as unknown as CatalogPage;
}
