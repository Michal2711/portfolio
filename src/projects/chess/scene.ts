import type { Move } from './engine/board';

/** Everything a board shows, whether it is flat or 3D. */
export interface Scene {
  squares: Int8Array;
  lastMove?: Move;
  selected: number;
  /** Legal targets of the selected piece; true for a capture. */
  targets: Map<number, boolean>;
  /** Square of a king in check, or -1. */
  check: number;
}

/** Position of the camera around the 3D board, in degrees and squares. */
export type Pose = readonly [yaw: number, pitch: number, distance: number];
export const PLAY_POSE: Pose = [-14, 50, 24];
export const SEARCH_POSE: Pose = [-45, 33, 24.5];

export const emptyScene = (squares: Int8Array): Scene => ({
  squares, selected: -1, targets: new Map(), check: -1,
});

/** The rook's way when a move is a castling. */
export function castlingRook(move: Move): { from: number; to: number } | null {
  if (Math.abs(move.piece) !== 6 || Math.abs(move.to - move.from) !== 2) return null;
  return { from: move.to > move.from ? move.to + 1 : move.to - 2, to: (move.from + move.to) / 2 };
}
