import { type Algorithm, EPISODES, Learner, order, type Plan, planSize, SLOTS } from './learner';

export const SHOTS = 40;
export const EPISODES_PER_SHOT = EPISODES / SHOTS;

/** The table of an agent at one moment, with rows in the order of placing. */
export interface Shot {
  table: Float64Array[];
  /** Slot chosen for each row by the finished plan, or -1. */
  chosen: Int8Array;
  placed: number;
}

export interface Film {
  shots: Shot[];
  learner: Learner;
  plan: Plan;
}

const films = new Map<Algorithm, Film>();

/** Trains an agent once and keeps its table after every 25 episodes. */
export function film(algorithm: Algorithm): Film {
  const known = films.get(algorithm);
  if (known) return known;
  const learner = new Learner(algorithm, 13);
  const shoot = (): Shot => {
    const plan = learner.learnedPlan();
    const chosen = new Int8Array(order.length).fill(-1);
    for (const [slot, { position }] of Object.entries(plan)) chosen[position] = Number(slot);
    return { table: order.map((defence) => learner.table[defence].slice(0, SLOTS)), chosen, placed: planSize(plan) };
  };
  const shots = [shoot()];
  for (let i = 0; i < SHOTS; i++) {
    for (let episode = 0; episode < EPISODES_PER_SHOT; episode++) learner.runEpisode();
    shots.push(shoot());
  }
  const result = { shots, learner, plan: learner.learnedPlan() };
  films.set(algorithm, result);
  return result;
}
