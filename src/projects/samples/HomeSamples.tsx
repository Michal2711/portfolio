import { useEffect, useRef, useState } from 'preact/hooks';
import { prefersStill } from '../../lib/useCanvas';
import { paint } from './keyboard';
import { Keys } from './Keys';
import { Light, type LightHandle } from './Light';
import { FRAMES, MELS } from './sound';
import tune from './tune.webp?url';

/** The keys of the ready pictures, as in TUNE in tools/samples_model.py. */
const NOTES = [60, 64, 67, 72, 71, 67, 64, 60];
const PAUSE = 950;

async function loadPictures(): Promise<HTMLCanvasElement[]> {
  const image = new Image();
  image.src = tune;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = FRAMES;
  canvas.height = MELS * NOTES.length;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(image, 0, 0);
  return NOTES.map((_, i) => {
    const { data } = context.getImageData(0, i * MELS, FRAMES, MELS);
    return paint(Float32Array.from({ length: MELS * FRAMES }, (_, at) => data[at * 4] / 127.5 - 1));
  });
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
