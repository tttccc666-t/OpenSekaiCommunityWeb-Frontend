// SPDX-License-Identifier: AGPL-3.0-only
// Adapted 2026-12-18 from mmwmcp/pjsk-timing.html for OpenSekai Community Web.
// Browser modules with bounded inputs, independent UI and cancellable workers. See NOTICE.txt.
const PPQ = 480;
const MAX_TICK = 2147483647;
const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const arrowCodes = { up: 1, left: 3, right: 4 };
const arrowFromCode = { 1: 'up', 3: 'left', 4: 'right' };
const easeCodes = { in: 2, out: 6 };
const easeFromCode = { 2: 'in', 5: 'out', 6: 'out' };
const defaultMeter = { measure: 0, numerator: 4, denominator: 4 };
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const byTick = (left, right) => left.tick - right.tick;
const pointOrder = (left, right) => byTick(left, right) || left.lane - right.lane;
const jsonText = (value) => JSON.stringify(value, null, 2) + '\n';

function finite(value, label) {
  const result = Number(value);
  if (!Number.isFinite(result) || value == null || value === '')
    throw Error(label + '不是有效数字。');
  return result;
}
function int(value, label, min = 0, max = MAX_TICK) {
  const result = finite(value, label);
  if (!Number.isInteger(result) || result < min || result > max) throw Error(label + '超出范围。');
  return result;
}
function lastIndex(items, predicate) {
  let first = 0,
    end = items.length;
  while (first < end) {
    const middle = (first + end) >>> 1;
    if (predicate(items[middle])) first = middle + 1;
    else end = middle;
  }
  return first - 1;
}
function bucket(map, key, make) {
  if (!map.has(key)) map.set(key, make());
  return map.get(key);
}
function numberText(number, places = 10) {
  return number.toFixed(places).replace(/\.?0+$/, '');
}
function noteSpeed(value) {
  // Some community scores use signed per-note scroll multipliers. Preserve the
  // sign on round trips even in players that draw these as a normal-speed key.
  return Number.isFinite(+value) && +value !== 0 ? +value : 1;
}
function blankChart(title = '') {
  return {
    metadata: { title, artist: '', designer: '', offset_ms: 0, music_id: 0 },
    bpms: [{ tick: 0, bpm: 120 }],
    meters: [{ ...defaultMeter }],
    hi_speeds: [],
    se_volumes: [],
    notes: [],
    skills: [],
    fever: { start: null, end: null },
  };
}
const measureLength = (meter, resolution = PPQ) =>
  (4 * resolution * meter.numerator) / meter.denominator;
function signature(length, resolution) {
  for (let denominator = 4; denominator <= 512; denominator *= 2) {
    const ratio = (length * denominator) / (4 * resolution);
    if (Math.abs(ratio - Math.round(ratio)) < 1e-7) return [Math.round(ratio), denominator];
  }
  let numerator = Math.round(length),
    denominator = 4 * resolution;
  const divisor = gcd(numerator, denominator);
  return [numerator / divisor, denominator / divisor];
}
function gcd(left, right) {
  while (right) [left, right] = [right, left % right];
  return left;
}
function barsFor(entries) {
  const rows = [...entries]
    .sort((a, b) => a.measure - b.measure)
    .map((row) => ({ ...row, tick: 0 }));
  for (let index = 0; index < rows.length; index += 1) {
    if (!Number.isInteger(rows[index].length) || rows[index].length < 1)
      throw Error('小节长度超出 tick 精度。');
    if (index > 0) {
      const before = rows[index - 1];
      rows[index].tick = before.tick + (rows[index].measure - before.measure) * before.length;
    }
  }
  return {
    atMeasure(measure) {
      const row =
        rows[
          Math.max(
            0,
            lastIndex(rows, (row) => row.measure <= measure),
          )
        ];
      return {
        start: row.tick + (measure - row.measure) * row.length,
        length: row.length,
        beatLength: row.beatLength,
      };
    },
    atTick(tick) {
      const row =
        rows[
          Math.max(
            0,
            lastIndex(rows, (row) => row.tick <= tick),
          )
        ];
      const local = tick - row.tick;
      return {
        measure: row.measure + Math.floor(local / row.length),
        offset: local % row.length,
        length: row.length,
        beatLength: row.beatLength,
      };
    },
  };
}
// Keep preview accents on the same measure boundaries used by both serializers.
function meterGrid(meters = [defaultMeter]) {
  const bars = barsFor(
    meters.map((meter) => {
      const unit = (4 * PPQ) / meter.denominator;
      return {
        measure: meter.measure,
        length: measureLength(meter),
        // Irregular SUS measure lengths may not have a representable beat unit.
        beatLength: Number.isInteger(unit) && unit > 0 ? unit : PPQ,
      };
    }),
  );
  return {
    ...bars,
    beatAt(tick) {
      const { offset, length, beatLength } = bars.atTick(tick);
      const start = tick - (offset % beatLength);
      return {
        start,
        next: Math.min(start + beatLength, tick - offset + length),
        downbeat: offset < beatLength,
      };
    },
  };
}
function gridClock(bpms, offsetMs) {
  const sections = bpms.map((row) => ({ tick: row.tick, seconds: 0, rate: 60 / (PPQ * row.bpm) }));
  for (let index = 1; index < sections.length; index += 1) {
    const previous = sections[index - 1];
    sections[index].seconds =
      previous.seconds + (sections[index].tick - previous.tick) * previous.rate;
  }
  return {
    seconds(tick) {
      const row =
        sections[
          Math.max(
            0,
            lastIndex(sections, (row) => row.tick <= tick),
          )
        ];
      return row.seconds + (tick - row.tick) * row.rate - offsetMs / 1000;
    },
    tick(seconds) {
      const chartSeconds = seconds + offsetMs / 1000;
      const row =
        sections[
          Math.max(
            0,
            lastIndex(sections, (row) => row.seconds <= chartSeconds),
          )
        ];
      return row.tick + Math.round((chartSeconds - row.seconds) / row.rate);
    },
  };
}
function point(tick, lane, width, extras) {
  return {
    tick,
    lane,
    width,
    critical: false,
    friction: false,
    flick: 'none',
    speed: 1,
    ...extras,
  };
}
function pointsOf(note) {
  return note.type === 'hold' ? [note, ...note.steps, note.end] : [note];
}
function chartPoints(chart, includeHoldPoints = false) {
  const result = [];
  for (const note of chart.notes) {
    if (note.start_type === 'guide') continue;
    if (note.type !== 'hold' || note.start_type === 'normal') result.push(note.tick);
    if (includeHoldPoints && note.type === 'hold') {
      if (note.end.type === 'normal') result.push(note.end.tick);
      for (const step of note.steps) if (step.type !== 'hidden') result.push(step.tick);
    }
  }
  return [...new Set(result)].sort((a, b) => a - b);
}
function normalizeChart(chart) {
  const defaults = blankChart();
  chart.metadata = { ...defaults.metadata, ...chart.metadata };
  chart.metadata.offset_ms = finite(chart.metadata.offset_ms, '偏移');
  for (const field of ['bpms', 'hi_speeds', 'se_volumes']) {
    const value = field === 'bpms' ? 'bpm' : field === 'hi_speeds' ? 'speed' : 'volume';
    const events = new Map();
    for (const entry of chart[field] ?? []) {
      const tick = int(entry.tick, '事件 Tick'),
        amount = finite(entry[value], value);
      if (field === 'bpms' && amount <= 0) throw Error('BPM 必须为正。');
      events.set(tick, { tick, [value]: amount });
    }
    if (field === 'bpms' && !events.has(0)) events.set(0, { tick: 0, bpm: 120 });
    chart[field] = [...events.values()].sort(byTick);
  }
  chart.meters = [...(chart.meters ?? [])].sort((a, b) => a.measure - b.measure);
  if (chart.meters[0]?.measure !== 0) chart.meters.unshift({ ...defaultMeter });
  for (const meter of chart.meters) {
    int(meter.measure, '小节');
    if (!Number.isSafeInteger(measureLength(meter)) || measureLength(meter) <= 0)
      throw Error('谱面拍号无法表示。');
  }
  chart.skills = chart.skills ?? [];
  chart.fever = { ...defaults.fever, ...chart.fever };
  chart.notes = (chart.notes ?? [])
    .map((note, index) => {
      const playable = {
        ...point(note.tick, note.lane, note.width),
        ...note,
        id: String(note.id ?? index + 1),
      };
      if (playable.type === 'hold') {
        playable.start_type ??= 'normal';
        playable.ease ??= 'linear';
        if (!note.end) throw Error('滑条缺少终点。');
        const defaultsForTrack = { critical: playable.critical, speed: playable.speed };
        playable.end = {
          ...point(note.end.tick, note.end.lane, note.end.width, defaultsForTrack),
          type: 'normal',
          ...note.end,
        };
        playable.steps = (note.steps ?? [])
          .map((step) => ({
            ...point(step.tick, step.lane, step.width, defaultsForTrack),
            type: 'normal',
            ease: 'linear',
            ...step,
          }))
          .sort(byTick);
        if (
          playable.end.tick <= playable.tick ||
          playable.steps.some((step) => step.tick < playable.tick || step.tick > playable.end.tick)
        ) {
          throw Error('滑条的点超出了起止范围。');
        }
      } else if (playable.type !== 'flick' && playable.type !== 'tap') {
        throw Error('谱面含此工具未支持的音符类型。');
      }
      for (const one of pointsOf(playable)) {
        one.tick = int(one.tick, '音符 Tick');
        one.lane = int(one.lane, '轨道', 0, 11);
        one.width = int(one.width, '键宽', 1, 12 - one.lane);
        one.speed = noteSpeed(one.speed);
      }
      if (playable.type === 'flick' && playable.flick === 'none') playable.flick = 'up';
      return playable;
    })
    .sort(pointOrder);
  return chart;
}

