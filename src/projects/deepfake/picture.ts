/** Turns the stored spectrograms into pictures with the evidence marked in color. */
import data from './data.json';
import { pictureOf } from './media';
import {
  ARTIFACTNET, type Band, decodeBytes, DETECTORS, durations, type Evidence, SONGS_PER_SOURCE, STEMS,
  WINDOW_SECONDS, windowBand, windowStart,
} from './results';

export const WIDTH = 960;
export const HEIGHT = 240;
const STORED_WIDTH = 800;
const STORED_HEIGHT = 288;
const STORED_TOP = 22050;
const LOWEST = 20;
const ENVELOPE_POINTS = 480;
/** Turning a band down to 25% of the amplitude leaves 1/16 of the power. */
const BAND_REDUCTION = 1 - 1 / 16;

type Rgb = readonly [number, number, number];

const mel = (frequency: number): number => Math.log(1 + frequency / 700);

/** Position of a frequency in the picture, from 0 at the bottom to 1 at the top. */
export const heightOf = (frequency: number, top: number): number =>
  (mel(frequency) - mel(LOWEST)) / (mel(top) - mel(LOWEST));
export const frequencyAt = (height: number, top: number): number =>
  700 * (Math.exp(mel(LOWEST) + height * (mel(top) - mel(LOWEST))) - 1);

function ramp(stops: readonly Rgb[]): Rgb[] {
  return Array.from({ length: 256 }, (_, i) => {
    const place = (i / 255) * (stops.length - 1);
    const index = Math.min(stops.length - 2, Math.floor(place));
    return stops[index].map((low, c) => low + (stops[index + 1][c] - low) * (place - index)) as unknown as Rgb;
  });
}
const NEUTRAL = ramp([[13, 11, 18], [44, 30, 78], [104, 70, 156], [180, 146, 216], [246, 238, 250]]);
const LIKE_AI = ramp([[30, 13, 14], [120, 38, 20], [236, 104, 36], [255, 176, 92], [255, 238, 205]]);
const LIKE_HUMAN = ramp([[12, 20, 38], [24, 64, 118], [66, 146, 222], [138, 200, 246], [226, 244, 255]]);

export interface Sound {
  song: number;
  top: number;
  /** Power in every pixel, for each stem, or for the whole song when there is only one. */
  power: Float32Array[];
  /** Brings the brightness of a column back to the loudness of the song. */
  gain: Float32Array;
}

const envelopes = decodeBytes(data.envelopes);

function loudness(song: number, x: number): number {
  const point = Math.floor((x / WIDTH) * ENVELOPE_POINTS);
  return STEMS.reduce((sum, _, stem) =>
    sum + (envelopes[(song * STEMS.length + stem) * ENVELOPE_POINTS + point] / 255) ** 2, 0);
}

const bitmaps = new Map<string, Promise<ImageBitmap>>();

function loadBitmap(url: string): Promise<ImageBitmap> {
  let bitmap = bitmaps.get(url);
  if (!bitmap) {
    bitmap = fetch(url).then(async (response) => {
      if (!response.ok) throw new Error(`${response.status} ${url}`);
      return createImageBitmap(await response.blob());
    });
    bitmap.catch(() => bitmaps.delete(url));
    bitmaps.set(url, bitmap);
  }
  return bitmap;
}

