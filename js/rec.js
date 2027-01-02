// Session recorder. Audio is written to the device every few seconds and split into parts of
// PART minutes, so a crash or flat battery loses seconds, not the session.
import * as S from './store.js';
import { phone } from './host.js';
const PART = 10 * 60e3, SLICE = 4000;
export const rec = { on: false, paused: false, sess: null, level: 0, warn: '' };
const subs = new Set(); export const onRec = f => { subs.add(f); return () => subs.delete(f); }; const emit = () => subs.forEach(f => f());
let stream, mr, seg, ctx, an, wake, base = 0, activeMs = 0, since = 0, freeLock, timer, opts, finishing = [];

export const now = () => phone ? phone.state().ms : base + activeMs + (since ? Date.now() - since : 0); // ms on the session's own timeline
export const audioEnd = s => (s?.audio || []).reduce((a, p) => Math.max(a, p.t0 + p.dur), 0);
const mime = () => ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported(t)) || '';
export const supported = () => !!phone || !!(navigator.mediaDevices?.getUserMedia && self.MediaRecorder);

export async function start(sessId, o = {}) {
  if (rec.on) return; opts = o;
  if (phone) { await phone.start({ sess: sessId, base: Math.round(audioEnd(S.docs.get(sessId))), mic: o.mic || '', bits: o.bits || 32000, clean: !!o.clean }); return follow(); }
  if (navigator.locks) { // one recording per device, and recovery never touches a live one
    const got = await new Promise(ok => navigator.locks.request('recording', { ifAvailable: true }, l => { ok(!!l); return l && new Promise(r => { freeLock = r; }); }));
    if (!got) throw new Error('Another tab or window is already recording.');
  }
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: o.mic ? { ideal: o.mic } : undefined, echoCancellation: false, noiseSuppression: !!o.clean, autoGainControl: true, channelCount: 1 } }); }
  catch (e) { freeLock?.(); throw e; }
  const track = stream.getAudioTracks()[0];
  track.onended = () => { if (rec.on) { stop(); rec.warn = 'The microphone was disconnected, so recording stopped. What you had is saved.'; emit(); } };
  track.onmute = () => { rec.warn = 'Another app or a call has taken the microphone.'; emit(); };
  track.onunmute = () => { rec.warn = ''; emit(); };
  try { ctx = new AudioContext(); an = ctx.createAnalyser(); an.fftSize = 512; ctx.createMediaStreamSource(stream).connect(an); } catch { an = null; }
  Object.assign(rec, { on: true, paused: false, sess: sessId, warn: '' });
  base = audioEnd(S.docs.get(sessId)); activeMs = 0; since = Date.now();
  part(); lockScreen(); timer = setInterval(tick, 200); emit();
}
function tick() {
  if (an) { const b = new Uint8Array(an.fftSize); an.getByteTimeDomainData(b); rec.level = Math.min(1, Math.sqrt(b.reduce((a, v) => a + (v - 128) ** 2, 0) / b.length) / 32); }
  if (!rec.paused && now() - seg.t0 > PART) { const old = mr; part(); old.stop(); } // overlap by an instant rather than leave a gap
  emit();
}
function part() {
  const me = { id: S.uid(), sess: rec.sess, t0: now(), dur: 0, at: Date.now(), type: '' }, m = new MediaRecorder(stream, { mimeType: mime(), audioBitsPerSecond: opts.bits || 32000 });
  me.type = (m.mimeType || 'audio/webm').split(';')[0]; let q = S.idbPut('recs', { ...me });
  m.ondataavailable = e => { if (!e.data.size) return; me.dur = (me.end ?? now()) - me.t0; const row = { ...me }; q = q.then(() => S.addChunk(me.id, e.data)).then(() => S.idbPut('recs', row)).catch(() => { rec.warn = 'This device is out of storage. Stop now and free some space.'; emit(); }); };
  const over = new Promise(ok => { m.onstop = () => q.then(() => assemble(me)).catch(() => {}).then(ok); });
  finishing.push(over); over.then(() => { finishing = finishing.filter(x => x !== over); });
  const stopNow = m.stop.bind(m); m.stop = () => { me.end = now(); stopNow(); };
  m.start(SLICE); mr = m; seg = me;
}
async function assemble(r) {
  const chunks = await S.getChunks(r.id);
  if (chunks.length && r.dur > 0) await attach(r, new Blob(chunks, { type: r.type }));
  await S.idbDel('recs', r.id); await S.dropChunks(r.id);
}
async function attach(r, blob) {
    const ref = await S.saveBlob(blob, r.type, r.id), s = S.docs.get(r.sess);
    const p = { id: r.id, ...ref, t0: r.t0, dur: r.dur, at: r.at };
    if (s && !s.deleted) { if (!(s.audio || []).some(x => x.id === r.id)) S.patch(r.sess, { audio: [...(s.audio || []), p].sort((a, b) => a.t0 - b.t0) }); }
    else S.put({ kind: 'sess', camp: s?.camp || S.list('camp')[0]?.id, title: 'Recovered recording', date: localDate(new Date(r.at)), audio: [p] });
}

