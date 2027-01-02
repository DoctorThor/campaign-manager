// Where recordings are kept: in the data repository on GitHub, or in a folder on one Windows computer. The choice is a
// document (kind `conf`), so it reaches every device. The computer with the folder moves its own recordings there, copies
// down any still on GitHub, and can take in recordings from the other devices over Wi-Fi.
import * as S from './store.js';
import * as Sync from './sync.js';
import { desk, phone } from './host.js';
import { rec } from './rec.js';
const ID = 'settings', sound = r => /^audio|^video/.test(r.type), EXT = [[/mp4/, 'm4a'], [/mpeg/, 'mp3'], [/ogg/, 'ogg'], [/wav/, 'wav']];
export const shelf = { dir: null, ok: false, files: [], old: [], err: '' }; // the folder as last read, on the computer that has it
export const line = { on: false, err: '', left: 0, busy: false, missed: 0 }; // sending or receiving over Wi-Fi
const subs = new Set(); export const onFolder = f => { subs.add(f); return () => subs.delete(f); }; const emit = () => subs.forEach(f => f());
let me = '', sent = {}, next = 0;

export const conf = () => S.docs.get(ID) || {};
export const inFolder = () => conf().mode === 'folder';
export const home = () => inFolder() && !!desk && conf().pc === me; // this is the computer with the folder
export const canSend = () => inFolder() && !home() && !!(desk || phone);
const lan = () => conf().lan?.pc === conf().pc ? conf().lan : null; // only while the computer that set it up still has the folder
export const ext = type => EXT.find(([re]) => re.test(type))?.[1] || 'webm';
const set = o => S.put({ ...conf(), id: ID, kind: 'conf', ...o });
const refs = () => new Map([...S.docs.values()].flatMap(S.blobRefs).filter(sound).map(r => [r.blob, r]));
const mine = async () => { const l = refs(), out = []; for (const id of await S.idbKeys('blobs')) if (l.has(id)) out.push(l.get(id)); return out; }; // recordings held inside the app
export const waiting = async () => (await mine()).filter(r => sent[r.blob] !== conf().pc);

export async function init() {
  me = await S.getKV('me') || S.uid(); await S.setKV('me', me); sent = await S.getKV('sent') || {};
  if (desk) { await look(); S.setShelf({ keys: () => shelf.files.map(f => f[0]), get: async id => { const r = await fetch('rec/' + id); return r.ok ? r.blob() : null; }, drop: async id => { await desk.shelf('drop', id); await look(); } }); }
}
export async function look() { Object.assign(shelf, await desk.shelf('state')); }

export async function choose() { // true once a folder is in use
  const d = await desk.shelf('choose'); if (!d) return false; await look(); if (!home()) set({ mode: 'folder', pc: me, name: shelf.name, lan: null }); await run(true); return true;
}
export function useGitHub(all) { S.setKV('sendShelf', !!all); if (inFolder()) set({ mode: 'github', lan: null }); hush(); }
export async function wifi(on) {
  if (!on) { set({ lan: null }); return hush(); }
  set({ lan: { pc: me, key: btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))), at: [] } }); await run(true);
}
const hush = () => { desk?.shelf('deaf'); line.on = false; line.err = ''; };

addEventListener('online', () => { next = 0; });
let going = null; export const run = asked => going ||= work(asked).catch(() => {}).finally(() => { going = null; emit(); });
async function work(asked) {
  if (home()) return keep(); if (desk && line.on) hush();
  if (canSend() && lan() && !rec.on && (asked || Date.now() > next)) return send();
}
async function keep() { // out of the app and into the folder. The copy in the app goes only after the file reads back whole
  await look(); shelf.err = '';
  if (shelf.ok) for (const r of await mine()) {
    const row = await S.idbGet('blobs', r.blob), s = S.list('sess').find(s => s.audio?.some(p => p.blob === r.blob)); if (!row) continue;
    try { await desk.shelf('put', { id: r.blob, ext: ext(r.type), camp: S.docs.get(s?.camp)?.name, name: s && `${s.date || ''} ${s.title || 'Session'}, part ${s.audio.findIndex(p => p.blob === r.blob) + 1}`, bytes: await row.blob.arrayBuffer() }); await look(); if (shelf.files.some(f => f[0] === r.blob)) await S.idbDel('blobs', r.blob); }
    catch { shelf.err = 'write'; break; }
  }
  const l = lan(); if (!l) { if (line.on) hush(); return; }
  try { const at = await desk.shelf('listen'); line.on = true; line.err = ''; if (at.join() !== l.at.join()) set({ lan: { ...l, at } }); } catch { line.on = false; line.err = 'port'; }
}

