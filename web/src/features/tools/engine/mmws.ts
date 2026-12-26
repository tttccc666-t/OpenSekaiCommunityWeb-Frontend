import { tr } from '../../../i18n';
// SPDX-License-Identifier: AGPL-3.0-only
// MMWS native format: External-Unofficial-ChartMaker v4.3.3. See NOTICE.txt.
import { blankChart, normalizeChart, type Chart } from './timing.js';

const maxBytes = 16 * 1024 * 1024;
const maxString = 64 * 1024;
const maxRecords = 200_000;
const flicks = ['none', 'up', 'left', 'right'];
const eases = ['linear', 'in', 'out'];
const stepTypes = ['normal', 'hidden', 'skip'];

interface Point {
  tick: number;
  lane: number;
  width: number;
  critical: boolean;
  friction: boolean;
  flick: string;
  speed: number;
}
type Hold = Point & {
  type: 'hold';
  start_type: string;
  ease: string;
  steps: (Point & { type: string; ease: string })[];
  end: Point & { type: string };
};
interface NativeChart extends Chart {
  notes: (Hold | (Point & { type: 'tap' | 'flick' }))[];
  hi_speeds: { tick: number; speed: number }[];
  se_volumes: { tick: number; volume: number }[];
  skills: number[];
  fever: { start: number | null; end: number | null };
}

function check(valid: boolean, message: string): asserts valid {
  if (!valid) throw Error(tr('MMWS 工程：') + message + '。');
}

function validSize(size: number) {
  check(size <= maxBytes, tr('文件不能超过 16 MB'));
}

export async function readMmws(file: File): Promise<Chart> {
  validSize(file.size);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const data = new DataView(bytes.buffer);
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  let pos = 0;
  let limit = bytes.length;
  let remaining = maxRecords;
  function take() {
    check(pos + 4 <= limit, tr('文件截断或分段地址错误'));
    pos += 4;
    return pos - 4;
  }
  const int = () => data.getInt32(take(), true);
  function float() {
    const value = data.getFloat32(take(), true);
    check(Number.isFinite(value), tr('存在无效的浮点数'));
    return value;
  }
  function string() {
    const end = bytes.subarray(0, limit).indexOf(0, pos);
    check(end >= pos && end - pos <= maxString, tr('元数据缺少结束符或过长'));
    const start = pos;
    pos = end + 1;
    try {
      return decoder.decode(bytes.subarray(start, end));
    } catch {
      throw Error(tr('MMWS 工程：元数据不是有效的 UTF-8 文本。'));
    }
  }
  function list<T>(minSize: number, read: () => T): T[] {
    const count = int();
    check(
      count >= 0 && count <= remaining && count * minSize <= limit - pos,
      tr('事件或音符数量异常'),
    );
    remaining -= count;
    return Array.from({ length: count }, read);
  }
  function choice(options: string[]) {
    const value = options[int()];
    check(value !== undefined, tr('音符类型或方向无效'));
    return value;
  }
  function tick(nullable = false) {
    const value = int();
    check(value >= (nullable ? -1 : 0), tr('事件位置无效'));
    return value;
  }
  function feverTick() {
    const value = tick(true);
    return value === -1 ? null : value;
  }

  check(string() === 'MMWS', tr('不是有效的制谱器工程'));
  const version = int();
  check(version >= 1 && version <= 7, tr('暂不支持该版本，请使用 v1–v7'));
  // v1/v2 are sequential. v3+ stores absolute byte addresses, not record counts.
  const offsets = version >= 3 ? [int(), int(), int(), int()] : null;
  function section(index: number) {
    if (!offsets) return;
    limit = offsets[index + 1] ?? bytes.length;
    check(pos === offsets[index] && limit > pos && limit <= bytes.length, tr('分段地址错误'));
  }
  function point(hasFlick: boolean): Point {
    const at = tick();
    const lane = int();
    const width = int();
    const flick = hasFlick ? choice(flicks) : 'none';
    const flags = int();
    check((flags & ~3) === 0, tr('音符标记无效'));
    const speed = version >= 6 ? float() : 1;
    check(speed !== 0, tr('音符速度不能为零'));
    return {
      tick: at,
      lane,
      width,
      flick,
      critical: !!(flags & 1),
      friction: !!(flags & 2),
      speed,
    };
  }
  const chart = blankChart() as NativeChart;
  section(0);
  // Keep media references as inert text. The offset is already in milliseconds.
  chart.metadata = {
    title: string(),
    designer: string(),
    artist: string(),
    music_file: string(),
    offset_ms: float(),
    jacket_file: version >= 2 ? string() : '',
    music_id: version >= 5 ? int() : 0,
  };
  section(1);
  chart.meters = list(12, () => {
    const measure = int(),
      numerator = int(),
      denominator = int();
    check(numerator > 0 && denominator > 0, tr('拍号无效'));
    return { measure, numerator, denominator };
  });
  chart.bpms = list(8, () => ({ tick: tick(), bpm: float() }));
  if (version >= 3) chart.hi_speeds = list(8, () => ({ tick: tick(), speed: float() }));
  if (version >= 7) chart.se_volumes = list(8, () => ({ tick: tick(), volume: float() }));
  if (version >= 2) {
    chart.skills = list(4, () => tick());
    chart.fever = { start: feverTick(), end: feverTick() };
  }
  section(2);
  chart.notes = list(20, () => {
    const tap = point(true);
    return { ...tap, type: tap.flick === 'none' ? 'tap' : 'flick' };
  });
  section(3);
  const holds = list<Hold>(44, () => {
    const flags = version >= 4 ? int() : 0;
    check((flags & ~7) === 0, tr('滑条标记无效'));
    const endpoint = (mask: number) => (flags & 4 ? 'guide' : flags & mask ? 'hidden' : 'normal');
    return {
      ...point(false),
      type: 'hold',
      start_type: endpoint(1),
      ease: choice(eases),
      steps: list(24, () => ({ ...point(false), type: choice(stepTypes), ease: choice(eases) })),
      end: { ...point(true), type: endpoint(2) },
    };
  });
  check(pos === bytes.length, tr('文件尾存在无法识别的数据'));
  chart.notes = chart.notes.concat(holds);
  return normalizeChart(chart);
}

