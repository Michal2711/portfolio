import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useCanvas } from '../../lib/useCanvas';
import layers from './layers.webp?url';
import { INSTRUMENTS } from './network';
import { drawPlate, LAYERS, layersOf, loadSheet, type Sheet } from './pictures';

const LAST = LAYERS.length - 1;
const FIRST_INSTRUMENT = 4;

/** What each layer of the trained network paints for the same sound. */
export default function Growth() {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [instrument, setInstrument] = useState(FIRST_INSTRUMENT);
  const [chosen, setChosen] = useState(LAST);
  const lifts = useRef<number[]>(LAYERS.map((_, i) => (i === LAST ? 1 : 0)));
  useEffect(() => {
    loadSheet(layers).then(setSheet, () => undefined);
  }, []);

  const pictures = useMemo(() => (sheet ? layersOf(sheet, instrument) : []), [sheet, instrument]);

  const { ref } = useCanvas({
    animate: (seconds, isStill) => {
      let change = 0;
      lifts.current = lifts.current.map((lift, i) => {
        const rest = (i === chosen ? 1 : 0) - lift;
        change = Math.max(change, Math.abs(rest));
        return isStill || Math.abs(rest) < 0.01 ? lift + rest : lift + rest * Math.min(1, seconds * 8);
      });
      return change > 0;
    },
    draw: (c, width, height) => {
      const side = Math.min(width * 0.47, height * 0.36) / 2;
      const rise = side * 0.5;
      const room = rise + side; // the layers above make room for the chosen one
      const step = (height - 2 * side - room - 16) / LAST;
      let y = height - 12 - side - (side / 2) * lifts.current[LAST];
      pictures.forEach((picture, i) => {
        const lift = lifts.current[i];
        drawPlate(c, picture, {
          x: width / 2, y, time: side, pitch: side, rise: rise * lift, light: 0.5 + 0.5 * lift,
        });
        y -= step + room * lift;
      });
    },
  }, [pictures]);

  return (
    <div class="growth">
      <canvas ref={ref} role="img" aria-label="Sześć warstw jedna nad drugą. Każda pokazuje ten sam dźwięk w większej rozdzielczości." />
      <div>
        <h2>Najpierw plama, potem dźwięk</h2>
        <p>Sieć nie dostaje od razu całego zadania. Uczy się małego obrazu, a gdy sobie radzi, dokładam większą warstwę.</p>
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
