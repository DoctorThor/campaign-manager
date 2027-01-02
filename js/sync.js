// Sync through a private GitHub repository. Each document is data/<kind>/<id>.json and each
// picture or recording is media/<id>. The access token stays on this device.
import * as S from './store.js';
import { merge, same } from './merge.js';
import { host } from './host.js';
import { inFolder, home, shelf } from './folder.js';
export const sync = { state: 'off', msg: '', at: 0, left: 0 };
const subs = new Set(); export const onSync = f => { subs.add(f); return () => subs.delete(f); };
const set = o => { Object.assign(sync, o); subs.forEach(f => f()); };
let cfg = null, timer, flush = () => {}, media = {};
// the Windows and Android apps keep the token in the system's own encrypted storage
const store = async () => { if (host && cfg) { await host.setSecret(cfg.token); const { token, ...rest } = cfg; return S.setKV('sync', rest); } if (host) await host.setSecret(null); return S.setKV('sync', cfg); };
const GONE = 'data/gone.json', OLD = 90 * 864e5;
const KINDS = ['camp', 'entry', 'pc', 'enc', 'sess', 'map', 'image', 'table', 'script', 'brew', 'conf'];

class ApiError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
export const gh = async (repo, path, o = {}) => {
  let r;
  try { r = await fetch(`https://api.github.com/repos/${repo}${path}`, { ...o, cache: 'no-store', headers: { Accept: o.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', Authorization: `Bearer ${cfg.token}`, ...(o.body ? { 'Content-Type': 'application/json' } : {}) } }); }
  catch { throw new ApiError(0, 'offline'); }
  if (!r.ok) throw new ApiError(r.status, (await r.json().catch(() => ({}))).message || r.statusText);
  return o.raw ? r.blob() : r.json();
};
const api = (path, o) => gh(cfg.repo, path, o);
const post = (p, b, method = 'POST') => api(p, { method, body: JSON.stringify(b) });
export async function gitSha(x) {
  const b = typeof x === 'string' ? new TextEncoder().encode(x) : new Uint8Array(await x.arrayBuffer()), h = new TextEncoder().encode(`blob ${b.length}\0`), a = new Uint8Array(h.length + b.length); a.set(h); a.set(b, h.length);
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1', a)), x => x.toString(16).padStart(2, '0')).join('');
}
export const b64 = blob => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result.split(',')[1]); f.onerror = () => no(f.error); f.readAsDataURL(blob); });

export async function init(onFlush) { flush = onFlush; cfg = await S.getKV('sync'); if (host && cfg) { cfg.token = await host.getSecret(); if (!cfg.token) cfg = null; } media = await S.getKV('media') || {}; if (cfg) { set({ state: 'ok', at: cfg.at || 0 }); run(); } }
let trying = null; // while a new connection is being tried, screens still show the one before it
export const config = () => trying ? trying.old : cfg;
export async function connect(repo, token) {
  const old = cfg; cfg = { repo: repo.trim().replace(/^https:\/\/github\.com\//, '').replace(/(\.git)?\/?$/, ''), token: token.trim(), audio: true }; trying = { old };
  try {
    const r = await api('');
    if (!r.private) throw new Error('That repository is public, so anyone could read your campaign. Use a private one.');
    cfg.branch = r.default_branch;
  } catch (e) { cfg = old; throw new Error(e.status === 401 ? 'GitHub did not accept that token. Check that you copied all of it.' : e.status === 404 || e.status === 403 ? 'That token cannot open that repository. Check the name, and that the token was given access to it.' : e.status === 0 ? 'You need to be online to connect.' : e.message); } finally { trying = null; }
  if (old && old.repo !== cfg.repo) { await S.markAllDirty(); for (const b of await S.idbAll('blobs')) await S.idbPut('blobs', { ...b, synced: false }); }
  await store(); set({ state: 'ok', msg: '' }); return run();
}
export async function setOpt(o) { cfg = { ...cfg, ...o }; await store(); schedule(500); }
export async function disconnect() { cfg = null; await store(); set({ state: 'off', msg: '' }); }
export const schedule = (ms = 60000) => { if (!cfg) return; clearTimeout(timer); timer = setTimeout(run, ms); };

let running = null, again = false;
export function run() {
  if (!cfg) return Promise.resolve();
  if (!navigator.onLine) { set({ state: 'offline' }); return Promise.resolve(); }
  if (running) { again = true; return running; }
  running = (navigator.locks ? navigator.locks.request('sync', () => attempt()) : attempt()).finally(() => { running = null; if (again) { again = false; schedule(1000); } });
  return running;
}
async function attempt() {
  set({ state: 'syncing', msg: '' });
  for (let n = 0; ; n++) {
    try { await once(); cfg = { ...cfg, at: Date.now() }; await store(); set({ state: 'ok', at: cfg.at, left: 0 }); return; }
    catch (e) {
      if ([409, 422].includes(e.status) && n < 4) { await new Promise(r => setTimeout(r, 400 * (n + 1) * (1 + Math.random()))); continue; } // another device saved first
      if (e.status === 0) return set({ state: 'offline' });
      return set({ state: 'error', msg: e.status === 401 ? 'GitHub no longer accepts the token. Connect again with a new one.' : e.status === 403 || e.status === 429 ? 'GitHub refused the request. If the token allows changes to Contents, wait a few minutes.' : e.status === 404 ? 'The data repository was not found, or the token cannot open it.' : 'Sync failed: ' + e.message });
    }
  }
}
async function commit(head, tree) {
  const c = await post('/git/commits', { message: `Sync from ${cfg.device || 'a device'}`, tree: tree.sha, parents: [head] });
  await post(`/git/refs/heads/${cfg.branch}`, { sha: c.sha }, 'PATCH'); return { head: c.sha, tree: tree.sha };
}
async function pool(items, n, fn) { const q = [...items]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) await fn(q.shift()); })); }

