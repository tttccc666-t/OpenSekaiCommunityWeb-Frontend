import { ref } from 'vue';

export const releaseId = '2026-12-31-new-year';
const key = 'ojsk.updates.seen';
function seen() {
  try {
    return localStorage.getItem(key) === releaseId;
  } catch {
    return false;
  }
}
export const newRelease = ref(!seen());
export function markReleaseRead() {
  newRelease.value = false;
  try {
    localStorage.setItem(key, releaseId);
  } catch {
    /* Session-only when storage is disabled. */
  }
}
if (typeof window !== 'undefined')
  window.addEventListener('storage', (event) => {
    if (event.key === key) newRelease.value = event.newValue !== releaseId;
  });
