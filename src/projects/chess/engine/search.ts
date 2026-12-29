/** Port of `chess_ai/engine/search.py`. White maximizes the score, Black minimizes it. */
import { Board, PAWN, isPromotion, type Move, type Side } from './board';

export type Algorithm = 'alphabeta' | 'minimax';

/** Work spent on one of the moves of the searched position. */
export interface RootMove {
  move: Move;
  positions: number;
  score: number;
  /** Better than every move searched before it. */
  isBest: boolean;
}

export interface Analysis {
  best: RootMove;
  rootMoves: RootMove[];
  positions: number;
  seconds: number;
}

export interface Stats {
  positions: number;
}

export const MATE_SCORE = 1_000_000;

const PIECE_VALUES = [0, 100, 320, 330, 500, 900, 0];
// Bonus for each step towards the center; the king is safer near the edge.
const CENTER_BONUS = [0, 5, 10, 5, 0, 2, -10];
const STEPS_FROM_EDGE = Array.from({ length: 64 }, (_, s) => Math.min(s >> 3, s & 7, 7 - (s >> 3), 7 - (s & 7)));

/** Material balance plus a small bonus for central pieces, in centipawns. */
export function evaluate(board: Board): number {
  let score = 0;
  for (let square = 0; square < 64; square++) {
    const piece = board.squares[square];
    if (!piece) continue;
    const kind = Math.abs(piece);
    score += Math.sign(piece) * (PIECE_VALUES[kind] + CENTER_BONUS[kind] * STEPS_FROM_EDGE[square]);
  }
  return score;
}

/** Remaining depth makes a faster checkmate score higher. */
function finalScore(board: Board, side: Side, depth: number): number {
  return board.isInCheck(side) ? -side * (MATE_SCORE + depth) : 0;
}

function priority(move: Move): number {
  let value = 0;
  if (move.captured) value += 10 * PIECE_VALUES[Math.abs(move.captured)] - PIECE_VALUES[Math.abs(move.piece)];
  if (Math.abs(move.piece) === PAWN && isPromotion(move.piece, move.to)) value += PIECE_VALUES[move.promotion];
  return value;
}

/** Promising moves first, so alpha-beta can skip more branches. */
export const ordered = (moves: Move[]): Move[] => moves.sort((a, b) => priority(b) - priority(a));

/** Plays out captures, so a position is not scored in the middle of an exchange. */
export function quiescence(board: Board, side: Side, alpha: number, beta: number, stats: Stats): number {
  stats.positions++;
  const score = evaluate(board);
  if (side > 0) alpha = Math.max(alpha, score);
  else beta = Math.min(beta, score);
  if (alpha < beta) {
    for (const move of ordered(board.legalCaptures(side))) {
      board.make(move);
      const reply = quiescence(board, -side as Side, alpha, beta, stats);
      board.undo();
      if (side > 0) alpha = Math.max(alpha, reply);
      else beta = Math.min(beta, reply);
      if (alpha >= beta) break;
    }
  }
  return side > 0 ? alpha : beta;
}

export function minimax(board: Board, depth: number, side: Side, stats: Stats): number {
  if (depth === 0) {
    stats.positions++;
    return evaluate(board);
  }
  const moves = board.legalMoves(side);
  if (!moves.length) return finalScore(board, side, depth);
  let best = -side * Infinity;
  for (const move of moves) {
    board.make(move);
    const score = minimax(board, depth - 1, -side as Side, stats);
    board.undo();
    if ((score - best) * side > 0) best = score;
  }
  return best;
}

export function alphabeta(
  board: Board, depth: number, side: Side, alpha: number, beta: number, stats: Stats,
): number {
  if (depth === 0) return quiescence(board, side, alpha, beta, stats);
  const moves = board.legalMoves(side);
  if (!moves.length) return finalScore(board, side, depth);
  for (const move of ordered(moves)) {
    board.make(move);
    const score = alphabeta(board, depth - 1, -side as Side, alpha, beta, stats);
    board.undo();
    if (side > 0) alpha = Math.max(alpha, score);
    else beta = Math.min(beta, score);
    if (alpha >= beta) break;
  }
  return side > 0 ? alpha : beta;
}

/** Searches the position and reports the work on every move. Needs a legal move. */
export function analyse(board: Board, depth: number, side: Side, algorithm: Algorithm = 'alphabeta'): Analysis {
  const started = performance.now();
  const prunes = algorithm === 'alphabeta';
  const stats: Stats = { positions: 0 };
  const moves = board.legalMoves(side);
  if (prunes) ordered(moves);

  let alpha = -Infinity;
  let beta = Infinity;
  let best: RootMove | undefined;
  const rootMoves = moves.map((move): RootMove => {
    const before = stats.positions;
    board.make(move);
    const score = prunes
      ? alphabeta(board, depth - 1, -side as Side, alpha, beta, stats)
      : minimax(board, depth - 1, -side as Side, stats);
    board.undo();
    const isBest = side > 0 ? score > alpha : score < beta;
    const rootMove = { move, positions: stats.positions - before, score, isBest };
    if (isBest) {
      best = rootMove;
      if (side > 0) alpha = score;
      else beta = score;
    }
    return rootMove;
  });
  if (!best) throw new Error('no legal move to analyse');
  return { best, rootMoves, positions: stats.positions, seconds: (performance.now() - started) / 1000 };
}
