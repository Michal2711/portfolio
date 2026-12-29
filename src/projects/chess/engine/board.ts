/**
 * Port of `chess_ai/engine/board.py`. Moves are generated in the same order as in
 * Python, so both engines visit exactly the same positions.
 *
 * A piece is a number: its kind (1 to 6), positive for White and negative for Black.
 * Square 0 is a8 and square 63 is h1.
 */
export const PAWN = 1;
export const KNIGHT = 2;
export const BISHOP = 3;
export const ROOK = 4;
export const QUEEN = 5;
export const KING = 6;

export type Side = 1 | -1;
export type Kind = 1 | 2 | 3 | 4 | 5 | 6;

export interface Move {
  from: number;
  to: number;
  piece: number;
  /** Captured piece, or 0. */
  captured: number;
  /** Differs from `to` only for en passant. */
  capturedAt: number;
  promotion: Kind;
}

interface Undo {
  move: Move;
  castling: number;
  enPassant: number;
}

const STRAIGHT = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;
const DIAGONAL = [[-1, 1], [1, 1], [-1, -1], [1, -1]] as const;
const ALL = [...STRAIGHT, ...DIAGONAL];
const KING_STEPS = [[-1, 0], [1, 0], [0, 1], [0, -1], ...DIAGONAL] as const;
const KNIGHT_JUMPS = [[-2, 1], [-1, 2], [1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1]] as const;
const PROMOTIONS: Kind[] = [QUEEN, ROOK, BISHOP, KNIGHT];

// Bits of the castling rights.
const WHITE_KINGSIDE = 1;
const WHITE_QUEENSIDE = 2;
const BLACK_KINGSIDE = 4;
const BLACK_QUEENSIDE = 8;

const PIECE_CODES = '.pnbrqk';

const isOnBoard = (row: number, col: number): boolean => row >= 0 && row < 8 && col >= 0 && col < 8;

export const isPromotion = (piece: number, to: number): boolean =>
  Math.abs(piece) === PAWN && (to < 8 || to > 55);

export class Board {
  squares = new Int8Array(64);
  castling = 15;
  enPassant = -1;
  private undos: Undo[] = [];

  constructor() {
    [ROOK, KNIGHT, BISHOP, QUEEN, KING, BISHOP, KNIGHT, ROOK].forEach((kind, col) => {
      this.squares[col] = -kind;
      this.squares[8 + col] = -PAWN;
      this.squares[48 + col] = PAWN;
      this.squares[56 + col] = kind;
    });
  }

  /** Reads the placement, castling and en passant fields of a FEN string. */
  static fromFen(fen: string): Board {
    const [placement, , castling, enPassant] = fen.split(' ');
    const board = new Board();
    board.squares.fill(0);
    let square = 0;
    for (const char of placement) {
      if (char === '/') continue;
      if (char >= '1' && char <= '8') square += Number(char);
      else {
        const kind = PIECE_CODES.indexOf(char.toLowerCase());
        board.squares[square++] = char === char.toLowerCase() ? -kind : kind;
      }
    }
    board.castling =
      (castling.includes('K') ? WHITE_KINGSIDE : 0) | (castling.includes('Q') ? WHITE_QUEENSIDE : 0) |
      (castling.includes('k') ? BLACK_KINGSIDE : 0) | (castling.includes('q') ? BLACK_QUEENSIDE : 0);
    board.enPassant = enPassant === '-' ? -1 : enPassant.charCodeAt(0) - 97 + (8 - Number(enPassant[1])) * 8;
    return board;
  }

  // --- Making moves ---

  make(move: Move): void {
    const { squares } = this;
    const { from, to, piece } = move;
    this.undos.push({ move, castling: this.castling, enPassant: this.enPassant });
    if (move.captured) squares[move.capturedAt] = 0;
    squares[from] = 0;
    squares[to] = isPromotion(piece, to) ? move.promotion * Math.sign(piece) : piece;
    this.enPassant = Math.abs(piece) === PAWN && Math.abs(to - from) === 16 ? (to + from) / 2 : -1;
    if (Math.abs(piece) === KING && Math.abs(to - from) === 2) this.moveRook(from, to, 1);
    this.dropCastlingRights();
  }

