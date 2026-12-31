// Turns speech into text in its own process, so a long session never slows the window down.
import { createRequire } from 'node:module'; import path from 'node:path'; import { order } from './orders.mjs';
const RATE = 16000, WINDOW = 512; let sherpa, recognizer, vadConfig;

function open({ dir, vadFile, threads }) {
  sherpa = createRequire(import.meta.url)('sherpa-onnx-node'); const f = n => path.join(dir, n);
  recognizer = new sherpa.OfflineRecognizer({ featConfig: { sampleRate: RATE, featureDim: 80 }, modelConfig: { transducer: { encoder: f('encoder.int8.onnx'), decoder: f('decoder.int8.onnx'), joiner: f('joiner.int8.onnx') }, tokens: f('tokens.txt'), modelType: 'nemo_transducer', numThreads: threads, provider: 'cpu', debug: 0 } });
  vadConfig = { sileroVad: { model: vadFile, threshold: 0.35, minSpeechDuration: 0.25, minSilenceDuration: 0.5, maxSpeechDuration: 20, windowSize: WINDOW }, sampleRate: RATE, numThreads: 1, debug: 0 };
}
const read = samples => { const stream = recognizer.createStream(); stream.acceptWaveform({ samples, sampleRate: RATE }); recognizer.decode(stream); return recognizer.getResult(stream).text.trim(); };
// Cuts sound that arrives in pieces into stretches of speech
function cutter(config) {
  const vad = new sherpa.Vad(config, 60); let held = new Float32Array(0);
  return (pcm, last, each) => {
    const all = new Float32Array(held.length + pcm.length); all.set(held); all.set(pcm, held.length); let i = 0;
    const take = () => { while (!vad.isEmpty()) { const s = vad.front(false); vad.pop(); each(s); } }; // Electron does not allow external buffers, hence front(false)
    for (; i + WINDOW <= all.length; i += WINDOW) { vad.acceptWaveform(all.slice(i, i + WINDOW)); take(); }
    held = all.slice(i); if (last) { vad.flush(); take(); }
  };
}
// A recording, a minute at a time. Returns [milliseconds, text] for each stretch of speech that has finished.
let tape;
function hear({ pcm, first, last }) {
  if (first) tape = cutter(vadConfig); const lines = [];
  tape(pcm, last, s => { const text = read(s.samples); if (text) lines.push([Math.round(s.start / RATE * 1000), text]); }); if (last) tape = null; return lines;
}
// Voice typing, a moment at a time. People stop to think in the middle of a sentence, so each stretch is also read together
// with the ones just before it: `whole` then takes the place of what those gave. Returns [{ text, whole }] or [{ order }].
const THINK = 5 * RATE, LONGEST = 28 * RATE, GAP = 0.4 * RATE; let mic, run, end;
function say({ pcm, first, last }) {
  if (first) { mic = cutter({ ...vadConfig, sileroVad: { ...vadConfig.sileroVad, minSilenceDuration: 0.6, maxSpeechDuration: 12 } }); run = null; } const out = [];
  mic(pcm, last, ({ samples, start }) => {
    const text = read(samples), what = order(text), pause = start - end; if (!text) return; end = start + samples.length; if (what) { run = null; return out.push({ order: what }); }
    if (!run || pause > THINK || run.length + samples.length > LONGEST) { run = samples; return out.push({ text }); }
    const gap = Math.round(Math.max(0, Math.min(pause, GAP))), all = new Float32Array(run.length + gap + samples.length); all.set(run); all.set(samples, run.length + gap); run = all; out.push({ text, whole: read(all) });
  });
  if (last) mic = run = null; return out;
}
process.parentPort.on('message', ({ data: { id, op, arg } }) => {
  try { process.parentPort.postMessage({ id, out: ({ open, hear, say })[op](arg) ?? null }); } catch (e) { process.parentPort.postMessage({ id, err: e.message }); }
});
