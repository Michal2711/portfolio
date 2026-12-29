import { useState } from 'preact/hooks';
import { Grid } from './Grid';
import { Player } from './Player';
import { isMeasured, SONGS_PER_SOURCE, SONICS } from './results';

/** A Udio song that the detector recognizes, until one band is turned down. */
const FIRST_SONG = 40;

/** One song and all songs, which share the detector. */
export default function Evidence() {
  const [detector, setDetector] = useState(SONICS);
  const [song, setSong] = useState(FIRST_SONG);
  const chooseDetector = (next: number): void => {
    let same = song;
    while (!isMeasured(next, same)) same = same - (same % SONGS_PER_SOURCE) + ((same + 1) % SONGS_PER_SOURCE);
    setDetector(next);
    setSong(same);
  };
  return (
    <>
      <div class="wrap"><Player detector={detector} song={song} onDetector={chooseDetector} onSong={setSong} /></div>
      <section class="wrap section">
        <div class="section-head">
          <h2>Ta sama zmiana w 50 piosenkach</h2>
          <p>Jeden utwór to za mało. Każdy kafelek to jedna piosenka, a kolor mówi, co usłyszał detektor. Kafelki w żółtej ramce zmieniły kolor.</p>
        </div>
        <Grid detector={detector} onDetector={chooseDetector} onSong={(next) => isMeasured(detector, next) && setSong(next)} />
      </section>
    </>
  );
}
