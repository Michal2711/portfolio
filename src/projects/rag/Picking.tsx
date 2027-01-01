import { useEffect, useRef, useState } from 'preact/hooks';
import { GOLD, heat, TEXT } from '../../lib/colors';
import { decimal } from '../../lib/format';
import { MONO } from '../../lib/iso';
import { useCanvas } from '../../lib/useCanvas';
import { LAMBDA, pageNumber, pageOf, paperOf, PICKS, placeOf, type Question, similarityText, textOf } from './library';

const PAUSE = 850;
const PAD = 24;
const BASE = 222;
const UP = 207;
const DOWN = 150;
const PINK = '#a52c60';
const ORANGE = `rgb(${heat(0.62).join(' ')} / .52)`;

interface Props {
  question: Question;
}

/** Maximal marginal relevance, one choice at a time. */
export function Picking({ question }: Props) {
  const [lambda, setLambda] = useState(LAMBDA);
  const [step, setStep] = useState(PICKS);
  const [isPlaying, setIsPlaying] = useState(false);
  const bars = useRef<number[] | null>(null);

  const all = question.choose(lambda);
  const chosen = all.slice(0, step);
  const last = chosen[chosen.length - 1];
  const before = chosen.slice(0, -1);
  const penalties = question.candidates.map((_, i) => {
    const order = chosen.indexOf(i);
    const others = order < 0 ? chosen : chosen.slice(0, order);
    return others.length ? Math.max(0, question.similarity(i, question.nearest(i, others))) : 0;
  });

  const { ref } = useCanvas({
    animate: (seconds, isStill) => {
      bars.current ??= [...penalties];
      const share = isStill ? 1 : 1 - Math.exp(-seconds * 9);
      let hasMoved = false;
      penalties.forEach((goal, i) => {
        const change = goal - bars.current![i];
        if (Math.abs(change) < 0.002) return;
        bars.current![i] += change * share;
        hasMoved = true;
      });
      return hasMoved;
    },
    draw: (c, width, height) => {
      const cell = (width - 2 * PAD) / question.candidates.length;
      const bar = Math.min(26, cell * 0.68);
      const centerOf = (i: number): number => PAD + (i + 0.5) * cell;
      const shown = bars.current ?? penalties;
      c.textBaseline = 'middle';
      c.textAlign = 'center';
      question.candidates.forEach((chunk, i) => {
        const x = centerOf(i);
        const order = chosen.indexOf(i);
        const rise = Math.max(0, question.relevance(i)) * UP;
        c.fillStyle = order >= 0 ? GOLD : ORANGE;
        c.fillRect(x - bar / 2, BASE - rise, bar, rise);
        c.fillStyle = `rgb(94 143 214 / ${order >= 0 ? 1 : 0.55})`;
        c.fillRect(x - bar / 2, BASE + 2, bar, shown[i] * DOWN);
        if (order >= 0) {
          c.fillStyle = TEXT;
          c.font = `500 16px ${MONO}`;
          c.fillText(String(order + 1), x, BASE - rise - 15);
        }
        c.font = `500 12px ${MONO}`;
        c.fillStyle = order >= 0 ? TEXT : '#9a91a3';
        c.fillText(String(pageNumber(pageOf[chunk])), x, height - 30);
        c.fillStyle = paperOf(chunk) === 'SONICS' ? PINK : TEXT;
        c.fillRect(x - bar / 2, height - 16, bar, 4);
      });
      c.fillStyle = '#5b5262';
      c.fillRect(PAD, BASE, width - 2 * PAD, 2);
      if (!before.length) return;
      const near = question.nearest(last, before);
      const bottomOf = (i: number): number => BASE + 6 + shown[i] * DOWN;
      c.strokeStyle = '#fff';
      c.lineWidth = 1.6;
      c.setLineDash([4, 5]);
      c.beginPath();
      c.moveTo(centerOf(last), bottomOf(last));
      c.quadraticCurveTo((centerOf(last) + centerOf(near)) / 2, BASE + DOWN + 40, centerOf(near), bottomOf(near));
      c.stroke();
      c.setLineDash([]);
    },
  }, [question, lambda, step]);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => setStep((value) => Math.min(PICKS, value + 1)), PAUSE);
    return () => clearInterval(timer);
  }, [isPlaying]);
  useEffect(() => {
    if (step === PICKS) setIsPlaying(false);
  }, [step]);

  const play = (): void => {
    if (!isPlaying && step === PICKS) setStep(1);
    setIsPlaying(!isPlaying);
  };
  const next = (): void => {
    setIsPlaying(false);
    setStep(step === PICKS ? 1 : step + 1);
  };
  const changeLambda = (value: number): void => {
    setIsPlaying(false);
    setLambda(value);
    setStep(PICKS);
  };

  const chunks = all.map((i) => question.candidates[i]);
  const right = chunks.filter((chunk) => paperOf(chunk) === question.paper).length;
  const found = question.found(chunks.map(textOf).join(' ')).length;
  const pairs = all.flatMap((a, i) => all.slice(0, i).map((b) => question.similarity(a, b)));
  const alike = pairs.reduce((sum, value) => sum + value, 0) / pairs.length;
  const measures: [name: string, text: string, share: number][] = [
    ['Z właściwej publikacji', `${right} z ${PICKS}`, right / PICKS],
    ['Szukane słowa we fragmentach', `${found} z ${question.keywords.length}`, found / question.keywords.length],
    ['Podobieństwo między wybranymi', decimal(alike), Math.max(0, alike)],
  ];

  return (
    <div class="panel">
      <div class="rag-picking-head">
        <p aria-live={isPlaying ? 'off' : 'polite'}>
          {before.length === 0
            ? `Pierwszy jest po prostu najbliższy pytaniu: ${placeOf(question.candidates[last])}.`
            : `Wybór ${step} z ${PICKS}: ${placeOf(question.candidates[last])}. Podobieństwo do pytania ${similarityText(question.relevance(last))}, do już wybranych ${similarityText(question.similarity(last, question.nearest(last, before)))}.`}
        </p>
        <ul>
          <li><i class="is-question" />do pytania</li>
          <li><i class="is-chosen" />do wybranych</li>
        </ul>
      </div>
      <div class="rag-picking">
        <canvas ref={ref} role="img" aria-label="Trzydziestu kandydatów, od najbardziej podobnego do pytania. Wybrane fragmenty są żółte i mają numer kolejności." />
      </div>
      <p class="note rag-picking-note">Pod słupkami jest numer strony. Biały pasek to Symbotunes, różowy to SONICS.</p>
      <div class="controls">
        <button type="button" class="button is-primary" onClick={play}>{isPlaying ? 'Pauza' : 'Wybieraj po kolei'}</button>
        <button type="button" class="button" onClick={next}>Następny</button>
        <label class="rag-lambda">
          <span>różnorodność</span>
          <input
            type="range" min="0" max="1" step="0.1" value={lambda}
            aria-label="Lambda, od różnorodności do trafności" aria-valuetext={decimal(lambda, 1)}
            onInput={(event) => changeLambda(Number(event.currentTarget.value))}
          />
          <span>trafność</span>
          <b class="mono gold">λ = {decimal(lambda, 1)}</b>
        </label>
      </div>
      <ul class="rag-measures">
        {measures.map(([name, text, share]) => (
          <li key={name}><span>{name}</span><b>{text}</b><div><i style={{ width: `${share * 100}%` }} /></div></li>
        ))}
      </ul>
    </div>
  );
}
