import { useEffect, useRef, useState } from 'preact/hooks';
import { prefersStill } from '../../lib/useCanvas';
import { paint } from './keyboard';
import { Keys } from './Keys';
import { Light, type LightHandle } from './Light';
import { cut, loadSheet } from './pictures';
import { FRAMES, MELS } from './sound';
import tune from './tune.webp?url';

/** The keys of the ready pictures, as in TUNE in tools/samples_model.py. */
const NOTES = [60, 64, 67, 72, 71, 67, 64, 60];
const PAUSE = 950;

async function loadPictures(): Promise<HTMLCanvasElement[]> {
  const sheet = await loadSheet(tune);
  return NOTES.map((_, i) => paint(cut(sheet, 0, i * MELS, MELS, FRAMES).values.map((value) => 2 * value - 1)));
}

/** A short silent tune made of sounds that the network has painted before. */
export default function HomeSamples() {
  const light = useRef<LightHandle>(null);
  const root = useRef<HTMLDivElement>(null);
  const [lit, setLit] = useState<number[]>([]);
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    let isVisible = false;
    const watcher = new IntersectionObserver((entries) => (isVisible = entries[entries.length - 1].isIntersecting));
    watcher.observe(root.current!);
    void loadPictures().then((pictures) => {
      if (prefersStill()) {
        light.current?.play(pictures[0], true);
        setLit([NOTES[0]]);
        return;
      }
      let index = 0;
      const step = (): void => {
        if (!isVisible || document.hidden) return;
        light.current?.release();
        light.current?.play(pictures[index]);
        setLit([NOTES[index]]);
        index = (index + 1) % NOTES.length;
      };
      step();
      timer = setInterval(step, PAUSE);
    }).catch(() => undefined);
    return () => {
      clearInterval(timer);
      watcher.disconnect();
    };
  }, []);
  return (
    <div class="home-samples" ref={root}>
      <Light handle={light} label="Dźwięki stworzone przez sieć jako światło, które wyrasta z klawiszy pianina." />
      <Keys lit={lit} />
    </div>
  );
}
