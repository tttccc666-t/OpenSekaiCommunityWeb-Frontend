export function canOpen(target: EventTarget | null | undefined): target is HTMLSelectElement {
  return (
    target instanceof HTMLSelectElement &&
    target.isConnected &&
    !target.multiple &&
    target.size <= 1 &&
    !target.matches(':disabled, [data-native-select]') &&
    !target.closest('[inert], [hidden], dialog:not([open])')
  );
}

// Keep references, not just values. A required placeholder can have an empty
// value, two options can share a value and a Vue option may hold a non-string.
export function choicesFor(select: HTMLSelectElement) {
  let lastGroup: HTMLOptGroupElement | null = null;
  return Array.from(select.options)
    .filter((option) => !option.closest('[hidden]'))
    .map((option) => {
      const group = option.closest('optgroup');
      const heading = group !== lastGroup ? group?.label : undefined;
      lastGroup = group;
      return {
        option,
        heading,
        label: option.label,
        disabled: option.disabled || Boolean(group?.disabled),
      };
    });
}

export function popupPlacement(
  box: DOMRect,
  viewport: Pick<VisualViewport, 'width' | 'height' | 'offsetTop' | 'offsetLeft'>,
  menu: { width: number; height: number },
) {
  const edge = 10;
  const gap = 6;
  const { offsetTop, offsetLeft, width, height } = viewport;
  const below = offsetTop + height - edge - box.bottom - gap;
  const above = box.top - gap - offsetTop - edge;
  const flipped = below < menu.height && above > below;
  // A narrow landscape viewport or magnification can temporarily leave less
  // than one row on either side. In that case overlap the field, not the edge.
  const available = Math.min(height - 2 * edge, Math.max(64, flipped ? above : below));
  const top = flipped ? box.top - gap - Math.min(menu.height, available) : box.bottom + gap;
  const left =
    box.left + menu.width > offsetLeft + width - edge ? box.right - menu.width : box.left;
  return {
    left: Math.max(offsetLeft + edge, Math.min(left, offsetLeft + width - edge - menu.width)),
    top: Math.max(
      offsetTop + edge,
      Math.min(top, offsetTop + height - edge - Math.min(menu.height, available)),
    ),
    available,
    flipped,
  };
}
