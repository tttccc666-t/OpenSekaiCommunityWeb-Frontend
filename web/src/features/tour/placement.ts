type Size = Pick<DOMRect, 'height' | 'width'>;
type Side = 'right' | 'left' | 'above' | 'below';

export interface Placement {
  side: Side;
  target: { left: string; top: string; width: string; height: string };
  card: { left: string; top: string };
}

const gap = 18;
const padding = 12;

export function positionCard(stage: DOMRect, panel: Size, box: DOMRect): Placement | undefined {
  if (
    box.width <= 0 ||
    box.height <= 0 ||
    box.left < stage.left ||
    box.top < stage.top ||
    box.right > stage.right ||
    box.bottom > stage.bottom ||
    panel.width + 2 * padding > stage.width ||
    panel.height + 2 * padding > stage.height
  )
    return;

  const left = Math.max(2, box.left - stage.left - 4);
  const top = Math.max(2, box.top - stage.top - 4);
  const right = Math.min(stage.width - 2, box.right - stage.left + 4);
  const bottom = Math.min(stage.height - 2, box.bottom - stage.top + 4);
  const center = (at: number, size: number, limit: number) =>
    Math.max(padding, Math.min(at - size / 2, limit - size - padding));
  let x = center((left + right) / 2, panel.width, stage.width);
  let y = center((top + bottom) / 2, panel.height, stage.height);
  let side: Side;
  if (right + gap + panel.width + padding <= stage.width) {
    side = 'right';
    x = right + gap;
  } else if (bottom + gap + panel.height + padding <= stage.height) {
    side = 'below';
    y = bottom + gap;
  } else if (top - gap - panel.height >= padding) {
    side = 'above';
    y = top - gap - panel.height;
  } else if (left - gap - panel.width >= padding) {
    side = 'left';
    x = left - gap - panel.width;
  } else return;
  return {
    side,
    target: {
      left: left + 'px',
      top: top + 'px',
      width: right - left + 'px',
      height: bottom - top + 'px',
    },
    card: { left: x + 'px', top: y + 'px' },
  };
}

// A modal blocks hit testing on the page behind it. Check clipping ancestors
// and fixed navigation instead of relying on document.elementFromPoint().
function obscured(target: Element, box: DOMRect, bars: Element[]) {
  if (target.closest('[hidden], [inert], [aria-hidden="true"]')) return true;
  for (const bar of bars) {
    if (bar.contains(target)) continue;
    const edge = bar.getBoundingClientRect();
    if (
      edge.width &&
      edge.height &&
      edge.top < box.bottom &&
      edge.bottom > box.top &&
      edge.left < box.right &&
      edge.right > box.left
    )
      return true;
  }
  for (
    let node: Element | null = target;
    node && node !== document.body;
    node = node.parentElement
  ) {
    const style = getComputedStyle(node);
    if (style.visibility === 'hidden' || style.opacity === '0') return true;
    if (node === target || (style.overflowX === 'visible' && style.overflowY === 'visible'))
      continue;
    const clip = node.getBoundingClientRect();
    if (
      style.overflowX &&
      style.overflowX !== 'visible' &&
      (box.left < clip.left || box.right > clip.right)
    )
      return true;
    if (
      style.overflowY &&
      style.overflowY !== 'visible' &&
      (box.top < clip.top || box.bottom > clip.bottom)
    )
      return true;
  }
  return false;
}

export function locateStep(stage: HTMLElement, card: HTMLElement, selectors: string[]) {
  const bounds = stage.getBoundingClientRect();
  const size = { width: card.offsetWidth, height: card.offsetHeight };
  const bars = Array.from(
    document.querySelectorAll(
      '.mobile-bar, .mobile-navigation, .glisse-navigation-topbar, .glisse-navigation-tabs, .game-navigation, .glisse-navigation-game-header',
    ),
  );
  for (const selector of selectors) {
    for (const target of document.querySelectorAll(selector)) {
      const box = target.getBoundingClientRect();
      const placement = positionCard(bounds, size, box);
      if (placement && !obscured(target, box, bars)) return placement;
    }
  }
}
