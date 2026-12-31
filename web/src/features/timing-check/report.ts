// Detection and presentation must agree about which differences deserve a warning.
// Keep this module independent of the chart reader so a cached check stays cheap.
export const timingStatuses = [
  'aligned',
  'reference',
  'offset',
  'drift',
  'outside',
  'uncertain',
] as const;
export const tolerance = 28;
export const step = 4;
// Separate the original and shifted ±28 ms windows by a detector hop on each side.
export const reviewDistance = 2 * (tolerance + step);

export type TimingSlice = {
  start: number;
  end: number;
  tested: number;
  matched: number;
  offsetMs: number;
  reliable: boolean;
};
export type Alignment = {
  segments?: TimingSlice[];
  outside?: number;
  attacks?: number;
  status: (typeof timingStatuses)[number];
  tested: number;
  matched: number;
  corrected: number;
  // Hits at the editor's narrow-window offset, if it offered one.
  alternative?: number;
  // Signed note time minus attack time, in ms. Positive means the note is late.
  offsetMs: number;
  endMs?: number;
};
export function needsReview(result: Alignment) {
  return result.status === 'offset' || result.status === 'drift' || result.status === 'outside';
}