// ---- over Wi-Fi
const key = async () => crypto.subtle.importKey('raw', Uint8Array.from(atob(lan().key), c => c.charCodeAt(0)), 'AES-GCM', false, ['encrypt', 'decrypt']), text = s => new TextEncoder().encode(s);
async function seal(bytes, label) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: text(label) }, await key(), bytes), out = new Uint8Array(12 + c.byteLength); out.set(iv); out.set(new Uint8Array(c), 12); return out; }
async function unseal(bytes, label) { const b = new Uint8Array(bytes); return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12), additionalData: text(label) }, await key(), b.slice(12)); }

// The greeting that goes ahead of a recording: when it was made and how long the recording is, sealed. The computer reads nothing more
// until it has opened one that is fresh, fits what follows and has not been shown before
const b64 = b => btoa(String.fromCharCode(...b)), heard = new Map();
const hello = async (id, size) => b64(await seal(text(`${Date.now()} ${size}`), 'hello ' + id));
export async function greet(id, said, size) {
  if (!home() || !lan() || heard.has(said)) return false; let at, n; try { [at, n] = new TextDecoder().decode(await unseal(Uint8Array.from(atob(said), c => c.charCodeAt(0)), 'hello ' + id)).split(' ').map(Number); } catch { return false; }
  const now = Date.now(); for (const [k, t] of heard) if (now - t > 30 * 60e3) heard.delete(k);
  if (!(Math.abs(now - at) < 15 * 60e3) || n !== size) return false; heard.set(said, now); return true;
}
async function send() { // this device keeps its own copy; the computer gets another
  const l = await waiting(); line.left = l.length; line.missed = 0; if (!l.length) return; line.busy = true; emit();
  try {
    for (const r of l) {
      if (rec.on) return; const row = await S.idbGet('blobs', r.blob); if (!row || row.size > 290e6) { line.left--; continue; }
      const body = await seal(await row.blob.arrayBuffer(), 'rec ' + r.blob); let said = '';
      for (const to of [...(lan()?.at || [])].sort((a, b) => (b === line.good) - (a === line.good))) { try { said = new TextDecoder().decode(await unseal(await (desk ? desk.shelf('deliver', { to, id: r.blob, bytes: body, hello: await hello(r.blob, body.byteLength) }) : phone.deliver(to, r.blob, body, await hello(r.blob, body.byteLength))), 'answer ' + r.blob)); line.good = to; break; } catch { /* the next address */ } }
      if (!said) { line.missed = Date.now(); next = Date.now() + 5 * 60e3; return; } // not on the same network, or the computer is off
      if (said === 'kept') { sent[r.blob] = conf().pc; await S.setKV('sent', sent); line.left--; } emit();
    }
  } finally { line.busy = false; }
}
export async function receive(id, bytes) { // on the computer with the folder. Answers sealed, or with nothing to refuse
  if (!home() || !lan()) return null; let raw; try { raw = await unseal(bytes, 'rec ' + id); } catch { return null; }
  if (!refs().has(id)) { await Sync.run(); await Sync.run(); } const r = refs().get(id);
  if (!r) return seal(text('later'), 'answer ' + id); // the session itself has not arrived yet, so nothing would hold on to this
  if (!(await S.blobKeys()).includes(id)) { await S.saveBlob(new Blob([raw], { type: r.type }), r.type, id); setTimeout(() => run(), 300); }
  return seal(text('kept'), 'answer ' + id);
}
