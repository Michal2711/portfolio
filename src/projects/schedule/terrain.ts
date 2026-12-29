/** The Q-table drawn as a terrain: 30 defences by 30 slots. */
import { heatFaces } from '../../lib/colors';
import { block, type Ctx, outline } from '../../lib/iso';
import type { Shot } from './film';
import { DEFENCES, feasible, order, SLOTS } from './learner';

const HIGHEST = 15; // the highest value in the table is a little lower
const canPlace = order.map((defence) => new Set(feasible[defence]));

export interface TerrainView {
  /** Half of the width of one cell. */
  a: number;
  /** The corner of the first cell. */
  x: number;
  y: number;
  /** Height of the highest column. */
  rise: number;
}

export type Cell = readonly [row: number, slot: number];

/** Heights and shades that move smoothly from one shot to another. */
export class Terrain {
  readonly heights = new Float32Array(DEFENCES * SLOTS);
  readonly shades = new Float32Array(DEFENCES * SLOTS);

  /** Moves towards a shot by a share of the way. Returns true while anything changes. */
  approach(shot: Shot, share: number): boolean {
    let change = 0;
    shot.table.forEach((values, row) => {
      const best = Math.max(...[...canPlace[row]].map((slot) => values[slot]));
      for (const slot of canPlace[row]) {
        const cell = row * SLOTS + slot;
        const height = values[slot] / HIGHEST - this.heights[cell];
        const shade = (best > 0 ? Math.max(0, 1 - (best - values[slot]) / 1.6) : 0) - this.shades[cell];
        this.heights[cell] += height * share;
        this.shades[cell] += shade * share;
        change = Math.max(change, Math.abs(height), Math.abs(shade));
      }
    });
    return change > 0.002;
  }

  private height(view: TerrainView, row: number, slot: number): number {
    return 2 + this.heights[row * SLOTS + slot] * view.rise;
  }

  draw(c: Ctx, view: TerrainView, options: {
    chosen?: Int8Array; selected?: Cell | null; lift?: (row: number, slot: number) => number;
  } = {}): void {
    const { a, x: left, y: top } = view;
    const [w, d] = [a * 0.9, a * 0.45];
    for (let depth = 0; depth < DEFENCES + SLOTS - 1; depth++) {
      for (let slot = Math.max(0, depth - DEFENCES + 1); slot <= Math.min(SLOTS - 1, depth); slot++) {
        const row = depth - slot;
        const [x, y] = [left + (row - slot) * a, top + (depth * a) / 2];
        if (!canPlace[row].has(slot)) {
          const shade = Math.floor(slot / 6) % 2 ? '#17141e' : '#1c1824';
          block(c, x, y, w, d, 0, [shade, shade, shade]);
          continue;
        }
        const height = this.height(view, row, slot) + (options.lift?.(row, slot) ?? 0);
        block(c, x, y, w, d, height, heatFaces(0.2 + 0.68 * this.shades[row * SLOTS + slot]));
        const isSelected = options.selected?.[0] === row && options.selected[1] === slot;
        if (isSelected) outline(c, x, y - height, w, d, '#7ccbff', 3);
        else if (options.chosen?.[row] === slot) outline(c, x, y - height, w, d, '#fff', 1.6);
      }
    }
  }

  /** Finds the column under a point, the front ones first. */
  find(view: TerrainView, px: number, py: number): Cell | null {
    const { a, x: left, y: top } = view;
    for (let depth = DEFENCES + SLOTS - 2; depth >= 0; depth--) {
      for (let slot = Math.max(0, depth - DEFENCES + 1); slot <= Math.min(SLOTS - 1, depth); slot++) {
        const row = depth - slot;
        if (!canPlace[row].has(slot)) continue;
        const dx = Math.abs(px - (left + (row - slot) * a)) / a;
        if (dx > 1) continue;
        const y = top + (depth * a) / 2;
        const edge = (a / 2) * (1 - dx);
        if (py <= y + edge && py >= y - this.height(view, row, slot) - edge) return [row, slot];
      }
    }
    return null;
  }
}
