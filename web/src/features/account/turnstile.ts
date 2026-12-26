import { tr } from '../../i18n';
export interface TurnstileApi {
  render(container: HTMLElement, options: Record<string, unknown>): string;
  reset(id: string): void;
  remove(id: string): void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}
let loading: Promise<TurnstileApi> | null = null;
/** Keep the vendor script at its official URL. No proxy, cache copy or
 * development bypass. A failed load is retryable by a deliberate user action. */
export function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (loading) return loading;
  loading = new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    const timer = window.setTimeout(() => finish(false), 15000);
    function finish(success: boolean) {
      window.clearTimeout(timer);
      script.onload = null;
      script.onerror = null;
      if (success && window.turnstile) resolve(window.turnstile);
      else {
        script.remove();
        loading = null;
        reject(new Error(tr('人机验证暂时未能加载，请检查网络后重试。')));
      }
    }
    script.onload = () => finish(Boolean(window.turnstile));
    script.onerror = () => finish(false);
    document.head.append(script);
  });
  return loading;
}
