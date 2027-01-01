import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { frequencyOf, LEFT_KEY, middleOf, RIGHT_KEY } from '../src/projects/samples/keyboard';
import { arrange } from '../src/projects/samples/Growth';
import { blend, cut, LAYERS, layersOf, TILE } from '../src/projects/samples/pictures';
import { INPUT_SIZE, INSTRUMENTS, isInTune, networkInput } from '../src/projects/samples/network';
import results from '../src/projects/samples/results.json';
import { FRAMES, melBands, melRow, MELS, pictureToSound, RATE } from '../src/projects/samples/sound';
import tuning from '../src/projects/samples/tuning.json';
import fixtures from './mel.fixtures.json';

const strength = (sound: Float32Array, hz: number): number => {
  let [re, im] = [0, 0];
  for (let n = RATE; n < 2 * RATE; n++) {
    re += sound[n] * Math.cos((2 * Math.PI * hz * n) / RATE);
    im += sound[n] * Math.sin((2 * Math.PI * hz * n) / RATE);
  }
  return Math.hypot(re, im);
};

describe('sound', () => {
  it('has the mel filters of librosa', () => {
    for (const [row, { start, weights }] of Object.entries(fixtures)) {
      const band = melBands[Number(row)];
      const mine = band.weights.filter((weight) => weight > 1e-9);
      expect(band.start + band.weights.findIndex((weight) => weight > 1e-9)).toBe(start);
      expect(mine).toHaveLength(weights.length);
      mine.forEach((weight, i) => expect(weight).toBeCloseTo(weights[i], 5));
    }
  });

  it('turns a line in the picture into a tone with this frequency', () => {
    const row = Math.round(melRow(440));
    const picture = new Float32Array(MELS * FRAMES).fill(-1);
    picture.fill(0.8, row * FRAMES, row * FRAMES + 120);
    const sound = pictureToSound(picture);
    expect(sound).toHaveLength(4 * RATE);
    expect(sound.every(Number.isFinite)).toBe(true);
    const near = Math.max(...Array.from({ length: 21 }, (_, i) => strength(sound, 430 + i)));
    expect(near).toBeGreaterThan(20 * strength(sound, 600));
  });
});

describe('network', () => {
  it('mixes instruments and keeps the order of the labels', () => {
    const input = networkInput({ instrument: 3, other: 2, mix: 0.25, variant: 0 }, 60);
    expect(input).toHaveLength(INPUT_SIZE);
    expect(input[256 + 3]).toBeCloseTo(0.75);
    expect(input[256 + 2]).toBeCloseTo(0.25);
    expect(input[256 + 10 + 60 - 24]).toBe(1);
  });

  it('has a tuning for every instrument and most of the middle keys in tune', () => {
    expect(tuning.inTune).toHaveLength(INSTRUMENTS.length);
    INSTRUMENTS.forEach((_, instrument) => {
      const good = Array.from({ length: 13 }, (_, i) => isInTune({ instrument, other: 0, mix: 0, variant: 0 }, 60 + i));
      expect(good.filter(Boolean).length).toBeGreaterThan(8);
    });
  });

  it('has a model that fits the input', () => {
    const path = new URL('../src/projects/samples/model.onnx', import.meta.url);
    expect(existsSync(path)).toBe(true);
    expect(readFileSync(path).length).toBeGreaterThan(5e6);
    expect(results.generated_notes.instrument).toBeGreaterThan(results.chance.instrument);
  });
});

it('puts light above the keys, from low to high', () => {
  for (let key = LEFT_KEY; key < RIGHT_KEY; key++) {
    expect(middleOf(key + 1)).toBeGreaterThan(middleOf(key));
    expect(frequencyOf(key + 1)).toBeGreaterThan(frequencyOf(key));
  }
});

describe('pictures', () => {
  it('finds every layer of an instrument on the sheet', () => {
    const width = LAYERS.reduce((sum, { frames }) => sum + frames, 0);
    const values = Float32Array.from({ length: width * TILE * 2 }, (_, i) => i);
    const layers = layersOf({ width, height: TILE * 2, values }, 1);
    expect(layers.map(({ values: { length } }) => length)).toEqual(LAYERS.map(({ bands, frames }) => bands * frames));
    expect(layers[1].values[8]).toBe((TILE + 1) * width + 4);
  });

  it('goes from the old layer to the new one', () => {
    const sheet = { width: 2, height: 2, values: Float32Array.of(0, 0.25, 0.5, 1) };
    const [old, next] = [cut(sheet, 1, 1, 1, 1), cut(sheet, 0, 0, 2, 2)];
    expect([...blend(old, next, 0).values]).toEqual([1, 1, 1, 1]);
    expect([...blend(old, next, 1).values]).toEqual([0, 0.25, 0.5, 1]);
  });

  it('puts the chosen layer under the finished one, in the same size, inside the canvas', () => {
    for (const [width, height] of [[750, 840], [350, 560]]) {
      LAYERS.forEach((_, chosen) => {
        const places = arrange(chosen, width, height);
        const last = places[LAYERS.length - 1];
        expect(places[chosen].side).toBe(last.side);
        expect(places[chosen].lift).toBe(1);
        if (places[chosen] !== last) expect(places[chosen].y - last.y).toBeGreaterThan(2 * last.side);
        for (const { y, side, lift } of places) {
          expect(y - side * (1 + 0.5 * lift)).toBeGreaterThanOrEqual(0);
          expect(y + side + 9).toBeLessThanOrEqual(height);
        }
      });
    }
  });
});
