/**
 * Port of `agents.py`, `environment.py`, `training.py` and `committees.py` from
 * Q-learning-schedule-problem. The state is the index of a defence, the action
 * is a slot, and the defences with the fewest slots go first.
 */
import data from './data.json';

export type Algorithm = 'q-learning' | 'sarsa';

export interface Placement {
  defence: number;
  /** Position in the order in which defences are placed. */
  position: number;
}
/** Placements by slot. */
export type Plan = Record<number, Placement>;

export interface Choice {
  action: number;
  isRandom: boolean;
}

export interface Step {
  position: number;
  defence: number;
  action: number;
  isRandom: boolean;
  options: number;
  reward: number;
  before: number;
  after: number;
  isLast: boolean;
}

export const SLOTS = 30;
export const SKIP = 30; // the action of a defence without a free slot
export const LEARNING_RATE = 0.1;
export const DISCOUNT = 0.95;
export const EPSILON = 0.6;
export const EPISODES = 1000;

export const { order, people, availability, staff, chairs, optimum } = data;
export const feasible: number[][] = data.feasible;
export const DEFENCES = order.length;

export const planSize = (plan: Plan): number => Object.keys(plan).length;

export interface LearnerOptions {
  feasible?: number[][];
  table?: Float64Array[];
  epsilon?: number;
  episodes?: number;
}

export class Learner {
  readonly table: Float64Array[];
  episode = 0;
  position = 0;
  plan: Plan = {};
  /** Plan of the last finished episode. */
  finished: Plan = {};
  best: Plan = {};
  private free = new Set<number>();
  private next: Choice = { action: SKIP, isRandom: false };
  private readonly feasible: number[][];
  private readonly firstEpsilon: number;
  private readonly episodes: number;

  constructor(readonly algorithm: Algorithm, private seed: number, options: LearnerOptions = {}) {
    this.feasible = options.feasible ?? feasible;
    this.table = (options.table ?? order.map(() => new Float64Array(SLOTS + 1))).map((row) => row.slice());
    this.firstEpsilon = options.epsilon ?? EPSILON;
    this.episodes = options.episodes ?? EPISODES;
    this.reset();
  }

  /** Share of random moves, falling linearly to zero. */
  get epsilon(): number {
    return this.firstEpsilon * Math.max(0, 1 - this.episode / this.episodes);
  }

  private reset(): void {
    this.position = 0;
    this.free = new Set(Array.from({ length: SLOTS }, (_, slot) => slot));
    this.plan = {};
    this.next = this.choose(order[0], this.actions(order[0]), this.epsilon);
  }

  /** Free slots that suit the current defence. */
  actions(defence: number): number[] {
    const slots = this.feasible[defence].filter((slot) => this.free.has(slot));
    return slots.length ? slots : [SKIP];
  }

  private random(): number {
    this.seed = (this.seed + 0x6d2b79f5) | 0;
    let t = Math.imul(this.seed ^ (this.seed >>> 15), 1 | this.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  private pick(actions: number[]): number {
    return actions[Math.floor(this.random() * actions.length)];
  }

  protected choose(defence: number, actions: number[], epsilon: number): Choice {
    if (this.random() < epsilon) return { action: this.pick(actions), isRandom: true };
    const row = this.table[defence];
    const best = Math.max(...actions.map((action) => row[action]));
    return { action: this.pick(actions.filter((action) => row[action] === best)), isRandom: false };
  }

  /** Places one defence and updates the table. */
  step(): Step {
    const { position } = this;
    const defence = order[position];
    const { action, isRandom } = this.next;
    const options = this.actions(defence).filter((slot) => slot !== SKIP).length;
    let reward = 0;
    if (action !== SKIP) {
      reward = 1;
      this.free.delete(action);
      this.plan[action] = { defence, position };
    }

    const isLast = position + 1 === DEFENCES;
    let future = 0;
    if (!isLast) {
      const following = order[position + 1];
      const actions = this.actions(following);
      this.next = this.choose(following, actions, this.epsilon);
      future = this.algorithm === 'q-learning'
        ? Math.max(...actions.map((slot) => this.table[following][slot]))
        : this.table[following][this.next.action];
    }
    const before = this.table[defence][action];
    const after = before + LEARNING_RATE * (reward + DISCOUNT * future - before);
    this.table[defence][action] = after;

    if (isLast) {
      this.episode++;
      this.finished = this.plan;
      if (planSize(this.plan) > planSize(this.best)) this.best = this.plan;
      this.reset();
    } else this.position++;
    return { position, defence, action, isRandom, options, reward, before, after, isLast };
  }

  runEpisode(): void {
    while (!this.step().isLast);
  }

  /** The schedule made of the highest values in the table. */
  learnedPlan(): Plan {
    const taken = new Set<number>();
    const plan: Plan = {};
    order.forEach((defence, position) => {
      const slots = this.feasible[defence].filter((slot) => !taken.has(slot));
      if (!slots.length) return;
      const row = this.table[defence];
      const best = slots.reduce((a, b) => (row[b] > row[a] ? b : a));
      taken.add(best);
      plan[best] = { defence, position };
    });
    return plan;
  }
}

/** Adds a committee member to every slot of a plan, spreading the work evenly. */
export function assignMembers(plan: Plan): Record<number, number> {
  const duties = new Array<number>(availability.length).fill(0);
  const members: Record<number, number> = {};
  Object.entries(plan)
    .map(([slot, { defence, position }]) => ({
      slot: Number(slot),
      position,
      candidates: availability.flatMap((slots, person) =>
        slots.includes(Number(slot)) && !people[defence].includes(person) ? [person] : []),
    }))
    // Ties keep the order in which the defences were placed, as in Python.
    .sort((a, b) => a.candidates.length - b.candidates.length || a.position - b.position)
    .forEach(({ slot, candidates }) => {
      const member = candidates.reduce((a, b) => (duties[b] < duties[a] ? b : a));
      duties[member]++;
      members[slot] = member;
    });
  return members;
}
