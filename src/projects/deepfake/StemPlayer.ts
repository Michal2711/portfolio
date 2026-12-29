import type { Band } from './results';

/** Plays the four stems of a song together, so that one of them or one band can be turned down. */
export class StemPlayer {
  private context: AudioContext | null = null;
  private buffers: AudioBuffer[] = [];
  private urls: readonly string[] = [];
  private sources: AudioBufferSourceNode[] = [];
  private gains: GainNode[] = [];
  private filter: BiquadFilterNode | null = null;
  private startedAt = 0;
  private offset = 0;
  private request = 0;
  private mutedStem = -1;
  private quietBand: Band | null = null;

  constructor(private readonly onEnd: () => void) {}

  get isPlaying(): boolean {
    return this.sources.length > 0;
  }

  get position(): number {
    return this.isPlaying ? this.offset + Math.max(0, this.context!.currentTime - this.startedAt) : this.offset;
  }

  /** Resolves to false when another song was chosen in the meantime. */
  async play(urls: readonly string[]): Promise<boolean> {
    const request = ++this.request;
    this.context ??= new AudioContext();
    void this.context.resume();
    if (this.urls.join() !== urls.join()) {
      const context = this.context;
      const buffers = await Promise.all(urls.map(async (url) => {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`${response.status} ${url}`);
        return context.decodeAudioData(await response.arrayBuffer());
      }));
      if (request !== this.request) return false;
      this.buffers = buffers;
      this.urls = urls;
    }
    this.start();
    return true;
  }

  pause(): void {
    this.request++;
    this.offset = this.position;
    this.release();
  }

  reset(): void {
    this.pause();
    this.offset = 0;
  }

  seek(seconds: number): void {
    const wasPlaying = this.isPlaying;
    this.release();
    this.offset = seconds;
    if (wasPlaying) this.start();
  }

  /** Mutes one stem (-1 for none) and turns one band down to a quarter. */
  setMix(mutedStem: number, quietBand: Band | null): void {
    this.mutedStem = mutedStem;
    this.quietBand = quietBand;
    if (!this.isPlaying || !this.filter) return;
    const now = this.context!.currentTime;
    this.gains.forEach((gain, stem) => gain.gain.setTargetAtTime(stem === mutedStem ? 0 : 1, now, 0.04));
    this.tune(this.filter);
  }

  private tune(filter: BiquadFilterNode): void {
    const now = this.context!.currentTime;
    if (this.quietBand) {
      const [low, high] = this.quietBand;
      const center = Math.sqrt(low * high);
      filter.frequency.setTargetAtTime(center, now, 0.02);
      filter.Q.value = center / (high - low);
    }
    filter.gain.setTargetAtTime(this.quietBand ? -12 : 0, now, 0.04);
  }

  private start(): void {
    this.release();
    const context = this.context!;
    if (this.offset >= this.buffers[0].duration - 0.1) this.offset = 0;
    this.startedAt = context.currentTime + 0.05;
    this.filter = context.createBiquadFilter();
    this.filter.type = 'peaking';
    this.filter.gain.value = 0;
    this.filter.connect(context.destination);
    this.tune(this.filter);
    this.gains = this.buffers.map((_, stem) => {
      const gain = context.createGain();
      gain.gain.value = stem === this.mutedStem ? 0 : 1;
      gain.connect(this.filter!);
      return gain;
    });
    this.sources = this.buffers.map((buffer, stem) => {
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(this.gains[stem]);
      source.start(this.startedAt, this.offset);
      return source;
    });
    this.sources[0].onended = () => {
      this.release();
      this.offset = 0;
      this.onEnd();
    };
  }

  private release(): void {
    for (const source of this.sources) {
      source.onended = null;
      source.stop();
      source.disconnect();
    }
    this.sources = [];
    this.filter?.disconnect();
    this.filter = null;
  }
}
