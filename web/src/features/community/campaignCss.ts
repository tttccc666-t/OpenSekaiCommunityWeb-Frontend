import { tr } from '../../i18n';
import type { CSSProperties } from 'vue';

// CSS is data here. Never create a <style> element, call querySelector with a
// model string, or bind cssText. Only the targets in CampaignStory consume it.
// server/lib/event-css.php enforces the same grammar at the storage boundary.
export const cssLimit = 12288;
export const cssBytes = (input: string) => new TextEncoder().encode(input).length;
const selector =
  /^\.(?:poster|story|hero(?: \.(?:artwork|title|logo|tagline|dates))?|artwork|title|logo|tagline|dates|inner|heading|body|illustration|section(?:-[1-4])?(?: \.(?:inner|heading|body|illustration|logo))?)$/;
const property =
  /^(?:--event-[a-z][a-z0-9-]{0,39}|color|background(?:-color|-image|-size|-position|-repeat|-clip|-blend-mode)?|border(?:-radius|-(?:top|bottom|left|right)(?:-(?:color|style|width))?|-(?:color|style|width))?|(?:box|text)-shadow|font-(?:size|style|weight|family|variant|stretch)|text-(?:align|transform|decoration|decoration-color|indent|wrap|shadow)|line-height|(?:letter|word)-spacing|(?:padding|margin)(?:-(?:block|inline)(?:-start|-end)?|-(?:top|bottom|left|right))?|object-(?:position|fit)|display|box-sizing|(?:min-|max-)?(?:width|height|block-size|inline-size)|aspect-ratio|(?:column-|row-)?gap|grid-(?:template-(?:columns|rows)|auto-(?:flow|columns|rows)|column|row)|flex(?:-direction|-wrap|-grow|-shrink|-basis|-flow)?|(?:align|justify|place)-(?:content|items|self)|order|transform(?:-origin)?|rotate|scale|translate|filter|opacity|mix-blend-mode|overflow-wrap|word-break|writing-mode)$/;
