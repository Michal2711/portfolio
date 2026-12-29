/** Port of `chess_ai/game.py` and `notation.py`: turn, history, result and move names. */
import { Board, KING, PAWN, isPromotion, type Move, type Side } from './board';

const LETTERS = ['', '', 'S', 'G', 'W', 'H', 'K'];

export interface PlayedMove {
  move: Move;
  name: string;
}

export const squareName = (square: number): string => 'abcdefgh'[square & 7] + (8 - (square >> 3));

/** Names a legal move that has not been played yet, without check marks. */
export function moveName(board: Board, move: Move): string {
  const { from, to, piece } = move;
  const kind = Math.abs(piece);
  if (kind === KING && Math.abs(to - from) === 2) return to > from ? 'O-O' : 'O-O-O';
  const origin = squareName(from);
  let prefix = LETTERS[kind];
  if (kind === PAWN) prefix = move.captured ? origin[0] : '';
  else {
    const rivals = board.legalMoves(Math.sign(piece) as Side)
      .filter((other) => other.to === to && other.piece === piece && other.from !== from);
    if (rivals.length) {
      if (rivals.every((other) => (other.from & 7) !== (from & 7))) prefix += origin[0];
      else if (rivals.every((other) => other.from >> 3 !== from >> 3)) prefix += origin[1];
      else prefix += origin;
    }
  }
  const promotion = isPromotion(piece, to) ? `=${LETTERS[move.promotion]}` : '';
  return prefix + (move.captured ? 'x' : '') + squareName(to) + promotion;
}

export class Game {
  board = new Board();
  turn: Side = 1;
  history: PlayedMove[] = [];
  legal: Move[] = this.board.legalMoves(1);
  isCheck = false;

  get isOver(): boolean {
    return this.legal.length === 0;
  }

  get lastMove(): Move | undefined {
    return this.history.at(-1)?.move;
  }

  play(move: Move): void {
    let name = moveName(this.board, move);
    this.board.make(move);
    this.turn = -this.turn as Side;
    this.update();
    if (this.isCheck) name += this.isOver ? '#' : '+';
    this.history.push({ move, name });
  }

  undo(): void {
    if (!this.history.pop()) return;
    this.board.undo();
    this.turn = -this.turn as Side;
    this.update();
  }

  private update(): void {
    this.legal = this.board.legalMoves(this.turn);
    this.isCheck = this.board.isInCheck(this.turn);
  }
}
