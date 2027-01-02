// Spells, magic items, conditions and random tables from pasted text, next to the monsters that js/stat.js reads.
// read() finds where each thing begins by the lines that only it has: a spell its casting time, an item its kind and
// rarity, a table its die and the numbers under it. toText() writes one out again. The formats are in STATBLOCKS.md.
import { read as stats, starts, label, mend, bare, plain, titled } from './stat.js';
import { SCHOOLS, CASTERS, RARITIES } from './brew.js';
import { reach } from './tables.js';

export const EXAMPLES = {
  spells: `# Lantern Moth
Level 2 Evocation (Druid, Wizard)
Casting Time: Bonus Action
Range: 60 feet
Components: V, S, M (a burnt wick)
Duration: Concentration, up to 1 minute

A glowing moth appears and circles a creature you can see. At the start of each of its turns, the creature takes 2d6 Fire damage.

Using a Higher-Level Spell Slot. The damage increases by 1d6 for each spell slot level above 2.`,
  items: `# Ferryman's Coin
Wondrous item, rare (requires attunement)

While this coin is under your tongue, you can breathe water and can't speak. It has 3 charges and regains 1d3 charges at dawn.`,
  conditions: `# Moonstruck
Condition

- A moonstruck creature has Disadvantage on Wisdom saving throws.
- It can't willingly move out of moonlight.`,
  tables: `# Things in the Tide Pool
d6 | What is there
1-3 | Nothing but crabs
4-5 | 2d6 silver pieces
6 | A bell, ringing`
};