function susCells(data) {
  if (!data.includes(',')) {
    const packed = data.replace(/\s/g, '').toUpperCase();
    if (!/^(?:[0-9A-Z]{2})*$/.test(packed)) throw Error('SUS 的谱面数据行无法识别。');
    return (packed.match(/../g) ?? []).map((code) => [code, 1]);
  }
  return data
    .trim()
    .toUpperCase()
    .split(/\s+/)
    .map((token) => {
      const match = /^([0-9A-Z]{2})(?:,([^,]+))?,?$/.exec(token);
      if (!match) throw Error('SUS 的 NoteSpeed 数据行无法识别。');
      return [match[1], noteSpeed(match[2])];
    });
}
const spot = (tick, lane) => tick * 16 + lane;
function readSus(text) {
  const chart = blankChart();
  const rows = [],
    eventRows = [],
    meters = new Map([[0, 4]]),
    bpmDefs = new Map();
  let resolution = PPQ,
    base = 0,
    seen = false;
  for (const raw of text.replace(/^\ufeff/, '').split(/\r?\n/)) {
    const line = raw.trim();
    if (line[0] !== '#') continue;
    const row = /^#(\d{3})([A-Z\d]{2,3})\s*:(.*)$/i.exec(line);
    if (row) {
      const measure = base + Number(row[1]),
        channel = row[2].toUpperCase();
      if (channel === '02') meters.set(measure, finite(row[3].trim(), 'SUS 小节长度'));
      if (channel === '08' || /^[15][0-9A-Z]$|^[39][0-9A-Z]{2}$/.test(channel))
        rows.push({ measure, channel, data: row[3] });
      seen = true;
      continue;
    }
    const bpm = /^#BPM([A-Z\d]{2})\s*:\s*(\S+)/i.exec(line);
    if (bpm) {
      bpmDefs.set(bpm[1].toUpperCase(), finite(bpm[2], 'BPM'));
      continue;
    }
    const event = /^#(TIL[A-Z\d]{2}|VOLUME)\s*:\s*"?(.*?)"?$/i.exec(line);
    if (event) {
      eventRows.push([event[1].toUpperCase(), event[2]]);
      continue;
    }
    const command = /^#(\w+)\s+(.+)$/.exec(line);
    if (!command) continue;
    const key = command[1].toLowerCase(),
      value = command[2].trim().replace(/^"|"$/g, '');
    if (['title', 'artist', 'designer'].includes(key)) chart.metadata[key] = value;
    if (key === 'waveoffset') chart.metadata.offset_ms = finite(value, 'WAVEOFFSET') * 1000;
    if (key === 'measurebs') base = int(value, 'MEASUREBS');
    if (key === 'request' && /^ticks_per_beat\s+/i.test(value)) {
      resolution = int(value.split(/\s+/)[1], 'ticks_per_beat', 1, 1e6);
    }
  }
  if (!seen) throw Error('文件内没有可识别的 SUS 谱面数据。');
  const measureEntries = [...meters].map(([measure, length]) => ({
    measure,
    length: Math.round(length * resolution),
  }));
  chart.meters = measureEntries.map(({ measure, length }) => {
    const [numerator, denominator] = signature(Math.round((length * PPQ) / resolution), PPQ);
    return { measure, numerator, denominator };
  });
  const bars = barsFor(measureEntries),
    bpms = new Map();
  const flags = new Map(),
    directions = new Map(),
    streams = new Map(),
    taps = [],
    slideCells = new Set();
  const scaledTick = (tick) => Math.round((tick * PPQ) / resolution);
  for (const { measure, channel, data } of rows) {
    const { start, length } = bars.atMeasure(measure);
    const cells = susCells(data);
    for (let index = 0; index < cells.length; index += 1) {
      const [code, speed] = cells[index];
      if (code === '00') continue;
      const tick = scaledTick(start + Math.floor((length * index) / cells.length));
      if (channel === '08') {
        bpms.set(tick, bpmDefs.get(code) ?? 120);
        continue;
      }
      const lane = parseInt(channel[1], 36),
        width = parseInt(code[1], 36),
        kind = parseInt(code[0], 36);
      const position = spot(tick, lane),
        cell = { tick, lane, width, kind, speed, position };
      if (channel[0] === '3' || channel[0] === '9') {
        bucket(streams, channel[0] + channel[2], () => []).push(cell);
        if (channel[0] === '3' && [1, 2, 3, 5].includes(kind)) slideCells.add(position);
      } else if (channel[0] === '5') {
        bucket(directions, position, () => new Map()).set(kind, speed);
      } else if (kind === 4) {
        chart.skills.push(tick);
      } else if (lane === 15 && width === 1 && (kind === 1 || kind === 2)) {
        chart.fever[kind === 1 ? 'start' : 'end'] = tick;
      } else if (lane >= 2 && lane <= 13) {
        bucket(flags, position, () => new Set()).add(kind);
        if ([1, 2, 5, 6].includes(kind)) taps.push(cell);
      }
    }
  }
  const noteFlags = (position) => flags.get(position) ?? new Set();
  const hasAny = (set, values) => values.some((value) => set.has(value));
  const findEase = (cell) =>
    [2, 5, 6]
      .map((code) => (directions.get(cell.position)?.has(code) ? easeFromCode[code] : null))
      .find(Boolean) || 'linear';
  const endpoint = (cell, guide) =>
    guide ? 'guide' : hasAny(noteFlags(cell.position), [7, 8]) ? 'hidden' : 'normal';
  function readPoint(cell, withModifiers = true) {
    const options = withModifiers ? noteFlags(cell.position) : new Set();
    const arrows = withModifiers ? (directions.get(cell.position) ?? new Map()) : new Map();
    const flick = [1, 3, 4].find((code) => arrows.has(code));
    return point(cell.tick, cell.lane - 2, cell.width, {
      critical: hasAny(options, [2, 6, 8]),
      friction: hasAny(options, [5, 6]),
      flick: arrowFromCode[flick] || 'none',
      speed:
        cell.speed !== 1 ? cell.speed : ([...arrows.values()].find((value) => value !== 1) ?? 1),
    });
  }
  for (const [channel, cells] of streams) {
    const guide = channel[0] === '9',
      order = { 1: 0, 3: 1, 5: 1, 2: 2 };
    let first = null,
      steps = [];
    for (const cell of cells.sort(
      (a, b) => byTick(a, b) || (order[a.kind] ?? 1) - (order[b.kind] ?? 1),
    )) {
      if (cell.kind === 1) {
        if (first) throw Error('SUS 中存在未闭合的滑条。');
        first = cell;
        steps = [];
      } else if (first && (cell.kind === 3 || cell.kind === 5)) {
        steps.push(cell);
      } else if (cell.kind === 2) {
        if (!first) throw Error('SUS 滑条缺少起点。');
        const start = readPoint(first),
          end = readPoint(cell);
        const startType = endpoint(first, guide);
        start.flick = 'none';
        if (startType !== 'normal') start.friction = false;
        end.type = endpoint(cell, guide);
        end.critical ||= start.critical;
        if (end.type !== 'normal') {
          end.flick = 'none';
          end.friction = false;
        }
        chart.notes.push({
          ...start,
          type: 'hold',
          start_type: startType,
          ease: findEase(first),
          end,
          steps: steps.map((step) => ({
            ...readPoint(step, false),
            critical: start.critical,
            ease: findEase(step),
            type: noteFlags(step.position).has(3) ? 'skip' : step.kind === 5 ? 'hidden' : 'normal',
          })),
        });
        first = null;
      }
    }
    if (first) throw Error('SUS 中存在未闭合的滑条。');
  }
  for (const cell of taps) {
    if (slideCells.has(cell.position)) continue;
    const note = readPoint(cell);
    chart.notes.push({ ...note, type: note.flick === 'none' ? 'tap' : 'flick' });
  }
  if (!bpms.has(0)) bpms.set(0, 120);
  chart.bpms = [...bpms].map(([tick, bpm]) => ({ tick, bpm }));
  for (const [header, data] of eventRows) {
    const volume = header === 'VOLUME',
      list = volume ? chart.se_volumes : chart.hi_speeds;
    for (const event of data.split(',').filter((item) => item.trim())) {
      const match = /^\s*(\d+)'(\d+)\s*:\s*(\S+)\s*$/.exec(event);
      if (!match) throw Error('SUS 流速或音量事件格式无效。');
      list.push({
        tick: scaledTick(bars.atMeasure(+match[1]).start + +match[2]),
        [volume ? 'volume' : 'speed']: finite(match[3], header),
      });
    }
  }
  return normalizeChart(chart);
}
function writeSus(chart) {
  const fmt = (value) => numberText(value);
  const lines = ['title', 'artist', 'designer'].map(
    (key) =>
      '#' + key.toUpperCase() + ' "' + String(chart.metadata[key]).replace(/[\r\n]/g, ' ') + '"',
  );
  lines.push(
    '#WAVEOFFSET ' + fmt(chart.metadata.offset_ms / 1000),
    '#REQUEST "ticks_per_beat 480"',
    '',
  );
  let base = 0;
  function line(measure, channel, data) {
    const next = Math.floor(measure / 1000) * 1000;
    if (next !== base) {
      base = next;
      lines.push('#MEASUREBS ' + base);
    }
    lines.push('#' + String(measure % 1000).padStart(3, '0') + channel + ':' + data);
  }
  const bars = meterGrid(chart.meters);
  for (const meter of chart.meters)
    line(meter.measure, '02', ' ' + fmt(measureLength(meter) / PPQ));
  const groups = new Map();
  function append(tick, channel, code, speed = 1, order = 0) {
    const { measure, offset, length } = bars.atTick(tick);
    const group = bucket(groups, [measure, order, channel].join('/'), () => ({
      measure,
      order,
      channel,
      length,
      cells: [],
    }));
    group.cells.push({ offset, code, speed });
  }
  const bpms = new Map();
  for (const entry of chart.bpms) {
    if (!bpms.has(entry.bpm)) {
      if (bpms.size >= 1295) throw Error('SUS 最多支持 1295 个不同的 BPM。');
      const value = (bpms.size + 1).toString(36).toUpperCase().padStart(2, '0');
      bpms.set(entry.bpm, value);
      lines.push('#BPM' + value + ': ' + fmt(entry.bpm));
    }
    append(entry.tick, '08', bpms.get(entry.bpm));
  }
  function timedEvents(header, entries, key) {
    const data = entries
      .map((row) => {
        const info = bars.atTick(row.tick);
        return info.measure + "'" + info.offset + ':' + fmt(row[key]);
      })
      .join(', ');
    lines.push('#' + header + ': "' + data + '"');
  }
  timedEvents('TIL00', chart.hi_speeds, 'speed');
  lines.push('#HISPEED 00', '#MEASUREHS 00');
  timedEvents('VOLUME', chart.se_volumes, 'volume');
  const free = { 3: Array(36).fill(-1), 9: Array(36).fill(-1) };
  const slides = new Set(
    chart.notes
      .filter((note) => note.type === 'hold' && note.start_type !== 'guide')
      .flatMap((note) => pointsOf(note).map((p) => spot(p.tick, p.lane))),
  );
  const invisible = (p, guide, critical) =>
    guide && slides.has(spot(p.tick, p.lane)) ? (critical ? 2 : 1) : critical ? 8 : 7;
  for (const note of chart.notes) {
    function cell(p, channel, kind, suffix = '', order = 0) {
      append(
        p.tick,
        channel + DIGITS[p.lane + 2].toLowerCase() + suffix,
        DIGITS[kind] + DIGITS[p.width].toLowerCase(),
        note.speed,
        order,
      );
    }
    function tap(p) {
      cell(p, '1', (p.friction ? 5 : 1) + Number(p.critical));
    }
    function arrow(p) {
      if (arrowCodes[p.flick]) cell(p, '5', arrowCodes[p.flick]);
    }
    if (note.type !== 'hold') {
      tap(note);
      arrow(note);
      continue;
    }
    const guide = note.start_type === 'guide' || note.end.type === 'guide';
    const channel = guide ? '9' : '3';
    const slot = free[channel].findIndex((end) => end < note.tick);
    if (slot < 0) throw Error('SUS 的同时滑条通道数已达上限。');
    free[channel][slot] = note.end.tick;
    const suffix = DIGITS[slot];
    cell(note, channel, 1, suffix);
    let previous = note.tick,
      order = 0;
    for (const p of [...note.steps, note.end]) {
      order = p.tick === previous ? order + 1 : 0;
      previous = p.tick;
      cell(p, channel, p === note.end ? 2 : p.type === 'hidden' ? 5 : 3, suffix, order);
    }
    if (note.start_type === 'hidden' || guide) {
      if (note.critical || note.start_type === 'hidden')
        cell(note, '1', invisible(note, guide, note.critical));
    } else if (note.critical || note.friction) tap(note);
    for (const p of [note, ...note.steps]) {
      if (p.type === 'skip') cell(p, '1', 3);
      else if (easeCodes[p.ease]) {
        cell(p, '5', easeCodes[p.ease]);
        if (p !== note) cell(p, '1', guide ? invisible(p, guide, note.critical) : 1);
      }
    }
    const end = note.end;
    if (end.type === 'hidden' || guide) {
      if (end.critical || end.type === 'hidden')
        cell(end, '1', invisible(end, guide, end.critical));
    } else {
      arrow(end);
      if (end.friction || (end.critical && !note.critical)) tap(end);
    }
  }
  for (const tick of chart.skills) append(tick, '10', '41');
  if (chart.fever.start != null) append(chart.fever.start, '1f', '11');
  if (chart.fever.end != null) append(chart.fever.end, '1f', '21');
  for (const { measure, channel, length, cells } of [...groups.values()].sort(
    (a, b) => a.measure - b.measure || a.order - b.order || (a.channel < b.channel ? -1 : 1),
  )) {
    const stride = cells.reduce((sum, cell) => gcd(sum, cell.offset), length),
      count = length / stride;
    if (count > 1e6) throw Error('SUS 某个小节的细分过多。');
    const withSpeed = cells.some((cell) => cell.speed !== 1),
      empty = withSpeed ? '00,1.0' : '00',
      result = [];
    for (const cell of cells) {
      const index = cell.offset / stride;
      let target = result.find((row) => row[index] === empty);
      if (!target) {
        target = Array(count).fill(empty);
        result.push(target);
      }
      const speed = fmt(cell.speed);
      target[index] = withSpeed
        ? cell.code + ',' + (speed.includes('.') ? speed : speed + '.0')
        : cell.code;
    }
    for (const row of result)
      line(
        measure,
        channel,
        withSpeed ? row.map((cell) => cell + ' ' + empty).join(' ') : row.join(''),
      );
  }
  return lines.join('\r\n') + '\r\n';
}

