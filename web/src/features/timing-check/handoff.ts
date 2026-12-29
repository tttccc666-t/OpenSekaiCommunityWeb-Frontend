import type { Router } from 'vue-router';

// A local ZIP never belongs in a URL, storage or an upload just to open the editor.
let pending: { file: File; key: string } | undefined;
let timeout: ReturnType<typeof setTimeout> | undefined;
function clear() {
  pending = undefined;
  clearTimeout(timeout);
}

export async function openForTiming(router: Router, file: File) {
  clear();
  const key = crypto.randomUUID();
  pending = { key, file };
  timeout = setTimeout(clear, 120000);
  try {
    const failure = await router.push({ path: '/tools', query: { editor: '1', timing: key } });
    if (!failure) return true;
  } catch {
    // Keep the original upload form intact when navigation fails.
  }
  if (pending?.key === key) clear();
  return false;
}

export function takeTimingFile(key: unknown) {
  if (!pending || pending.key !== key) return;
  const { file } = pending;
  clear();
  return file;
}
