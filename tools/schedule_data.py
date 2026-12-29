"""Export the data of the scheduling demo and a fixture for its tests.

Usage: python tools/schedule_data.py PATH_TO/Q-learning-schedule-problem
"""

import json
import random
import sys
from pathlib import Path
from statistics import mean

ROOT = Path(__file__).resolve().parent.parent
REPO = Path(sys.argv[1])
sys.path.insert(0, str(REPO / "src"))

from defence_scheduler.agents import ALGORITHMS, Agent  # noqa: E402
from defence_scheduler.baselines import optimal_schedule  # noqa: E402
from defence_scheduler.committees import assign_committees  # noqa: E402
from defence_scheduler.environment import SchedulingEnv  # noqa: E402
from defence_scheduler.problem import load_problem  # noqa: E402
from defence_scheduler.training import learned_schedule, run_episode  # noqa: E402

EXAMPLE = 1
POINT = 20  # episodes averaged into one point of the learning curve


def record(algorithm: str, episodes: int = 30) -> dict:
    """Record the choices of an agent and the table it ends up with."""
    env = SchedulingEnv(problem)
    agent: Agent = ALGORITHMS[algorithm](random.Random(7))
    choices: list[int] = []
    choose = agent.choose

    def recorded(*args: object, **kwargs: object) -> int | None:
        action = choose(*args, **kwargs)
        choices.append(30 if action is None else action)
        return action

    agent.choose = recorded
    placed = [len(run_episode(env, agent, 0.6 * (1 - i / 1000))) for i in range(episodes)]
    agent.choose = choose
    plan = learned_schedule(env, agent)
    return {
        "choices": choices,
        "placed": placed,
        "table": [[i, 30 if s is None else s, q] for (i, s), q in agent.q_table.items()],
        "committees": [
            [a.slot, problem.defences.index(a.defence), staff.index(a.member)]
            for a in assign_committees(problem, plan)
        ],
        "plan": sorted([slot, defence] for defence, slot in plan.items()),
    }


problem = load_problem(REPO / "data", EXAMPLE)
staff = list(problem.availability)
labels = [int(name.split()[-1]) for name in staff]
summary = json.loads((REPO / "results" / "summary.json").read_text(encoding="utf-8"))
curves = summary["mean placed during training"]
data = {
    "example": EXAMPLE,
    "staff": labels,
    "people": [[staff.index(d.promoter), staff.index(d.reviewer)] for d in problem.defences],
    "availability": [sorted(problem.availability[person]) for person in staff],
    "feasible": problem.feasible_slots,
    "chairs": [labels[staff.index(problem.chairs[slot])] for slot in range(30)],
    "order": SchedulingEnv(problem).order,
    "optimum": len(optimal_schedule(problem)),
    "mean": summary["mean placed"],
    "optimumReached": summary["optimum reached"],
    "curves": {
        name: [round(mean(values[i : i + POINT]), 2) for i in range(0, 1000, POINT)]
        for name, values in curves.items()
    },
}

def write(path: str, content: dict) -> None:
    (ROOT / path).write_text(json.dumps(content, separators=(",", ":")) + "\n", encoding="utf-8")

write("src/projects/schedule/data.json", data)
write("tests/schedule.fixtures.json", {name: record(name) for name in ALGORITHMS})
print(data["optimum"], data["mean"]["q-learning, 1000 episodes"], data["curves"]["sarsa"][:3])
