// Finds the campaign's own names in what was said, so a transcript can link to its pages.
const norm = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/’/g, "'");
const WORD = /[\p{L}\p{N}\p{M}]+(?:['’]\p{L}+)?/gu, words = s => [...s.matchAll(WORD)].map(m => ({ w: norm(m[0]), at: m.index, end: m.index + m[0].length, up: /^[\p{Lu}\p{N}]/u.test(m[0]) }));
const TITLE = new Set('the a an of old young big little lord lady sir dame captain king queen prince princess duke baron count brother sister father mother uncle aunt master mistress doctor dr chief chieftain countess baroness jarl elder general commander marshal sergeant professor archmage saint st mr mrs miss'.split(' ')), bare = w => w.replace(/'s?$/, ''), one = w => w.replace(/s$/, '');

// pages: [{ id, title, alias, person, common }]. Earlier kinds of name win: titles, other names, "Eel" without its "The", then first names nobody shares.
export function lexicon(pages) {
  const kinds = new Map(pages.map(p => [p.id, p])), by = new Map(), firsts = new Map(), add = (id, text) => { const p = kinds.get(id), k = words(text).map(x => x.w); if (!k.length || (k.length === 1 && k[0].length < 3)) return; const key = k.join(' '); if (!by.has(key)) by.set(key, { id, k, text: text.trim(), strict: !p.common && k.length === 1 && /^\p{Lu}/u.test(text.trim()) }); };
  for (const p of pages) add(p.id, p.title); for (const p of pages) for (const a of (p.alias || '').split(',')) add(p.id, a);
  for (const p of pages) { const m = p.title.trim().match(/^(?:the|an?)\s+(\S+\s+\S.*)$/i); if (m) add(p.id, m[1]); }
  for (const p of pages) if (p.person) { const f = p.title.trim().split(/\s+/); if (f.length > 1 && !TITLE.has(norm(f[0]))) firsts.set(norm(f[0]), firsts.has(norm(f[0])) ? null : [p.id, f[0]]); }
  for (const f of firsts.values()) if (f) add(...f);
  const first = new Map(); for (const n of by.values()) first.set(n.k[0], [...(first.get(n.k[0]) || []), n]); for (const l of first.values()) l.sort((a, b) => b.k.length - a.k.length);
  return { first, all: [...by.values()] };
}
// [[start, end, page id]]. A one-word name must be capitalised, so "I hope" is not the page Hope, except for common things like goblins.
export function mentions(text, lex) {
  const t = words(text), out = [];
  for (let i = 0; i < t.length; i++) for (const n of [...new Set([t[i].w, bare(t[i].w), one(t[i].w)])].flatMap(w => lex.first.get(w) || [])) {
    const last = i + n.k.length - 1; if (last >= t.length || (n.strict && !t[i].up)) continue; let own = 0;
    if (!n.k.every((w, j) => { const x = t[i + j].w; if (x === w) return true; if (i + j === last && bare(x) === w) { own = x.length - w.length; return true; } return i + j === last && w.length > 3 && one(x) === w; })) continue;
    out.push([t[i].at, t[last].end - own, n.id]); i = last; break;
  }
  return out;
}

// Names the listener probably misheard: [{ said, name, id, n }]. Only ever offered, never changed without asking.
const sound = s => { const x = s.replace(/ph/g, 'f').replace(/[ckq]+/g, 'k').replace(/z/g, 's'); return x[0] + x.slice(1).replace(/[aeiouyhw]/g, '').replace(/(.)\1+/g, '$1'); };
function apart(a, b, max) { // edit distance, giving up past max
  let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const c = [i]; let low = i; for (let j = 1; j <= b.length; j++) low = Math.min(low, c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))); if (low > max) return max + 1; p = c; } return p[b.length];
}
export function misheard(texts, lex, most = 8) {
  const names = new Map(); for (const n of lex.all) { const j = n.k.join(''); if (j.length < 5) continue; const s = sound(j), l = names.get(s[0]) || []; l.push({ ...n, j, s }); names.set(s[0], l); }
  const seen = new Map(), longest = Math.min(6, Math.max(0, ...lex.all.map(n => n.k.length)) + 1);
  for (const text of texts) { const taken = mentions(text, lex), t = words(text).map(x => ({ ...x, w: bare(x.w), used: taken.some(([a, b]) => x.at < b && x.end > a) }));
    for (let i = 0; i < t.length; i++) for (let k = 0, j = ''; k < longest && t[i + k] && !t[i + k].used; k++) { j += t[i + k].w; if (j.length < 4) continue; const last = t[i + k], raw = text.slice(t[i].at, last.at + last.w.length), key = norm(raw), o = seen.get(key); if (o) o.n++; else seen.set(key, { said: raw, j, k: k + 1, n: 1 }); } }
  const out = [];
  for (const x of seen.values()) { let best = null; const s = sound(x.j);
    for (const n of names.get(s[0]) || []) { if (Math.abs(x.k - n.k.length) > 1 || x.j === n.j && x.k === n.k.length) continue; const big = Math.max(x.j.length, n.j.length), max = Math.floor(big * .22); let d = apart(x.j, n.j, Math.floor(big * .5)); if (d > max && !(s === n.s && s.length > 3 && d <= big * .5)) continue; d /= big; if (!best || d < best.d) best = { d, name: n.text, id: n.id }; }
    if (best) out.push({ said: x.said, n: x.n, ...best }); }
  const kept = []; for (const x of out.sort((a, b) => a.d - b.d || b.n - a.n)) if (!kept.some(y => y.id === x.id && (` ${norm(y.said)} `.includes(` ${norm(x.said)} `) || ` ${norm(x.said)} `.includes(` ${norm(y.said)} `)))) kept.push(x);
  return kept.slice(0, most).map(({ said, name, id, n }) => ({ said, name, id, n }));
}
