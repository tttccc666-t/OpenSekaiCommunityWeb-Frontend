import { tr } from '../i18n';
export class RequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(typeof message === 'string' && message ? tr(message) : tr('请求未完成，请稍后再试。'));
  }
}
export async function readJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  return requestJson<T>(url, { signal });
}

/** Same-origin JSON writes use an explicit action header; never submit a form
 * or follow a raw JSON endpoint as a browser navigation. */
export async function postJson<T>(
  url: string,
  body: Record<string, unknown>,
  action: string,
  signal?: AbortSignal,
): Promise<T> {
  if (!url.startsWith('/') || url.startsWith('//') || /[\\\u0000-\u0020]/.test(url))
    throw new RequestError(tr('请求地址无效。'), 0);
  return requestJson<T>(url, {
    method: 'POST',
    signal,
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', 'X-OJSK-Action': action },
  });
}

export async function requestJson<T>(url: string, init: RequestInit): Promise<T> {
  const signal = init.signal;
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      credentials: 'same-origin',
      headers: { Accept: 'application/json', ...init.headers },
    });
  } catch (reason) {
    if (signal?.aborted || (reason instanceof DOMException && reason.name === 'AbortError'))
      throw reason;
    throw new RequestError(tr('网络连接中断，请检查连接后重试。'), 0);
  }
  if (!response.headers.get('content-type')?.toLowerCase().includes('application/json')) {
    const message =
      response.status === 503
        ? tr('社区正在维护，请稍后重试。')
        : response.status === 429
          ? tr('操作过于频繁，请稍等片刻再试。')
          : response.status === 403
            ? tr('访问暂时受到限制，请稍后重试。')
            : tr('服务器没有返回有效数据，请稍后重试。');
    throw new RequestError(message, response.status, 'NON_JSON_RESPONSE');
  }
  let payload: { ok?: boolean; data?: T; error?: { message?: string; code?: string } };
  try {
    payload = await response.json();
  } catch {
    throw new RequestError(tr('响应数据不完整，请重试。'), response.status, 'INCOMPLETE_RESPONSE');
  }
  if (!response.ok || !payload?.ok || !payload.data) {
    throw new RequestError(
      payload?.error?.message || tr('请求未完成，请稍后再试。'),
      response.status,
      payload?.error?.code ?? (payload?.error?.message ? undefined : 'INCOMPLETE_RESPONSE'),
    );
  }
  return payload.data;
}
