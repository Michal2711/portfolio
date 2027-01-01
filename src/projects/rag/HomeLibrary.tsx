import { useEffect, useRef, useState } from 'preact/hooks';
import { prefersStill, useCanvas } from '../../lib/useCanvas';
import { questions } from './library';
import { arrange, drawStack, Glow } from './stack';

const COLUMNS = 9;
const TOP = 48;
const PAUSE = 5200;

/** The papers answering one question after another. */
export default function HomeLibrary() {
  const [index, setIndex] = useState(0);
  const glow = useRef(new Glow());
  const question = questions[index];
  const { ref } = useCanvas({
    animate: (seconds, isStill) => glow.current.step(question.scores, seconds, isStill),
    draw: (c, width, height) => drawStack(c, arrange(width, height, COLUMNS, TOP), {
      light: glow.current.light, picks: glow.current.picks(question.picks),
    }),
  }, [index]);
  useEffect(() => {
    if (prefersStill()) return;
    const timer = setInterval(() => {
      if (document.hidden) return;
      glow.current.restart();
      setIndex((value) => (value + 1) % questions.length);
    }, PAUSE);
    return () => clearInterval(timer);
  }, []);
  return (
    <div class="home-library panel">
      <p class="panel-bar"><strong>{question.title}</strong></p>
      <canvas ref={ref} role="img" aria-label="Strony dwóch publikacji. Po każdym pytaniu rozświetlają się miejsca, które pomagają na nie odpowiedzieć." />
    </div>
  );
}
