/** LangChain's RecursiveCharacterTextSplitter, which also remembers where each chunk was. */
export type Span = readonly [start: number, end: number];

const SEPARATORS = ['\n\n', '\n', '.', ' '];
const isSpace = (char: string): boolean => /\s/.test(char);

export function splitText(text: string, size: number, overlap: number): Span[] {
  const chunks: Span[] = [];

  const save = (pieces: readonly Span[]): void => {
    if (!pieces.length) return;
    let [start, end] = [pieces[0][0], pieces[pieces.length - 1][1]];
    while (start < end && isSpace(text[start])) start++;
    while (end > start && isSpace(text[end - 1])) end--;
    if (end > start) chunks.push([start, end]);
  };

  /** Joins small pieces into chunks. The next chunk starts with the last pieces of the previous one. */
  const merge = (pieces: readonly Span[]): void => {
    let current: Span[] = [];
    let total = 0;
    for (const piece of pieces) {
      const length = piece[1] - piece[0];
      if (total + length > size) {
        save(current);
        while (total > overlap || (total + length > size && total > 0)) {
          total -= current[0][1] - current[0][0];
          current = current.slice(1);
        }
      }
      current.push(piece);
      total += length;
    }
    save(current);
  };

  const split = (start: number, end: number, separators: readonly string[]): void => {
    const part = text.slice(start, end);
    const first = separators.findIndex((separator) => part.includes(separator));
    const index = first < 0 ? separators.length - 1 : first;
    const separator = separators[index];
    const cuts = [start];
    for (let at = part.indexOf(separator); at >= 0; at = part.indexOf(separator, at + separator.length)) {
      if (at > 0) cuts.push(start + at);
    }
    cuts.push(end);

    let small: Span[] = [];
    for (let i = 0; i + 1 < cuts.length; i++) {
      const piece: Span = [cuts[i], cuts[i + 1]];
      if (piece[1] - piece[0] < size) {
        small.push(piece);
        continue;
      }
      merge(small);
      small = [];
      const rest = separators.slice(index + 1);
      if (rest.length) split(piece[0], piece[1], rest);
      else chunks.push(piece);
    }
    merge(small);
  };

  split(0, text.length, SEPARATORS);
  return chunks;
}

export interface Piece {
  text: string;
  /** Chunks that contain this piece. Two or more mean an overlap. */
  owners: number[];
  isStart: boolean;
}

/** Cuts the text at every start and end of a chunk. */
export function pieces(text: string, chunks: readonly Span[]): Piece[] {
  const edges = [...new Set([0, text.length, ...chunks.flat()])].sort((a, b) => a - b);
  return edges.slice(0, -1).map((start, i) => {
    const end = edges[i + 1];
    const owners = chunks.flatMap(([from, to], chunk) => (from <= start && to >= end ? [chunk] : []));
    return { text: text.slice(start, end), owners, isStart: owners.length === 1 && chunks[owners[0]][0] === start };
  });
}
