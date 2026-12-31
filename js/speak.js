// Voice typing in the Windows program: what is said into the microphone is typed where the cursor is. The speech model of
// the transcripts does the listening, on this computer. Nothing that is said is kept or sent anywhere.
import * as S from './store.js';
import { desk } from './host.js';
import { job, fix, rest } from './scribe.js';
import { fit } from './fit.js';
import { misheard } from './mentions.js';
const RATE = 16000, QUIET = 2 * 60e3;
export const talk = { on: false, state: '', level: 0, near: null }; // state: opening, listening, ending
let hooks, stream, ctx, queue = [], begun, ending, pumping, heardAt, at = '', home = null, tail = null, steps = [];
const no = new Set(); export const refuse = () => { if (talk.near) no.add(talk.near.said.toLowerCase()); talk.near = null; }; // not asked again until the app is next opened
export const setup = h => { hooks = h; }; // tell(why it changed), names(), fixes(), field(doc, path, change)

// ---- the box being written in
const FITS = '#main textarea, #main input[type=text][data-f], #main [data-form=addLine] input';
const target = () => { const a = document.activeElement; if (a?.id && a.matches(FITS)) at = a.id; const t = at && document.getElementById(at); return t?.matches(FITS) ? t : null; };
function write(t, a, b, text) { // replaces a..b, in a way that Ctrl+Z can take back while the box has the cursor
  if (a === b && !text) return; home = t.dataset.f ? { doc: t.dataset.doc, f: t.dataset.f } : null;
  if (document.activeElement === t) { t.setSelectionRange(a, b); if (text ? document.execCommand('insertText', false, text) : document.execCommand('delete')) return; }
  t.setRangeText(text, a, b, 'end'); t.dispatchEvent(new Event('input', { bubbles: true }));
}
const step = (t, a, b, text) => { steps.push({ id: t.id, a, was: t.value.slice(a, b), now: text }); if (steps.length > 40) steps.shift(); write(t, a, b, text); };
function type({ text, whole }) {
  const t = target(), clean = x => fix(x, hooks.fixes()); text = clean(text);
  if (talk.near && !t?.value.includes(talk.near.said)) talk.near = null; if (!t) { if (home) hooks.field(home.doc, home.f, v => v + fit(text, v, '')); tail = null; return; } // the page was left before its last words were ready
  const v = t.value, a = t.selectionStart, single = t.tagName === 'INPUT', on = tail?.id === t.id && a === t.selectionEnd && a === tail.a + tail.text.length && v.slice(tail.a, a) === tail.text;
  if (whole && on) { // the sentence again, now that more of it is known. Only the part that differs is typed
    const now = fit(clean(whole), v.slice(0, tail.a), v.slice(a), single); let k = 0; while (k < now.length && now[k] === tail.text[k]) k++;
    step(t, tail.a + k, a, now.slice(k)); tail.text = now;
  } else {
    const b = t.selectionEnd, now = fit(text, v.slice(0, a), v.slice(b), single); step(t, a, b, now); tail = whole ? null : { id: t.id, a, text: now }; // after a jump, only a new sentence can be followed again
  }
  const x = misheard([tail?.text || text], hooks.names()).find(x => !no.has(x.said.toLowerCase())); if (x) talk.near = x; else if (talk.near && !t.value.includes(talk.near.said)) talk.near = null; // the question stays until it is answered or its words are gone
}
function obey(what) {
  const t = target(); tail = null; if (!t) return;
  if (what === 'scratch') { const s = steps.pop(); if (s && s.id === t.id && t.value.slice(s.a, s.a + s.now.length) === s.now) write(t, s.a, s.a + s.now.length, s.was); else steps = []; if (talk.near && !t.value.includes(talk.near.said)) talk.near = null; return; }
  if (t.tagName === 'INPUT') return; const a = t.selectionStart, start = !a || t.value[a - 1] === '\n';
  step(t, a, t.selectionEnd, { line: '\n', paragraph: '\n\n', bullet: start ? '- ' : '\n- ' }[what]);
}
export function correct() { // "yes, that was this name"
  const x = talk.near, t = target(); talk.near = null; tail = null; if (!x || !t) return x; const a = t.value.lastIndexOf(x.said), end = t.selectionEnd; if (a < 0) return x;
  step(t, a, a + x.said.length, x.name); if (end >= a + x.said.length) t.setSelectionRange(end + x.name.length - x.said.length, end + x.name.length - x.said.length); return x;
}

// ---- listening
async function pump() { // one piece at a time; what is said meanwhile waits its turn, also while the model is still loading
  if (pumping) return; pumping = true;
  try {
    for (let last = false; !last && (queue.length || ending);) {
      last = ending; const l = queue, pcm = new Float32Array(l.reduce((n, x) => n + x.length, 0)); queue = []; l.reduce((n, x) => (pcm.set(x, n), n + x.length), 0);
      const out = await desk.scribe('say', { pcm, first: !begun, last }); begun = true; if (talk.state === 'opening') { talk.state = 'listening'; heardAt = Date.now(); }
      for (const o of out) { heardAt = Date.now(); o.order ? obey(o.order) : type(o); } hooks.tell(last ? 'end' : out.length ? 'words' : 'state');
      if (!ending && Date.now() - heardAt > QUIET) stop('quiet');
    }
  } catch (e) { if (talk.on) { close(); hooks.tell('failed', e); } } finally { pumping = false; if (talk.on && ending) over(); }
}
let why = '';
function close() { stream?.getTracks().forEach(t => { t.onended = null; t.stop(); }); ctx?.close(); stream = ctx = null; queue = []; Object.assign(talk, { on: false, state: '', level: 0 }); job.talking = false; tail = null; clearTimeout(idle); idle = setTimeout(rest, 3 * 60e3); }
let idle, done; function over() { close(); hooks.tell('off', why); done?.(); }
export async function start(id, mic) { // id: the box to start in. Throws if the microphone does not open
  if (talk.on) return; clearTimeout(idle); at = id; Object.assign(talk, { on: true, state: 'opening', level: 0, near: null }); job.talking = true; queue = []; steps = []; tail = home = null; begun = ending = false; why = ''; heardAt = Date.now(); hooks.tell('on');
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: mic ? { ideal: mic } : undefined, echoCancellation: false, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    if (!talk.on || ending) return over(); ctx = new AudioContext({ sampleRate: RATE }); await ctx.audioWorklet.addModule('js/mic.js'); if (!ctx || ending) return over();
    stream.getAudioTracks()[0].onended = () => stop('unplugged'); const node = new AudioWorkletNode(ctx, 'mic', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' }); ctx.createMediaStreamSource(stream).connect(node);
    node.port.onmessage = ({ data }) => { if (!talk.on || ending) return; queue.push(data); talk.level = Math.min(1, Math.sqrt(data.reduce((n, v) => n + v * v, 0) / data.length) * 5); hooks.tell('level'); pump(); };
  } catch (e) { close(); throw e; }
}
export function stop(because = '') { // resolves once the last words are typed
  if (!talk.on) return Promise.resolve(); if (talk.state === 'ending') return done.wait; why = because; let go; const p = new Promise(ok => { go = ok; }); done = go; done.wait = p; talk.state = 'ending'; hooks.tell('state');
  setTimeout(() => { ending = true; talk.level = 0; stream?.getTracks().forEach(t => { t.onended = null; t.stop(); }); if (ctx && (begun || queue.length || pumping)) pump(); else if (ctx) over(); }, because === 'unplugged' ? 0 : 250); return p; // the end of a word is often still on its way
}
export const lost = () => talk.on && talk.state !== 'ending' && !target(); // the box is no longer on the screen
