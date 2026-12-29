import type { Ctx } from '../../lib/iso';
import { MONO } from '../../lib/iso';

interface Style {
  size: number;
  color: string;
  align?: CanvasTextAlign;
  weight?: number;
  isMono?: boolean;
}

export function write(c: Ctx, text: string, x: number, y: number, { size, color, align = 'left', weight = 500, isMono }: Style): void {
  c.font = `${weight} ${size}px ${isMono ? MONO : '"Archivo Variable", sans-serif'}`;
  c.textBaseline = 'middle';
  c.textAlign = align;
  c.fillStyle = color;
  c.fillText(text, x, y);
}