const eventFields = {
  0: ['bpms', 'bpm', 120],
  1: ['hi_speeds', 'speed', 1],
  2: ['se_volumes', 'volume', 1],
};
function readMaker(raw) {
  if (!Array.isArray(raw.NoteList) && !Array.isArray(raw.MusicScoreEventDataList))
    throw Error('文件不含 Maker JSON 谱面数据。');
  const chart = blankChart();
  chart.bpms = [];
  chart.metadata.music_id = int(raw.MusicId ?? 0, 'MusicId', -2147483648);
  const meterEvents = [];
  for (const row of raw.MusicScoreEventDataList ?? []) {
    const kind = int(row.eventType, '事件类型'),
      tick = int(row.ticks ?? 0, '事件 Tick');
    if (kind === 3 && /^\d+\/\d+$/.test(String(row.changeValue))) {
      const [numerator, denominator] = String(row.changeValue).split('/').map(Number);
      meterEvents.push({ tick, numerator, denominator });
    } else if (eventFields[kind]) {
      const [field, key, fallback] = eventFields[kind];
      chart[field].push({ tick, [key]: finite(row.changeValue ?? fallback, key) });
    }
  }
  let previous = { ...defaultMeter, tick: 0 };
  for (const row of meterEvents.sort(byTick)) {
    const measure = previous.measure + (row.tick - previous.tick) / measureLength(previous);
    if (!Number.isInteger(measure) || measureLength(row) <= 0)
      throw Error('Maker JSON 的拍号未落在小节起点。');
    const meter = { measure, numerator: row.numerator, denominator: row.denominator };
    if (row.tick === 0) chart.meters[0] = meter;
    else chart.meters.push(meter);
    previous = { ...meter, tick: row.tick };
  }
  const records = new Map();
  for (const row of raw.NoteList ?? []) {
    const id = int(row.id, '音符 ID', -MAX_TICK);
    if (records.has(id) || id === -1) throw Error('Maker JSON 中的音符 ID 重复或无效。');
    const base = +row.noteBaseType,
      category = +row.category,
      direction = +row.direction;
    const flick =
      direction === 1
        ? 'left'
        : direction === 2
          ? 'right'
          : [3, 4].includes(base) || [3, 8].includes(category)
            ? 'up'
            : 'none';
    // --combo JSON may contain generated half-beat checkpoints. They
    // connect the chain but are neither editable relay notes nor its shape.
    const checkpoint = base === 7;
    records.set(id, {
      id,
      checkpoint,
      previous: int(row.previousConnectionId ?? -1, '连接 ID', -MAX_TICK),
      next: int(row.nextConnectionId ?? -1, '连接 ID', -MAX_TICK),
      point: point(
        int(row.ticks ?? 0, '音符 Tick'),
        checkpoint ? 0 : +row.laneStart,
        checkpoint ? 1 : +row.laneEnd - +row.laneStart + 1,
        {
          critical: !!+row.type,
          friction: [4, 8, 11].includes(base) || [4, 6, 8].includes(category),
          flick,
          speed: noteSpeed(row.speedRatio),
          ...(category === 1 && base === 2 && row.nextConnectionId === -1
            ? { maker_tail_base: 2 }
            : {}),
          ...(row.isDecoration ? { decoration: true } : {}),
          ...(typeof row.guideColor === 'string' && row.guideColor
            ? { guide_color: row.guideColor }
            : {}),
        },
      ),
      ease: +row.noteLineType === 2 ? 'in' : +row.noteLineType === 1 ? 'out' : 'linear',
      hidden: [9, 10, 12, 13].includes(base),
      guide: [9, 10].includes(category) || [10, 13].includes(base),
      step:
        [6, 14].includes(base) || [11, 13].includes(category)
          ? 'hidden'
          : row.isSkip && (base === 5 || category === 2)
            ? 'skip'
            : 'normal',
    });
  }
  const visited = new Set();
  for (const row of records.values()) {
    if (row.previous !== -1 || visited.has(row.id)) continue;
    visited.add(row.id);
    if (row.checkpoint) throw Error('连击判定点必须位于长条内部。');
    if (row.next === -1) {
      if (!row.hidden)
        chart.notes.push({
          ...row.point,
          type: row.point.flick === 'none' ? 'tap' : 'flick',
          id: row.id,
        });
      continue;
    }
    const chain = [row];
    while (chain.at(-1).next !== -1) {
      const current = chain.at(-1),
        next = records.get(current.next);
      if (!next || visited.has(next.id) || next.previous !== current.id)
        throw Error('Maker JSON 中存在无效滑条连接。');
      chain.push(next);
      visited.add(next.id);
    }
    const last = chain.at(-1),
      guide = chain.some((node) => node.guide);
    if (last.checkpoint) throw Error('长条不能以连击判定点结束。');
    chart.notes.push({
      ...row.point,
      id: row.id,
      type: 'hold',
      ease: row.ease,
      start_type: guide ? 'guide' : row.hidden ? 'hidden' : 'normal',
      end: { ...last.point, type: guide ? 'guide' : last.hidden ? 'hidden' : 'normal' },
      steps: chain
        .slice(1, -1)
        .filter((node) => !node.checkpoint)
        .map((node) => ({ ...node.point, type: node.step, ease: node.ease })),
    });
  }
  if (visited.size !== records.size) throw Error('Maker JSON 中存在脱离滑条起点的连接。');
  return normalizeChart(chart);
}
export function analysisScore(chart) {
  // Only send timing, connections and geometry. Neither project metadata nor
  // free-form fields such as guideColor are inputs to the rating model.
  const score = makerData(chart, true);
  return {
    MusicScoreEventDataList: score.MusicScoreEventDataList.filter(
      ({ eventType }) => eventType === 0 || eventType === 1,
    ).map(({ eventType, ticks, changeValue }) => ({ eventType, ticks, changeValue })),
    NoteList: score.NoteList.map((p) => ({
      id: p.id,
      ticks: p.ticks,
      laneStart: p.laneStart,
      laneEnd: p.laneEnd,
      noteBaseType: p.noteBaseType,
      type: p.type,
      direction: p.direction,
      noteLineType: p.noteLineType,
      speedRatio: p.speedRatio,
      isSkip: p.isSkip,
      isDecoration: p.isDecoration,
      previousConnectionId: p.previousConnectionId,
      nextConnectionId: p.nextConnectionId,
    })),
  };
}

