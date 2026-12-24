// Three-way merge of a document changed on two devices since they last agreed on `base`.
// Edits to different fields or list items both survive. If the same field changed on both,
// the newer edit wins; for long text the older one is kept in `conflicts` to look at.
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
  const out = obj(base, mine, theirs, mineNewer, lost);
  out.updated = Math.max(mine.updated || 0, theirs.updated || 0);
  if (lost.length) out.conflicts = [...(out.conflicts || []), ...lost.map((l, i) => ({ id: 'c' + out.updated + i, at: Math.min(mine.updated, theirs.updated), ...l }))];
  return out;
}
function obj(b, m, t, mineNewer, lost) {
  const out = {};
  for (const k of new Set([...Object.keys(m), ...Object.keys(t)])) {
    if (k === 'updated') continue;
    const v = val(b[k], m[k], t[k], mineNewer, lost, k); if (v !== undefined) out[k] = v;
  }
  return out;
}
function val(b, m, t, mineNewer, lost, key) {
  if (same(m, t) || same(b, t)) return m;
  if (same(b, m)) return t;
  if (isObj(m) && isObj(t)) return obj(isObj(b) ? b : {}, m, t, mineNewer, lost);
  if ((idList(m) || idList(b)) && (idList(t) || idList(b)) && Array.isArray(m) && Array.isArray(t)) return arr(Array.isArray(b) ? b : [], m, t, mineNewer, lost);
  const [win, lose] = mineNewer ? [m, t] : [t, m];
  if (typeof lose === 'string' && lose.length > 40) lost.push({ key, text: lose });
  return win;
}
function arr(b, m, t, mineNewer, lost) {
  const by = l => new Map(l.map(x => [x.id, x])), B = by(b), M = by(m), T = by(t), out = [];
  const [first, second] = mineNewer ? [m, t] : [t, m];
  for (const id of new Set([...first, ...second].map(x => x.id))) {
    const x = M.get(id), y = T.get(id), z = B.get(id);
    if (x && y) out.push(val(z, x, y, mineNewer, lost, 'item'));
    else if (!z || !same(z, x || y)) out.push(x || y); // new, or edited on one side and removed on the other
  }
  return out;
}
