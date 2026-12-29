import { useEffect, useRef, useState } from 'preact/hooks';
import { prefersStill } from '../../lib/useCanvas';

const SECONDS = 0.55;

/** Moves smoothly to a new value. */
export function useEased(value: number): number {
  const [shown, setShown] = useState(value);
  const current = useRef(value);
  useEffect(() => {
    const from = current.current;
    let start = 0;
    let frame = requestAnimationFrame(function step(now) {
      start ||= now;
      const time = prefersStill() ? 1 : Math.min(1, (now - start) / 1000 / SECONDS);
      current.current = value + (from - value) * (1 - time) ** 3;
      setShown(current.current);
      if (time < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return shown;
}
