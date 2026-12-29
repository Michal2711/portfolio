import { useState } from 'preact/hooks';
import { decimal } from '../../lib/format';
import { MONO, polyline } from '../../lib/iso';
import { useCanvas } from '../../lib/useCanvas';
import data from './data.json';
import { type Algorithm, EPISODES } from './learner';
import { ALGORITHM_COLORS, ALGORITHMS } from './names';

const REFERENCES = [['optimum', data.mean.optimum], ['losowo', data.mean.random]] as const;
const TICKS = [27, 27.5, 28, 28.5];
const POINTS = data.curves.sarsa.length;
const LEFT = 52;

/** Mean results of 100 examples during training. */
export default function LearningCurve() {
  const [hovered, setHovered] = useState<number | null>(null);
  const layout = (width: number, height: number) => {
    const right = width < 480 ? 8 : 128;
    return {
      right,
      x: (point: number) => LEFT + ((width - LEFT - right) * (point + 0.5)) / POINTS,
      y: (value: number) => 16 + ((height - 56) * (28.9 - value)) / 1.95,
    };
  };

  const { ref, locate } = useCanvas({
    draw: (c, width, height) => {
      const { right, x, y } = layout(width, height);
      c.font = `500 13px ${MONO}`;
      c.textBaseline = 'middle';
      for (const tick of TICKS) {
        polyline(c, '#2c2733', 1, [LEFT, y(tick), width - right, y(tick)]);
        c.fillStyle = '#b6aebc';
        c.textAlign = 'right';
        c.fillText(decimal(tick, 1), LEFT - 10, y(tick));
      }
      for (const [name, value] of REFERENCES) {
        c.setLineDash([6, 6]);
        polyline(c, '#fcffa4', 1.4, [LEFT, y(value), width - right, y(value)]);
        c.setLineDash([]);
        c.fillStyle = '#fcffa4';
        const isWide = right > 50;
        c.textAlign = isWide ? 'left' : 'right';
        c.fillText(isWide ? `${name} ${decimal(value)}` : name, isWide ? width - right + 8 : width - right, isWide ? y(value) : y(value) + 13);
      }
      c.fillStyle = '#b6aebc';
      c.textAlign = 'left';
      c.fillText('epizod 1', LEFT, height - 12);
      c.textAlign = 'right';
      c.fillText(String(EPISODES), width - right, height - 12);
      if (hovered !== null) polyline(c, '#5b5262', 1, [x(hovered), 16, x(hovered), height - 40]);
      for (const { value: name } of [...ALGORITHMS].reverse()) {
        const curve = data.curves[name as Algorithm];
        polyline(c, ALGORITHM_COLORS[name], 2.5, curve.flatMap((value, i) => [x(i), y(value)]));
        if (hovered === null) continue;
        c.fillStyle = ALGORITHM_COLORS[name];
        c.beginPath();
        c.arc(x(hovered), y(curve[hovered]), 5, 0, 2 * Math.PI);
        c.fill();
      }
    },
  }, [hovered]);

  const width = EPISODES / POINTS;
  return (
    <figure class="chart">
      <figcaption>
        {ALGORITHMS.map(({ value, text }) => (
          <span key={value}>
            <i style={{ background: ALGORITHM_COLORS[value] }} />{text}
            {hovered !== null && <b>{decimal(data.curves[value][hovered])}</b>}
          </span>
        ))}
        {hovered !== null && <span class="mono">epizody {hovered * width + 1} do {(hovered + 1) * width}</span>}
      </figcaption>
      <canvas
        ref={ref}
        role="img"
        aria-label={`Średnia liczba obsadzonych obron w trakcie nauki. Q-learning kończy z wynikiem ${decimal(data.mean['q-learning, 1000 episodes'])}, SARSA ${decimal(data.mean['sarsa, 1000 episodes'])}, losowy plan ma ${decimal(data.mean.random)}, a najlepszy możliwy ${decimal(data.mean.optimum)}.`}
        onPointerMove={(event) => {
          const { x } = layout(ref.current!.clientWidth, ref.current!.clientHeight);
          const point = Math.round((locate(event)[0] - x(0)) / (x(1) - x(0)));
          setHovered(Math.min(POINTS - 1, Math.max(0, point)));
        }}
        onPointerLeave={() => setHovered(null)}
      />
    </figure>
  );
}
