/** Talks to the assistant on the server and prepares its answers for the page. */

export interface Source {
  number: number;
  repo: string;
  path: string;
  name: string;
  text: string;
  start: number | null;
  end: number | null;
  link: string;
}

export interface Turn {
  question: string;
  answer: string;
  /** What the assistant is doing now, or an error after which there is no answer. */
  status: string;
  sources: Source[];
  hasContact: boolean;
  isDone: boolean;
}

type Event =
  | { type: 'search'; query: string }
  | { type: 'open'; path: string }
  | { type: 'text'; text: string }
  | { type: 'clear' }
  | { type: 'sources'; sources: Source[]; contact: boolean }
  | { type: 'error' };

/** Passed to the assistant by the server, see "Asystent" in README.md. */
const ADDRESS = '/asystent';
const FAILURE = 'Nie udało się przygotować odpowiedzi. Spróbuj za chwilę.';
const EARLIER = 3;

export const newTurn = (question: string): Turn =>
  ({ question, answer: '', status: 'Zastanawiam się, czego szukać', sources: [], hasContact: false, isDone: false });

/** Names of the repositories it knows, or null when it does not work now. */
export async function findAssistant(): Promise<string[] | null> {
  try {
    const response = await fetch(`${ADDRESS}/health`);
    return response.ok ? (await response.json()).repositories : null;
  } catch {
    return null;
  }
}

export function change(turn: Turn, event: Event): Turn {
  switch (event.type) {
    case 'search': return { ...turn, status: `Szukam: ${event.query}` };
    case 'open': return { ...turn, status: event.path ? `Czytam: ${event.path.split('/').at(-1)}` : turn.status };
    case 'text': return { ...turn, status: '', answer: turn.answer + event.text };
    case 'clear': return { ...turn, answer: '' };
    case 'sources': return { ...turn, status: '', sources: event.sources, hasContact: event.contact, isDone: true };
    case 'error': return { ...turn, status: FAILURE, answer: '', isDone: true };
  }
}

/** Splits a stream into events, which may come in parts of any size. */
export async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<Event> {
  const reader = body.pipeThrough(new TextDecoderStream() as ReadableWritablePair<string, Uint8Array>).getReader();
  let waiting = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    const parts = (waiting + value).split('\n\n');
    waiting = parts.pop()!;
    for (const part of parts) yield JSON.parse(part.slice('data: '.length));
  }
}

/** Asks a question and reports every change of the turn. */
export async function ask(earlier: readonly Turn[], question: string, signal: AbortSignal, onChange: (turn: Turn) => void): Promise<void> {
  let turn = newTurn(question);
  const update = (next: Turn): void => {
    turn = next;
    if (!signal.aborted) onChange(turn);
  };
  try {
    const response = await fetch(`${ADDRESS}/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: question,
        earlier: earlier.filter(({ answer }) => answer).slice(-EARLIER).map(({ question, answer }) => ({ question, answer })),
      }),
      signal,
    });
    if (!response.ok || !response.body) {
      const { detail } = await response.json();
      update({ ...turn, status: typeof detail === 'string' ? detail : FAILURE, isDone: true });
      return;
    }
    for await (const event of readEvents(response.body)) update(change(turn, event));
    if (!turn.isDone) update(change(turn, { type: 'error' }));
  } catch {
    update(change(turn, { type: 'error' }));
  }
}

/** Code without the indentation shared by all its lines. */
export function withoutIndent(code: string): string {
  const lines = code.split('\n');
  const indent = Math.min(...lines.filter((line) => line.trim()).map((line) => line.search(/\S/)));
  return lines.map((line) => line.slice(indent)).join('\n');
}

export type Part = { kind: 'text' | 'bold' | 'code'; text: string } | { kind: 'source'; place: number };
export interface Line {
  isItem: boolean;
  parts: Part[];
}

const PIECES = /(`[^`]+`|\*\*[^*]+\*\*|[ \u00a0]?\[\d+\])/;

/**
 * Cuts an answer into lines and marked pieces. Nothing in it is treated as HTML.
 * Sources get places 0, 1, 2… in the order of the text. Before the answer is ready all
 * are shown, and then only those that the server confirmed.
 */
export function parseAnswer(answer: string, known: readonly number[] | null): Line[] {
  const order: number[] = known ? [...known] : [];
  const toPart = (piece: string): Part[] => {
    const number = Number(/^[ \u00a0]?\[(\d+)\]$/.exec(piece)?.[1] ?? NaN);
    if (!Number.isNaN(number)) {
      if (!order.includes(number)) {
        if (known) return [];
        order.push(number);
      }
      return [{ kind: 'source', place: order.indexOf(number) }];
    }
    if (/^`[^`]+`$/.test(piece)) return [{ kind: 'code', text: piece.slice(1, -1) }];
    if (/^\*\*[^*]+\*\*$/.test(piece)) return [{ kind: 'bold', text: piece.slice(2, -2) }];
    // A mark without its end is still being written.
    return piece ? [{ kind: 'text', text: piece.replace(/\*\*|`/g, '') }] : [];
  };
  return answer
    .replace('[contact]', '')
    .replace(/\s*\[(c(o(n(t(a(ct?)?)?)?)?)?)?$/, '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && line !== '-')
    .map((line) => {
      const isItem = /^[-*] /.test(line);
      return { isItem, parts: (isItem ? line.slice(2) : line).split(PIECES).flatMap(toPart) };
    });
}
