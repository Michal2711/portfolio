import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { GOLD, SOFT } from '../../lib/colors';
import { MONO } from '../../lib/iso';
import { useCanvas } from '../../lib/useCanvas';
import layers from './layers.webp?url';
import { INSTRUMENTS } from './network';
import { drawPlate, LAYERS, layersOf, loadSheet, type Sheet } from './pictures';

const LAST = LAYERS.length - 1;
const FIRST_INSTRUMENT = 4;

interface Place {
  /** The middle of the plate and half of its height, in pixels. */
  y: number;
  side: number;
  /** From 0, a flat and dark plate, to 1, a bright relief. */
  lift: number;
}

/**
 * All layers make one stack, with the finished picture on the top. Any other chosen layer
 * slides out and grows under the finished picture, so that the two can be compared.
 */
export function arrange(chosen: number, width: number, height: number): Place[] {
  if (chosen === LAST) {
    const side = Math.min(width * 0.235, height * 0.18);
    const step = height * 0.07;
    return LAYERS.map((_, i) => ({ y: height * 0.9 - side - i * step, side, lift: i === LAST ? 1 : 0 }));
  }
  const side = Math.min(width * 0.235, height * 0.15);
  const small = side * 0.42;
  const top = side * 1.5 + 8;
  const others = LAYERS.map((_, i) => i).filter((i) => i !== chosen && i !== LAST);
  return LAYERS.map((_, i) => {
    if (i === LAST) return { y: top, side, lift: 1 };
    if (i === chosen) return { y: top + side * 2.55, side, lift: 1 };
    return { y: height - 12 - small - others.indexOf(i) * small * 0.36, side: small, lift: 0 };
  });
}

/** What each layer of the trained network paints for the same sound. */
export default function Growth() {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [instrument, setInstrument] = useState(FIRST_INSTRUMENT);
  const [chosen, setChosen] = useState(LAST);
  const places = useRef<Place[]>([]);
  useEffect(() => {
    loadSheet(layers).then(setSheet, () => undefined);
  }, []);

  const pictures = useMemo(() => (sheet ? layersOf(sheet, instrument) : []), [sheet, instrument]);

  const { ref } = useCanvas({
    animate: (seconds, isStill) => {
      const canvas = ref.current!;
      const goals = arrange(chosen, canvas.clientWidth, canvas.clientHeight);
      const share = isStill ? 1 : Math.min(1, seconds * 7);
      let change = 0;
      places.current = goals.map((goal, i) => {
        const now = places.current[i] ?? goal;
        const rest = Math.max(Math.abs(goal.y - now.y), Math.abs(goal.side - now.side), Math.abs(goal.lift - now.lift) * 100);
        change = Math.max(change, rest);
        if (rest < 0.5) return goal;
        const move = (from: number, to: number): number => from + (to - from) * share;
        return { y: move(now.y, goal.y), side: move(now.side, goal.side), lift: move(now.lift, goal.lift) };
      });
      return change > 0;
    },
    draw: (c, width, height) => {
      const goals = arrange(chosen, width, height);
      const plates = pictures.map((picture, i) => ({ picture, i, ...(places.current[i] ?? goals[i]) }));
      plates.sort((a, b) => b.y - a.y);
      for (const { picture, i, y, side, lift } of plates) {
        drawPlate(c, picture, { x: width / 2, y, time: side, pitch: side, rise: side * 0.5 * lift, light: 0.5 + 0.5 * lift });
        if (chosen === LAST || lift < 0.5) continue;
        c.globalAlpha = 2 * lift - 1;
        c.font = `500 ${width < 500 ? 13 : 16}px ${MONO}`;
        c.fillStyle = i === LAST ? SOFT : GOLD;
        c.textAlign = 'left';
        c.fillText(LAYERS[i].size, Math.max(0, width / 2 - 2 * side), y - side * 0.72);
        c.globalAlpha = 1;
      }
    },
  }, [pictures]);

  return (
    <div class="growth">
      <canvas ref={ref} role="img" aria-label={chosen === LAST ? 'Sześć warstw jedna nad drugą. Każda pokazuje ten sam dźwięk w większej rozdzielczości.' : `Ten sam dźwięk w rozdzielczości 256 × 128 i pod nim ${LAYERS[chosen].size}.`} />
      <div>
        <h2>Najpierw plama, potem dźwięk</h2>
        <p>Sieć nie dostaje od razu całego zadania. Uczy się małego obrazu, a gdy sobie radzi, dokładam większą warstwę. Wybierz rozmiar, a wysunie się ze stosu i stanie pod gotową próbką.</p>
        <label class="growth-choice">
          <span>Dźwięk C4</span>
          <select value={instrument} onChange={(event) => setInstrument(Number(event.currentTarget.value))}>
            {INSTRUMENTS.map((name, value) => <option key={name} value={value}>{name}</option>)}
          </select>
        </label>
        <div class="growth-layers" role="group" aria-label="Warstwa sieci">
          {LAYERS.map(({ size, about }, i) => (
            <button key={size} type="button" aria-pressed={i === chosen} onClick={() => setChosen(i)}>
              <strong>{size}</strong><span class="mono">{about}</span>
            </button>
          ))}
        </div>
        <p class="note">To prawdziwe wyjścia kolejnych warstw wytrenowanej sieci. Wyrównałem tylko ich jasność, a dwie największe pokazuję w mniejszej siatce.</p>
      </div>
    </div>
  );
}