function makerData(chart, community = false) {
  const events = [],
    notes = [];
  const bars = meterGrid(chart.meters);
  function event(eventType, ticks, changeValue) {
    events.push({ id: events.length + 1, eventType, ticks, changeValue });
  }
  for (const type of [1, 3, 0, 2]) {
    if (type === 3) {
      for (const meter of chart.meters)
        event(type, bars.atMeasure(meter.measure).start, meter.numerator + '/' + meter.denominator);
      continue;
    }
    const [field, key, fallback] = eventFields[type];
    if (type !== 0 && chart[field][0]?.tick !== 0) event(type, 0, fallback);
    for (const row of chart[field]) event(type, row.tick, row[key]);
  }
  const flags = (p, end) => {
    const flick = p.flick !== 'none';
    if (p.friction) return flick ? [8, 4] : [4, 11];
    if (flick) return [3, 3];
    return end ? [1, p.maker_tail_base === 2 ? 2 : 1] : [0, 1];
  };
  for (const note of chart.notes) {
    const points = pointsOf(note),
      guide = note.start_type === 'guide';
    for (const [index, p] of points.entries()) {
      const first = index === 0,
        last = index === points.length - 1,
        id = notes.length + 1;
      let [category, base] = flags(p, last);
      if (note.type === 'hold') {
        if (first)
          [category, base] = guide
            ? [9, 10]
            : note.start_type === 'hidden'
              ? [7, 9]
              : p.friction
                ? [6, 8]
                : [1, 2];
        else if (last)
          [category, base] = guide
            ? [community ? 10 : 9, 13]
            : p.type === 'hidden'
              ? [5, 12]
              : flags(p, true);
        else [category, base] = guide ? [11, 14] : p.type === 'hidden' ? [13, 6] : [2, 5];
      } else [category, base] = flags(p, false);
      const invisible = [7, 9, 10, 11, 13, 5].includes(category);
      const direction = invisible ? 0 : p.flick === 'left' ? 1 : p.flick === 'right' ? 2 : 0;
      notes.push({
        id,
        ticks: p.tick,
        laneStart: p.lane,
        laneEnd: p.lane + p.width - 1,
        category,
        type: +p.critical,
        speedRatio: p.speed,
        noteLineType: p.ease === 'out' ? 1 : p.ease === 'in' ? 2 : 0,
        noteBaseType: base,
        previousConnectionId: first ? -1 : id - 1,
        nextConnectionId: last ? -1 : id + 1,
        direction,
        isSkip: base === 5 && p.type === 'skip',
        IsSingle: first && last,
        ...(community ? { isDecoration: !!p.decoration, guideColor: p.guide_color || null } : {}),
        IsConnectedFirst: first && !last,
        IsConnectedLast: last && !first,
      });
    }
  }
  notes.sort((a, b) => a.ticks - b.ticks || a.laneStart - b.laneStart || a.id - b.id);
  const lastTick = [...events, ...notes].reduce((max, row) => Math.max(max, row.ticks), 0);
  if (community) {
    events.sort((a, b) => a.ticks - b.ticks || a.id - b.id);
    // This editor uses one positive id sequence for notes and events.
    events.forEach((event, index) => {
      event.id = notes.length + index + 1;
    });
  }
  return {
    $id: '1',
    VersionCode: community ? 1 : 10000,
    MusicScoreEventDataList: events.map((row, i) => ({ $id: String(i + 2), ...row })),
    EventArray: [],
    NoteList: notes.map((row, i) => ({ $id: String(events.length + i + 2), ...row })),
    MusicScoreTicksMax: lastTick,
    MusicId: chart.metadata.music_id ?? 0,
    FullComboDataHash: null,
  };
}
function writeMaker(chart) {
  return jsonText(makerData(chart));
}
async function readChart(file) {
  const limit = 16 * 1024 * 1024;
  if (file.size > limit) throw Error('谱面文件不能超过 16 MB。');
  let buffer = await file.arrayBuffer();
  if (file.name.toLowerCase().endsWith('.gz')) {
    if (!globalThis.DecompressionStream) throw Error('当前浏览器无法读取 gzip，请先解压为 JSON。');
    const reader = new Blob([buffer])
      .stream()
      .pipeThrough(new DecompressionStream('gzip'))
      .getReader();
    const chunks = [];
    let length = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) {
        await reader.cancel();
        throw Error('解压后的谱面超过 16 MB。');
      }
      chunks.push(value);
    }
    buffer = await new Blob(chunks).arrayBuffer();
  }
  if (file.name.toLowerCase().endsWith('.sus')) {
    let text;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    } catch {
      text = new TextDecoder('shift_jis').decode(buffer);
    }
    return { chart: readSus(text), kind: 'SUS' };
  }
  let raw;
  try {
    raw = JSON.parse(new TextDecoder().decode(buffer));
  } catch {
    throw Error('无法读取该谱面的 JSON 内容。');
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw Error('请导入 Maker JSON 或 MCP 工程文件。');
  return raw.version === 1 && raw.bpms && raw.notes
    ? { chart: normalizeChart(raw), kind: 'MCP 工程' }
    : { chart: readMaker(raw), kind: 'Maker JSON' };
}
function withPreroll(chart, padding) {
  const copy = structuredClone(chart);
  if (!padding) return { chart: copy, shift: 0 };
  const sourceOffset = copy.metadata.offset_ms;
  const lead = 2 * padding - sourceOffset / 1000;
  const measure = measureLength(copy.meters[0]);
  const count = Math.max(0, Math.round(lead / ((measure * 60) / (PPQ * copy.bpms[0].bpm))));
  const shift = measure * count;
  if (!shift) {
    copy.metadata.offset_ms = sourceOffset - padding * 1000;
    return { chart: copy, shift };
  }
  for (const field of ['bpms', 'hi_speeds', 'se_volumes']) {
    for (const event of copy[field]) event.tick += shift;
  }
  copy.bpms.unshift({ tick: 0, bpm: (shift * 60) / (PPQ * lead) });
  for (const meter of copy.meters.slice(1)) meter.measure += count;
  for (const note of copy.notes) for (const p of pointsOf(note)) p.tick += shift;
  copy.skills = copy.skills.map((tick) => tick + shift);
  for (const key of ['start', 'end']) if (copy.fever[key] != null) copy.fever[key] += shift;
  copy.metadata.offset_ms = padding * 1000;
  return { chart: copy, shift };
}

