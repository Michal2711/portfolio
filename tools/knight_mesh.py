"""Pack the 3D knight of the chess repository into a small binary file.

Layout: vertex count and triangle count (uint32), positions (int16, 1/16384 of
a square), triangles (uint16), normals (int8).

Usage: python tools/knight_mesh.py PATH_TO/Chess-vs-AI-Player
"""

import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
source = Path(sys.argv[1]) / "src/chess_ai/ui/board3d/knight.npz"
target = ROOT / "src/projects/chess/board3d/knight.bin"

with np.load(source) as data:
    positions, normals, faces = data["positions"], data["normals"], data["faces"]
target.write_bytes(
    np.array([len(positions), len(faces)], "<u4").tobytes()
    + np.round(positions.astype("f8") * 16384).astype("<i2").tobytes()
    + faces.astype("<u2").tobytes()
    + normals.astype("i1").tobytes()
)
print(target.stat().st_size, "bytes")
