import { useState } from 'preact/hooks';
import { plural } from '../../lib/format';
import { sample } from './library';
import { pieces, splitText } from './splitter';

const PROJECT = { size: 500, overlap: 50 };
const COLORS = 3;

/** A piece of a paper cut into chunks, with the size and overlap to change. */
export default function Cutting() {
  const [{ size, overlap }, setSettings] = useState(PROJECT);
  const chunks = splitText(sample, size, overlap);
  const parts = pieces(sample, chunks);
  const shared = parts.reduce((sum, { owners, text }) => (owners.length > 1 ? sum + text.length : sum), 0);
  return (
    <div class="panel rag-cutting">
      <p lang="en" class="rag-sample">
        {parts.map(({ text, owners, isStart }, i) => (
          <span key={i} class={owners.length > 1 ? 'is-shared' : owners.length ? `is-${owners[0] % COLORS}${isStart ? ' is-start' : ''}` : undefined}>{text}</span>
        ))}
      </p>
      <div class="rag-settings">
        <label>
          <span>Długość fragmentu <b class="mono gold">{size} znaków</b></span>
          <input type="range" min="200" max="1000" step="50" value={size} onInput={(event) => setSettings({ size: Number(event.currentTarget.value), overlap })} />
        </label>
        <label>
          <span>Zakładka <b class="mono gold">{overlap} znaków</b></span>
          <input type="range" min="0" max="180" step="10" value={overlap} onInput={(event) => setSettings({ size, overlap: Number(event.currentTarget.value) })} />
        </label>
        <button type="button" class="button" onClick={() => setSettings(PROJECT)}>Ustawienia z projektu</button>
        <div>
          <h3>{chunks.length} {plural(chunks.length, 'fragment', 'fragmenty', 'fragmentów')}</h3>
          <ol>
            {chunks.map(([start, end], i) => (
              <li key={i}><span><i class={`is-${i % COLORS}`} style={{ width: `${((end - start) / size) * 100}%` }} /></span><b class="mono">{end - start}</b></li>
            ))}
          </ol>
          <p class="note">
            {shared > 0
              ? `Na żółto tekst, który trafia do dwóch fragmentów: ${shared} znaków.`
              : overlap > 0 ? 'Żaden cały wiersz nie mieści się w tej zakładce, więc nic się nie powtarza.' : 'Bez zakładki każdy znak trafia do jednego fragmentu.'}
          </p>
        </div>
      </div>
    </div>
  );
}
