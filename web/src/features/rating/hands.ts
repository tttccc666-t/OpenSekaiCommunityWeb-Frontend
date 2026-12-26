export type Hand = 'L' | 'R';
export const handColors = { L: '#43dcff', R: '#ff8eb9' } as const;

// pjsk-rating interleaves pinkies and thumbs after the six core fingers.
export function handOf(label: string): Hand | undefined {
  if (/^(左|L)/.test(label)) return 'L';
  if (/^(右|R)/.test(label)) return 'R';
}