/* OpenSekai_Community custom music archive (formatVersion 1).
   See CustomMusicScoreManagerService.ImportZip, CustomMusicScoreEntry.LoadScore
   and MusicScoreMakerPresenter. The legacy Maker export stays independent. */
function silenceAtStart(audio, raw) {
  if (raw?.bytes === 2 && raw.channels <= 2) {
    const frames = raw.sampleData.length / (2 * raw.channels),
      cap = Math.min(Math.floor(raw.rate * 10), frames);
    const v = new DataView(
      raw.sampleData.buffer,
      raw.sampleData.byteOffset,
      raw.sampleData.byteLength,
    );
    for (let i = 0; i < cap; i++)
      for (let c = 0; c < raw.channels; c++) {
        if (Math.abs(v.getInt16((i * raw.channels + c) * 2, true)) > 8) return i / raw.rate;
      }
    return cap / raw.rate;
  }
  const channels = Array.from({ length: Math.min(2, audio.numberOfChannels) }, (_, i) =>
    audio.getChannelData(i),
  );
  const end = Math.min(audio.length, Math.floor(10 * audio.sampleRate));
  for (let i = 0; i < end; i++)
    for (const values of channels) if (Math.abs(values[i]) > 0.0004) return i / audio.sampleRate;
  return end / audio.sampleRate;
}
function communityId() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (v) => (v % 36).toString(36)).join('');
}
function stableMusicId(id) {
  let n = 2166136261;
  for (const c of id.toLowerCase()) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  return -(n & 0x7fffffff || 1);
}
function outputPCM(state) {
  const raw = state.rawWav;
  return raw?.bytes === 2 && raw.channels <= 2 && raw.rate >= 8000 && raw.rate <= 192000
    ? raw
    : null;
}
function archiveTiming(state, choice) {
  if (!state.audio) throw Error('请先导入音频。');
  const raw = outputPCM(state),
    rate = raw?.rate || state.audio.sampleRate;
  const length = raw ? raw.sampleData.length / (raw.channels * 2 * rate) : state.audio.duration;
  const source = state.chart,
    offset = source.metadata.offset_ms / 1000,
    leading = state.leading || 0;
  // A short musical pickup does not count as pre-roll. Keep the full nine
  // seconds for ordinary recordings. Do not double an existing lead-in.
  const ready = leading >= 8.85;
  let padding =
    choice === 'none'
      ? 0
      : choice === 'add'
        ? 9
        : ready
          ? 0
          : leading >= 1.5
            ? Math.round((9 - leading) * rate) / rate
            : 9;
  const clock = gridClock(source.bpms, 0);
  const bars = meterGrid(source.meters);
  let first = Infinity,
    nodes = 0,
    last = 0;
  for (const note of source.notes) {
    first = Math.min(first, note.tick);
    last = Math.max(last, (note.end || note).tick);
    nodes += note.type === 'hold' ? note.steps.length + 2 : 1;
  }
  const provisional = padding - offset;
  const goal = choice === 'none' ? Math.min(9, leading) : 9;
  let count = 0,
    cut = 0;
  // Remove only complete, note-free leading measures. Preserve the phase of
  // bars, slides, guides and all subsequent changes of tempo and scroll rate.
  if (provisional < 0 || (choice !== 'none' && goal - provisional > 1.2 && leading > 1.5)) {
    const wanted = Math.max(0, clock.tick(goal - provisional));
    const available = Number.isFinite(first) ? bars.atTick(first).measure : Infinity;
    const measure = bars.atTick(wanted).measure;
    count = Math.min(measure, available);
    const value = (n) => clock.seconds(bars.atMeasure(n).start) + provisional;
    if (
      count < available &&
      (value(count) < 0 || Math.abs(value(count + 1) - goal) < Math.abs(value(count) - goal))
    )
      count++;
    cut = bars.atMeasure(count).start;
  }
  let filler = clock.seconds(cut) + padding - offset,
    extra = 0;
  if (filler < -1e-7) {
    if (choice !== 'auto') throw Error('首个音符之前的空小节不足。请选择自动补静音，或检查偏移。');
    extra = Math.ceil(-filler * rate) / rate;
    if (extra > 30) throw Error('音频偏移过大。请先核对谱面与音频是否配套。');
    padding += extra;
    filler += extra;
  }
  filler = Math.max(0, filler);
  const seconds = length + padding;
  const firstSec = Number.isFinite(first) ? clock.seconds(first) - offset + padding : null;
  const endSec = clock.seconds(last) - offset + padding;
  if (!Number.isFinite(filler) || filler > seconds + 1)
    throw Error('起拍位置超出音频，请检查偏移。');
  if (
    2 * Math.round(seconds * rate) * (raw?.channels || Math.min(2, state.audio.numberOfChannels)) >=
    0xff000000
  )
    throw Error('音频过大，超出 WAV 或 ZIP32 容量。');
  return {
    length,
    leading,
    padding,
    rate,
    filler,
    seconds,
    cut,
    count,
    extra,
    nodes,
    firstSec,
    endSec,
    editorSeconds: Math.max(1, Math.ceil(Math.max(seconds, endSec) - filler + 2)),
  };
}
function communityScore(source, plan, id, musicId) {
  const chart = structuredClone(source),
    cut = plan.cut;
  if (cut) {
    for (const field of ['bpms', 'hi_speeds', 'se_volumes']) {
      const rows = chart[field],
        index = lastIndex(rows, (row) => row.tick <= cut);
      chart[field] = rows
        .slice(Math.max(index, 0))
        .map((row) => ({ ...row, tick: Math.max(0, row.tick - cut) }));
    }
    const first = lastIndex(chart.meters, (row) => row.measure <= plan.count);
    chart.meters = chart.meters
      .slice(Math.max(first, 0))
      .map((m) => ({ ...m, measure: Math.max(0, m.measure - plan.count) }));
    for (const note of chart.notes)
      for (const p of pointsOf(note)) {
        p.tick -= cut;
        if (p.tick < 0) throw Error('导出会截断音符，请检查前置偏移。');
      }
  }
  chart.metadata.music_id = musicId ?? stableMusicId(id);
  chart.metadata.offset_ms = -1000 * plan.filler;
  const out = makerData(chart, true);
  // Runtime invariant: gameTime(t') = sourceTime(t) + actual WAV padding.
  // Check every serialized endpoint, connection, guide and event.
  const origin = gridClock(source.bpms, source.metadata.offset_ms);
  const bpms = out.MusicScoreEventDataList.filter((r) => r.eventType === 0).map((r) => ({
    tick: r.ticks,
    bpm: r.changeValue,
  }));
  const game = gridClock(bpms, -1000 * plan.filler);
  for (const list of [out.NoteList, out.MusicScoreEventDataList])
    for (const row of list) {
      const error = game.seconds(row.ticks) - origin.seconds(row.ticks + cut) - plan.padding;
      if (!Number.isFinite(error) || Math.abs(error) > 1e-6)
        throw Error('时间轴换算校验未通过，已停止导出。');
    }
  return out;
}
function cleanField(s) {
  return String(s ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim();
}

function archiveManifest(v, p, id) {
  const level = int(v.level, '等级', 1, 2147483647);
  if (!v.title) throw Error('请填写曲名。');
  return {
    formatVersion: 1,
    id,
    title: v.title,
    scoreTitle: v.score || v.title,
    composer: v.composer,
    lyricist: '',
    arranger: '',
    singer: '',
    collaborationLabel: '',
    description: '',
    audioFileName: 'audio.wav',
    jacketFileName: 'jacket.png',
    scoreFileName: 'score.json',
    videoFileName: '',
    fillerSec: +p.filler.toFixed(9),
    secForMusicScoreMaker: p.editorSeconds,
    previewStartTimeSec: +Math.max(0, Math.min(p.seconds - 0.1, p.leading + p.padding)).toFixed(6),
    userName: v.user,
    musicDifficultyType: v.difficulty,
    playLevel: level,
    ...(v.isPlus === true ? { isPlus: true } : {}),
  };
}

/* Small ZIP32 writer. Local and central file headers come from the same
   uncompressed CRC and length. Store if raw DEFLATE isn't available. */
const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  let n = value;
  for (let bit = 0; bit < 8; bit++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1;
  return n >>> 0;
});
export async function zipCrc(blob, check = () => {}) {
  let crc = 0xffffffff;
  for (let start = 0; start < blob.size; start += 1024 * 1024) {
    const chunk = new Uint8Array(await blob.slice(start, start + 1024 * 1024).arrayBuffer());
    for (let i = 0; i < chunk.length; i++) crc = (crc >>> 8) ^ crcTable[(crc ^ chunk[i]) & 255];
    check();
  }
  return (crc ^ 0xffffffff) >>> 0;
}
async function makeArchive(files, check = () => {}) {
  const utf8 = new TextEncoder(),
    chunks = [],
    directory = [];
  const date = new Date(),
    dosDate =
      ((clamp(date.getFullYear(), 1980, 2107) - 1980) << 9) |
      ((date.getMonth() + 1) << 5) |
      date.getDate();
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  let offset = 0,
    dirSize = 0;
  for (const [name, blob] of files) {
    check();
    const filename = utf8.encode(name);
    const crc = await zipCrc(blob, check);
    let content = blob,
      method = 0;
    if (!/\.(?:png|jpe?g|ogg|mp3|mp4)$/i.test(name) && globalThis.CompressionStream) {
      try {
        const stream = blob.stream().pipeThrough(new CompressionStream('deflate-raw'));
        const compressed = await new Response(stream).blob();
        if (compressed.size < blob.size) {
          content = compressed;
          method = 8;
        }
      } catch {
        /* ZIP method 0 is supported by the same reader. */
      }
    }
    check();
    const header = (central) => {
      const bytes = new Uint8Array((central ? 46 : 30) + filename.length);
      const v = new DataView(bytes.buffer);
      let idx = 0;
      const word = (n) => {
        v.setUint16(idx, n, true);
        idx += 2;
      };
      const dword = (n) => {
        v.setUint32(idx, n, true);
        idx += 4;
      };
      dword(central ? 0x02014b50 : 0x04034b50);
      if (central) word(20);
      word(20);
      word(0x0800);
      word(method);
      word(dosTime);
      word(dosDate);
      dword(crc);
      dword(content.size);
      dword(blob.size);
      word(filename.length);
      word(0);
      if (central) {
        word(0);
        word(0);
        word(0);
        dword(0);
        dword(offset);
      }
      bytes.set(filename, idx);
      return bytes;
    };
    const a = header(false),
      b = header(true);
    chunks.push(a, content);
    directory.push(b);
    offset += a.length + content.size;
    dirSize += b.length;
    if (offset + dirSize + 22 > 0xffffffff) throw Error('文件过大，超出 ZIP32 上限。');
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, dirSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...chunks, ...directory, end], { type: 'application/zip' });
}

