import { useMemo, useState } from 'preact/hooks';
import { heatFaces, GOLD } from '../../lib/colors';
import { decimal } from '../../lib/format';
import { slotName } from './calendar';
import { film, SHOTS } from './film';
import { type Algorithm, DEFENCES, DISCOUNT, Learner, LEARNING_RATE, order, SKIP, type Step } from './learner';
import { ALGORITHM_COLORS, ALGORITHMS } from './names';

interface Situation {
  step: Step;
  slots: number[];
  values: number[];
}

const NOTES: Record<Algorithm, string> = {
  'q-learning': 'Bierze najwyższą ocenę, nawet jeśli agent jej nie wybierze.',
  sarsa: 'Bierze ocenę terminu, do którego agent naprawdę idzie.',
};

/** Finds moments of a real episode in which the next slots clearly differ. */
function findSituations(): Situation[] {
  const rows = film('q-learning').shots[SHOTS / 2].table;
  const table: Float64Array[] = [];
  order.forEach((defence, row) => { table[defence] = Float64Array.from([...rows[row], 0]); });
  const found: Situation[] = [];
  for (let seed = 41; seed < 80 && found.length < 12; seed++) {
    const learner = new Learner('q-learning', seed, { table, epsilon: 0.4 });
    const candidates: Situation[] = [];
    for (let i = 0; i < DEFENCES - 1; i++) {
      const step = learner.step();
      const next = order[i + 1];
      const slots = learner.actions(next).filter((slot) => slot !== SKIP);
      const values = slots.map((slot) => table[next][slot]);
      if (step.reward && step.before > 0 && slots.length >= 4 && Math.max(...values) - Math.min(...values) > 0.5) {
        candidates.push({ step, slots, values });
      }
    }
    if (candidates.length) found.push(candidates[seed % candidates.length]);
  }
  return found;
}

const lowest = (values: number[]): number => values.indexOf(Math.min(...values));

/** One update of the table, computed by both algorithms. */
export default function OneStep() {
  const situations = useMemo(findSituations, []);
  const [index, setIndex] = useState(0);
  const { step, slots, values } = situations[index];
  const [picked, setPicked] = useState(() => lowest(values));
  const best = Math.max(...values);
  const worst = Math.min(...values);
  const futures: Record<Algorithm, number> = { 'q-learning': best, sarsa: values[picked] };
  const difference = DISCOUNT * (best - values[picked]);

  return (
    <div class="panel">
      <div class="panel-bar">
        <span class="mono">{step.position + 1}. obrona ma termin {slotName(step.action)}, nagroda 1</span>
        <button
          type="button"
          class="button"
          onClick={() => {
            const next = (index + 1) % situations.length;
            setIndex(next);
            setPicked(lowest(situations[next].values));
          }}
        >
          Inna sytuacja
        </button>
      </div>
      <div class="options">
        <h3>Następna, {step.position + 2}. obrona: ocena każdego wolnego terminu</h3>
        <div role="group" aria-label="Terminy następnej obrony">
          {slots.map((slot, i) => {
            const isBest = values[i] === best;
            const color = isBest ? GOLD : heatFaces(0.25 + (0.3 * (values[i] - worst)) / (best - worst))[0];
            return (
              <button key={slot} type="button" aria-pressed={i === picked} onClick={() => setPicked(i)}>
                <span class="option-bar"><i style={{ height: `${Math.max(2, (100 * values[i]) / best)}%`, background: color }} /></span>
                <b>{decimal(values[i])}</b>
                <span>{slotName(slot)}</span>
                <span class="option-tag">{i === picked ? 'agent idzie tu' : isBest ? 'najlepszy' : ''}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div class="formulas">
        {ALGORITHMS.map(({ value, text }) => {
          const color = ALGORITHM_COLORS[value];
          const target = 1 + DISCOUNT * futures[value];
          return (
            <div key={value}>
              <h3 style={{ color }}>{text}</h3>
              <p>{NOTES[value]}</p>
              <div class="formula">
                cel = 1 + {decimal(DISCOUNT)} · <span style={{ color }}>{decimal(futures[value])}</span> = {decimal(target)}<br />
                Q = {decimal(step.before)} + {decimal(LEARNING_RATE, 1)} · ({decimal(target)} − {decimal(step.before)})
              </div>
              <strong>{decimal(step.before)} → {decimal(step.before + LEARNING_RATE * (target - step.before), 3)}</strong>
            </div>
          );
        })}
      </div>
      <p class="panel-note" aria-live="polite">
        {difference < 0.005
          ? 'Agent wybrał najlepszy termin, więc oba algorytmy liczą tak samo.'
          : `Agent poszedł gorszą drogą. SARSA obniża przez to cel o ${decimal(difference)}, a Q-learning tego nie uwzględnia.`}
      </p>
    </div>
  );
}
