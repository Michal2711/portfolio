/** Ready pictures from the network and the old recordings, and how to draw them as blocks. */
import { heatFaces } from '../../lib/colors';
import { type Ctx, polygon } from '../../lib/iso';

export interface Picture {
  bands: number;
  frames: number;
  /** From 0 to 1, row by row, the lowest band first. */
  values: Float32Array;
}
export interface Sheet {
  width: number;
  height: number;
  values: Float32Array;
}

/** Reads a gray image as numbers from 0 to 1. */
export async function loadSheet(url: string): Promise<Sheet> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement('canvas');
  const { width, height } = Object.assign(canvas, { width: image.width, height: image.height });
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, width, height);
  return { width, height, values: Float32Array.from({ length: width * height }, (_, i) => data[i * 4] / 255) };
}

export function cut(sheet: Sheet, left: number, top: number, bands: number, frames: number): Picture {
  const values = new Float32Array(bands * frames);
  for (let band = 0; band < bands; band++) {
    const start = (top + band) * sheet.width + left;
    values.set(sheet.values.subarray(start, start + frames), band * frames);
  }
  return { bands, frames, values };
}

/** The layers of the network, as `layers` in tools/samples_model.py puts them on the sheet. */
export const LAYERS = [
  { bands: 8, frames: 4, size: '8 × 4', about: 'zarys' },
  { bands: 16, frames: 8, size: '16 × 8', about: 'głośność w czasie' },
  { bands: 32, frames: 16, size: '32 × 16', about: 'główne tony' },
  { bands: 64, frames: 32, size: '64 × 32', about: 'alikwoty' },
  { bands: 64, frames: 64, size: '128 × 64', about: 'czyste linie' },
  { bands: 64, frames: 64, size: '256 × 128', about: 'gotowa próbka' },
] as const;
export const TILE = 64;

export function layersOf(sheet: Sheet, instrument: number): Picture[] {
  let left = 0;
  return LAYERS.map(({ bands, frames }) => {
    const picture = cut(sheet, left, instrument * TILE, bands, frames);
    left += frames;
    return picture;
  });
}

/** What the generator shows while a new layer comes in: `alpha` mixes the old picture with the new one. */
export function blend(old: Picture, next: Picture, alpha: number): Picture {
  const [bandStep, frameStep] = [next.bands / old.bands, next.frames / old.frames];
  const values = next.values.map((value, i) => {
    const band = Math.floor(Math.floor(i / next.frames) / bandStep);
    const frame = Math.floor((i % next.frames) / frameStep);
    return (1 - alpha) * old.values[band * old.frames + frame] + alpha * value;
  });
  return { ...next, values };
}

interface Plate {
  /** The middle of the plate and half the length of its two sides on the x axis. */
  x: number;
  y: number;
  time: number;
  pitch: number;
  /** Height of the loudest block. */
  rise: number;
  /** From 0 to 1, how bright the plate is. */
  light?: number;
  /** The moment that is heard now, from 0 to 1. */
  heard?: number | null;
}

/** A picture lying flat: time runs to the right and down, frequency to the left and down. */
export function drawPlate(c: Ctx, { bands, frames, values }: Picture, plate: Plate): void {
  const { x, y, time, pitch, rise, light = 1, heard = null } = plate;
  const place = (frame: number, band: number): [number, number] => {
    const [u, v] = [(2 * frame) / frames - 1, (2 * band) / bands - 1];
    return [x + u * time - v * pitch, y + (u * time + v * pitch) / 2];
  };
  const [back, left, front, right] = [place(0, 0), place(0, bands), place(frames, bands), place(frames, 0)];
  polygon(c, '#14111a', [...left, ...front, front[0], front[1] + 9, left[0], left[1] + 9]);
  polygon(c, '#0e0c12', [...front, ...right, right[0], right[1] + 9, front[0], front[1] + 9]);
  polygon(c, '#0b0910', [...back, ...right, ...front, ...left]);
  const gap = 0.04;
  for (let frame = 0; frame < frames; frame++) {
    const glow = heard === null ? 0 : Math.max(0, 1 - Math.abs(heard - (frame + 0.5) / frames) * 25);
    for (let band = 0; band < bands; band++) {
      const value = Math.max(0, values[band * frames + frame] - 0.12) / 0.88;
      const height = 1 + value ** 1.4 * rise + glow * value * rise * 0.2;
      const faces = heatFaces((0.05 + 0.95 * value) * light + glow * 0.3 * (value + 0.2));
      const [bx, by] = place(frame + gap, band + gap);
      const [rx, ry] = place(frame + 1 - gap, band + gap);
      const [fx, fy] = place(frame + 1 - gap, band + 1 - gap);
      const [lx, ly] = place(frame + gap, band + 1 - gap);
      if (height > 1.5) {
        polygon(c, faces[1], [lx, ly - height, fx, fy - height, fx, fy, lx, ly]);
        polygon(c, faces[2], [rx, ry - height, fx, fy - height, fx, fy, rx, ry]);
      }
      polygon(c, faces[0], [bx, by - height, rx, ry - height, fx, fy - height, lx, ly - height]);
    }
  }
}
