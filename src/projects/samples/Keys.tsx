import { useEffect, useRef, useState } from 'preact/hooks';
import { BLACK_WIDTH, LEFT_KEY, middleOf, RIGHT_KEY, WHITE_KEYS } from './keyboard';
import { FIRST_KEY, isBlack, keyName, LAST_KEY } from './network';

const ALL = Array.from({ length: RIGHT_KEY - LEFT_KEY + 1 }, (_, i) => LEFT_KEY + i);
/** Physical places of the letters, so that they work with every keyboard layout. */
const CODES = ['KeyA', 'KeyW', 'KeyS', 'KeyE', 'KeyD', 'KeyF', 'KeyT', 'KeyG', 'KeyY', 'KeyH', 'KeyU', 'KeyJ', 'KeyK'];
const FIRST_LETTER = 60;

interface Props {
  isInTune?: (key: number) => boolean;
  lit: readonly number[];
  onPlay?: (key: number) => void;
}

/** A piano. Without `onPlay` it is only a picture. */
export function Keys({ isInTune, lit, onPlay }: Props) {
  const [focused, setFocused] = useState(FIRST_LETTER);
  const root = useRef<HTMLDivElement>(null);
  const play = useRef(onPlay);
  play.current = onPlay;

  useEffect(() => {
    if (!play.current) return;
    const press = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement;
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || target.matches('input, select, textarea')) return;
      if (document.querySelector('dialog[open]')) return;
      const index = CODES.indexOf(event.code);
      if (index >= 0) play.current?.(FIRST_LETTER + index);
    };
    addEventListener('keydown', press);
    return () => removeEventListener('keydown', press);
  }, []);

  const move = (event: KeyboardEvent): void => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const key = Math.min(LAST_KEY, Math.max(FIRST_KEY, focused + step));
    setFocused(key);
    root.current!.querySelector<HTMLElement>(`[data-key="${key}"]`)?.focus();
  };

  return (
    <div class="keys" ref={root} role={onPlay ? 'group' : undefined} aria-label={onPlay ? 'Klawiatura' : undefined} aria-hidden={!onPlay} onKeyDown={move}>
      {ALL.map((key) => {
        const width = (isBlack(key) ? BLACK_WIDTH : 1) / WHITE_KEYS;
        const isPlayable = key >= FIRST_KEY && key <= LAST_KEY;
        const isGood = !isInTune || isInTune(key);
        const names = [isBlack(key) && 'is-black', lit.includes(key) && 'is-lit', !isPlayable && 'is-silent', isPlayable && !isGood && 'is-off'];
        const props = {
          key,
          class: names.filter(Boolean).join(' '),
          style: { left: `${(middleOf(key) - width / 2) * 100}%`, width: `${width * 100}%` },
        };
        const name = key % 12 === 0 && isPlayable ? <span aria-hidden="true">{keyName(key)}</span> : null;
        if (!onPlay || !isPlayable) return <i {...props} aria-hidden="true">{name}</i>;
        return (
          <button
            {...props}
            type="button"
            data-key={key}
            tabIndex={key === focused ? 0 : -1}
            aria-label={`${keyName(key)}${isGood ? '' : ', nie stroi'}`}
            onPointerDown={(event) => {
              if (event.button || event.pointerType === 'touch') return;
              setFocused(key);
              onPlay(key);
            }}
            onClick={(event) => {
              // A mouse already played on the way down. Touch waits for a tap, so that a swipe can scroll.
              if (event.detail && (event as unknown as PointerEvent).pointerType !== 'touch') return;
              setFocused(key);
              onPlay(key);
            }}
          >
            {name}
          </button>
        );
      })}
    </div>
  );
}
