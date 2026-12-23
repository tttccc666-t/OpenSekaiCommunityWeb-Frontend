import { parseCampaignCss } from './campaignCss';
export interface PageStyle {
  backgroundColor: string;
  color: string;
  fontFamily: 'serif' | 'sans-serif' | 'monospace';
  textAlign: 'left' | 'center' | 'right';
  fontSize: number;
  letterSpacing: number;
  fontWeight: '400' | '600' | '800';
}
export interface CampaignSection {
  heading: string;
  body: string;
  layout: 'verse' | 'split' | 'image-left' | 'image-right';
  paddingBlock: number;
  style: PageStyle;
}
export interface EventDesign {
  css?: string;
  tagline: string;
  hero: PageStyle;
  accentColor: string;
  borderRadius: number;
  focus: number;
  motion: 'rise' | 'drift' | 'still';
  ornament: 'star' | 'line' | 'diamond' | 'none';
  sections: CampaignSection[];
}
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const color = (v: unknown) => typeof v === 'string' && /^#[0-9A-Fa-f]{6}$/.test(v);
const integer = (v: unknown, min: number, max: number) =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const text = (v: unknown, max: number) =>
  typeof v === 'string' && v.trim().length > 0 && Array.from(v).length <= max;
const option = (v: unknown, choices: string[]) => typeof v === 'string' && choices.includes(v);
function validStyle(v: unknown) {
  return (
    object(v) &&
    Object.keys(v).length === 7 &&
    color(v.backgroundColor) &&
    color(v.color) &&
    option(v.fontFamily, ['serif', 'sans-serif', 'monospace']) &&
    option(v.textAlign, ['center', 'left', 'right']) &&
    integer(v.fontSize, 28, 80) &&
    integer(v.letterSpacing, 0, 12) &&
    option(v.fontWeight, ['400', '600', '800'])
  );
}
export function isEventDesign(v: unknown): v is EventDesign {
  return (
    object(v) &&
    Object.keys(v).length === (Object.hasOwn(v, 'css') ? 9 : 8) &&
    (!Object.hasOwn(v, 'css') || (typeof v.css === 'string' && !parseCampaignCss(v.css).error)) &&
    text(v.tagline, 50) &&
    color(v.accentColor) &&
    integer(v.borderRadius, 0, 32) &&
    validStyle(v.hero) &&
    integer(v.focus, 0, 100) &&
    option(v.motion, ['drift', 'rise', 'still']) &&
    option(v.ornament, ['star', 'line', 'diamond', 'none']) &&
    Array.isArray(v.sections) &&
    v.sections.length >= 1 &&
    v.sections.length <= 4 &&
    v.sections.every(
      (s: unknown) =>
        object(s) &&
        Object.keys(s).length === 5 &&
        text(s.heading, 40) &&
        text(s.body, 320) &&
        validStyle(s.style) &&
        integer(s.paddingBlock, 36, 140) &&
        option(s.layout, ['verse', 'split', 'image-left', 'image-right']),
    )
  );
}

// Preserve the chosen palette except where it would make text unreadable.
function luminance(hex: string) {
  const channel = (i: number) => {
    const n = parseInt(hex.slice(i, i + 2), 16) / 255;
    return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}
export function legible(bg: string, ink: string) {
  const b = luminance(bg),
    f = luminance(ink);
  if ((Math.max(b, f) + 0.05) / (Math.min(b, f) + 0.05) >= 4.5) return ink;
  return b > 0.179 ? '#000000' : '#ffffff';
}
const fonts = {
  serif: '"Songti SC","Noto Serif CJK SC","Source Han Serif SC","SimSun",serif',
  'sans-serif': 'system-ui,sans-serif',
  monospace: 'ui-monospace,monospace',
};
// Map known values explicitly; never bind a generated object as a Vue style.
export function pageStyle(style: PageStyle) {
  return {
    backgroundColor: style.backgroundColor,
    color: legible(style.backgroundColor, style.color),
    fontFamily: fonts[style.fontFamily],
    textAlign: style.textAlign,
    '--size': style.fontSize + 'px',
    '--tracking': style.letterSpacing + 'px',
    '--weight': style.fontWeight,
    '--canvas': style.backgroundColor,
  };
}
