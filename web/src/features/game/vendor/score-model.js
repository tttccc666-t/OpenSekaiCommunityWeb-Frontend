/* GPL-3.0: Uni-PJSK-Viewer-Frontend parser + OJSK Website viewport model. Corresponding source: ./source/; license: ./LICENSE.txt. Modified 2026-12-12. */
var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

// assets/score58/source/upstream/fraction.ts
var FRACTION_RE = /^([+-]?\d+)\/(\d+)$/;
var DECIMAL_RE = /^([+-]?\d+)(?:\.(\d+))?$/;
var bigintAbs = (value) => value < 0n ? -value : value;
var gcd = (a, b) => {
  let x = bigintAbs(a);
  let y = bigintAbs(b);
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1n;
};
var normalize = (numerator, denominator) => {
  if (denominator === 0n) {
    throw new Error("Denominator cannot be zero");
  }
  if (denominator < 0n) {
    numerator = -numerator;
    denominator = -denominator;
  }
  const g = gcd(numerator, denominator);
  return [numerator / g, denominator / g];
};
var parseDecimalString = (value) => {
  const trimmed = value.trim();
  if (!trimmed.length) {
    throw new Error("Empty number string");
  }
  const fractionMatch = trimmed.match(FRACTION_RE);
  if (fractionMatch) {
    const numerator = BigInt(fractionMatch[1]);
    const denominator = BigInt(fractionMatch[2]);
    return normalize(numerator, denominator);
  }
  const decimalMatch = trimmed.match(DECIMAL_RE);
  if (decimalMatch) {
    const integerPart = decimalMatch[1];
    const decimalPart = decimalMatch[2] ?? "";
    const scale = 10n ** BigInt(decimalPart.length);
    const whole = BigInt(integerPart);
    const sign = whole < 0n || integerPart.startsWith("-") ? -1n : 1n;
    const absWhole = bigintAbs(whole);
    const absNumber = BigInt(`${absWhole}${decimalPart}`);
    return normalize(sign * absNumber, scale);
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Invalid number: ${value}`);
  }
  return fromNumber(parsed);
};
var fromNumber = (value, maxDenominator = 1000000n) => {
  if (!Number.isFinite(value)) {
    throw new Error(`Invalid number: ${value}`);
  }
  const sign = value < 0 ? -1n : 1n;
  const abs = Math.abs(value);
  const whole = Math.floor(abs);
  const fractional = abs - whole;
  if (fractional === 0) {
    return [sign * BigInt(whole), 1n];
  }
  let h1 = 1n;
  let h0 = 0n;
  let k1 = 0n;
  let k0 = 1n;
  let b = fractional;
  let a = Math.floor(b);
  for (let i = 0; i < 64; i += 1) {
    const h2 = BigInt(a) * h1 + h0;
    const k2 = BigInt(a) * k1 + k0;
    if (k2 > maxDenominator) {
      break;
    }
    h0 = h1;
    h1 = h2;
    k0 = k1;
    k1 = k2;
    const fracPart = b - a;
    if (Math.abs(fracPart) < 1e-12) {
      break;
    }
    b = 1 / fracPart;
    a = Math.floor(b);
  }
  const numerator = sign * (BigInt(whole) * k1 + h1);
  const denominator = k1;
  return normalize(numerator, denominator);
};
var Fraction = class _Fraction {
  constructor(value = 0, denominator) {
    __publicField(this, "numerator");
    __publicField(this, "denominator");
    if (denominator !== void 0) {
      const left = _Fraction.from(value);
      const right = _Fraction.from(denominator);
      const [n2, d2] = normalize(
        left.numerator * right.denominator,
        left.denominator * right.numerator
      );
      this.numerator = n2;
      this.denominator = d2;
      return;
    }
    if (value instanceof _Fraction) {
      this.numerator = value.numerator;
      this.denominator = value.denominator;
      return;
    }
    if (typeof value === "bigint") {
      this.numerator = value;
      this.denominator = 1n;
      return;
    }
    if (typeof value === "number") {
      const [n2, d2] = fromNumber(value);
      this.numerator = n2;
      this.denominator = d2;
      return;
    }
    const [n, d] = parseDecimalString(value);
    this.numerator = n;
    this.denominator = d;
  }
  static from(value) {
    return value instanceof _Fraction ? value : new _Fraction(value);
  }
  static zero() {
    return new _Fraction(0);
  }
  static one() {
    return new _Fraction(1);
  }
  add(value) {
    const other = _Fraction.from(value);
    return new _Fraction(
      this.numerator * other.denominator + other.numerator * this.denominator,
      this.denominator * other.denominator
    );
  }
  sub(value) {
    const other = _Fraction.from(value);
    return new _Fraction(
      this.numerator * other.denominator - other.numerator * this.denominator,
      this.denominator * other.denominator
    );
  }
  mul(value) {
    const other = _Fraction.from(value);
    return new _Fraction(this.numerator * other.numerator, this.denominator * other.denominator);
  }
  div(value) {
    const other = _Fraction.from(value);
    return new _Fraction(this.numerator * other.denominator, this.denominator * other.numerator);
  }
  neg() {
    return new _Fraction(-this.numerator, this.denominator);
  }
  abs() {
    return new _Fraction(bigintAbs(this.numerator), this.denominator);
  }
  floor() {
    if (this.numerator >= 0n) {
      return this.numerator / this.denominator;
    }
    return -((-this.numerator + this.denominator - 1n) / this.denominator);
  }
  ceil() {
    if (this.numerator >= 0n) {
      return (this.numerator + this.denominator - 1n) / this.denominator;
    }
    return -(-this.numerator / this.denominator);
  }
  limitDenominator(maxDenominator) {
    if (maxDenominator <= 0) {
      return new _Fraction(this);
    }
    return new _Fraction(this.toNumber());
  }
  compare(value) {
    const other = _Fraction.from(value);
    const left = this.numerator * other.denominator;
    const right = other.numerator * this.denominator;
    if (left < right) return -1;
    if (left > right) return 1;
    return 0;
  }
  equals(value) {
    return this.compare(value) === 0;
  }
  toNumber() {
    return Number(this.numerator) / Number(this.denominator);
  }
  isInteger() {
    return this.denominator === 1n;
  }
  key() {
    return `${this.numerator}/${this.denominator}`;
  }
  toString() {
    if (this.denominator === 1n) {
      return this.numerator.toString();
    }
    return `${this.numerator}/${this.denominator}`;
  }
};

// assets/score58/source/upstream/model.ts
var prefer = (current, incoming) => current ? current : incoming ?? current;
var fractionOrNull = (value) => {
  if (value === void 0 || value === null) {
    return null;
  }
  return value instanceof Fraction ? value : new Fraction(value);
};
var fractionToNumber = (value, fallback) => value ? value.toNumber() : fallback;
var Meta = class _Meta {
  constructor(values) {
    __publicField(this, "title", null);
    __publicField(this, "subtitle", null);
    __publicField(this, "artist", null);
    __publicField(this, "genre", null);
    __publicField(this, "designer", null);
    __publicField(this, "difficulty", null);
    __publicField(this, "playlevel", null);
    __publicField(this, "songid", null);
    __publicField(this, "wave", null);
    __publicField(this, "waveoffset", null);
    __publicField(this, "jacket", null);
    __publicField(this, "background", null);
    __publicField(this, "movie", null);
    __publicField(this, "movieoffset", null);
    __publicField(this, "basebpm", null);
    if (values) {
      Object.assign(this, values);
    }
  }
  merge(other) {
    return new _Meta({
      title: prefer(this.title, other.title) ?? null,
      subtitle: prefer(this.subtitle, other.subtitle) ?? null,
      artist: prefer(this.artist, other.artist) ?? null,
      genre: prefer(this.genre, other.genre) ?? null,
      designer: prefer(this.designer, other.designer) ?? null,
      difficulty: prefer(this.difficulty, other.difficulty) ?? null,
      playlevel: prefer(this.playlevel, other.playlevel) ?? null,
      songid: prefer(this.songid, other.songid) ?? null,
      wave: prefer(this.wave, other.wave) ?? null,
      waveoffset: prefer(this.waveoffset, other.waveoffset) ?? null,
      jacket: prefer(this.jacket, other.jacket) ?? null,
      background: prefer(this.background, other.background) ?? null,
      movie: prefer(this.movie, other.movie) ?? null,
      movieoffset: prefer(this.movieoffset, other.movieoffset) ?? null,
      basebpm: prefer(this.basebpm, other.basebpm) ?? null
    });
  }
};
var Event = class _Event {
  constructor(values) {
    __publicField(this, "bar");
    __publicField(this, "bpm");
    __publicField(this, "barLength");
    __publicField(this, "sentenceLength");
    __publicField(this, "speed");
    __publicField(this, "seVolume");
    __publicField(this, "section");
    __publicField(this, "text");
    this.bar = values.bar instanceof Fraction ? values.bar : new Fraction(values.bar);
    this.bpm = fractionOrNull(values.bpm);
    this.barLength = fractionOrNull(values.barLength);
    this.sentenceLength = values.sentenceLength ?? null;
    this.speed = values.speed ?? null;
    this.seVolume = values.seVolume ?? null;
    this.section = values.section ?? null;
    this.text = values.text ?? null;
  }
  merge(other) {
    return new _Event({
      bar: other.bar,
      bpm: other.bpm ?? this.bpm ?? null,
      barLength: other.barLength ?? this.barLength ?? null,
      sentenceLength: other.sentenceLength ?? this.sentenceLength ?? null,
      speed: other.speed ?? this.speed ?? null,
      seVolume: other.seVolume ?? this.seVolume ?? null,
      section: other.section ?? this.section ?? null,
      text: other.text ?? this.text ?? null
    });
  }
  clone() {
    return new _Event({
      bar: this.bar,
      bpm: this.bpm,
      barLength: this.barLength,
      sentenceLength: this.sentenceLength,
      speed: this.speed,
      seVolume: this.seVolume,
      section: this.section,
      text: this.text
    });
  }
};
var Note = class {
  constructor(values) {
    __publicField(this, "bar");
    __publicField(this, "lane");
    __publicField(this, "width");
    __publicField(this, "type");
    __publicField(this, "speed");
    this.bar = values.bar instanceof Fraction ? values.bar : new Fraction(values.bar);
    this.lane = values.lane;
    this.width = values.width;
    this.type = values.type;
    this.speed = values.speed ?? null;
  }
  isCritical() {
    return false;
  }
  isTrend() {
    return false;
  }
  isNone() {
    return false;
  }
  isTick() {
    return true;
  }
};
var TapType = {
  TAP: 1,
  CRITICAL: 2,
  FLICK: 3,
  DAMAGE: 4,
  TREND: 5,
  CRITICAL_TREND: 6,
  CANCEL: 7,
  CRITICAL_CANCEL: 8
};
var Tap = class _Tap extends Note {
  isCritical() {
    return this.type === TapType.CRITICAL || this.type === TapType.CRITICAL_TREND || this.type === TapType.CRITICAL_CANCEL;
  }
  isTrend() {
    return this.type === TapType.TREND || this.type === TapType.CRITICAL_TREND;
  }
  isNone() {
    return this.type === TapType.CANCEL || this.type === TapType.CRITICAL_CANCEL;
  }
  isTick() {
    if (this.isNone()) {
      return null;
    }
    if (this.isTrend()) {
      return false;
    }
    return true;
  }
  cloneWithBar(bar) {
    return new _Tap({
      bar,
      lane: this.lane,
      width: this.width,
      type: this.type,
      speed: this.speed
    });
  }
};
var DirectionalType = {
  UP: 1,
  DOWN: 2,
  UPPER_LEFT: 3,
  UPPER_RIGHT: 4,
  LOWER_LEFT: 5,
  LOWER_RIGHT: 6
};
var Directional = class _Directional extends Note {
  constructor(values) {
    super(values);
    __publicField(this, "tap");
    this.tap = values.tap ?? null;
  }
  isCritical() {
    return this.tap ? this.tap.isCritical() : false;
  }
  isTrend() {
    return this.tap ? this.tap.isTrend() : false;
  }
  isTick() {
    if (this.isNone()) {
      return null;
    }
    if (this.isTrend()) {
      return false;
    }
    return true;
  }
  cloneWithBar(bar) {
    return new _Directional({
      bar,
      lane: this.lane,
      width: this.width,
      type: this.type,
      speed: this.speed,
      tap: null
    });
  }
};
var SlideType = {
  START: 1,
  END: 2,
  RELAY: 3,
  INVISIBLE: 5
};
var Slide = class _Slide extends Note {
  constructor(values) {
    super(values);
    __publicField(this, "channel");
    __publicField(this, "decoration");
    __publicField(this, "tap");
    __publicField(this, "directional");
    __publicField(this, "next");
    __publicField(this, "head");
    this.channel = values.channel ?? 0;
    this.decoration = values.decoration ?? false;
    this.tap = values.tap ?? null;
    this.directional = values.directional ?? null;
    this.next = values.next ?? null;
    this.head = values.head ?? null;
  }
  isPath() {
    if (this.type === 0) {
      return false;
    }
    if (this.type !== SlideType.RELAY) {
      return true;
    }
    if (this.directional) {
      return true;
    }
    if (this.tap === null && this.directional === null) {
      return true;
    }
    return false;
  }
  isCritical() {
    if (this.tap && this.tap.isCritical()) {
      return true;
    }
    if (this.directional && this.directional.isCritical()) {
      return true;
    }
    if (this.head && this.head !== this && this.head.isCritical()) {
      return true;
    }
    return false;
  }
  isTrend() {
    if (this.tap && this.tap.isTrend()) {
      return true;
    }
    if (this.directional && this.directional.isTrend()) {
      return true;
    }
    return false;
  }
  isNone() {
    if (this.tap && this.tap.isNone()) {
      return true;
    }
    if (this.directional && this.directional.isNone()) {
      return true;
    }
    return false;
  }
  isTick() {
    if (this.isNone()) {
      return null;
    }
    if (this.decoration) {
      const tapTick = this.tap ? this.tap.isTick() : null;
      if (tapTick) {
        return tapTick;
      }
      const directionalTick = this.directional ? this.directional.isTick() : null;
      if (directionalTick) {
        return directionalTick;
      }
      if (tapTick !== null || directionalTick !== null) {
        return false;
      }
      return null;
    }
    if (this.type === SlideType.INVISIBLE) {
      return null;
    }
    if (this.isTrend()) {
      return false;
    }
    if (this.type === SlideType.RELAY) {
      return false;
    }
    return true;
  }
  cloneWithBar(bar) {
    return new _Slide({
      bar,
      lane: this.lane,
      width: this.width,
      type: this.type,
      speed: this.speed,
      channel: this.channel,
      decoration: this.decoration,
      tap: null,
      directional: null,
      next: null,
      head: null
    });
  }
};
var Score = class {
  constructor() {
    __publicField(this, "meta", new Meta());
    __publicField(this, "notes", []);
    __publicField(this, "events", []);
    __publicField(this, "ticksPerBeat", 480);
    __publicField(this, "timedEventsCache", null);
  }
  invalidateCache() {
    this.timedEventsCache = null;
  }
  sortNotes() {
    this.notes.sort((a, b) => {
      const cmp = a.bar.compare(b.bar);
      if (cmp !== 0) {
        return cmp;
      }
      return a.lane - b.lane;
    });
  }
  initNotes() {
    this.sortNotes();
    const noteDeleted = new Array(this.notes.length).fill(false);
    const noteIndexes = /* @__PURE__ */ new Map();
    for (let i = 0; i < this.notes.length; i += 1) {
      const note = this.notes[i];
      if (!(0 <= note.lane - 2 && note.lane - 2 < 12)) {
        noteDeleted[i] = true;
        this.events.push(
          new Event({
            bar: note.bar,
            text: note.lane === 0 ? "SKILL" : note.type === 1 ? "FEVER CHANCE!" : "SUPER FEVER!!"
          })
        );
        continue;
      }
      const key = note.bar.key();
      const indexes = noteIndexes.get(key);
      if (indexes) {
        indexes.push(i);
      } else {
        noteIndexes.set(key, [i]);
      }
    }
    for (let i = 0; i < this.notes.length; i += 1) {
      const directional = this.notes[i];
      if (noteDeleted[i] || !(directional instanceof Directional)) {
        continue;
      }
      const indexes = noteIndexes.get(directional.bar.key());
      if (!indexes) {
        continue;
      }
      for (const j of indexes) {
        const tap = this.notes[j];
        if (noteDeleted[j] || !(tap instanceof Tap)) {
          continue;
        }
        if (tap.bar.equals(directional.bar) && tap.lane === directional.lane && tap.width === directional.width) {
          noteDeleted[j] = true;
          directional.tap = tap;
        }
      }
    }
    for (let i = 0; i < this.notes.length; i += 1) {
      const slide = this.notes[i];
      if (noteDeleted[i] || !(slide instanceof Slide)) {
        continue;
      }
      if (slide.head === null) {
        slide.head = slide;
      }
      const indexes = noteIndexes.get(slide.bar.key());
      if (indexes) {
        for (const j of indexes) {
          const tap = this.notes[j];
          if (noteDeleted[j] || !(tap instanceof Tap)) {
            continue;
          }
          if (tap.bar.equals(slide.bar) && tap.lane === slide.lane && tap.width === slide.width) {
            noteDeleted[j] = true;
            slide.tap = tap;
          }
        }
        for (const j of indexes) {
          const directional = this.notes[j];
          if (noteDeleted[j] || !(directional instanceof Directional)) {
            continue;
          }
          if (directional.bar.equals(slide.bar) && directional.lane === slide.lane && directional.width === slide.width) {
            noteDeleted[j] = true;
            slide.directional = directional;
            if (directional.tap) {
              slide.tap = directional.tap;
            }
          }
        }
      }
      if (slide.type !== SlideType.END) {
        for (let j = i + 1; j < this.notes.length; j += 1) {
          const next = this.notes[j];
          if (noteDeleted[j] || !(next instanceof Slide) || next.channel !== slide.channel || next.decoration !== slide.decoration) {
            continue;
          }
          slide.next = next;
          next.head = slide.head;
          break;
        }
      }
    }
    this.notes = this.notes.filter((_, idx) => !noteDeleted[idx]);
    this.sortNotes();
  }
  initEvents() {
    this.events.sort((a, b) => a.bar.compare(b.bar));
    const merged = [];
    for (const event of this.events) {
      const last = merged[merged.length - 1];
      if (last && event.bar.equals(last.bar)) {
        merged[merged.length - 1] = last.merge(event);
      } else {
        merged.push(event.clone());
      }
    }
    this.events = merged;
    this.invalidateCache();
  }
  getTimedEvents() {
    if (this.timedEventsCache) {
      return this.timedEventsCache;
    }
    const timedEvents = [];
    let t = 0;
    let current = new Event({
      bar: 0,
      bpm: 120,
      barLength: 4,
      sentenceLength: 4
    });
    for (const event of this.events) {
      t += event.bar.sub(current.bar).toNumber() * fractionToNumber(current.barLength, 4) * 60 / fractionToNumber(current.bpm, 120);
      current = current.merge(event);
      timedEvents.push([t, current]);
    }
    if (!timedEvents.length) {
      timedEvents.push([0, current]);
    }
    this.timedEventsCache = timedEvents;
    return timedEvents;
  }
  getTimedEvent(barInput) {
    const bar = barInput instanceof Fraction ? barInput : new Fraction(barInput);
    const timedEvents = this.getTimedEvents();
    let index = 0;
    let low = 0;
    let high = timedEvents.length - 1;
    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const cmp = timedEvents[mid][1].bar.compare(bar);
      if (cmp <= 0) {
        index = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    const [baseTime, event] = timedEvents[index];
    const delta = fractionToNumber(event.barLength, 4) * 60 / fractionToNumber(event.bpm, 120);
    const time = baseTime + delta * bar.sub(event.bar).toNumber();
    return [time, event];
  }
  getTime(bar) {
    return this.getTimedEvent(bar)[0];
  }
  getEvent(bar) {
    return this.getTimedEvent(bar)[1];
  }
  getTimeDelta(barFrom, barTo) {
    return this.getTime(barTo) - this.getTime(barFrom);
  }
  getBarByTime(time) {
    let t = 0;
    let event = new Event({
      bar: 0,
      bpm: 120,
      barLength: 4,
      sentenceLength: 4
    });
    for (let i = 0; i < this.events.length; i += 1) {
      event = event.merge(this.events[i]);
      if (i + 1 === this.events.length) {
        break;
      }
      const next = this.events[i + 1];
      const eventTime = fractionToNumber(event.barLength, 4) * 60 / fractionToNumber(event.bpm, 120) * next.bar.sub(event.bar).toNumber();
      if (t + eventTime > time) {
        break;
      }
      t += eventTime;
    }
    const bar = event.bar.toNumber() + (time - t) / (fractionToNumber(event.barLength, 4) * 60 / fractionToNumber(event.bpm, 120));
    return new Fraction(bar).limitDenominator(1e6);
  }
};

// assets/score58/source/upstream/customScoreJson.ts
var DEFAULT_TICKS_PER_BEAT = 480;
var DEFAULT_BEATS_PER_MEASURE = 4;
var toNumber = (value, fallback = 0) => {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
};
var sanitizeSpeedRatio = (value) => {
  const speedRatio = Number(value);
  if (!Number.isFinite(speedRatio) || speedRatio <= 0) {
    return 1;
  }
  return speedRatio;
};
var noteSpeedRatio = (note) => {
  const speedRatio = sanitizeSpeedRatio(note.speedRatio);
  return Math.abs(speedRatio - 1) > 1e-4 ? speedRatio : null;
};
var noteLane = (note) => toNumber(note.laneStart) + 2;
var noteWidth = (note) => Math.max(1, toNumber(note.laneEnd) - toNumber(note.laneStart) + 1);
var noteBar = (note, tickToBar) => tickToBar(note.ticks);
var timeSignatureToBeatLength = (value) => {
  if (typeof value === "string") {
    const match = value.trim().match(/^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/);
    if (match) {
      const numerator = Number(match[1]);
      const denominator = Number(match[2]);
      if (Number.isFinite(numerator) && Number.isFinite(denominator) && denominator > 0) {
        return numerator * 4 / denominator;
      }
    }
  }
  return toNumber(value, DEFAULT_BEATS_PER_MEASURE);
};
var timeSignatureToTickLength = (value, ticksPerBeat) => Math.max(1, Math.round(timeSignatureToBeatLength(value) * ticksPerBeat));
var createTickToBarMapper = (events, ticksPerBeat) => {
  const defaultTickLength = ticksPerBeat * DEFAULT_BEATS_PER_MEASURE;
  const signatureEvents = events.filter((event) => Number(event.eventType) === 3).sort((a, b) => toNumber(a.ticks) - toNumber(b.ticks) || toNumber(a.id) - toNumber(b.id));
  const segments = [
    { tick: 0, bar: new Fraction(0), tickLength: defaultTickLength }
  ];
  let currentTick = 0;
  let currentBar = new Fraction(0);
  let currentTickLength = defaultTickLength;
  for (const event of signatureEvents) {
    const tick = Math.round(toNumber(event.ticks));
    if (tick < currentTick) continue;
    currentBar = currentBar.add(new Fraction(tick - currentTick, currentTickLength));
    currentTick = tick;
    currentTickLength = timeSignatureToTickLength(event.changeValue, ticksPerBeat);
    const last = segments[segments.length - 1];
    if (last && last.tick === tick) {
      last.bar = currentBar;
      last.tickLength = currentTickLength;
    } else {
      segments.push({ tick, bar: currentBar, tickLength: currentTickLength });
    }
  }
  return (ticks) => {
    const tick = Math.round(toNumber(ticks));
    let low = 0;
    let high = segments.length - 1;
    let index = 0;
    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      if (segments[mid].tick <= tick) {
        index = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    const segment = segments[index];
    return segment.bar.add(new Fraction(tick - segment.tick, segment.tickLength));
  };
};
var noteSlotKey = (note) => `${Math.round(toNumber(note.ticks))}:${noteLane(note)}:${noteWidth(note)}`;
var tapSlotKey = (note) => `${Math.round(toNumber(note.ticks))}:${noteLane(note)}`;
var directionToDirectional = (direction) => {
  if (Number(direction) === 1) return DirectionalType.UPPER_LEFT;
  if (Number(direction) === 2) return DirectionalType.UPPER_RIGHT;
  return DirectionalType.UP;
};
var lineTypeToDirectional = (lineType) => {
  if (Number(lineType) === 1) return DirectionalType.LOWER_LEFT;
  if (Number(lineType) === 2) return DirectionalType.DOWN;
  return 0;
};
var tapTypeFromJson = (note, fallback = TapType.TAP) => {
  const base = Number(note.noteBaseType);
  const category = Number(note.category);
  if (category === 6) return note.type ? TapType.CRITICAL_TREND : TapType.TREND;
  if (base === 11) return note.type ? TapType.CRITICAL_TREND : TapType.TREND;
  if (base === 8) return note.type ? TapType.CRITICAL : TapType.TAP;
  if (base === 9 || base === 12) return note.type ? TapType.CRITICAL_CANCEL : TapType.CANCEL;
  if (base === 4) return note.type ? TapType.CRITICAL_TREND : TapType.TREND;
  if (base === 3) return note.type ? TapType.CRITICAL : TapType.TAP;
  if (base === 1 || base === 2) return note.type ? TapType.CRITICAL : TapType.TAP;
  return fallback;
};
var downgradeCriticalTapType = (tapType) => {
  if (tapType === TapType.CRITICAL) return TapType.TAP;
  if (tapType === TapType.CRITICAL_TREND) return TapType.TREND;
  if (tapType === TapType.CRITICAL_CANCEL) return TapType.CANCEL;
  return tapType;
};
var isVisibleRelaySlideNote = (note) => Number(note.noteBaseType) === 5 || Number(note.category) === 2;
var chainHasCurveLine = (chain) => chain.some((note) => Number(note.noteLineType || 0) !== 0);
var shouldVisibleRelayAffectPath = (note) => {
  if (!isVisibleRelaySlideNote(note)) return false;
  return note.isSkip === false;
};
var isVisibleRelayAttachment = (note) => isVisibleRelaySlideNote(note) && !shouldVisibleRelayAffectPath(note);
var isDecorationSlideNote = (note) => {
  const base = Number(note.noteBaseType);
  return Number(note.category) === 9 || base === 10 || base === 13;
};
var makeTap = (note, tickToBar, type, laneNote = note) => new Tap({
  bar: noteBar(note, tickToBar),
  lane: noteLane(laneNote),
  width: noteWidth(laneNote),
  type,
  speed: noteSpeedRatio(note)
});
var makeDirectional = (note, tickToBar, type, laneNote = note, tap = null) => new Directional({
  bar: noteBar(note, tickToBar),
  lane: noteLane(laneNote),
  width: noteWidth(laneNote),
  type,
  speed: noteSpeedRatio(note),
  tap
});
var getSlideType = (note, isLast) => {
  const base = Number(note.noteBaseType);
  if (isLast) return SlideType.END;
  if (base === 2 || base === 8 || base === 9 || base === 10) return SlideType.START;
  if (base === 1 || base === 3 || base === 11 || base === 12 || base === 13) return SlideType.END;
  if (base === 6 || base === 14 || Number(note.category) === 11) return SlideType.INVISIBLE;
  if (base === 5) return SlideType.RELAY;
  return SlideType.RELAY;
};
var buildChains = (notes) => {
  const byId = new Map(notes.map((note) => [note.id, note]));
  const visited = /* @__PURE__ */ new Set();
  const chains = [];
  for (const note of notes) {
    if (visited.has(note.id)) continue;
    if (note.nextConnectionId === -1 && note.previousConnectionId === -1) continue;
    if (note.previousConnectionId !== -1) continue;
    const chain = [];
    let current = note;
    while (current && !visited.has(current.id)) {
      chain.push(current);
      visited.add(current.id);
      current = current.nextConnectionId === -1 ? null : byId.get(current.nextConnectionId);
    }
    if (chain.length) chains.push(chain);
  }
  for (const note of notes) {
    if (!visited.has(note.id) && (note.nextConnectionId !== -1 || note.previousConnectionId !== -1)) {
      chains.push([note]);
      visited.add(note.id);
    }
  }
  return { chains, connectedIds: visited };
};
var isHiddenHeadSlideChain = (chain, standaloneTapSlots) => {
  const first = chain[0];
  const last = chain[chain.length - 1];
  if (!first || !last) return false;
  return Number(first.noteBaseType) === 9 && Number(last.noteBaseType) === 12 && Number(last.category) === 5 && standaloneTapSlots.has(noteSlotKey(first));
};
var isDecorationSlideChain = (chain) => chain.some(isDecorationSlideNote);
var connectedNoteAddsTap = (note, slideType, visibleRelayAsAttachment) => {
  const base = Number(note.noteBaseType);
  return slideType === SlideType.RELAY && visibleRelayAsAttachment && isVisibleRelaySlideNote(note) || base === 3 || Number(note.category) === 3 || base === 4 || Number(note.category) === 8 || base === 8 || base === 11 || base === 9 || base === 12 || note.type && (base === 1 || base === 2);
};
var standaloneTapType = (note, connectedSlideSlots, decorationSlideSlots, _criticalSlideSlots, hiddenHeadSlideSlots) => {
  const tapType = tapTypeFromJson(note);
  if (tapType === TapType.TREND || tapType === TapType.CRITICAL_TREND) return tapType;
  if (hiddenHeadSlideSlots.has(noteSlotKey(note))) return tapType;
  if (connectedSlideSlots.has(noteSlotKey(note))) return downgradeCriticalTapType(tapType);
  if (decorationSlideSlots.has(noteSlotKey(note))) return tapType;
  return tapType;
};
var withVisibleRelayAttachmentSlot = (note, occupiedTapSlots) => {
  if (!occupiedTapSlots.has(tapSlotKey(note))) {
    occupiedTapSlots.add(tapSlotKey(note));
    return note;
  }
  const width = noteWidth(note);
  const maxLaneStart = Math.max(0, 12 - width);
  const candidates = Array.from({ length: maxLaneStart + 1 }, (_, laneStart2) => laneStart2);
  candidates.sort((a, b) => Math.abs(a - Number(note.laneStart)) - Math.abs(b - Number(note.laneStart)));
  const laneStart = candidates.find((candidate) => !occupiedTapSlots.has(`${Math.round(toNumber(note.ticks))}:${candidate + 2}`));
  if (laneStart === void 0) return note;
  const placed = { ...note, laneStart, laneEnd: laneStart + width - 1 };
  occupiedTapSlots.add(tapSlotKey(placed));
  return placed;
};
var reserveTapSlot = (occupiedTapSlots, note) => {
  occupiedTapSlots.add(tapSlotKey(note));
};
var addStandaloneNote = (score, note, tickToBar, connectedSlideSlots, decorationSlideSlots, criticalSlideSlots, hiddenHeadSlideSlots) => {
  if (Number(note.noteBaseType) === 3 || Number(note.category) === 3) {
    const tap = makeTap(
      note,
      tickToBar,
      standaloneTapType(note, connectedSlideSlots, decorationSlideSlots, criticalSlideSlots, hiddenHeadSlideSlots)
    );
    score.notes.push(makeDirectional(note, tickToBar, directionToDirectional(note.direction), note, tap));
    return;
  }
  if (Number(note.noteBaseType) === 4 || Number(note.category) === 8) {
    const tapType = tapTypeFromJson(note);
    const tap = makeTap(note, tickToBar, tapType);
    if (Number(note.direction) === 1 || Number(note.direction) === 2 || tapType === TapType.TREND || tapType === TapType.CRITICAL_TREND) {
      score.notes.push(makeDirectional(note, tickToBar, directionToDirectional(note.direction), note, tap));
    } else {
      score.notes.push(tap);
    }
    return;
  }
  score.notes.push(
    makeTap(
      note,
      tickToBar,
      standaloneTapType(note, connectedSlideSlots, decorationSlideSlots, criticalSlideSlots, hiddenHeadSlideSlots)
    )
  );
};
var attachConnectedNote = (slide, note, outputNote, chain, tickToBar, isHiddenHeadStart, deferredCriticalTaps, criticalSlideSlots) => {
  const base = Number(note.noteBaseType);
  if (slide.decoration && note.type && (base === 10 || base === 13)) {
    slide.tap = makeTap(note, tickToBar, TapType.CRITICAL_CANCEL, outputNote);
    deferredCriticalTaps.push(outputNote);
    criticalSlideSlots.add(noteSlotKey(outputNote));
  } else if (isHiddenHeadStart && (base === 9 || base === 12)) {
    slide.tap = makeTap(note, tickToBar, note.type ? TapType.CRITICAL_CANCEL : TapType.CANCEL, outputNote);
  } else if (slide.type === SlideType.RELAY && isVisibleRelayAttachment(note)) {
    slide.tap = makeTap(note, tickToBar, TapType.FLICK, outputNote);
  } else if (base === 3 || Number(note.category) === 3) {
    const tap = makeTap(note, tickToBar, tapTypeFromJson(note), outputNote);
    slide.directional = makeDirectional(note, tickToBar, directionToDirectional(note.direction), outputNote, tap);
    slide.tap = tap;
  } else if (base === 4 || Number(note.category) === 8) {
    const tap = makeTap(note, tickToBar, tapTypeFromJson(note), outputNote);
    slide.directional = makeDirectional(note, tickToBar, directionToDirectional(note.direction), outputNote, tap);
    slide.tap = tap;
  } else if (base === 8 || base === 11 || base === 9 || base === 12) {
    slide.tap = makeTap(note, tickToBar, tapTypeFromJson(note), outputNote);
  } else if (note.type && (base === 1 || base === 2)) {
    slide.tap = makeTap(note, tickToBar, TapType.CRITICAL, outputNote);
  }
  const directionalType = lineTypeToDirectional(note.noteLineType);
  if (directionalType) {
    slide.directional = makeDirectional(note, tickToBar, directionalType, outputNote, slide.tap);
  }
};
var removeAdjacentVisibleRelayDuplicates = (chain) => {
  const filtered = [];
  for (let index = 0; index < chain.length; index += 1) {
    const note = chain[index];
    const next = chain[index + 1];
    if (next && isVisibleRelaySlideNote(note) && isVisibleRelaySlideNote(next) && Math.abs(toNumber(next.ticks) - toNumber(note.ticks)) <= 1) {
      continue;
    }
    filtered.push(note);
  }
  return filtered;
};
var isSkippedHiddenConnectionNote = (note) => {
  const base = Number(note.noteBaseType);
  return note.isSkip === true && (base === 6 || base === 14 || Number(note.category) === 11) && note.previousConnectionId !== -1 && note.nextConnectionId !== -1;
};
var normalizeRenderChain = (chain) => removeAdjacentVisibleRelayDuplicates(chain).filter((note) => !isSkippedHiddenConnectionNote(note));
var isRenderableNote = (note) => Number(note.noteBaseType) !== 7 && Number(note.category) !== 12;
var scoreFromCustomScoreJson = (scoreJson, meta = {}) => {
  const rawScore = typeof scoreJson === "string" ? JSON.parse(scoreJson) : scoreJson;
  const ticksPerBeat = Number(meta.ticksPerBeat ?? DEFAULT_TICKS_PER_BEAT);
  const score = new Score();
  score.ticksPerBeat = ticksPerBeat;
  score.meta.title = meta.title ?? "";
  score.meta.artist = meta.artist ?? "";
  score.meta.designer = meta.author ?? "";
  score.meta.difficulty = meta.difficulty ?? "";
  score.meta.playlevel = meta.playlevel ?? "";
  score.meta.songid = String(meta.songId ?? rawScore?.MusicId ?? "");
  const events = [...rawScore?.MusicScoreEventDataList || []].sort(
    (a, b) => toNumber(a.ticks) - toNumber(b.ticks) || toNumber(a.eventType) - toNumber(b.eventType)
  );
  const tickToBar = createTickToBarMapper(events, ticksPerBeat);
  for (const event of events) {
    const bar = tickToBar(event.ticks);
    if (Number(event.eventType) === 0) {
      score.events.push(new Event({ bar, bpm: toNumber(event.changeValue, 120) }));
    } else if (Number(event.eventType) === 1) {
      score.events.push(new Event({ bar, speed: toNumber(event.changeValue, 1) }));
    } else if (Number(event.eventType) === 2) {
      score.events.push(new Event({ bar, seVolume: toNumber(event.changeValue, 1) }));
    } else if (Number(event.eventType) === 3) {
      score.events.push(new Event({ bar, barLength: timeSignatureToBeatLength(event.changeValue) }));
    }
  }
  const notes = [...rawScore?.NoteList || []].filter(isRenderableNote).sort(
    (a, b) => toNumber(a.ticks) - toNumber(b.ticks) || toNumber(a.laneStart) - toNumber(b.laneStart) || toNumber(a.id) - toNumber(b.id)
  );
  const { chains, connectedIds } = buildChains(notes);
  const connectedSlideSlots = /* @__PURE__ */ new Set();
  const decorationSlideSlots = /* @__PURE__ */ new Set();
  const criticalSlideSlots = /* @__PURE__ */ new Set();
  const hiddenHeadSlideSlots = /* @__PURE__ */ new Set();
  const standaloneTapSlots = /* @__PURE__ */ new Set();
  const occupiedTapSlots = /* @__PURE__ */ new Set();
  for (const rawChain of chains) {
    const chain = normalizeRenderChain(rawChain);
    const slots = isDecorationSlideChain(chain) ? decorationSlideSlots : connectedSlideSlots;
    for (const note of chain) slots.add(noteSlotKey(note));
  }
  for (const rawChain of chains) {
    const chain = normalizeRenderChain(rawChain);
    if (chain.length < 2) continue;
    const visibleRelayAsAttachment = chainHasCurveLine(chain);
    for (let index = 0; index < chain.length; index += 1) {
      const note = chain[index];
      const slideType = getSlideType(note, index === chain.length - 1);
      if (!isVisibleRelayAttachment(note) && connectedNoteAddsTap(note, slideType, visibleRelayAsAttachment)) {
        reserveTapSlot(occupiedTapSlots, note);
      }
    }
  }
  for (const note of notes) {
    if (!connectedIds.has(note.id)) {
      reserveTapSlot(occupiedTapSlots, note);
      standaloneTapSlots.add(noteSlotKey(note));
    }
  }
  for (const chain of chains) {
    if (isHiddenHeadSlideChain(chain, standaloneTapSlots)) {
      hiddenHeadSlideSlots.add(noteSlotKey(chain[0]));
    }
  }
  const channelAvailableAt = new Array(36).fill(Number.NEGATIVE_INFINITY);
  for (const rawChain of chains) {
    const chain = normalizeRenderChain(rawChain);
    if (chain.length < 2) continue;
    const startTick = toNumber(chain[0]?.ticks);
    const endTick = toNumber(chain[chain.length - 1]?.ticks, startTick);
    let channel = channelAvailableAt.findIndex((availableAt) => availableAt < startTick);
    if (channel === -1) {
      channel = channelAvailableAt.reduce(
        (best, availableAt, index) => availableAt < channelAvailableAt[best] ? index : best,
        0
      );
    }
    channelAvailableAt[channel] = Math.max(channelAvailableAt[channel], endTick);
    const chainDecoration = isDecorationSlideChain(chain);
    const visibleRelayAsAttachment = chainHasCurveLine(chain);
    const isHiddenHead = isHiddenHeadSlideChain(chain, standaloneTapSlots);
    let previousSlide = null;
    let headSlide = null;
    const deferredCriticalTaps = [];
    for (let index = 0; index < chain.length; index += 1) {
      const note = chain[index];
      const base = Number(note.noteBaseType);
      const decoration = chainDecoration || isDecorationSlideNote(note);
      const slideType = getSlideType(note, index === chain.length - 1);
      const outputNote = slideType === SlideType.RELAY && isVisibleRelayAttachment(note) ? withVisibleRelayAttachmentSlot(note, occupiedTapSlots) : note;
      const slide = new Slide({
        bar: noteBar(note, tickToBar),
        lane: noteLane(outputNote),
        width: noteWidth(outputNote),
        type: slideType,
        speed: noteSpeedRatio(note),
        channel,
        decoration
      });
      if (!headSlide) headSlide = slide;
      slide.head = headSlide;
      if (previousSlide) {
        previousSlide.next = slide;
      }
      attachConnectedNote(
        slide,
        note,
        outputNote,
        chain,
        tickToBar,
        isHiddenHead && index === 0 && (base === 9 || base === 12),
        deferredCriticalTaps,
        criticalSlideSlots
      );
      score.notes.push(slide);
      previousSlide = slide;
    }
    for (const note of deferredCriticalTaps) {
      if (!standaloneTapSlots.has(noteSlotKey(note))) {
        score.notes.push(makeTap(note, tickToBar, TapType.CRITICAL_CANCEL));
      }
    }
  }
  for (const note of notes) {
    if (!connectedIds.has(note.id)) {
      addStandaloneNote(
        score,
        note,
        tickToBar,
        connectedSlideSlots,
        decorationSlideSlots,
        criticalSlideSlots,
        hiddenHeadSlideSlots
      );
    }
  }
  score.sortNotes();
  score.initEvents();
  return score;
};

// assets/score58/source/score-model.ts
var PREVIEW_LIMITS = Object.freeze({ bytes: 8 * 1024 * 1024, notes: 1e5, events: 1e4, ticks: 2147483647, duration: 86400, visibleNotes: 8e3, visiblePaths: 4e3, grid: 200 });
var number = (value) => {
  if (typeof value !== "number" && typeof value !== "string") return NaN;
  if (typeof value === "string" && value.trim() === "") return NaN;
  return Number(value);
};
var finite = (value, min, max) => {
  const n = number(value);
  return Number.isFinite(n) && n >= min && n <= max ? n : NaN;
};
var integer = (value, min, max) => {
  const n = finite(value, min, max);
  return Number.isInteger(n) ? n : NaN;
};
var record = (value) => !!value && typeof value === "object" && !Array.isArray(value);
function normalizeScoreJson(input) {
  let raw = input;
  if (typeof raw === "string") {
    if (raw.length > PREVIEW_LIMITS.bytes || new TextEncoder().encode(raw).length > PREVIEW_LIMITS.bytes) throw new Error("\u8C31\u9762 JSON \u8D85\u8FC7 8 MiB \u9884\u89C8\u9650\u5236");
    try {
      raw = JSON.parse(raw);
    } catch {
      throw new Error("\u8C31\u9762 JSON \u65E0\u6CD5\u89E3\u6790");
    }
  }
  if (!record(raw) || !Array.isArray(raw.NoteList) || !Array.isArray(raw.MusicScoreEventDataList)) throw new Error("\u8C31\u9762\u7F3A\u5C11 NoteList \u6216 MusicScoreEventDataList");
  if (raw.NoteList.length > PREVIEW_LIMITS.notes) throw new Error("\u8C31\u9762\u8D85\u8FC7 100000 \u97F3\u7B26\u9884\u89C8\u9650\u5236");
  if (raw.MusicScoreEventDataList.length > PREVIEW_LIMITS.events) throw new Error("\u8C31\u9762\u4E8B\u4EF6\u8FC7\u591A");
  const seen = /* @__PURE__ */ new Set();
  let nextId = 1, skippedNotes = 0, skippedEvents = 0;
  for (const note of raw.NoteList) {
    if (!record(note)) continue;
    const id = integer(note.id, 0, PREVIEW_LIMITS.ticks);
    if (Number.isFinite(id)) {
      if (seen.has(id)) throw new Error("\u8C31\u9762\u97F3\u7B26 ID \u91CD\u590D\uFF0C\u65E0\u6CD5\u53EF\u9760\u89E3\u6790\u8FDE\u63A5");
      seen.add(id);
      nextId = Math.max(nextId, id + 1);
    }
  }
  const notes = [];
  for (const note of raw.NoteList) {
    if (!record(note)) {
      skippedNotes++;
      continue;
    }
    const tick = finite(note.ticks, 0, PREVIEW_LIMITS.ticks), lane = integer(note.laneStart, 0, 11), end = integer(note.laneEnd, 0, 11), base = integer(note.noteBaseType, 0, 14), category = integer(note.category ?? 0, 0, 13);
    if (![tick, lane, end, base, category].every(Number.isFinite) || end < lane) {
      skippedNotes++;
      continue;
    }
    let id = integer(note.id, 0, PREVIEW_LIMITS.ticks);
    if (!Number.isFinite(id)) {
      while (seen.has(nextId)) nextId++;
      id = nextId++;
      seen.add(id);
    }
    const previous = integer(note.previousConnectionId ?? -1, -1, PREVIEW_LIMITS.ticks), next = integer(note.nextConnectionId ?? -1, -1, PREVIEW_LIMITS.ticks);
    notes.push({ id, ticks: Math.round(tick), laneStart: lane, laneEnd: end, noteBaseType: base, category, type: note.type === true || Number.isFinite(number(note.type)) && number(note.type) !== 0 ? 1 : 0, direction: integer(note.direction ?? 0, 0, 2) || 0, noteLineType: integer(note.noteLineType ?? 0, 0, 2) || 0, previousConnectionId: Number.isFinite(previous) ? previous : -1, nextConnectionId: Number.isFinite(next) ? next : -1, isSkip: typeof note.isSkip === "boolean" ? note.isSkip : void 0, speedRatio: Number.isFinite(finite(note.speedRatio, 1e-3, 100)) ? number(note.speedRatio) : 1 });
  }
  if (raw.NoteList.length && notes.length === 0) throw new Error("\u8C31\u9762\u6CA1\u6709\u6709\u6548\u7684 12 \u9053\u97F3\u7B26");
  const byId = new Map(notes.map((note) => [note.id, note])), done = /* @__PURE__ */ new Set();
  let brokenLinks = 0;
  for (const note of notes) {
    if (note.nextConnectionId !== -1 && !byId.has(note.nextConnectionId) || note.previousConnectionId !== -1 && !byId.has(note.previousConnectionId)) brokenLinks++;
    if (done.has(note.id)) continue;
    const path = /* @__PURE__ */ new Set();
    let current = note;
    while (current && !done.has(current.id)) {
      if (path.has(current.id)) throw new Error("\u8C31\u9762\u97F3\u7B26\u8FDE\u63A5\u5F62\u6210\u5FAA\u73AF\uFF0C\u65E0\u6CD5\u53EF\u9760\u9884\u89C8");
      path.add(current.id);
      current = current.nextConnectionId === -1 ? null : byId.get(current.nextConnectionId);
    }
    for (const id of path) done.add(id);
  }
  const events = [];
  for (const event of raw.MusicScoreEventDataList) {
    if (!record(event)) {
      skippedEvents++;
      continue;
    }
    const tick = finite(event.ticks, 0, PREVIEW_LIMITS.ticks), type = integer(event.eventType, 0, 3);
    let value = event.changeValue;
    if (!Number.isFinite(tick) || !Number.isFinite(type)) {
      skippedEvents++;
      continue;
    }
    if (type === 0) {
      value = finite(value, 1, 1e3);
      if (!Number.isFinite(value)) {
        skippedEvents++;
        continue;
      }
    } else if (type === 3) {
      if (typeof value === "string" && /^\d+(?:\.\d+)?\/\d+(?:\.\d+)?$/.test(value)) {
        const [a, b] = value.split("/").map(Number);
        if (!Number.isFinite(a) || !Number.isFinite(b) || a <= 0 || a > 64 || b <= 0 || b > 64) {
          skippedEvents++;
          continue;
        }
      } else {
        value = finite(value, 0.0625, 256);
        if (!Number.isFinite(value)) {
          skippedEvents++;
          continue;
        }
      }
    } else {
      value = finite(value, -100, 100);
      if (!Number.isFinite(value)) {
        skippedEvents++;
        continue;
      }
    }
    events.push({ id: Number.isFinite(integer(event.id, 0, PREVIEW_LIMITS.ticks)) ? number(event.id) : events.length, ticks: Math.round(tick), eventType: type, changeValue: value });
  }
  if (!events.some((e) => e.ticks === 0 && e.eventType === 0)) events.unshift({ id: -2, ticks: 0, eventType: 0, changeValue: 120 });
  if (!events.some((e) => e.ticks === 0 && e.eventType === 3)) events.unshift({ id: -1, ticks: 0, eventType: 3, changeValue: 4 });
  return { json: { NoteList: notes, MusicScoreEventDataList: events }, warnings: [...skippedNotes ? [`${skippedNotes} \u4E2A\u65E0\u6548\u97F3\u7B26\u672A\u663E\u793A`] : [], ...skippedEvents ? [`${skippedEvents} \u4E2A\u65E0\u6548\u4E8B\u4EF6\u672A\u663E\u793A`] : [], ...brokenLinks ? [`${brokenLinks} \u4E2A\u97F3\u7B26\u8FDE\u63A5\u4E0D\u5B8C\u6574`] : []] };
}
var lowerBound = (list, value, key = (x) => x.time) => {
  let a = 0, b = list.length;
  while (a < b) {
    const m = a + b >>> 1;
    if (key(list[m]) < value) a = m + 1;
    else b = m;
  }
  return a;
};
var upperBound = (list, value, key = (x) => x.time) => {
  let a = 0, b = list.length;
  while (a < b) {
    const m = a + b >>> 1;
    if (key(list[m]) <= value) a = m + 1;
    else b = m;
  }
  return a;
};
function spriteInfo(note) {
  const slide = note instanceof Slide, directional = note instanceof Directional;
  const critical = note.isCritical(), trace = note.isTrend(), invisible = note.isNone();
  const direction = directional ? note.type : note.directional?.type ?? 0;
  let sprite = 2;
  if (trace) sprite = critical ? 5 : directional ? 6 : 4;
  else if (critical) sprite = 0;
  else if (directional) sprite = 3;
  else if (slide) sprite = note.type === SlideType.END && note.directional ? 3 : 1;
  const arrow = [DirectionalType.UP, DirectionalType.UPPER_LEFT, DirectionalType.UPPER_RIGHT].includes(direction) && (directional || slide && note.type === SlideType.END);
  let kind = invisible ? "hidden" : "note";
  if (slide) {
    if (note.decoration) {
      kind = note.tap && !note.tap.isNone() ? "note" : "hidden";
      if (note.tap) {
        const tap = spriteInfo(note.tap);
        sprite = tap.sprite;
      }
    } else if (note.type === SlideType.INVISIBLE) kind = "hidden";
    else if (note.type === SlideType.RELAY) kind = "relay";
  }
  return { kind, sprite, critical, trace, arrow, direction, decoration: slide && note.decoration };
}
function makeIntervalIndex(paths) {
  let size = 1;
  while (size < paths.length) size *= 2;
  const max = new Float64Array(size * 2);
  max.fill(-Infinity);
  for (let i = 0; i < paths.length; i++) max[size + i] = paths[i].end;
  for (let i = size - 1; i > 0; i--) max[i] = Math.max(max[i * 2], max[i * 2 + 1]);
  return { size, max };
}
function visiblePaths(model, from, to, limit) {
  const output = [];
  let dense = false;
  const stop = upperBound(model.paths, to, (p) => p.start), { size, max } = model.pathIndex;
  const visit = (node, left, right) => {
    if (left >= stop || max[node] < from || dense) return;
    if (right - left === 1) {
      if (left < model.paths.length) {
        if (output.length >= limit) {
          dense = true;
          return;
        }
        output.push(model.paths[left]);
      }
      return;
    }
    const middle = left + right >>> 1;
    visit(node * 2, left, middle);
    visit(node * 2 + 1, middle, right);
  };
  if (stop) visit(1, 0, size);
  return { paths: output, dense };
}
function createVerticalScoreModel(input) {
  const { json, warnings } = normalizeScoreJson(input), score = scoreFromCustomScoreJson(json);
  const notes = [], paths = [];
  let duration = 0;
  for (const note of score.notes) {
    const time = score.getTime(note.bar);
    if (!Number.isFinite(time) || time < 0 || time > PREVIEW_LIMITS.duration) throw new Error("\u8C31\u9762\u65F6\u957F\u8D85\u51FA 24 \u5C0F\u65F6\u9884\u89C8\u8303\u56F4");
    duration = Math.max(duration, time);
    notes.push({ time, lane: note.lane - 2, width: note.width, bar: note.bar.toNumber(), speed: note.speed, ...spriteInfo(note) });
    if (!(note instanceof Slide) || !note.next || note.type === SlideType.END) continue;
    if (note.head !== note && !note.isPath()) continue;
    let next = note.next;
    while (next && !next.isPath()) next = next.next;
    if (!next) continue;
    const end = score.getTime(next.bar);
    if (!Number.isFinite(end) || end <= time) continue;
    paths.push({ start: time, end, lane0: note.lane - 2, lane1: next.lane - 2, width0: note.width, width1: next.width, critical: note.isCritical(), decoration: note.decoration, easeIn: note.directional?.type === DirectionalType.DOWN, easeOut: [DirectionalType.LOWER_LEFT, DirectionalType.LOWER_RIGHT].includes(note.directional?.type) });
  }
  notes.sort((a, b) => a.time - b.time || a.lane - b.lane);
  paths.sort((a, b) => a.start - b.start || a.end - b.end);
  const markers = score.events.filter((e) => e.speed !== null).map((e) => ({ time: score.getTime(e.bar), speed: e.speed })).filter((e) => Number.isFinite(e.time));
  const clock = score.events.map((event) => {
    const [time, merged] = score.getTimedEvent(event.bar), bpm = merged.bpm?.toNumber() ?? 120, beats = merged.barLength?.toNumber() ?? 4;
    if (![time, bpm, beats].every(Number.isFinite) || bpm <= 0 || beats <= 0) throw new Error("\u8C31\u9762\u65F6\u95F4\u8F74\u65E0\u6CD5\u53EF\u9760\u89E3\u6790");
    return { time, bar: merged.bar.toNumber(), bpm, beats, secondsPerBar: beats * 60 / bpm };
  });
  return { notes, paths, pathIndex: makeIntervalIndex(paths), score, duration, noteCount: json.NoteList.length, warnings, markers, clock };
}
function getVerticalFrame(model, timeInput, secondsAheadInput = 4) {
  const time = Number.isFinite(timeInput) ? Math.max(0, Math.min(PREVIEW_LIMITS.duration, timeInput)) : 0;
  const secondsAhead = Number.isFinite(secondsAheadInput) ? Math.max(1, Math.min(15, secondsAheadInput)) : 4;
  const from = Math.max(0, time - secondsAhead * 0.18), to = time + secondsAhead;
  const first = lowerBound(model.notes, from), last = upperBound(model.notes, to);
  const denseNotes = last - first > PREVIEW_LIMITS.visibleNotes;
  const notes = model.notes.slice(first, Math.min(last, first + PREVIEW_LIMITS.visibleNotes));
  const paths = visiblePaths(model, from, to, PREVIEW_LIMITS.visiblePaths);
  const markerFirst = lowerBound(model.markers, from), markerLast = upperBound(model.markers, to), markers = model.markers.slice(markerFirst, Math.min(markerLast, markerFirst + PREVIEW_LIMITS.grid));
  const grid = [];
  const eventAt = (t) => model.clock[Math.max(0, upperBound(model.clock, t) - 1)];
  const fromEvent = eventAt(from), currentEvent = eventAt(time);
  let bar = Math.max(0, Math.floor(fromEvent.bar + (from - fromEvent.time) / fromEvent.secondsPerBar));
  for (let count = 0; count < PREVIEW_LIMITS.grid; count++, bar++) {
    const start = model.score.getTime(bar);
    if (start > to) break;
    if (start >= from) grid.push({ time: start, measure: bar + 1, major: true });
    const beats = model.score.getEvent(bar).barLength?.toNumber() ?? 4;
    if (!Number.isFinite(beats) || beats <= 0) continue;
    const beatStep = 60 / (model.score.getEvent(bar).bpm?.toNumber() ?? 120);
    if (beatStep < secondsAhead / 35) continue;
    for (let beat = 1; beat < Math.ceil(beats) && grid.length < PREVIEW_LIMITS.grid; beat++) {
      const t = model.score.getTime(bar + beat / beats);
      if (t >= from && t <= to) grid.push({ time: t, major: false });
    }
    if (grid.length >= PREVIEW_LIMITS.grid) break;
  }
  return { time, secondsAhead, from, to, notes, paths: paths.paths, markers, grid, dense: denseNotes || paths.dense || markerLast - markerFirst > PREVIEW_LIMITS.grid, bpm: currentEvent.bpm };
}
export {
  PREVIEW_LIMITS,
  createVerticalScoreModel,
  getVerticalFrame,
  normalizeScoreJson
};
