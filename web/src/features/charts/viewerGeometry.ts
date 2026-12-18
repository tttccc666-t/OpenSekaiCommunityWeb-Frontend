export interface Point {
  x: number;
  y: number;
}
export interface ImageSize {
  width: number;
  height: number;
}
export interface ImageTransform extends Point {
  scale: number;
}

export function fitImage(image: ImageSize, viewport: ImageSize): number {
  if (image.width <= 0 || image.height <= 0 || viewport.width <= 0 || viewport.height <= 0)
    return 1;
  return Math.min(
    1,
    Math.max(1, viewport.width - 40) / image.width,
    Math.max(1, viewport.height - 40) / image.height,
  );
}

export function constrainImage(
  transform: ImageTransform,
  image: ImageSize,
  viewport: ImageSize,
): ImageTransform {
  const limitX = Math.max(0, (image.width * transform.scale - viewport.width) / 2);
  const limitY = Math.max(0, (image.height * transform.scale - viewport.height) / 2);
  return {
    scale: transform.scale,
    x: limitX === 0 ? 0 : Math.max(-limitX, Math.min(limitX, transform.x)),
    y: limitY === 0 ? 0 : Math.max(-limitY, Math.min(limitY, transform.y)),
  };
}

export function zoomImage(transform: ImageTransform, scale: number, anchor: Point): ImageTransform {
  const ratio = scale / transform.scale;
  return {
    scale,
    x: anchor.x - (anchor.x - transform.x) * ratio,
    y: anchor.y - (anchor.y - transform.y) * ratio,
  };
}
