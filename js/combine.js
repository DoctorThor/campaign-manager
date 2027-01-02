// Puts everything from one campaign into another. Nothing here touches storage: plan() says what is in both, and
// combine() gives the documents to save. Pages keep their ids, so pins, fights and links keep pointing at them.
import { LINK } from './md.js';
import { isShared } from './public.js';
import { tree, joinTrees } from './tree.js';

const low = s => String(s ?? '').normalize('NFC').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim().toLowerCase(), bare = s => low(s).replace(/^the /, '');
const nameOf = d => (d.title || d.name || '').trim(), names = d => (d.alias || '').split(',').map(x => x.trim()).filter(Boolean), empty = v => v == null || v === '' || (Array.isArray(v) && !v.length);
const JOIN = ['entry', 'pc', 'map', 'image', 'table'], NAMED = ['entry', 'pc', 'map', 'image', 'enc', 'table'], WEATHER = /^\s*climate\s*$/i;
const inside = (docs, camp) => docs.filter(d => d.camp === camp && !d.deleted);

// What the two hold twice: [{ a, b, sure }], where a stays and b joins it. Only sure ones are chosen to begin with
export function plan(docs, from, into) {
  const A = inside(docs, into), B = inside(docs, from), used = new Set(), pairs = [], left = new Set(B.filter(d => JOIN.includes(d.kind)));
  const pass = (sure, test) => { for (const b of [...left]) { const a = A.find(x => !used.has(x.id) && x.kind === b.kind && test(x, b)); if (a) { used.add(a.id); left.delete(b); pairs.push({ a, b, sure }); } } };
  const picture = (a, b) => a.kind === 'table' ? (a.rows || '').trim() === (b.rows || '').trim() && (a.dice || '') === (b.dice || '') : ['map', 'image'].includes(a.kind) ? !!a.img?.blob && a.img.blob === b.img?.blob : true, sameKind = (a, b) => a.kind !== 'entry' || a.type === b.type, called = (a, b) => !!nameOf(a) && low(nameOf(a)) === low(nameOf(b));
  pass(true, (a, b) => called(a, b) && sameKind(a, b) && picture(a, b));
  pass(true, (a, b) => ['map', 'image'].includes(a.kind) && picture(a, b));
  pass(true, (a, b) => a.kind === 'entry' && sameKind(a, b) && !!nameOf(a) && !!nameOf(b) && (bare(nameOf(a)) === bare(nameOf(b)) || names(a).some(n => low(n) === low(nameOf(b))) || names(b).some(n => low(n) === low(nameOf(a)))));
  pass(false, (a, b) => a.kind === 'entry' && called(a, b));
  const count = {}; for (const d of B) count[d.kind] = (count[d.kind] || 0) + 1;
  return { count, all: B.length, pairs: pairs.sort((x, y) => y.sure - x.sure || nameOf(x.a).localeCompare(nameOf(y.a))) };
}

// Replaces ids wherever they stand, in pins, fights, prep and the rest
export const swap = (v, ids) => typeof v === 'string' ? ids.get(v) || v : Array.isArray(v) ? v.map(x => swap(x, ids)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x, ids)])) : v;
// Links follow a name that had to change. The words on the page stay, except in a table, where a bar would split the cell
function relink(v, to) {
  if (typeof v === 'string') return v.replace(new RegExp('(!?)' + LINK.source, 'g'), (m, card, t, a, at, all) => { const n = (card ? to.card : to.page).get(low(t)); if (!n) return m; const cell = /^\s*\|/.test(all.slice(all.lastIndexOf('\n', at - 1) + 1, at)); return card || (cell && !a) ? `${card}[[${n}${a ? '|' + a : ''}]]` : `[[${n}|${a || t.trim()}]]`; });
  return Array.isArray(v) ? v.map(x => relink(x, to)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, relink(x, to)])) : v;
}

