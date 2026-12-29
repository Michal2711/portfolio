import { useEffect, useRef, useState } from 'preact/hooks';
import { Segmented } from '../../components/Segmented';
import { AI_TEXT, HUMAN_TEXT } from './colors';
import { audioOf } from './media';
import {
  bandName, clock, DETECTORS, durations, effectOf, type Evidence, type EvidenceKind, isAi, isMeasured, percent, ranking,
  scoreOf, scoreWithout, SONGS_PER_SOURCE, SONICS, SOURCES, sourceOf, STEMS, strongest, titles, WINDOW_BANDS,
  WINDOW_SECONDS, windowCount, windowName,
} from './results';
import { SongPicture, type View } from './SongPicture';
import { StemPlayer } from './StemPlayer';
import { useEased } from './useEased';

const KINDS: readonly { kind: EvidenceKind; name: string; method: string; choice: string; remove: string }[] = [
  { kind: 'stem', name: 'Instrument', method: 'szacunek AudioLIME', choice: 'Ścieżka', remove: 'Usuń ścieżkę' },
  { kind: 'window', name: 'Moment', method: 'okluzja, pomiar', choice: 'Najmocniejsze okna', remove: 'Zasłoń fragment' },
  { kind: 'band', name: 'Barwa', method: 'FBP, pomiar', choice: 'Pasmo', remove: 'Ścisz pasmo' },
];
const VIEWS = [{ value: 'spectrogram', text: 'Spektrogram' }, { value: 'wave', text: 'Fala' }] as const;
const PLAYABLE = titles.map((_, song) => song).filter((song) => audioOf(song).length > 0);

type Choices = Partial<Record<EvidenceKind, number>>;

interface Props {
  detector: number;
  song: number;
  onDetector: (detector: number) => void;
  onSong: (song: number) => void;
}

export function DetectorBar({ detector, onDetector }: Pick<Props, 'detector' | 'onDetector'>) {
  return (
    <div class="deepfake-bar">
      <strong>Model</strong>
      <Segmented label="Model" options={DETECTORS.map(({ name }, value) => ({ value, text: name }))} value={detector} onChange={onDetector} />
      <span class="note">{DETECTORS[detector].note}</span>
    </div>
  );
}

