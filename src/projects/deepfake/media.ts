/** Addresses of the pictures and of the songs that may be played in public. */
import { ARTIFACTNET, SONGS_PER_SOURCE } from './results';

const pictures = import.meta.glob<string>('./pictures/*.webp', { eager: true, query: '?url', import: 'default' });
const audio = import.meta.glob<string>('./audio/*.m4a', { eager: true, query: '?url', import: 'default' });

/** SONICS has a picture of four stems per song, ArtifactNet one picture of ten whole songs. */
export const pictureOf = (detector: number, song: number): string =>
  pictures[detector === ARTIFACTNET
    ? `./pictures/full${Math.floor(song / SONGS_PER_SOURCE)}.webp`
    : `./pictures/s${String(song).padStart(2, '0')}.webp`];

/** Empty for songs that are only shown. */
export const audioOf = (song: number): string[] =>
  ['vocals', 'other', 'drums', 'bass'].map((stem) => audio[`./audio/${song}-${stem}.m4a`]).filter(Boolean);
