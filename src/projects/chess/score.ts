import { decimal } from '../../lib/format';
import { MATE_SCORE } from './engine/search';

/** A score in pawns. Positive scores favor White. */
export function formatScore(centipawns: number): string {
  if (Math.abs(centipawns) >= MATE_SCORE) return centipawns > 0 ? 'mat' : '−mat';
  const text = decimal(centipawns / 100);
  return centipawns > 0 ? `+${text}` : text;
}
