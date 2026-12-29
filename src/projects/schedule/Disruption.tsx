import { useMemo, useRef, useState } from 'preact/hooks';
import { plural } from '../../lib/format';
import { useCanvas } from '../../lib/useCanvas';
import { Calendar, calendarView } from './calendar';
import { film } from './film';
import { availability, feasible, Learner, people, type Plan, planSize } from './learner';

const EPISODES = 200;

/** A repeatable pseudo-random number from 0 to 1. */
function noise(a: number, b: number): number {
  let hash = Math.imul(a + 101, 374761393) + Math.imul(b + 57, 668265263);
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

/** Takes one free slot from everybody and lets the trained agent learn a little more. */
function disrupt(round: number): Plan {
  const free = availability.map((slots, person) => {
    const lost = Math.floor(noise(person * 13 + round, round * 7) * slots.length);
    return new Set(slots.filter((_, i) => i !== lost));
  });
  const remaining = feasible.map((slots, defence) => {
    const [promoter, reviewer] = people[defence];
    return slots.filter((slot) => free[promoter].has(slot) && free[reviewer].has(slot) &&
      free.some((other, person) => person !== promoter && person !== reviewer && other.has(slot)));
  });
  const { table } = film('q-learning').learner;
  const learner = new Learner('q-learning', 20 + round, { feasible: remaining, table, epsilon: 0.3, episodes: EPISODES });
  for (let i = 0; i < EPISODES; i++) learner.runEpisode();
  return learner.best;
}

const count = (plan: Plan): string => {
  const size = planSize(plan);
  return `${size} ${plural(size, 'obrona', 'obrony', 'obron')}`;
};

function Week({ title, plan, lost, isNew }: { title: string; plan: Plan; lost?: Set<number>; isNew?: boolean }) {
  const calendar = useRef(new Calendar());
  const { ref } = useCanvas({
    animate: (_, isStill) => calendar.current.approach(plan, isStill ? 1 : 0.16),
    draw: (c, width, height) => calendar.current.draw(c, calendarView(width, height), { hasLabels: width > 420, lost }),
  }, [plan]);
  return (
    <div class="panel week">
      <div class="panel-title"><h3>{title}</h3><span class={isNew ? 'gold' : undefined}>{count(plan)}</span></div>
      <canvas ref={ref} role="img" aria-label={`${title}: ${count(plan)}`} />
    </div>
  );
}

/** The plan before and after everybody loses one slot. */
export default function Disruption() {
  const [round, setRound] = useState(1);
  const before = film('q-learning').learner.best;
  const after = useMemo(() => disrupt(round), [round]);
  const lost = useMemo(() => new Set(Object.keys(before).map(Number).filter((slot) => !after[slot])), [after]);
  return (
    <div class="disruption">
      <button type="button" class="button is-primary" onClick={() => setRound(round + 1)}>Zabierz inne terminy</button>
      <div class="weeks">
        <Week title="Przed zmianą" plan={before} />
        <Week title="Po zmianie" plan={after} lost={lost} isNew />
      </div>
    </div>
  );
}
