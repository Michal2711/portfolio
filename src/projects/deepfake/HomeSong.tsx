import { useEffect, useState } from 'preact/hooks';
import { prefersStill } from '../../lib/useCanvas';
import { AI_TEXT, HUMAN_TEXT } from './colors';
import { bandName, DETECTORS, isAi, percent, scoreOf, scoreWithout, SONICS, strongest, titles } from './results';
import { SongPicture } from './SongPicture';
import { useEased } from './useEased';

const SONG = 40;
const PAUSE = 3200;

/** A song that stops sounding like AI when one band is turned down, and back again. */
export default function HomeSong() {
  const [isRemoved, setIsRemoved] = useState(false);
  const evidence = strongest(SONICS, SONG, 'band');
  const [before, after] = [scoreOf(SONICS, SONG), scoreWithout(SONICS, SONG, evidence)];
  const score = useEased(isRemoved ? after : before);
  const band = bandName(DETECTORS[SONICS].bands[evidence.index]);
  useEffect(() => {
    if (prefersStill()) return;
    const timer = setInterval(() => setIsRemoved((value) => !value), PAUSE);
    return () => clearInterval(timer);
  }, []);
  return (
    <div class="home-song">
      <dl class="hero-readouts">
        <div><dt>Szansa na AI</dt><dd style={{ color: isAi(score) ? AI_TEXT : HUMAN_TEXT }}>{percent(score)}</dd></div>
        <div><dt>Pasmo {band}</dt><dd>{isRemoved ? 'ściszone' : 'pełne'}</dd></div>
      </dl>
      <SongPicture
        detector={SONICS}
        song={SONG}
        evidence={evidence}
        isRemoved={isRemoved}
        view="spectrogram"
        label={`Spektrogram utworu ${titles[SONG]}. Po ściszeniu pasma ${band} szansa na AI spada z ${percent(before)} na ${percent(after)}.`}
      />
    </div>
  );
}