const unmarked = s => s.replace(/^[\s>*+\-\d.)#]*:::.*$/gm, '').trim(); // inside a GM only block, so blocks of its own would end that one early
// Text that was hidden stays hidden when the page it joins is not
const block = (title, body, hide) => `${hide ? ':::secret\n' : ''}## From ${title.replace(/[[\]|\n]/g, ' ').trim()}\n\n${hide ? unmarked(body) : body.trim()}${hide ? '\n:::' : ''}`;
function text(a, b, extra, title, hide) {
  const x = (a || '').trim(), y = (b || '').trim(), more = extra.join('\n');
  if (!more && (!y || low(x).includes(low(y)) || (hide && low(x).includes(low(unmarked(y)))))) return a; if (!x && !more && !hide) return b;
  const fence = (x.match(/^```/gm) || []).length % 2 ? '\n```' : ''; // a code block left open would take in what follows
  return `${x}${fence}${x ? '\n\n' : ''}${block(title, [more, low(x).includes(low(y)) ? '' : y].filter(Boolean).join('\n\n'), hide)}\n`;
}

// b joins a. `both` puts both texts on the page; otherwise only a's is kept
function join(a, b, { title, both, ids, uid }) {
  const hide = (!a.gm && !!b.gm) || (isShared(a) && !isShared(b)), o = { ...a }, made = [];
  if (a.kind === 'table') return [o, made]; // only tables that are the same are joined
  if (a.kind === 'map' || a.kind === 'image') {
    if (a.kind === 'map') { const at = new Set((a.pins || []).map(p => p.to).filter(Boolean)); o.pins = [...(a.pins || []), ...(b.pins || []).filter(p => !p.to || !at.has(ids.get(p.to) || p.to))]; if (!a.scale && b.scale) o.scale = b.scale; }
    else { o.on = [...new Map([...(a.on || []), ...(b.on || [])].map(p => [ids.get(p.id) || p.id, { ...p, id: ids.get(p.id) || p.id }])).values()]; if (b.linked) o.linked = true; if (both) o.body = text(a.body, b.body, [], title, hide); }
  } else if (a.kind === 'pc') { // a sheet stays as it is, and only gets what it had nothing for
    for (const [k, v] of Object.entries(b)) if (empty(o[k]) && !empty(v) && !['conflicts', 'ddb', 'ddbWas'].includes(k)) o[k] = v;
    if (both && a.notes?.trim()) o.notes = text(a.notes, b.notes, [], title, hide);
  } else {
    const extra = []; o.fields = { ...a.fields };
    for (const [k, v] of Object.entries(b.fields || {})) { if (empty(v)) continue; const own = Object.keys(o.fields).find(x => low(x) === low(k)) ?? k, was = o.fields[own]; if (low(was) === low(v)) continue; if (empty(was) && (!hide || WEATHER.test(k))) o.fields[own] = v; else if (!WEATHER.test(k)) extra.push(`- **${k.trim()}:** ${v}`); }
    o.tags = [...new Set([...(a.tags || []), ...(b.tags || [])])]; if (both) o.body = text(a.body, b.body, extra, title, hide);
    if (b.wx && !a.wx) o.wx = b.wx; if (b.plan && !a.plan) o.plan = b.plan; if (!a.folder && b.folder) o.folder = b.folder;
    if (b.img && b.img.blob !== a.img?.blob) { if (a.img || hide) made.push({ id: uid(), kind: 'image', camp: a.camp, title: `${nameOf(a) || 'Picture'}, from ${title}`, img: b.img, gm: !!(b.gm || hide), body: '', on: [{ id: a.id }] }); else { o.img = b.img; if (b.alt) o.alt = b.alt; } }
  }
  if (a.kind !== 'pc') { const seen = new Set([low(nameOf(a))]), l = [...names(a), ...(nameOf(b).includes(',') ? [] : [nameOf(b)]), ...names(b)].filter(n => !empty(n) && !seen.has(low(n)) && seen.add(low(n))); if (l.length || a.alias) o.alias = l.join(', '); }
  return [o, made];
}

// on: ids from `from` that join the page of the same name. Returns { put: [[document, when it changed]], made: ids of new ones }
export function combine(docs, from, into, { on, both = true, uid, now = Date.now() }) {
  const A = inside(docs, into), B = inside(docs, from), camp = docs.find(d => d.id === into), old = docs.find(d => d.id === from), title = old.name || 'the other campaign', out = new Map(), made = [];
  const pairs = plan(docs, from, into).pairs.filter(p => on.has(p.b.id)), ids = new Map(pairs.map(p => [p.b.id, p.a.id])), to = { page: new Map(), card: new Map() };
  for (const { a, b } of pairs) if (nameOf(b).includes(',') && low(nameOf(a)) !== low(nameOf(b))) to.page.set(low(nameOf(b)), nameOf(a)); // other names are kept in a list with commas, so this one cannot be one of them
  // A name used twice would leave links guessing, so what comes in gets a number
  const taken = k => new Set([...A, ...B].filter(d => (['enc', 'table'].includes(d.kind) ? d.kind : 'page') === k).map(d => low(nameOf(d)))), busy = { enc: taken('enc'), table: taken('table'), page: taken('page') }, fresh = new Map();
  for (const b of B) if (NAMED.includes(b.kind) && !ids.has(b.id) && nameOf(b) && A.some(a => a.kind === b.kind && low(nameOf(a)) === low(nameOf(b)))) {
    const own = ['enc', 'table'].includes(b.kind), l = own ? busy[b.kind] : busy.page; let i = 2; while (l.has(low(`${nameOf(b)} ${i}`))) i++; const n = `${nameOf(b)} ${i}`; l.add(low(n)); fresh.set(b.id, n);
    if (b.kind === 'table' && busy.enc.has(low(nameOf(b)))) continue; // the fight of that name is what its cards and links open
    const m = own ? to.card : to.page; if (!/[[\]|]/.test(n)) for (const x of own && !busy.page.has(low(nameOf(b))) ? [to.card, to.page] : [m]) if (!x.has(low(nameOf(b)))) x.set(low(nameOf(b)), n); // a plain link opens a fight or a table when no page has its name
  }
  const shelves = joinTrees(camp.folders, old.folders); for (const [x, y] of shelves.ids) ids.set(x, y); // pages follow their folder
  const text = d => to.page.size + to.card.size ? { ...d, ...relink(Object.fromEntries(Object.entries(d).filter(([k]) => !['id', 'camp', 'kind', 'title', 'name', 'alias', 'img', 'audio', 'parts'].includes(k))), to) } : d;
  for (const b of B) {
    if (ids.has(b.id)) { out.set(b.id, [{ id: b.id, kind: b.kind, camp: from, created: b.created, deleted: true, into: ids.get(b.id) }, now]); continue; }
    const n = fresh.get(b.id), d = { ...swap(text(b), ids), id: b.id, camp: into, ...(n ? { [b.title ? 'title' : 'name']: n } : {}) }; out.set(b.id, [d, n ? now : b.updated || now]);
  }
  for (const { a, b } of pairs) { const [d, more] = join(a, text(b), { title, both, ids, uid }); out.set(a.id, [swap(d, ids), now]); for (const m of more) { made.push(m.id); out.set(m.id, [m, now]); } }
  const c = { ...camp }, fixes = [...(camp.fixes || []), ...(old.fixes || []).filter(x => !(camp.fixes || []).some(y => low(y.a) === low(x.a)))], off = new Map([...(camp.unlinked || []), ...(old.unlinked || [])].map(x => [ids.get(x.id) || x.id, { ...x, id: ids.get(x.id) || x.id }]));
  if (fixes.length) c.fixes = fixes; if (off.size) c.unlinked = [...off.values()]; if (!camp.cal && old.cal) c.cal = old.cal; if (shelves.list.length) c.folders = shelves.list; out.set(into, [c, now]);
  out.set(from, [{ id: from, kind: 'camp', name: old.name, created: old.created, deleted: true, into, ...(shelves.ids.size && { folds: [...shelves.ids] }) }, now]);
  return { put: [...out.values()], made };
}

// Another device may still have been writing in a campaign that is gone from here. What it sends follows the rest
export function strays(docs) {
  const by = new Map(docs.map(d => [d.id, d])), ids = new Map(docs.filter(d => d.deleted && d.into && d.kind !== 'camp').map(d => [d.id, d.into])); for (const d of docs) if (d.deleted && d.into) for (const [x, y] of d.folds || []) ids.set(x, y);
  const home = id => { const seen = new Set(); let c = by.get(id); while (c?.deleted && c.into && !seen.has(c.id)) { seen.add(c.id); c = by.get(c.into); } return c && !c.deleted && c.id !== id ? c.id : null; };
  return { home, list: docs.filter(d => !d.deleted && d.camp && by.get(d.camp)?.deleted && home(d.camp)).map(d => ({ ...swap(d, ids), id: d.id, camp: home(d.camp) })) };
}

// Takes the last combining apart again. `was` holds [document before, when combining changed it]. What was written since stays
export function apart(docs, { from, into, was, made }) {
  const by = new Map(docs.map(d => [d.id, d])), out = [], gone = [], shelves = tree(was.find(([d]) => d.id === from)?.[0].folders);
  for (const [d, at] of was) {
    const cur = by.get(d.id); if (!cur) continue; const since = (cur.updated || 0) !== at;
    if (d.id === from || (cur.deleted && cur.into)) out.push([d, d.updated]); else if (cur.deleted) continue;
    else if (!since) out.push([d, d.updated]); else if (d.camp === from && cur.camp === into) out.push([{ ...cur, camp: from, ...(cur.folder && !shelves.by.has(cur.folder) && { folder: d.folder || null }) }, cur.updated]);
  }
  for (const [id, at] of made) { const c = by.get(id); if (c && !c.deleted && c.updated === at) gone.push(id); }
  return { put: out, gone };
}
