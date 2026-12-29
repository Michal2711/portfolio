/** Drawing helpers for isometric scenes on a 2D canvas. */
import type { Faces } from './colors';

export type Ctx = CanvasRenderingContext2D;

export const MONO = '"JetBrains Mono", monospace';

export function polygon(c: Ctx, color: string, points: number[]): void {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
  c.fill();
}

export function polyline(c: Ctx, color: string, width: number, points: number[]): void {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.stroke();
}

/** A block standing on (x, y). `a` and `b` are half of its width and depth. */
export function block(c: Ctx, x: number, y: number, a: number, b: number, height: number, faces: Faces): void {
  const top = y - height;
  if (height > 0.5) {
    polygon(c, faces[1], [x - a, top, x, top + b, x, y + b, x - a, y]);
    polygon(c, faces[2], [x + a, top, x, top + b, x, y + b, x + a, y]);
  }
  polygon(c, faces[0], [x, top - b, x + a, top, x, top + b, x - a, top]);
}

export function outline(c: Ctx, x: number, y: number, a: number, b: number, color: string, width: number): void {
  polyline(c, color, width, [x, y - b, x + a, y, x, y + b, x - a, y, x, y - b]);
}
