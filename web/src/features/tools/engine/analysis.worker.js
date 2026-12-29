// SPDX-License-Identifier: AGPL-3.0-only
// Adapted 2026-12-18 from mmwmcp/pjsk-timing.html for OpenSekai Community Web.
// Browser modules with bounded inputs, independent UI and cancellable workers. See NOTICE.txt.
/* Short-time spectral flux for transients, followed by a continuous beat grid fit. */
const workerMedian = (values) => {
  const sorted = Array.from(values).sort((a, b) => a - b);
  const i = sorted.length >> 1;
  return sorted.length % 2 ? sorted[i] : (sorted[i - 1] + sorted[i]) / 2;
};
const periodicDistance = (value, period) => value - Math.round(value / period) * period;
const beatBPMs = Array.from({ length: 266 }, (_, index) => index + 55);
const windowSeconds = 6.5;
const frameStep = 0.75;

// Report actual work units. Batch marks and keep the last provisional peak private
// until its 23 ms suppression interval is resolved or the scan has ended.
let lastStage = '',
  lastUpdate = -Infinity;
function due(stage) {
  return stage !== lastStage || performance.now() - lastUpdate >= 18;
}
function sendProgress(stage, fraction, seconds, details) {
  lastStage = stage;
  lastUpdate = performance.now();
  self.postMessage({ stage, fraction: Math.max(0, Math.min(fraction, 1)), seconds, ...details });
}

function createFFT(size) {
  const reverse = new Uint16Array(size);
  const cosine = new Float64Array(size / 2),
    sine = new Float64Array(size / 2);
  const bits = Math.log2(size);
  for (let k = 0; k < size; k += 1) {
    let n = k,
      flip = 0;
    for (let bit = 0; bit < bits; bit += 1) {
      flip = (flip << 1) | (n & 1);
      n >>= 1;
    }
    reverse[k] = flip;
    if (k < size / 2) {
      cosine[k] = Math.cos((2 * Math.PI * k) / size);
      sine[k] = -Math.sin((2 * Math.PI * k) / size);
    }
  }
  return function fft(real, imag) {
    for (let k = 0; k < size; k += 1) {
      const j = reverse[k];
      if (j > k) {
        const hold = real[k];
        real[k] = real[j];
        real[j] = hold;
      }
    }
    for (let span = 2; span <= size; span *= 2) {
      const half = span / 2,
        step = size / span;
      for (let k = 0; k < size; k += span) {
        for (let offset = 0; offset < half; offset += 1) {
          const a = k + offset,
            b = a + half,
            i = offset * step;
          const tr = cosine[i] * real[b] - sine[i] * imag[b];
          const ti = cosine[i] * imag[b] + sine[i] * real[b];
          real[b] = real[a] - tr;
          imag[b] = imag[a] - ti;
          real[a] += tr;
          imag[a] += ti;
        }
      }
    }
  };
}

