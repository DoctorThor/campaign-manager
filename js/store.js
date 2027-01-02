// On-device storage. Everything lives in IndexedDB, so the app never needs a connection.
// Documents are also held in memory; each has sync metadata: {dirty, rev, base, sha}.
const NAME = 'campaign-manager';
let idb;
export const docs = new Map();
export const meta = new Map();
const subs = new Set();
const chan = 'BroadcastChannel' in self ? new BroadcastChannel(NAME) : null;

export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => 'abcdefghijklmnopqrstuvwxyz234567'[b & 31]).join('');
export const onChange = fn => { subs.add(fn); return () => subs.delete(fn); };
const emit = (id, why) => subs.forEach(f => f(id, why));

const done = req => new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error); });
const tx = (store, mode, fn) => new Promise((ok, no) => {
  const t = idb.transaction(store, mode), r = fn(t.objectStore(store));
  t.oncomplete = () => ok(r && 'result' in r ? r.result : undefined);
  t.onerror = t.onabort = () => no(t.error);
});
export const idbGet = (s, k) => tx(s, 'readonly', o => o.get(k));
export const idbAll = s => tx(s, 'readonly', o => o.getAll());
export const idbKeys = s => tx(s, 'readonly', o => o.getAllKeys());
export const idbPut = (s, v, k) => tx(s, 'readwrite', o => o.put(v, k));
export const idbDel = (s, k) => tx(s, 'readwrite', o => o.delete(k));
export const getKV = k => idbGet('kv', k);
export const setKV = (k, v) => idbPut('kv', v, k);

export async function open() {
  const req = indexedDB.open(NAME, 2); // 2 added `hist`
  req.onupgradeneeded = () => {
    const d = req.result, make = (n, o) => d.objectStoreNames.contains(n) ? null : d.createObjectStore(n, o);
    make('docs', { keyPath: 'id' });
    make('blobs', { keyPath: 'id' });
    make('chunks', { autoIncrement: true })?.createIndex('seg', 'seg');
    make('recs', { keyPath: 'id' });
    make('kv');
    make('hist', { keyPath: 'key', autoIncrement: true })?.createIndex('id', 'id');
  };
  idb = await done(req);
  idb.onversionchange = () => idb.close();
  for (const r of await idbAll('docs')) take(r);
  if (chan) chan.onmessage = async e => { const r = await idbGet('docs', e.data); if (r) { take(r); emit(r.id, 'remote'); } };
}
const take = r => { docs.set(r.id, r.doc); meta.set(r.id, { dirty: r.dirty, rev: r.rev || 0, base: r.base, sha: r.sha }); };

let failed = null;
export const onFail = fn => { failed = fn; };
const writing = new Set(); // saves that have not reached the disk yet
function persist(id) {
  const p = (async () => {
    try { await idbPut('docs', { id, doc: docs.get(id), ...meta.get(id) }); chan?.postMessage(id); }
    catch (e) { failed?.(e); throw e; }
  })();
  writing.add(p); p.catch(() => {}).then(() => writing.delete(p)); return p;
}
export const settled = () => Promise.allSettled([...writing, histQ]); // waited for before the app closes

// Earlier versions, kept on this device only, for KEEP days. A version is a document as it stood before a spell of
// changes, before another device's change came in, or before it was deleted. A deleted document's last version is
// what the trash gives back.
export const KEEP = 60; const DAY = 864e5, GAP = 10 * 60e3, MOST = { script: 4 }, snapped = new Map(); let histQ = Promise.resolve();
function snap(id, why, force) {
  const d = docs.get(id); if (!d || d.deleted || !idb) return;
  if (!force && Date.now() - (snapped.get(id) || 0) < (d.kind === 'script' ? 6 * GAP : GAP)) return; // transcripts are long, so fewer are kept
  snapped.set(id, Date.now()); const row = { id, at: Date.now(), why, doc: d };
  histQ = histQ.then(() => idbPut('hist', row)).then(async () => { for (const k of (await ofDoc(id, 'getAllKeys')).slice(0, -(MOST[d.kind] || 40))) await idbDel('hist', k); }).catch(() => {});
}
const ofDoc = (id, how = 'getAll') => tx('hist', 'readonly', o => o.index('id')[how](id));
export const keep = (id, why) => snap(id, why, true); // before something replaces a document whole
export const history = async id => { await histQ; return (await ofDoc(id)).reverse(); }; // newest first
export const version = async key => { await histQ; return idbGet('hist', key); };
export async function trash() { // the last version of everything deleted, newest first
  await histQ; const out = []; for (const [id, d] of docs) if (d.deleted) { const h = (await ofDoc(id)).at(-1); if (h) out.push(h); } return out.sort((a, b) => b.at - a.at);
}
export async function prune(days = KEEP) { // versions past their time go, oldest first
  await histQ; const old = Date.now() - days * DAY; await tx('hist', 'readwrite', o => { o.openCursor().onsuccess = e => { const c = e.target.result; if (c && c.value.at < old) { c.delete(); c.continue(); } }; });
}
const touch = id => { const m = meta.get(id) || { rev: 0 }; meta.set(id, { ...m, dirty: true, rev: m.rev + 1 }); };

