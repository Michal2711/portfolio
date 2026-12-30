import { useEffect, useRef, useState } from 'preact/hooks';
import type { TargetedPointerEvent } from 'preact';
import { useCanvas } from '../../lib/useCanvas';
import pgan from './basses/pgan.m4a?url';
import pictures from './basses/pictures.webp?url';
import wganGp from './basses/wgan-gp.m4a?url';
import wgan from './basses/wgan.m4a?url';
import { cut, drawPlate, loadSheet, type Picture } from './pictures';

const BANDS = 48;
const FRAMES = 96;
const SECONDS = 4; // the length of a picture
/** In the order of the pictures, as in tools/samples_basses.py. */
const NETWORKS = [
  { name: 'PGAN', sound: pgan, text: 'Punkt wyjścia: krytyk ocenia tylko, czy próbka jest prawdziwa.' },
  { name: 'WGAN', sound: wgan, text: 'Krytyk mierzy, jak daleko próbce do prawdziwych nagrań. Generator dostaje lepszą wskazówkę.' },
  { name: 'WGAN-GP', sound: wganGp, text: 'Dochodzi kara za zbyt strome gradienty (lambda 10). Na tej wersji zbudowałem model, który gra na tej stronie.' },
];

function Bass({ picture, audio, isPlaying }: { picture: Picture | null; audio: () => HTMLAudioElement | null; isPlaying: boolean }) {
  const { ref } = useCanvas({
    animate: () => isPlaying,
    draw: (c, width, height) => {
      if (!picture) return;
      const time = Math.min(width / 3.2, height / 1.75);
      const pitch = time / 2;
      drawPlate(c, picture, {
        x: width / 2 - (time - pitch) * 0.02, y: height * 0.6, time, pitch, rise: time * 0.3,
        heard: isPlaying ? (audio()?.currentTime ?? 0) / SECONDS : null,
      });
    },
  }, [picture, isPlaying]);
  return <canvas ref={ref} role="img" aria-label="Spektrogram nagrania" />;
}

/** Moves the light on a card to the pointer. */
function follow({ currentTarget: card, clientX, clientY }: TargetedPointerEvent<HTMLElement>): void {
  const box = card.getBoundingClientRect();
  card.style.setProperty('--x', `${clientX - box.left}px`);
  card.style.setProperty('--y', `${clientY - box.top}px`);
}

/** The recordings of the first version, one for each way of training. */
export default function Basses() {
  const [all, setAll] = useState<Picture[]>([]);
  const [playing, setPlaying] = useState<number | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    loadSheet(pictures).then((sheet) => setAll(NETWORKS.map((_, i) => cut(sheet, 0, i * BANDS, BANDS, FRAMES))), () => undefined);
    return () => audio.current?.pause();
  }, []);
  const toggle = (index: number): void => {
    audio.current?.pause();
    if (playing === index) {
      setPlaying(null);
      return;
    }
    const next = new Audio(NETWORKS[index].sound);
    const stop = (): void => {
      if (audio.current === next) setPlaying(null);
    };
    next.onended = stop;
    audio.current = next;
    setPlaying(index);
    next.play().catch(stop);
  };
  return (
    <div class="basses">
      {NETWORKS.map(({ name, text }, i) => (
        <article key={name} class="panel glow" onPointerMove={follow}>
          <Bass picture={all[i] ?? null} audio={() => audio.current} isPlaying={playing === i} />
          <div>
            <h3>{name}</h3>
            <p>{text}</p>
            <button type="button" class="button" aria-label={`${playing === i ? 'Zatrzymaj' : 'Posłuchaj'}: ${name}`} onClick={() => toggle(i)}>
              <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="currentColor"><path d={playing === i ? 'M3 2h4v12H3zM9 2h4v12H9z' : 'M3 1.5v13l11-6.5z'} /></svg>
              {playing === i ? 'Zatrzymaj' : 'Posłuchaj'}
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}
