import { useEffect, useState } from 'preact/hooks';
import { CodeView } from '../../components/CodeView';
import { decimal } from '../../lib/format';
import { useCanvas } from '../../lib/useCanvas';
import layers from './layers.webp?url';
import { blend, drawPlate, layersOf, loadSheet, type Picture } from './pictures';

const FILE = 'src/models/PGAN_model/PGenerator.py';
const SOURCE = `https://github.com/Michal2711/MusicSamplesGenerator/blob/d6e900867ebdcab4746ef726342cddd51b7c9647/${FILE}#L192-L200`;
const CODE = [
  'if block_number == len(self.blocks)-1:',
  '    previous = self.blocks[block_number-1] if block_number > 0 else self.base_block',
  '    old_RGB = previous[1](upsampled)',
  '    last_block_RGB = block[1](block_out)',
  '',
  'if self.alpha < 1:',
  '    out = ((1.0 - self.alpha) * old_RGB) + self.alpha * last_block_RGB',
  'else:',
  '    out = last_block_RGB',
];
const FACTS = [['Dane', 'NSynth'], ['Instrumenty', '10 grup'], ['Wysokości', '61 klawiszy'], ['Wektor losowy', '256 liczb']];
const KEYBOARD = 4;
/** The layers in the example, 32 × 16 and 64 × 32. */
const [OLD, NEXT] = [2, 3];

/** The slow change from an old layer to a new one. */
export default function Alpha() {
  const [pair, setPair] = useState<[Picture, Picture] | null>(null);
  const [alpha, setAlpha] = useState(0.4);
  useEffect(() => {
    loadSheet(layers).then((sheet) => {
      const all = layersOf(sheet, KEYBOARD);
      setPair([all[OLD], all[NEXT]]);
    }, () => undefined);
  }, []);
  const { ref } = useCanvas({
    draw: (c, width, height) => {
      if (!pair) return;
      const side = Math.min(width / 4.1, height / 2.7);
      drawPlate(c, blend(...pair, alpha), { x: width / 2, y: height - side - 14, time: side, pitch: side, rise: side * 0.5 });
    },
  }, [pair, alpha]);
  const isRunning = alpha < 1;
  return (
    <div class="alpha">
      <div>
        <h2>Nowa warstwa wchodzi powoli</h2>
        <p>Parametr alfa miesza stary obraz z nowym. Przesuń go i zobacz, jak szczegóły zastępują plamy, gdy obraz 32 × 16 rośnie do 64 × 32.</p>
        <label>
          <span class="mono">self.alpha</span><b class="mono gold">{decimal(alpha)}</b>
          <input type="range" min={0} max={100} value={alpha * 100} onInput={(event) => setAlpha(Number(event.currentTarget.value) / 100)} />
        </label>
        <canvas ref={ref} role="img" aria-label="Obraz dźwięku klawiszy w trakcie przejścia między małą a dużą rozdzielczością" />
      </div>
      <div class="panel method-code">
        <div class="mono file">{FILE}</div>
        <CodeView lines={CODE} active={isRunning ? [5, 6] : [7, 8]} />
        <dl class="alpha-facts">
          {FACTS.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
        </dl>
        <p class="alpha-link"><a class="link" href={SOURCE} target="_blank" rel="noopener">Zobacz ten fragment na GitHubie</a></p>
      </div>
    </div>
  );
}
