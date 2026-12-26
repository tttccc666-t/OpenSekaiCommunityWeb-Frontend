import type { Analysis } from './contract';

export function sampleCurve(data: Analysis, seconds: number) {
  const count = data.curve.length;
  const x = Math.max(0, Math.min(count - 1, (seconds - data.start) * 4));
  const i = Math.floor(x),
    next = Math.min(i + 1, count - 1);
  return data.curve[i] + (data.curve[next] - data.curve[i]) * (x - i);
}
export function graph(data: Analysis) {
  const { curve, start, end } = data;
  const peak = Math.max(...curve),
    low = Math.min(...curve);
  const span = Math.max(0.01, peak - low);
  const bottom = low - span * 0.08,
    top = peak + span * 0.08;
  const ratio = (value: number) => (top - value) / (top - bottom);
  const time = (seconds: number) => Math.max(0, Math.min(1, (seconds - start) / (end - start)));
  const coords = curve.map((v, i) => [start + i / 4, v]).filter(([t]) => t < end);
  coords.push([end, sampleCurve(data, end)]);
  const path = coords
    .map(
      ([t, v], i) =>
        (i ? 'L' : 'M') + (time(t) * 800).toFixed(2) + ' ' + (ratio(v) * 144).toFixed(2),
    )
    .join(' ');
  return {
    peak,
    average: curve.reduce((a, b) => a + b, 0) / curve.length,
    path,
    ratio,
    time,
    labels: Array.from({ length: 5 }, (_, i) => top - (i * (top - bottom)) / 4),
  };
}
export function standout(data: Analysis) {
  const top = new Set(data.summary.tags);
  return [...data.traits]
    .sort(([a, x], [b, y]) => Number(top.has(b)) - Number(top.has(a)) || y - x)
    .slice(0, 3)
    .map(([name, percent]) => ({
      name,
      percent,
      example: data.windows.find((w) => w.tags.includes(name)),
    }));
}
