"""Record what the Python chess engine does, for the tests of its TypeScript port.

Usage: python tools/chess_fixtures.py PATH_TO/Chess-vs-AI-Player
"""

import json
import random
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(sys.argv[1]) / "src"))

from chess_ai.engine.constants import Color  # noqa: E402
from chess_ai.engine.search import analyse  # noqa: E402
from chess_ai.game import Game  # noqa: E402
from chess_ai.notation import POLISH  # noqa: E402

KINDS = ["", "pawn", "knight", "bishop", "rook", "queen", "king"]


def number(square: tuple[int, int]) -> int:
    return square[0] * 8 + square[1]


def play_game(seed: int, plies: int) -> list[dict]:
    """Play random moves and record the legal moves met on the way."""
    rng = random.Random(seed)
    game = Game(POLISH)
    steps: list[dict] = []
    for ply in range(plies):
        if game.is_over:
            break
        legal = game.board.legal_moves(game.turn)
        step: dict = {
            "legal": [
                [number((m.piece.row, m.piece.col)), number((m.row, m.col)), KINDS.index(m.promotion.value)]
                for m in legal
            ]
        }
        if ply % 14 == 5:
            step["searches"] = [
                record(game, algorithm, depth)
                for algorithm, depth in (("alphabeta", 1), ("alphabeta", 2), ("alphabeta", 3), ("minimax", 2))
            ]
        index = rng.randrange(len(legal))
        move = legal[index]
        played = game.play((move.piece.row, move.piece.col), (move.row, move.col), move.promotion)
        steps.append(step | {"played": index, "name": played.name})
    return steps


def record(game: Game, algorithm: str, depth: int) -> dict:
    result = analyse(game.board, depth, game.turn, algorithm)
    return {
        "algorithm": algorithm,
        "depth": depth,
        "positions": result.positions,
        "score": result.score,
        "best": [number(result.best.origin), number(result.best.target)],
        "work": [move.positions for move in result.root_moves],
    }


if __name__ == "__main__":
    assert Color.WHITE
    games = [play_game(seed, 60) for seed in range(6)]
    path = ROOT / "tests" / "chess.fixtures.json"
    path.write_text(json.dumps(games, separators=(",", ":")) + "\n", encoding="utf-8")
    print(sum(len(game) for game in games), "positions,", path.stat().st_size, "bytes")
