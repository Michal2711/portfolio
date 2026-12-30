import { useImperativeHandle, useRef } from 'preact/hooks';
import type { Ref } from 'preact';
import { useCanvas } from '../../lib/useCanvas';
import { frequencyOf, LEFT_KEY, middleOf, RIGHT_KEY } from './keyboard';
import { SECONDS } from './sound';

interface Beam {
  image: HTMLCanvasElement;
  age: number;
  /** Seconds after which the sound was turned down, if it was. */
  end: number;
}

export interface LightHandle {
  /** Starts a new beam of light. With `isStill` it is shown whole at once. */
  play: (image: HTMLCanvasElement, isStill?: boolean) => void;
  /** Turns down the beams that are still growing. */
  release: () => void;
}

interface Props {
  label: string;
  handle: Ref<LightHandle>;
}

const FADE = 0.5;
const FADE_STEPS = 12;
const REST = 0.97;

/** Sound as light that rises from the keys. The last picture stays until the next note. */
export function Light({ label, handle }: Props) {
  const beams = useRef<Beam[]>([]);
  const { ref, redraw } = useCanvas({
    animate: (seconds, isStill) => {
      const limit = SECONDS * REST;
      const isMoving = beams.current.some(({ age }) => age < limit);
      if (!isMoving) return false;
      const step = isStill ? SECONDS : Math.min(seconds, limit - Math.min(...beams.current.map(({ age }) => age)));
      for (const beam of beams.current) beam.age += step;
      beams.current = beams.current.filter(({ age }) => age < SECONDS * 2);
      return true;
    },
    draw: (c, width, height) => {
      const speed = height / SECONDS;
      c.font = '12px JetBrains Mono, monospace';
      c.textAlign = 'left';
      for (let key = LEFT_KEY; key <= RIGHT_KEY; key += 12) {
        const x = Math.round(middleOf(key) * width) + 0.5;
        c.fillStyle = '#231e2a';
        c.fillRect(x - 0.5, 0, 1, height);
        c.fillStyle = '#9a91a3';
        const hz = frequencyOf(key);
        c.fillText(hz < 1000 ? `${Math.round(hz)} Hz` : `${(hz / 1000).toFixed(1).replace('.', ',')} kHz`, x + 7, 20);
      }
      c.globalCompositeOperation = 'lighter';
      for (const { image, age, end } of beams.current) {
        const top = height - age * speed;
        const slice = (from: number, to: number, alpha: number): void => {
          const last = Math.min(to, age, SECONDS);
          if (last <= from) return;
          const scale = image.height / SECONDS;
          c.globalAlpha = alpha;
          c.drawImage(image, 0, from * scale, image.width, (last - from) * scale, 0, top + from * speed, width, (last - from) * speed);
        };
        slice(0, end, 1);
        for (let i = 0; i < FADE_STEPS && end < SECONDS; i++) {
          const step = FADE / FADE_STEPS;
          slice(end + i * step, end + (i + 1) * step, (1 - (i + 0.5) / FADE_STEPS) ** 2);
        }
      }
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
    },
  });

  useImperativeHandle(handle, () => ({
    play: (image, isStill) => {
      beams.current.push({ image, age: isStill ? SECONDS * REST : 0, end: Infinity });
      if (beams.current.length > 10) beams.current.shift();
      redraw();
    },
    release: () => {
      for (const beam of beams.current) beam.end = Math.min(beam.end, beam.age);
    },
  }), [redraw]);

  return <canvas ref={ref} class="light" role="img" aria-label={label} />;
}
