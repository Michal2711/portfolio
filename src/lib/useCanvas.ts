import { useCallback, useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import type { RefObject } from 'preact';
import type { Ctx } from './iso';

const MAX_DENSITY = 2;
const FRAME = 1000 / 60 - 2;

export const prefersStill = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

interface Options {
  draw: (c: Ctx, width: number, height: number) => void;
  /**
   * Called on every frame while the canvas is on the screen. Returns true when the
   * picture has changed. With reduced motion it is called with `isStill`, and should
   * then jump to the final state.
   */
  animate?: (seconds: number, isStill: boolean) => boolean;
}

/**
 * Keeps a canvas sharp, redraws it on resize and when `deps` change, and animates it
 * only when visible.
 */
export function useCanvas({ draw, animate }: Options, deps: readonly unknown[] = []): {
  ref: RefObject<HTMLCanvasElement | null>;
  redraw: () => void;
  locate: (event: MouseEvent) => [number, number];
} {
  const ref = useRef<HTMLCanvasElement>(null);
  const latest = useRef({ draw, animate });
  useLayoutEffect(() => {
    latest.current = { draw, animate };
  });

  const redraw = useCallback(() => {
    const canvas = ref.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context || !canvas.clientWidth) return;
    const { clientWidth: width, clientHeight: height } = canvas;
    const density = Math.min(MAX_DENSITY, devicePixelRatio || 1);
    const [pixelWidth, pixelHeight] = [Math.round(width * density), Math.round(height * density)];
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    context.setTransform(density, 0, 0, density, 0, 0);
    context.clearRect(0, 0, width, height);
    latest.current.draw(context, width, height);
  }, []);

  useLayoutEffect(redraw, deps);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let frame = 0;
    let last = 0;
    let isVisible = false;
    const loop = (now: number): void => {
      frame = requestAnimationFrame(loop);
      if (now - last < FRAME) return;
      const seconds = Math.min(0.06, (now - last) / 1000);
      last = now;
      if (latest.current.animate?.(seconds, prefersStill())) redraw();
    };
    const visibility = new IntersectionObserver((entries) => {
      const next = entries[entries.length - 1].isIntersecting;
      if (next === isVisible) return;
      isVisible = next;
      cancelAnimationFrame(frame);
      if (isVisible && latest.current.animate) frame = requestAnimationFrame(loop);
    });
    const size = new ResizeObserver(redraw);
    visibility.observe(canvas);
    size.observe(canvas);
    document.fonts?.ready.then(redraw);
    return () => {
      cancelAnimationFrame(frame);
      visibility.disconnect();
      size.disconnect();
    };
  }, [redraw]);

  const locate = useCallback((event: MouseEvent): [number, number] => {
    const box = ref.current!.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  }, []);

  return { ref, redraw, locate };
}
