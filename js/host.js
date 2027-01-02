// What the app runs in. `desk` is the Windows program, `phone` the Android app, and `host` whichever of
// them is there. On the web all three are empty. The Android side is android/, MainActivity.java.
export const desk = self.desktop;
const N = self.Native, wait = new Map(); let n = 0;
self.nativeReply = (id, ok, v) => { const w = wait.get(id); wait.delete(id); ok ? w?.[0](v) : w?.[1](new Error(v)); };
const call = (op, arg = '') => new Promise((ok, no) => { wait.set(++n, [ok, no]); N.call(n, op, String(arg)); });
const b64 = blob => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result.slice(f.result.indexOf(',') + 1)); f.onerror = () => no(f.error); f.readAsDataURL(blob); });
let saving = Promise.resolve(); // one file at a time
function keep(name, blob, backup) {
  const go = async () => { await call('fileStart'); for (let i = 0; i < blob.size; i += 786432) await call('fileAdd', await b64(blob.slice(i, i + 786432))); await call('fileEnd', JSON.stringify({ name, type: blob.type || 'application/octet-stream', backup })); };
  const p = saving.then(go); saving = p.catch(() => {}); return p;
}
export const phone = N ? {
  version: N.version(), state: () => JSON.parse(N.state()),
  start: o => call('recStart', JSON.stringify(o)), pause: p => call('recPause', p), stop: () => call('recStop'), pending: () => call('pending').then(JSON.parse), drop: id => call('drop', id), dropMarks: l => call('dropMarks', JSON.stringify(l)), mics: () => call('mics').then(JSON.parse),
  setSecret: v => call('secretSet', JSON.stringify([v])), getSecret: () => call('secretGet'),
  ddb: id => call('ddb', id).then(t => { try { const j = JSON.parse(t); return j.why ? j : j.data?.classes && String(j.data.id) === id ? { data: j.data } : { why: 'changed' }; } catch { return { why: 'changed' }; } }),
  save: (name, blob) => keep(name, blob, false), backup: (blob, name) => keep(name || `Campaign backup ${new Date().toLocaleDateString('sv')}.zip`, blob, true), // a name of its own is written over; the dated ones are kept for 14 days
  deliver(to, id, bytes, hello) { const go = async () => { await call('fileStart'); const b = new Blob([bytes]); for (let i = 0; i < b.size; i += 786432) await call('fileAdd', await b64(b.slice(i, i + 786432))); return Uint8Array.from(atob(await call('deliver', JSON.stringify({ to, id, hello }))), c => c.charCodeAt(0)); }, p = saving.then(go); saving = p.catch(() => {}); return p; }, // over Wi-Fi to the computer that keeps recordings
  widget: o => call('widget', o), calWidget: o => call('calWidget', o), pinWidget: k => call('pinWidget', k), asked: () => N.asked(), keyboard: () => call('keyboard'), // the home screen widgets: what they show, and what a tap on one wants
  updates: () => call('updates').then(JSON.parse), allowUpdates: () => call('allowUpdates'), getUpdate: u => call('getUpdate', u), installUpdate: () => call('installUpdate'), // new versions of the app itself
  bars: (top, bottom) => call('bars', `${top} ${bottom}`), settings: () => call('settings'), outside: u => call('outside', u)
} : null;
export const host = desk || phone;
