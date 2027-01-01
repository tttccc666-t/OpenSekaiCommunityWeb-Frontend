import type { Hourly } from './creatorInsights';

// Parse server day labels as calendar dates, independently of browser time zone.
export function hourMatrix(first: string, hours: Hourly) {
  const week: (number | null)[][] = Array.from({ length: 7 }, () => Array(24).fill(null));
  const offset = (new Date(first).getUTCDay() + 6) % 7;
  for (const [index, counts] of hours.daily.entries()) {
    const row = week[(index + offset) % 7];
    counts.forEach((value, i) => {
      if (value != null) row[i] = (row[i] ?? 0) + value;
    });
  }
  return week;
}
export function shade(value: number | null, max: number) {
  if (value === null) return -1;
  if (!value || max < 1) return 0;
  return Math.min(5, Math.ceil((value / max) * 5));
}
