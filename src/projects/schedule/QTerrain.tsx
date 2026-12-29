import { useRef, useState } from 'preact/hooks';
import { Segmented } from '../../components/Segmented';
import { SOFT } from '../../lib/colors';
import { decimal } from '../../lib/format';
import { MONO } from '../../lib/iso';
import { useCanvas } from '../../lib/useCanvas';
import { DAYS, slotName } from './calendar';
import { EPISODES_PER_SHOT, film, SHOTS } from './film';
import { type Algorithm, EPISODES, EPSILON, optimum } from './learner';
import { ALGORITHMS } from './names';
import { type Cell, Terrain, type TerrainView } from './terrain';

const SECONDS_PER_SHOT = 0.28;

const viewOf = (width: number, height: number): TerrainView => {
  const a = Math.min((width - 40) / 60, (height - 130) / 32);
  return { a, x: width / 2, y: (height - 30 * a) / 2 + 30, rise: a * 6.2 };
};

/** The whole Q-table growing during training. */
export default function QTerrain() {
  const [algorithm, setAlgorithm] = useState<Algorithm>('q-learning');
  const [index, setIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [cell, setCell] = useState<Cell | null>(null);
  const terrain = useRef(new Terrain());
  const clock = useRef(0);
  const shot = film(algorithm).shots[index];

  const { ref, locate } = useCanvas({
    animate: (seconds, isStill) => {
      if (isStill && isPlaying) {
        setIndex(SHOTS);
        setIsPlaying(false);
      } else if (isPlaying && (clock.current += seconds) > SECONDS_PER_SHOT) {
        clock.current = 0;
        if (index < SHOTS) setIndex(index + 1);
        else setIsPlaying(false);
      }
      return terrain.current.approach(shot, isStill ? 1 : 0.2);
    },
    draw: (c, width, height) => {
      const view = viewOf(width, height);
      terrain.current.draw(c, view, { chosen: shot.chosen, selected: cell });
      const { a, x, y } = view;
      c.font = `500 ${Math.max(11, Math.min(15, a * 0.75))}px ${MONO}`;
      c.fillStyle = SOFT;
      c.textBaseline = 'middle';
      c.textAlign = 'left';
      DAYS.forEach((name, day) => {
        const slot = day * 6 + 2.5;
        c.fillText(name, x + (30.5 - slot) * a, y + ((30.5 + slot) * a) / 2 + 6);
      });
      c.textAlign = 'right';
      for (const row of [0, 9, 19, 29]) c.fillText(width < 520 ? `${row + 1}.` : `${row + 1}. obrona`, x + (row - 29.9) * a, y + ((row + 30.5) * a) / 2 + 8);
    },
  }, [shot, cell]);

  const episode = index * EPISODES_PER_SHOT;
  return (
    <div class="panel">
      <div class="panel-bar">
        <Segmented label="Algorytm w tabeli Q" options={ALGORITHMS} value={algorithm} onChange={setAlgorithm} />
        <dl class="readouts">
          <div><dt>losowe ruchy</dt><dd>{Math.round(100 * EPSILON * (1 - episode / EPISODES))}%</dd></div>
          <div><dt>plan z tabeli</dt><dd class="gold">{shot.placed} z {optimum}</dd></div>
        </dl>
      </div>
      <div class="terrain">
        <canvas
          ref={ref}
          onClick={(event) => {
            const canvas = ref.current!;
            setCell(terrain.current.find(viewOf(canvas.clientWidth, canvas.clientHeight), ...locate(event)));
          }}
          role="img"
          aria-label="Tabela Q jako teren: 30 obron na 30 terminów. Jasny obrys oznacza termin wybrany dla obrony."
        />
        <div class="canvas-note is-top" aria-live="polite">
          {cell ? (
            <>
              <div>{cell[0] + 1}. obrona, {slotName(cell[1])}</div>
              <div>Q = {decimal(shot.table[cell[0]][cell[1]])}{shot.chosen[cell[0]] === cell[1] ? ', wybrany' : ''}</div>
            </>
          ) : <div>Kliknij słupek, żeby odczytać ocenę.</div>}
        </div>
        <ul class="legend">
          <li><i class="best" />najlepszy termin dla obrony</li>
          <li><i class="worse" />gorszy termin</li>
          <li><i class="chosen" />wybór w gotowym planie</li>
        </ul>
      </div>
      <div class="controls">
        <button
          type="button"
          class="button is-primary"
          onClick={() => {
            if (!isPlaying && index === SHOTS) setIndex(0);
            setIsPlaying(!isPlaying);
          }}
        >
          {isPlaying ? 'Pauza' : index === SHOTS ? 'Od nowa' : 'Start'}
        </button>
        <span class="mono episode">epizod {episode}</span>
        <input
          type="range"
          min={0}
          max={SHOTS}
          value={index}
          aria-label="Epizod nauki"
          aria-valuetext={`epizod ${episode}`}
          onInput={(event) => {
            setIsPlaying(false);
            setIndex(Number(event.currentTarget.value));
          }}
        />
      </div>
    </div>
  );
}
