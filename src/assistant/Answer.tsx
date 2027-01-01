import { useEffect, useRef, useState } from 'preact/hooks';
import { type Part, parseAnswer, type Turn, withoutIndent } from './conversation';

/** An answer with numbers that open the code it comes from. */
export function Answer({ turn, email }: { turn: Turn; email: string | null }) {
  const [opened, setOpened] = useState(-1);
  const list = useRef<HTMLOListElement>(null);
  const { answer, sources, hasContact, isDone } = turn;
  const lines = parseAnswer(answer, isDone ? sources.map(({ number }) => number) : null);

  useEffect(() => {
    if (opened >= 0) list.current?.children[opened]?.scrollIntoView({ block: 'nearest' });
  }, [opened]);

  const show = (part: Part, i: number) => {
    if ('place' in part) {
      return (
        <button key={i} type="button" disabled={!isDone} aria-label={`Pokaż źródło ${part.place + 1}`} onClick={() => setOpened(part.place)}>
          {part.place + 1}
        </button>
      );
    }
    if (part.kind === 'bold') return <strong key={i}>{part.text}</strong>;
    if (part.kind === 'code') return <code key={i}>{part.text}</code>;
    return part.text;
  };
  return (
    <>
      <div class="assistant-answer" aria-live="polite" aria-busy={!isDone}>
        {lines.map(({ isItem, parts }, i) => <p key={i} class={isItem ? 'is-item' : undefined}>{parts.map(show)}</p>)}
      </div>
      {hasContact && email && <a class="button is-primary" href={`mailto:${email}`}>Napisz do mnie</a>}
      {sources.length > 0 && (
        <ol class="assistant-sources" ref={list}>
          {sources.map(({ repo, path, text, start, end, link }, i) => (
            <li key={link}>
              <button type="button" aria-expanded={i === opened} onClick={() => setOpened(i === opened ? -1 : i)}>
                <b>{i + 1}</b>
                <span>{path.split('/').at(-1)}<small>{repo}{start && <>, <span>wiersze {start}–{end}</span></>}</small></span>
                <svg aria-hidden="true" viewBox="0 0 16 16"><path d="M4 6l4 4 4-4" /></svg>
              </button>
              {i === opened && <><pre tabIndex={0}>{withoutIndent(text)}</pre><a href={link} target="_blank" rel="noopener">Otwórz na GitHubie</a></>}
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
