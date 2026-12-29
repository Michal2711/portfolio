import { useMemo, useRef, useState } from 'preact/hooks';
import { useCanvas } from '../../lib/useCanvas';
import { EPISODES_PER_SHOT, film, SHOTS } from './film';
import { DEFENCES, optimum } from './learner';
import { Terrain, type TerrainView } from './terrain';

const SECONDS_PER_SHOT = 0.32;
const SHOTS_AT_END = 26; // how long the finished terrain stays

const viewOf = (width: number, height: number): TerrainView => {
  const isNarrow = width < 800;
  const a = isNarrow ? Math.max(9, width / 44) : Math.max(13, width / 74);
  return { a, x: width * (isNarrow ? 0.56 : 0.69), y: height * (isNarrow ? 0.57 : 0.53) - a * 14, rise: a * 7.6 };
};

/** The Q-table of the scheduling agent growing behind the headline. */
export default function HeroTerrain() {
  const { shots } = useMemo(() => film('q-learning'), []);
  const [index, setIndex] = useState(0);
  const terrain = useRef(new Terrain());
  const clock = useRef(0);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const bump = useRef(new Float32Array(DEFENCES * 30));
  const shot = shots[Math.min(index, SHOTS)];

  const { ref } = useCanvas({
    animate: (seconds, isStill) => {
      if (isStill) {
        if (index !== SHOTS) setIndex(SHOTS);
        return terrain.current.approach(shots[SHOTS], 1);
      }
      if ((clock.current += seconds) > SECONDS_PER_SHOT) {
        clock.current = 0;
        setIndex(index >= SHOTS + SHOTS_AT_END ? 0 : index + 1);
      }
      const isGrowing = terrain.current.approach(shot, 0.1);
      return lift(seconds) || isGrowing;
    },
    draw: (c, width, height) => {
      terrain.current.draw(c, viewOf(width, height), {
        chosen: shot.chosen,
        lift: (row, slot) => bump.current[row * 30 + slot],
      });
    },
  }, [shot]);

  /** Columns near the pointer rise a little and sink back. */
  const lift = (seconds: number): boolean => {
    const canvas = ref.current!;
    const { a, x, y } = viewOf(canvas.clientWidth, canvas.clientHeight);
    let isMoving = false;
    for (let row = 0; row < DEFENCES; row++) {
      for (let slot = 0; slot < 30; slot++) {
        const cell = row * 30 + slot;
        let goal = 0;
        if (pointer.current) {
          const dx = x + (row - slot) * a - pointer.current.x;
          const dy = 2 * (y + ((row + slot) * a) / 2 - pointer.current.y);
          goal = Math.max(0, 1 - Math.hypot(dx, dy) / (a * 9)) * a * 1.7;
        }
        const rest = goal - bump.current[cell];
        if (Math.abs(rest) < 0.05) continue;
        bump.current[cell] += rest * Math.min(1, seconds * 9);
        isMoving = true;
      }
    }
    return isMoving;
  };

  return (
    <>
      <canvas
        ref={ref}
        class="hero-canvas"
        role="img"
        aria-label="Tabela Q jako teren. Słupki rosną, gdy agent uczy się układać plan."
        onPointerMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          pointer.current = { x: event.clientX - box.left, y: event.clientY - box.top };
        }}
        onPointerLeave={() => { pointer.current = null; }}
      />
      <dl class="hero-readouts">
        <div><dt>Epizod nauki</dt><dd>{Math.min(index, SHOTS) * EPISODES_PER_SHOT}</dd></div>
        <div><dt>Obsadzone obrony</dt><dd class="gold">{shot.placed} z {optimum} możliwych</dd></div>
      </dl>
    </>
  );
}
