import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { RootMove } from './engine/search';

const SECONDS_PER_MOVE = 0.09;
const SECONDS_AT_END = 1.1;

export interface Playback {
  shown: number;
  current: RootMove | undefined;
  best: RootMove | undefined;
  positions: number;
  /** Work on each target square, from 0 to 1. */
  heights: Float32Array;
}

/** Goes through the moves of a finished search slowly enough to follow. */
export function usePlayback(
  moves: readonly RootMove[] | null, speed: number, isPaused: boolean, onEnd: () => void,
): Playback {
  const [shown, setShown] = useState(0);
  const end = useRef(onEnd);
  end.current = onEnd;

  useEffect(() => setShown(0), [moves]);
  useEffect(() => {
    if (!moves || isPaused) return;
    const isAtEnd = shown >= moves.length;
    const timer = setTimeout(
      () => (isAtEnd ? end.current() : setShown(shown + 1)),
      ((isAtEnd ? SECONDS_AT_END : SECONDS_PER_MOVE) * 1000) / speed,
    );
    return () => clearTimeout(timer);
  }, [moves, shown, speed, isPaused]);

  return useMemo(() => {
    const visible = (moves ?? []).slice(0, shown);
    const heights = new Float32Array(64);
    visible.forEach(({ move, positions }) => { heights[move.to] += positions; });
    const highest = Math.max(1, ...heights);
    return {
      shown,
      current: visible.at(-1),
      best: visible.filter((move) => move.isBest).at(-1),
      positions: visible.reduce((sum, move) => sum + move.positions, 0),
      heights: heights.map((work) => work / highest),
    };
  }, [moves, shown]);
}
