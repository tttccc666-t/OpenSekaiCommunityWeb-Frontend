// SPDX-License-Identifier: AGPL-3.0-only
// Keep scratch room secrets in fragments. The server only receives a room
// code in the authenticated WebSocket join message, never in a request URL.
const key = /^[a-f0-9]{36}$/i;
export const watchKey = /^view-[a-f0-9]{36}$/i;
export type Invitation = { kind: 'scratch' | 'chart' | 'watch'; value: string };

export function parseInvitation(hash: string, source?: number): Invitation | undefined {
  if (!source && hash.startsWith('#watch=') && watchKey.test(hash.slice(7)))
    return { kind: 'watch', value: hash.slice(7).toLowerCase() };
  const prefix = source ? '#session=' : '#room=';
  const value = hash.slice(prefix.length);
  return hash.startsWith(prefix) && key.test(value)
    ? { kind: source ? 'chart' : 'scratch', value: value.toLowerCase() }
    : undefined;
}

export function invitationUrl(tools: string, token: string, source?: number): string {
  const watching = watchKey.test(token);
  if (!watching && !key.test(token)) return '';
  const url = new URL(tools, window.location.origin);
  url.search = '?editor=1';
  // A spectator doesn't need the source id or an editor's grant.
  if (!watching && source) url.searchParams.set('chart', String(source));
  url.hash = (watching ? 'watch=' : source ? 'session=' : 'room=') + token;
  return url.href;
}

export function scratchCode(value: string, tools: string): string {
  const entry = value.trim();
  if (key.test(entry) || watchKey.test(entry)) return entry.toLowerCase();
  try {
    const url = new URL(entry);
    if (
      url.origin !== window.location.origin ||
      url.username ||
      url.password ||
      url.pathname !== new URL(tools, window.location.origin).pathname ||
      url.search !== '?editor=1'
    )
      return '';
    return parseInvitation(url.hash)?.value ?? '';
  } catch {
    return '';
  }
}
