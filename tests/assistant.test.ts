import { describe, expect, it } from 'vitest';
import { change, newTurn, parseAnswer, readEvents } from '../src/assistant/conversation';
import { suggest } from '../src/assistant/suggestions';

describe('answers', () => {
  it('numbers sources in the order of the text and leaves out made up ones', () => {
    const [line] = parseAnswer('Tak [34], też [7] i [34]. Nie [99].', [34, 7]);
    expect(line.parts.flatMap((part) => (part.kind === 'source' ? [part.place] : []))).toEqual([0, 1, 0]);
  });

  it('recognises lists and marks', () => {
    expect(parseAnswer('**Szachy**:\n\n- funkcja `alphabeta`', [])).toEqual([
      { isItem: false, parts: [{ kind: 'bold', text: 'Szachy' }, { kind: 'text', text: ':' }] },
      { isItem: true, parts: [{ kind: 'text', text: 'funkcja ' }, { kind: 'code', text: 'alphabeta' }] },
    ]);
  });

  it('never shows marks that are still being written', () => {
    const whole = 'W **projekcie** jest `kod`.\n[contact] ';
    for (let length = 1; length <= whole.length; length++) {
      const text = parseAnswer(whole.slice(0, length), null).flatMap(({ parts }) => parts.map((part) => ('text' in part ? part.text : ''))).join('');
      expect(text).not.toMatch(/\*\*|`|\[/);
    }
  });
});

it('reads events cut in any place', async () => {
  const bytes = new TextEncoder().encode('data: {"type":"text","text":"źródło"}\n\ndata: {"type":"clear"}\n\n');
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      bytes.forEach((byte) => controller.enqueue(Uint8Array.of(byte)));
      controller.close();
    },
  });
  const events = [];
  for await (const event of readEvents(body)) events.push(event);
  expect(events).toEqual([{ type: 'text', text: 'źródło' }, { type: 'clear' }]);
});

it('forgets words written before a search', () => {
  const turn = change(change(newTurn('Jak?'), { type: 'text', text: 'Poszukam' }), { type: 'clear' });
  expect(turn.answer).toBe('');
});

it('suggests questions about the open page and known code', () => {
  const known = ['MusicSamplesGenerator', 'Chess-vs-AI-Player'];
  expect(suggest('/projekty/szachy.html', known, [])[0]).toContain('szachach');
  expect(suggest('/projekty/rag.html', known, []).join()).not.toContain('RAG');
  expect(suggest('/', known, ['Czy piszesz testy?'])).not.toContain('Czy piszesz testy?');
});
