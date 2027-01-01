import { tr } from '../i18n';
export const accentPresets = [
  {
    get label() {
      return tr('默认主题色');
    },
    value: '',
  },
  {
    get label() {
      return tr('晴空蓝');
    },
    value: '#73B1FF',
  },
  {
    get label() {
      return tr('冰川青');
    },
    value: '#71DDEE',
  },
  {
    get label() {
      return tr('薄荷绿');
    },
    value: '#82E5B9',
  },
  {
    get label() {
      return tr('琥珀黄');
    },
    value: '#F8C869',
  },
  {
    get label() {
      return tr('樱花粉');
    },
    value: '#F29CCC',
  },
  {
    get label() {
      return tr('鸢尾蓝');
    },
    value: '#8D9CFF',
  },
] as const;

export function parseAccent(value: unknown): string {
  if (typeof value !== 'string') return '';
  const hex = value.trim().replace(/^#/, '');
  return /^[0-9a-f]{6}$/i.test(hex) ? '#' + hex.toUpperCase() : '';
}

function channels(hex: string) {
  return [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16));
}

// Solid endpoints for the wallpaper and the browser chrome. Never use the
// raw user accent as the status bar: it can even be white in dark mode.
export function glassEdges(
  theme: 'light' | 'dark' | 'game',
  accent: string,
  graphite = false,
  festive = false,
) {
  if (theme === 'game') return { top: '#373451', bottom: '#302D4B' };
  if (festive)
    return theme === 'light'
      ? { top: '#F6F6F6', bottom: '#EEEEEE' }
      : { top: '#202020', bottom: '#191919' };
  const tint = parseAccent(accent);
  function blend(base: string) {
    if (!tint) return base;
    const rgb = channels(tint);
    return (
      '#' +
      channels(base)
        .map((v, i) =>
          Math.round(v * 0.97 + rgb[i]! * 0.03)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('')
        .toUpperCase()
    );
  }
  return theme === 'light'
    ? { top: blend('#F3F3F3'), bottom: blend('#EEEEEE') }
    : graphite
      ? { top: blend('#141414'), bottom: blend('#101010') }
      : { top: blend('#202020'), bottom: blend('#191919') };
}

function luminance(rgb: number[]) {
  const [r, g, b] = rgb.map((n) => {
    const c = n / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(first: string, second: string) {
  const a = luminance(channels(first));
  const b = luminance(channels(second));
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

// Keep the original hue in preferences. Adjust just the rendered tone towards
// white/black until it can also serve as text on lightly tinted selection rows.
function tone(hex: string, darkTheme: boolean) {
  const rgb = channels(hex);
  const end = darkTheme ? 255 : 0;
  const legible = (color: number[]) =>
    darkTheme ? luminance(color) >= 0.45 : luminance(color) <= 0.13;
  if (legible(rgb)) return hex;
  const mix = (weight: number) => rgb.map((n) => Math.round(n + (end - n) * weight));
  let low = 0,
    high = 1;
  for (let i = 0; i < 8; i++) {
    const mid = (low + high) / 2;
    if (legible(mix(mid))) high = mid;
    else low = mid;
  }
  return (
    '#' +
    mix(high)
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function accentTokens(value: unknown, darkTheme: boolean) {
  const hex = parseAccent(value);
  return {
    '--color-primary': hex && tone(hex, darkTheme),
    '--color-primary-content': hex && (darkTheme ? '#15141F' : '#FFFFFF'),
    '--color-secondary':
      hex && 'color-mix(in srgb, var(--color-primary) 10%, var(--color-base-100))',
    '--color-secondary-content': hex && 'var(--color-primary)',
    // Filled Glisse controls use a fixed white foreground in both themes.
    '--ui-glass-accent': hex && tone(hex, false),
  };
}
