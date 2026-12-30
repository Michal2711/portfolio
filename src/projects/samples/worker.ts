/** Runs the network and turns its pictures into sound, away from the page itself. */
import * as ort from 'onnxruntime-web/wasm';
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import model from './model.onnx?url';
import { networkInput, type Voice } from './network';
import { pictureToSound } from './sound';

export interface Order {
  voice: Voice;
  key: number;
}
export interface Note {
  picture: Float32Array<ArrayBuffer>;
  sound: Float32Array<ArrayBuffer>;
  /** Milliseconds for the network and for the sound. */
  times: [number, number];
}
export type Answer = { kind: 'ready' } | { kind: 'failed' } | ({ kind: 'note' } & Note);

const answer = (message: Answer, transfer: Transferable[] = []): void => postMessage(message, { transfer });

ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = { wasm };
const session = ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
session.then(() => answer({ kind: 'ready' }), () => answer({ kind: 'failed' }));

let queue = Promise.resolve();
onmessage = ({ data: { voice, key } }: MessageEvent<Order>) => {
  queue = queue.then(async () => {
    const network = await session;
    const start = performance.now();
    const input = networkInput(voice, key);
    const { spectrogram } = await network.run({ input: new ort.Tensor('float32', input, [1, input.length]) });
    const picture = Float32Array.from(spectrogram.data as Float32Array);
    const painted = performance.now();
    const sound = pictureToSound(picture);
    answer(
      { kind: 'note', picture, sound, times: [painted - start, performance.now() - painted] },
      [picture.buffer, sound.buffer],
    );
  }).catch(() => answer({ kind: 'failed' }));
};
