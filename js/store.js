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
  const req = indexedDB.open(NAME, 1);
  req.onupgradeneeded = () => {
    const d = req.result;
    d.createObjectStore('docs', { keyPath: 'id' });
    d.createObjectStore('blobs', { keyPath: 'id' });
    d.createObjectStore('chunks', { autoIncrement: true }).createIndex('seg', 'seg');
    d.createObjectStore('recs', { keyPath: 'id' });
    d.createObjectStore('kv');
  };
  idb = await done(req);
  idb.onversionchange = () => idb.close();
  for (const r of await idbAll('docs')) take(r);
  if (chan) chan.onmessage = async e => { const r = await idbGet('docs', e.data); if (r) { take(r); emit(r.id, 'remote'); } };
}
const take = r => { docs.set(r.id, r.doc); meta.set(r.id, { dirty: r.dirty, rev: r.rev || 0, base: r.base, sha: r.sha }); };

let failed = null;
export const onFail = fn => { failed = fn; };
async function persist(id) {
  try { await idbPut('docs', { id, doc: docs.get(id), ...meta.get(id) }); chan?.postMessage(id); }
  catch (e) { failed?.(e); throw e; }
}
const touch = id => { const m = meta.get(id) || { rev: 0 }; meta.set(id, { ...m, dirty: true, rev: m.rev + 1 }); };

export function put(doc, why = 'local') {
  const now = Date.now(), d = { created: now, ...doc, id: doc.id || uid(), updated: now };
  docs.set(d.id, d); touch(d.id); persist(d.id).catch(() => {}); emit(d.id, why); return d;
}
export const patch = (id, fields, why) => { const d = docs.get(id); return d && put({ ...d, ...fields }, why); };
export function remove(id) { // leaves a marker so the deletion reaches other devices
  const d = docs.get(id); if (!d) return;
  put({ id, kind: d.kind, camp: d.camp, created: d.created, deleted: true }); return d;
}
export async function applySynced(id, doc, base, sha, dirty) { // written by sync only
  const m = meta.get(id) || { rev: 0 };
  docs.set(id, doc); meta.set(id, { dirty, rev: m.rev, base, sha }); await persist(id); emit(id, 'remote');
}
export async function markPushed(id, rev, base, sha) {
  const m = meta.get(id); meta.set(id, { dirty: m.rev !== rev, rev: m.rev, base, sha }); await persist(id);
}
export async function markAllDirty() { for (const [id, m] of meta) { meta.set(id, { rev: m.rev + 1, dirty: true }); await persist(id); } }

export const list = (kind, camp) => [...docs.values()].filter(d => d.kind === kind && !d.deleted && (!camp || d.camp === camp));

// Pictures and recordings
export async function saveBlob(blob, type = blob.type, id = uid(), synced = false) {
  await idbPut('blobs', { id, type, size: blob.size, blob, synced }); return { blob: id, type, size: blob.size };
}
const urls = new Map();
export async function blobUrl(id) {
  if (urls.has(id)) return urls.get(id);
  const r = await idbGet('blobs', id); if (!r) return null;
  const u = URL.createObjectURL(r.blob); urls.set(id, u); return u;
}
export async function dropBlob(id, everywhere) {
  await idbDel('blobs', id); if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); }
  if (everywhere) await setKV('mediaDel', [...new Set([...(await getKV('mediaDel') || []), id])]);
}
export function blobRefs(d) { // every picture or recording a document uses
  if (!d || d.deleted) return [];
  return [...(d.img ? [d.img] : []), ...(d.audio || [])].filter(x => x.blob);
}
// Recording chunks
export const addChunk = (seg, blob) => idbPut('chunks', { seg, blob });
export const getChunks = seg => tx('chunks', 'readonly', o => o.index('seg').getAll(seg)).then(l => l.map(x => x.blob));
export const dropChunks = seg => tx('chunks', 'readwrite', o => { o.index('seg').openKeyCursor(seg).onsuccess = e => { const c = e.target.result; if (c) { o.delete(c.primaryKey); c.continue(); } }; });