  undo(): void {
    const undo = this.undos.pop();
    if (!undo) return;
    const { move } = undo;
    this.squares[move.to] = 0;
    this.squares[move.from] = move.piece;
    if (move.captured) this.squares[move.capturedAt] = move.captured;
    if (Math.abs(move.piece) === KING && Math.abs(move.to - move.from) === 2) this.moveRook(move.from, move.to, -1);
    this.castling = undo.castling;
    this.enPassant = undo.enPassant;
  }

  private moveRook(from: number, to: number, direction: 1 | -1): void {
    const corner = to > from ? to + 1 : to - 2;
    const beside = (from + to) / 2;
    const [start, end] = direction === 1 ? [corner, beside] : [beside, corner];
    this.squares[end] = this.squares[start];
    this.squares[start] = 0;
  }

  private dropCastlingRights(): void {
    const { squares: s } = this;
    if (!this.castling) return;
    if (s[60] !== KING) this.castling &= ~(WHITE_KINGSIDE | WHITE_QUEENSIDE);
    if (s[4] !== -KING) this.castling &= ~(BLACK_KINGSIDE | BLACK_QUEENSIDE);
    if (s[63] !== ROOK) this.castling &= ~WHITE_KINGSIDE;
    if (s[56] !== ROOK) this.castling &= ~WHITE_QUEENSIDE;
    if (s[7] !== -ROOK) this.castling &= ~BLACK_KINGSIDE;
    if (s[0] !== -ROOK) this.castling &= ~BLACK_QUEENSIDE;
  }

  // --- Check, checkmate and stalemate ---

  isInCheck(side: Side): boolean {
    const king = this.squares.indexOf(KING * side);
    return king >= 0 && this.isAttacked(king, -side as Side);
  }

  hasLegalMove(side: Side): boolean {
    return this.legalMoves(side).length > 0;
  }

  /** Looks from a square outwards for a piece of side `by`. */
  private isAttacked(square: number, by: Side): boolean {
    const { squares } = this;
    const row = square >> 3;
    const col = square & 7;
    for (let d = 0; d < 8; d++) {
      const slider = d < 4 ? ROOK : BISHOP;
      const [dRow, dCol] = ALL[d];
      let r = row + dRow;
      let c = col + dCol;
      while (isOnBoard(r, c)) {
        const piece = squares[r * 8 + c];
        if (piece) {
          if (piece === slider * by || piece === QUEEN * by) return true;
          break;
        }
        r += dRow;
        c += dCol;
      }
      if (isOnBoard(row + dRow, col + dCol) && squares[(row + dRow) * 8 + col + dCol] === KING * by) return true;
    }
    for (const [dRow, dCol] of KNIGHT_JUMPS) {
      if (isOnBoard(row + dRow, col + dCol) && squares[(row + dRow) * 8 + col + dCol] === KNIGHT * by) return true;
    }
    const pawnRow = row + by;
    return (isOnBoard(pawnRow, col - 1) && squares[pawnRow * 8 + col - 1] === PAWN * by) ||
      (isOnBoard(pawnRow, col + 1) && squares[pawnRow * 8 + col + 1] === PAWN * by);
  }

  // --- Move generation ---

  /** Every legal move, one per promotion choice. */
  legalMoves(side: Side): Move[] {
    const moves: Move[] = [];
    for (let from = 0; from < 64; from++) {
      if (this.squares[from] * side <= 0) continue;
      const found = this.pseudoLegalMoves(from);
      if (Math.abs(this.squares[from]) === KING) this.addCastling(found, from, side);
      for (const move of found) {
        if (!this.isKingSafeAfter(move)) continue;
        if (isPromotion(move.piece, move.to)) PROMOTIONS.forEach((promotion) => moves.push({ ...move, promotion }));
        else moves.push(move);
      }
    }
    return moves;
  }

