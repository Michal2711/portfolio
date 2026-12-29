import { describe, expect, it } from 'vitest';
import { Board, type Side } from '../src/projects/chess/engine/board';
import { Game } from '../src/projects/chess/engine/game';
import { analyse, type Algorithm } from '../src/projects/chess/engine/search';
import { TRACE_POSITION, traceSearch } from '../src/projects/chess/trace';
import games from './chess.fixtures.json';

interface Search { algorithm: string; depth: number; positions: number; score: number; best: number[]; work: number[] }
interface Step { legal: number[][]; searches?: Search[]; played: number; name: string }

function perft(board: Board, depth: number, side: Side): number {
  const moves = board.legalMoves(side);
  if (depth === 1) return moves.length;
  return moves.reduce((sum, move) => {
    board.make(move);
    const nodes = perft(board, depth - 1, -side as Side);
    board.undo();
    return sum + nodes;
  }, 0);
}

describe('chess engine', () => {
  // Reference values: https://www.chessprogramming.org/Perft_Results
  it.each([
    ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 4, 197_281],
    ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 3, 97_862],
    ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 4, 43_238],
    ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 3, 62_379],
  ])('finds every legal move of %s', (fen, depth, nodes) => {
    expect(perft(Board.fromFen(fen), depth, 1)).toBe(nodes);
  });

  it.each((games as Step[][]).map((steps, index) => [index, steps] as const))(
    'behaves like the Python engine in game %i', (_, steps) => {
      const game = new Game();
      for (const step of steps) {
        const before = [...game.board.squares];
        expect(game.legal.map((m) => [m.from, m.to, m.promotion])).toEqual(step.legal);
        for (const search of step.searches ?? []) {
          const result = analyse(game.board, search.depth, game.turn, search.algorithm as Algorithm);
          expect(result.positions).toBe(search.positions);
          expect(result.best.score).toBe(search.score);
          expect([result.best.move.from, result.best.move.to]).toEqual(search.best);
          expect(result.rootMoves.map((r) => r.positions)).toEqual(search.work);
        }
        expect([...game.board.squares]).toEqual(before);
        game.play(game.legal[step.played]);
        expect(game.history.at(-1)?.name).toBe(step.name);
      }
    });

  it('takes back a whole game', () => {
    const game = new Game();
    for (const step of (games as Step[][])[0]) game.play(game.legal[step.played]);
    while (game.history.length) game.undo();
    expect(game.board).toEqual(new Board());
  });
});

describe('step by step search', () => {
  it('finds the same move as the engine', () => {
    const { best } = traceSearch(TRACE_POSITION);
    expect(best).toBe(analyse(Board.fromFen(TRACE_POSITION), 2, -1).best.score);
  });
});