// On Android a service of the app records, so it carries on with the screen off or the app closed.
// It leaves finished parts and marked moments on the device, and they are taken in here.
let seen = 0, taking = Promise.resolve();
const take = () => { const p = taking.then(async () => {
  const { parts, marks } = await phone.pending(); let cut = 0;
  for (const r of parts.sort((a, b) => a.t0 - b.t0)) {
    await attach({ ...r, type: 'audio/ogg' }, new Blob([await (await fetch('rec/' + r.id)).arrayBuffer()], { type: 'audio/ogg' }));
    await S.idbGet('docs', r.sess); await phone.drop(r.id); if (!r.whole) cut++; // reading back waits until the session itself is stored
  }
  for (const m of marks) { const s = S.docs.get(m.sess); if (s && !s.deleted && !(s.marks || []).some(x => x.id === m.id)) S.patch(m.sess, { marks: [...(s.marks || []), { id: m.id, t: m.t, n: '' }] }); await S.idbGet('docs', m.sess); }
  if (marks.length) await phone.dropMarks(marks.map(m => m.id)); return cut;
}); taking = p.catch(() => {}); return p; };
function follow() { // also picks up a recording that was started before the screens were last opened
  const s = phone.state(); seen = s.seq; if (!s.on || rec.on) return; Object.assign(rec, { on: true, paused: s.paused, sess: s.sess, warn: s.warn, level: 0 }); clearInterval(timer); timer = setInterval(watch, 200); emit();
}
function watch() {
  const s = phone.state(); Object.assign(rec, { paused: s.paused, level: s.level, warn: s.warn }); if (s.seq !== seen) { seen = s.seq; take().catch(() => {}); }
  if (!s.on) return ended(); emit();
}
let ending = null; const ended = () => ending ||= (async () => { clearInterval(timer); await take().catch(() => {}); rec.on = false; rec.level = 0; rec.warn = phone.state().warn; emit(); ending = null; })();

export const localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function pause() {
  if (!rec.on) return; if (phone) return phone.pause(!rec.paused).then(watch);
  if (rec.paused) { mr.resume(); since = Date.now(); rec.paused = false; }
  else { mr.pause(); activeMs += Date.now() - since; since = 0; rec.paused = true; }
  emit();
}
export async function stop() {
  if (!rec.on) return; if (phone) { await phone.stop(); return ended(); } if (mr.state !== 'inactive') mr.stop();
  if (since) { activeMs += Date.now() - since; since = 0; }
  clearInterval(timer); rec.on = false; rec.level = 0;
  await Promise.all(finishing);
  stream.getTracks().forEach(t => { t.onended = null; t.stop(); }); ctx?.close(); wake?.release?.(); wake = null; freeLock?.(); emit();
}
async function lockScreen() { try { wake = await navigator.wakeLock.request('screen'); } catch { /* keeps recording; the screen may just dim */ } }
document.addEventListener('visibilitychange', () => { if (rec.on && document.visibilityState === 'visible') lockScreen(); });

// After a crash or a closed app: turn whatever was written into a normal recording.
export async function recover() {
  if (phone) { const n = await take(); follow(); return n; }
  const go = async lock => { if (lock === null) return 0; const l = await S.idbAll('recs'); for (const r of l) await assemble(r); return l.filter(r => r.dur > 0).length; };
  return navigator.locks ? navigator.locks.request('recording', { ifAvailable: true }, go) : go();
}

// Playback across parts. Recorded files carry no length, so the known part lengths are used.
export const player = { sess: null, i: -1, el: new Audio(), rate: 1, missing: null };
player.el.preload = 'auto';
player.el.addEventListener('ended', () => { const p = parts(); if (p[player.i + 1]) seek(player.sess, p[player.i + 1].t0, true); });
const parts = () => S.docs.get(player.sess)?.audio || [];
export const position = () => { const p = parts()[player.i]; return p ? p.t0 + Math.min(p.dur, player.el.currentTime * 1000) : 0; };
export async function seek(sess, ms, play = true) {
  if (player.sess !== sess) { player.sess = sess; player.i = -1; }
  const l = parts(); const i = l.findLastIndex((p, n) => ms >= p.t0 || n === 0); if (i < 0) return;
  const el = player.el, p = l[i]; player.missing = null;
  if (i !== player.i) {
    el.pause(); const u = await S.blobUrl(p.blob);
    if (!u) { player.missing = p; return false; }
    player.i = i; el.src = u; await new Promise((ok, no) => { el.onloadedmetadata = ok; el.onerror = () => no(new Error('This recording could not be played on this device.')); });
    if (!isFinite(el.duration)) await new Promise(ok => { const t = setTimeout(ok, 3000); el.ondurationchange = () => { if (isFinite(el.duration)) { clearTimeout(t); el.ondurationchange = null; ok(); } }; el.currentTime = 1e8; });
  }
  el.currentTime = Math.max(0, (ms - p.t0) / 1000); el.playbackRate = player.rate; if (play) await el.play(); return true;
}
