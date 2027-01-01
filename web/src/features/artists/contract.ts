import { isShowcase } from '../achievements/shelf';
import { tr } from '../../i18n';
import { validPlayerRating } from '../sonolus/scores';
import { parseCatalogPage } from '../catalog/contract';
import type { ArtistPageData, ArtistsPageData, PublicArtist } from './types';

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const integer = (value: unknown, minimum = 0): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum;
const string = (value: unknown) => typeof value === 'string';
const publicUrl = (value: unknown) =>
  typeof value === 'string' &&
  !/[\\\u0000-\u001f]/.test(value) &&
  (value === '' || /^\/(?!\/)/.test(value) || /^https?:\/\//i.test(value));

export function parsePublicArtist(value: unknown): PublicArtist {
  if (
    !object(value) ||
    !integer(value.id, 1) ||
    !integer(value.chartCount) ||
    ('achievements' in value && !isShowcase(value.achievements)) ||
    ('playerRating' in value && !validPlayerRating(value.playerRating)) ||
    ('ban' in value &&
      (!object(value.ban) ||
        Object.keys(value.ban).length !== 1 ||
        !(value.ban.until === null || integer(value.ban.until, 1)))) ||
    !integer(value.followersCount) ||
    !['username', 'bio', 'verificationType', 'verificationDescription', 'createdAt'].every((key) =>
      string(value[key]),
    ) ||
    !['avatarUrl', 'bannerUrl', 'webUrl'].every((key) => publicUrl(value[key]))
  ) {
    throw new Error(tr('谱师资料格式异常，请稍后重试。'));
  }
  return value as unknown as PublicArtist;
}

export function parseArtistsPage(value: unknown): ArtistsPageData {
  if (
    !object(value) ||
    !integer(value.page, 1) ||
    !integer(value.pages, 1) ||
    !integer(value.per_page, 1) ||
    value.per_page > 30 ||
    value.page > value.pages ||
    !integer(value.total) ||
    !Array.isArray(value.items) ||
    value.items.length > value.per_page ||
    value.items.length > value.total
  ) {
    throw new Error(tr('谱师列表格式异常，请稍后重试。'));
  }
  return {
    items: value.items.map(parsePublicArtist),
    page: value.page,
    per_page: value.per_page,
    total: value.total,
    pages: value.pages,
  };
}

export function parseArtistPage(value: unknown): ArtistPageData {
  if (!object(value)) throw new Error(tr('谱师资料格式异常，请稍后重试。'));
  return { artist: parsePublicArtist(value.artist), charts: parseCatalogPage(value.charts) };
}
