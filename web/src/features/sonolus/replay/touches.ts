import { upper, type InputData } from './judgments';
type Sample = { time: number; x: number; y: number; id: number };
export function touchTrack(input: InputData) {
  const { width, height } = input.playArea;
  const { l, t, x, y } = input.touches;
  if (
    !(width > 0 && height > 0) ||
    l.reduce((a, b) => a + b, 0) !== t.length ||
    x.length !== t.length ||
    y.length !== t.length
  )
    throw Error('Invalid play area');
  const points: Sample[] = [];
  let i = 0;
  // Deltas reset at the beginning of each contact. They are not interleaved,
  // including when several fingers are on the screen simultaneously.
  for (let id = 0; id < l.length; id++) {
    let time = 0,
      dx = 0,
      dy = 0;
    for (let j = 0; j < l[id]; j++, i++) {
      time += t[i];
      dx += x[i];
      dy += y[i];
      points.push({ time: time / 1000, x: dx / width + 0.5, y: 0.5 - dy / height, id });
    }
  }
  points.sort((a, b) => a.time - b.time);
  return { aspect: width / height, points };
}

export type Track = ReturnType<typeof touchTrack>;
const palette = ['#e3d2ff', '#73ffee', '#ffcf88', '#ffa7de', '#aad3ff', '#c7fc89'];
export function paintHands(canvas: HTMLCanvasElement, track: Track, time: number) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w || !h) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const { points } = track;
  const end = upper(points, time);
  const radius = Math.max(6, w * 0.021);
  const prev = new Map<number, Sample>();
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(2, radius * 0.22);
  for (let i = Math.max(upper(points, time - 0.17), end - 1200); i < end; i++) {
    const p = points[i],
      a = prev.get(p.id);
    prev.set(p.id, p);
    if (!a) continue;
    ctx.strokeStyle = palette[p.id % palette.length];
    ctx.globalAlpha = Math.max(0, 1 - (time - p.time) / 0.17) * 0.8;
    ctx.beginPath();
    ctx.moveTo(a.x * w, a.y * h);
    ctx.lineTo(p.x * w, p.y * h);
    ctx.stroke();
  }
  for (const p of prev.values()) {
    const alpha = Math.min(1, 1 - (time - p.time - 0.035) / 0.13);
    if (alpha <= 0 || p.x < 0 || p.y < 0 || p.x > 1 || p.y > 1) continue;
    const color = palette[p.id % palette.length];
    ctx.globalAlpha = alpha;
    ctx.shadowColor = color;
    ctx.shadowBlur = radius * 0.55;
    ctx.fillStyle = color + '40';
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(p.x * w, p.y * h, radius * (1.3 - 0.3 * alpha), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(p.x * w, p.y * h, radius * 0.18, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
