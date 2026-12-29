import { useMemo, useRef, useState } from 'preact/hooks';
import { CodeView } from '../../components/CodeView';
import { heatFaces } from '../../lib/colors';
import { integer } from '../../lib/format';
import { block } from '../../lib/iso';
import { useCanvas } from '../../lib/useCanvas';
import { formatScore } from './score';
import { TRACE_CODE, TRACE_POSITION, traceSearch } from './trace';

const EVENTS_PER_SECOND = 40;
const bound = (value: number): string => (Number.isFinite(value) ? formatScore(value) : value > 0 ? '∞' : '−∞');

/** Alpha-beta step by step: code, variables and the replies it never looked at. */
export default function SearchTrace() {
  const { events, rows } = useMemo(() => traceSearch(TRACE_POSITION), []);
  const [index, setIndex] = useState(Math.floor(events.length * 0.5));
  const [isPlaying, setIsPlaying] = useState(true);
  const clock = useRef(index);
  const event = events[index];
  const row = rows[event.row];

  const { widest, low, spread } = useMemo(() => {
    const scores = rows.flatMap((r) => r.scores).sort((a, b) => a - b);
    // Single huge scores would flatten all the others.
    const [from, to] = [scores[Math.floor(scores.length * 0.02)], scores[Math.floor(scores.length * 0.97)]];
    return { widest: Math.max(...rows.map((r) => r.count)), low: from, spread: Math.max(60, to - from) };
  }, [rows]);

  const { ref } = useCanvas({
    animate: (seconds, isStill) => {
      if (isStill && isPlaying) setIsPlaying(false);
      if (!isPlaying || isStill) return false;
      clock.current += seconds * EVENTS_PER_SECOND;
      if (clock.current > events.length + 80) clock.current = 0;
      const next = Math.min(events.length - 1, Math.floor(clock.current));
      if (next !== index) setIndex(next);
      return false;
    },
    draw: (c, width, height) => {
      const count = rows.length;
      const a = Math.min(width / (widest + count + 1), height / ((widest + count) / 2 + 8));
      const b = a / 2;
      const left = width / 2 + ((count - widest) * a) / 2;
      const top = height / 2 - ((widest + count) * a) / 4 + a * 3;
      for (let depth = 0; depth < widest + count - 1; depth++) {
        for (let r = Math.max(0, depth - widest + 1); r <= Math.min(count - 1, depth); r++) {
          const reply = depth - r;
          if (reply >= rows[r].count) continue;
          const [x, y] = [left + (reply - r) * a, top + depth * b];
          const isSeen = r < event.row || (r === event.row && reply <= event.reply);
          const score = rows[r].scores[reply];
          if (!isSeen || score === undefined) {
            block(c, x, y, a * 0.92, b * 0.92, 1.5, ['#1c1824', '#14111a', '#100d15']);
            continue;
          }
          const isNow = r === event.row && reply === event.reply;
          const share = Math.min(1, Math.max(0, (score - low) / spread));
          block(c, x, y, a * 0.92, b * 0.92, a * (0.6 + share * 5 + (isNow ? 1.2 : 0)), heatFaces(isNow ? 1 : 0.14 + share * 0.72));
        }
      }
    },
  }, [index]);

  const go = (next: number): void => {
    clock.current = Math.min(events.length - 1, Math.max(0, next));
    setIsPlaying(false);
    setIndex(clock.current);
  };

  const skipped = rows.reduce((sum, r, i) =>
    (i < event.row || (i === event.row && event.skipped > 0) ? sum + r.count - r.scores.length : sum), 0);
  const variables: [string, string, string][] = [
    ['ruch komputera', row.move, 'coral'],
    ['odpowiedź białych', row.replies[event.reply], ''],
    ['score', formatScore(event.score), 'violet'],
    ['alpha', bound(event.alpha), 'blue'],
    ['beta', bound(event.beta), 'blue'],
  ];

  return (
    <div class="panel">
      <div class="split">
        <div class="split-code">
          <CodeView lines={TRACE_CODE} active={event.lines} />
          <dl class="variables">
            {variables.map(([name, value, color]) => <div key={name}><dt>{name}</dt><dd class={color}>{value}</dd></div>)}
          </dl>
        </div>
        <canvas ref={ref} class="split-canvas" role="img" aria-label="Siatka odpowiedzi: jasne klocki algorytm sprawdził, ciemne pominął" />
      </div>
      <div class="controls">
        <button
          type="button"
          class="button is-primary"
          onClick={() => {
            if (!isPlaying && index >= events.length - 1) clock.current = 0;
            setIsPlaying(!isPlaying);
          }}
        >
          {isPlaying ? 'Pauza' : 'Start'}
        </button>
        <button type="button" class="button is-icon" aria-label="Krok wstecz" onClick={() => go(index - 1)}>←</button>
        <button type="button" class="button is-icon" aria-label="Krok do przodu" onClick={() => go(index + 1)}>→</button>
        <input
          type="range"
          aria-label="Moment działania algorytmu"
          min={0}
          max={events.length - 1}
          value={index}
          onInput={(e) => go(Number(e.currentTarget.value))}
        />
        <span class="mono">pominięte odpowiedzi: {integer(skipped)}</span>
      </div>
    </div>
  );
}