/* Rhythm assistance. Quarter beats are always 480 ticks. Never approximate
   elapsed time from one BPM, including inside an individual pair of notes. */
const jumpModes = ['swing', 'shift', 'gaps'];
const jumpBeatCount = 4;
const rhythmMedian = (xs) => {
  const values = [...xs].sort((a, b) => a - b),
    n = values.length;
  return n ? (values[(n - 1) >> 1] + values[n >> 1]) / 2 : 0;
};
function rhythmRatio(split, cycle) {
  const divisor = gcd(split, cycle - split),
    a = split / divisor,
    b = (cycle - split) / divisor;
  return Math.max(a, b) <= 12 ? a + '∶' + b : numberText((100 * split) / cycle, 1) + '%';
}
function rhythmSteps(start, mode, options) {
  const steps = [];
  if (mode === 'swing') {
    const { cycle, split } = options;
    if (![PPQ, PPQ / 2].includes(cycle) || !Number.isInteger(split) || split < 1 || split >= cycle)
      throw Error('长短拍比例无效。');
    for (let tick = start; tick < start + jumpBeatCount * PPQ; tick += cycle) {
      steps.push({ tick, original: tick, active: true, part: 0, width: split });
      steps.push({
        tick: tick + split,
        original: tick + cycle / 2,
        active: true,
        part: 1,
        width: cycle - split,
      });
    }
  } else if (mode === 'gaps') {
    const { div, mask } = options;
    if (![2, 3, 4, 6, 8].includes(div) || mask.length !== div * jumpBeatCount)
      throw Error('细分与格数不匹配。');
    for (let i = 0; i < mask.length; i++) {
      const tick = start + (i * PPQ) / div;
      steps.push({ tick, original: tick, active: !!mask[i], part: i % div, width: PPQ / div });
    }
  } else throw Error('未知节奏类型。');
  return steps;
}
function rhythmPreset(name, div) {
  const code =
    {
      off: [Math.floor(div / 2)],
      one: [0, 1, 3],
      two: [0, 3],
      sync: [0, 3, 6],
      all: [0],
      none: [],
    }[name] || [];
  const length =
    name === 'sync' ? 8 : name === 'one' || name === 'two' ? 4 : name === 'all' ? 1 : div;
  return Array.from({ length: div * jumpBeatCount }, (_, i) => code.includes(i % length));
}
// Keep the measured audio onsets and the chart's simultaneous starts as two
// separate sources. Equal ticks in a chord must count only once.
function rhythmEvidence(clock, attacks, heads) {
  const audio = [];
  for (const hit of attacks) {
    if (!Number.isFinite(hit.time) || hit.strength < 0.135 || hit.decay) continue;
    const tick = clock.tick(hit.time);
    if (tick < 0 || tick > MAX_TICK) continue;
    const power = 0.8 * hit.strength + 0.2 * (hit.drum ?? hit.strength);
    audio.push({ tick, time: hit.time, power });
  }
  const notes = heads.map((tick) => ({ tick, time: clock.seconds(tick), power: 1 }));
  return { audio, notes };
}
function rhythmNearby(events, tick, radius) {
  const left = lastIndex(events, (row) => row.tick < tick - radius) + 1;
  let best = null,
    score = -Infinity;
  for (let i = left; i < events.length && events[i].tick <= tick + radius; i++) {
    const hit = events[i],
      s = hit.power - (0.65 * Math.abs(hit.tick - tick)) / Math.max(1, radius);
    if (s > score) {
      score = s;
      best = hit;
    }
  }
  return best;
}
function rhythmTolerance(clock, tick, spacing, ms = 25) {
  const time = clock.seconds(tick);
  return Math.max(
    1,
    Math.min(
      Math.floor(spacing * 0.39),
      clock.tick(time + ms / 1000) - tick,
      tick - clock.tick(time - ms / 1000),
    ),
  );
}
function rhythmMask(events, clock, start, div) {
  const cell = PPQ / div;
  return Array.from({ length: div * jumpBeatCount }, (_, i) => {
    const tick = start + cell * i;
    return !!rhythmNearby(events, tick, rhythmTolerance(clock, tick, cell));
  });
}
// A steady succession of strong downbeats plus one repeatable inner attack
// distinguishes swing from an uninterrupted triplet/16th-note run.
function rhythmSwing(events, start, cycle, cycles = (jumpBeatCount * PPQ) / cycle) {
  const offsets = [],
    tol = Math.round(cycle * 0.077);
  for (let i = 0; i < cycles; i++) {
    const tick = start + cycle * i,
      head = rhythmNearby(events, tick, tol);
    if (!head) continue;
    const inside = [];
    for (
      let j = lastIndex(events, (e) => e.tick < tick + cycle * 0.17) + 1;
      j < events.length && events[j].tick <= tick + cycle * 0.83;
      j++
    )
      inside.push(events[j]);
    if (!inside.length) continue;
    inside.sort((a, b) => b.power - a.power);
    if (inside[1] && inside[1].power > inside[0].power * 0.66) continue;
    offsets.push(inside[0].tick - tick);
  }
  if (offsets.length < Math.max(3, Math.ceil(cycles * 0.55))) return null;
  const mid = rhythmMedian(offsets);
  const consistent = offsets.filter((n) => Math.abs(n - mid) <= tol);
  if (consistent.length < Math.max(3, Math.ceil(offsets.length * 0.74))) return null;
  const raw = Math.round(rhythmMedian(consistent));
  const snap = [cycle / 2, cycle / 3, (cycle * 2) / 3, cycle * 0.75, cycle * 0.25].find(
    (x) => Math.abs(x - raw) <= cycle * 0.025,
  );
  return {
    tick: start,
    cycle,
    split: snap ?? raw,
    measured: raw,
    count: consistent.length,
    cycles,
  };
}
// Detect an abrupt *persistent* phase discontinuity. A missing pulse or a
// single syncopation is insufficient. Whole-beat cuts need manual confirmation
// because an exact beat of silence is indistinguishable from a missing note.
function rhythmShifts(events, clock) {
  if (events.length < 7) return [];
  const findings = [],
    visited = new Set();
  const radius = 32;
  for (const prev of events) {
    const at = (Math.round(prev.tick / PPQ) + 1) * PPQ;
    if (at < PPQ * 3 || Math.abs(prev.tick - at + PPQ) > radius || visited.has(at)) continue;
    visited.add(at);
    // If the next beat is still present, a later attack may be an upbeat
    // before the real cut. Do not treat that upbeat as a delayed quarter.
    if (rhythmNearby(events, at, Math.min(radius, rhythmTolerance(clock, at, PPQ * 0.22, 22))))
      continue;
    const before = [];
    for (let i = 1; i <= 5; i++) {
      const pulse = rhythmNearby(events, at - i * PPQ, radius);
      if (pulse) before.push(pulse);
    }
    if (before.length < 3) continue;
    const earlyError = rhythmMedian(
      before.map((row) => row.time - clock.seconds(Math.round(row.tick / PPQ) * PPQ)),
    );
    const period = clock.seconds(at + PPQ) - clock.seconds(at);
    let winner = null;
    for (
      let i = lastIndex(events, (e) => e.tick <= at - 0.85 * PPQ) + 1;
      i < events.length && events[i].tick < at + 0.85 * PPQ;
      i++
    ) {
      const proposed = events[i].time - clock.seconds(at);
      if (Math.abs(proposed) < period * 0.105 || Math.abs(proposed) < 0.025) continue;
      const trail = [],
        beforeShift = [],
        still = [];
      let observed = 0;
      for (let n = -4; n < 10; n++) {
        const tick = at + n * PPQ,
          when = clock.seconds(tick),
          expected = clock.tick(when + proposed);
        const tolerance = rhythmTolerance(clock, expected, PPQ * 0.22, 22);
        const hit = rhythmNearby(events, expected, tolerance);
        if (n < 0) {
          if (hit) beforeShift.push(hit);
          continue;
        }
        if (when + proposed > events.at(-1).time + 0.025) break;
        observed++;
        const main = rhythmNearby(events, tick, Math.min(radius, tolerance));
        if (main) still.push(main);
        if (hit) trail.push({ hit, delta: hit.time - when, index: n });
      }
      if (
        trail.length < Math.max(4, Math.ceil(observed * 0.72)) ||
        trail[0].index !== 0 ||
        still.length > 1 ||
        beforeShift.length > 1
      )
        continue;
      const delta = rhythmMedian(trail.map((v) => v.delta));
      if (Math.abs(delta - earlyError) < 0.025 || Math.abs(delta) > period * 0.88) continue;
      if (
        Math.abs(
          rhythmMedian(trail.slice(0, 2).map((v) => v.delta)) -
            rhythmMedian(trail.slice(-2).map((v) => v.delta)),
        ) > 0.017
      )
        continue;
      // The same pulse train may support -1/4 and +3/4. Prefer the closer
      // phase when both explain the observations. A missing first attack
      // cannot disambiguate the direction, so this stays a suggestion.
      const score =
        trail.length +
        before.length * 0.35 -
        still.length * 1.4 -
        beforeShift.length +
        trail[0].hit.power * 0.2 -
        (Math.abs(delta) / period) * 0.6;
      if (!winner || score > winner.score)
        winner = { tick: at, ms: Math.round(delta * 1e6) / 1000, score, count: trail.length };
    }
    if (!winner) continue;
    if (findings.length && at - findings.at(-1).tick < 4 * PPQ) {
      if (winner.score > findings.at(-1).score) findings[findings.length - 1] = winner;
    } else findings.push(winner);
  }
  return findings;
}
// A four-beat phrase need not start on a bar line. Try every observed beat,
// keeping a complete pattern ahead of a partial match in the same span.
function rhythmSections(matches) {
  const chosen = [],
    occupied = new Set();
  matches.sort((a, b) => Number(b.complete) - Number(a.complete) || a.tick - b.tick);
  for (const { complete, ...entry } of matches) {
    const beats = Array.from({ length: jumpBeatCount }, (_, i) => entry.tick + i * PPQ);
    if (beats.some((tick) => occupied.has(tick))) continue;
    beats.forEach((tick) => occupied.add(tick));
    chosen.push(entry);
  }
  return chosen.sort((a, b) => a.tick - b.tick);
}
function rhythmFindings(evidence, clock) {
  const shift = rhythmShifts(evidence.audio, clock);
  const events = evidence.audio.length ? evidence.audio : evidence.notes;
  const starts = new Set(),
    swing = [],
    gaps = [];
  for (const hit of events) {
    const tick = Math.max(0, Math.floor((hit.tick + 24) / PPQ)) * PPQ;
    starts.add(tick);
    starts.add(tick - (tick % (jumpBeatCount * PPQ)));
  }
  for (const tick of starts) {
    const aligned = tick % (jumpBeatCount * PPQ) === 0;
    for (const cycle of [PPQ, PPQ / 2]) {
      const entry = rhythmSwing(events, tick, cycle);
      if (!entry || Math.abs(entry.split / cycle - 0.5) <= 0.075) continue;
      const complete = entry.count === entry.cycles;
      if (aligned || complete) {
        swing.push({ ...entry, complete });
        break;
      }
    }
    const mask = rhythmMask(events, clock, tick, 4);
    const count = mask.filter(Boolean).length;
    if (count < 3) continue;
    const on = mask.filter((v, i) => v && i % 4 === 0).length;
    const off = mask.filter((v, i) => v && i % 4 === 2).length;
    const bits = mask.map(Number).join('');
    const exact =
      bits === '0010'.repeat(4)
        ? '反拍'
        : bits === '1101'.repeat(4)
          ? '空一格'
          : bits === '1001'.repeat(4)
            ? '空两格'
            : bits === '10010010'.repeat(2)
              ? '切分'
              : null;
    const partial =
      off >= 3 && on <= 1
        ? '反拍'
        : /110{1,2}11|110{1,2}1.*110{1,2}1|10010010/.test(bits)
          ? '空拍'
          : null;
    if (exact || (aligned && partial))
      gaps.push({ tick, mask, kind: exact || partial, count, complete: !!exact });
  }
  // Keep a continuous half-beat jump from also appearing as a new offbeat
  // in every following bar. A return of the downbeat ends the run.
  const cuts = shift.filter(
    (e) =>
      Math.abs(
        Math.abs(e.ms) / (1000 * (clock.seconds(e.tick + PPQ) - clock.seconds(e.tick))) - 0.5,
      ) < 0.07,
  );
  let shiftedUntil = -1,
    cut = 0;
  const distinct = rhythmSections(gaps).filter((entry) => {
    const end = entry.tick + jumpBeatCount * PPQ;
    while (cut < cuts.length && cuts[cut].tick < end) {
      shiftedUntil = cuts[cut++].tick + PPQ;
    }
    if (entry.kind === '反拍' && entry.tick <= shiftedUntil && entry.count <= 5) {
      shiftedUntil = end;
      return false;
    }
    return true;
  });
  return { swing: rhythmSections(swing), gaps: distinct, shift };
}

