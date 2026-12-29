/** Results of the experiments from the thesis: 50 songs, two detectors. */
import { decimal } from '../../lib/format';
import data from './data.json';

export type Band = readonly [low: number, high: number];
type Maybe = number | null;

export const SOURCES = ['Człowiek', 'ElevenLabs', 'Suno', 'Suno Pro', 'Udio'] as const;
export const SONGS_PER_SOURCE = 10;
export const titles: readonly string[] = data.titles;
export const durations: readonly number[] = data.durations;
export const SONGS = titles.length;

/** In the order used by the pictures, the envelopes and the audio files. */
export const STEMS = [
  { name: 'Wokal', without: 'wokalu', removed: 'wokal' },
  { name: 'Podkład', without: 'podkładu', removed: 'podkład' },
  { name: 'Perkusja', without: 'perkusji', removed: 'perkusję' },
  { name: 'Bas', without: 'basu', removed: 'bas' },
] as const;

export interface Detector {
  name: string;
  note: string;
  /** Highest frequency in the pictures. */
  top: number;
  bands: readonly Band[];
}
export const SONICS = 0;
export const ARTIFACTNET = 1;
export const DETECTORS: readonly Detector[] = [
  {
    name: 'SONICS',
    note: 'Słucha całej piosenki do 8 kHz. Trafia w 27 z 50 nagrań.',
    top: 8000,
    bands: [[20, 250], [250, 800], [800, 2000], [2000, 4000], [4000, 6000], [6000, 8000]],
  },
  {
    name: 'ArtifactNet',
    note: 'Słucha tego, co zostaje po oddzieleniu instrumentów. Trafia w 43 z 49 nagrań.',
    top: 22050,
    bands: [
      [20, 250], [250, 800], [800, 2000], [2000, 4000], [4000, 6000], [6000, 8000],
      [8000, 11000], [11000, 16000], [16000, 22000],
    ],
  },
];

/** Changes of the file; `index` is the place in `data.variants`, where 0 is the original. */
export const VARIANTS = [
  { name: 'MP3', index: 2, action: 'Zapis do MP3' },
  { name: 'pogłos', index: 3, action: 'Dodany pogłos' },
  { name: 'szum', index: 4, action: 'Dodany cichy szum' },
  { name: '22 kHz', index: 5, action: 'Próbkowanie 22 kHz i z powrotem' },
] as const;

/** Occlusion hides one band in one window at a time. */
export const WINDOW_SECONDS = 4.096;
export const WINDOW_BANDS: readonly Band[] = [
  [20, 100], [100, 175], [175, 250], [250, 500], [500, 800],
  [800, 2000], [2000, 3000], [3000, 4000], [4000, 6000], [6000, 8000],
];

export function decodeBytes(text: string): Uint8Array {
  return Uint8Array.from(atob(text), (character) => character.charCodeAt(0));
}

/** Effects of the windows of each song, one row of `WINDOW_BANDS` per window. */
const windows: readonly number[][] = (() => {
  const view = new DataView(decodeBytes(data.windows).buffer);
  let offset = 0;
  return data.windowCounts.map((count) =>
    Array.from({ length: count * WINDOW_BANDS.length }, () => {
      const value = view.getInt16(offset, true);
      offset += 2;
      return value === -32768 ? 0 : value / 10000; // the lowest value marks a failed measurement
    }));
})();

const scores: readonly Maybe[][] = data.scores;
const bandEffects: readonly Maybe[][][] = data.bands;
const variants: readonly Maybe[][][] = data.variants;

export const isAi = (score: number): boolean => score >= 0.5;
export const sourceOf = (song: number): number => Math.floor(song / SONGS_PER_SOURCE);
export const isMeasured = (detector: number, song: number): boolean => scores[detector][song] !== null;
export const scoreOf = (detector: number, song: number): number => scores[detector][song] ?? 0;
export const windowCount = (song: number): number => data.windowCounts[song];

