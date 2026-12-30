/** From the picture painted by the network to sound. The settings match src/features/logmel.py. */
import { Fft } from './fft';

export const RATE = 16000;
export const MELS = 256;
export const FRAMES = 128;
export const SECONDS = 4;
const SIZE = 2048;
const HOP = 512;
const BINS = SIZE / 2 + 1;
/** The last two columns of the picture are padding. */
const USED = 126;
const [DB_MIN, DB_MAX] = [-50, 40];
const MEL_STEPS = 24;
const PHASE_STEPS = 10;
const MOMENTUM = 0.99;

const LINEAR_HZ = 200 / 3;
const LOG_START = 1000;
const LOG_STEP = Math.log(6.4) / 27;
const toMel = (hz: number): number =>
  hz < LOG_START ? hz / LINEAR_HZ : LOG_START / LINEAR_HZ + Math.log(hz / LOG_START) / LOG_STEP;
const toHz = (mel: number): number =>
  mel < LOG_START / LINEAR_HZ ? mel * LINEAR_HZ : LOG_START * Math.exp((mel - LOG_START / LINEAR_HZ) * LOG_STEP);

interface Band {
  start: number;
  weights: number[];
}

/** The mel filters of librosa: which frequencies belong to each row of the picture. */
export const melBands: readonly Band[] = Array.from({ length: MELS }, (_, row) => {
  const [low, middle, high] = [0, 1, 2].map((i) => toHz((toMel(RATE / 2) * (row + i)) / (MELS + 1)));
  const start = Math.ceil((low * SIZE) / RATE);
  const weights: number[] = [];
  for (let bin = start; bin < BINS && (bin * RATE) / SIZE < high; bin++) {
    const hz = (bin * RATE) / SIZE;
    weights.push((Math.min((hz - low) / (middle - low), (high - hz) / (high - middle)) * 2) / (high - low));
  }
  return { start, weights };
});

/** Finds frequencies that give the same mel rows (Richardson-Lucy, so never negative). */
function unmel(mel: Float64Array): Float64Array {
  const power = new Float64Array(BINS).fill(1e-6);
  const total = new Float64Array(BINS);
  for (const { start, weights } of melBands) weights.forEach((weight, i) => (total[start + i] += weight));
  const share = new Float64Array(BINS);
  for (let step = 0; step < MEL_STEPS; step++) {
    share.fill(0);
    melBands.forEach(({ start, weights }, row) => {
      let sum = 1e-12;
      for (let i = 0; i < weights.length; i++) sum += weights[i] * power[start + i];
      const ratio = mel[row] / sum;
      for (let i = 0; i < weights.length; i++) share[start + i] += weights[i] * ratio;
    });
    for (let bin = 0; bin < BINS; bin++) power[bin] = total[bin] ? (power[bin] * share[bin]) / total[bin] : 0;
  }
  return power;
}

/**
 * The picture has no phase. For a steady note it can be guessed: every peak is a sine
 * wave, and its frequency says how far the phase moves between two columns.
 */
function guessPhases(magnitudes: Float64Array[]): Float64Array[] {
  let last = new Float64Array(BINS);
  return magnitudes.map((magnitude) => {
    const phases = new Float64Array(BINS);
    let from = 0;
    for (let bin = 1; bin < BINS - 1; bin++) {
      if (!(magnitude[bin] > magnitude[bin - 1] && magnitude[bin] >= magnitude[bin + 1])) continue;
      const [a, b, c] = [-1, 0, 1].map((i) => Math.log(magnitude[bin + i] + 1e-9));
      const offset = a - 2 * b + c ? (0.5 * (a - c)) / (a - 2 * b + c) : 0;
      const phase = last[bin] + (2 * Math.PI * HOP * (bin + offset)) / SIZE;
      let to = bin;
      while (to < BINS - 1 && magnitude[to + 1] <= magnitude[to]) to++;
      // A peak of a Hann window alternates its sign from one bin to the next.
      for (let i = from; i <= to; i++) phases[i] = phase + Math.PI * (i - bin);
      from = to + 1;
    }
    last = phases;
    return phases;
  });
}

const fft = new Fft(SIZE);
const hann = Float64Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));

/** Columns of a spectrogram, one after another. */
interface Spectrum {
  re: Float64Array;
  im: Float64Array;
}