async function once() {
  let ref;
  try { ref = await api(`/git/ref/heads/${cfg.branch}`); }
  catch (e) { if (e.status !== 409 && e.status !== 404) throw e; await post('/contents/README.md', { message: 'Set up campaign data', content: btoa('# Campaign data\n'), branch: cfg.branch }, 'PUT'); ref = await api(`/git/ref/heads/${cfg.branch}`); }
  let at = { head: ref.object.sha }; const c = await api(`/git/commits/${at.head}`); at.tree = c.tree.sha;
  const t = await api(`/git/trees/${at.tree}?recursive=1`);
  if (t.truncated) throw new Error('the data repository is too large to list.');
  const files = new Map(t.tree.filter(f => f.type === 'blob').map(f => [f.path, f]));

  // Take in what other devices saved
  media = {}; const pull = [];
  for (const [path, f] of files) {
    let m = path.match(/^media\/([a-z0-9]{4,40})$/); if (m) { media[m[1]] = f.sha; continue; }
    m = path.match(/^data\/([a-z]+)\/([a-z0-9]{4,40})\.json$/);
    if (m && KINDS.includes(m[1]) && S.meta.get(m[2])?.sha !== f.sha) pull.push({ kind: m[1], id: m[2], sha: f.sha });
  }
  await S.setKV('media', media);
  await pool(pull, 8, async p => {
    const text = await (await api(`/git/blobs/${p.sha}`, { raw: true })).text(); let theirs; try { theirs = JSON.parse(text); } catch { return; }
    if (theirs?.id !== p.id || theirs.kind !== p.kind) return;
    flush(); const m = S.meta.get(p.id), mine = S.docs.get(p.id);
    if (!mine || !m.dirty) return S.applySynced(p.id, theirs, theirs, p.sha, false);
    const out = merge(m.base, mine, theirs); return S.applySynced(p.id, out, theirs, p.sha, !same(out, theirs));
  });

  // Save this device's changes
  // The marker a deleted item leaves is cleared after OLD, and its id goes on a list in the repository. A device that was
  // away then knows the file was cleared and not lost, so it does not send its old copy back. Markers that say where a
  // combined campaign went stay, because late changes from another device follow them
  const gf = files.get(GONE), kept = await S.getKV('gone') || {}; let cleared = new Set(kept.sha === gf?.sha ? kept.ids : []), listed = false; const drop = [];
  if (gf && kept.sha !== gf.sha) { try { cleared = new Set(JSON.parse(await (await api(`/git/blobs/${gf.sha}`, { raw: true })).text()).filter(x => typeof x === 'string')); } catch { cleared = new Set(); } await S.setKV('gone', { sha: gf.sha, ids: [...cleared] }); }
  flush(); const path = d => `data/${d.kind}/${d.id}.json`, up = [], tree = [];
  for (const [id, m] of [...S.meta]) {
    const d = S.docs.get(id), has = files.has(path(d)), old = !!d.deleted && Date.now() - (d.updated || 0) > OLD;
    if (!has && cleared.has(id) && (!m.dirty || d.deleted)) { // cleared by another device: it goes here too, through the trash if it was still a page
      if (!d.deleted) await S.applySynced(id, { id, kind: d.kind, camp: d.camp, created: d.created, deleted: true, updated: Date.now() }, null, null, false); else if (old) await S.forget(id);
      continue;
    }
    if (!has && cleared.has(id)) { cleared.delete(id); listed = true; } // changed here since then, and an edit beats a delete
    if (old && has && !m.dirty && !d.into && d.kind !== 'camp') { tree.push({ path: path(d), mode: '100644', type: 'blob', sha: null }); cleared.add(id); listed = true; drop.push(id); continue; }
    if (!m.dirty && has) continue;
    const text = JSON.stringify(d, null, 1), sha = await gitSha(text); up.push({ id, d, rev: m.rev, sha });
    if (files.get(path(d))?.sha !== sha) tree.push({ path: path(d), mode: '100644', type: 'blob', content: text });
  }
  const gone = (await S.getKV('mediaDel') || []);
  for (const id of gone) if (media[id]) { tree.push({ path: `media/${id}`, mode: '100644', type: 'blob', sha: null }); delete media[id]; }
  const list = JSON.stringify([...cleared].sort()); if (listed) tree.push({ path: GONE, mode: '100644', type: 'blob', content: list });
  if (tree.length) at = await commit(at.head, await post('/git/trees', { base_tree: at.tree, tree }));
  for (const u of up) await S.markPushed(u.id, u.rev, u.d, u.sha);
  for (const id of drop) await S.forget(id); if (listed) await S.setKV('gone', { sha: await gitSha(list), ids: [...cleared] });
  await S.setKV('media', media);
  if (gone.length) await S.setKV('mediaDel', (await S.getKV('mediaDel') || []).filter(x => !gone.includes(x)));

  // Pictures and recordings go one at a time, so a dropped connection loses little
  const refs = new Map([...S.docs.values()].flatMap(S.blobRefs).map(r => [r.blob, r])), here = new Set(await S.blobKeys());
  const isAudio = r => /^audio|^video/.test(r.type), send = [], shelved = new Set(shelf.files.map(f => f[0])), sent = await S.getKV('sent') || {}, all = await S.getKV('sendShelf');
  // while recordings are kept in a folder none are sent. Afterwards, the ones already in the folder go only if that was asked for
  for (const [id, r] of refs) if (here.has(id) && !media[id] && (!isAudio(r) || (cfg.audio && !inFolder() && !sent[id] && (all || !shelved.has(id))))) send.push(id);
  for (const [n, id] of send.entries()) {
    set({ left: send.length - n }); const row = await S.getBlob(id); if (!row || row.size > 70e6) continue;
    const b = await post('/git/blobs', { content: await b64(row.blob), encoding: 'base64' });
    at = await commit(at.head, await post('/git/trees', { base_tree: at.tree, tree: [{ path: `media/${id}`, mode: '100644', type: 'blob', sha: b.sha }] }));
    media[id] = b.sha; await S.setKV('media', media); if (!shelved.has(id)) await S.idbPut('blobs', { ...row, synced: true });
  }
  for (const [id, r] of refs) if (!here.has(id) && media[id] && (!isAudio(r) || (home() && shelf.ok))) { // the folder gets a copy of every recording that is on GitHub
    await fetchMedia(r); S.docs.size && subs.forEach(f => f('media')); }
}
export const available = id => !!media[id];
export async function fetchMedia(r) { const b = await api(`/git/blobs/${media[r.blob]}`, { raw: true }); await S.saveBlob(new Blob([b], { type: r.type }), r.type, r.blob, true); }
addEventListener('online', () => schedule(500)); addEventListener('offline', () => cfg && set({ state: 'offline' }));
document.addEventListener('visibilitychange', () => { if (cfg) document.visibilityState === 'visible' ? schedule(800) : (flush(), run()); });
setInterval(() => cfg && document.visibilityState === 'visible' && run(), 120e3);
