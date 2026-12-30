import { useState } from 'preact/hooks';
import { CodeView } from '../../components/CodeView';

const SOURCE = 'https://github.com/Michal2711/MusicSamplesGenerator/blob/d6e900867ebdcab4746ef726342cddd51b7c9647/';
const FIXES = [
  {
    title: 'Generator nie słuchał',
    text: 'Pierwsze warstwy startowały od samych zer, więc nie dostawały żadnego sygnału do nauki. Każdy szum dawał identyczny dźwięk. Teraz startują od losowych wag.',
    file: 'src/models/PGAN_model/PGenerator.py', from: 58, to: 64, active: [3, 5],
    code: [
      'def init_weights(self, m):',
      '    # The weights must not start at zero: with every layer of the first block',
      '    # zeroed, no gradient reaches them and the generator ignores its input.',
      '    if isinstance(m, nn.ConvTranspose2d):',
      '        # fan_out of a transposed convolution is in_channels * kernel area',
      "        nn.init.kaiming_normal_(m.weight, a=self.LReLU_negative_slope, mode='fan_out')",
      '        nn.init.zeros_(m.bias)',
    ],
  },
  {
    title: 'Flet znaczył to samo co gitara',
    text: 'Funkcja straty czytała tylko pierwszą liczbę etykiety. Odróżniała więc bas od całej reszty i nic więcej. Teraz szuka miejsca, w którym stoi jedynka.',
    file: 'src/models/ACGAN/ACGAN.py', from: 86, to: 95, active: [8, 9],
    code: [
      'if self.key_order[i] not in self.skip_features_fake or not skip_features:',
      '    loc_input = output_D[:, shift:shift + C]',
      '    loc_target = target[:, shift:shift + C]',
      '    weight = self.label_weights[shift:shift + C]',
      '',
      "    if self.att_loss[i] == 'bce':",
      '        loss += F.binary_cross_entropy_with_logits(loc_input, loc_target, weight=weight)',
      '    else:',
      '        # the target is one-hot, cross_entropy needs the index of the class',
      '        loss += F.cross_entropy(loc_input, loc_target.argmax(dim=1), weight=weight)',
    ],
  },
  {
    title: 'Ciche dźwięki znikały',
    text: 'Obraz pokazywał zwykłą moc, w której liczą się tylko najgłośniejsze miejsca. Decybele, czyli skala bliższa słuchowi, odsłaniają alikwoty i wybrzmienie.',
    file: 'src/features/logmel.py', from: 12, to: 17, active: [3, 4],
    code: [
      'window = torch.hann_window(N_FFT, device=waves.device)',
      "spec = torch.stft(waves, N_FFT, HOP, window=window, pad_mode='constant', return_complex=True)",
      'bank = torch.from_numpy(librosa.filters.mel(sr=SR, n_fft=N_FFT, n_mels=N_MELS)).to(waves)',
      'db = 10 * torch.log10(torch.matmul(bank, spec.abs() ** 2).clamp(min=1e-10))',
      'scaled = ((db - DB_MIN) / (DB_MAX - DB_MIN) * 2 - 1).clamp(-1, 1)[..., :FRAMES]',
      'return torch.nn.functional.pad(scaled, (0, FRAMES - scaled.shape[-1]), value=-1.0)',
    ],
  },
];

/** The mistakes that kept the first version from learning, and the code that fixed them. */
export default function Fixes() {
  const [chosen, setChosen] = useState(0);
  const { file, from, to, code, active } = FIXES[chosen];
  return (
    <div class="panel method">
      <div class="method-code">
        <div class="mono file">{file}</div>
        <CodeView lines={code} active={active} />
      </div>
      <div class="method-notes" role="group" aria-label="Naprawione błędy">
        {FIXES.map(({ title, text }, i) => (
          <button key={title} type="button" aria-pressed={i === chosen} onClick={() => setChosen(i)}>
            <strong>{title}</strong><span>{text}</span>
          </button>
        ))}
        <p><a class="link" href={`${SOURCE}${file}#L${from}-L${to}`} target="_blank" rel="noopener">Zobacz ten fragment na GitHubie</a></p>
      </div>
    </div>
  );
}
