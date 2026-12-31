import { onBeforeUnmount, onMounted, ref } from 'vue';

// Obtain the ID and bytes from one cache entry. A separate metadata query
// could race the Shanghai midnight rollover and point to tomorrow's card.
export function useDailyArt() {
  const direct = '/web-api/cover.php?plaza=1';
  const canRead = typeof URL.createObjectURL === 'function' && typeof fetch === 'function';
  const artwork = ref(canRead ? '' : direct);
  const cardUrl = ref('');
  const artworkFailed = ref(false);
  const request = new AbortController();
  let localUrl = '';
  function imageError() {
    cardUrl.value = '';
    if (localUrl && artwork.value === localUrl) artwork.value = direct;
    else artworkFailed.value = true;
  }
  onMounted(async () => {
    if (!canRead) return;
    try {
      const response = await fetch('/web-api/cover.php?plaza=card', {
        signal: request.signal,
        credentials: 'omit',
        priority: 'high',
      });
      if (!response.ok || response.headers.get('Content-Type')?.split(';')[0] !== 'image/webp') {
        artwork.value = direct;
        return;
      }
      const image = await response.blob();
      if (request.signal.aborted) return;
      localUrl = URL.createObjectURL(image);
      artwork.value = localUrl;
      const id = response.headers.get('X-OpenSekai-Card-Id') ?? '';
      if (/^[1-9]\d{0,9}$/.test(id) && Number(id) <= 2147483647)
        cardUrl.value = 'https://viewer.unipjsk.com/cards/' + id;
    } catch {
      if (!request.signal.aborted) artwork.value = direct;
    }
  });
  onBeforeUnmount(() => {
    request.abort();
    if (localUrl) URL.revokeObjectURL(localUrl);
  });
  return { artwork, cardUrl, artworkFailed, imageError };
}
