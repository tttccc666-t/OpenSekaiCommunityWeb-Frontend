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

// Each detail is a fixed editor operation, not a user-supplied label.
export const detailGroups = {
  hold: ['join', 'split'],
  ramp: ['speed', 'volume'],
  pattern: ['straight', 'alternate', 'stairs', 'repeat'],
  arrange: [
    'filter',
    'quantize',
    'packStart',
    'packEnd',
    'scale',
    'alignLeft',
    'alignRight',
    'dedup',
  ],
  formats: ['export-pjsk.json', 'export-mmws', 'export-sus', 'export-json', 'export-zip'],
  release: ['editor-publish', 'editor-replace'],
} as const;
export type DetailGroup = keyof typeof detailGroups;
export type DetailKey = (typeof detailGroups)[DetailGroup][number];
export type BatchKey = (typeof detailGroups)['hold' | 'ramp' | 'pattern' | 'arrange'][number];

// Only a successful action, never file contents, identifiers, the URL or a room code.
// Best effort; do not create an account session or block editing to send a counter.
export async function recordUsage(tool: ToolKey | DetailKey): Promise<void> {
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
