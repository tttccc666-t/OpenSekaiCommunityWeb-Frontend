import { tr } from '../../i18n';
import { eventInstant } from './eventPolicy';
import type { CommunityEvent } from './types';

export function pendingReveals(event: CommunityEvent) {
  const p = event.policy;
  if (!event.concealed || !p) return [];
  const dates =
    p.themeRevealAt === undefined
      ? [
          {
            key: 'reveal',
            name: event.profile?.mode === 'limited' ? tr('曲目公布') : tr('主题公布'),
            date: p.revealAt,
          },
        ]
      : [
          ...(event.themeConcealed
            ? [{ key: 'theme', name: tr('主题公布'), date: p.themeRevealAt }]
            : []),
          ...(event.songsConcealed
            ? [{ key: 'songs', name: tr('曲目公布'), date: p.songsRevealAt ?? '' }]
            : []),
        ];
  return dates
    .map((d) => ({ ...d, at: eventInstant(d.date) }))
    .filter((d) => Number.isFinite(d.at))
    .sort((a, b) => a.at - b.at);
}

export function milestones(event: CommunityEvent) {
  const reveal = eventInstant(event.policy?.revealAt ?? '');
  const registration = eventInstant(event.registrationOpensAt ?? '');
  const start = eventInstant(event.startsAt);
  const end = eventInstant(event.endsAt);
  return [
    ...(event.phase === 'upcoming' && !event.registrationOpen && Number.isFinite(registration)
      ? [{ key: 'registration', name: tr('开放提前报名'), at: registration }]
      : []),
    ...(event.phase === 'upcoming' && Number.isFinite(registration) && reveal > start
      ? [{ key: 'close', name: tr('提前报名截止'), at: start }]
      : []),
    ...pendingReveals(event).map(({ key, name, at }) => ({ key, name, at })),
    ...(event.phase === 'upcoming' && (!Number.isFinite(reveal) || start > reveal)
      ? [{ key: 'start', name: tr('开放投稿'), at: start }]
      : []),
    ...(event.phase === 'active' || event.phase === 'upcoming'
      ? [{ key: 'end', name: tr('投稿截止'), at: end }]
      : []),
  ]
    .filter((item) => Number.isFinite(item.at))
    .sort((a, b) => a.at - b.at);
}

const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '');
const escapeText = (text: string) =>
  text
    .replace(/([\\;,])/g, '\\$1')
    .replace(/\r\n?|\n/g, '\\n')
    .replace(/[\u0000-\u001f]/g, '');
// Fold after at most 75 octets, never splitting a Unicode character.
function fold(line: string) {
  let count = 0;
  const encoder = new TextEncoder();
  let result = '';
  for (const c of line) {
    const n = encoder.encode(c).length;
    if (count + n > 75) {
      result += '\r\n ';
      count = 1;
    }
    count += n;
    result += c;
  }
  return result;
}
export function eventCalendar(event: CommunityEvent, now: number) {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//OpenSekai//Events//ZH',
    'CALSCALE:GREGORIAN',
    ...milestones(event).flatMap(({ key, name, at }) => [
      'BEGIN:VEVENT',
      'UID:event-' + event.id + '-' + key + '@opensekai.com',
      'DTSTAMP:' + stamp(now),
      'DTSTART:' + stamp(at),
      'DURATION:PT5M',
      'SUMMARY:' + escapeText(event.title + ' · ' + name),
      'URL:https://opensekai.com/event?id=' + event.id,
      'BEGIN:VALARM',
      'TRIGGER:-PT15M',
      'ACTION:DISPLAY',
      'DESCRIPTION:' + escapeText(event.title + ' · ' + name),
      'END:VALARM',
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
    '',
  ]
    .map(fold)
    .join('\r\n');
}