function detectAttacks(channels, sampleRate, sensitivity = 0.7) {
  const total = channels[0].length,
    size = 512,
    hop = Math.round(sampleRate * 0.004),
    frames = Math.ceil(total / hop);
  const fft = createFFT(size);
  const window = Float32Array.from(
    { length: size },
    (_, k) => 0.5 - 0.5 * Math.cos((2 * Math.PI * k) / (size - 1)),
  );
  const real = new Float64Array(size),
    imaginary = new Float64Array(size);
  const previous = channels.map(() => new Float64Array(size / 2));
  const novelty = new Float64Array(frames),
    rms = new Float32Array(frames),
    tags = new Uint8Array(frames);
  const lower = Math.max(2, Math.ceil((240 * size) / sampleRate));
  const upper = Math.max(lower + 1, Math.ceil((2500 * size) / sampleRate));
  const halfContext = Math.round((0.13 * sampleRate) / hop);
  // A low-frequency transient is evidence for a drum hit, not an
  // instrument label. Use it to distinguish a pickup from a downbeat.
  const bassRise = new Float32Array(frames);
  const attacks = [];
  function sharpen(frame) {
    const unit = Math.round(sampleRate * 0.002),
      center = frame * hop;
    const first = Math.max(0, center - 8 * unit),
      last = Math.min(total, center + 7 * unit);
    const complete = Math.floor((last - first) / unit);
    let previous = 0,
      increase = 0,
      peak = 0,
      peakIndex = 0;
    for (let chunk = 0; chunk < complete; chunk += 1) {
      let sum = 0;
      for (const samples of channels)
        for (let k = 0; k < unit; k += 1) {
          const value = samples[first + chunk * unit + k];
          sum += value * value;
        }
      const energy = Math.sqrt(sum / (unit * channels.length));
      if (chunk > 0 && energy - previous > increase) {
        increase = energy - previous;
        peak = energy;
        peakIndex = chunk;
      }
      previous = energy;
    }
    if (increase < Math.max(0.0013, peak * 0.23)) return center / sampleRate;
    const start = first + Math.max(0, peakIndex - 1) * unit;
    const onsetFloor = Math.max(0.002, (peak - increase) * 3, peak * 0.09);
    for (let i = start; i < Math.min(last, start + 3 * unit); i += 1) {
      if (channels.some((samples) => Math.abs(samples[i]) >= onsetFloor)) return i / sampleRate;
    }
    return (start + unit) / sampleRate;
  }
  function acceptPeak(frame) {
    const value = novelty[frame];
    if (value < 0.005 || value < (novelty[frame - 1] ?? 0) || value <= (novelty[frame + 1] ?? 0))
      return;
    const context = novelty.slice(Math.max(0, frame - halfContext), frame + halfContext + 1);
    const baseline = workerMedian(context);
    const deviation = workerMedian(context.map((sample) => Math.abs(sample - baseline)));
    const threshold =
      baseline + deviation * (4.2 - 2.6 * sensitivity) + (0.013 - 0.008 * sensitivity);
    if (value <= threshold) return;
    const strength = 1 - 1 / (1 + Math.log(value / threshold));
    let bassAttack = 0,
      peakLevel = 0;
    for (let f = Math.max(0, frame - 1); f < Math.min(frames, frame + 5); f++) {
      bassAttack = Math.max(bassAttack, bassRise[f]);
      peakLevel = Math.max(peakLevel, rms[f]);
    }
    const contrast = Math.max(0, peakLevel - (rms[frame - 4] || 0));
    const drum = (1 - Math.exp(-2.7 * bassAttack)) * 0.68 + (1 - Math.exp(-7 * contrast)) * 0.32;
    const attack = { time: sharpen(frame), strength, level: rms[frame], band: tags[frame], drum };
    const previous = attacks.at(-1);
    // A sharp release can create a second spectral peak on the tail of a
    // kick. Keep it visible for manual inspection but don't fit a pulse to it.
    if (
      previous &&
      previous.drum > 0.55 &&
      attack.time - previous.time < 0.068 &&
      contrast === 0 &&
      drum < 0.09 &&
      strength < previous.strength * 0.62
    )
      attack.decay = true;
    if (previous && attack.time - previous.time < 0.023) {
      if (attack.strength > previous.strength) attacks[attacks.length - 1] = attack;
    } else attacks.push(attack);
  }

  // Reuse the channel FFTs for the live spectrogram. One second of audio
  // always covers the same horizontal distance, irrespective of worker load.
  // A short additional pass on 4:1 decimated samples gives the bottom
  // octaves 4x finer frequency resolution without altering the onset detector.
  const columns = Math.min(2048, Math.ceil(frames / 4)),
    bass = 80,
    bins = size / 2 + bass;
  const image = new Uint8Array(columns * bins),
    energySums = new Float64Array(bins);
  let published = 0,
    sent = 0,
    column = 0,
    accumulated = 0;
  function addSpectrumFrame(frame) {
    for (const spectrum of previous) {
      for (let i = 1; i < size / 2; i++) energySums[i] += spectrum[i];
    }
    accumulated += channels.length;
    if ((frame + 1) * columns < (column + 1) * frames) return;
    const middle = Math.round(((column + 0.5) / columns) * total);
    for (const samples of channels) {
      for (let i = 0; i < size; i++) {
        const k = middle + (i - size / 2) * 4;
        real[i] =
          k < 0 || k + 3 >= total
            ? 0
            : (samples[k] + samples[k + 1] + samples[k + 2] + samples[k + 3]) * 0.25 * window[i];
      }
      imaginary.fill(0);
      fft(real, imaginary);
      for (let i = 1; i < bass; i++) {
        energySums[size / 2 + i] +=
          (Math.log1p((Math.hypot(real[i], imaginary[i]) * 360) / size) * accumulated) /
          channels.length;
      }
    }
    const scale = 255 / Math.sqrt(4.6 * accumulated);
    for (let i = 1; i < bins; i++) {
      image[column * bins + i] = Math.min(255, Math.round(Math.sqrt(energySums[i]) * scale));
    }
    energySums.fill(0);
    accumulated = 0;
    column++;
  }
  function publish(processed) {
    const count = processed === frames ? attacks.length : Math.max(0, attacks.length - 1);
    const marks = attacks
      .slice(published, count)
      .map((hit) => [hit.time, hit.strength, hit.band, hit.drum]);
    const end = Math.min(column, Math.floor((processed * columns) / frames));
    const tile = {
      start: sent,
      columns,
      bins,
      bass,
      hz: sampleRate / size,
      values: image.slice(sent * bins, end * bins),
    };
    sendProgress('onsets', processed / frames, Math.min(total, processed * hop) / sampleRate, {
      marks,
      count,
      tile,
    });
    published = count;
    sent = end;
  }
  publish(0);
  for (let frame = 0; frame < frames; frame += 1) {
    const center = frame * hop,
      flux = [0, 0, 0];
    let energy = 0;
    for (let c = 0; c < channels.length; c += 1) {
      const samples = channels[c];
      for (let k = 0; k < size; k += 1) {
        const index = center - size / 2 + k;
        const sample = index >= 0 && index < total ? samples[index] : 0;
        real[k] = sample * window[k];
        energy += real[k] * real[k];
      }
      imaginary.fill(0);
      fft(real, imaginary);
      const spectrum = previous[c];
      let earlier = spectrum[0],
        current = spectrum[1];
      for (let bin = 1; bin < size / 2; bin += 1) {
        const level = Math.log1p((Math.hypot(real[bin], imaginary[bin]) * 360) / size);
        const next = spectrum[bin + 1] || 0;
        const floor = Math.max(current, earlier * 0.84, next * 0.84);
        const band = bin < lower ? 0 : bin < upper ? 1 : 2;
        flux[band] += Math.max(0, level - floor);
        spectrum[bin] = level;
        earlier = current;
        current = next;
      }
    }
    addSpectrumFrame(frame);
    flux[0] /= Math.max(1, (lower - 1) * channels.length);
    flux[1] /= Math.max(1, (upper - lower) * channels.length);
    flux[2] /= Math.max(1, (size / 2 - upper) * channels.length);
    rms[frame] = Math.sqrt(energy / ((size * channels.length) / 2.7));
    const rise = Math.max(0, Math.log1p(rms[frame] * 48) - Math.log1p((rms[frame - 1] || 0) * 48));
    novelty[frame] = flux[0] * 0.24 + flux[1] * 0.43 + flux[2] * 0.33 + 0.14 * rise;
    tags[frame] = flux.indexOf(Math.max(...flux));
    bassRise[frame] = flux[0];
    if (frame >= halfContext) acceptPeak(frame - halfContext);
    if ((frame & 63) === 0 && frame > halfContext && due('onsets'))
      publish(frame - halfContext + 1);
  }
  for (let frame = Math.max(0, frames - halfContext); frame < frames; frame += 1) acceptPeak(frame);
  publish(frames);
  return attacks;
}

