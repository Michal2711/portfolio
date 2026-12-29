import { GOLD, VIOLET } from '../../lib/colors';
import type { Algorithm } from './learner';

export const ALGORITHMS = [
  { value: 'q-learning', text: 'Q-learning' },
  { value: 'sarsa', text: 'SARSA' },
] as const satisfies readonly { value: Algorithm; text: string }[];

export const ALGORITHM_COLORS: Record<Algorithm, string> = { 'q-learning': GOLD, sarsa: VIOLET };
