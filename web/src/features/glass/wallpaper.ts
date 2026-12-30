import { glassEdges, parseAccent } from '../../lib/accent';

// A quiet, full-bleed texture for Glisse's refraction. Keep the two ends
// identical to Safari's chrome, including with a custom accent. The artwork
// in the foreground supplies the colour, not a second illustration behind it.
export function glassWallpaper(theme: 'light' | 'dark', accent: string): string {
  const dark = theme === 'dark';
  const { top, bottom } = glassEdges(theme, accent);
  const hue = parseAccent(accent) || (dark ? '#8597ca' : '#7984c2');
  const paper = dark ? '#15161B' : '#F9F9FC';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1080" viewBox="0 0 1600 1080" preserveAspectRatio="none">
    <defs>
      <linearGradient id="paper" x2="0" y2="1">
        <stop stop-color="${top}"/>
        <stop offset=".48" stop-color="${paper}"/>
        <stop offset="1" stop-color="${bottom}"/>
      </linearGradient>
      <radialGradient id="ambient">
        <stop stop-color="${hue}" stop-opacity="${dark ? 0.095 : 0.08}"/>
        <stop offset="1" stop-color="${hue}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="1600" height="1080" fill="url(#paper)"/>
    <ellipse cx="60" cy="420" rx="560" ry="420" fill="url(#ambient)"/>
    <ellipse cx="1570" cy="730" rx="610" ry="350" fill="url(#ambient)" opacity=".6"/>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
