import { useEffect, useRef, useState } from 'preact/hooks';
import { integer } from '../../lib/format';
import { prefersStill } from '../../lib/useCanvas';
import { Board2D } from './Board2D';
import Board3DView from './Board3DView';
import { Game } from './engine/game';
import { emptyScene, type Pose, type Scene } from './scene';
import { Thinker } from './Thinker';

const POSE: Pose = [-32, 36, 20.5];
const DEPTH = 3;
const LONGEST_GAME = 60;
const SECONDS_PER_MOVE = 2.4;
const LABEL = 'Partia szachów, w której silnik gra sam ze sobą';

const sceneOf = (game: Game): Scene => ({ ...emptyScene(Int8Array.from(game.board.squares)), lastMove: game.lastMove });

/** A different, quiet first move makes every game a little different. */
function newGame(): Game {
  const game = new Game();
  game.play(game.legal[Math.floor(Math.random() * game.legal.length)]);
  return game;
}

/** The engine playing against itself, with the work of both algorithms next to it. */
export default function HomeChess() {
  const root = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<Scene>(() => emptyScene(new Game().board.squares));
  const [counts, setCounts] = useState<{ minimax: number; alphabeta: number } | null>(null);
  const [has3D, setHas3D] = useState(true);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    const thinker = new Thinker();
    let game = newGame();
    let isVisible = false;
    let isRunning = false;
    let isGone = false;

    const run = async (): Promise<void> => {
      if (isRunning) return;
      isRunning = true;
      while (isVisible && !isGone && !document.hidden) {
        if (game.isOver || game.history.length > LONGEST_GAME) game = newGame();
        setScene(sceneOf(game));
        const pause = new Promise((resolve) => { setTimeout(resolve, SECONDS_PER_MOVE * 1000); });
        const { board, turn } = game;
        const found = await thinker.analyse(board, turn, DEPTH, 'alphabeta');
        const plain = await thinker.analyse(board, turn, DEPTH, 'minimax');
        if (isGone) return;
        setCounts({ minimax: plain.positions, alphabeta: found.positions });
        if (prefersStill()) break;
        await pause;
        const { from, to, promotion } = found.best.move;
        const move = game.legal.find((m) => m.from === from && m.to === to && m.promotion === promotion);
        if (move) game.play(move);
      }
      isRunning = false;
    };
    const start = (): void => { run().catch(() => setHasFailed(true)); };

    const observer = new IntersectionObserver((entries) => {
      isVisible = entries[entries.length - 1].isIntersecting;
      if (isVisible) start();
    });
    observer.observe(root.current!);
    document.addEventListener('visibilitychange', start);
    return () => {
      isGone = true;
      observer.disconnect();
      document.removeEventListener('visibilitychange', start);
      thinker.dispose();
    };
  }, []);

  return (
    <div class="home-chess" ref={root}>
      {has3D ? (
        <Board3DView scene={scene} pose={POSE} label={LABEL} onUnavailable={() => setHas3D(false)} />
      ) : (
        <div class="home-board" role="img" aria-label={LABEL}>
          <div inert><Board2D scene={scene} onTap={() => {}} /></div>
        </div>
      )}
      {!hasFailed && (
        <dl class="comparison">
          <div><dt>Minimax</dt><dd>{counts ? integer(counts.minimax) : '…'}</dd></div>
          <div><dt>Alfa-beta</dt><dd class="gold">{counts ? integer(counts.alphabeta) : '…'}</dd></div>
        </dl>
      )}
    </div>
  );
}
