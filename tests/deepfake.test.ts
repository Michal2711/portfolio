import { describe, expect, it } from 'vitest';
import { audioOf, pictureOf } from '../src/projects/deepfake/media';
import {
  ARTIFACTNET, type Change, compare, DETECTORS, isAi, isMeasured, scoreOf, SONICS, SOURCES, sourceOf, STEMS, strongest, summarize,
  titles, VARIANTS,
} from '../src/projects/deepfake/results';

const variant = (name: string): Change => ({ kind: 'variant', index: VARIANTS.findIndex((item) => item.name === name) });
const changes = (detector: number, change: Change): number[] => {
  const { changed, measured } = summarize(detector, change);
  return [changed, measured];
};

// The numbers are quoted in the thesis or in the texts on the page.
describe('results of the thesis', () => {
  it('counts changed decisions of SONICS', () => {
    expect(changes(SONICS, { kind: 'band', index: 1 })).toEqual([23, 50]);
    expect(changes(SONICS, { kind: 'strongest-band' })).toEqual([36, 50]);
    expect(changes(SONICS, { kind: 'window' })).toEqual([11, 50]);
    expect(changes(SONICS, variant('szum'))).toEqual([6, 50]);
  });

  it('counts changed decisions of ArtifactNet', () => {
    expect(changes(ARTIFACTNET, { kind: 'band', index: 0 })).toEqual([7, 48]);
    expect(changes(ARTIFACTNET, { kind: 'strongest-band' })).toEqual([12, 48]);
    expect(changes(ARTIFACTNET, variant('szum'))).toEqual([33, 45]);
    expect(changes(ARTIFACTNET, variant('22 kHz'))).toEqual([34, 46]);
  });

  it('has the accuracy given in the notes', () => {
    const right = titles.filter((_, song) => isAi(scoreOf(SONICS, song)) === sourceOf(song) > 0).length;
    expect(DETECTORS[SONICS].note).toContain(`${right} z 50`);
  });

  it('has no instruments and moments for ArtifactNet', () => {
    expect(compare(ARTIFACTNET, 0, { kind: 'stem', index: 0 })).toBeNull();
    expect(compare(ARTIFACTNET, 0, { kind: 'window' })).toBeNull();
  });

  it('starts from evidence that supports the decision', () => {
    for (const detector of [SONICS, ARTIFACTNET]) {
      titles.forEach((_, song) => {
        if (!isMeasured(detector, song)) return;
        expect(strongest(detector, song, 'band').index).toBeGreaterThanOrEqual(0);
        expect(pictureOf(detector, song)).toBeTruthy();
      });
    }
  });
});

it('plays only songs made with a paid Suno plan', () => {
  const playable = titles.map((_, song) => song).filter((song) => audioOf(song).length > 0);
  expect(playable).toEqual([32, 38]);
  for (const song of playable) {
    expect(SOURCES[sourceOf(song)]).toBe('Suno Pro');
    expect(audioOf(song)).toHaveLength(STEMS.length);
  }
});
