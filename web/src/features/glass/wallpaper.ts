import { parseAccent } from '../../lib/accent';

// One self-contained image for all lenses. Use broad colour changes and a few
// narrow seams: regular glass softens them, while the bevel bends them. No
// live canvas to upload each frame, or cross-origin access to user artwork.
export function glassWallpaper(theme: 'light' | 'dark', accent: string): string {
  const dark = theme === 'dark';
  const hue = parseAccent(accent) || (dark ? '#9464ff' : '#977af5');
  const paper = dark ? '#0d142e' : '#f8faff';
  const gradient = (id: string, colors: string[], axis = 'x2="1" y2="1"') =>
    `<linearGradient id="${id}" ${axis}>${colors
      .map((color, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${color}"/>`)
      .join('')}</linearGradient>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1080" viewBox="0 0 1600 1080" preserveAspectRatio="none">
    <defs>
      ${gradient('sky', ['#433684', '#192d72', '#19728c', '#22375b'])}
      ${gradient('dusk', ['#142455', hue, '#ed608c', '#805fc5'], 'x1="0" y1="0.9" x2="1" y2="0"')}
      ${gradient('violet', [hue, '#403cbe', '#35206d', '#548fff'])}
      ${gradient('tide', ['#3459bc', '#10beb1', '#61be83', '#3d84ef'], 'x2="1" y2="0.3"')}
      ${gradient('depth', ['#062d62', '#2c3e92', hue, '#15264c'])}
    </defs>
    <rect width="1600" height="1080" fill="url(#sky)"/>
    <path d="M0 0H1600V276C1160 480 1010 64 549 217S163 552 0 524Z" fill="url(#dusk)"/>
    <path d="M0 0H1340C1048 73 927 298 642 335S223 223 0 434Z" fill="url(#violet)" opacity=".85"/>
    <path d="M0 0H1120C679 463 317 -75 0 332Z" fill="url(#sky)"/>
    <path d="M0 604C451 227 632 927 1123 484Q1335 290 1600 392V1080H0Z" fill="url(#tide)"/>
    <path d="M0 935C379 494 690 1095 1174 697Q1414 482 1600 538V1080H0Z" fill="url(#depth)"/>
    <path d="M0 1080V753C407 604 641 1277 1260 838Q1423 722 1600 770V1080Z" fill="url(#dusk)" opacity=".72"/>
    <path d="M0 1080V865C420 743 467 1240 1150 993Q1390 879 1600 988V1080Z" fill="url(#sky)"/>
    <rect width="1600" height="1080" fill="${paper}" opacity="${dark ? 0.56 : 0.72}"/>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