const SCHOOL = `(?:${SCHOOLS.join('|')})`, LEVEL = new RegExp(`^(?:(?:level (\\d)|(\\d)(?:st|nd|rd|th)?(?:[- ]level)?)[- ](${SCHOOL})|(${SCHOOL})[- ]cantrip)(?: spell)?\\b\\s*(?=$|[(,\\[])(.*)$`, 'i');
const KEYS = [['ct', 'casting time'], ['rg', 'range(?: ?/ ?area)?'], ['co', 'components?'], ['du', 'duration'], ['lv', 'level'], ['sc', 'school'], ['cl', 'available for|class(?:es)?|spell lists?'], ['source', 'source'], ['no', 'attack ?/ ?save|damage ?/ ?effect|(?:spell |item )?tags']].map(([k, r]) => [k, new RegExp(`^(?:${r})\\s*:\\s*(.*)$`, 'i'), new RegExp(`^(?:${r})\\s*:?$`, 'i')]);
const RARE = '(?:unique|common|uncommon|rare|very rare|legendary|artifact|rarity varies|varies|unknown rarity|rarity unknown|no rarity|rarity by [a-z ]+)', RARITY = new RegExp(`^${RARE}(?:(?:,? or |, ?|/)${RARE})*(?:,? requires attunement\\b.*)?$`, 'i');
const OLD = /^(?:legacy|this (?:\w+ )?(?:doesn[’']t|does not) reflect the latest rules.*)$/i; // D&D Beyond's badge between a name and the rest
const HIGHER = /(?:^|\s)[*_]*(?:At Higher Levels?|Using a Higher[- ]Level Spell Slot|Higher[- ]Level Spell Slots?)[.:]?[*_]*[.:]?[*_]*\s+(?=\S)/i;
const PAGE = /^(.{2,70}?),? (?:pg|pp|p|page)s?\.? ?\d+(?:\s*[-–]\s*\d+)?\b.*$/i;
const heading = l => l.match(/^\s*(#{1,6})\s+(.*)$/), rule = l => /^\s*(?:[-*_]\s*){3,}$/.test(l), words = l => bare(l.replace(/^\s*#+\s*/, '')), nameOf = l => words(l).replace(/[.:]+$/, '').trim();
const key = l => { const t = words(l); if (t.length < 400) for (const [k, r] of KEYS) { const m = t.match(r); if (m) return [k, m[1].trim()]; } return null; };
const after = (L, i) => { for (i++; i < L.length && (!L[i].trim() || rule(L[i])); i++); return i; }, before = (L, i) => { for (i--; i >= 0 && (!L[i].trim() || rule(L[i]) || OLD.test(words(L[i]))); i--); return i; };
const caps = s => s.toLowerCase().replace(/(^|[\s(/-])([a-z])(?!r\b)/g, (_, a, b) => a + b.toUpperCase()), calm = n => /[A-Z]{4}/.test(n) && !/[a-z]/.test(n) ? caps(n).replace(/(?<=\s)(?:A|An|And|Of|The|In|On|To|For|With)(?=\s)/g, x => x.toLowerCase()) : n;
const named = (L, i) => i >= 0 && (heading(L[i]) || L.boxed?.has(i) || label(L[i]) || /^[^.!?;:]{2,60}$/.test(words(L[i])) && titled(words(L[i]).replace(/,/g, '')) || /^\s*\*\*[^*]+\*\*\s*$/.test(L[i]) && bare(L[i]).length < 70) && !key(L[i]);

const likely = (L, i) => named(L, i) || i >= 0 && !key(L[i]) && (!i || !L[i - 1].trim() || rule(L[i - 1])) && /^[A-Z\d“"'‘][^.!?;:]{1,58}$/.test(words(L[i])) && words(L[i]).split(/\s+/).length < 8; // "Dock names", set apart from what is above it

// ---- lines. Boxes from Obsidian lose their marks, and what was one line in the copy becomes the lines it stood for
function tidy(text) {
  let t = plain(mend(text)).replace(/<br\s*\/?>/gi, ' ');
  t = t.split('\n').map(l => { // a spell that lost its line breaks
    if (!/casting time\W*:?\s/i.test(l) || !/(?:range|components?|duration|cantrip|level)\b/i.test(l.replace(/casting time/i, '')) || /^\s*\|/.test(l)) return l;
    l = l.replace(/\s+(?=[*_]*(?:Casting Time|Range(?:\/Area)?|Components?|Duration)[*_]*:)/g, '\n'); l = l.split(/(?=^[*_]*Casting Time)/im).map((p, i, all) => { // the end of each part is the name and level of the spell after it
      const lv = i < all.length - 1 && p.trim().match(new RegExp(`\\s*((?:Level \\d|\\d(?:st|nd|rd|th)?[- ]level) ${SCHOOL}|${SCHOOL} cantrip)((?:\\s*\\([^)]*\\))*)$`, 'i'));
    if (!lv) return p; const w = p.trim().slice(0, lv.index).trim().split(/\s/), n = []; while (w.length && n.length < 8 && !/[.!?:;]$/.test(w.at(-1)) && (/^[A-Z\d’'(]/.test(w.at(-1)) || /^(?:a|an|and|of|the|in|on|to|for|with|from|or)$/.test(w.at(-1)))) n.unshift(w.pop()); while (n.length && /^[a-z]/.test(n[0])) w.push(n.shift()); const name = n.join(' '), head = p.trim().slice(0, lv.index).trimEnd(); return [head.slice(0, head.length - name.length).trimEnd(), name, lv[1] + lv[2], ''].filter((x, k) => x || k === 3).join('\n');
    }).join('');
    return l.replace(/^([*_]*Duration[*_]*:[*_]*\s*(?:Concentration,?\s*)?(?:(?:up to )?\d+ (?:round|minute|hour|day|turn|year)s?|Instantaneous|Special|Until dispelled(?: or triggered)?))\s+(?=[A-Z“"])/gim, (m, a, at, all) => /^[A-Z“"]/.test(all.slice(at + m.length)) ? a + '\n\n' : m);
  }).join('\n');
  const L = [], boxed = L.boxed = new Set(), loose = L.loose = new Set(); // lines that begin a box, and lines outside any
  for (const raw of t.split('\n')) { let s = raw.replace(/^\s*(?:>\s?)+/, ''); const m = s.match(/^\s*\[!([\w -]+)(?:\|[^\]\n]*)?\][+-]?\s*(.*)$/); if (!/^\s*>/.test(raw)) loose.add(L.length); if (m) { boxed.add(L.length); s = m[2]; } L.push(/^\s*(?:`{3,}|~{3,})/.test(s) ? '' : s.trimEnd()); }
  for (let i = 0; i < L.length; i++) if (/^casting time\s*:?$/i.test(words(L[i]))) for (let j = Math.max(0, i - 4), n = 0; j < L.length && n < 24; j++, n++) { // D&D Beyond puts every label on a line of its own
    const k = L[j].trim() && KEYS.find(x => x[0] !== 'source' && x[2].test(words(L[j]))), v = k ? after(L, j) : 0; if (!k || v >= L.length || KEYS.some(x => x[2].test(words(L[v])))) continue;
    L[j] = `${words(L[j]).replace(/\s*:$/, '')}: ${L[v].trim()}`; L[v] = ''; const w = after(L, v); if (w < L.length && (/^(?:duration|casting)/i.test(L[j]) && /:\s*concentration,?$/i.test(L[j]) || /^ritual$/i.test(words(L[w])))) { L[j] += ', ' + L[w].trim(); L[w] = ''; }
  }
  return L;
}

// ---- tables with a die over their numbers
const DIE = '\\d{0,2}d\\d{1,4}(?:\\s*[+−–-]\\s*\\d{0,2}d?\\d+)?', HEAD = new RegExp(`^(${DIE})(?=$|[\\s|:])[\\s|:.]*(.*)$`, 'i'), ROW = /^(\d{1,4})(?:\s*[-–—−]\s*(\d{1,4}))?(?:\s*\||\s*[.):](?=\s|$|[A-Z])|\s+|$)\s*(.*)$/;
const no = s => /^0+$/.test(s) && s.length > 1 ? 10 ** s.length : +s, flat = s => s.toLowerCase().replace(/\s/g, '').replace(/[−–]/g, '-'), strip = l => l.trim().replace(/^\||\|$/g, '').replace(/^\s*[*_]{1,3}(\d*d?\d[^*_]*?)[*_]{1,3}/, '$1').trim();
const cells = s => s.split(/\s*(?:\t|(?<!\\)\|(?![^[\]]*\]\]))\s*/).map(x => x.trim());
function grid(L, i) { // { at, end, dice, head, rows: [[a, b, cells]] } or null
  const h = strip(L[i]).match(HEAD); if (!h || h[2].length > 90 || /[.!?]$/.test(h[2])) return null; const dice = flat(h[1]), span = reach(dice); if (!span || span[1] < 2) return null; const line = x => /^[\s|:-]+$/.test(x || '') && /\|/.test(x) && /-/.test(x);
  let head = cells(h[2]).map(bare).filter(Boolean), j = after(L, i), tall = false; if (line(L[j])) j = after(L, j); if (!head.length) while (j < L.length && head.length < 6 && !/^\d+(?:\s*[-–—]\s*\d+)?[.)]?$/.test(strip(L[j])) && !ROW.test(strip(L[j])) && words(L[j]).length < 50) { head.push(words(L[j])); tall = true; j = after(L, j); }
  const two = head.findIndex(x => new RegExp(`^${DIE}$`, 'i').test(x)), again = two > 0 || new RegExp(`\\S\\s+${DIE}\\s+\\S`, 'i').test(h[2]); // the same table in two columns side by side
  const first = L[j] && strip(L[j]).match(ROW); if (!first || no(first[1]) !== span[0] && !(no(first[1]) === 0 && span[0] === 1)) return null;
  const rows = [], piped = /^\s*\|/.test(L[j]), used = new Set(); let want = span[0], end = j, gap = false, since = 0;
  const add = (a, b, t) => { if (b < a) [a, b] = [b, a]; rows.push([a, b, t]); for (let n = a; n <= b && n - a < 2000; n++) used.add(n); want = b + 1; since = 0; };
  for (; j < L.length; j++) {
    if (!L[j].trim() || rule(L[j]) && !piped) { gap = true; continue; } if (heading(L[j]) || L.boxed?.has(j) || piped && !/^\s*\|/.test(L[j])) break;
    const s = strip(L[j]), m = s.match(ROW), a = m ? no(m[1]) : NaN, b = m ? m[2] === undefined ? a : no(m[2]) : NaN, alone = m && !m[3];
    if (m && (a === want || a === 0 && !rows.length || (piped || again || alone && tall) && a <= span[1] && b <= span[1] && !used.has(a)) && (want <= span[1] || used.size < span[1] - span[0] + 1)) {
      if (again && m[3]) { const p = s.split(/\s*[\t|]\s*|\s+(?=\d{1,4}(?:\s*[-–—]\s*\d{1,4})?\s+[A-Z])/).flatMap(x => { const y = x.match(ROW); return y && y[3] ? [[y[1] + (y[2] ? '-' + y[2] : ''), y[3]]] : [[x]]; }).flat(); for (let n = 0; n + 1 < p.length; n += 2) { const y = p[n].match(ROW); if (y) add(no(y[1]), y[2] === undefined ? no(y[1]) : no(y[2]), [p[n + 1]]); } }
      else add(a, b, m[3] ? cells(m[3]) : []);
    } else { // the rest of the line above, or the end of the table
      const t = rows.at(-1)?.[2], prev = t?.at(-1) || ''; if (!t) break; const over = !(tall && t.length < head.length) && (want > span[1] && !(again || tall) || used.size >= span[1] - span[0] + 1); if (++since > 12) break;
      if (t.length && over && (gap || /[.!?)”"]$/.test(prev) || !/^[a-z(\d]/.test(s))) break; if (t.length && !over && gap && /^[A-Z]/.test(s) && /[.!?]$/.test(prev)) break;
      if (!t.length || tall && !/^[a-z]/.test(s)) t.push(...cells(s)); else t.push(`${t.pop()} ${s}`);
    }
    gap = false; end = j + 1;
  }
  if (rows.length < 2) return null; if (again) { const n = two > 0 ? two : head.length; head = head.slice(0, Math.max(1, n)).map(x => x.replace(new RegExp(`\\s+${DIE}\\s.*$`, 'i'), '')); }
  rows.sort((a, b) => a[0] - b[0]); return { at: i, end, dice, span, head, rows };
}
const nums = ([a, b], to) => a === b ? String(a) : a + to + b, join = c => c.filter(Boolean).reduce((a, b) => a ? a + (/[.!?,;:]$/.test(a) ? ' ' : ', ') + b : b, '');
function titleAt(L, i) { const p = before(L, i); return p >= 0 && (likely(L, p) || /^[^.!?]{2,60}:$/.test(words(L[p])) && titled(nameOf(L[p]))) && !grid(L, p) ? p : -1; }
function asTable(g, title, file) {
  const d = { tab: 'tables', title: calm(title || (titled(g.head[0] || '') && !/^(?:result|effect|roll)s?$/i.test(g.head[0] || '') ? g.head[0] : '') || file || ''), rows: g.rows.map(r => `${nums(r, '-')}. ${join(r[2])}`.trim()).join('\n'), notes: [] };
  if (!/^1?d\d+$/.test(g.dice) || g.rows.at(-1)[1] !== g.span[1]) d.dice = g.dice; return d;
}

// ---- the words of a thing: broken lines are joined, and what stood apart stays apart
function flow(L, runIn = false) {
  const out = [], long = L.map(x => x.trim().length).filter(x => x > 25).sort((a, b) => a - b), width = long[Math.floor(long.length * .85)] || 0; let prev = '', gap = true, last = '';
  const put = (s, kind) => { const c = out.at(-1); if (kind === 'more') c[1] += ' ' + s; else out.push([kind, s]); last = kind === 'more' ? last : kind; };
  for (let i = 0; i < L.length; i++) {
    const s = L[i].trim(); if (!s || rule(L[i])) { gap = true; continue; }
    const g = grid(L, i); if (g) { const n = Math.max(...g.rows.map(r => r[2].length), 1), cell = x => (x || '').replace(/(?<!\\)\|(?![^[\]]*\]\])/g, '\\|'), head = Array.from({ length: n }, (_, k) => g.head[k] || (k ? '' : 'Result')); put([`| ${g.dice} | ${head.map(cell).join(' | ')} |`, `|${'---|'.repeat(n + 1)}`, ...g.rows.map(r => `| ${nums(r, '–')} | ${Array.from({ length: n }, (_, k) => cell(r[2][k])).join(' | ')} |`)].join('\n'), 'table'); i = g.end - 1; prev = ''; gap = true; continue; }
    if (/\t/.test(s) && cells(s).length === cells(L[i + 1]?.trim() || '').length) { const r = []; while (i < L.length && /\t/.test(L[i].trim())) r.push(cells(L[i++].trim())); i--; put([`| ${r[0].join(' | ')} |`, `|${'---|'.repeat(r[0].length)}`, ...r.slice(1).map(c => `| ${c.join(' | ')} |`)].join('\n'), 'table'); prev = ''; gap = true; continue; }
    if (/^\|/.test(s)) { if (last === 'table' && !gap) out.at(-1)[1] += '\n' + s; else put(s, 'table'); gap = false; prev = ''; continue; }
    const li = s.match(/^(?:[•●▪◦·]|[-+*](?=\s))\s*(.+)$/), ended = !prev || /[.!?:)”"’*_|]$/.test(prev), full = width < 130 && prev.length + s.split(/\s/)[0].length >= width * .75;
    const r = s.match(/^([A-Z][\w'’ ()/+–-]{1,48}[.!?])\s+([A-Z“"].*)$/), on = r && ended && (out.length || runIn) && titled(r[1].slice(0, -1)) && r[1].split(' ').length < 8; // "Curse. Dogs bark at you."
    if (li) put(li[1], 'li'); else if (/^#{1,6}\s/.test(s)) put(s, 'p'); else if (/^\d+[.)]\s/.test(s) && (gap || ended)) put(s, 'ol');
    else if (out.length && !on && last !== 'table' && (!gap && (!ended || full && !(label(s) && /[.!?]$/.test(prev))) || gap && /^[a-z]/.test(s) && !/[.!?:]$/.test(prev) && prev.length > 25)) put(s, 'more');
    else put(on ? `**${r[1]}** ${r[2]}` : label(s) && ended && !/^[*_]/.test(s) && L.slice(i + 1).some(x => x.trim()) ? `**${s}**` : s, 'p');
    prev = s; gap = false;
  }
  return out.reduce((t, [k, s], i) => t + (!i ? '' : ['li', 'ol'].includes(k) && out[i - 1][0] === k ? '\n' : '\n\n') + (k === 'li' ? '- ' + s : s), '');
}
function ending(L, d) { // the lines under a thing that are about it, and the page it is on. What comes after that is the page's
  const keep = []; for (let i = 0; i < L.length; i++) {
    const t = words(L[i]), k = key(L[i]), p = t.length < 110 && t.match(PAGE); if (k?.[0] === 'source' || p && titled(p[1]) && !/^(?:see|on|it|the spell)\b/i.test(t)) { d.source = (k ? k[1] : p[1]).replace(PAGE, '$1').replace(/^\*+|[.,;]+$/g, '').trim(); const left = L.slice(i + 1).filter(x => x.trim() && !rule(x) && !['no', 'cl'].includes(key(x)?.[0])); for (const x of L.slice(i + 1)) if (key(x)?.[0] === 'cl') keep.push(x); if (left.length && p) { d.notes.push(`Left out as other text: “${bare(left[0]).slice(0, 50)}${bare(left[0]).length > 50 ? '…' : ''}”${left.length > 1 ? ` and ${left.length - 1} more line${left.length > 2 ? 's' : ''}` : ''}.`); break; } if (p) break; continue; }
    if (k?.[0] !== 'no') keep.push(L[i]);
  }
  return keep;
}

// ---- one of each
const casters = s => [...CASTERS, 'Artificer'].filter(c => new RegExp(`\\b${c}\\b(?!\\s*(?:\\((?!legacy)|[-–]\\s))`, 'i').test(s));
function spell(L, title) {
  const d = { tab: 'spells', title, lv: null, sc: '', cl: [], ct: '', rg: '', co: '', du: '', notes: [] }; let i = 0, was = null, more = '', ritual = false;
  const level = m => { d.lv = m[4] ? 0 : +(m[1] || m[2]); d.sc = caps(m[3] || m[4]); if (/ritual/i.test(m[5])) ritual = true; d.cl = casters(m[5].replace(/ritual/i, '')); };
  const take = ([k, v]) => { if (k === 'lv') d.lv = /cantrip/i.test(v) ? 0 : +(v.match(/\d/)?.[0] ?? 1); else if (k === 'sc') d.sc = SCHOOLS.find(s => v.toLowerCase().includes(s.toLowerCase())) || v; else if (k === 'cl') d.cl = [...new Set([...d.cl, ...casters(v)])].sort(); else if (k === 'source') d.source = v.replace(PAGE, '$1'); else if (k !== 'no') d[k] = v; };
  for (; i < L.length; i++) {
    const t = words(L[i]); if (!t || rule(L[i]) || OLD.test(t)) continue; const m = t.match(LEVEL), k = key(L[i]); if (m && d.lv === null) { level(m); const open = (m[5].match(/\(/g) || []).length > (m[5].match(/\)/g) || []).length; if (open && L[i + 1]) { m[5] += ' ' + words(L[++i]); level(m); } continue; }
    if (k) { take(k); was = k[0]; continue; } if (['ct', 'co', 'rg'].includes(was) && (d[was].split('(').length > d[was].split(')').length || /^[a-z(]/.test(t) || !/[a-z)]$/i.test(d[was]))) { d[was] += ' ' + t; continue; } break;
  }
  let body = ending(L.slice(i), d).filter(l => { const k = key(l); if (k?.[0] === 'cl') { take(k); more = 'cl'; return false; } if (more === 'cl' && words(l) && words(l).split(/\s+/).length < 5 && casters(l).length) { take(['cl', words(l)]); return false; } if (words(l)) more = ''; return true; });
  const foot = body.findIndex(l => /^\s*\*\s*[-–—]\s*\(/.test(l)); if (foot >= 0) { d.co = d.co.replace(/\s*\*/, '') + ' ' + bare(body[foot].replace(/^\s*\*\s*[-–—]\s*/, '')); body = body.filter((_, n) => n !== foot); }
  d.d = flow(body); const h = d.lv !== 0 && d.d.match(HIGHER); if (h) { const rest = d.d.slice(h.index + h[0].length), cut = rest.indexOf('\n\n'); d.h = (cut < 0 ? rest : rest.slice(0, cut)).trim(); d.d = [d.d.slice(0, h.index).trim(), cut < 0 ? '' : rest.slice(cut).trim()].filter(Boolean).join('\n\n'); }
  ritual ||= /\britual\b/i.test(d.ct); d.ct = d.ct.replace(/,? or (?:as a )?ritual\b|[,\s]*\(?\britual\b\)?/gi, '').replace(/^(?:1|one) (?=(?:bonus |re)?action\b)/i, '').trim().replace(/^(?:bonus )?(?:re)?action\b/i, caps); d.ri = ritual ? '1' : '';
  const c = d.du.match(/^concentration\b[,:]?\s*(.*)$/i) || /\(concentration\)|,\s*concentration$/i.test(d.du) && [0, d.du.replace(/\s*\(concentration\)|,\s*concentration$/i, '')]; d.cn = c ? '1' : ''; if (c) d.du = c[1]; d.du = d.du.replace(/^[a-z]/, x => d.cn ? x : x.toUpperCase()).replace(/\b(Up|Round|Minute|Hour|Day)(s?)\b/g, x => x.toLowerCase());
  for (const k of ['rg', 'co']) d[k] = d[k].replace(/\s*\*(?=\)|\s|$)/g, '').replace(/\s+\)/g, ')').trim(); d.co = d.co.replace(/^([VSM])\s*,\s*([VSM])(?:\s*,\s*([VSM]))?/, (_, a, b, e) => [a, b, e].filter(Boolean).join(', '));
  if (d.lv === null) { d.notes.push('No level found, so it is a cantrip.'); d.lv = 0; } if (!SCHOOLS.includes(d.sc)) { d.notes.push('No school found, so it says Evocation.'); d.sc = 'Evocation'; }
  const none = [['ct', 'casting time'], ['rg', 'range'], ['co', 'components'], ['du', 'duration']].filter(([k]) => !d[k]).map(x => x[1]); if (none.length) d.notes.push(`No ${none.join(', ').replace(/, ([^,]*)$/, ' or $1')} found.`); if (!d.d) d.notes.push('It has no description.');
  d.lv = String(d.lv); d.h ??= ''; return d;
}
function kindLine(t) { // "Weapon (longsword), rare (requires attunement by a paladin)"
  t = bare(t.replace(/^\s*#+\s*/, '')).replace(/\.$/, ''); if (t.length > 260) return null; let deep = 0, at = -1; for (let i = 0; i < t.length; i++) { if (t[i] === '(') deep++; else if (t[i] === ')') deep--; else if (t[i] === ',' && !deep) { at = i; break; } } if (at < 3) return null;
  const ty = t.slice(0, at).trim(), rest = t.slice(at + 1).trim(), short = rest.replace(/\s*\([^()]*\)/g, ''); if (!/^[a-z][\w'’ /-]{2,40}(?:\s*\(.*\))?$/i.test(ty) || ty.replace(/\(.*\)/, '').trim().split(/\s+/).length > 4 || !RARITY.test(short)) return null;
  const by = rest.match(/requires attunement\s*([^)]*)/i), r = rest.replace(/[\s,]*\(?requires attunement[^)]*\)?/i, '').trim(), one = RARITIES.find(x => x.toLowerCase() === r.toLowerCase().replace(/^varies$/, 'rarity varies'));
  return { ty: [/^(?:magic )?item$/i.test(ty) ? '' : ty, by?.[1].trim() && `requires attunement ${by[1].trim()}`].filter(Boolean).join(', '), r: one || (/unknown|^(?:no rarity|unique)$/i.test(r) ? '' : caps(r).replace(/ Or /g, ' or ')), at: by ? '1' : '' };
}
const kindAt = (L, i) => { const t = L[i]; if (!t.trim() || t.length > 260) return null; const a = kindLine(t); if (a) return { ...a, n: 1 }; if (/[,(]/.test(t) && L[i + 1]?.trim() && (t.split('(').length > t.split(')').length || /,\s*$/.test(t))) { const b = kindLine(`${t} ${L[i + 1].trim()}`); if (b) return { ...b, n: 2 }; } return null; };
function item(L, title, k) {
  const d = { tab: 'items', title, ty: '', r: '', at: '', notes: [] }; if (k) { const { n, ...o } = k; Object.assign(d, o); } else d.notes.push('No rarity found.');
  d.d = flow(ending(L, d)); if (!d.d) d.notes.push('It has no description.'); return d;
}
function condition(L, title) { const d = { tab: 'conditions', title, notes: [] }; d.d = flow(ending(L, d), true); if (!d.d) d.notes.push('It has no description.'); return d; }
const says = (n, t) => { const w = n.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return n.length < 40 && new RegExp(`^(?:[•●▪◦*-]\\s*)?(?:(?:an?|the|any|each) ${w} (?:creature|character|target|person)\\b|(?:while |when |if )?(?:you|a creature|an affected creature)\\b.{0,30}\\b${w}\\b.{0,20}\\bcondition\\b|while ${w}\\b)`, 'i').test(bare(t)); };

// ---- where things begin
function anchors(L, want) {
  const at = [], ok = k => !want || want === k; let last = -1; // no thing begins inside the head of the one before
  for (let i = 0; i < L.length; i++) {
    if (!L[i].trim() || i <= last) continue; const t = words(L[i]);
    if (ok('spells')) {
      const k = key(L[i]), lv = LEVEL.test(t) && t.length < 200; if (k?.[0] === 'ct' && k[1] || lv || k?.[0] === 'lv' && /^(?:cantrip|\d)/i.test(k[1])) {
        let n = i, ct = k?.[0] === 'ct'; for (let s = 0; !ct && s < 5; s++) { n = after(L, n); if (n >= L.length) break; ct = key(L[n])?.[0] === 'ct'; } const p = before(L, i), name = p > last && likely(L, p); if (ct || lv && name) { at.push({ k: 'spells', i: name ? p : i, from: i, title: name ? nameOf(L[p]) : '' }); last = ct ? Math.max(n, i) : i; continue; }
      }
    }
    if (ok('items')) { const k = kindAt(L, i), p = k ? before(L, i) : -1; if (k && p > last && likely(L, p)) { at.push({ k: 'items', i: p, from: i + k.n, title: nameOf(L[p]), is: k }); last = i + k.n - 1; continue; } }
    if (ok('conditions')) { const n = after(L, i); if (n < L.length && named(L, i) && (/^condition$/i.test(words(L[n])) || says(nameOf(L[i]), L[n]))) { at.push({ k: 'conditions', i, from: /^condition$/i.test(words(L[n])) ? n + 1 : n, title: nameOf(L[i]) }); last = i; continue; } }
    if (ok('tables')) { const g = grid(L, i); if (g) { const p = titleAt(L, i); at.push({ k: 'tables', i: p > last ? p : i, from: i, title: p > last ? nameOf(L[p]) : '', g, tied: p <= last }); last = g.end - 1; } }
  }
  return at;
}
const until = (L, a, end) => { // a thing ends with its box, or at a heading as high as its own
  const own = heading(L[a.i])?.[1].length, box = L.boxed?.has(a.i); for (let i = Math.max(a.from, a.i + 1); i < end; i++) { if (!L[i].trim()) continue; const h = heading(L[i]); if (box ? L.loose?.has(i) || L.boxed?.has(i) : own && h && h[1].length <= own) return i; } return end;
};

// ---- things without any of those marks, when the person says what they are
function plainly(L, kind, file) {
  const tops = L.flatMap((l, i) => heading(l) || L.boxed?.has(i) ? [[i, heading(l)?.[1].length || 1]] : []), min = Math.min(...tops.map(x => x[1])); let cut = tops.filter(x => x[1] === min).map(x => x[0]); const used = L.findIndex(l => l.trim()); if (used < 0) return [];
  if (kind === 'tables') {
    if (!cut.length) cut = L.flatMap((l, i) => /^[^.!?]{2,60}:$/.test(words(l)) && (i === used || !L[i - 1].trim()) && after(L, i) < L.length ? [i] : []); const parts = cut.length ? cut.map((c, n) => [nameOf(L[c]), L.slice(c + 1, cut[n + 1])]) : [[null, L.slice(used)]];
    return parts.map(([title, l]) => { l = l.filter((x, i) => !rule(x) || /\|/.test(x)); if (title === null && l.length > 2 && likely(l, 0) && (!l[1].trim() && l.slice(2).filter(x => x.trim()).length > 1 && l.slice(2).some((x, i, y) => x.trim() && y[i + 1]?.trim()) || !ROW.test(strip(l[0])) && ROW.test(strip(l[1])))) { title = nameOf(l[0]); l = l.slice(1); }
      const n = l.filter(x => x.trim()); let want = null; const many = n.filter(x => /^\d+\s*[-–—]?\s*\d*\s*[.):]?\s/.test(x.trim())).length > 1 && ROW.test(strip(n[0])), rows = []; for (const x of n) { const m = strip(x).match(ROW), a = m ? no(m[1]) : NaN; if (many && rows.length && !(m && (want === null || a === want))) { rows.push(rows.pop() + ' ' + x.trim()); continue; } if (m) want = (m[2] === undefined ? a : no(m[2])) + 1; rows.push(x.trim().replace(/^[•●▪◦·]\s*/, '- ')); } // numbered lines may run on
      return { tab: 'tables', title: calm(title || file || ''), rows: rows.join('\n'), notes: [] }; }).filter(d => d.rows.split('\n').length > 1);
  }
  if (!cut.length) { cut = L.flatMap((l, i) => l.trim() && (named(L, i) || L[i + 1]?.trim() && likely(L, i)) && (i === used || !L[i - 1].trim() || rule(L[i - 1])) && after(L, i) < L.length && !label(L[after(L, i)]) ? [i] : []); if (cut[0] !== used) { if (words(L[used]).length > 70) { if (!file) return []; return [{ items: item, conditions: condition }[kind](L.slice(used), file)]; } cut.unshift(used); } }
  return cut.map((c, n) => ({ items: item, conditions: condition })[kind](L.slice(c + 1, cut[n + 1]), calm(nameOf(L[c])))).filter(d => d.d);
}

// Everything in one text, each with its tab: 'monsters', 'spells', 'items', 'conditions' or 'tables'. `kind` reads it as
// that alone. `hint` is what to take it for when nothing in it says what it is
export function read(text, { kind = '', hint = '', find, file = '' } = {}) {
  const t = String(text ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'), mon = (s, f) => stats(s, find, f).map(d => ({ tab: 'monsters', ...d })); if (!t.trim()) return [];
  const front = t.match(/^---\n([\s\S]*?)\n---(?:\n|$)/); if (kind === 'monsters' || !kind && front && /^statblock\s*:/m.test(front[1])) return mon(t, file);
  const fences = []; let s = front ? t.slice(front[0].length) : t; if (!kind) s = s.replace(/^[ \t>]*(`{3,}|~{3,})[ \t]*statblock[^\n]*\n[\s\S]*?(?:\n[ \t>]*\1[ \t]*(?=\n|$)|$(?![\s\S]))/gim, m => { fences.push(m); return '\n'; });
  const L = tidy(s), all = anchors(L, kind), M = kind ? [] : starts(L).map(x => x.i), out = [];
  let A = []; for (const a of all) { // a table inside something else is a part of it, unless it has a name of its own under a monster
    const p = A.at(-1), m = M.findLast(x => x <= a.i), open = p && p.k !== 'tables' && a.i < until(L, p, L.length) && !(m > p.i); if (a.k === 'tables' && !kind && (open || m !== undefined && !(p && p.i > m) && a.tied)) continue; A.push(a);
  }
  const B = M.filter(i => !A.some((a, n) => i >= a.i && (a.k === 'tables' ? i < a.g.end : i < a.from || i < (A[n + 1]?.i ?? L.length) && /spell/i.test(L.slice(i, i + 4).join(' '))))); // what a spell summons stays in the spell
  if (!A.length && !kind) { const l = mon(t, file); if (l.length || !hint || hint === 'monsters') return l; }
  if (!A.length) { const k = kind || hint; return k === 'spells' ? [] : plainly(L, k, file); }
  let free = 0; const left = (a, b) => { const x = L.slice(a, b); if (!kind && B.some(i => i >= a && i < b)) out.push(...mon(x.join('\n'), '')); };
  A.forEach((a, n) => {
    left(free, a.i); const next = Math.min(A[n + 1]?.i ?? L.length, B.find(i => i > a.i) ?? L.length), end = a.k === 'tables' ? a.g.end : until(L, a, next), part = L.slice(a.from, end), title = calm(a.title) || (A.length === 1 ? file : ''); free = end;
    const d = a.k === 'tables' ? asTable(a.g, title, file) : a.k === 'spells' ? spell(part, title) : a.k === 'items' ? item(part, title, a.is) : condition(part, title); out.push(d);
  });
  left(free, L.length); if (fences.length) out.push(...mon(fences.join('\n'), '')); return out;
}

// ---- and back into text
export function toText(tab, r) {
  const from = r.source ? `\n\nSource: ${r.source}` : '', d = String(r.d || '').trim();
  if (tab === 'spells') return `# ${r.n}\n${+r.lv ? `Level ${r.lv} ${r.sc}` : `${r.sc} Cantrip`}${r.cl?.length ? ` (${r.cl.join(', ')})` : ''}\nCasting Time: ${r.ct}${r.ri ? ' or Ritual' : ''}\nRange: ${r.rg}\nComponents: ${r.co}\nDuration: ${r.cn ? 'Concentration, ' : ''}${r.du}\n\n${d}${r.h ? `\n\n**Using a Higher-Level Spell Slot.** ${r.h}` : ''}${from}\n`;
  if (tab === 'conditions') return `# ${r.n}\nCondition\n\n${d}${from}\n`;
  const k = d.match(/^\*([^*\n]+)\*(?:\n|$)|^((?:Armor|Weapon|Wondrous Item|Potion|Ring|Rod|Staff|Wand|Scroll)\b[^\n]*)(?:\n|$)/), ty = (k?.[1] || k?.[2] || '').trim(), by = ty.match(/, requires attunement (.*)$/i);
  return `# ${r.n}\n${ty.replace(/, requires attunement .*$/i, '') || 'Item'}, ${(r.r || 'no rarity').toLowerCase()}${r.at ? ` (requires attunement${by ? ' ' + by[1] : ''})` : ''}\n\n${k ? d.slice(k[0].length).trim() : d}${from}\n`;
}
