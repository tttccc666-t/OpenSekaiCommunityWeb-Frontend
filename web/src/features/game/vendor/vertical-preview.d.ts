export interface VerticalPreview {
  setTime(value: number): void;
  setSpeed(value: number): void;
  setWindow(value: number): void;
  previewSeconds(): number;
  flowSpeed(): number;
  destroy(): void;
  duration: number;
  noteCount: number;
  warnings: string[];
}
export function mountVerticalPreview(
  container: HTMLElement,
  score: unknown,
  options?: {
    signal?: AbortSignal;
    onSeek?: (time: number) => void;
    onSpeedChange?: (speed: number) => void;
    speed?: number;
    secondsAhead?: number;
    sourceUrl?: string;
    translate?: (key: string, ...values: unknown[]) => string;
  },
): VerticalPreview;
