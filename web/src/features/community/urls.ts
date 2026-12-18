const forbidden = /[\u0000-\u0020\u007f\\]/;

/** Public, navigable web links only. No credentials, protocol-relative URLs or controls. */
export function safeWebUrl(value: unknown, allowRelative = false): value is string {
  if (typeof value !== 'string' || !value || forbidden.test(value)) return false;
  if (allowRelative && (/^\/(?!\/)/.test(value) || /^#[\w-]+$/.test(value))) return true;
  try {
    const parsed = new URL(value);
    return ['https:', 'http:'].includes(parsed.protocol) && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

/** Only site media and the existing reviewed OSS bucket load automatically in Markdown. */
export function safeMarkdownImage(value: unknown, origin: string): value is string {
  if (!safeWebUrl(value, true) || value.startsWith('#')) return false;
  try {
    const parsed = new URL(value, origin);
    return (
      parsed.origin === origin ||
      (parsed.protocol === 'https:' &&
        parsed.hostname === 'tzi998.oss-cn-shanghai.aliyuncs.com' &&
        !parsed.port)
    );
  } catch {
    return false;
  }
}
