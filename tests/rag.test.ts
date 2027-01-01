import { describe, expect, it } from 'vitest';
import { LAMBDA, pageOf, paperOf, questions, sample, textOf } from '../src/projects/rag/library';
import { pieces, splitText } from '../src/projects/rag/splitter';
import fixtures from './rag.fixtures.json';

const chunksOf = (size: number, overlap: number): string[] =>
  splitText(sample, size, overlap).map(([start, end]) => sample.slice(start, end));

describe('search', () => {
  it('chooses the same chunks as the retriever of the project', () => {
    for (const question of questions) {
      const chosen = question.choose(LAMBDA).map((i) => question.candidates[i]);
      expect(new Set(chosen)).toEqual(new Set(question.picks));
    }
  });

  it('has the numbers given on the page', () => {
    const right = (lambda: number): number => questions.reduce((sum, question) =>
      sum + question.choose(lambda).filter((i) => paperOf(question.candidates[i]) === question.paper).length, 0);
    expect(pageOf).toHaveLength(265);
    expect(right(LAMBDA)).toBe(39);
    expect(right(0.9)).toBe(48);
  });
});

describe('splitting', () => {
  it('cuts the text like LangChain', () => {
    for (const { size, overlap, chunks } of fixtures) expect(chunksOf(size, overlap)).toEqual(chunks);
  });

  it('keeps the whole text in the pieces', () => {
    expect(pieces(sample, splitText(sample, 500, 50)).map(({ text }) => text).join('')).toBe(sample);
  });
});

it('does not find Udio in audio', () => {
  expect(questions[2].found(questions[2].answer)).toEqual(['SONICS', 'fake', 'detection']);
});

it('opens the chunk with the datasets, not the most similar one', () => {
  const { picks, bestPick, scores } = questions[1];
  expect(textOf(picks[bestPick])).toContain('LAKH');
  expect(scores[picks[bestPick]]).toBeLessThan(scores[picks[0]]);
});
