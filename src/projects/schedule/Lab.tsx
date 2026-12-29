import { useRef, useState } from 'preact/hooks';
import { CodeView } from '../../components/CodeView';
import { Segmented } from '../../components/Segmented';
import { decimal } from '../../lib/format';
import { prefersStill, useCanvas } from '../../lib/useCanvas';
import { Calendar, calendarView, findSlot, personName, slotName, studentName } from './calendar';
import {
  type Algorithm, assignMembers, chairs, DEFENCES, Learner, optimum, people, type Plan, planSize, type Step,
} from './learner';
import { ALGORITHMS } from './names';

const CODE = [
  'while not env.done:',
  '    next_state, reward = env.step(action)',
  '    next_actions = env.actions()',
  '    next_action = agent.choose(',
  '        next_state, next_actions, epsilon)',
  '    agent.update(state, action, reward,',
  '                 next_state, next_actions, next_action)',
  '    state, action = next_state, next_action',
];
/** Lines highlighted in each of the four phases of a step. */
const PHASES = [[1], [2], [3, 4], [5, 6]];
const SECONDS_PER_PHASE = 0.13;

type Agents = Record<Algorithm, Learner>;

const newAgents = (seed: number): Agents => ({
  'q-learning': new Learner('q-learning', seed), sarsa: new Learner('sarsa', seed),
});

/** Agents that have already learned a little, so the first plan is not empty. */
function practisedAgents(): Agents {
  const agents = newAgents(3);
  for (const agent of Object.values(agents)) {
    for (let i = 0; i < 120; i++) agent.runEpisode();
    for (let i = 0; i < 14; i++) agent.step();
  }
  return agents;
}