export function writeMmws(input: Chart): Uint8Array<ArrayBuffer> {
  check(
    !!input.metadata && typeof input.metadata === 'object' && !Array.isArray(input.metadata),
    tr('元数据无效'),
  );
  check(Number.isFinite(input.metadata.offset_ms), tr('音乐偏移无效'));
  const chart = normalizeChart({ ...input }) as NativeChart;
  let bytes = new Uint8Array(4096);
  let data = new DataView(bytes.buffer);
  let pos = 0;
  let remaining = maxRecords;
  const encoder = new TextEncoder();
  function reserve(size: number) {
    const start = pos;
    pos += size;
    validSize(pos);
    if (pos > bytes.length) {
      const next = new Uint8Array(Math.min(maxBytes, Math.max(pos, bytes.length * 2)));
      next.set(bytes);
      bytes = next;
      data = new DataView(bytes.buffer);
    }
    return start;
  }
  function int(value: number) {
    check(
      Number.isInteger(value) && value >= -2147483648 && value <= 2147483647,
      tr('整数超出范围'),
    );
    const start = reserve(4);
    data.setInt32(start, value, true);
  }
  function float(value: number) {
    check(Number.isFinite(Math.fround(value)), tr('浮点数超出范围'));
    const start = reserve(4);
    data.setFloat32(start, value, true);
  }
  function string(value: string) {
    check(
      typeof value === 'string' && value.length <= maxString && !/[\0\ud800-\udfff]/u.test(value),
      tr('元数据含非法字符或过长'),
    );
    const text = encoder.encode(value);
    check(text.length <= maxString, tr('元数据过长'));
    const start = reserve(text.length + 1);
    bytes.set(text, start); // The final reserved byte is zero.
  }
  function list<T>(items: T[], write: (item: T) => void) {
    remaining -= items.length;
    check(remaining >= 0, tr('事件或音符数量过多'));
    int(items.length);
    for (const item of items) write(item);
  }
  function choice(options: string[], value: string) {
    const index = options.indexOf(value);
    check(index !== -1, tr('音符类型或方向无效'));
    int(index);
  }
  function tick(value: number) {
    check(value >= 0, tr('事件位置无效'));
    int(value);
  }
  function point(note: Point, hasFlick: boolean) {
    tick(note.tick);
    int(note.lane);
    int(note.width);
    if (hasFlick) choice(flicks, note.flick);
    int((note.critical ? 1 : 0) | (note.friction ? 2 : 0));
    check(Math.fround(note.speed) !== 0, tr('音符速度过小'));
    float(note.speed);
  }

  string('MMWS');
  int(7);
  const table = reserve(16);
  const section = (index: number) => data.setUint32(table + 4 * index, pos, true);
  section(0);
  const meta = chart.metadata;
  string(meta.title);
  string(meta.designer);
  string(meta.artist);
  string(meta.music_file ?? '');
  float(meta.offset_ms);
  string(meta.jacket_file ?? '');
  int(meta.music_id);
  section(1);
  list(chart.meters, (meter) => {
    check(meter.numerator > 0 && meter.denominator > 0, tr('拍号无效'));
    int(meter.measure);
    int(meter.numerator);
    int(meter.denominator);
  });
  list(chart.bpms, (event) => {
    tick(event.tick);
    check(Math.fround(event.bpm) > 0, tr('BPM 过小'));
    float(event.bpm);
  });
  list(chart.hi_speeds, (event) => {
    tick(event.tick);
    float(event.speed);
  });
  list(chart.se_volumes, (event) => {
    tick(event.tick);
    float(event.volume);
  });
  list(chart.skills, tick);
  for (const value of [chart.fever.start, chart.fever.end]) {
    if (value == null) int(-1);
    else tick(value);
  }
  section(2);
  list(
    chart.notes.filter((note) => note.type !== 'hold'),
    (tap) => point(tap, true),
  );
  section(3);
  list(
    chart.notes.filter((note) => note.type === 'hold'),
    (hold) => {
      const guide = hold.start_type === 'guide';
      check(
        guide === (hold.end.type === 'guide') &&
          (guide ||
            [hold.start_type, hold.end.type].every(
              (type) => type === 'normal' || type === 'hidden',
            )),
        tr('滑条端点类型不匹配'),
      );
      int(
        guide ? 4 : (hold.start_type === 'hidden' ? 1 : 0) | (hold.end.type === 'hidden' ? 2 : 0),
      );
      point(hold, false);
      choice(eases, hold.ease);
      list(hold.steps, (step) => {
        point(step, false);
        choice(stepTypes, step.type);
        choice(eases, step.ease);
      });
      point(hold.end, true);
    },
  );
  return bytes.slice(0, pos);
}