// Stretch one preceding beat (wider only if required for a positive, valid
// BPM). Retain all tempo boundaries and the exact rate in force at 'at'.
// Every tick >= at moves by the same number of seconds. No offset rewrite.
function rhythmBridge(bpms, offset, at, ms) {
  at = int(at, '起始 Tick', 1, MAX_TICK);
  const delta = finite(ms, '位移') / 1000;
  if (Math.abs(delta) < 0.000001) throw Error('请指定提前或延后的时间。');
  const old = gridClock(bpms, offset);
  const tempo = (tick) =>
    bpms[
      Math.max(
        0,
        lastIndex(bpms, (e) => e.tick <= tick),
      )
    ].bpm;
  const when = old.seconds(at);
  for (let beats = 1; beats <= 4; beats++) {
    const start = Math.max(0, at - beats * PPQ),
      span = when - old.seconds(start);
    if (span + delta <= 0.001) continue;
    const factor = span / (span + delta);
    const local = [
      { tick: start, bpm: tempo(start) },
      ...bpms.filter((e) => e.tick > start && e.tick < at),
    ];
    const scaled = local.map((e) => ({ tick: e.tick, bpm: e.bpm * factor }));
    if (scaled.some((e) => !Number.isFinite(e.bpm) || e.bpm < 20 - 1e-7 || e.bpm > 1000 + 1e-7))
      continue;
    const next = [
      ...bpms.filter((e) => e.tick < start),
      ...scaled,
      { tick: at, bpm: tempo(at) },
      ...bpms.filter((e) => e.tick > at),
    ];
    const clock = gridClock(next, offset);
    const target = when + delta;
    if (
      Math.abs(clock.seconds(start) - old.seconds(start)) > 1e-7 ||
      Math.abs(clock.seconds(at) - target) > 1e-7
    )
      throw Error('拍线换算失败，请检查位移。');
    return { bpms: next, start, at, delta, when, target, clock, scaled };
  }
  throw Error('可用的过渡时间不足。请减小位移，或改用首拍校准。');
}
// Plan only independent groups of single starts. Chords move together.
// Long notes, judgments, lane occupancy, order and BPM boundaries are hard
// constraints. No additional notes are fabricated from the audio.
function rhythmMoves(chart, clock, mode, steps) {
  if (!steps.length || !chart.notes.length) return { moves: [], blocked: 0 };
  const groups = new Map(),
    protectedTicks = new Set(),
    occupied = new Map();
  for (const note of chart.notes) {
    if (note.type !== 'hold') bucket(groups, note.tick, () => []).push(note);
    for (const node of pointsOf(note)) {
      if (note.type === 'hold' && note.start_type !== 'guide') protectedTicks.add(node.tick);
      bucket(occupied, node.tick, () => []).push(node);
    }
  }
  const ticks = Array.from(new Set([...groups.keys(), ...protectedTicks])).sort((a, b) => a - b);
  const active = steps.filter((row) => row.active);
  const from = steps[0].tick,
    to = steps.at(-1).tick + steps.at(-1).width;
  const proposals = [],
    used = new Map();
  let blocked = 0;
  for (const [tick, notes] of groups) {
    if (tick < from || tick >= to || !active.length) continue;
    const pos = clock.seconds(tick);
    let nearest = null,
      best = Infinity;
    for (const step of active) {
      const dist = Math.abs(clock.seconds(step.tick) - pos);
      const straight = mode === 'swing' && step.part === 1 && tick === step.original;
      if (straight) {
        nearest = step;
        break;
      }
      if (dist < best && dist <= 0.018000001 && Math.abs(step.tick - tick) <= step.width * 0.42) {
        nearest = step;
        best = dist;
      }
    }
    if (!nearest || nearest.tick === tick) continue;
    const dest = nearest.tick,
      left = Math.min(tick, dest),
      right = Math.max(tick, dest);
    const next = lastIndex(ticks, (t) => t < tick),
      prev = ticks[next],
      after = ticks[next + 2];
    const collides = (occupied.get(dest) || []).some((other) =>
      notes.some((n) => other.lane < n.lane + n.width && n.lane < other.lane + other.width),
    );
    if (
      dest < 0 ||
      dest > MAX_TICK ||
      protectedTicks.has(tick) ||
      prev >= dest ||
      after <= dest ||
      collides ||
      chart.bpms.some((e) => e.tick > left && e.tick <= right)
    ) {
      blocked++;
      continue;
    }
    proposals.push({ notes, from: tick, to: dest });
    used.set(dest, (used.get(dest) || 0) + 1);
  }
  proposals.sort((a, b) => a.from - b.from);
  const moves = proposals.filter(
    (p, i, all) =>
      used.get(p.to) === 1 &&
      (i === 0 || all[i - 1].to < p.to) &&
      (i === all.length - 1 || all[i + 1].to > p.to),
  );
  return { moves, blocked: blocked + proposals.length - moves.length };
}
export {
  blankChart,
  normalizeChart,
  meterGrid,
  chartPoints,
  gridClock,
  readChart,
  writeSus,
  writeMaker,
  withPreroll,
  silenceAtStart,
  archiveTiming,
  communityScore,
  communityId,
  stableMusicId,
  archiveManifest,
  makeArchive,
  rhythmSteps,
  rhythmPreset,
  rhythmEvidence,
  rhythmFindings,
  rhythmMoves,
  rhythmBridge,
};
