import { useEffect, useRef, useState } from 'preact/hooks';
import { plural } from '../lib/format';
import { Answer } from './Answer';
import { ask, findAssistant, newTurn, type Turn } from './conversation';
import { suggest } from './suggestions';

const STORED = 'assistant';
const MAX_LENGTH = 500;
/** On a phone the button would cover the first screen, so it comes after a little scrolling. */
const SCROLLED = 240;

const Mark = ({ isWorking = false }) => (
  <span class={`assistant-mark${isWorking ? ' is-working' : ''}`} aria-hidden="true"><i /><i /><i /><i /></span>
);

/** The conversation stays when the visitor goes to another page, until the tab is closed. */
function restore(): Turn[] {
  try {
    return (JSON.parse(sessionStorage.getItem(STORED) ?? '[]') as Turn[]).filter(({ isDone }) => isDone);
  } catch {
    return [];
  }
}

/** A button in the corner of every page that opens a conversation about the code. */
export default function Assistant({ email }: { email: string | null }) {
  const [repositories, setRepositories] = useState<string[] | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [isScrolled, setIsScrolled] = useState(false);
  const [draft, setDraft] = useState('');
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    setTurns(restore());
    void findAssistant().then((names) => {
      setRepositories(names);
      document.documentElement.classList.toggle('has-assistant', names !== null);
    });
    const onScroll = (): void => setIsScrolled(scrollY > SCROLLED);
    onScroll();
    addEventListener('scroll', onScroll, { passive: true });
    return () => {
      removeEventListener('scroll', onScroll);
      request.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (!repositories) return;
    try {
      sessionStorage.setItem(STORED, JSON.stringify(turns));
    } catch { /* The conversation works without it. */ }
  }, [turns]);
  // The last question stays at the top and its answer grows below.
  useEffect(() => {
    const last = [...list.current?.querySelectorAll<HTMLElement>('.assistant-turn') ?? []].at(-1);
    if (last) list.current!.scrollTop = turns.length > 1 ? last.offsetTop : 0;
  }, [turns, isOpen]);
  useEffect(() => {
    if (isOpen) input.current?.focus({ preventScroll: true });
  }, [isOpen]);

  if (!repositories) return null;

  const isBusy = turns.length > 0 && !turns[turns.length - 1].isDone;
  const send = (text: string): void => {
    const question = text.trim();
    if (!question || isBusy) return;
    request.current = new AbortController();
    setDraft('');
    setTurns([...turns, newTurn(question)]);
    void ask(turns, question, request.current.signal, (turn) => setTurns([...turns, turn]));
    input.current?.focus({ preventScroll: true });
  };
  const close = (): void => {
    setIsOpen(false);
    requestAnimationFrame(() => opener.current?.focus());
  };
  const startAgain = (): void => {
    request.current?.abort();
    setTurns([]);
    input.current?.focus();
  };

  if (!isOpen) {
    return (
      <button ref={opener} type="button" class={`assistant-open${isScrolled ? ' is-scrolled' : ''}`} aria-haspopup="dialog" onClick={() => setIsOpen(true)}>
        <Mark /><span>Zapytaj mnie</span>
      </button>
    );
  }
  const count = repositories.length;
  return (
    <section class="assistant" role="dialog" aria-label="Zapytaj mnie" onKeyDown={(event) => event.key === 'Escape' && close()}>
      <div class="assistant-head">
        <Mark />
        <div><strong>Zapytaj mnie</strong><small>Asystent AI, {count} {plural(count, 'repozytorium', 'repozytoria', 'repozytoriów')}</small></div>
        {turns.length > 0 && (
          <button type="button" aria-label="Nowa rozmowa" title="Nowa rozmowa" onClick={startAgain}>
            <svg aria-hidden="true" viewBox="0 0 20 20"><path d="M4 10a6 6 0 1 0 2-4.5L4 7.3M4 3.6v3.7h3.7" /></svg>
          </button>
        )}
        <button type="button" aria-label="Zamknij" onClick={close}>
          <svg aria-hidden="true" viewBox="0 0 20 20"><path d="M5 5l10 10M15 5L5 15" /></svg>
        </button>
      </div>
      <div class="assistant-list" ref={list}>
        {turns.length === 0 && (
          <div class="assistant-hello">
            <h2>O co chcesz zapytać?</h2>
            <p>Szukam odpowiedzi w swoich projektach i pokazuję miejsce w kodzie, z którego pochodzi.</p>
          </div>
        )}
        {turns.map((turn, i) => (
          <div key={i} class="assistant-turn">
            <p class="assistant-question">{turn.question}</p>
            <p class="assistant-status" role="status">{turn.status && <>{!turn.isDone && <Mark isWorking />}<span>{turn.status}</span></>}</p>
            <Answer turn={turn} email={email} />
          </div>
        ))}
        {!isBusy && (
          <div class="assistant-suggestions">
            {suggest(location.pathname, repositories, turns.map(({ question }) => question)).map((text) => (
              <button key={text} type="button" onClick={() => send(text)}>{text}</button>
            ))}
          </div>
        )}
      </div>
      <form onSubmit={(event) => { event.preventDefault(); send(draft); }}>
        <input
          ref={input} value={draft} maxLength={MAX_LENGTH} autocomplete="off" aria-label="Twoje pytanie"
          placeholder="Zapytaj o projekt albo technologię" onInput={(event) => setDraft(event.currentTarget.value)}
        />
        <button type="submit" aria-label="Wyślij" disabled={isBusy}>
          <svg aria-hidden="true" viewBox="0 0 20 20"><path d="M10 16V4M4.5 9.5L10 4l5.5 5.5" /></svg>
        </button>
        <small>Odpowiada AI i może się mylić. Pytanie trafia do OpenAI.</small>
      </form>
    </section>
  );
}
