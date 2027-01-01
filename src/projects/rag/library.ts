/** Two papers cut into 265 chunks, six questions and the search that connects them. */
import { decimal } from '../../lib/format';
import data from './data.json';

export type Box = readonly [x: number, y: number, width: number, height: number];

/** Boxes are in thousandths of a page, similarities in thousandths. */
export const SCALE = 1000;
export const SYMBOTUNES_PAGES = 3;
export const PICKS = 8;
/** LangChain's default, used by the project. */
export const LAMBDA = 0.5;

const unpack = (packed: string): ArrayBuffer => Uint8Array.from(atob(packed), (char) => char.charCodeAt(0)).buffer;

export const pageOf: readonly number[] = data.pageOf;
export const pictures = data.pictures as unknown as readonly (readonly Box[])[];
export const sample: string = data.sample;
export const toolPicks = data.tools;
const texts: Readonly<Record<string, string>> = data.texts;

function unpackBoxes(): Box[][] {
  const values = new Uint16Array(unpack(data.boxes));
  let place = 0;
  return data.boxCounts.map((count) =>
    Array.from({ length: count }, () => [...values.subarray(place, (place += 4))] as unknown as Box));
}
export const boxes: readonly (readonly Box[])[] = unpackBoxes();
export const chunksOn: readonly number[][] = pictures.map((_, page) => pageOf.flatMap((at, chunk) => (at === page ? [chunk] : [])));

export type Paper = 'Symbotunes' | 'SONICS';
export const paperOf = (chunk: number): Paper => (pageOf[chunk] < SYMBOTUNES_PAGES ? 'Symbotunes' : 'SONICS');
export const pageNumber = (page: number): number => (page < SYMBOTUNES_PAGES ? page + 1 : page - SYMBOTUNES_PAGES + 1);
export const placeOf = (chunk: number): string => `${paperOf(chunk)}, strona ${pageNumber(pageOf[chunk])}`;
/** Text of a chunk without the line breaks and hyphens of the printed page. */
export const textOf = (chunk: number): string => texts[chunk].replace(/-\n/g, '').replace(/\n(?![•\d])/g, ' ');

const TITLES: readonly (readonly [string, Paper])[] = [
  ['Jakie modele generatywne są w Symbotunes?', 'Symbotunes'],
  ['Na jakich zbiorach uczą się modele Symbotunes?', 'Symbotunes'],
  ['Czym jest zbiór SONICS i jaki problem rozwiązuje?', 'SONICS'],
  ['Czym jest SpecTTTra i jak działa?', 'SONICS'],
  ['Jakimi miarami ocenia się wykrywanie w SONICS?', 'SONICS'],
  ['Jakie narzędzia stworzyły fałszywe piosenki w SONICS?', 'SONICS'],
];

export class Question {
  readonly title: string;
  readonly paper: Paper;
  readonly keywords: readonly string[];
  readonly answer: string;
  readonly judge: number;
  readonly candidates: readonly number[];
  /** Chosen by the retriever of the project, from the most similar one. */
  readonly picks: readonly number[];
  readonly scores: readonly number[];
  private readonly alike: Int16Array;

  constructor(index: number) {
    const source = data.questions[index];
    [this.title, this.paper] = TITLES[index];
    this.keywords = source.keywords;
    this.answer = source.answer.replace(/\*\*|#{2,} |\\\[ ?| ?\\\]/g, '');
    this.judge = source.judge;
    this.candidates = source.candidates;
    this.picks = source.picks;
    this.scores = Array.from(new Int16Array(unpack(source.scores)), (score) => score / SCALE);
    this.alike = new Int16Array(unpack(source.alike));
  }

  /** Similarity of a candidate to the question. */
  relevance(candidate: number): number {
    return this.scores[this.candidates[candidate]];
  }

  /** Similarity of two candidates to each other. */
  similarity(a: number, b: number): number {
    if (a === b) return 1;
    const [low, high] = a < b ? [a, b] : [b, a];
    return this.alike[(high * (high - 1)) / 2 + low] / SCALE;
  }

  /** The chosen candidate most like this one. */
  nearest(candidate: number, chosen: readonly number[]): number {
    return chosen.reduce((best, other) => (this.similarity(candidate, other) > this.similarity(candidate, best) ? other : best));
  }

  /** Maximal marginal relevance: near the question, but unlike what is already chosen. */
  choose(lambda: number, count = PICKS): number[] {
    const chosen = [0];
    const value = (candidate: number): number =>
      lambda * this.relevance(candidate) - (1 - lambda) * this.similarity(candidate, this.nearest(candidate, chosen));
    while (chosen.length < count) {
      const rest = this.candidates.map((_, i) => i).filter((i) => !chosen.includes(i));
      chosen.push(rest.reduce((best, next) => (value(next) > value(best) ? next : best)));
    }
    return chosen;
  }

  /** The choice with the most looked for words. The most similar one often only talks about the subject. */
  get bestPick(): number {
    const counts = this.picks.map((chunk) => this.found(textOf(chunk)).length);
    return counts.indexOf(Math.max(...counts));
  }

  found(text: string): string[] {
    return this.keywords.filter((keyword) => new RegExp(pattern(keyword), 'i').test(text));
  }

  /** A text cut into pieces, with the looked for words marked. */
  marked(whole: string): { text: string; isKeyword: boolean }[] {
    const words = [...this.keywords].sort((a, b) => b.length - a.length).map(pattern).join('|');
    return whole.split(new RegExp(`(${words})`, 'gi')).map((text, i) => ({ text, isKeyword: i % 2 === 1 }));
  }
}

/** A keyword must start a word, or "Udio" would be found in "audio". */
const pattern = (keyword: string): string => `(?<![A-Za-z])${keyword.replace(/[-.*+?^${}()|[\]\\]/g, '\\$&')}`;

export const questions: readonly Question[] = TITLES.map((_, index) => new Question(index));

export const similarityText = (value: number): string => decimal(value);