  /** Legal captures, promoting pawns to queens. */
  legalCaptures(side: Side): Move[] {
    const moves: Move[] = [];
    for (let from = 0; from < 64; from++) {
      if (this.squares[from] * side <= 0) continue;
      for (const move of this.pseudoLegalMoves(from)) {
        if (move.captured && this.isKingSafeAfter(move)) moves.push(move);
      }
    }
    return moves;
  }

  private isKingSafeAfter(move: Move): boolean {
    const { squares } = this;
    if (move.captured) squares[move.capturedAt] = 0;
    squares[move.from] = 0;
    squares[move.to] = move.piece;
    const isSafe = !this.isInCheck(Math.sign(move.piece) as Side);
    squares[move.to] = 0;
    squares[move.from] = move.piece;
    if (move.captured) squares[move.capturedAt] = move.captured;
    return isSafe;
  }

  private pseudoLegalMoves(from: number): Move[] {
    const { squares } = this;
    const piece = squares[from];
    const side = Math.sign(piece);
    const row = from >> 3;
    const col = from & 7;
    const moves: Move[] = [];
    const add = (to: number, capturedAt = to): void => {
      moves.push({ from, to, piece, captured: squares[capturedAt], capturedAt, promotion: QUEEN });
    };
    const step = (r: number, c: number): void => {
      if (isOnBoard(r, c) && squares[r * 8 + c] * side <= 0) add(r * 8 + c);
    };

    switch (Math.abs(piece)) {
      case PAWN: {
        const next = row - side;
        if (next < 0 || next > 7) break;
        if (!squares[next * 8 + col]) {
          add(next * 8 + col);
          const jump = (row - 2 * side) * 8 + col;
          if (row === (side > 0 ? 6 : 1) && !squares[jump]) add(jump);
        }
        for (const c of [col + 1, col - 1]) {
          if (c < 0 || c > 7) continue;
          const to = next * 8 + c;
          const target = to === this.enPassant ? row * 8 + c : to;
          if (squares[target] * side < 0) add(to, target);
        }
        break;
      }
      case KNIGHT:
        for (const [dRow, dCol] of KNIGHT_JUMPS) step(row + dRow, col + dCol);
        break;
      case KING:
        for (const [dRow, dCol] of KING_STEPS) step(row + dRow, col + dCol);
        break;
      default: {
        const kind = Math.abs(piece);
        const directions = kind === BISHOP ? DIAGONAL : kind === ROOK ? STRAIGHT : ALL;
        for (const [dRow, dCol] of directions) {
          let r = row + dRow;
          let c = col + dCol;
          while (isOnBoard(r, c)) {
            step(r, c);
            if (squares[r * 8 + c]) break;
            r += dRow;
            c += dCol;
          }
        }
      }
    }
    return moves;
  }

  private addCastling(moves: Move[], king: number, side: Side): void {
    const kingside = this.castling & (side > 0 ? WHITE_KINGSIDE : BLACK_KINGSIDE);
    const queenside = this.castling & (side > 0 ? WHITE_QUEENSIDE : BLACK_QUEENSIDE);
    if (!(kingside || queenside) || this.isInCheck(side)) return;
    const { squares: s } = this;
    const quiet = (to: number): Move => ({ from: king, to, piece: KING * side, captured: 0, capturedAt: to, promotion: QUEEN });
    if (queenside && !s[king - 1] && !s[king - 2] && !s[king - 3] && this.isKingSafeAfter(quiet(king - 1))) {
      moves.push(quiet(king - 2));
    }
    if (kingside && !s[king + 1] && !s[king + 2] && this.isKingSafeAfter(quiet(king + 1))) {
      moves.push(quiet(king + 2));
    }
  }
}
