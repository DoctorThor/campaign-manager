// Finds names of pages that were typed without [[ ]], so they can be offered as links. Nothing here changes a page.
import { mentions } from './mentions.js';
import { LINK } from './md.js';
import { TEXTS, LISTS } from './plan.js';

const FACTS = /^(year|date|repeats|lasts|climate|status|ac|hp|initiative bonus|cr|population)$/i; // boxes the app reads itself, where a link would only be in the way
export function texts(d) { // everything written on a page: [[where, text]]
  const out = d.kind === 'sess' ? [...Object.keys(TEXTS).map(k => [[k], d[k]]), ...Object.keys(LISTS).flatMap(k => (d[k] || []).map(x => [[k, x.id], x.t]))]
    : [...['body', 'notes', 'features'].map(k => [[k], d[k]]), ...Object.entries(d.fields || {}).filter(([k]) => !FACTS.test(k.trim())).map(([k, v]) => [['fields', k], v])];
  return out.filter(([, t]) => typeof t === 'string' && t.trim());
}
// Links, code, web addresses, headings and markers are covered up at the same length, so that every place found still fits the text
const cover = s => s.length < 3 ? ' '.repeat(s.length) : ` ${'0'.repeat(s.length - 2)} `;
const hide = t => [/```[\s\S]*?(?:```|$)/g, /\[\[[^\]\n]*\]\]/g, /\[[^\]\n]*\]\([^)\n]*\)/g, /`[^`\n]+`/g, /https?:\/\/\S+/g, /^[ \t>]*#{1,6}[ \t].*$/gm, /\[![^\]\n]*\]/g, /:::.*$/gm].reduce((s, re) => s.replace(re, cover), t);

// The first place each page is named, for pages that are not linked anywhere on this one: [{ id, where, a, b, text, near }].
// find(name) gives the page a link would open; name(id) its title and other names.
export function gaps(d, lex, find, name) {
  const all = texts(d), have = new Set([d.id]), out = [];
  for (const [, t] of all) for (const m of t.matchAll(LINK)) { const x = find(m[1].trim()); if (x) have.add(x.id); }
  for (const [where, t] of all) for (const [a, b, id] of mentions(hide(t), lex)) {
    if (have.has(id)) continue; const text = t.slice(a, b), n = name(id);
    if (/[[\]|*_`\n]/.test(text) || (/[.,;:!?()"“”–—/]/.test(text) && !n.all.some(x => x.toLowerCase() === text.toLowerCase()))) continue; // two sentences that only happen to meet
    const link = find(text)?.id === id ? `[[${text}]]` : find(n.title)?.id === id && !/[[\]|]/.test(n.title) ? `[[${n.title}|${text}]]` : ''; if (!link) continue;
    const from = t.lastIndexOf('\n', a - 1) + 1, end = t.indexOf('\n', b), line = t.slice(from, end < 0 ? t.length : end); if (link.includes('|') && /^\s*\|/.test(line)) continue; // a bar would split the cell of a table
    have.add(id); out.push({ id, where, a, b, text, link, near: [t.slice(Math.max(from, a - 60), a).replace(/^\S*\s/, m => a - 60 > from ? '…' : m), t.slice(b, Math.min(end < 0 ? t.length : end, b + 60)).replace(/\s\S*$/, m => (end < 0 ? t.length : end) > b + 60 ? '…' : m)] });
  }
  return out;
}
export function linked(d, list) { // the parts of a page that change when these become links
  const by = new Map(), o = {}; for (const g of list) { const k = JSON.stringify(g.where); by.set(k, [...(by.get(k) || []), g]); }
  for (const [k, l] of by) {
    const [p, q] = JSON.parse(k), was = q === undefined ? d[p] : p === 'fields' ? d.fields[q] : d[p].find(x => x.id === q).t, now = l.sort((x, y) => y.a - x.a).reduce((t, g) => t.slice(0, g.a) + g.link + t.slice(g.b), was);
    o[p] = q === undefined ? now : p === 'fields' ? { ...(o.fields || d.fields), [q]: now } : (o[p] || d[p]).map(x => x.id === q ? { ...x, t: now } : x);
  }
  return o;
}