export function put(doc, why = 'local', at = Date.now()) { // `at` is when it changed, for a move that is not an edit
  const d = { created: at, ...doc, id: doc.id || uid(), updated: at };
  if (docs.has(d.id)) snap(d.id, d.deleted ? 'deleted' : 'edit', !!d.deleted);
  docs.set(d.id, d); touch(d.id); persist(d.id).catch(() => {}); emit(d.id, why); return d;
}
export const patch = (id, fields, why) => { const d = docs.get(id); return d && put({ ...d, ...fields }, why); };
export function remove(id) { // leaves a marker so the deletion reaches other devices
  const d = docs.get(id); if (!d) return;
  put({ id, kind: d.kind, camp: d.camp, created: d.created, deleted: true }); return d;
}
export async function applySynced(id, doc, base, sha, dirty) { // written by sync only
  const m = meta.get(id) || { rev: 0 }, old = docs.get(id);
  if (old && !old.deleted && JSON.stringify(old) !== JSON.stringify(doc)) snap(id, doc.deleted ? 'deleted' : 'sync', !!doc.deleted);
  docs.set(id, doc); meta.set(id, { dirty, rev: m.rev, base, sha }); await persist(id); emit(id, 'remote');
}
export async function markPushed(id, rev, base, sha) {
  const m = meta.get(id); meta.set(id, { dirty: m.rev !== rev, rev: m.rev, base, sha }); await persist(id);
}
export async function forget(id) { docs.delete(id); meta.delete(id); await idbDel('docs', id); emit(id, 'remote'); } // a deletion every device has long had
export async function markAllDirty() { for (const [id, m] of meta) { meta.set(id, { rev: m.rev + 1, dirty: true }); await persist(id); } }

export const list = (kind, camp) => [...docs.values()].filter(d => d.kind === kind && !d.deleted && (!camp || d.camp === camp));

// Pictures and recordings
export async function saveBlob(blob, type = blob.type, id = uid(), synced = false) {
  await idbPut('blobs', { id, type, size: blob.size, blob, synced }); return { blob: id, type, size: blob.size };
}
// Recordings can also live in a folder on this computer. js/folder.js says what is there
let shelf = null; export const setShelf = s => { shelf = s; };
export const blobKeys = async () => [...new Set([...await idbKeys('blobs'), ...(shelf?.keys() || [])])];
export async function getBlob(id) {
  const r = await idbGet('blobs', id); if (r || !shelf?.keys().includes(id)) return r;
  const type = [...docs.values()].flatMap(blobRefs).find(x => x.blob === id)?.type || 'audio/webm', b = await shelf.get(id).catch(() => null); return b ? { id, type, size: b.size, blob: new Blob([b], { type }) } : undefined;
}
const urls = new Map();
export async function blobUrl(id) {
  if (urls.has(id)) return urls.get(id);
  const r = await getBlob(id); if (!r) return null;
  const u = URL.createObjectURL(r.blob); urls.set(id, u); return u;
}
export async function dropBlob(id, everywhere, folder) { // files in the folder go only when the person deletes the recording itself
  if (folder && shelf?.keys().includes(id)) await shelf.drop(id);
  await idbDel('blobs', id); if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); }
  if (everywhere) await setKV('mediaDel', [...new Set([...(await getKV('mediaDel') || []), id])]);
}
// Pictures and recordings that no document and no earlier version uses any more are removed, here and from the data
// repository, once they have gone unused for `grace`. Call it only when this device is in step with the others.
export async function sweep(grace = 7 * DAY) {
  await histQ; const used = new Set([...docs.values()].flatMap(blobRefs).map(r => r.blob)); for (const h of await idbAll('hist')) for (const r of blobRefs(h.doc)) used.add(r.blob);
  const was = await getKV('orphans') || {}, now = {}; let n = 0;
  for (const id of await idbKeys('blobs')) { if (used.has(id)) continue; now[id] = was[id] || Date.now(); if (Date.now() - now[id] >= grace) { await dropBlob(id, true); delete now[id]; n++; } }
  await setKV('orphans', now); return n;
}
export function blobRefs(d) { // every picture or recording a document uses
  if (!d || d.deleted) return [];
  return [...(d.img ? [d.img] : []), ...(d.audio || [])].filter(x => x.blob);
}
// Recording chunks
export const addChunk = (seg, blob) => idbPut('chunks', { seg, blob });
export const getChunks = seg => tx('chunks', 'readonly', o => o.index('seg').getAll(seg)).then(l => l.map(x => x.blob));
export const dropChunks = seg => tx('chunks', 'readwrite', o => { o.index('seg').openKeyCursor(seg).onsuccess = e => { const c = e.target.result; if (c) { o.delete(c.primaryKey); c.continue(); } }; });
