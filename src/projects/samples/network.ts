/** What the network was trained on, and how to ask it for a sound. */
import tuning from './tuning.json';

/** In the order of the labels from training, src/data/nsynth_cache.py. */
export const INSTRUMENTS = [
  'Bas', 'Blacha', 'Flet', 'Gitara', 'Klawisze', 'Dzwonki', 'Organy', 'Stroiki', 'Smyczki', 'Głos',
] as const;
/** The keys on the page. The network also knows lower ones, but they are rarely in tune. */
export const FIRST_KEY = 48;
export const LAST_KEY = 84;

const NOISE = 256;
const LOWEST = tuning.lowest;
const KEYS = tuning.inTune[0].length;
export const INPUT_SIZE = NOISE + INSTRUMENTS.length + KEYS;

export interface Voice {
  instrument: number;
  /** The second instrument, and its share from 0 to 1. */
  other: number;
  mix: number;
  /** Every variant is different noise, so a different sound of the same instrument. */
  variant: number;
}

const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'H'];
export const keyName = (key: number): string => `${NAMES[key % 12]}${Math.floor(key / 12) - 1}`;
export const isBlack = (key: number): boolean => [1, 3, 6, 8, 10].includes(key % 12);

export function isInTune({ instrument, other, mix }: Voice, key: number): boolean {
  const good = (index: number): boolean => tuning.inTune[index][key - LOWEST] === '1';
  return (mix === 1 || good(instrument)) && (mix === 0 || good(other));
}

/** Normally distributed noise that is always the same for the same seed. */
function noise(seed: number): Float32Array {
  let state = (seed + 1) * 0x9e3779b9;
  const random = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 2 ** 32;
  };
  return Float32Array.from({ length: NOISE }, () =>
    Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random()));
}

export function networkInput({ instrument, other, mix, variant }: Voice, key: number): Float32Array {
  const input = new Float32Array(INPUT_SIZE);
  input.set(noise(variant));
  input[NOISE + instrument] += 1 - mix;
  input[NOISE + other] += mix;
  input[NOISE + INSTRUMENTS.length + key - LOWEST] = 1;
  return input;
}
