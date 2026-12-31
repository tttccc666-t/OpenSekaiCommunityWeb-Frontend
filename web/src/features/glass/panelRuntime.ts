import { createElement } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { Glass } from 'glisse';
import { observeGlisseTheme } from './glisseTypes';

// A single lazily loaded React tree for the visible non-interactive surfaces.
// Only the decoration is portalled. Controls remain siblings, never nested
// inside a second Glisse control or in the inert decorative subtree.
export function createPanelRenderer() {
  let material = createElement(Glass, { variant: 'regular' });
  const plates = new Map<HTMLElement, HTMLDivElement>();
  let key = 0;
  let disposed = false;
  let queued = false;
  let theme = 'light';
  const stop = observeGlisseTheme((next) => {
    if (theme === next) return;
    theme = next;
    for (const plate of plates.values()) plate.dataset.theme = theme;
    if (plates.size) refit();
  });
  // Glisse samples the optical properties on render/resize. A change between
  // balanced and full quality doesn't resize a panel or toggle refraction.
  function refit() {
    material = createElement(Glass, { variant: 'regular' });
    schedule();
  }
  const quality = new MutationObserver(refit);
  quality.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-glass-quality'],
  });
  const root = createRoot(document.createDocumentFragment(), {
    onUncaughtError: () => {
      for (const plate of plates.values()) plate.remove();
      plates.clear();
    },
  });
  function schedule() {
    if (queued || disposed) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      if (disposed) return;
      root.render(
        Array.from(plates.values(), (plate) =>
          createPortal(material, plate, plate.dataset.panelMaterial),
        ),
      );
    });
  }
  return {
    show(panel: HTMLElement) {
      if (disposed || plates.has(panel)) return;
      const plate = document.createElement('div');
      plate.dataset.panelMaterial = String(++key);
      plate.dataset.theme = theme;
      // Above content, a wallpaper lens would erase the rows and artwork
      // behind the popup. Let Glisse frost the live backdrop instead.
      if (
        panel.hasAttribute('popover') ||
        panel.closest('dialog') ||
        panel.hasAttribute('data-live-backdrop')
      ) {
        plate.dataset.glisseRefraction = 'off';
      }
      plate.setAttribute('aria-hidden', 'true');
      plate.inert = true;
      panel.append(plate);
      plates.set(panel, plate);
      schedule();
    },
    hide(panel: HTMLElement) {
      const plate = plates.get(panel);
      if (!plate) return;
      plate.remove();
      plates.delete(panel);
      schedule();
    },
    destroy() {
      disposed = true;
      stop();
      quality.disconnect();
      root.unmount();
      for (const plate of plates.values()) plate.remove();
      plates.clear();
    },
  };
}
export type PanelRenderer = ReturnType<typeof createPanelRenderer>;
