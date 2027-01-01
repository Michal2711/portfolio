import { useRef, useState } from 'preact/hooks';
import { useCanvas } from '../../lib/useCanvas';
import { pageOf, placeOf, questions, similarityText, textOf } from './library';
import { areaOf, arrange, drawStack, drawThread, Glow, type Sheet } from './stack';

const COLUMNS = 9;
/** Heights of the list in global.css, where the threads must end. */
const LIST_HEAD = 48;
const LIST_ROW = 68;
const LONG_TEXT = 380;

/** The first chosen chunk that reads like a text, not like a table or a page footer. */
const firstReadable = (index: number): number =>
  Math.max(0, questions[index].picks.findIndex((chunk) => {
    const text = textOf(chunk);
    return text.length > LONG_TEXT && (text.match(/\d/g)?.length ?? 0) < 40;
  }));

interface Props {
  index: number;
  onIndex: (index: number) => void;
}

/** All pages of both papers, lit up by a question. */
export function Search({ index, onIndex }: Props) {
  const [chosen, setChosen] = useState(() => firstReadable(index));
  const [hovered, setHovered] = useState(-1);
  const glow = useRef(new Glow());
  const sheets = useRef<Sheet[]>([]);
  const list = useRef<HTMLDivElement>(null);
  const question = questions[index];
  const focus = question.picks[chosen];

  const { ref, locate } = useCanvas({
    animate: (seconds, isStill) => glow.current.step(question.scores, seconds, isStill),
    draw: (c, width, height) => {
      sheets.current = arrange(width, height, COLUMNS, LIST_HEAD);
      drawStack(c, sheets.current, { light: glow.current.light, picks: glow.current.picks(question.picks), focus, hovered });
      if (list.current?.offsetTop !== ref.current?.parentElement?.offsetTop) return;
      question.picks.forEach((chunk, i) => {
        const end = LIST_HEAD + LIST_ROW * (i + 0.5);
        drawThread(c, areaOf(sheets.current, chunk), width, height, end, glow.current.thread(i), chunk === focus);
      });
    },
  }, [index, chosen, hovered]);

  const pageAt = (event: MouseEvent): number => {
    const [x, y] = locate(event);
    return sheets.current.findIndex(([left, top, width, height]) => x >= left - 4 && x <= left + width + 4 && y >= top && y <= top + height + 14);
  };
  const ask = (next: number): void => {
    glow.current.restart();
    setChosen(firstReadable(next));
    onIndex(next);
  };
  /** Clicking a page again goes to its next chosen chunk. */
  const choosePage = (event: MouseEvent): void => {
    const page = pageAt(event);
    const here = question.picks.flatMap((chunk, i) => (pageOf[chunk] === page ? [i] : []));
    if (here.length) setChosen(here[(here.indexOf(chosen) + 1) % here.length]);
  };

  return (
    <div class="panel">
      <div class="rag-questions" role="group" aria-label="Pytanie">
        {questions.map(({ title }, i) => (
          <button key={title} type="button" aria-pressed={i === index} onClick={() => ask(i)}>{title}</button>
        ))}
      </div>
      <div class="rag-stage">
        <div class="rag-pages">
          <canvas
            ref={ref}
            role="img"
            aria-label="34 strony dwóch publikacji. Im jaśniejszy tekst, tym bliżej pytania. Osiem wybranych fragmentów ma żółte tło, a ich lista jest obok."
            onMouseMove={(event) => setHovered(pageAt(event))}
            onMouseLeave={() => setHovered(-1)}
            onClick={choosePage}
          />
        </div>
        <div class="rag-list" ref={list}>
          <p><span>Wybrane fragmenty</span><span>podobieństwo</span></p>
          {question.picks.map((chunk, i) => (
            <button key={chunk} type="button" aria-pressed={i === chosen} onClick={() => setChosen(i)}>
              <span><strong>{placeOf(chunk)}</strong><small lang="en">{textOf(chunk).slice(0, 80)}</small></span>
              <b>{similarityText(question.scores[chunk])}</b>
            </button>
          ))}
        </div>
      </div>
      <div class="rag-texts">
        <div aria-live="polite">
          <h2>{placeOf(focus)}</h2>
          <p lang="en" class="is-soft">{textOf(focus)}</p>
        </div>
        <div>
          <h2>Odpowiedź agenta</h2>
          <p lang="en" tabIndex={0}>
            {question.markedAnswer().map(({ text, isKeyword }, i) => (isKeyword ? <mark key={i}>{text}</mark> : text))}
          </p>
        </div>
      </div>
    </div>
  );
}
