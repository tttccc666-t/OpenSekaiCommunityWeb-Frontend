import {
  constrainImage,
  fitImage,
  type ImageSize,
  type ImageTransform,
  type Point,
} from './viewerGeometry';

export const maxAnnotations = 12;
export const maxAnnotationText = 240;
export type ReviewRect = Point & ImageSize;
export interface ReviewAnnotation extends ReviewRect {
  text: string;
}

export function isReviewAnnotation(value: unknown): value is ReviewAnnotation {
  if (!value || typeof value !== 'object') return false;
  const { x, y, width, height, text } = value as ReviewAnnotation;
  return (
    [x, y, width, height].every(Number.isFinite) &&
    x >= 0 &&
    y >= 0 &&
    width > 0 &&
    height > 0 &&
    x + width <= 1 &&
    y + height <= 1 &&
    typeof text === 'string' &&
    /[^\s\p{Z}\p{Cf}]/u.test(text) &&
    Array.from(text).length <= maxAnnotationText
  );
}

// Points in the viewer use the stage center as their origin. Store only fractions
// of the intrinsic image, never screen coordinates or the reviewer's zoom.
export function relativePoint(point: Point, size: ImageSize, view: ImageTransform): Point {
  return {
    x: 0.5 + (point.x - view.x) / (size.width * view.scale),
    y: 0.5 + (point.y - view.y) / (size.height * view.scale),
  };
}
export function selectionRect(start: Point, end: Point): ReviewRect {
  const units = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 1e6);
  const x1 = units(start.x),
    x2 = units(end.x);
  const y1 = units(start.y),
    y2 = units(end.y);
  return {
    x: Math.min(x1, x2) / 1e6,
    y: Math.min(y1, y2) / 1e6,
    width: Math.abs(x2 - x1) / 1e6,
    height: Math.abs(y2 - y1) / 1e6,
  };
}
export function focusRect(rect: ReviewRect, image: ImageSize, stage: ImageSize): ImageTransform {
  const scale = Math.max(
    fitImage(image, stage),
    Math.min(
      8,
      (stage.width * 0.72) / (image.width * rect.width),
      (stage.height * 0.72) / (image.height * rect.height),
    ),
  );
  return constrainImage(
    {
      x: (0.5 - rect.x - rect.width / 2) * image.width * scale,
      y: (0.5 - rect.y - rect.height / 2) * image.height * scale,
      scale,
    },
    image,
    stage,
  );
}
