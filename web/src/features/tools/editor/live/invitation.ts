// SPDX-License-Identifier: AGPL-3.0-only
// Keep scratch room secrets in fragments. The server only receives a room
// code in the authenticated WebSocket join message, never in a request URL.
const key = /^[a-f0-9]{36}$/i;
export type Invitation = { kind: 'scratch' | 'chart'; value: string };

export function parseInvitation(hash: string, source?: number): Invitation | undefined {
  const prefix = source ? '#session=' : '#room=';
  const value = hash.slice(prefix.length);
  return hash.startsWith(prefix) && key.test(value)
    ? { kind: source ? 'chart' : 'scratch', value: value.toLowerCase() }
    : undefined;
}

export function invitationUrl(tools: string, token: string, source?: number): string {
  if (!key.test(token)) return '';
  const url = new URL(tools, window.location.origin);
  url.search = '?editor=1';
  if (source) url.searchParams.set('chart', String(source));
  url.hash = (source ? 'session=' : 'room=') + token;
  return url.href;
}

export function scratchCode(value: string, tools: string): string {
  const entry = value.trim();
  if (key.test(entry)) return entry.toLowerCase();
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