/** One song, the decision of the detector and three pieces of evidence that can be taken away. */
export function Player({ detector, song, onDetector, onSong }: Props) {
  const [kind, setKind] = useState<EvidenceKind>('band');
  const [choices, setChoices] = useState<Choices>({});
  const [isRemoved, setIsRemoved] = useState(false);
  const [view, setView] = useState<View>('spectrogram');
  const [playback, setPlayback] = useState<'idle' | 'loading' | 'playing' | 'failed'>('idle');
  const [seconds, setSeconds] = useState(0);
  const player = useRef<StemPlayer | null>(null);
  player.current ??= new StemPlayer(() => {
    setPlayback('idle');
    setSeconds(0);
  });

  // Another song or detector starts from its own strongest evidence.
  const subject = `${detector},${song}`;
  const [lastSubject, setLastSubject] = useState(subject);
  if (subject !== lastSubject) {
    setLastSubject(subject);
    setChoices({});
    setIsRemoved(false);
    if (detector !== SONICS) setKind('band');
  }

  const evidenceOf = (wanted: EvidenceKind): Evidence => {
    const chosen = choices[wanted];
    return chosen === undefined ? strongest(detector, song, wanted) : { kind: wanted, index: chosen };
  };
  const { bands, name: detectorName } = DETECTORS[detector];
  const evidence = evidenceOf(kind);
  const before = scoreOf(detector, song);
  const after = scoreWithout(detector, song, evidence);
  const now = isRemoved ? after : before;
  const shown = useEased(now);
  const source = sourceOf(song);
  const audio = audioOf(song);
  const isPlaying = playback === 'playing';
  const { choice, remove } = KINDS.find((item) => item.kind === kind)!;

  useEffect(() => {
    player.current!.setMix(
      isRemoved && kind === 'stem' ? evidence.index : -1,
      isRemoved && kind === 'band' ? bands[evidence.index] : null,
    );
  }, [isRemoved, kind, evidence.index, detector, song]);
  useEffect(() => () => {
    player.current!.reset();
    setPlayback('idle');
    setSeconds(0);
  }, [song]);
  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => setSeconds(player.current!.position), 250);
    return () => clearInterval(timer);
  }, [isPlaying]);

  const play = async (): Promise<void> => {
    if (isPlaying) {
      player.current!.pause();
      setPlayback('idle');
      return;
    }
    setPlayback('loading');
    try {
      if (await player.current!.play(audio)) setPlayback('playing');
    } catch {
      setPlayback('failed');
    }
  };
  const seek = (time: number): void => {
    if (!isPlaying && !seconds) return;
    player.current!.seek(time);
    setSeconds(time);
  };

  const choose = (index: number): void => setChoices({ ...choices, [kind]: index });
  const pick = (time: number, frequency: number | null): void => {
    if (kind === 'window') {
      const row = Math.min(windowCount(song) - 1, Math.floor(time / WINDOW_SECONDS)) * WINDOW_BANDS.length;
      const inRow = WINDOW_BANDS.map((_, band) => row + band);
      const size = (index: number): number => Math.abs(effectOf(detector, song, { kind, index }) ?? 0);
      const band = frequency === null ? -1 : WINDOW_BANDS.findIndex(([low, high]) => frequency >= low && frequency < high);
      choose(band >= 0 ? row + band : inRow.reduce((best, index) => (size(index) > size(best) ? index : best)));
    } else if (kind === 'band' && frequency !== null) {
      const index = Math.max(0, bands.findIndex(([low, high]) => frequency >= low && frequency < high));
      if (effectOf(detector, song, { kind, index }) !== null) choose(index);
    } else {
      seek(time);
    }
  };

  const nameOf = ({ kind: wanted, index }: Evidence): string =>
    wanted === 'stem' ? STEMS[index].name : wanted === 'window' ? windowName(song, index) : bandName(bands[index]);
  const changeOf = (wanted: Evidence): string => {
    const without = percent(scoreWithout(detector, song, wanted));
    return percent(before) === without ? 'bez zmian' : `${percent(before)} → ${without}`;
  };
  const changesMind = (wanted: Evidence): boolean => isAi(before) !== isAi(scoreWithout(detector, song, wanted));

  const name = nameOf(evidence);
  const action = {
    stem: `Bez ${STEMS[kind === 'stem' ? evidence.index : 0].without}`,
    window: `Bez fragmentu ${name}`,
    band: `Po ściszeniu pasma ${name}`,
  }[kind];
  const outcome = percent(before) === percent(after) ? 'ocena się nie zmienia.'
    : changesMind(evidence) ? `detektor zmienia zdanie: ${percent(before)} → ${percent(after)}.`
    : `ocena zmienia się z ${percent(before)} na ${percent(after)}.`;
  const marked = { stem: `ścieżka „${name.toLowerCase()}”`, window: `fragment ${name}`, band: `pasmo ${name}` }[kind];
  const meaning = (effectOf(detector, song, evidence) ?? 0) >= 0 ? 'To zdradza AI.' : 'To brzmi jak człowiek.';
  const isCertain = kind === 'band' && bands.every((_, index) => Math.abs(effectOf(detector, song, { kind, index }) ?? 0) < 0.01);
  const result = isCertain ? `${detectorName} jest tu tak pewny, że ściszenie żadnego pojedynczego pasma nie zmienia oceny.`
    : isRemoved ? `${action} ${outcome}` : `Podświetlone: ${marked}. ${meaning}`;

  const options = kind === 'stem' ? STEMS.map((stem, value) => ({ value, text: stem.name as string }))
    : kind === 'window' ? ranking(detector, song, kind).slice(0, 3).map((value) => ({ value, text: windowName(song, value) }))
    : bands.map((band, value) => ({ value, text: bandName(band) }))
      .filter(({ value }) => effectOf(detector, song, { kind, index: value }) !== null);
  const songsOf = (wanted: number): number[] =>
    Array.from({ length: SONGS_PER_SOURCE }, (_, i) => wanted * SONGS_PER_SOURCE + i).filter((item) => isMeasured(detector, item));
  const chooseSource = (wanted: number): void => {
    const same = wanted * SONGS_PER_SOURCE + (song % SONGS_PER_SOURCE);
    onSong(isMeasured(detector, same) ? same : songsOf(wanted)[0]);
  };

  return (
    <div class="deepfake">
      <div class="panel">
        <DetectorBar detector={detector} onDetector={onDetector} />
        <div class="deepfake-bar">
          <strong>Kto to nagrał?</strong>
          <Segmented label="Kto to nagrał" options={SOURCES.map((text, value) => ({ value, text }))} value={source} onChange={chooseSource} />
          <select aria-label="Piosenka" value={song} onChange={(event) => onSong(Number(event.currentTarget.value))}>
            {songsOf(source).map((item) => <option key={item} value={item}>{titles[item]}</option>)}
          </select>
        </div>

        <div class="song">
          {audio.length > 0 && (
            <button type="button" class="play" disabled={playback === 'loading'} onClick={play} aria-label={isPlaying ? 'Zatrzymaj' : 'Odtwórz'}>
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d={isPlaying ? 'M7 5h4v14H7zM14 5h4v14h-4z' : 'M8 5l12 7-12 7z'} /></svg>
            </button>
          )}
          <div class="song-title">
            <h2>{titles[song]}</h2>
            <p>
              {source ? `Naprawdę: AI, ${SOURCES[source]}` : 'Naprawdę: człowiek'}
              <span class="mono">{audio.length > 0 && `${clock(seconds)} / `}{clock(durations[song])}</span>
            </p>
          </div>
          <div class="song-score">
            <b style={{ color: isAi(shown) ? AI_TEXT : HUMAN_TEXT }}>{percent(shown)}</b>
            <p aria-live="polite">
              szansy, że to AI
              <strong>{isAi(now) ? 'Detektor słyszy AI' : 'Detektor słyszy człowieka'}</strong>
              {isAi(now) !== isAi(before) ? 'zmienił zdanie' : isAi(before) === source > 0 ? 'i ma rację' : 'i się myli'}
            </p>
          </div>
        </div>

        <div class="evidence" role="group" aria-label="Dowód">
          {KINDS.map((item) => {
            const isAvailable = item.kind === 'band' || detector === SONICS;
            const own = evidenceOf(item.kind);
            return (
              <button
                key={item.kind}
                type="button"
                aria-pressed={item.kind === kind}
                disabled={!isAvailable}
                onClick={() => {
                  setKind(item.kind);
                  setIsRemoved(false);
                }}
              >
                <span class="evidence-name">{item.name}<small>{item.method}</small></span>
                <span>{isAvailable ? nameOf(own) : `Nie badane dla ${detectorName}`}</span>
                {isAvailable && <span class="evidence-change"><b>{changeOf(own)}</b>{changesMind(own) && <small>zmienia zdanie</small>}</span>}
              </button>
            );
          })}
        </div>

        <div class="deepfake-bar is-plain">
          <Segmented label="Widok" options={VIEWS} value={view} onChange={setView} />
          <span class="note">{view === 'wave' ? 'Wysokość to głośność, czas biegnie w prawo.' : 'Jaśniej znaczy głośniej. Niskie dźwięki na dole, wysokie u góry.'}</span>
        </div>
        <SongPicture
          detector={detector}
          song={song}
          evidence={evidence}
          isRemoved={isRemoved}
          view={view}
          label={`${view === 'wave' ? 'Fala' : 'Spektrogram'} utworu ${titles[song]}. ${action} ${outcome}`}
          playhead={() => player.current!.position}
          onPick={pick}
        />
        <div class="deepfake-bar is-plain">
          <strong>{choice}</strong>
          <Segmented label={choice} options={options} value={evidence.index} onChange={choose} />
        </div>
        <div class="verdict">
          <p aria-live="polite">{result}</p>
          <button type="button" class="button is-primary is-large" onClick={() => setIsRemoved(!isRemoved)}>{isRemoved ? 'Przywróć' : remove}</button>
        </div>
      </div>

      <p class="note deepfake-note" aria-live="polite">
        {playback === 'loading' ? 'Wczytuję ścieżki…'
          : playback === 'failed' ? 'Nie udało się wczytać dźwięku. Spróbuj jeszcze raz.'
          : audio.length > 0 ? 'Usunięta ścieżka milknie też w odsłuchu. Odsłuch sięga 8 kHz.'
          : <>Posłuchać możesz tylko dwóch piosenek z Suno Pro, bo do pozostałych nie mam praw.{' '}
            {PLAYABLE.filter((item) => isMeasured(detector, item)).slice(-1).map((item) => (
              <button key={item} type="button" class="link" onClick={() => onSong(item)}>Wczytaj „{titles[item]}”</button>
            ))}</>}
      </p>
      <p class="note deepfake-note">
        {detector === SONICS ? 'Obraz pochodzi z badanego nagrania, rozdzielonego na cztery ścieżki i ograniczonego do 8 kHz.' : 'Obraz to całe badane nagranie, do 22 kHz.'}
        {' '}Ocena bez ścieżki to szacunek AudioLIME, pozostałe są zmierzone.
      </p>
    </div>
  );
}
