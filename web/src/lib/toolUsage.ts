import { useAccount } from '../features/account/useAccount';
import { postJson } from './http';

export const toolKeys = [
  'editor',
  'analysis',
  'timing',
  'live-timing',
  'room-create',
  'room-join',
  'export',
] as const;
export type ToolKey = (typeof toolKeys)[number];

// Only a successful action, never file contents, identifiers, the URL or a room code.
// Best effort; do not create an account session or block editing to send a counter.
export async function recordUsage(tool: ToolKey): Promise<void> {
  try {
    const csrf = useAccount().session.value?.csrf;
    if (!csrf || !globalThis.crypto?.getRandomValues) return;
    const eventId = Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) =>
      v.toString(16).padStart(2, '0'),
    ).join('');
    await postJson(
      '/web-api/social.php',
      { action: 'tool-usage', csrf, tool, eventId },
      'social',
      AbortSignal.timeout(5000),
    );
  } catch {
    // Network errors, old clients or a closed session must never interrupt work.
  }
}
