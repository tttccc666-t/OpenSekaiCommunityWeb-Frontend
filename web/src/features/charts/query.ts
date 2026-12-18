import type { LocationQuery } from 'vue-router';

export function chartIdFromQuery(value: LocationQuery[string]): number | null {
  if (typeof value !== 'string' || !/^[1-9]\d{0,15}$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

export function finiteDuration(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

export function initialAudioPosition(
  filler: number,
  duration: number | null,
  skip: boolean,
): number {
  if (
    !skip ||
    !Number.isFinite(filler) ||
    filler <= 0 ||
    duration === null ||
    !Number.isFinite(duration) ||
    duration <= 0
  )
    return 0;
  return filler < duration ? filler : 0;
}

export function formatAudioTime(value: number | null): string {
  if (value === null || !Number.isFinite(value) || value < 0) return '--:--';
  const seconds = Math.floor(value);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