const func =
  /^(?:(?:repeating-)?(?:linear|radial|conic)-gradient|rgba?|hsla?|hwb|lab|lch|oklab|oklch|color-mix|clamp|min|max|calc|minmax|fit-content|repeat|var|translate[xy]?|scale[xy]?|rotate|skew[xy]?|saturate|brightness|contrast|grayscale|sepia|hue-rotate|drop-shadow)\($/i;
function validValue(name: string, value: string) {
  if (value.length > 640 || !/^[A-Za-z0-9#%., ()/+*-]+$/.test(value) || value.includes('/*'))
    return false;
  if (
    name === 'display' &&
    !/^(?:grid|inline-grid|flex|inline-flex|block|inline-block|inline|flow-root)$/.test(value)
  )
    return false;
  if (
    value.includes('--') &&
    (name.startsWith('--') ||
      value.replace(/var\(\s*--event-[a-z][a-z0-9-]{0,39}\s*(?=[,)])/g, '').includes('--'))
  )
    return false;
  if (
    /repeat\(/i.test(value) &&
    (!/repeat\(\s*(?:[1-9]|1[0-2]|auto-fit|auto-fill)\s*,/i.test(value) ||
      [...value.matchAll(/repeat\(/gi)].length > 1)
  )
    return false;
  if (name === 'font-family')
    return ['serif', 'sans-serif', 'monospace', 'system-ui'].includes(value);
  let depth = 0;
  for (const [token] of value.matchAll(/[a-zA-Z0-9_-]*\(|\)/g)) {
    if (token === ')') {
      if (--depth < 0) return false;
    } else if (++depth > 5 || !func.test(token)) return false;
  }
  return depth === 0 && !/[0-9]{5}|[0-9]e[+-]?[0-9]/i.test(value.replace(/#[0-9a-fA-F]{3,8}/g, ''));
}

type Rule = {
  selectors: string[];
  maxWidth: number;
  minWidth: number;
  declarations: Record<string, string>;
};
export type CampaignSheet = { rules: Rule[]; error: string };

export function parseCampaignCss(css = ''): CampaignSheet {
  const rules: Rule[] = [];
  const invalid = (error: string): CampaignSheet => ({ rules: [], error });
  if (cssBytes(css) > cssLimit) return invalid(tr('样式表不能超过 12 KiB。'));
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(css)) return invalid(tr('样式表含有控制字符。'));
  let input = css.replace(/\/\*[\s\S]*?\*\//g, ' ').trim();
  if (!input) return { rules, error: '' };
  let maxWidth = 0,
    minWidth = 0;
  while (input) {
    const media =
      !maxWidth &&
      !minWidth &&
      input.match(/^@media\s*\(\s*(min|max)-width\s*:\s*([1-9][0-9]{2,3})px\s*\)\s*\{/i);
    if (media) {
      const width = Number(media[2]);
      if (width < 280 || width > 2560) return invalid(tr('媒体查询宽度须为 280–2560px。'));
      if (media[1]!.toLowerCase() === 'min') minWidth = width;
      else maxWidth = width;
      input = input.slice(media[0].length).trimStart();
      continue;
    }
    if ((maxWidth || minWidth) && input.startsWith('}')) {
      minWidth = maxWidth = 0;
      input = input.slice(1).trimStart();
      continue;
    }
    if (rules.length >= 96) return invalid(tr('样式表最多包含 96 条规则。'));
    const match = input.match(/^([^{}]+)\{([^{}]*)\}/);
    const at = tr('第') + ' ' + (rules.length + 1) + ' ' + tr('条规则：');
    if (!match) return invalid(at + tr('请检查选择器和大括号。'));
    const selectors = match[1]!.split(',').map((x) => x.replace(/\s+/g, ' ').trim());
    if (selectors.some((x) => !selector.test(x)))
      return invalid(at + tr('请选择宣传页支持的类名。'));
    const declarations: Record<string, string> = {};
    for (const line of match[2]!.split(';')) {
      if (!line.trim()) continue;
      const colon = line.indexOf(':');
      const name = line.slice(0, colon).trim().toLowerCase();
      const value = line
        .slice(colon + 1)
        .replace(/\s+/g, ' ')
        .trim();
      if (
        colon < 1 ||
        !property.test(name) ||
        (selectors.includes('.poster') && !name.startsWith('--event-'))
      )
        return invalid(at + name + ' · ' + tr('含有不支持的属性。'));
      if (!validValue(name, value)) return invalid(at + name + ' ' + tr('的值不受支持。'));
      declarations[
        name.startsWith('--') ? name : name.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())
      ] = value;
    }
    if (!Object.keys(declarations).length) return invalid(at + tr('请填写 CSS 属性。'));
    rules.push({ selectors, maxWidth, minWidth, declarations });
    input = input.slice(match[0].length).trimStart();
  }
  if (minWidth || maxWidth || !rules.length) return invalid(tr('请检查媒体查询的大括号和内容。'));
  return { rules, error: '' };
}

// Resolve only declared slots. A class pair wins over a single class;
// within the same specificity the last matching declaration wins.
export function campaignStyles(sheet: CampaignSheet, width: number) {
  const enabled = sheet.rules.filter(
    (rule) =>
      (!rule.maxWidth || (width > 0 && width <= rule.maxWidth)) &&
      (!rule.minWidth || width >= rule.minWidth),
  );
  return (
    slot:
      | 'poster'
      | 'story'
      | 'hero'
      | 'title'
      | 'artwork'
      | 'logo'
      | 'dates'
      | 'inner'
      | 'tagline'
      | 'section'
      | 'heading'
      | 'body'
      | 'illustration',
    index?: number,
  ): CSSProperties => {
    const base = '.' + slot;
    const section = '.section-' + ((index ?? 0) + 1);
    const simple: CSSProperties = {},
      nested: CSSProperties = {};
    for (const { selectors, declarations } of enabled) {
      if (
        index === undefined
          ? selectors.includes('.hero ' + base)
          : slot !== 'section' &&
            (selectors.includes(section + ' ' + base) || selectors.includes('.section ' + base))
      ) {
        Object.assign(nested, declarations);
      } else if (selectors.includes(base) || (slot === 'section' && selectors.includes(section))) {
        Object.assign(simple, declarations);
      }
    }
    return Object.assign(simple, nested);
  };
}
