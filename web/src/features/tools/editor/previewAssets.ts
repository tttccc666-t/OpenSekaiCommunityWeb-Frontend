// SPDX-License-Identifier: AGPL-3.0-only
// Keep the ChartMaker resource tree intact. No fetches outside the built site.
import { onScopeDispose } from 'vue';
import type { SkinId } from './noteSkins';

export function trailTexture(skin: SkinId, guide: boolean) {
  return (
    'notes/' +
    (skin === 'custom02' ? '02' : '01') +
    '/' +
    (guide ? 'touchLine_eff' : 'longNoteLine')
  );
}

// The lower 56px strip of each colour pair is the unlit Guide. Stay
// one pixel inside each edge to avoid sampling the neighbouring strip.
export function guideRow(critical: boolean, progress: number) {
  return (critical ? 223 : 111) - 54 * progress;
}

const sources = import.meta.glob<string>('./chartmaker/**/*.png', {
  eager: true,
  query: '?url',
  import: 'default',
});
export const previewURLs = new Map(
  Object.entries(sources).map(([path, url]) => [path.slice('./chartmaker/'.length, -4), url]),
);
export type FetchSprite = (name: string) => HTMLImageElement | undefined;

export function usePreviewAssets(repaint: () => void) {
  const textures = new Map<string, HTMLImageElement>();
  let request = 0;
  function refresh() {
    if (!request)
      request = requestAnimationFrame(() => {
        request = 0;
        repaint();
      });
  }
  const texture: FetchSprite = (name) => {
    const url = previewURLs.get(name);
    if (!url) return;
    let img = textures.get(name);
    if (!img) {
      img = new Image();
      img.decoding = 'async';
      img.onload = refresh;
      textures.set(name, img);
      img.src = url;
    }
    if (img.complete && img.naturalWidth) return img;
  };
  onScopeDispose(() => {
    cancelAnimationFrame(request);
    for (const image of textures.values()) image.onload = null;
    textures.clear();
  });
  return texture;
}
