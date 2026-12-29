/** A week of defences drawn as blocks: five days by six hours. */
import { heatFaces, SOFT } from '../../lib/colors';
import { block, type Ctx, MONO, outline } from '../../lib/iso';
import { type Plan, SLOTS, staff } from './learner';

export const DAYS = ['Pon', 'Wt', 'Śr', 'Czw', 'Pt'];
export const HOURS = ['10:00', '10:30', '11:00', '11:30', '12:00', '12:30'];

export const slotName = (slot: number): string =>
  slot < SLOTS ? `${DAYS[Math.floor(slot / 6)]} ${HOURS[slot % 6]}` : 'brak';
export const personName = (person: number): string => `P${String(staff[person]).padStart(2, '0')}`;
export const studentName = (defence: number): string => `S${String(defence + 1).padStart(2, '0')}`;

export interface CalendarView {
  a: number;
  x: number;
  y: number;
}

export const calendarView = (width: number, height: number): CalendarView => {
  // On narrow screens the names of the hours need a fixed margin.
  const a = Math.min(width / 12.4, height / 7.1, (width / 2 - 40) / 5.02);
  return { a, x: width / 2 + a * 0.5, y: height / 2 - a * 1.94 };
};

const center = ({ a, x, y }: CalendarView, day: number, hour: number): [number, number] =>
  [x + (day - hour) * a, y + ((day + hour) * a) / 2];

export function findSlot(view: CalendarView, px: number, py: number): number {
  const u = (px - view.x) / view.a;
  const v = (py - view.y) / (view.a / 2);
  const [day, hour] = [Math.round((u + v) / 2), Math.round((v - u) / 2)];
  return day >= 0 && day < 5 && hour >= 0 && hour < 6 ? day * 6 + hour : -1;
}

/** Color of a block: defences placed later are brighter. */
const shade = (position: number): number => 0.08 + position / 32;

/** Blocks that rise and sink smoothly when the plan changes. */
export class Calendar {
  private readonly rises = new Float32Array(SLOTS);
  private readonly shades = new Float32Array(SLOTS).fill(0.5);

  approach(plan: Plan, share: number): boolean {
    let change = 0;
    for (let slot = 0; slot < SLOTS; slot++) {
      const placement = plan[slot];
      if (placement) this.shades[slot] = shade(placement.position);
      const rest = (placement ? 1 : 0) - this.rises[slot];
      this.rises[slot] += rest * share;
      change = Math.max(change, Math.abs(rest));
    }
    return change > 0.002;
  }

  draw(c: Ctx, view: CalendarView, options: { selected?: number; hasLabels?: boolean; lost?: Set<number> } = {}): void {
    const { a } = view;
    const b = a / 2;
    for (let depth = 0; depth < 10; depth++) {
      for (let day = Math.max(0, depth - 5); day <= Math.min(4, depth); day++) {
        const slot = day * 6 + depth - day;
        const [x, y] = center(view, day, depth - day);
        const height = this.rises[slot] * a * (0.42 + 0.5 * this.shades[slot]);
        block(c, x, y + 6, a * 0.95, b * 0.95, 6, ['#1b1723', '#14111a', '#0f0d14']);
        if (options.lost?.has(slot)) {
          c.setLineDash([5, 5]);
          outline(c, x, y, a * 0.7, b * 0.7, '#cf4446', 2);
          c.setLineDash([]);
        }
        if (this.rises[slot] > 0.02) block(c, x, y, a * 0.8, b * 0.8, height, heatFaces(0.18 + 0.72 * this.shades[slot]));
        if (slot === options.selected) outline(c, x, y - height, a * 0.86, b * 0.86, '#fff', 2.5);
      }
    }
    if (options.hasLabels) this.drawLabels(c, view);
  }

  private drawLabels(c: Ctx, view: CalendarView): void {
    const { a } = view;
    c.fillStyle = SOFT;
    c.font = `500 ${Math.max(12, a * 0.2)}px ${MONO}`;
    c.textBaseline = 'middle';
    c.textAlign = 'right';
    DAYS.forEach((name, day) => {
      const [x, y] = center(view, day, 5);
      c.fillText(name, x - a * 0.52, y + a * 0.25 + 18);
    });
    c.textAlign = 'left';
    HOURS.forEach((name, hour) => {
      const [x, y] = center(view, 4, hour);
      c.fillText(name, x + a * 0.52, y + a * 0.25 + 18);
    });
  }
}
