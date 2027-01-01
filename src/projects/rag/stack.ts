/** Draws all pages of both papers, with the printed lines colored by similarity. */
import { GOLD, heat, TEXT } from '../../lib/colors';
import type { Ctx } from '../../lib/iso';
import { MONO } from '../../lib/iso';
import { type Box, boxes, chunksOn, pageNumber, pageOf, pictures, SCALE, SYMBOTUNES_PAGES } from './library';

const PALE = '#fcffa4';
const SHAPE = 1.32;
const LABEL = 22;
const FONT = "'Archivo Variable', sans-serif";

export type Sheet = Box;

export const ease = (t: number): number => {
  const x = Math.min(Math.max(t, 0), 1);
  return x * x * (3 - 2 * x);
};

/** Places of the pages: three of Symbotunes, a gap, then SONICS. */
export function arrange(width: number, height: number, columns: number, top: number): Sheet[] {
  const pad = width < 560 ? 14 : 24;
  const gap = width < 560 ? 7 : 13;
  const cell = (width - 2 * pad - gap * (columns - 1)) / columns;
  const row = (height - top - 12) / Math.ceil((pictures.length + 1) / columns);
  const sheetHeight = Math.min(cell * SHAPE, row - LABEL);
  const sheetWidth = sheetHeight / SHAPE;
  return pictures.map((_, page) => {
    const place = page < SYMBOTUNES_PAGES ? page : page + 1;
    const x = pad + (place % columns) * (cell + gap) + (cell - sheetWidth) / 2;
    return [x, top + Math.floor(place / columns) * row, sheetWidth, sheetHeight];
  });
}

/** A box from a page, in pixels. */
const inside = ([x, y, width, height]: Sheet, box: Box): Box =>
  [x + (box[0] * width) / SCALE, y + (box[1] * height) / SCALE, (box[2] * width) / SCALE, (box[3] * height) / SCALE];

/** The area taken by a whole chunk, in pixels. */
export function areaOf(sheets: readonly Sheet[], chunk: number): Box {
  const parts = boxes[chunk].map((box) => inside(sheets[pageOf[chunk]], box));
  const [left, top] = [Math.min(...parts.map((p) => p[0])), Math.min(...parts.map((p) => p[1]))];
  return [left - 3, top - 3, Math.max(...parts.map((p) => p[0] + p[2])) - left + 6, Math.max(...parts.map((p) => p[1] + p[3])) - top + 5];
}

function rounded(c: Ctx, [x, y, width, height]: Box, radius = 2): void {
  c.beginPath();
  c.roundRect(x, y, width, height, radius);
}

interface Look {
  /** From 0 to 1 for each chunk. */
  light: ArrayLike<number>;
  /** Chosen chunks and how far they have lit up. */
  picks: ReadonlyMap<number, number>;
  focus?: number;
  hovered?: number;
  isOutlined?: boolean;
}

export function drawStack(c: Ctx, sheets: readonly Sheet[], { light, picks, focus, hovered, isOutlined }: Look): void {
  c.textBaseline = 'middle';
  c.font = `600 15px ${FONT}`;
  c.fillStyle = TEXT;
  c.textAlign = 'left';
  c.fillText('Symbotunes', sheets[0][0], LABEL);
  c.fillText('SONICS', sheets[SYMBOTUNES_PAGES][0], LABEL);

  sheets.forEach((sheet, page) => {
    const isHot = chunksOn[page].some((chunk) => picks.has(chunk));
    c.fillStyle = isHot ? '#221d2a' : '#17141d';
    rounded(c, sheet);
    c.fill();
    if (isOutlined || page === hovered) {
      c.strokeStyle = isOutlined ? GOLD : '#b6aebc';
      c.lineWidth = isOutlined ? 2 : 1.5;
      c.stroke();
    }
    c.fillStyle = '#2c2733';
    for (const picture of pictures[page]) c.fillRect(...inside(sheet, picture));
    for (const chunk of chunksOn[page]) {
      if (picks.has(chunk)) continue;
      const value = light[chunk];
      c.fillStyle = `rgb(${heat(0.2 + 0.55 * value).join(' ')} / ${0.62 + 0.38 * value})`;
      for (const box of boxes[chunk]) {
        const [x, y, width, height] = inside(sheet, box);
        c.fillRect(x, y, Math.max(1, width), Math.max(1, height * 0.62));
      }
    }
    c.font = `500 12px ${MONO}`;
    c.fillStyle = isHot ? TEXT : '#9a91a3';
    c.textAlign = 'center';
    c.fillText(String(pageNumber(page)), sheet[0] + sheet[2] / 2, sheet[1] + sheet[3] + 11);
  });

  for (const [chunk, strength] of picks) {
    if (strength <= 0) continue;
    const isFocus = chunk === focus;
    c.save();
    c.globalAlpha = strength;
    c.shadowColor = isFocus ? PALE : '#ed6925';
    c.shadowBlur = (isFocus ? 26 : 13) * (c.getTransform().a || 1);
    c.fillStyle = isFocus ? PALE : GOLD;
    rounded(c, areaOf(sheets, chunk));
    c.fill();
    c.shadowBlur = 0;
    c.fillStyle = 'rgb(9 8 12 / .72)';
    for (const box of boxes[chunk]) {
      const [x, y, width, height] = inside(sheets[pageOf[chunk]], box);
      c.fillRect(x, y, width, Math.max(1, height * 0.5));
    }
    c.restore();
  }
}

/** A line from a chunk to the right edge, drawn up to `progress`. */
export function drawThread(c: Ctx, from: Box, width: number, height: number, to: number, progress: number, isFocus: boolean): void {
  if (progress <= 0) return;
  const [x, y] = [from[0] + from[2], from[1] + from[3] / 2];
  const bend = Math.max(40, (width - x) / 2);
  c.save();
  c.beginPath();
  c.rect(0, 0, x + (width - x) * progress, height);
  c.clip();
  c.strokeStyle = isFocus ? PALE : 'rgb(247 209 61 / .34)';
  c.lineWidth = isFocus ? 2.5 : 1.2;
  c.beginPath();
  c.moveTo(x, y);
  c.bezierCurveTo(x + bend / 2, y, width - bend, to, width, to);
  c.stroke();
  c.restore();
}

const SWEEP = 0.022;
/** Time after which nothing moves any more. */
const SETTLED = 2.8;

/** The light that goes through the pages after a question. */
export class Glow {
  readonly light = new Float32Array(pageOf.length);
  time = 0;

  restart(): void {
    this.time = 0;
  }

  /** Returns true when the picture has changed. */
  step(scores: readonly number[], seconds: number, isStill: boolean): boolean {
    if (this.time > SETTLED) return false;
    this.time = isStill ? SETTLED + 1 : this.time + seconds;
    const [low, high] = [Math.min(...scores), Math.max(...scores)];
    const share = isStill ? 1 : 1 - Math.exp(-seconds * 9);
    scores.forEach((score, chunk) => {
      if (this.time < pageOf[chunk] * SWEEP) return;
      this.light[chunk] += (((score - low) / (high - low)) ** 1.7 - this.light[chunk]) * share;
    });
    return true;
  }

  picks(chunks: readonly number[]): Map<number, number> {
    return new Map(chunks.map((chunk, i) => [chunk, ease((this.time - 0.8 - i * 0.09) / 0.35)]));
  }

  thread(index: number): number {
    return ease((this.time - 1 - index * 0.09) / 0.6);
  }
}