function analysisWindow(attacks, start, end) {
  const region = attacks.filter((hit) => hit.time >= start && hit.time < end);
  if (!region.length) return region;
  const reference = Math.max(0.001, workerMedian(region.map((hit) => hit.level)));
  return region.map((hit) => ({
    ...hit,
    weight: hit.strength ** 1.4 * Math.min(3, Math.max(0.25, hit.level / reference)) ** 1.25,
  }));
}
function tempoScore(events, bpm) {
  if (events.length < 4) return { score: 0, phase: events[0]?.time ?? 0 };
  const period = 60 / bpm,
    start = events[0].time;
  const real = [0, 0, 0],
    imaginary = [0, 0, 0],
    bass = [0, 0];
  let weightSum = 0,
    bassWeight = 0;
  for (const hit of events) {
    const angle = (hit.time - start) * ((2 * Math.PI) / period),
      w = hit.weight;
    const a = Math.cos(angle),
      b = Math.sin(angle),
      c = a * a - b * b,
      d = 2 * a * b;
    real[0] += a * w;
    imaginary[0] += b * w;
    real[1] += c * w;
    imaginary[1] += d * w;
    real[2] += (c * c - d * d) * w;
    imaginary[2] += 2 * c * d * w;
    weightSum += w;
    if (hit.band === 0) {
      bass[0] += a * w;
      bass[1] += b * w;
      bassWeight += w;
    }
  }
  const energy = real.map((part, i) => Math.hypot(part, imaginary[i]) / Math.max(0.1, weightSum));
  const phase = start + (Math.atan2(imaginary[0], real[0]) * period) / (2 * Math.PI);
  const parity = [0, 0];
  for (const hit of events) {
    const turn = (hit.time - phase) / period,
      nearest = Math.round(turn);
    const share = Math.exp(-0.5 * (((turn - nearest) * period) / 0.026) ** 2) * hit.weight;
    parity[Math.abs(nearest) % 2] += share;
  }
  const contrast = Math.abs(parity[0] - parity[1]) / Math.max(0.2, parity[0] + parity[1]);
  const fundamental = 0.87 * energy[0] + (0.13 * Math.hypot(...bass)) / Math.max(bassWeight, 0.18);
  // A bright offbeat can make the doubled BPM match every transient. A
  // persistent strong/weak pattern on the supposed quarters favors the half rate.
  const quarterLock = Math.min(1, Math.max(0, (energy[0] - 0.6) / 0.38));
  const octavePenalty = (0.32 + 0.74 * quarterLock) * contrast * energy[0];
  const score = 0.48 * fundamental + 0.35 * energy[1] + 0.17 * energy[2] - octavePenalty;
  let strongest = 0;
  for (let i = 1; i < energy.length; i += 1) {
    if (energy[i] / 2 ** (i * 0.32) > energy[strongest] / 2 ** (strongest * 0.32)) strongest = i;
  }
  const subdivision = 2 ** strongest;
  const refine =
    start +
    (Math.atan2(imaginary[strongest], real[strongest]) * period) / (2 * Math.PI * subdivision);
  return { score, phase, subdivision, refine };
}
// A sustained train can be straight, or consist of alternating long and
// short intervals. Estimate the recurring duration *without* fitting a line
// across a discontinuity. Anchor the phase to the first stable run, leaving
// any later phase cut visible to the Jump assistant for manual review.
function stableRhythmPulse(events, guess) {
  const strong = events.filter((hit) => hit.strength >= 0.16);
  if (strong.length < 8) return null;
  for (const stride of [2, 1]) {
    const gaps = strong.slice(stride).map((e, i) => e.time - strong[i].time);
    const base = workerMedian(gaps),
      tol = Math.min(0.022, base * 0.063);
    if (base < 0.183 || base > 1.11) continue;
    const regular = gaps.filter((delta) => Math.abs(delta - base) <= tol);
    if (regular.length < Math.max(6, gaps.length * 0.79)) continue;
    let period = workerMedian(regular);
    const approx = 60 / period;
    const near = Math.abs(approx - guess) < Math.max(2.2, guess * 0.027);
    let uneven = false;
    if (stride === 2) {
      const splits = [];
      for (let i = 0; i < gaps.length; i++) {
        if (Math.abs(gaps[i] - period) > tol) continue;
        const fraction = (strong[i + 1].time - strong[i].time) / gaps[i];
        splits.push(Math.min(fraction, 1 - fraction));
      }
      const ratio = workerMedian(splits);
      uneven =
        ratio >= 0.165 &&
        ratio < 0.438 &&
        splits.filter((v) => Math.abs(v - ratio) < 0.044).length >= 0.79 * splits.length;
    }
    // Never collapse arbitrary fast notes. A tripled tempo is only re-read
    // when both halves consistently form a non-straight pair.
    const harmonic =
      (uneven && [0.5, 2, 3, 4].some((n) => Math.abs(approx * n - guess) < 2.2)) ||
      (stride === 1 &&
        Math.abs(approx * 1.5 - guess) < 1.2 &&
        regular.length >= gaps.length * 0.95);
    if (!near && !harmonic) continue;
    if (approx < 55 - 0.3 || approx > 320 + 0.3) continue;
    const slopes = [];
    let runStart = 0,
      longest = 0;
    for (let i = 0; i <= gaps.length; i++) {
      if (i < gaps.length && Math.abs(gaps[i] - period) <= tol) continue;
      const length = i - runStart;
      if (length >= 3) {
        longest = Math.max(length, longest);
        const n = Math.min(24, Math.max(1, Math.floor((length + stride - 1) / stride)));
        for (let j = runStart; j + n * stride <= i + stride - 1; j++)
          slopes.push((strong[j + n * stride].time - strong[j].time) / n);
      }
      runStart = i + 1;
    }
    if (longest < 3 || !slopes.length) continue;
    period = workerMedian(slopes);
    let bpm = 60 / period;
    const integer = Math.round(bpm);
    bpm = Math.abs(bpm - integer) < 0.065 ? integer : Math.round(bpm * 1000) / 1000;
    period = 60 / bpm;
    let start = -1,
      stop = -1;
    for (let j = 0; j < Math.min(5, gaps.length - 2); j++) {
      if (gaps.slice(j, j + 3).every((delta) => Math.abs(delta - period) <= tol)) {
        start = j;
        break;
      }
    }
    if (start < 0) continue;
    stop = start;
    while (stop < gaps.length && Math.abs(gaps[stop] - period) <= tol && stop < start + stride * 14)
      stop++;
    const lanes = [];
    for (let lane = 0; lane < stride; lane++) {
      const train = [];
      for (let i = start + lane; i < stop + stride; i += stride) train.push(strong[i]);
      const phase = workerMedian(train.map((hit, i) => hit.time - i * period));
      const level = workerMedian(train.map((hit) => hit.weight * (hit.band === 0 ? 1.1 : 1)));
      const spread = workerMedian(
        train.map((hit) => Math.abs(periodicDistance(hit.time - phase, period))),
      );
      lanes.push({ phase, level, spread });
    }
    const best = lanes.length === 2 && lanes[1].level > lanes[0].level * 1.24 ? lanes[1] : lanes[0];
    if (best.spread > 0.014) continue;
    return { bpm, period, phase: best.phase, coherence: regular.length / gaps.length };
  }
  return null;
}
function refinePulse(events, guess, fixed = false) {
  const choices = fixed
    ? []
    : Array.from({ length: 57 }, (_, i) => Math.round((guess + (i - 28) / 20) * 100) / 100);
  let best = { bpm: guess, ...tempoScore(events, guess) };
  for (const bpm of choices) {
    const evaluation = tempoScore(events, bpm);
    if (evaluation.score > best.score + 0.0001) best = { bpm, ...evaluation };
  }
  const integer = Math.round(best.bpm),
    integerFit = tempoScore(events, integer);
  if (!fixed && Math.abs(integer - best.bpm) <= 0.15 && best.score - integerFit.score < 0.018) {
    best = { bpm: integer, ...integerFit };
  }
  const period = 60 / best.bpm;
  let phase = best.phase,
    score = -Infinity;
  for (let i = 0; i < (best.subdivision || 1); i += 1) {
    const candidate = best.refine + (i * period) / best.subdivision;
    const hits = events.reduce(
      (total, hit) =>
        total +
        Math.exp(-0.5 * (periodicDistance(hit.time - candidate, period) / 0.027) ** 2) * hit.weight,
      0,
    );
    if (hits > score) {
      phase = candidate;
      score = hits;
    }
  }
  if (!Number.isFinite(phase)) phase = events[0]?.time ?? 0;
  const offsets = events
    .map((hit) => periodicDistance(hit.time - phase, period / 4))
    .filter((distance) => Math.abs(distance) <= Math.min(0.018, period * 0.0675));
  if (offsets.length >= 3) phase += workerMedian(offsets);
  return { bpm: best.bpm, phase, period, coherence: best.score };
}
// Dense subdivisions can dominate for whole phrases. Only compare consecutive
// octave-related windows; never fold a distinct tempo into the global average.
function stabilizeOctaves(track, attacks, start) {
  for (let i = 0; i < track.length; ) {
    let j = i;
    const votes = new Map();
    while (j < track.length) {
      const ratio = track[j] / track[i];
      const multiple = 2 ** Math.round(Math.log2(ratio));
      if (Math.abs(ratio / multiple - 1) > 0.006 || multiple < 0.5 || multiple > 2) break;
      votes.set(track[j], (votes.get(track[j]) ?? 0) + 1);
      j++;
    }
    if (votes.size > 1) {
      // Prefer the prevailing pulse over extremes, but keep an explicit
      // change between two clean, evenly accented click trains.
      const score = ([bpm, count]) => Math.sqrt(count) / (1 + Math.abs(Math.log2(bpm / 140)));
      const [pulse] = [...votes].sort((a, b) => score(b) - score(a))[0];
      for (let k = i; k < j; ) {
        let end = k + 1;
        while (end < j && track[end] === track[k]) end++;
        if (track[k] !== pulse && Math.abs(track[k] / pulse - 1) > 0.4) {
          const from = start + k * frameStep;
          const to = start + end * frameStep;
          const hits = attacks.filter((h) => h.time >= from && h.time < to && h.strength > 0.17);
          const step = 60 / track[k];
          const even = hits.filter(
            (h, n) =>
              n &&
              Math.abs(h.time - hits[n - 1].time - step) < 0.02 &&
              Math.abs(h.drum - hits[n - 1].drum) < 0.13 &&
              Math.abs(h.strength - hits[n - 1].strength) < 0.08,
          );
          if (hits.length < 8 || even.length < (hits.length - 1) * 0.85) track.fill(pulse, k, end);
        }
        k = end;
      }
    }
    i = j;
  }
  return track;
}
function tempoTrack(rows) {
  const count = beatBPMs.length,
    prior = beatBPMs.map((bpm) => -0.043 * Math.abs(Math.log2(bpm / 145)));
  const transition = new Float32Array(count * count);
  for (let i = 0; i < count; i += 1)
    for (let j = 0; j < count; j += 1) {
      if (i !== j)
        transition[i * count + j] = 0.4 + 0.25 * Math.abs(Math.log2(beatBPMs[i] / beatBPMs[j]));
    }
  let value = rows[0].map((score, i) => score + prior[i]);
  const parents = [];
  for (const row of rows.slice(1)) {
    const parent = new Uint16Array(count);
    const next = new Float64Array(count);
    for (let j = 0; j < count; j += 1) {
      let best = -Infinity;
      for (let i = 0; i < count; i += 1) {
        const path = value[i] - transition[i * count + j];
        if (path > best) {
          best = path;
          parent[j] = i;
        }
      }
      next[j] = best + row[j] + prior[j];
    }
    parents.push(parent);
    value = next;
  }
  const path = [value.indexOf(Math.max(...value))];
  for (const parent of parents.reverse()) path.push(parent[path.at(-1)]);
  return path.reverse().map((index) => beatBPMs[index]);
}
function gridVotes(attacks, start, end, phase, period) {
  let votes = 0;
  for (const hit of attacks) {
    if (hit.time < start || hit.time >= end) continue;
    const time = hit.time - phase;
    // At 3:2 tempo changes the previous pulse train also lands on the new
    // half-beat grid. Reward whole pulses to locate the actual boundary.
    const beat = periodicDistance(time, period),
      half = periodicDistance(time, period / 2);
    const quarter = periodicDistance(time, period / 4);
    votes +=
      hit.strength *
      (0.29 * Math.exp(-0.5 * (beat / 0.022) ** 2) +
        0.44 * Math.exp(-0.5 * (half / 0.021) ** 2) +
        0.27 * Math.exp(-0.5 * (quarter / 0.012) ** 2));
  }
  return votes;
}
// An isolated early syllable is often a pickup. Compare the possible
// downbeats across up to eight bars of the opening tempo.
function locateDownbeat(attacks, first, opening, meter) {
  const { period, phase } = opening;
  const origin = Math.max(0, phase + Math.ceil((first - 0.027 - phase) / period) * period);
  const quarters = meter ? (meter.numerator * 4) / meter.denominator : 4;
  if (!Number.isInteger(quarters) || quarters < 2 || quarters > 12)
    return { zero: origin, review: true };
  const beats = new Array(quarters * 8).fill(0);
  const residuals = [];
  for (const hit of attacks) {
    const n = Math.round((hit.time - origin) / period);
    if (hit.time >= opening.end || n >= beats.length) break;
    const delta = hit.time - (origin + n * period);
    if (n < 0 || Math.abs(delta) > Math.min(0.04, period * 0.16)) continue;
    const accent = hit.strength * (0.25 + hit.drum) * Math.sqrt(hit.level);
    beats[n] = Math.max(beats[n], accent);
    if (hit.drum > 0.6 && hit.band === 0 && Math.abs(delta) < 0.018) residuals.push(delta);
  }
  // Repeated kick starts give a cleaner phase than mixed subdivisions.
  const correction = residuals.length >= 5 ? workerMedian(residuals) : 0;
  const scores = beats
    .slice(0, quarters)
    .map((initial, index) => {
      let sum = 0;
      for (let i = index + quarters; i < beats.length; i += quarters) sum += beats[i];
      return { index, value: initial + sum / 4 };
    })
    .sort((a, b) => b.value - a.value);
  const review = scores[0].value < 0.015 || scores[0].value <= scores[1].value * 1.16;
  const rotation = review ? 0 : scores[0].index;
  let zero = origin + correction + rotation * period;
  // Keep room for the pickup when the preceding bar fits in the audio.
  if (rotation && zero >= quarters * period - 0.01) zero -= quarters * period;
  return { zero: Math.max(0, zero), review };
}
function detectTempo(attacks, duration, fixedBpm, openingMeter) {
  attacks = attacks.filter((hit) => !hit.decay);
  if (attacks.length < 6) return null;
  const clear = attacks.filter((hit) => hit.strength > 0.17);
  const first = clear[0]?.time ?? attacks[0].time,
    last = clear.at(-1)?.time ?? attacks.at(-1).time;
  const end = Math.min(duration, last + 0.5),
    centers = [],
    rows = [];
  if (last - first < 1.3) return null;
  // Batch exact window winners for optional replay, including those between
  // screen updates. These never enter the fitted tempo path.
  const windows = [];
  for (let center = first + frameStep / 2; center < end; center += frameStep) {
    centers.push(center);
    const events = analysisWindow(attacks, center - windowSeconds / 2, center + windowSeconds / 2);
    const candidates = fixedBpm ? [fixedBpm] : beatBPMs;
    rows.push(candidates.map((bpm) => tempoScore(events, bpm).score));
    const scores = rows.at(-1),
      best = Math.max(...scores);
    const candidate = best >= 0.2 ? candidates[scores.indexOf(best)] : null;
    const pulse = {
      count: rows.length,
      candidate,
      phase: candidate ? tempoScore(events, candidate).phase : null,
      span: windowSeconds,
      seconds: center,
      fraction: Math.min(1, (center + frameStep / 2 - first) / (end - first)),
    };
    windows.push(pulse);
    if (due('tempo') || center + frameStep >= end) {
      sendProgress('tempo', pulse.fraction, center, { ...pulse, trace: windows.splice(0) });
    }
  }
  sendProgress('grid', 0, null, { count: 0 });
  const track = fixedBpm
      ? rows.map(() => fixedBpm)
      : stabilizeOctaves(tempoTrack(rows), attacks, first),
    regions = [],
    stops = [];
  for (let i = 0; i < track.length; ) {
    let j = i + 1;
    while (j < track.length && track[j] === track[i]) j += 1;
    const start = i === 0 ? first : centers[i] - frameStep / 2;
    const stop = j === track.length ? end : centers[j] - frameStep / 2;
    const margin = Math.min(1.25, (stop - start) / 4);
    // A short final window can lose a whole pulse to rounding. Include a
    // little context only to test for a continuation at the preceding rate.
    const previous = regions.at(-1);
    const nearby =
      previous && stop - start < 8 * previous.period
        ? stableRhythmPulse(
            analysisWindow(attacks, start - 5 * previous.period, stop),
            previous.bpm,
          )
        : null;
    const fit = fixedBpm
      ? refinePulse(analysisWindow(attacks, start, stop), fixedBpm, true)
      : stableRhythmPulse(analysisWindow(attacks, start, stop), track[i]) ||
        (nearby?.coherence >= 0.97 && Math.abs(nearby.bpm - previous.bpm) < 0.08 && nearby) ||
        refinePulse(analysisWindow(attacks, start + margin, stop - margin), track[i]);
    regions.push({ start, end: stop, ...fit });
    i = j;
    stops.push({ fraction: (0.75 * j) / track.length, seconds: stop, count: regions.length });
    if (due('grid') || j === track.length) {
      sendProgress('grid', (0.75 * j) / track.length, stop, {
        count: regions.length,
        trace: stops.splice(0),
      });
    }
  }
  if (!regions.some((fit) => fit.coherence >= 0.2)) return null;
  const opening = regions[0];
  const { zero, review: downbeatReview } = locateDownbeat(attacks, first, opening, openingMeter);
  const events = [{ tick: 0, bpm: opening.bpm, review: opening.coherence < 0.3 }];
  let tick = 0,
    phase = zero,
    previous = opening;
  for (const [index, region] of regions.entries()) {
    if (index === 0 || Math.abs(region.bpm - previous.bpm) < Math.max(0.62, previous.bpm * 0.006))
      continue;
    if (index === regions.length - 1 && region.end - region.start < 2.6) break;
    const guess = region.start,
      beat = Math.round((guess - phase) / previous.period);
    const reach = Math.ceil(1.95 / previous.period);
    const left = Math.max(regions[index - 1].start, guess - 3);
    const right = Math.min(region.end, guess + 3);
    let bestScore = -Infinity,
      count = Math.max(1, beat);
    for (let n = Math.max(1, beat - reach); n <= beat + reach; n += 1) {
      const seconds = phase + n * previous.period;
      if (seconds < left || seconds >= right) continue;
      const cost =
        gridVotes(attacks, left, seconds, phase, previous.period) +
        gridVotes(attacks, seconds, right, seconds, region.period) -
        1.65 * Math.abs(periodicDistance(seconds - region.phase, region.period)) -
        0.12 * Math.abs(seconds - guess);
      if (cost > bestScore) {
        bestScore = cost;
        count = n;
      }
    }
    const nextTime = phase + count * previous.period;
    if (nextTime >= region.end) continue;
    tick += count * 480;
    events.push({
      tick,
      bpm: region.bpm,
      review:
        region.coherence < 0.32 ||
        Math.abs(periodicDistance(nextTime - region.phase, region.period)) > 0.027 ||
        region.end - region.start < 4,
    });
    previous = region;
    phase = nextTime;
    if (due('grid'))
      sendProgress('grid', 0.75 + (0.25 * (index + 1)) / regions.length, null, {
        count: events.length,
      });
  }
  sendProgress('grid', 1, null, { count: events.length });
  return { events, offset: -1000 * zero, downbeatReview };
}

