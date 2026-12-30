import { useEffect, useRef, useState } from 'preact/hooks';
import { Segmented } from '../../components/Segmented';
import { paint } from './keyboard';
import { Keys } from './Keys';
import { Light, type LightHandle } from './Light';
import { FIRST_KEY, INSTRUMENTS, isInTune, keyName, LAST_KEY, type Voice } from './network';
import { NoteMaker } from './NoteMaker';
import { RATE } from './sound';
import { toWav } from './wav';
import type { Note } from './worker';

const START: Voice = { instrument: 3, other: 2, mix: 0, variant: 0 };
const FIRST_NOTE = 60;
/** Notes pressed closer together than this (in milliseconds) are a chord. Otherwise the older ones fade out. */
const CHORD = 150;
const FADE = 0.15;
const LIT = 500;
/** Keys to prepare in free time, the middle of the keyboard first. */
const NEARBY = Array.from({ length: LAST_KEY - FIRST_KEY + 1 }, (_, i) => FIRST_KEY + i)
  .filter((key) => key >= 55 && key <= 76)
  .sort((a, b) => Math.abs(a - 64) - Math.abs(b - 64));

/** The network as an instrument: it makes every note in the browser. */
export default function Studio() {
  const [voice, setVoice] = useState(START);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [shown, setShown] = useState<{ key: number; voice: Voice; note: Note } | null>(null);
  const [lit, setLit] = useState<number[]>([]);
  const maker = useRef<NoteMaker | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const playing = useRef<GainNode[]>([]);
  const light = useRef<LightHandle>(null);
  const stage = useRef<HTMLDivElement>(null);
  const lastPress = useRef(0);
  const lastTime = useRef(-Infinity);

  useEffect(() => {
    const made = new NoteMaker(setStatus);
    maker.current = made;
    made.make(START, FIRST_NOTE).then((note) => {
      if (lastPress.current) return;
      light.current?.play(paint(note.picture), true);
      setShown({ key: FIRST_NOTE, voice: START, note });
    });
    // On a phone the keyboard is wider than the screen: start with the middle octave.
    const box = stage.current!;
    box.scrollLeft = (box.scrollWidth - box.clientWidth) * 0.12;
    return () => {
      made.close();
      void audio.current?.close();
    };
  }, []);

  useEffect(() => {
    if (status !== 'ready') return;
    const timer = setTimeout(() => maker.current!.prepare(voice, NEARBY.filter((key) => isInTune(voice, key))), 250);
    return () => clearTimeout(timer);
  }, [status, voice]);

  const play = async (key: number, wanted = voice): Promise<void> => {
    if (status === 'failed') return;
    const press = ++lastPress.current;
    const isChord = performance.now() - lastTime.current < CHORD;
    lastTime.current = performance.now();
    // Browsers allow sound only when it starts from a click, so this has to come first.
    const context = (audio.current ??= new AudioContext());
    void context.resume();
    setLit((keys) => [...keys, key]);
    const note = await maker.current!.make(wanted, key);
    setTimeout(() => setLit((keys) => keys.filter((_, i) => i !== keys.indexOf(key))), LIT);
    if (press < lastPress.current - 4) return;

    if (!isChord) {
      for (const { gain } of playing.current) gain.setTargetAtTime(0, context.currentTime, FADE);
      playing.current = [];
      light.current?.release();
    }
    const buffer = context.createBuffer(1, note.sound.length, RATE);
    buffer.copyToChannel(note.sound, 0);
    const source = new AudioBufferSourceNode(context, { buffer });
    const gain = new GainNode(context, { gain: 0.5 });
    source.connect(gain).connect(context.destination);
    source.start();
    playing.current.push(gain);
    light.current?.play(paint(note.picture));
    setShown({ key, voice: wanted, note });
  };

  const change = (next: Partial<Voice>): Voice => {
    const changed = { ...voice, ...next };
    setVoice(changed);
    return changed;
  };
  const choose = (instrument: number): void => {
    const other = instrument === voice.other ? voice.instrument : voice.other;
    void play(shown?.key ?? FIRST_NOTE, change({ instrument, other }));
  };
  const download = (): void => {
    if (!shown) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(toWav(shown.note.sound));
    link.download = `${INSTRUMENTS[shown.voice.instrument]}-${keyName(shown.key)}.wav`.toLowerCase().replace('♯', 'is');
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };

  const mixName = (value: Voice): string => {
    const [first, second] = [INSTRUMENTS[value.instrument], INSTRUMENTS[value.other]];
    const share = Math.round(value.mix * 100);
    return share === 0 ? first : share === 100 ? second : `${first} ${100 - share}%, ${second.toLowerCase()} ${share}%`;
  };
  const milliseconds = (value: number): string => `${Math.max(1, Math.round(value))} ms`;

  return (
    <div class="panel samples">
      <div class="samples-bar">
        <Segmented
          label="Instrument"
          options={INSTRUMENTS.map((text, value) => ({ value, text }))}
          value={voice.instrument}
          onChange={choose}
        />
      </div>
      <div class="samples-stage" ref={stage}>
        <div>
          <Light
            handle={light}
            label={shown ? `Spektrogram dźwięku ${keyName(shown.key)}, ${mixName(shown.voice)}. Światło nad klawiszem to ton podstawowy, a słupki w prawo od niego to alikwoty.` : 'Spektrogram'}
          />
          <Keys lit={lit} isInTune={(key) => isInTune(voice, key)} onPlay={(key) => void play(key)} />
        </div>
      </div>
      <div class="samples-tools">
        <label>
          <span>Domieszka</span>
          <select value={voice.other} onChange={(event) => change({ other: Number(event.currentTarget.value) })}>
            {INSTRUMENTS.map((name, value) => value !== voice.instrument && <option key={name} value={value}>{name}</option>)}
          </select>
          <input
            type="range"
            aria-label="Udział domieszki"
            aria-valuetext={mixName(voice)}
            min={0}
            max={100}
            step={5}
            value={voice.mix * 100}
            onInput={(event) => change({ mix: Number(event.currentTarget.value) / 100 })}
            onChange={(event) => void play(shown?.key ?? FIRST_NOTE, change({ mix: Number(event.currentTarget.value) / 100 }))}
          />
          <b class="mono">{Math.round(voice.mix * 100)}%</b>
        </label>
        <div class="buttons">
          <button type="button" class="button" onClick={() => void play(shown?.key ?? FIRST_NOTE, change({ variant: voice.variant + 1 }))}>Inny wariant</button>
          <button type="button" class="button" disabled={!shown} onClick={download}>Pobierz WAV</button>
        </div>
      </div>
      <p class="panel-note" aria-live="polite">
        {status === 'failed' ? 'Nie udało się uruchomić sieci w tej przeglądarce. Odśwież stronę albo spróbuj w innej.'
          : !shown ? 'Wczytuję sieć. To jednorazowo kilkanaście megabajtów.'
          : <><strong>{keyName(shown.key)}, {mixName(shown.voice)}.</strong> Sieć namalowała ten obraz w {milliseconds(shown.note.times[0])}, a zamiana na dźwięk zajęła {milliseconds(shown.note.times[1])}. Wszystko na Twoim urządzeniu.</>}
      </p>
    </div>
  );
}
