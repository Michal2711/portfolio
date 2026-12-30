import type { Voice } from './network';
import type { Answer, Note, Order } from './worker';

const KEPT = 150;
const nameOf = (voice: Voice, key: number): string => Object.values(voice).concat(key).join();

interface Job {
  voice: Voice;
  key: number;
  promise: Promise<Note>;
  resolve: (note: Note) => void;
  isSent: boolean;
}

/** Orders notes from the worker one at a time, the ones that somebody waits for first. */
export class NoteMaker {
  private readonly worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  private readonly jobs = new Map<string, Job>();
  /** Notes that somebody waits for, and notes made just in case. */
  private urgent: string[] = [];
  private spare: string[] = [];
  private current: string | null = null;

  constructor(onStatus: (status: 'ready' | 'failed') => void) {
    this.worker.onmessage = ({ data }: MessageEvent<Answer>) => {
      if (data.kind !== 'note') {
        onStatus(data.kind);
        return;
      }
      this.jobs.get(this.current!)?.resolve(data);
      this.current = null;
      this.next();
    };
    this.worker.onerror = () => onStatus('failed');
  }

  make(voice: Voice, key: number): Promise<Note> {
    const name = this.add(voice, key);
    this.spare = this.spare.filter((other) => other !== name);
    if (!this.jobs.get(name)!.isSent && !this.urgent.includes(name)) this.urgent.push(name);
    this.next();
    return this.jobs.get(name)!.promise;
  }

  /** Makes these notes in free time, instead of the ones that were prepared before. */
  prepare(voice: Voice, keys: readonly number[]): void {
    for (const name of this.spare) this.jobs.delete(name);
    this.spare = [];
    for (const key of keys) {
      const name = this.add(voice, key);
      if (!this.jobs.get(name)!.isSent && !this.urgent.includes(name)) this.spare.push(name);
    }
    this.next();
  }

  close(): void {
    this.worker.terminate();
  }

  private add(voice: Voice, key: number): string {
    const name = nameOf(voice, key);
    if (!this.jobs.has(name)) {
      let resolve!: (note: Note) => void;
      const promise = new Promise<Note>((done) => (resolve = done));
      this.jobs.set(name, { voice, key, promise, resolve, isSent: false });
      const oldest = [...this.jobs].find(([other, job]) => job.isSent && other !== this.current);
      if (this.jobs.size > KEPT && oldest) this.jobs.delete(oldest[0]);
    }
    return name;
  }

  private next(): void {
    if (this.current !== null) return;
    const name = this.urgent.shift() ?? this.spare.shift();
    if (name === undefined) return;
    const job = this.jobs.get(name)!;
    job.isSent = true;
    this.current = name;
    this.worker.postMessage({ voice: job.voice, key: job.key } satisfies Order);
  }
}
