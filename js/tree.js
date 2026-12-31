// Folders for the pages of the world. A campaign keeps the list, folders: [{ id, n: name, up: folder it lies in }], and a
// page names its own in `folder`. Two devices can change these apart from each other, so a page whose folder is gone
// counts as being in none, and a folder whose parent is gone, or that would lie inside itself, stands at the top.
const low = s => String(s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
export function tree(list) {
  const by = new Map((list || []).filter(f => f?.id).map(f => [f.id, { id: f.id, n: f.n || 'Untitled', up: f.up || null, kids: [] }])), top = [];
  for (const f of [...by.values()].sort((a, b) => a.id < b.id ? -1 : 1)) { const seen = new Set([f.id]); let u = by.get(f.up); while (u && !seen.has(u.id)) { seen.add(u.id); u = by.get(u.up); } if (u === f || !by.has(f.up)) f.up = null; }
  for (const f of by.values()) (f.up ? by.get(f.up).kids : top).push(f);
  for (const l of [top, ...[...by.values()].map(f => f.kids)]) l.sort((a, b) => a.n.localeCompare(b.n, undefined, { numeric: true }));
  const path = id => { const l = []; for (let f = by.get(id); f; f = by.get(f.up)) l.unshift(f); return l; }; // from the top down
  const all = (l = top, deep = 0) => l.flatMap(f => [{ ...f, deep }, ...all(f.kids, deep + 1)]), under = id => by.has(id) ? [id, ...by.get(id).kids.flatMap(k => under(k.id))] : [];
  const twin = (n, up, but) => (up ? by.get(up)?.kids || [] : top).find(f => f.id !== but && low(f.n) === low(n)); // one of that name in the same place
  return { by, top, path, all, under, twin, size: by.size };
}
// The folders of two campaigns as one. Those with the same name in the same place become one. ids: which became which
export function joinTrees(a, b) {
  const out = [...(a || [])], ids = new Map();
  for (const f of tree(b).all()) { const up = f.up ? ids.get(f.up) || f.up : null, has = tree(out).twin(f.n, up); if (has) { if (has.id !== f.id) ids.set(f.id, has.id); } else if (!out.some(x => x.id === f.id)) out.push({ id: f.id, n: f.n, up }); }
  return { list: out, ids };
}
