/** Runs the search in a separate thread, so the page stays responsive. */
import { Board, type Side } from './engine/board';
import { type Algorithm, analyse, type Analysis } from './engine/search';

export interface SearchRequest {
  id: number;
  squares: Int8Array;
  castling: number;
  enPassant: number;
  side: Side;
  depth: number;
  algorithm: Algorithm;
}

export interface SearchReply {
  id: number;
  analysis: Analysis;
}

self.onmessage = ({ data }: MessageEvent<SearchRequest>) => {
  const board = new Board();
  board.squares.set(data.squares);
  board.castling = data.castling;
  board.enPassant = data.enPassant;
  const analysis = analyse(board, data.depth, data.side, data.algorithm);
  self.postMessage({ id: data.id, analysis } satisfies SearchReply);
};
