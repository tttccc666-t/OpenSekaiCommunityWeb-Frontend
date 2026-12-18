import { ref } from 'vue';
import { returningBrowser } from '../../lib/preferences';

const visitedKey = 'ojsk.welcome-tour';
const publicEntries = new Set([
  '/',
  '/artists',
  '/events',
  '/announcements',
  '/about',
  '/friends',
  '/sponsors',
]);
function visited() {
  try {
    return localStorage.getItem(visitedKey) === 'seen';
  } catch {
    return false;
  }
}
let shown = returningBrowser || visited();
export const tourOpen = ref(false);

export function startTour() {
  tourOpen.value = true;
}

// Only an ordinary landing should interrupt browsing. Never cover a callback,
// a shared link with a specific query/hash, or the middle of a form.
export function welcomeVisitor(fullPath: string) {
  if (shown || tourOpen.value || !publicEntries.has(fullPath)) return;
  startTour();
}

export function rememberVisit() {
  shown = true;
  try {
    localStorage.setItem(visitedKey, 'seen');
  } catch {
    // In privacy mode the in-memory marker still prevents repeats.
  }
}
