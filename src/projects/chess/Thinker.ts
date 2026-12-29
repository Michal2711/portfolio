import type { Board, Side } from './engine/board';
import type { Algorithm, Analysis } from './engine/search';
import type { SearchReply, SearchRequest } from './worker';

/** Asks the worker for one analysis at a time. */
export class Thinker {
  private worker: Worker | null = null;
  private id = 0;
  private pending: { resolve: (analysis: Analysis) => void; reject: (error: Error) => void } | null = null;

  analyse(board: Board, side: Side, depth: number, algorithm: Algorithm): Promise<Analysis> {
    this.cancel();
    this.worker ??= this.start();
    const request: SearchRequest = {
      id: ++this.id, squares: board.squares, castling: board.castling, enPassant: board.enPassant, side, depth, algorithm,
    };
    this.worker.postMessage(request);
    return new Promise((resolve, reject) => { this.pending = { resolve, reject }; });
  }

  private start(): Worker {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<SearchReply>) => {
      if (data.id !== this.id) return;
      this.pending?.resolve(data.analysis);
      this.pending = null;
    };
    worker.onerror = () => {
      this.pending?.reject(new Error('The search has failed'));
      this.pending = null;
    };
    return worker;
  }

  /** Stops a running search. Its promise never settles. */
  cancel(): void {
    if (!this.pending) return;
    this.pending = null;
    this.worker?.terminate();
    this.worker = null;
  }

  dispose(): void {
    this.pending = null;
    this.worker?.terminate();
    this.worker = null;
  }
}
