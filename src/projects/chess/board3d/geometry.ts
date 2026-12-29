/** Port of `chess_ai/ui/board3d/meshes.py`: piece models turned on a lathe. */
import {
  BoxGeometry, BufferAttribute, BufferGeometry, LatheGeometry, Vector2,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BISHOP, KING, KNIGHT, PAWN, QUEEN, ROOK } from '../engine/board';

type Profile = readonly (readonly [height: number, radius: number])[];

const SEGMENTS = 48;
const STEPS = 6; // rings between two points of a profile

// Outlines of the turned pieces, in board squares.
const PROFILES: Record<number, Profile> = {
  [PAWN]: [
    [0, 0.3], [0.07, 0.31], [0.11, 0.24], [0.17, 0.2], [0.24, 0.13], [0.44, 0.1], [0.5, 0.17], [0.53, 0.17],
    [0.56, 0.1], [0.62, 0.15], [0.7, 0.175], [0.78, 0.15], [0.84, 0.07], [0.86, 0],
  ],
  [ROOK]: [
    [0, 0.34], [0.08, 0.35], [0.13, 0.28], [0.2, 0.24], [0.3, 0.19], [0.68, 0.17], [0.76, 0.23], [0.8, 0.26],
    [0.94, 0.26], [0.95, 0.18], [0.9, 0.17], [0.9, 0],
  ],
  [BISHOP]: [
    [0, 0.33], [0.08, 0.34], [0.13, 0.26], [0.22, 0.19], [0.36, 0.12], [0.66, 0.09], [0.72, 0.19], [0.75, 0.19],
    [0.78, 0.11], [0.88, 0.175], [0.98, 0.17], [1.1, 0.1], [1.18, 0.035], [1.2, 0.055], [1.24, 0.055], [1.27, 0],
  ],
  [QUEEN]: [
    [0, 0.36], [0.09, 0.37], [0.14, 0.29], [0.24, 0.21], [0.42, 0.13], [0.82, 0.1], [0.9, 0.2], [0.93, 0.2],
    [0.97, 0.12], [1.1, 0.16], [1.26, 0.245], [1.28, 0.2], [1.32, 0.13], [1.36, 0.06], [1.4, 0.075],
    [1.45, 0.05], [1.47, 0],
  ],
  [KING]: [
    [0, 0.37], [0.09, 0.38], [0.14, 0.3], [0.24, 0.22], [0.44, 0.145], [0.88, 0.115], [0.96, 0.22], [0.99, 0.22],
    [1.03, 0.13], [1.16, 0.165], [1.34, 0.215], [1.37, 0.16], [1.42, 0.06], [1.45, 0.05], [1.46, 0],
  ],
  [KNIGHT]: [[0, 0.34], [0.08, 0.35], [0.13, 0.29], [0.18, 0.27], [0.2, 0.24], [0.21, 0]],
};

export function turned(profile: Profile): BufferGeometry {
  const points: Vector2[] = [];
  profile.slice(1).forEach(([y1, r1], i) => {
    const [y0, r0] = profile[i];
    for (let step = 0; step < STEPS; step++) {
      const share = step / STEPS;
      points.push(new Vector2(r0 + (r1 - r0) * share * share * (3 - 2 * share), y0 + (y1 - y0) * share));
    }
  });
  const [height, radius] = profile[profile.length - 1];
  points.push(new Vector2(radius, height));
  return new LatheGeometry(points, SEGMENTS);
}

function box(center: [number, number, number], size: [number, number, number], angle = 0): BufferGeometry {
  return new BoxGeometry(...size).translate(...center).rotateY(angle);
}

export function ring(radius: number, tube: number): BufferGeometry {
  const profile = Array.from({ length: 9 }, (_, i) => {
    const angle = Math.PI - (i * Math.PI) / 4;
    return [tube * Math.sin(angle), radius + tube * Math.cos(angle)] as const;
  });
  return turned(profile);
}

function ball(radius: number, x: number, y: number, z: number): BufferGeometry {
  const profile = [-90, -30, 30, 90].map((degrees) => {
    const angle = (degrees * Math.PI) / 180;
    return [radius * Math.sin(angle), radius * Math.cos(angle)] as const;
  });
  return turned(profile).translate(x, y, z);
}

async function knightHead(): Promise<BufferGeometry> {
  // Part of the code, because some hosts refuse files of an unknown type.
  const { default: dataUrl } = await import('./knight.bin?url&inline');
  const { buffer } = Uint8Array.from(atob(dataUrl.split(',')[1]), (char) => char.charCodeAt(0));
  const [vertices, triangles] = new Uint32Array(buffer, 0, 2);
  const packed = new Int16Array(buffer, 8, vertices * 3);
  const faces = new Uint16Array(buffer, 8 + packed.byteLength, triangles * 3);
  const normals = new Int8Array(buffer, 8 + packed.byteLength + faces.byteLength, vertices * 3);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(packed, (v) => v / 16384), 3));
  // The normals in the file point inside the model.
  geometry.setAttribute('normal', new BufferAttribute(Float32Array.from(normals, (v) => -v / 127), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(vertices * 2), 2));
  geometry.setIndex(new BufferAttribute(new Uint32Array(faces), 1));
  return geometry;
}

const circle = (count: number): number[] => Array.from({ length: count }, (_, i) => (i * 2 * Math.PI) / count);

async function pieceGeometry(kind: number): Promise<BufferGeometry> {
  const parts = [turned(PROFILES[kind])];
  if (kind === ROOK) circle(6).forEach((angle) => parts.push(box([0.215, 0.98, 0], [0.085, 0.1, 0.13], angle)));
  if (kind === QUEEN) {
    circle(8).forEach((angle) => parts.push(ball(0.04, 0.225 * Math.cos(angle), 1.29, 0.225 * Math.sin(angle))));
  }
  if (kind === KING) parts.push(box([0, 1.54, 0], [0.06, 0.24, 0.06]), box([0, 1.56, 0], [0.18, 0.06, 0.06]));
  if (kind === KNIGHT) parts.push(await knightHead());
  return mergeGeometries(parts);
}

/** Geometry of every kind of piece, by its number. */
export async function pieceGeometries(): Promise<BufferGeometry[]> {
  const kinds = [PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING];
  return [new BufferGeometry(), ...(await Promise.all(kinds.map(pieceGeometry)))];
}