/** The agent at work: the running line of code, its variables and the calendar. */
export default function Lab() {
  const agents = useRef<Agents | null>(null);
  agents.current ??= practisedAgents();
  const calendar = useRef(new Calendar());
  const clock = useRef(0);
  const seed = useRef(3);
  const [algorithm, setAlgorithm] = useState<Algorithm>('q-learning');
  const agent = agents.current[algorithm];
  const [step, setStep] = useState<Step | null>(() => agent.step());
  const [plan, setPlan] = useState<Plan>(() => ({ ...agent.plan }));
  const [phase, setPhase] = useState(3);
  const [isPlaying, setIsPlaying] = useState(true);
  const [selected, setSelected] = useState(-1);

  const takeStep = (): Step => {
    const next = agent.step();
    setStep(next);
    setPlan({ ...(next.isLast ? agent.finished : agent.plan) });
    return next;
  };
  const advance = (): void => {
    if (phase === 3) takeStep();
    setPhase((phase + 1) % 4);
  };
  const pauseAt = (next: () => void): void => {
    setIsPlaying(false);
    next();
  };

  const { ref, locate } = useCanvas({
    animate: (seconds, isStill) => {
      if (isPlaying && isStill) setIsPlaying(false);
      clock.current += seconds;
      if (isPlaying && !isStill && clock.current > SECONDS_PER_PHASE) {
        clock.current = 0;
        advance();
      }
      return calendar.current.approach(plan, isStill ? 1 : 0.22);
    },
    draw: (c, width, height) => {
      const isIdle = selected < 0;
      calendar.current.draw(c, calendarView(width, height), {
        selected: isIdle ? step?.action : selected, hasLabels: true,
      });
    },
  }, [step, selected, plan]);

  const select = (event: MouseEvent): void => {
    const canvas = ref.current!;
    const view = calendarView(canvas.clientWidth, canvas.clientHeight);
    const [x, y] = locate(event);
    // A click usually lands on the top of a block, which is drawn above its slot.
    let slot = findSlot(view, x, y + view.a * 0.5);
    if (slot < 0 || !plan[slot]) slot = findSlot(view, x, y);
    setSelected(slot === selected ? -1 : slot);
  };

  const variables: [string, string | number, string][] = step ? [
    ['obrona', `${step.position + 1} z ${DEFENCES}`, ''],
    ['promotor, recenzent', people[step.defence].map(personName).join(', '), 'blue'],
    ['możliwe terminy', step.options, 'violet'],
    ['wybrany termin', slotName(step.action), 'gold'],
    ['skąd wybór', !step.options ? 'brak terminu' : step.isRandom ? 'losowanie' : 'tabela Q', step.isRandom ? 'coral' : 'green'],
    ['nagroda', step.reward, step.reward ? 'green' : 'coral'],
    ['Q', phase === 3 ? `${decimal(step.before)} → ${decimal(step.after)}` : '…', 'violet'],
  ] : [
    ['widok', 'plan z tabeli Q', ''],
    ['obsadzone', `${planSize(plan)} z ${DEFENCES}`, 'gold'],
  ];

  const chosen = selected < 0 ? undefined : plan[selected];
  const details = selected < 0 ? ['Kliknij klocek, żeby zobaczyć komisję.']
    : !chosen ? [`${slotName(selected)}, wolne`]
      : [
        `${slotName(selected)}, student ${studentName(chosen.defence)}`,
        `promotor ${personName(people[chosen.defence][0])}, recenzent ${personName(people[chosen.defence][1])}`,
        `przewodniczący P${String(chairs[selected]).padStart(2, '0')}, członek ${personName(assignMembers(plan)[selected])}`,
      ];

  return (
    <div class="panel">
      <div class="panel-bar">
        <Segmented
          label="Algorytm"
          options={ALGORITHMS}
          value={algorithm}
          onChange={(next) => {
            setAlgorithm(next);
            setStep(null);
            setPhase(3);
            setPlan({ ...agents.current![next].plan });
          }}
        />
        <dl class="readouts">
          <div><dt>epizod</dt><dd>{agent.episode + (step?.isLast ? 0 : 1)}</dd></div>
          <div><dt>obsadzone</dt><dd class="gold">{planSize(plan)}</dd></div>
          <div><dt>najlepszy plan</dt><dd>{planSize(agent.best)} z {optimum}</dd></div>
        </dl>
      </div>
      <div class="split">
        <div class="split-code">
          <CodeView lines={CODE} active={step ? PHASES[phase] : []} />
          <dl class="variables">
            {variables.map(([name, value, color]) => <div key={name}><dt>{name}</dt><dd class={color}>{value}</dd></div>)}
          </dl>
        </div>
        <div class="split-canvas is-clickable">
          <canvas ref={ref} onClick={select} role="img" aria-label="Tydzień obron: dni i godziny. Klocek oznacza obsadzony termin." />
          <div class="canvas-note" aria-live="polite">{details.map((line) => <div key={line}>{line}</div>)}</div>
        </div>
      </div>
      <div class="controls">
        <button type="button" class="button is-primary" onClick={() => setIsPlaying(!isPlaying)}>{isPlaying ? 'Pauza' : 'Start'}</button>
        <button type="button" class="button" onClick={() => pauseAt(advance)}>Jeden krok</button>
        <button
          type="button"
          class="button"
          onClick={() => pauseAt(() => { while (!takeStep().isLast); setPhase(3); })}
        >
          Dokończ epizod
        </button>
        <button
          type="button"
          class="button"
          onClick={() => pauseAt(() => {
            for (const each of Object.values(agents.current!)) for (let i = 0; i < 100; i++) each.runEpisode();
            setStep(null);
            setPlan(agent.learnedPlan());
          })}
        >
          100 epizodów naraz
        </button>
        <button
          type="button"
          class="link is-end"
          onClick={() => {
            agents.current = newAgents(++seed.current);
            setStep(null);
            setPlan({});
            setPhase(3);
            setSelected(-1);
            setIsPlaying(!prefersStill());
          }}
        >
          Zacznij od zera
        </button>
      </div>
    </div>
  );
}
