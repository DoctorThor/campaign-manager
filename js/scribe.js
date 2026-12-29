// Transcripts. Each session has one "script" document beside it: parts[audio part] = { at, t0, lines: [[ms, text]] }.
// The desktop program does the listening; every device can read, search and correct the result.
import * as S from './store.js';
import { rec } from './rec.js';
import { desk } from './host.js';
const RATE = 16000, MINUTE = RATE * 60;
export const job = { ready: false, total: 0, getting: null, sess: null, done: 0, paused: false }; let cancel = false;
const subs = new Set(); export const onScribe = f => subs.add(f); const emit = soft => subs.forEach(f => f(soft));

export const scriptId = sess => 's' + sess;
export const script = sess => { const d = S.docs.get(scriptId(sess)); return d && !d.deleted ? d : null; };
export const waiting = s => (s.audio || []).filter(p => !script(s.id)?.parts?.[p.id]);
const cache = new WeakMap();
export function lines(sess) { // [session ms, text, still playable], in the order it was said
  const d = script(sess); if (!d) return []; const audio = new Map((S.docs.get(sess)?.audio || []).map(p => [p.id, p])), key = [...audio.values()].map(p => p.id + p.t0).join(); if (cache.get(d)?.key === key) return cache.get(d).l;
  const l = Object.entries(d.parts || {}).map(([id, p]) => ({ on: audio.has(id), t0: audio.get(id)?.t0 ?? p.t0, ...p })).sort((a, b) => a.on - b.on || a.t0 - b.t0).flatMap(p => p.lines.map(([t, x]) => [p.t0 + t, x, p.on])); cache.set(d, { key, l }); return l;
}
const low = new WeakMap(); export const lowText = sess => { const d = script(sess); if (!d) return ''; if (!low.has(d)) low.set(d, lines(sess).map(l => l[1]).join('\n').toLowerCase()); return low.get(d); };

// Names the listener gets wrong: each campaign keeps a list of "heard" and "should be"
export function fix(text, fixes) {
  for (const { a, b } of fixes || []) if (a) text = text.replace(new RegExp(`(?<![\\p{L}\\p{N}])${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{N}])`, 'giu'), () => b); return text;
}
export function refix(sess, fixes) { // returns how many lines changed
  const d = script(sess); if (!d) return 0; let n = 0; const parts = Object.fromEntries(Object.entries(d.parts).map(([k, p]) => [k, { ...p, lines: p.lines.map(([t, x]) => { const y = fix(x, fixes); if (y !== x) n++; return [t, y]; }) }])); if (n) S.patch(d.id, { parts }); return n;
}

export async function init() { if (!desk?.scribe) return; const s = await desk.scribe('status'); Object.assign(job, { ready: s.ready, total: s.total }); emit(); }
export const progress = p => { if (job.getting) { job.getting = p; emit(true); } };
export async function getModel() { // resolves to why it failed, or nothing
  job.getting = { got: 0, total: job.total }; emit(); const r = await desk.scribe('get').catch(() => ({ why: 'offline' })); job.getting = null; job.ready = !!r.ready; emit(); return r.why;
}
export const stopModel = () => desk.scribe('stop');
export async function dropModel() { stop(); await desk.scribe('remove'); job.ready = false; emit(); }

async function samples(blob) { // any recording as 16 kHz mono
  const a = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await blob.arrayBuffer()), out = a.getChannelData(0), n = a.numberOfChannels;
  for (let c = 1; c < n; c++) { const x = a.getChannelData(c); for (let i = 0; i < out.length; i++) out[i] += x[i]; } if (n > 1) for (let i = 0; i < out.length; i++) out[i] /= n; return out;
}
export const stop = () => { if (job.sess) { cancel = true; desk.scribe('close'); } };
export async function run(id, here) { // finished parts are kept, so stopping or closing the app loses at most one
  if (job.sess) return; const todo = waiting(S.docs.get(id)).filter(p => here.has(p.blob)), all = todo.reduce((n, p) => n + p.dur, 0) || 1; let past = 0; cancel = false; Object.assign(job, { sess: id, done: 0 }); emit();
  try {
    for (const p of todo) {
      const pcm = await samples((await S.idbGet('blobs', p.blob)).blob), out = [];
      for (let i = 0; i < pcm.length || !i; i += MINUTE) {
        while (rec.on && !cancel) { if (!job.paused) { job.paused = true; emit(); } await new Promise(r => setTimeout(r, 1000)); } if (job.paused) { job.paused = false; emit(); } // recording always comes first
        if (cancel) return 'stopped';
        out.push(...await desk.scribe('hear', { pcm: pcm.slice(i, i + MINUTE), first: !i, last: i + MINUTE >= pcm.length }));
        job.done = (past + p.dur * Math.min(1, (i + MINUTE) / pcm.length)) / all; emit(true);
      }
      const s = S.docs.get(id); if (!s || s.deleted) return 'stopped'; past += p.dur; const camp = S.docs.get(s.camp);
      S.put({ ...(script(id) || { id: scriptId(id), kind: 'script', camp: s.camp, sess: id }), parts: { ...script(id)?.parts, [p.id]: { at: p.at, t0: p.t0, lines: out.map(([t, x]) => [t, fix(x, camp?.fixes)]) } } });
    }
  } catch (e) { if (cancel) return 'stopped'; throw e; } finally { job.sess = null; job.paused = false; desk.scribe('close'); emit(); }
}
