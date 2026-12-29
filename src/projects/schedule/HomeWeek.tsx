import { useRef, useState } from 'preact/hooks';
import { useCanvas } from '../../lib/useCanvas';
import { Calendar, calendarView } from './calendar';
import { DEFENCES, Learner, type Plan, planSize } from './learner';

const SECONDS_PER_STEP = 0.11;
const PAUSE = 2.4;

/** The agent placing defences in a week, one after another. */
export default function HomeWeek() {
  const agent = useRef<Learner | null>(null);
  agent.current ??= new Learner('q-learning', 5);
  const calendar = useRef(new Calendar());
  const wait = useRef(0);
  const [plan, setPlan] = useState<Plan>({});
  const [episode, setEpisode] = useState(1);

  const { ref } = useCanvas({
    animate: (seconds, isStill) => {
      const learner = agent.current!;
      wait.current -= seconds;
      if (isStill && !planSize(plan)) {
        learner.runEpisode();
        setPlan(learner.finished);
      } else if (!isStill && wait.current <= 0) {
        const { isLast } = learner.step();
        wait.current = isLast ? PAUSE : SECONDS_PER_STEP;
        setPlan({ ...(isLast ? learner.finished : learner.plan) });
        setEpisode(learner.episode + (isLast ? 0 : 1));
        // Skipping episodes between the shown ones lets the visitor see the progress.
        if (isLast) for (let i = 0; i < 49; i++) learner.runEpisode();
      }
      return calendar.current.approach(plan, isStill ? 1 : 0.16);
    },
    draw: (c, width, height) => calendar.current.draw(c, calendarView(width, height), { hasLabels: true }),
  }, [plan]);

  return (
    <div class="home-week">
      <canvas ref={ref} role="img" aria-label="Agent układa trzydzieści obron w tygodniowym kalendarzu" />
      <dl class="hero-readouts">
        <div><dt>Epizod</dt><dd>{episode}</dd></div>
        <div><dt>Obsadzone</dt><dd class="gold">{planSize(plan)} z {DEFENCES}</dd></div>
      </dl>
    </div>
  );
}
