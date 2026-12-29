import { useEffect, useRef, useState } from 'preact/hooks';
import type { Board3D } from './board3d/Board3D';
import type { Pose, Scene } from './scene';

const FLAT = new Float32Array(64);

interface Props {
  scene: Scene;
  label: string;
  /** Heights of the raised squares, from 0 to 1. */
  heights?: Float32Array;
  current?: number;
  pose?: Pose;
  /** Changes to bring the camera back. */
  homeKey?: number;
  onTap?: (squares: number[]) => void;
  onUnavailable?: () => void;
}

/** Loads the 3D code when it is needed and passes the scene to it. */
export default function Board3DView(props: Props) {
  const { scene, heights = FLAT, current = -1, pose, homeKey, label } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [board, setBoard] = useState<Board3D | null>(null);
  const latest = useRef(props);
  latest.current = props;

  useEffect(() => {
    let created: Board3D | null = null;
    let isGone = false;
    import('./board3d/Board3D')
      .then(async ({ Board3D }) => {
        await document.fonts?.load('500 40px "JetBrains Mono"');
        created = await Board3D.create(canvas.current!, latest.current.pose);
        if (isGone) return created.dispose();
        // The graphics driver can take the 3D view away at any time.
        canvas.current!.addEventListener('webglcontextlost', () => { if (!isGone) latest.current.onUnavailable?.(); });
        if (latest.current.onTap) created.listen((squares) => latest.current.onTap?.(squares));
        setBoard(created);
      })
      .catch((error: unknown) => {
        console.warn('No 3D board:', error);
        if (!isGone) latest.current.onUnavailable?.();
      });
    return () => {
      isGone = true;
      created?.dispose();
    };
  }, []);

  useEffect(() => board?.show(scene), [board, scene]);
  useEffect(() => board?.raise(heights, current), [board, heights, current]);
  useEffect(() => { if (board && pose) board.goHome(pose); }, [board, pose, homeKey]);

  return (
    <canvas
      ref={canvas}
      class={`board-3d${board ? ' is-ready' : ''}${props.onTap ? ' is-interactive' : ''}`}
      role="img"
      aria-label={label}
    />
  );
}
