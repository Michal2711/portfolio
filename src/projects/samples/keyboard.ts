/** Where every key lies. The light above the keys uses the same places. */
import { heat } from '../../lib/colors';
import { isBlack } from './network';
import { FRAMES, MELS, melRow } from './sound';

/** The picture reaches higher than the keyboard that can be played: there are the overtones. */
export const LEFT_KEY = 48;
export const RIGHT_KEY = 119;
const WHITE = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const whiteOf = (key: number): number => Math.floor(key / 12) * 7 + WHITE[key % 12];
const LEFT = whiteOf(LEFT_KEY);
export const WHITE_KEYS = whiteOf(RIGHT_KEY) - LEFT + 1;
export const BLACK_WIDTH = 0.62;

/** Middle of the key, from 0 to 1 over the whole keyboard. */
export const middleOf = (key: number): number => (whiteOf(key) - LEFT + (isBlack(key) ? 1 : 0.5)) / WHITE_KEYS;
export const frequencyOf = (key: number): number => 440 * 2 ** ((key - 69) / 12);

const COLUMNS = 1400;
const [DARKEST, BRIGHTEST] = [0.42, 0.95];

/** For each column of the light, the row of the picture that has its frequency. */
const rows: readonly number[] = (() => {
  let key = LEFT_KEY;
  return Array.from({ length: COLUMNS }, (_, x) => {
    const place = (x + 0.5) / COLUMNS;
    while (key < RIGHT_KEY && middleOf(key + 1) < place) key++;
    const share = (place - middleOf(key)) / (middleOf(key + 1) - middleOf(key));
    return melRow(frequencyOf(key + share));
  });
})();

/** Paints a sound so that every frequency stands above its key and time runs down. */
export function paint(picture: ArrayLike<number>): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = COLUMNS;
  canvas.height = FRAMES;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(COLUMNS, FRAMES);
  rows.forEach((row, x) => {
    const low = Math.min(MELS - 2, Math.floor(row));
    const share = Math.min(1, row - low);
    for (let y = 0; y < FRAMES; y++) {
      const value = picture[low * FRAMES + y] * (1 - share) + picture[(low + 1) * FRAMES + y] * share;
      const light = Math.min(1, Math.max(0, ((value + 1) / 2 - DARKEST) / (BRIGHTEST - DARKEST)));
      const [red, green, blue] = heat(light);
      const i = (y * COLUMNS + x) * 4;
      image.data[i] = red;
      image.data[i + 1] = green;
      image.data[i + 2] = blue;
      image.data[i + 3] = 255 * Math.min(1, light * 2.4);
    }
  });
  context.putImageData(image, 0, 0);
  return canvas;
}
