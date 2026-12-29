import { describe, expect, it } from 'vitest';
import {
  type Algorithm, assignMembers, type Choice, EPISODES, feasible, Learner, optimum, planSize,
} from '../src/projects/schedule/learner';
import fixtures from './schedule.fixtures.json';

/** Makes the choices recorded from the Python agent. */
class Replay extends Learner {
  static choices: number[] = [];

  protected override choose(): Choice {
    return { action: Replay.choices.shift() ?? 30, isRandom: false };
  }
}

describe.each(['q-learning', 'sarsa'] as Algorithm[])('%s', (algorithm) => {
  const recorded = fixtures[algorithm];

  it('learns the same table as the Python agent', () => {
    Replay.choices = [...recorded.choices];
    const learner = new Replay(algorithm, 0);
    for (const placed of recorded.placed) {
      learner.runEpisode();
      expect(planSize(learner.finished)).toBe(placed);
    }
    for (const [defence, slot, value] of recorded.table) {
      expect(learner.table[defence][slot]).toBeCloseTo(value, 10);
    }
    const plan = learner.learnedPlan();
    expect(Object.entries(plan).map(([slot, { defence }]) => [Number(slot), defence])).toEqual(recorded.plan);
    const members = assignMembers(plan);
    expect(Object.entries(plan).map(([slot, { defence }]) => [Number(slot), defence, members[Number(slot)]]))
      .toEqual(recorded.committees);
  });

  it('ends up close to the best possible schedule', () => {
    const learner = new Learner(algorithm, 13);
    for (let i = 0; i < EPISODES; i++) learner.runEpisode();
    const plan = learner.learnedPlan();
    expect(planSize(plan)).toBeGreaterThanOrEqual(optimum - 1);
    for (const [slot, { defence }] of Object.entries(plan)) expect(feasible[defence]).toContain(Number(slot));
  });
});