export async function loadSound(detector: number, song: number): Promise<Sound> {
  const bitmap = await loadBitmap(pictureOf(detector, song));
  const { top } = DETECTORS[detector];
  const rows = detector === ARTIFACTNET ? [song % SONGS_PER_SOURCE] : STEMS.map((_, stem) => stem);
  const visible = STORED_HEIGHT * heightOf(top, STORED_TOP);
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  // The files keep decibels from -100 to 0, with the low frequencies in the first row.
  const linear = Float32Array.from({ length: 256 }, (_, v) => (v < 3 ? 0 : 10 ** ((v - 255) / 25.5)));
  const power = rows.map((row) => {
    context.drawImage(bitmap, 0, STORED_HEIGHT * row, STORED_WIDTH, visible, 0, 0, WIDTH, HEIGHT);
    const pixels = context.getImageData(0, 0, WIDTH, HEIGHT).data;
    return Float32Array.from({ length: WIDTH * HEIGHT }, (_, i) => linear[pixels[i * 4]]);
  });

  const columns = new Float32Array(WIDTH);
  let loudest = 0;
  for (let i = 0; i < WIDTH * HEIGHT; i++) {
    let total = 0;
    for (const stem of power) total += stem[i];
    columns[i % WIDTH] += total;
    loudest = Math.max(loudest, total);
  }
  for (const stem of power) for (let i = 0; i < stem.length; i++) stem[i] /= loudest;
  return { song, top, power, gain: columns.map((sum, x) => loudness(song, x) / (sum / loudest + 1e-9)) };
}

/** The part of the picture taken by the evidence, in shares of its size. Stems have no such part. */
export interface Region {
  left: number;
  right: number;
  low: number;
  high: number;
}
export function regionOf(song: number, top: number, bands: readonly Band[], { kind, index }: Evidence): Region | null {
  if (kind === 'stem') return null;
  const [low, high] = kind === 'band' ? bands[index] : windowBand(index);
  const heights = { low: heightOf(low, top), high: heightOf(high, top) };
  if (kind === 'band') return { left: 0, right: 1, ...heights };
  const start = windowStart(song, index);
  return { left: start / durations[song], right: Math.min(1, (start + WINDOW_SECONDS) / durations[song]), ...heights };
}

export interface Painting {
  canvas: HTMLCanvasElement;
  /** Power of the columns: all of it, and the part that belongs to the evidence. */
  total: Float32Array;
  marked: Float32Array;
}

/** `removal` goes from 0, evidence marked, to 1, evidence taken away. */
export function paint(
  target: HTMLCanvasElement | null, sound: Sound, evidence: Evidence, region: Region | null, soundsLikeAi: boolean, removal: number,
): Painting {
  const canvas = target ?? document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(WIDTH, HEIGHT);
  const total = new Float32Array(WIDTH);
  const marked = new Float32Array(WIDTH);
  const colors = soundsLikeAi ? LIKE_AI : LIKE_HUMAN;
  const reduction = removal * (evidence.kind === 'band' ? BAND_REDUCTION : 1);
  const tint = 1 - removal * (evidence.kind === 'band' ? 0.55 : 1);
  const [x0, x1] = region ? [Math.round(region.left * WIDTH), Math.round(region.right * WIDTH)] : [0, WIDTH];
  const y0 = region ? Math.round(region.low * HEIGHT) : 0;
  const y1 = region ? Math.max(y0 + 2, Math.round(region.high * HEIGHT)) : HEIGHT;

  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const i = y * WIDTH + x;
      let power = 0;
      for (const stem of sound.power) power += stem[i];
      let share = 0;
      if (region) share = x >= x0 && x < x1 && y >= y0 && y < y1 ? 1 : 0;
      else if (power > 1e-12) share = sound.power[evidence.index][i] / power;
      const left = power * (1 - reduction * share);
      const light = Math.min(1, Math.max(0, 1 + Math.log10(left * 3 + 1e-9) / 5.5));
      const level = Math.round(light ** 1.12 * 255);
      const weight = share * tint * (region ? 1 : Math.min(1, light * 5));
      const plain = NEUTRAL[level];
      const color = colors[Math.min(255, level + (weight > 0.5 ? 26 : 0))];
      const pixel = ((HEIGHT - 1 - y) * WIDTH + x) * 4;
      for (let c = 0; c < 3; c++) image.data[pixel + c] = plain[c] + (color[c] - plain[c]) * weight;
      image.data[pixel + 3] = 255;
      total[x] += left;
      marked[x] += power * share * (1 - reduction);
    }
  }
  context.putImageData(image, 0, 0);
  return { canvas, total, marked };
}
