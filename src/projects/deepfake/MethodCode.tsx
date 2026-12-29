import { useState } from 'preact/hooks';
import { CodeView } from '../../components/CodeView';

const SOURCE = 'https://github.com/Michal2711/Audio-Deepfake-Explainability/blob/c82a3a500e3f2cd74958f96250670fd26bfc1d81/src/dsp_band_ops.py#L539-L552';
const CODE = [
  'for (low, high) in self.bands:',
  '    trans = self._band_transition_width(low, high)',
  '    keep = smooth_band_keep_mask(freqs, low, high, trans=trans)  # 1 outside band, 0 inside',
  '    keep_band = keep + self.attenuation * (1.0 - keep)',
  '',
  '    mag_p = mag * keep_band[:, None]',
  '    S_p = mag_p * phase',
  '    y_p = self._invert_spectrogram(S_p)',
  '',
  '    if self.normalize_loudness:',
  '        y_p = match_rms(sig, y_p)',
  '',
  '    pert_prob = self._predict(y_p)',
  '    delta = float(orig_prob - pert_prob)',
];
const DECISIONS = [
  {
    title: 'Łagodne brzegi pasma', lines: [1, 2],
    text: 'Maska schodzi do ciszy płynnie. Ostre cięcie dodałoby zniekształcenia, na które detektor mógłby zareagować zamiast na brak pasma.',
  },
  {
    title: 'Wyrównana głośność', lines: [9, 10],
    text: 'Po ściszeniu pasma przywracam średnią głośność. Dzięki temu detektor nie reaguje na to, że piosenka jest cichsza.',
  },
  {
    title: 'Różnica ocen', lines: [12, 13],
    text: 'Pytam detektor drugi raz i odejmuję oceny. Z tej liczby biorą się wyniki dla pasm na tej stronie.',
  },
];

/** The core of the band method, with the decisions behind it. */
export default function MethodCode() {
  const [chosen, setChosen] = useState(0);
  return (
    <div class="panel method">
      <div class="method-code">
        <div class="mono file">src/dsp_band_ops.py</div>
        <CodeView lines={CODE} active={DECISIONS[chosen].lines} />
      </div>
      <div class="method-notes" role="group" aria-label="Decyzje w kodzie">
        {DECISIONS.map(({ title, text }, i) => (
          <button key={title} type="button" aria-pressed={i === chosen} onClick={() => setChosen(i)}>
            <strong>{title}</strong><span>{text}</span>
          </button>
        ))}
        <p><a class="link" href={SOURCE} target="_blank" rel="noopener">Zobacz ten fragment na GitHubie</a></p>
      </div>
    </div>
  );
}
