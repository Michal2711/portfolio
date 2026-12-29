/** The heat scale used by every visualization, from little to a lot. */
type Rgb = readonly [number, number, number];

const STOPS: Rgb[] = [
  [27, 12, 65], [74, 12, 107], [120, 28, 109], [165, 44, 96], [207, 68, 70],
  [237, 105, 37], [251, 155, 6], [247, 209, 61], [252, 255, 164],
];
const STEPS = 64;

export function heat(value: number): Rgb {
  const place = Math.min(Math.max(value, 0), 1) * (STOPS.length - 1);
  const index = Math.min(Math.floor(place), STOPS.length - 2);
  const share = place - index;
  const [low, high] = [STOPS[index], STOPS[index + 1]];
  return [0, 1, 2].map((i) => Math.round(low[i] + (high[i] - low[i]) * share)) as unknown as Rgb;
}

const shades = (light: number): string[] =>
  Array.from({ length: STEPS + 1 }, (_, i) => `rgb(${heat(i / STEPS).map((c) => Math.round(c * light)).join(' ')})`);

const TOP = shades(1);
const LEFT = shades(0.6);
const RIGHT = shades(0.4);

/** Colors of the top, left and right side of a block. */
export type Faces = readonly [string, string, string];

export function heatFaces(value: number): Faces {
  const index = Math.round(Math.min(Math.max(value, 0), 1) * STEPS);
  return [TOP[index], LEFT[index], RIGHT[index]];
}

export const GOLD = '#f7d13d';
export const VIOLET = '#c9a2ff';
export const TEXT = '#f7f3ec';
export const SOFT = '#d3ccd6';