// The chart is sent as ordered tick/time pairs only. Use a sliding lower
// bound instead of rescanning the track for each simultaneous note group.
function localCalibration(attacks, { points, offset, ppq }, report = sendProgress) {
  const search = 120;
  if (!points.length) return null;
  const checked = [],
    offsets = [];
  let left = 0;
  const votes = new Float64Array(2 * search + 1),
    options = [];
  for (let n = 0; n < points.length; n += 1) {
    const [tick, seconds] = points[n];
    if ((n & 15) === 0) {
      checked.push({ fraction: n / points.length, seconds, count: n, total: points.length });
      if (due('match'))
        report('match', n / points.length, seconds, {
          count: n,
          total: points.length,
          trace: checked.splice(0),
        });
    }
    while (left < attacks.length && attacks[left].time < seconds - search / 1000) left++;
    const hits = [];
    for (let i = left; i < attacks.length && attacks[i].time <= seconds + search / 1000; i++) {
      if (attacks[i].strength >= 0.14) hits.push(attacks[i]);
    }
    if (!hits.length) continue;
    options.push({ tick, hits, seconds });
    const local = new Float32Array(votes.length);
    for (const hit of hits) {
      const delta = (seconds - hit.time) * 1000;
      for (
        let d = Math.max(-search, Math.floor(delta - 16));
        d <= Math.min(search, Math.ceil(delta + 16));
        d += 1
      ) {
        const strength = (0.6 + hit.strength) * Math.exp(-0.5 * ((d - delta) / 6) ** 2);
        local[d + search] = Math.max(local[d + search], strength);
      }
    }
    const factor = tick % ppq === 0 ? 1.25 : 1;
    for (let i = 0; i < local.length; i += 1) votes[i] += local[i] * factor;
  }
  checked.push({
    fraction: 1,
    seconds: points.at(-1)[1],
    count: points.length,
    total: points.length,
  });
  report('match', 1, points.at(-1)[1], {
    count: points.length,
    total: points.length,
    trace: checked,
  });
  if (!options.length) return null;
  report('offset', 0, null, { count: 0 });
  const weighted = votes.map((score, i) => score * (1 - (0.12 * Math.abs(i - search)) / search));
  const best = weighted.indexOf(Math.max(...weighted)) - search;
  const core = [];
  for (const [i, row] of options.entries()) {
    if ((i & 15) === 0) {
      offsets.push({ fraction: i / options.length, seconds: row.seconds, count: core.length });
      if (due('offset'))
        report('offset', i / options.length, row.seconds, {
          count: core.length,
          trace: offsets.splice(0),
        });
    }
    const target = row.seconds - best / 1000;
    const closest = row.hits.reduce((a, b) =>
      Math.abs(a.time - target) <= Math.abs(b.time - target) ? a : b,
    );
    if (Math.abs(closest.time - target) <= 0.014)
      core.push({ tick: row.tick, delta: (row.seconds - closest.time) * 1000, time: closest.time });
  }
  offsets.push({ fraction: 1, seconds: options.at(-1).seconds, count: core.length });
  report('offset', 1, null, { count: core.length, trace: offsets });
  const strongestAlternate = Math.max(
    0,
    ...weighted.filter((_, i) => Math.abs(i - search - best) > 22),
  );
  if (
    core.length < Math.max(4, points.length * 0.19) ||
    (Math.abs(best) > 12 && strongestAlternate > weighted[best + search] * 0.94) ||
    Math.abs(best) >= search - 3
  )
    return null;
  const span = points.at(-1)[1] - points[0][1];
  if (points.length >= 24 && core.at(-1).time - core[0].time < span * 0.55) return null;
  const correction = workerMedian(core.map((row) => row.delta));
  const quartile = Math.max(1, Math.floor(core.length / 4));
  if (
    points.length >= 24 &&
    Math.abs(
      workerMedian(core.slice(0, quartile).map((row) => row.delta)) -
        workerMedian(core.slice(-quartile).map((row) => row.delta)),
    ) > 12
  )
    return null;
  return {
    source: 'chart_attacks',
    matched: core.length,
    tested: points.length,
    median_abs_ms: workerMedian(core.map((row) => Math.abs(row.delta - correction))),
    offset: offset + correction,
    voted_ms: best,
    // Preserve the actual winning tick/onset pairs. Do not rematch the
    // nearest transient against a different grid when replaying a run.
    pairs: core.map((row) => [row.tick, row.time, row.delta]),
  };
}
// Standalone Maker scores omit the audio offset. A narrow ±120 ms vote can
// accidentally lock to a different measure of a repetitive song. Compare
// only plausible lead-in hypotheses; never replace an explicit manual anchor.
function calibrateReference(attacks, ref, duration) {
  const points = ref.points;
  if (!points.length || !attacks.length) return null;
  const attack = attacks.find((m) => m.strength >= 0.17) || attacks[0];
  const opening = points[0][1],
    ending = points.at(-1)[1];
  const initialDelta = opening - attack.time;
  const early = opening < ref.leading - 0.4,
    late = ending > duration + 0.4;
  if (ref.manual || points.length < 12 || (Math.abs(initialDelta) < 1.3 && !early && !late))
    return localCalibration(attacks, ref);
  const shifts = [0];
  const add = (sec) => {
    if (
      Math.abs(sec) > 0.118 &&
      Math.abs(sec) < 30 &&
      !shifts.some((v) => Math.abs(v - sec) < 0.05)
    )
      shifts.push(sec);
  };
  if (ref.unknown || early || late || Math.abs(Math.abs(initialDelta) - 9) < 0.6) {
    add(initialDelta);
    if (Math.abs(initialDelta) > 7 && Math.abs(initialDelta) < 12) add(Math.sign(initialDelta) * 9);
  }
  if (shifts.length === 1) return localCalibration(attacks, ref);
  const shifted = (delta) =>
    delta
      ? {
          ...ref,
          offset: ref.offset + delta * 1000,
          points: points.map(([tick, seconds]) => [tick, seconds - delta]),
        }
      : ref;
  let bestScore = -Infinity,
    winner = 0;
  for (const delta of shifts) {
    const trial = localCalibration(attacks, shifted(delta), () => {});
    if (!trial) continue;
    const correction = (trial.offset - ref.offset) / 1000;
    const miss = Math.max(
      0,
      ref.leading - opening + correction - 0.1,
      ending - correction - duration - 0.1,
    );
    // A new coarse offset needs clear evidence over a plausible existing fit.
    const coverage = trial.matched / trial.tested;
    const score =
      coverage / (1 + 0.012 * trial.median_abs_ms) -
      Math.min(0.35, miss * 0.11) +
      (!delta && !early && !late ? Math.max(0.045, coverage * 0.13) : 0);
    if (score > bestScore) {
      bestScore = score;
      winner = delta;
    }
  }
  const selected = shifted(winner);
  if (winner)
    sendProgress('match', 0, selected.points[0][1], {
      count: 0,
      total: points.length,
      coarse: winner * 1000,
    });
  const result = localCalibration(attacks, selected);
  if (result && winner) result.lead_correction_ms = winner * 1000;
  if (result) {
    const correction = (result.offset - ref.offset) / 1000;
    if (ending - correction > duration + 0.5 || opening - correction < ref.leading - 0.5)
      return null;
  }
  return result;
}
self.onmessage = ({ data }) => {
  try {
    const { channels, sampleRate, duration, reference, fixedBpm, openingMeter } = data;
    const attacks = detectAttacks(channels, sampleRate);
    if (data.onsetsOnly) {
      self.postMessage({ attacks });
      return;
    }
    const tempo = reference ? null : detectTempo(attacks, duration, fixedBpm, openingMeter);
    const fit = reference ? calibrateReference(attacks, reference, duration) : null;
    self.postMessage({ attacks, tempo, fit });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};