const clamp = (value: number): number => Math.min(1, Math.max(0, value));

/** What to take away from a song: an instrument, a window or a frequency band. */
export type Evidence =
  | { kind: 'stem'; index: number }
  | { kind: 'window'; index: number }
  | { kind: 'band'; index: number };
export type EvidenceKind = Evidence['kind'];

function effects(detector: number, song: number, kind: EvidenceKind): readonly Maybe[] {
  if (kind === 'band') return bandEffects[detector][song];
  if (detector !== SONICS) return [];
  return kind === 'stem' ? data.stems.map((values) => values[song]) : windows[song];
}

/** How much the chance of AI falls without the evidence. Null when it was not measured. */
export function effectOf(detector: number, song: number, { kind, index }: Evidence): Maybe {
  return effects(detector, song, kind)[index] ?? null;
}

export const scoreWithout = (detector: number, song: number, evidence: Evidence): number =>
  clamp(scoreOf(detector, song) - (effectOf(detector, song, evidence) ?? 0));

/** Evidence that speaks for the detector's decision, the strongest first. */
export function ranking(detector: number, song: number, kind: EvidenceKind): number[] {
  const sign = isAi(scoreOf(detector, song)) ? 1 : -1;
  const values = effects(detector, song, kind);
  return [...values.keys()]
    .filter((index) => values[index] !== null)
    .sort((a, b) => sign * (values[b]! - values[a]!));
}

export const strongest = (detector: number, song: number, kind: EvidenceKind): Evidence =>
  ({ kind, index: ranking(detector, song, kind)[0] ?? 0 });

/** The same change made in every song. */
export type Change =
  | { kind: 'stem' | 'band' | 'variant'; index: number }
  | { kind: 'window' | 'strongest-band' };

/** Scores before and after a change, or null when one of them is missing. */
export function compare(detector: number, song: number, change: Change): readonly [number, number] | null {
  if (change.kind === 'variant') {
    const [before, after] = [variants[detector][0][song], variants[detector][VARIANTS[change.index].index][song]];
    return before === null || after === null ? null : [before, after];
  }
  if (!isMeasured(detector, song)) return null;
  const evidence = 'index' in change ? { kind: change.kind, index: change.index }
    : strongest(detector, song, change.kind === 'window' ? 'window' : 'band');
  if (effectOf(detector, song, evidence) === null) return null;
  return [scoreOf(detector, song), scoreWithout(detector, song, evidence)];
}

export interface Summary {
  measured: number;
  aiBefore: number;
  aiAfter: number;
  changed: number;
}

export function summarize(detector: number, change: Change): Summary {
  const pairs = titles.map((_, song) => compare(detector, song, change)).filter((pair) => pair !== null);
  return {
    measured: pairs.length,
    aiBefore: pairs.filter(([before]) => isAi(before)).length,
    aiAfter: pairs.filter(([, after]) => isAi(after)).length,
    changed: pairs.filter(([before, after]) => isAi(before) !== isAi(after)).length,
  };
}

/** Start of a window in seconds. The last one ends together with the song. */
export const windowStart = (song: number, index: number): number =>
  Math.max(0, Math.min(Math.floor(index / WINDOW_BANDS.length) * WINDOW_SECONDS, durations[song] - WINDOW_SECONDS));
export const windowBand = (index: number): Band => WINDOW_BANDS[index % WINDOW_BANDS.length];

export const percent = (value: number): string => `${Math.round(value * 100)}%`;
export const clock = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

const kilo = (value: number): string => decimal(value / 1000, value % 1000 ? 1 : 0);
export const bandName = ([low, high]: Band): string =>
  high >= 2000 ? `${kilo(low)}–${kilo(high)} kHz` : `${low}–${high} Hz`;
export const windowName = (song: number, index: number): string => {
  const start = windowStart(song, index);
  return `${clock(start)}–${clock(start + WINDOW_SECONDS)}, ${bandName(windowBand(index))}`;
};
