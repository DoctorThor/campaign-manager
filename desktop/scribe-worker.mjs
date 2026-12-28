// Turns speech into text in its own process, so a long session never slows the window down.
import { createRequire } from 'node:module'; import path from 'node:path';
const RATE = 16000, WINDOW = 512; let sherpa, recognizer, vadConfig, vad, held;

function open({ dir, vadFile, threads }) {
  sherpa = createRequire(import.meta.url)('sherpa-onnx-node'); const f = n => path.join(dir, n);
  recognizer = new sherpa.OfflineRecognizer({ featConfig: { sampleRate: RATE, featureDim: 80 }, modelConfig: { transducer: { encoder: f('encoder.int8.onnx'), decoder: f('decoder.int8.onnx'), joiner: f('joiner.int8.onnx') }, tokens: f('tokens.txt'), modelType: 'nemo_transducer', numThreads: threads, provider: 'cpu', debug: 0 } });
  vadConfig = { sileroVad: { model: vadFile, threshold: 0.35, minSpeechDuration: 0.25, minSilenceDuration: 0.5, maxSpeechDuration: 20, windowSize: WINDOW }, sampleRate: RATE, numThreads: 1, debug: 0 };
}
// Audio arrives in order, a minute at a time. Returns [milliseconds, text] for each stretch of speech that has finished.
function hear({ pcm, first, last }) {
  if (first) { vad = new sherpa.Vad(vadConfig, 60); held = new Float32Array(0); }
  const all = new Float32Array(held.length + pcm.length), lines = []; all.set(held); all.set(pcm, held.length); let i = 0;
  const take = () => { while (!vad.isEmpty()) { const s = vad.front(false); vad.pop(); const stream = recognizer.createStream(); stream.acceptWaveform({ samples: s.samples, sampleRate: RATE }); recognizer.decode(stream); const text = recognizer.getResult(stream).text.trim(); if (text) lines.push([Math.round(s.start / RATE * 1000), text]); } }; // Electron does not allow external buffers, hence front(false)
  for (; i + WINDOW <= all.length; i += WINDOW) { vad.acceptWaveform(all.slice(i, i + WINDOW)); take(); }
  held = all.slice(i); if (last) { vad.flush(); take(); vad = null; }
  return lines;
}
process.parentPort.on('message', ({ data: { id, op, arg } }) => {
  try { process.parentPort.postMessage({ id, out: (op === 'open' ? open : hear)(arg) ?? null }); } catch (e) { process.parentPort.postMessage({ id, err: e.message }); }
});
