export type Festival = 'new-year' | 'spring' | '';

const DAY = 86_400_000;
const BEIJING = 8 * 3_600_000;
// Day of year of 正月初一, 2021–2044. Some ICU versions shift 2027 and 2030 by a day.
// https://www.hko.gov.hk/tc/gts/time/conversion.htm
const firstDays = [
  43, 32, 22, 41, 29, 48, 37, 26, 44, 34, 23, 42, 31, 50, 39, 28, 46, 35, 24, 43, 32, 22, 41, 30,
];

function spring(year: number, ordinal: number, next: number) {
  const first = firstDays[year - 2021];
  if (first) return ordinal >= first - 1 && ordinal <= first + 14;
  try {
    // Eve through Lantern Festival: tomorrow is in 正月, days 1 through 16.
    const calendar = new Intl.DateTimeFormat('en-u-ca-chinese', {
      timeZone: 'Asia/Shanghai',
      month: 'numeric',
      day: 'numeric',
    });
    if (calendar.resolvedOptions().calendar !== 'chinese') return false;
    const parts = calendar.formatToParts(next);
    return (
      parts.some((p) => p.type === 'month' && p.value === '1') &&
      parts.some((p) => p.type === 'day' && Number(p.value) <= 16)
    );
  } catch {
    return false;
  }
}

export function festivalAt(now = Date.now()) {
  // Do not use the device's local calendar or time zone for either the theme or the claim.
  const midnight = Math.floor((now + BEIJING) / DAY) * DAY;
  const date = new Date(midnight);
  const day = date.toISOString().slice(0, 10);
  const next = midnight + DAY - BEIJING;
  const year = date.getUTCFullYear();
  const ordinal = 1 + (midnight - Date.UTC(year, 0, 1)) / DAY;
  let kind: Festival = '';
  if (day.endsWith('-12-31') || ordinal <= 3) kind = 'new-year';
  else if (ordinal <= 66 && spring(year, ordinal, next)) kind = 'spring';
  return { day, kind, next };
}

const key = 'ojsk.greeting.day';
let seen = '';

// A browser click already covers mouse, touch and keyboard activation. Listening
// to touchend or keydown as well would give a single action several draws.
export function winsGreeting({
  isTrusted,
  button,
  target,
}: Pick<MouseEvent, 'isTrusted' | 'button' | 'target'>) {
  if (!isTrusted || button !== 0 || !(target instanceof Element)) return false;
  if (
    target.closest('.new-year-greeting, dialog, [aria-modal="true"], [contenteditable], textarea')
  )
    return false;
  if (target instanceof HTMLInputElement && !['button', 'checkbox', 'radio'].includes(target.type))
    return false;
  // Clicking label text also dispatches a click to the associated control.
  const control = target.closest('label')?.control;
  if (control && !control.contains(target)) return false;
  return Math.random() < 0.2;
}

export async function claimGreeting(day: string, signal: AbortSignal): Promise<boolean> {
  function claim() {
    if (signal.aborted || seen === day) return false;
    seen = day;
    for (const name of ['localStorage', 'sessionStorage'] as const) {
      try {
        const storage = globalThis[name];
        if (storage.getItem(key) === day) return false;
        storage.setItem(key, day);
        break;
      } catch {
        // A private browser may still offer session storage, or only this tab's memory.
      }
    }
    return true;
  }
  try {
    if (navigator.locks) return await navigator.locks.request(key, { signal }, claim);
  } catch {
    // Aborted while waiting or Web Locks blocked. Recheck the signal before any write.
  }
  return claim();
}
