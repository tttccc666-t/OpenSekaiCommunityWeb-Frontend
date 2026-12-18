/** The middle of the playable segment, not a manifest-supplied arbitrary seek. */
export function middleAudioPosition(
  duration: number | null,
  filler: number,
  skip: boolean,
): number {
  if (duration === null || !Number.isFinite(duration) || duration <= 0) return 0;
  const start = skip && Number.isFinite(filler) && filler > 0 && filler < duration ? filler : 0;
  return start + (duration - start) / 2;
}
export function chartTime(audioTime: number, filler: number): number {
  return Number.isFinite(audioTime) && Number.isFinite(filler)
    ? Math.max(0, audioTime - Math.max(0, filler))
    : 0;
}
