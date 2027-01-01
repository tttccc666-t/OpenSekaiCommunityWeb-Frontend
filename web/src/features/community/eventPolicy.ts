export interface EventPolicy {
  revealAt: string;
  themeRevealAt?: string;
  songsRevealAt?: string;
  teaserTitle: string;
  sealed: boolean;
  newOnly: boolean;
  entryLimit: number;
}
export interface EventExtras {
  registrationOpensAt?: string;
  registrationOpen?: boolean;
  policy?: EventPolicy;
  concealed?: boolean;
  themeConcealed?: boolean;
  songsConcealed?: boolean;
  submissionVersion?: string;
}

export function eventInstant(value: string): number {
  if (!/^\d{4}-\d\d-\d\d[ T]\d\d:\d\d(:\d\d)?$/.test(value)) return NaN;
  return Date.parse(value.replace(' ', 'T') + '+08:00');
}

export function themeReleasesFirst(theme: string, songs: string) {
  return !!songs && (!theme || eventInstant(theme) < eventInstant(songs));
}

export const themeHidden = (e: EventExtras) => e.themeConcealed ?? !!e.concealed;
export const songsHidden = (e: EventExtras) => e.songsConcealed ?? !!e.concealed;

export function validPolicy(value: unknown): value is EventPolicy {
  if (!value || typeof value !== 'object') return false;
  const p = value as EventPolicy;
  const theme = p.themeRevealAt,
    songs = p.songsRevealAt;
  if (theme !== undefined || songs !== undefined) {
    if (
      typeof theme !== 'string' ||
      typeof songs !== 'string' ||
      theme === songs ||
      [theme, songs].some((t) => t !== '' && !Number.isFinite(eventInstant(t))) ||
      (theme > songs ? theme : songs) !== p.revealAt
    )
      return false;
  }
  return (
    typeof p.sealed === 'boolean' &&
    typeof p.newOnly === 'boolean' &&
    Number.isInteger(p.entryLimit) &&
    p.entryLimit >= 0 &&
    p.entryLimit <= 50 &&
    typeof p.teaserTitle === 'string' &&
    Array.from(p.teaserTitle).length <= 120 &&
    typeof p.revealAt === 'string' &&
    (!p.revealAt || Number.isFinite(eventInstant(p.revealAt))) &&
    ((theme ?? p.revealAt) ? !!p.teaserTitle.trim() : !p.teaserTitle)
  );
}

export function validExtras(value: Record<string, unknown>) {
  if (value.registrationOpensAt === undefined) {
    if (value.registrationOpen !== undefined) return false;
  } else if (
    typeof value.registrationOpensAt !== 'string' ||
    typeof value.startsAt !== 'string' ||
    !(eventInstant(value.registrationOpensAt) < eventInstant(value.startsAt)) ||
    typeof value.registrationOpen !== 'boolean' ||
    (value.registrationOpen && value.phase !== 'upcoming')
  )
    return false;
  if (value.policy !== undefined && !validPolicy(value.policy)) return false;
  if (value.concealed !== undefined && typeof value.concealed !== 'boolean') return false;
  if (value.concealed && value.policy?.themeRevealAt !== undefined) {
    const { themeConcealed: theme, songsConcealed: songs } = value;
    return (
      typeof theme === 'boolean' &&
      typeof songs === 'boolean' &&
      (theme || songs) &&
      (!theme || (!!value.policy.themeRevealAt && value.title === value.policy.teaserTitle)) &&
      (!songs || !!value.policy.songsRevealAt) &&
      value.submissionVersion === undefined
    );
  }
  if (value.themeConcealed !== undefined || value.songsConcealed !== undefined) return false;
  if (value.concealed)
    return (
      !!value.policy?.revealAt &&
      value.title === value.policy.teaserTitle &&
      value.submissionVersion === undefined
    );
  return (
    value.submissionVersion === undefined ||
    (typeof value.submissionVersion === 'string' && /^[a-f0-9]{64}$/.test(value.submissionVersion))
  );
}
