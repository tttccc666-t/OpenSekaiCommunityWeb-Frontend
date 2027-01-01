export interface EventPolicy {
  revealAt: string;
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
  submissionVersion?: string;
}

export function eventInstant(value: string): number {
  if (!/^\d{4}-\d\d-\d\d[ T]\d\d:\d\d(:\d\d)?$/.test(value)) return NaN;
  return Date.parse(value.replace(' ', 'T') + '+08:00');
}

export function validPolicy(value: unknown): value is EventPolicy {
  if (!value || typeof value !== 'object') return false;
  const p = value as EventPolicy;
  return (
    typeof p.sealed === 'boolean' &&
    typeof p.newOnly === 'boolean' &&
    Number.isInteger(p.entryLimit) &&
    p.entryLimit >= 0 &&
    p.entryLimit <= 50 &&
    typeof p.teaserTitle === 'string' &&
    Array.from(p.teaserTitle).length <= 120 &&
    typeof p.revealAt === 'string' &&
    (p.revealAt
      ? Number.isFinite(eventInstant(p.revealAt)) && !!p.teaserTitle.trim()
      : !p.teaserTitle)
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
