import { decimal } from '../../lib/format';
import { type Ctx, polyline } from '../../lib/iso';
import { SOFT, TEXT } from '../../lib/colors';
import { useCanvas } from '../../lib/useCanvas';
import { AI, INK } from './colors';
import { SOURCES } from './results';
import { write } from './text';

const LEFT = 98;
const RIGHT = 62;
const EMPTY = '#241f2e';
/** One Udio song is unusual, which the note under the charts explains. */
const FOOTNOTE = SOURCES.indexOf('Udio');

type DrawRow = (c: Ctx, value: number, x: number, y: number, width: number, color: string, row: number) => void;

/** Songs out of ten, as tiles with a pause sign. */
const drawSongs: DrawRow = (c, value, x, y, width, color) => {
  const step = width / 10;
  const size = Math.min(step - 4, 26);
  for (let i = 0; i < 10; i++) {
    const left = x + i * step;
    c.beginPath();
    c.roundRect(left, y - size / 2, size, size, 4);
    c.fillStyle = i < value ? color : EMPTY;
    c.fill();
    if (i >= value) continue;
    c.fillStyle = INK;
    for (const place of [0.3, 0.57]) c.fillRect(left + size * place, y - size * 0.22, size * 0.13, size * 0.44);
  }
};

/** A loudness meter. The line at the end is the level of real recordings. */
const drawMeter: DrawRow = (c, value, x, y, width, color, row) => {
  const bars = 24;
  const step = width / bars;
  for (let i = 0; i < bars; i++) {
    c.fillStyle = (i + 1) / bars <= value + 0.01 ? color : EMPTY;
    c.fillRect(x + i * step, y - 13, step - 2.5, 26);
  }
  if (row) polyline(c, TEXT, 1.5, [x + width - 1, y - 24, x + width - 1, y + 24]);
};

/** A repeatable pseudo-random number from 0 to 1. */
function noise(a: number, b: number): number {
  let hash = Math.imul(a + 101, 374761393) + Math.imul(b + 57, 668265263);
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

/** A tone with as much noise as the value says. */
const drawNoise: DrawRow = (c, value, x, y, width, color, row) => {
  const points = Math.floor(width / 1.6);
  const amount = Math.min(1, Math.sqrt(value / 4.01)) * 27;
  polyline(c, color, 1.7, Array.from({ length: points + 1 }, (_, i) => [
    x + (i / points) * (width - 12), y + Math.sin((i / points) * 25) * 7 + (noise(i, row + 5) - 0.5) * amount,
  ]).flat());
};

/** Tables 7.2 and 7.3 of the thesis: means of ten songs, in the order of `SOURCES`. */
const FEATURES = [
  {
    title: 'Suno nigdy nie milknie', text: 'Ile z 10 piosenek ma choć jedną chwilę pełnej ciszy.',
    values: [7, 4, 0, 0, 6], format: (value: number) => `${value}/10`, draw: drawSongs,
  },
  {
    title: 'AI gra ciszej', text: 'Średnia głośność. Prawdziwe nagrania to 100%.',
    values: [1, 0.8, 0.62, 0.71, 0.73], format: (value: number) => `${Math.round(value * 100)}%`, draw: drawMeter,
  },
  {
    title: 'Suno jest zbyt czyste', text: 'Ile szumu jest w brzmieniu. Prawdziwe nagrania to 1×.', hasFootnote: true,
    values: [1, 4.01, 0.06, 0.23, 1.4], format: (value: number) => `${decimal(value, value < 1 ? 2 : 1)}×`, draw: drawNoise,
  },
];

function Feature({ title, text, values, format, draw, hasFootnote }: (typeof FEATURES)[number]) {
  const textOf = (row: number): string => format(values[row]) + (hasFootnote && row === FOOTNOTE ? '*' : '');
  const { ref } = useCanvas({
    draw: (c, width, height) => {
      const step = height / SOURCES.length;
      SOURCES.forEach((source, row) => {
        const y = step * (row + 0.5);
        if (row) polyline(c, '#221d2c', 1, [0, step * row, width, step * row]);
        write(c, source, 0, y, { size: 16, color: row ? SOFT : TEXT, weight: row ? 500 : 700 });
        write(c, textOf(row), width, y, { size: 15, color: TEXT, align: 'right', isMono: true });
        draw(c, values[row], LEFT, y, width - LEFT - RIGHT, row ? AI : TEXT, row);
      });
    },
  });
  return (
    <div class="panel feature-chart">
      <h3>{title}</h3>
      <p>{text}</p>
      <canvas ref={ref} role="img" aria-label={`${text} ${SOURCES.map((source, row) => `${source} ${textOf(row)}`).join(', ')}.`} />
    </div>
  );
}

/** How music from each generator differs from real recordings. */
export default function Features() {
  return <div class="feature-charts">{FEATURES.map((feature) => <Feature key={feature.title} {...feature} />)}</div>;
}
