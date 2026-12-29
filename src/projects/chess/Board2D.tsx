import { useEffect, useRef, useState } from 'preact/hooks';
import { prefersStill } from '../../lib/useCanvas';
import { squareName } from './engine/game';
import { pieceImage, pieceName } from './pieces';
import { castlingRook, type Scene } from './scene';

const ARROWS: Record<string, [number, number]> = {
  ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
};

/** The flat board. It can be played with the keyboard. */
export function Board2D({ scene, onTap }: { scene: Scene; onTap: (squares: number[]) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState(52);
  const { lastMove } = scene;

  useEffect(() => {
    if (!lastMove || prefersStill()) return;
    const rook = castlingRook(lastMove);
    for (const { from, to } of rook ? [lastMove, rook] : [lastMove]) {
      const image = root.current?.querySelector(`[data-square="${to}"] img`);
      const [dx, dy] = [(from & 7) - (to & 7), (from >> 3) - (to >> 3)];
      image?.animate(
        [{ transform: `translate(${dx * 100}%, ${dy * 100}%)`, zIndex: 2 }, { transform: 'none', zIndex: 2 }],
        { duration: 260, easing: 'cubic-bezier(.3,.7,.3,1)' },
      );
    }
  }, [lastMove]);

  const move = (event: KeyboardEvent): void => {
    const step = ARROWS[event.key];
    if (!step) return;
    event.preventDefault();
    const row = Math.min(7, Math.max(0, (focused >> 3) + step[0]));
    const col = Math.min(7, Math.max(0, (focused & 7) + step[1]));
    setFocused(row * 8 + col);
    root.current?.querySelector<HTMLElement>(`[data-square="${row * 8 + col}"]`)?.focus();
  };

  return (
    <div class="board-2d">
      <div ref={root} role="group" aria-label="Szachownica. Strzałki przesuwają po polach, Enter wybiera." onKeyDown={move}>
        {Array.from(scene.squares, (piece, square) => {
          const target = scene.targets.get(square);
          const name = squareName(square);
          const state = [
            ((square >> 3) + (square & 7)) % 2 ? 'is-dark' : '',
            square === lastMove?.from || square === lastMove?.to ? 'is-last' : '',
            square === scene.check ? 'is-check' : '',
            square === scene.selected ? 'is-selected' : '',
            target === undefined ? '' : target ? 'is-capture' : 'is-target',
          ].filter(Boolean).join(' ');
          return (
            <button
              key={square}
              type="button"
              data-square={square}
              class={state}
              tabIndex={square === focused ? 0 : -1}
              aria-pressed={square === scene.selected}
              aria-label={`${name}, ${piece ? pieceName(piece) : 'puste'}${target === undefined ? '' : ', możliwy ruch'}`}
              onFocus={() => setFocused(square)}
              onClick={() => onTap([square])}
            >
              {(square & 7) === 0 && <span class="rank">{name[1]}</span>}
              {square > 55 && <span class="file">{name[0]}</span>}
              {piece !== 0 && <img src={pieceImage(piece)} alt="" draggable={false} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
