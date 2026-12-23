import type { ObjectDirective } from 'vue';
import type { PanelRenderer } from './panelRuntime';

// Decorate the panel, never reparent its Vue children. Switching material must
// not reset a form, move focus, interrupt audio, or remount the router view.
const panels = new Set<HTMLElement>();
let appearance: MutationObserver | undefined;
let viewport: IntersectionObserver | undefined;
let renderer: PanelRenderer | undefined;
let active = false;
let generation = 0;

function syncMaterial() {
  const enabled = panels.size > 0 && document.documentElement.dataset.surface === 'glass';
  if (active === enabled) return;
  active = enabled;
  const current = ++generation;
  if (!enabled) {
    viewport?.disconnect();
    viewport = undefined;
    renderer?.destroy();
    renderer = undefined;
    return;
  }
  void import('./panelRuntime')
    .then(({ createPanelRenderer }) => {
      if (generation !== current) return;
      renderer = createPanelRenderer();
      if (typeof IntersectionObserver !== 'undefined') {
        viewport = new IntersectionObserver(
          (entries) => {
            for (const { target, isIntersecting } of entries) {
              if (generation !== current || !(target instanceof HTMLElement) || !panels.has(target))
                continue;
              if (isIntersecting) renderer?.show(target);
              else renderer?.hide(target);
            }
          },
          { rootMargin: '180px' },
        );
      }
      panels.forEach(observe);
    })
    .catch(() => {
      // The solid panel is already complete and readable without this chunk.
      if (current === generation) active = false;
    });
}
function observe(panel: HTMLElement) {
  // A manual popover is hidden during mount and already in the top layer
  // when showPopover runs. Don't wait for its first intersection record.
  if (viewport && !panel.hasAttribute('popover')) viewport.observe(panel);
  else renderer?.show(panel);
}

export const vGlassPanel: ObjectDirective<HTMLElement> = {
  mounted(panel, binding) {
    // Embedded controls share the surrounding panel's material.
    if (binding.value === false) return;
    panels.add(panel);
    if (panels.size === 1) {
      appearance = new MutationObserver(syncMaterial);
      appearance.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-surface'],
      });
      syncMaterial();
    }
    observe(panel);
  },
  beforeUnmount(panel) {
    if (!panels.delete(panel)) return;
    viewport?.unobserve(panel);
    renderer?.hide(panel);
    if (!panels.size) {
      appearance?.disconnect();
      appearance = undefined;
      syncMaterial();
    }
  },
};
