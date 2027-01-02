// Three-way merge of a document changed on two devices since they last agreed on `base`.
// Edits to different fields or list items both survive, and so do edits to different lines of one text. If the same
// field, or the same lines, changed on both, the newer edit wins; for long text the older one is kept in `conflicts`
// to look at, with `path` saying where it belongs (list items by their id).
const same = (a, b) => a === b || JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b));
const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
const sortKeys = x => Array.isArray(x) ? x.map(sortKeys) : isObj(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, sortKeys(x[k])])) : x;
const idList = x => Array.isArray(x) && x.length > 0 && x.every(i => isObj(i) && i.id);
export { same };

export function merge(base, mine, theirs) {
  base = base || {};
  if (mine.deleted && theirs.deleted) return theirs;
  if (mine.deleted) return same(base, theirs) ? mine : theirs; // an edit beats a delete
  if (theirs.deleted) return same(base, mine) ? theirs : mine;
  const mineNewer = (mine.updated || 0) >= (theirs.updated || 0), lost = [];
  const out = obj(base, mine, theirs, mineNewer, lost, []);
  out.updated = Math.max(mine.updated || 0, theirs.updated || 0);
  if (lost.length) out.conflicts = [...(out.conflicts || []), ...lost.map((l, i) => ({ id: 'c' + out.updated + i, at: Math.min(mine.updated, theirs.updated), ...l }))];
  return out;
}
function obj(b, m, t, mineNewer, lost, path) {
  const out = {};
  for (const k of new Set([...Object.keys(m), ...Object.keys(t)])) {
    if (k === 'updated' && !path.length) continue;
    const v = val(b[k], m[k], t[k], mineNewer, lost, [...path, k]); if (v !== undefined) out[k] = v;
  }
  return out;
}
function val(b, m, t, mineNewer, lost, path) {
  if (same(m, t) || same(b, t)) return m;
  if (same(b, m)) return t;
  if (isObj(m) && isObj(t)) return obj(isObj(b) ? b : {}, m, t, mineNewer, lost, path);
  if ((idList(m) || idList(b)) && (idList(t) || idList(b)) && Array.isArray(m) && Array.isArray(t)) return arr(Array.isArray(b) ? b : [], m, t, mineNewer, lost, path);
  if (typeof b === 'string' && typeof m === 'string' && typeof t === 'string') { const both = lines(b, m, t); if (both !== null) return both; }
  const [win, lose] = mineNewer ? [m, t] : [t, m];
  if (typeof lose === 'string' && lose.length > 40) lost.push({ key: path.at(-1), path, text: lose });
  return win;
}
// One text changed on both sides: where the changes are to different lines, both are kept. null when they meet
const pairs = (a, b) => { // for each line of a, the line of b it is (a longest common subsequence), or -1
  const n = a.length, k = b.length, w = k + 1, T = new Uint16Array((n + 1) * w), to = new Array(n).fill(-1);
  for (let i = n - 1; i >= 0; i--) for (let j = k - 1; j >= 0; j--) T[i * w + j] = a[i] === b[j] ? T[(i + 1) * w + j + 1] + 1 : Math.max(T[(i + 1) * w + j], T[i * w + j + 1]);
  for (let i = 0, j = 0; i < n && j < k;) { if (a[i] === b[j]) to[i++] = j++; else if (T[(i + 1) * w + j] >= T[i * w + j + 1]) i++; else j++; }
  return to;
};
export function lines(base, mine, theirs) {
  const B = base.split('\n'), M = mine.split('\n'), T = theirs.split('\n'); if (Math.max(B.length, M.length, T.length) > 3000) return null;
  const bm = pairs(B, M), bt = pairs(B, T), out = [], eq = (x, y) => x.length === y.length && x.every((l, i) => l === y[i]); let i = 0, im = 0, it = 0;
  const part = (k, km, kt) => { const b = B.slice(i, k), m = M.slice(im, km), t = T.slice(it, kt); if (eq(m, b)) out.push(...t); else if (eq(t, b) || eq(m, t)) out.push(...m); else return false; return true; };
  for (let k = 0; k < B.length; k++) { if (bm[k] < 0 || bt[k] < 0) continue; if (!part(k, bm[k], bt[k])) return null; out.push(B[k]); i = k + 1; im = bm[k] + 1; it = bt[k] + 1; }
  return part(B.length, M.length, T.length) ? out.join('\n') : null;
}
function arr(b, m, t, mineNewer, lost, path) {
  const by = l => new Map(l.map(x => [x.id, x])), B = by(b), M = by(m), T = by(t), out = [];
  const [first, second] = mineNewer ? [m, t] : [t, m];
  for (const id of new Set([...first, ...second].map(x => x.id))) {
    const x = M.get(id), y = T.get(id), z = B.get(id);
    if (x && y) out.push(val(z, x, y, mineNewer, lost, [...path, id]));
    else if (!z || !same(z, x || y)) out.push(x || y); // new, or edited on one side and removed on the other
  }
  return out;
}
// Where a kept version belongs in a document: the place as { at, key }, so that at[key] is the text it would replace, or
// null when that place is gone. Copies kept before 1.41 only name the field, which is enough at the top of a document
export function spot(doc, c) {
  const path = c.path || (typeof doc[c.key] === 'string' ? [c.key] : null); if (!path?.length) return null; let at = doc;
  for (const k of path.slice(0, -1)) { at = Array.isArray(at) ? at.find(x => x?.id === k) : at?.[k]; if (!at || typeof at !== 'object') return null; }
  const key = path.at(-1); return Array.isArray(at) || typeof at[key] !== 'string' ? null : { at, key };
}