const real = new Float64Array(SIZE);
const imaginary = new Float64Array(SIZE);

function toWave({ re, im }: Spectrum, frames: number): Float64Array {
  const wave = new Float64Array(HOP * (frames - 1) + SIZE);
  const weight = new Float64Array(wave.length);
  for (let frame = 0; frame < frames; frame++) {
    const from = frame * BINS;
    for (let bin = 0; bin < BINS; bin++) {
      real[bin] = re[from + bin];
      imaginary[bin] = im[from + bin];
    }
    for (let bin = 1; bin < BINS - 1; bin++) {
      real[SIZE - bin] = real[bin];
      imaginary[SIZE - bin] = -imaginary[bin];
    }
    fft.inverse(real, imaginary);
    for (let n = 0; n < SIZE; n++) {
      wave[frame * HOP + n] += real[n] * hann[n];
      weight[frame * HOP + n] += hann[n] * hann[n];
    }
  }
  for (let n = 0; n < wave.length; n++) wave[n] = weight[n] > 1e-3 ? wave[n] / weight[n] : 0;
  return wave;
}

function toSpectrum(wave: Float64Array, frames: number): Spectrum {
  const re = new Float64Array(frames * BINS);
  const im = new Float64Array(frames * BINS);
  for (let frame = 0; frame < frames; frame++) {
    for (let n = 0; n < SIZE; n++) real[n] = wave[frame * HOP + n] * hann[n];
    imaginary.fill(0);
    fft.forward(real, imaginary);
    re.set(real.subarray(0, BINS), frame * BINS);
    im.set(imaginary.subarray(0, BINS), frame * BINS);
  }
  return { re, im };
}

/** Power mel spectrogram, one array per column. The picture has values from -1 to 1. */
export function melColumns(picture: ArrayLike<number>): Float64Array[] {
  return Array.from({ length: USED }, (_, frame) =>
    Float64Array.from({ length: MELS }, (_, row) => {
      const value = (Math.min(1, Math.max(-1, picture[row * FRAMES + frame])) + 1) / 2;
      return value > 0 ? 10 ** ((value * (DB_MAX - DB_MIN) + DB_MIN) / 10) : 0;
    }));
}

/** Griffin-Lim with momentum, from a good first guess instead of a random one. */
export function pictureToSound(picture: ArrayLike<number>, steps = PHASE_STEPS): Float32Array<ArrayBuffer> {
  const columns = melColumns(picture).map((mel) => unmel(mel).map(Math.sqrt));
  const phases = guessPhases(columns);
  const magnitude = new Float64Array(USED * BINS);
  columns.forEach((column, frame) => magnitude.set(column, frame * BINS));
  const now: Spectrum = { re: new Float64Array(magnitude.length), im: new Float64Array(magnitude.length) };
  phases.forEach((column, frame) => column.forEach((phase, bin) => {
    const i = frame * BINS + bin;
    now.re[i] = magnitude[i] * Math.cos(phase);
    now.im[i] = magnitude[i] * Math.sin(phase);
  }));

  let last: Spectrum = { re: now.re.slice(), im: now.im.slice() };
  for (let step = 0; step < steps; step++) {
    const next = toSpectrum(toWave(now, USED), USED);
    for (let i = 0; i < magnitude.length; i++) {
      const re = next.re[i] + MOMENTUM * (next.re[i] - last.re[i]);
      const im = next.im[i] + MOMENTUM * (next.im[i] - last.im[i]);
      const scale = magnitude[i] / (Math.sqrt(re * re + im * im) + 1e-12);
      now.re[i] = re * scale;
      now.im[i] = im * scale;
    }
    last = next;
  }
  const wave = toWave(now, USED).slice(SIZE / 2, SIZE / 2 + RATE * SECONDS);
  let peak = 1e-6;
  for (const value of wave) peak = Math.max(peak, Math.abs(value));
  // Quiet pictures stay quiet, so that an empty one is not turned into loud noise.
  return Float32Array.from(wave, (value) => (value / Math.max(peak, 0.05)) * 0.85);
}

/** The row of the picture with this frequency, with a fraction. */
export const melRow = (hz: number): number =>
  Math.min(MELS - 1, Math.max(0, (toMel(hz) / toMel(RATE / 2)) * (MELS + 1) - 1));
