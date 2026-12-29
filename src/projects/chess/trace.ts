/** Records a search two moves deep: the computer's move and the replies to it. */
import { Board, type Side } from './engine/board';
import { moveName } from './engine/game';
import { ordered, quiescence, type Stats } from './engine/search';

/** The position used for the measurements in the repository. Black is to move. */
export const TRACE_POSITION = 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 b - - 0 7';

export const TRACE_CODE = [
  'for move in sorted(moves, key=_move_priority, reverse=True):',
  '    undo = board.make(move)',
  '    score, _ = alphabeta(',
  '        board, depth - 1, side.opponent, alpha, beta, …)',
  '    board.undo(undo)',
  '    if side is Color.WHITE and score > alpha:',
  '        alpha, best_move = score, move',
  '    elif side is Color.BLACK and score < beta:',
  '        beta, best_move = score, move',
  '    if alpha >= beta:',
  '        break',
] as const;

export interface TraceEvent {
  row: number;
  reply: number;
  lines: readonly number[];
  score: number;
  alpha: number;
  beta: number;
  /** Replies skipped from here on, when the row is cut. */
  skipped: number;
}

export interface TraceRow {
  move: string;
  replies: string[];
  /** Number of replies, also the ones that were not searched. */
  count: number;
  scores: number[];
}

export function traceSearch(fen: string): { events: TraceEvent[]; rows: TraceRow[]; best: number } {
  const board = Board.fromFen(fen);
  const events: TraceEvent[] = [];
  const rows: TraceRow[] = [];
  const stats: Stats = { positions: 0 };
  let beta = Infinity;
  ordered(board.legalMoves(-1)).forEach((move, row) => {
    const name = moveName(board, move);
    board.make(move);
    const replies = ordered(board.legalMoves(1));
    const record: TraceRow = { move: name, replies: [], count: replies.length, scores: [] };
    let alpha = -Infinity;
    for (const [reply, next] of replies.entries()) {
      record.replies.push(moveName(board, next));
      board.make(next);
      const score = quiescence(board, -1 as Side, alpha, beta, stats);
      board.undo();
      record.scores.push(score);
      const event = { row, reply, score, beta, skipped: 0 };
      events.push({ ...event, lines: [1, 2, 3, 4], alpha });
      if (score > alpha) {
        alpha = score;
        events.push({ ...event, lines: [5, 6], alpha });
      }
      if (alpha >= beta) {
        events.push({ ...event, lines: [9, 10], alpha, skipped: replies.length - reply - 1 });
        break;
      }
    }
    board.undo();
    rows.push(record);
    beta = Math.min(beta, alpha);
  });
  return { events, rows, best: beta };
}
