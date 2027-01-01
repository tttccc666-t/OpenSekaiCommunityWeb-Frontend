// Uniform time steps. Harmonic tangents keep peaks flat and segments
// monotone, so the spline can't show a value beyond its two observations.
export function seriesPaths(
  values: (number | null)[],
  ceiling: number,
  width: number,
  height: number,
) {
  if (!values.length || ceiling <= 0 || width <= 0 || height <= 0) return [];
  const step = width / Math.max(values.length - 1, 1);
  const round = (n: number) => Math.round(n * 100) / 100;
  const groups: { line: string; area: string; x: number; y: number; single: boolean }[] = [];
  for (let i = 0; i < values.length; i++) {
    if (values[i] === null) continue;
    const left = i;
    while (i + 1 < values.length && values[i + 1] !== null) i++;
    const y = (j: number) => height * (1 - values[j]! / ceiling);
    const x = (j: number) => (values.length === 1 ? width / 2 : j * step);
    const slope = (j: number) => {
      if (j === left) return y(j + 1) - y(j);
      if (j === i) return y(j) - y(j - 1);
      const a = y(j) - y(j - 1),
        b = y(j + 1) - y(j);
      return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    };
    let line = 'M' + round(x(left)) + ' ' + round(y(left));
    for (let j = left; j < i; j++) {
      line +=
        'C' +
        [
          x(j) + step / 3,
          y(j) + slope(j) / 3,
          x(j + 1) - step / 3,
          y(j + 1) - slope(j + 1) / 3,
          x(j + 1),
          y(j + 1),
        ]
          .map(round)
          .join(' ');
    }
    groups.push({
      line,
      area: line + 'V' + height + 'H' + round(x(left)) + 'Z',
      x: x(left),
      y: y(left),
      single: left === i,
    });
  }
  return groups;
}
export function scaleFor(max: number) {
  const step = Math.pow(10, Math.floor(Math.log10(Math.max(1, max / 4))));
  return (
    step *
    ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(
      (v) => Number.isInteger(v * step) && v * step * 4 >= max,
    ) ?? 10) *
    4
  );
}
