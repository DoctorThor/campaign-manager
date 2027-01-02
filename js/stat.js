// Stat blocks as text. toText() writes a monster in the app's own format, read() takes that format, stat blocks copied
// out of books, and Fantasy Statblocks notes from Obsidian. The format is described in STATBLOCKS.md.
import { AB, ABN, XP, crText } from './rules.js';
import { BLOCKS, average } from './brew.js';

export const EXAMPLE = `# Ash Hound
Medium fiend, neutral evil
AC 14 (natural armor)
HP 39 (6d8 + 12)
Speed 40 ft.
STR 16  DEX 14  CON 14  INT 6  WIS 12  CHA 8
Saves Dex +4
Skills Perception +5, Stealth +4
Resists cold
Immune to fire, Poisoned
Senses darkvision 60 ft., passive Perception 15
Languages understands Infernal but can't speak
CR 2

## Traits
Ember Trail. The hound leaves glowing tracks that fade after 1 hour.

## Actions
Multiattack. The hound makes two Bite attacks.
Bite. Melee Attack Roll: +5, reach 5 ft. Hit: 7 (1d8 + 3) Piercing damage plus 3 (1d6) Fire damage.
Cinder Breath (Recharge 5-6). Dexterity Saving Throw: DC 12, each creature in a 15-foot Cone. Failure: 14 (4d6) Fire damage. Success: Half damage.

## Reactions
Flare. When a creature hits the hound with a melee attack, that creature takes 3 (1d6) Fire damage.`;

const CONDS = 'blinded charmed deafened exhaustion frightened grappled incapacitated invisible paralyzed petrified poisoned prone restrained stunned unconscious'.split(' ');
const SIZE = '(?:tiny|small|medium|large|huge|gargantuan)', KINDS = 'aberration|beast|celestial|construct|dragon|elemental|fey|fiend|giant|humanoid|monstrosity|ooze|plant|undead|swarm';
const ALIGN = /^(?:(?:typically |usually )?(?:lawful|neutral|chaotic)(?: (?:good|neutral|evil))?|good|evil|(?:any|non-)\b.*|unaligned|true neutral)(?:\s*\(.*\)|\s+or .*)?$/i;
const SIZED = new RegExp(`^(${SIZE}(?:(?:,? or |/|, )${SIZE})*)\\s+(\\S.*)$`, 'i'), KIND = new RegExp(`^(?:${KINDS})s?\\b(?: of ${SIZE} \\w+)?(?:\\s*\\([^)]*\\))?$`, 'i');
const SECTIONS = { trait: 'tr', 'special trait': 'tr', 'special abilitie': 'tr', 'special ability': 'tr', abilitie: 'tr', feature: 'tr', action: 'a', 'bonus action': 'b', reaction: 'r', 'legendary action': 'l', 'mythic action': 'my', 'mythic trait': 'tr', 'lair action': 'lr', 'regional effect': 're', 'villain action': 'vl', 'oriented action': 'vl' };
const KEYS = [['ac', 'armou?r class|ac'], ['hp', 'hit points|hp'], ['in', 'initiative'], ['sp', 'speed'], ['sv', 'saving throws|saves'], ['sk', 'skills'], ['ci', 'condition immunit(?:ies|y)|immune to conditions?'], ['di', 'damage immunit(?:ies|y)|immune to damage'], ['im', 'immunit(?:ies|y)(?: to)?|immune(?: to)?'], ['dv', '(?:damage )?vulnerabilit(?:ies|y)(?: to)?|vulnerable(?: to)?'], ['dr', '(?:damage )?resistances?(?: to)?|resists?|resistant(?: to)?'], ['se', 'senses'], ['la', 'languages?'], ['cr', 'challenge rating|challenge|cr'], ['pb', 'proficiency bonus|pb'], ['ge', 'gear|equipment'], ['xp', 'xp'], ['source', 'source'], ['ig', 'habitat|environment|treasure']].map(([k, r]) => [k, new RegExp(`^(?:${r})(?=$|[\\s:.])[:.]?\\s*(.*)$`, 'i')]);
const FIXED = ['sv', 'sk', 'se', 'la', 'cr', 'pb', 'ge', 'xp', 'ig']; // words no ability starts with
const SAYS = /^(?:DC \d+|(?:hit|miss|hit or miss|trigger|response|at[ -]will|constant|cantrips?.*|(?:first |second |third )?(?:failure|success)(?: or (?:failure|success))?|\d+\s*\/\s*(?:day|rest|long rest|short rest).*|\d+(?:st|nd|rd|th)[ -]level[^:]*))$/i; // these sit inside an ability, not in front of one
const ROLE = '(?:ambusher|artillery|brute|companion|controller|leader|minion|retainer|skirmisher|soldier|solo|support)', RATED = new RegExp(`^(.*?)[\\s|]*\\bCR\\s*([\\d/½¼⅛]+)((?:[\\s,|]+${ROLE})*)[\\s|]*$`, 'i'), WORTH = /^(.*?)[\s|]*\b([\d,]+)\s*XP[\s|]*$/i; // MCDM puts these beside the name and the type
const LISTS = /^(?:pact magic|powers|psionics|psionic powers|spells|utility spells|innate spellcasting|spellcasting)$/i; // headings over a list of spells
const LAST = new RegExp(`^(?:CR\\s*([\\d/½¼⅛]+(?:[\\s,|]+${ROLE})*)|(companion|retainer))$`, 'i'), TIMES = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 }; // the line MCDM ends a stat block with, and how it counts a companion's hit points
const TURN = '(?:(?:(?:Villain )?Action|Round) \\d|\\d+(?:st|nd|rd|th) Level): ?';

export const plain = s => String(s ?? '').replace(/&colon;/g, ':').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\u00a0/g, ' ');
export const bare = s => plain(s).replace(/\*+|(^|[^\w])_+|_+(?=[^\w]|$)/g, '$1').trim(), name = s => bare(s).replace(/[.:]+$/, '').trim();
const low = s => bare(s).replace(/[−–]/g, '-').toLowerCase(), cap = s => s && s[0].toUpperCase() + s.slice(1).toLowerCase(), dice = s => s.replace(/[−–]/g, '-').replace(/\s*([+-])\s*/g, ' $1 ').trim();
const abil = s => AB.find(a => String(s).trim().toLowerCase().startsWith(a));

const rating = v => { const m = String(v).replace('½', '1/2').replace('¼', '1/4').replace('⅛', '1/8').match(/(\d+(?:\.\d+)?)(?:\s*\/\s*(\d+))?/); return m ? (m[2] ? m[1] / m[2] : +m[1]) : null; };
function start() { const d = { notes: [] }; for (const [k] of BLOCKS) d[k] = []; return d; }
function kind(d, v) { // "fiend (demon), neutral evil"
  const cut = v.match(/^((?:[^,(]|\([^)]*\))+),\s*(.+)$/); if (cut && !d.al) { d.t = cut[1].trim(); d.al = cut[2].trim(); } else d.t = v.trim();
}
function field(d, k, v) {
  v = bare(v); if (!v || /^[-–—]+$/.test(v)) return;
  const pb = /\bplus PB\b|^\+PB\b/.test(v), by = k === 'hp' && v.match(/^(?:(\d+)\s*\+\s*)?([a-z]+|\d+) times .*\blevel\b/i); // companions and retainers grow with a level, so they are read as they are at level 1
  if (by && (TIMES[by[2].toLowerCase()] || +by[2])) { d.hp = +(by[1] || 0) + (TIMES[by[2].toLowerCase()] || +by[2]); (d.grow ??= {}).hp = v; return; }
  if (pb && ['ac', 'sv'].includes(k)) { (d.grow ??= {})[k] = v; if (k === 'sv' && /^\+PB to all/i.test(v)) { d.all = true; return; } v = v.replace(/(\d+)\s*plus PB/g, (_, n) => +n + 2).replace(/([+−–-]?)(\d+) plus PB/g, '$1$2'); }
  if (k === 'ac') { const m = v.match(/^(\d+)\s*(.*)$/); if (!m) return; d.ac = +m[1]; const n = m[2].replace(/^\((.*)\)$/, '$1').trim(); if (/[a-z]/i.test(n)) d.an = n; }
  else if (k === 'hp') { const m = v.match(/^(\d+)?\s*\(?\s*([^)]*)\)?/); if (m[1] && !/^\s*d\d/i.test(v.slice(m[1].length))) { d.hp = +m[1]; if (/\dd\d/i.test(m[2])) d.hd = dice(m[2]); } else field(d, 'hd', v); }
  else if (k === 'hd') { const h = dice(v.replace(/^\(|\)$/g, '')); if (average(h) !== null) d.hd = h; }
  else if (k === 'cr') { const n = rating(v); if (n !== null) d.cr = n; const o = v.match(new RegExp(`\\b${ROLE}\\b`, 'gi')), x = v.match(/([\d,]+)\s*XP|XP:?\s*([\d,]+)/i); if (o) d.ro = o.map(cap).join(' '); if (x) d.xp = +(x[1] || x[2]).replace(/,/g, ''); }
  else if (k === 'xp') { const n = +v.replace(/[^\d]/g, ''); if (/\d/.test(v)) d.xp = n; }
  else if (k === 'sv') for (const p of v.split(/[,;]/)) { const m = p.trim().match(/^(\w+)\.?:?\s*([+−–-]?\s*\d+)/), a = m && abil(m[1]); if (a) (d.sv ??= {})[a] = +m[2].replace(/[−–]/g, '-').replace(/\s/g, ''); else if (p.trim()) d.tr.push(['Saving throws', p.trim()]); }
  else if (k === 'im') { // damage and conditions share a line in newer books
    const parts = v.split(/;\s*/), is = s => CONDS.includes(s.trim().toLowerCase().replace(/^and /, '')), dm = [], cn = [];
    for (const p of parts) { const w = p.split(/,\s*/); if (w.every(is)) cn.push(p); else if (w.some(is) && w.every(x => is(x) || /^(?:and )?\w+$/.test(x.trim()))) { cn.push(w.filter(is).join(', ')); dm.push(w.filter(x => !is(x)).join(', ')); } else dm.push(p); }
    if (dm.length) d.di = [d.di, ...dm].filter(Boolean).join('; '); if (cn.length) d.ci = [d.ci, ...cn].filter(Boolean).join(', ');
  } else if (k === 'ge') d.tr.push(['Gear', v]);
  else if (!['in', 'pb', 'ig'].includes(k)) d[k] = v;
}
function finish(d, was) {
  const say = t => d.notes.push(t), take = (k, to, f) => { for (const x of d[k] || []) d[to].push(f(x)); delete d[k]; };
  if (d.grow) { const g = d.grow, t = [['AC', g.ac], ['Hit points', g.hp], ['Saving throws', g.sv]].filter(x => x[1]).map(([n, v]) => `${n}: ${v.replace(/\.$/, '')}.`); if (d.all && d.ab) d.sv = Object.fromEntries(AB.map(a => [a, Math.floor(((d.ab[a] ?? 10) - 10) / 2) + 2])); d.tr.unshift(['Grows with level', `The numbers here are for level 1, with a proficiency bonus (PB) of +2. ${t.join(' ')}`]); } delete d.grow; delete d.all;
  if (d.cr == null && /^(?:companion|retainer)$/i.test(d.ro || '')) { d.cr = 0; d.xp = 0; }
  for (const [k] of BLOCKS) for (const x of d[k] || []) if (/(?:at will|\/day)[^:\n]*:/i.test(x[1])) x[1] = x[1].split('\n').map(y => /^\W*(?:at will|\d+\/day)[^:]*:/i.test(y) ? y.replace(/\*([ABR+])\*,\s*/g, '* ($1), *').replace(/([a-z]\*?)([ABR+])(?=,|\s*$)/g, '$1 ($2)') : y).join('\n'); // MCDM's small letter for the casting time
  take('re', 'lr', ([n, t]) => [n === 'Regional effects' ? n : `${n} (Regional effect)`, t]);
  if (d.hp == null && d.hd) d.hp = average(d.hd); if (d.ac == null) { say('No AC found, so it has 10.'); d.ac = 10; } if (d.hp == null) { say('No hit points found, so it has 1.'); d.hp = 1; }
  if (!d.ab || AB.some(a => d.ab[a] == null)) { say(d.ab ? `No score found for ${AB.filter(a => d.ab[a] == null).map(a => ABN[a]).join(', ')}, so it has 10.` : 'No ability scores found, so they are all 10.'); d.ab = { ...Object.fromEntries(AB.map(a => [a, 10])), ...d.ab }; }
  if (d.xp != null && d.xp === XP[d.cr ?? 0]) delete d.xp;
  if (d.cr == null) { say('No CR found, so it is 0.'); d.cr = 0; } else if (!(d.cr in XP) && d.xp == null) { say(`CR ${d.cr} is not one the game uses, so it gives no XP.`); }
  for (const [w, v] of [...(d.sk || '').matchAll(/([A-Z][\w' ]*?)\s*[+]\s*(\d+)/g)].map(m => [m[1], +m[2]]).concat(Object.entries(d.sv || {}).map(([a, v]) => [ABN[a] + ' save', v]))) if (v > 25) say(`${w} +${v} looks like a slip.`);
  if (d.left?.length) say(`Not read: ${d.left.slice(0, 4).map(x => `“${x.length > 50 ? x.slice(0, 50) + '…' : x}”`).join(', ')}${d.left.length > 4 ? ` and ${d.left.length - 4} more lines` : ''}.`); delete d.left;
  if (d.rest?.length) say(`Left out as other text: “${d.rest[0].length > 50 ? d.rest[0].slice(0, 50) + '…' : d.rest[0]}”${d.rest.length > 1 ? ` and ${d.rest.length - 1} more line${d.rest.length > 2 ? 's' : ''}` : ''}.`); delete d.rest;
  if (!d.title) { d.title = was || ''; if (!d.title) say('It has no name.'); }
  d.cr = String(d.cr); return d;
}

// ---- the app's own format, and text copied from books
const heading = l => l.match(/^\s*(#{1,6})\s+(.*)$/), rule = l => /^\s*(?:[-*_]\s*){3,}$/.test(l), quoted = l => l.replace(/^\s*>\s?/, '');
const section = l => { if (l.length > 60 || /\.\s*$/.test(l) || /^\s*[-+]\s/.test(l)) return null; const t = name(top(l)).toLowerCase(); return SECTIONS[t] || SECTIONS[t.replace(/s$/, '')] || null; };
const top = l => l.replace(/^\s*(?:#+|[-+*](?=\s))\s*/, ''), said = l => { const m = bare(top(l)).match(/^([^:]{1,40}):/); return m && SAYS.test(m[1]); };
const key = l => { const t = bare(top(l)); for (const [k, r] of KEYS) { const m = t.match(r); if (m) return [k, m[1]]; } return null; };
function typed(l) { // the line under the name: "Large dragon, chaotic evil"
  const m = name(top(l)).match(SIZED); if (!m || l.length > 140) return null; const p = m[2].match(/^((?:[^,(]|\([^)]*\))+?)(?:,\s*(.+))?$/); if (!p) return null;
  return KIND.test(p[1].trim()) && (!p[2] || p[2].length < 70) || p[2] && ALIGN.test(p[2].trim()) ? [m[1], m[2]] : null;
}
const small = /^(?:a|an|and|as|at|by|for|from|in|into|of|on|or|the|to|vs|with)$/;
function entry(l, open = true) { // "**Bite.** Melee…" or "Bite. Melee…"; open says whether the line before had ended
  let m = l.match(/^\s*(?:[-+*]\s+)?([*_]{2,5})(?=\S)(.+?)([*_]{2,5})([.:]?)\s*(.*)$/);
  if (m) { const n = name(m[2]); return n && !SAYS.test(n) && (/[.:!?]\s*$/.test(m[2]) || m[4]) ? [n, (m[1] === '***' && m[3] === '**' && /^[^*]*\*(?!\*)/.test(m[5]) ? '*' : '') + m[5]] : null; } // "***Bite.** Melee Weapon Attack:* +4" keeps its slant
  if (!open) return null; const v = l.match(new RegExp(`^\\s*(${TURN}[^.!?]{1,60}(?:[!?] ?\\([^)]*\\))?(?:\\.|[!?]+))\\s+(.+)$`)); if (v) return [name(v[1]), v[2]]; m = l.match(/^\s*(?:[-+]\s+)?([^\s.:!?([][^.:!?([]{0,59}(?:\([^)]{1,60}\)\s*)*)\.(?:\s+(.*))?$/); if (!m || !m[2] && !m[1].endsWith(')')) return null;
  const n = m[1].trim(), w = n.replace(/\([^)]*\)/g, '').trim().split(/\s+/); return w.length < 9 && /[a-z]/i.test(n) && /^[A-Z\d]/.test(n) && !/\d (?:ft|lb)$/i.test(n) && !SAYS.test(n) && w.every(x => !/^[a-z]/.test(x) || small.test(x)) ? [n, m[2] || ''] : null;
}
// ability scores come as "STR 16 DEX 14", as a table, or with a modifier and save beside each score
const NAMES = 'str(?:ength)?|dex(?:terity)?|con(?:stitution)?|int(?:elligence)?|wis(?:dom)?|cha(?:risma)?', SCORES = new RegExp(`^(?:${NAMES}|mod(?:ifier)?|save|score|ability|[+-]?\\d+|[|()/,:\\s-])+$`, 'i');
const scored = l => SCORES.test(low(l)) && /\d|str|dex|con|int|wis|cha|mod|save|\|/i.test(l);
function scores(lines) {
  const t = low(lines.join(' ')).replace(/\|/g, ' '), names = [...t.matchAll(new RegExp(`\\b(?:${NAMES})\\b`, 'g'))], ab = {}, sv = {};
  const seq = names.length === 6 && !/\d/.test(t.slice(names[0].index, names[5].index));
  if (seq) { const nums = [...t.slice(names[5].index).replace(/\([^)]*\)/g, ' ').matchAll(/(?<![\w+-])\d+/g)]; names.forEach((n, i) => { if (nums[i]) ab[abil(n[0])] = +nums[i][0]; }); }
  else names.forEach((n, i) => { const s = t.slice(n.index + n[0].length, names[i + 1]?.index), a = abil(n[0]), v = s.match(/(?<![\w+-])\d+/), more = v ? [...s.slice(v.index + v[0].length).matchAll(/[+-]\s?\d+/g)].map(x => +x[0].replace(/\s/g, '')) : []; if (v) ab[a] = +v[0]; if (more.length === 2 && more[1] !== more[0]) sv[a] = more[1]; });
  return { ab, sv };
}
export const titled = s => { const w = s.replace(/\([^)]*\)/g, '').trim().split(/\s+/); return /^[A-Z\d“"'‘]/.test(s) && w.length < 9 && w.every((x, i) => /^[^a-z]/.test(x) || i && small.test(x)); };
export const label = l => { const t = bare(l); return t.length < 60 && /[a-z]/i.test(t) && !/[.,:;!?]$|[:;,]/.test(t) && titled(t); }; // a name or a heading, on a line of its own
const next = (l, i) => { for (i++; i < l.length && (!l[i].trim() || rule(l[i])); i++); return l[i]; };
export function starts(l) { // where each monster begins: a name with its type line, or its AC, under it. One without a name begins at its type line
  const at = [], numbers = i => { for (let n = 0; n < 4 && ++i < l.length;) { if (!l[i].trim() || rule(l[i])) continue; n++; if (['ac', 'hp'].includes(key(l[i])?.[0]) && /\d/.test(l[i])) return true; } return false; }; let last = -1;
  for (let i = 0; i < l.length; i++) {
    if (!l[i].trim() || rule(l[i])) continue; const n = next(l, i), before = last, fresh = last < 0 || heading(l[i]) || rule(l.slice(last + 1, i).find(x => rule(x)) || '') || label(l[i]); last = i;
    if (typed(l[i])) { if (!(before >= 0 && at.at(-1)?.i === before) && numbers(i)) at.push({ i, nameless: true }); continue; }
    if (n === undefined || section(l[i]) || l[i].length > 90) continue;
    if (typed(n) && (heading(l[i]) || numbers(i)) && (heading(l[i]) || label(l[i]) || !/[.!?,;:]$/.test(l[i].trim())) || fresh && !entry(l[i]) && (!key(l[i]) || heading(l[i])) && ['ac', 'hp'].includes(key(n)?.[0]) && /\d/.test(n)) at.push({ i });
  }
  return at;
}
function one(l, nameless) {
  const d = start(), left = d.left = [], rest = d.rest = [], long = l.map(x => bare(x).length).filter(x => x > 25).sort((a, b) => a - b), width = long[Math.floor(long.length * .85)] || 0; let raw = ''; let i = 0, sec = null, cur = null, was = null, gap = false, deaf = false, deep = 0;
  if (!nameless) { d.title = name(top(l[i++])); }
  const calm = n => /[A-Z]{4}/.test(n) && !/[a-z]/.test(n) ? n.toLowerCase().replace(/[^\s-]+/g, (w, at) => at && small.test(w) ? w : w[0].toUpperCase() + w.slice(1)) : n, open = (k, n, t) => { (d[k] ??= []).push(cur = [calm(name(n)), plain(t).trim()]); };
  if (d.title) d.title = calm(d.title);
  for (; i < l.length; i++) {
    const full = width < 130 && raw.length + bare(l[i]).split(/\s/)[0].length >= width * .75; raw = bare(l[i]); // the line before ran to about the edge of its column, so this one carries on from it
    const s = plain(l[i]).trimEnd(); if (sec && !/\.\s*$/.test(s) && LISTS.test(name(top(s)))) { sec = 'tr'; cur = was = null; deaf = gap = false; open('tr', top(s), ''); continue; }
    if (!s.trim() || rule(s)) { if (!s.trim()) gap = true; continue; }
    const h = section(s); if (h) { sec = h; deep = heading(s)?.[1].length || 0; cur = was = null; deaf = false; continue; }
    const head = heading(s); if (head && (sec || !(key(s) || typed(s) || scored(top(s))))) { if (sec && head[1].length > Math.max(2, deep)) open(sec, head[2], ''); else { deaf = true; rest.push(bare(head[2])); } gap = false; continue; }
    const from = sec && !deaf && bare(s).match(/^source:\s*(\S.*)$/i); if (from) { d.source = from[1]; gap = true; continue; }
    const z = sec && bare(s).match(LAST); if (z && (d.cr == null || z[2])) { // the last line of the block. What follows belongs to the page
      if (z[1]) field(d, 'cr', z[1]); else d.ro = cap(z[2]); const x = bare(next(l, i) || '').match(/^([\d,]+)\s*XP$/i); if (x) field(d, 'xp', x[1]);
      if (!l.slice(i + 1).some(y => !['tr', null].includes(section(y)))) break; deaf = true; continue;
    }
    if (deaf) { rest.push(bare(s)); continue; }
    if (!sec) {
      const x = top(s), ty = !d.sz && !d.t && typed(x); if (ty) { d.sz = cap(ty[0]); kind(d, ty[1]); continue; }
      if (scored(x)) { const from = i; while (i + 1 < l.length && (!l[i + 1].trim() || rule(l[i + 1]) || scored(top(l[i + 1])))) i++; const r = scores(l.slice(from, i + 1).filter(y => !rule(y)).map(top)); d.ab = { ...d.ab, ...r.ab }; if (Object.keys(r.sv).length) d.sv = { ...d.sv, ...r.sv }; was = null; continue; }
      const k = key(x), e = entry(x); if (k && !(k[0] === 'la' && was?.[0] === 'la' && /^[a-z]/.test(x)) && (!e || FIXED.includes(k[0]) || !name(e[0]).includes(' '))) {
        // several on one line, as the app itself shows them
        const more = ['ac', 'hp', 'cr'].includes(k[0]) ? bare(x).split(/\s+(?=(?:hp|hit points|initiative|speed|proficiency bonus)\b)/i) : [bare(x)]; for (const m of more) { const y = key(m); if (y) { field(d, ...y); was = y; } } gap = false; continue;
      }
      if (was && !e && !gap && (!['ac', 'hp', 'cr', 'in', 'pb', 'ig', 'source'].includes(was[0]) || was[0] === 'hp' && /\([^)]*$/.test(was[1]))) { // a long line that was broken in two
        const v = was[1] + ' ' + bare(x); if (was[0] === 'im') delete d.di, delete d.ci; if (['sv', 'ge'].includes(was[0])) d.tr = d.tr.filter(y => !['Saving throws', 'Gear'].includes(y[0])); field(d, was[0], v); was = [was[0], v]; continue;
      }
      const own = !e && (bare(x).match(/^([A-Z][a-z]+) (\d+ \(\d+d\d+[^)]*\))$/) || x.match(/^\*\*([A-Z][\w ]{1,24})\*\*:?\s+(.+)$/)); if (own) { d.tr.push([own[1], bare(own[2])]); was = null; gap = false; continue; } // "Souls 5 (2d4)"
      if (!e) { left.push(bare(x)); continue; } sec = 'tr'; open(sec, ...e); gap = false; continue;
    }
    const prev = cur?.[1].split('\n').at(-1).trim(), done = !cur || gap || !prev || /[.!?:)”"’*_|]$/.test(prev), e = entry(s, done);
    if (done && /^\s*\d{1,3}\s*$/.test(s)) continue; // a page number
    if (e) open(sec, ...e);
    else if (done && label(s) && !/^\s*(?:[-+*|]\s|\*\*|__)/.test(s)) { if (/^[*_\s]*(?:melee|ranged)\b.*attack|^[*_\s]*\w+ saving throw:/i.test(next(l, i) || '')) open(sec, s, ''); else { deaf = true; rest.push(bare(s)); } }
    else if (!cur) open(sec, sec === 'l' ? 'Legendary action uses' : { tr: 'About', a: 'Actions', b: 'Bonus actions', r: 'Reactions', my: 'Mythic actions', lr: 'Lair actions', re: 'Regional effects', vl: 'Villain actions' }[sec], s.trim());
    else if (!gap && /[^*\s]\*\*$/.test(cur[1]) && /^\*\*[a-z]/.test(s)) cur[1] = cur[1].slice(0, -2) + ' ' + s.slice(2);
    else if (!gap && /[^*\s]\*$/.test(cur[1]) && /^\*[^*\s]/.test(s)) cur[1] = cur[1].slice(0, -1) + ' ' + s.slice(1); // slanted words that run over two lines
    else cur[1] = !cur[1] ? s.trim() : cur[1] + (gap ? '\n\n' : done && !full && !(/[:)]\**$/.test(prev) && /^[a-z+]/.test(s)) || /^\s*(?:[-*|]\s|•)/.test(s) || done && /^\s*(?:\*\*|__|(?:\+|\d+[.)])\s)/.test(s) || said(s) && !(full && /^\W*(?:hit|miss)\b/i.test(s)) ? '\n' : ' ') + s.trim();
    gap = false;
  }
  return finish(d);
}

// ---- Fantasy Statblocks, from Obsidian. Read line by line, since many notes would not pass a strict YAML reader
function unquote(v) { v = v.trim(); if (v.length > 1 && v[0] === '"' && v.at(-1) === '"') return v.slice(1, -1).replace(/\\(["\\n])/g, (_, c) => c === 'n' ? '\n' : c); if (v.length > 1 && v[0] === "'" && v.at(-1) === "'") return v.slice(1, -1).replace(/''/g, "'"); return v; }
function yaml(text) {
  const l = text.replace(/\t/g, '  ').split('\n'), out = {}, deep = s => s.match(/^ */)[0].length; let i = 0;
  const value = (v, at) => { // what follows a colon, with the lines that belong to it
    v = v.trim(); const more = [], b = v.match(/^([|>])[+-]?\d*$/), q = /^["']/.test(v) && !(v.length > 1 && v.at(-1) === v[0]) ? v[0] : '';
    while (i < l.length && (!l[i].trim() ? b || q : deep(l[i]) > at && (b || q || !/^\s*(?:- |-$|[a-z_]+:(?:\s|$))/.test(l[i])))) { more.push(l[i++].trim()); if (q && more.at(-1).endsWith(q)) break; }
    return b ? more.join(b[1] === '|' ? '\n' : ' ').trim() : unquote([v, ...more].join(' '));
  };
  while (i < l.length) {
    const m = l[i].match(/^"?([\w -]+?)"?\s*:(?:\s+(.*)|)$/); if (!m) { i++; continue; } i++; const k = m[1].trim().toLowerCase().replace(/ /g, '_');
    if (m[2]?.trim()) { const v = m[2].trim(), arr = v.match(/^\[(.*)\]$/); out[k] = arr ? arr[1].split(',').map(unquote) : value(v, 0); continue; }
    const items = []; let it = null; while (i < l.length && (!l[i].trim() || /^\s*#/.test(l[i]) || /^\s*-(?:\s|$)/.test(l[i]) || deep(l[i]) > 0)) {
      const at = deep(l[i]), dash = l[i].match(/^\s*-(?:\s+(.*)|)$/), s = dash ? dash[1] || '' : l[i].trim(); i++; if (!l[i - 1].trim() || /^#/.test(s)) continue;
      const fresh = dash && !(it && it.at < at); if (fresh) items.push(it = { at }); if (!it) items.push(it = { at });
      const p = s.match(fresh ? /^((?:"[^"]*"|'[^']*'|[^:]+)):(?:\s+(.*)|)$/ : /^([a-z_]+):(?:\s+(.*)|)$/); if (p) { const v = value(p[2] || '', at + (dash ? 1 : 0)); it[unquote(p[1])] = v; it.last = unquote(p[1]); } else if (s) { if (it.last) it[it.last] += '\n' + unquote(s); else it.text = [it.text, unquote(s)].filter(Boolean).join('\n'); }
    }
    out[k] = items;
  }
  return out;
}
const listed = v => Array.isArray(v) ? v : v ? [v] : [], pairs = v => listed(v).flatMap(x => typeof x === 'string' ? [['', x]] : [...Object.entries(x).filter(([k]) => !['at', 'last', 'text'].includes(k)), ...(x.text ? [['', x.text]] : [])]).filter(([, y]) => String(y).trim());
function fantasy(text, find) {
  const y = yaml(text), str = k => Array.isArray(y[k]) ? pairs(y[k]).map(([a, b]) => [a, b].filter(Boolean).join(' ')).join(', ') : plain(y[k] || '').trim(), base = str('monster') || str('creature') || str('extends'), d = start();
  const own = Object.keys(y).filter(k => !['monster', 'creature', 'extends', 'layout', 'image', 'name', 'statblock', 'source'].includes(k) && (str(k) || pairs(y[k]).length));
  if (base && !own.length) return { title: base, only: find?.(base) ? 'here' : 'gone', notes: [] };
  const from = base && find?.(base); if (from) { Object.assign(d, structuredClone(from), { notes: [], title: '' }); for (const [k] of BLOCKS) d[k] = (from[k] || []).map(([n, t]) => [n, t]); d.ab = Object.fromEntries(AB.map((a, i) => [a, from.ab[i]])); for (const k of ['i', 'n', 'hb', 'gm', 'xp', 'source']) delete d[k]; }
  d.title = name(str('name')) || (base ? from ? base + ' (copy)' : base : ''); if (base && !from) d.notes.push(`It builds on ${base}, which is not in the app, so only what this note changes was read.`);
  if (str('size')) d.sz = cap(str('size')); if (str('type')) { if (!str('alignment')) d.al = ''; else d.al = str('alignment'); kind(d, str('type')); if (str('subtype')) d.t += ` (${str('subtype')})`; } if (str('alignment')) d.al = str('alignment');
  field(d, 'ac', str('ac')); if (str('ac_class') || str('ac_desc')) d.an = [d.an, str('ac_class') || str('ac_desc')].filter(Boolean).join(', '); field(d, 'hp', str('hp')); field(d, 'hd', str('hit_dice')); field(d, 'sp', str('speed').replace(/,$/, '')); field(d, 'cr', str('cr')); field(d, 'source', str('source'));
  if (Array.isArray(y.stats)) { const n = y.stats.map(s => typeof s === 'string' ? s : s.text ?? '').map(s => String(s).trim()); d.ab = Object.fromEntries(AB.map((a, i) => [a, /^\d+$/.test(n[i]) ? +n[i] : null])); }
  const signed = l => l.map(([k, v]) => !k || /^desc$/i.test(k) ? String(v) : `${k} ${/^\d/.test(v) ? '+' : ''}${v}`).join(', ');
  field(d, 'sv', signed(pairs(y.saves))); field(d, 'sk', signed([...pairs(y.skillsaves), ...pairs(y.skills)]));
  for (const [k, f] of [['dv', 'damage_vulnerabilities'], ['dr', 'damage_resistances'], ['di', 'damage_immunities'], ['ci', 'condition_immunities'], ['se', 'senses'], ['la', 'languages'], ['ge', 'gear']]) field(d, k, str(f));
  if (pairs(y.spells).length) d.tr.push(['Spellcasting', pairs(y.spells).map(([k, v]) => k && k !== 'desc' && k !== 'name' ? `**${name(k)}:** ${plain(v)}` : plain(v)).join('\n')]);
  for (const [k, f, intro] of [['tr', 'traits'], ['a', 'actions'], ['b', 'bonus_actions'], ['r', 'reactions'], ['l', 'legendary_actions', 'Legendary action uses'], ['my', 'mythic_actions', 'Mythic actions'], ['lr', 'lair_actions', 'Lair actions'], ['re', 'regional_effects', 'Regional effects'], ['vl', 'villain_actions', 'Villain actions'], ['vl', 'oriented_actions']]) {
    const about = str(f + '_description') || str(f.replace(/s$/, '') + '_description') || str(f.replace(/_actions$/, '') + '_description'), add = x => (d[k] ??= []).push(x); if (about) add([intro || name(f.replace(/_/g, ' ')), about]);
    for (const x of listed(y[f])) { if (typeof x === 'string') { if (x) add([intro || cap(f.replace(/_/g, ' ')), plain(x)]); continue; } const n = name(x.name || ''), t = plain(x.desc ?? x.text ?? '').trim(); if (n || t) add([n || intro || cap(f.replace(/_/g, ' ')), t]); }
  }
  return finish(d, d.title);
}

// Text copied from a page often loses its line breaks. This puts them back where a stat block has them: before the name,
// each line of numbers, each heading and each ability
const KIND_IN = `(?:${SIZE}(?:(?:,? or |/|, )${SIZE})*)\\s+(?:(?:${KINDS})s?\\b|[a-z]+(?=,))(?:\\s+of\\s+${SIZE}\\s+\\w+)?(?:\\s*\\([^)]*\\))?(?:,\\s*[a-z][a-z ()%\\d-]{3,60}?)?`;
const CORE = new RegExp(`(?:(?:(CR\\s*[\\d/]+(?:\\s+${ROLE})*)\\s+)?(${KIND_IN})\\s+(?:([\\d,]+\\s*XP)\\s+)?)?((?:armou?r class|ac):?\\s*\\d+)(?=[^\\n]{0,120}?\\b(?:hit points|hp)\\b)`, 'gi');
const LINES = /\s+(?=(?:(?:Armou?r Class|AC|Hit Points|HP|Speed|Initiative|Challenge(?: Rating)?|CR|Proficiency Bonus):?\s*[+\d½¼⅛]|(?:STR|Str|Strength)\s+(?:\d|DEX\b|Dex\b|Dexterity\b)|(?:Saving Throws|Saves):?\s+(?:Str|Dex|Con|Int|Wis|Cha)|Skills:?\s+[A-Z]|(?:Damage|Condition) (?:Vulnerabilities|Resistances|Immunities)\b|(?:Vulnerable|Immune) to\s|Resists\s|(?:Vulnerabilities|Resistances|Immunities|Gear):?\s+[A-Z]|Senses:?\s|Languages:?\s|Source:\s))/g;
const PARTS = '(?:(?:Bonus|Legendary|Mythic|Lair|Villain)\\s+[Aa]ctions|BONUS ACTIONS|LEGENDARY ACTIONS|LAIR ACTIONS|Actions|ACTIONS|Reactions|REACTIONS|Traits|TRAITS|Regional [Ee]ffects)';
const ABILITY = /(?<=[.!?”"’)]\s+|^)((?:(?:(?:Villain )?Action|Round) \d: ?)?(?:[A-Z\d][\w'’/-]*)(?:\s+(?:[A-Z\d][\w'’/-]*|a|an|and|for|in|of|on|or|the|to|with|\([^)]{1,60}\))){0,7})\.\s+(?=[A-Z\d“"])/gm;
function unfold(text) {
  let t = text.replace(/[ \t]*\n[ \t]*/g, ' ').replace(/[ \t]{2,}/g, ' ').trim(); const cuts = [];
  for (const m of t.matchAll(CORE)) { // the name is the run of capitals in front of the type, back to the end of a sentence
    const pre = t.slice(Math.max(0, m.index - 90), m.index).trimEnd(), w = pre.split(/\s+/), n = []; while (w.length && n.length < 8) { const x = w.at(-1); if (/[.!?:;]$/.test(x) || !/^[A-Z\d(“"'‘]/.test(x) && !small.test(x)) break; n.unshift(w.pop()); } while (n.length && small.test(n[0])) n.shift();
    const from = m.index - (t.slice(0, m.index).length - pre.length - Math.max(0, m.index - 90)) - n.join(' ').length; cuts.push({ from: n.length ? from : m.index, name: n.join(' ').replace(/[\s(,]+$/, ''), type: m[2] || '', more: [m[1], m[3] && 'XP ' + m[3]], body: m.index + m[0].length - m[4].length });
  }
  const out = cuts.filter(c => c.name || c.type).map((c, i, l) => {
    let b = t.slice(c.body, l[i + 1]?.from); const end = b.search(new RegExp(`\\b(?:Challenge(?: Rating)?|CR):?\\s*[\\d½¼⅛]`)), cr = end < 0 ? null : b.slice(end).match(/^(?:Challenge(?: Rating)?|CR):?\s*[\d/½¼⅛]+(?:\s*\([^)]*\))?(?:\s*Proficiency Bonus:?\s*\+\d+)?/), pb = cr ? null : b.match(/Proficiency Bonus:?\s*\+\d+/), part = b.search(new RegExp(`\\s${PARTS}\\s+[A-Z]`)), at = cr ? end + cr[0].length : pb ? pb.index + pb[0].length : part < 0 ? b.length : part;
    const top = b.slice(0, at).replace(/\s+(?:Mod\s+Save\s*)+/gi, ' ').replace(LINES, '\n'), low = b.slice(at).trim().replace(new RegExp(`(?<=[.!?”"’)]\\s+|^)(${PARTS})\\s+(?=[A-Z\\d])|(?<=\\s)(${PARTS})\\s+(?=[A-Z][\\w'’ -]{1,40}(?:\\([^)]*\\))?\\.\\s)`, 'g'), (_, a, b) => `\n${a || b}\n`).replace(/\s((?:Mythic|Villain|Legendary|Lair|Bonus) Actions)\s+(?=[A-Z])/g, '\n$1\n').replace(/\s((?:Pact Magic|Powers|Psionics|Utility Spells|Spellcasting)) (?=At will:)/gi, '\n$1\n').replace(new RegExp(`\\s+(?=${TURN}[A-Z])`, 'g'), '\n').replace(ABILITY, (m, n) => titled(n.replace(/^[\w ]+\d: ?/, '')) && !SAYS.test(n) ? '\n' + m : m).replace(/\s+(?=(?:At Will|Cantrips?[^:.]{0,20}|\d+\/(?:Day|Rest|Long Rest|Short Rest)(?: Each)?|\d(?:st|nd|rd|th)[ -]level[^:.]{0,20}):)/gi, '\n');
    return [c.name, c.type, ...c.more, top, low].filter(Boolean).join('\n');
  });
  return out.map(x => x.split('\n').map(y => y.trim()).filter(Boolean));
}
const gone = d => d.notes.filter(n => /^No /.test(n)).length, blocks = d => BLOCKS.reduce((n, [k]) => n + (d[k]?.length || 0), 0);
const fused = d => BLOCKS.some(([k]) => (d[k] || []).some(([, t]) => /[.!?)] [A-Z][\w'’ ()–-]{1,50}\. (?:Melee|Ranged|[A-Z]\w+ Saving Throw)\b/.test(t)));
export function mend(t) { // what copying out of a PDF does to words and lines
  t = t.replace(/\\([!+.#*_()[\]~>|-])/g, '$1').replace(/^\s*\|\s*\|\s*\n\|\s*:?-+:?\s*\|\s*\n\|\s*\[\*\*Page \d+\*\*\]\([^)]*\)\s*\|\s*$/gm, ''); // Google Drive's way of writing a PDF as text
  t = t.replace(/ﬁ/g, 'fi').replace(/ﬂ/g, 'fl').replace(/ﬀ/g, 'ff').replace(/ﬃ/g, 'ffi').replace(/ﬄ/g, 'ffl').replace(/[\u00ad¬]\s*\n\s*|\u00ad/g, '');
  t = t.replace(/([A-Za-z]+)-[ \t]*\n\s*([a-z]+)/g, (m, a, b) => /^(?:non|half|one|two|three|four|five|six|eight|ten|self|well|long|short|high|low|once|semi|multi|ever|ill)$/i.test(a) || /^(?:foot|mile|level|inch|sided|like|headed|and|or)$/.test(b) ? `${a}-${b}` : a + b);
  t = t.replace(new RegExp(`^([*_\\s]*${SIZE}\\b[^\\n.]{2,60},)[*_]*\\s*\\n\\s*[*_]*(?=(?:typically|usually|any|lawful|neutral|chaotic|unaligned)\\b)`, 'gim'), '$1 '); // a type line too long for its column
  t = t.replace(/^(\*\*\*[^*\n]*[^*\n.!?:])\*\*\*\s*\n\s*\*\*\*(?=[^*\n]+\*\*)/gm, '$1 '); // and a name
  t = t.replace(/^([A-Z][^\n.(]{0,50}\((?:Recharges?|Costs|\d+\/)[^)\n]*)\n\s*(?=[^)\n]{1,40}\)\.)/gm, '$1 ');
  const l = t.split('\n'), full = l.filter(x => x.trim()); // a blank line after every line says nothing
  return full.length > 7 && l.filter((x, i) => x.trim() && l[i + 1]?.trim()).length < full.length / 50 && full.some((x, i) => i && /^\s*[a-z(]/.test(x) && !/[.!?:]\s*$/.test(full[i - 1])) ? full.join('\n') : t;
}
function beside(l) { // "Name  CR 8 Minion" over "Medium construct, any alignment  485 XP" becomes one thing on each line
  const cell = s => s.replace(/^\s*\|/, '').replace(/\|\s*$/, '').replace(/\*{2,}|<[^>]+>/g, '').replace(/^\s*\|?\s*#+\s*/, '').trim(), bar = s => !s || /^[\s|:_*-]+$/.test(s), out = [...l], used = i => { out[i] = ''; };
  for (let i = 0; i < l.length; i++) {
    const t = cell(l[i]), x = t.match(WORTH), ty = (x?.[1] || t).replace(/[\s|]+$/, ''); if (!typed(ty) || !x && !/\bCR\b|^[\s*|]*(?:Companion|Retainer)[\s*|]*$/m.test(l.slice(Math.max(0, i - 4), i + 3).join('\n'))) continue;
    let cr = '', xp = x?.[2] || '', who = -1, k = i; const take = s => { if (/^(?:companion|retainer)$/i.test(s)) { cr ||= '0 ' + cap(s); xp ||= '0'; return true; } const c = s.match(RATED), w = s.match(WORTH); if (c && !c[1]) { cr ||= c[2] + c[3].replace(/\|/g, ' '); return true; } if (w && (!w[1] || RATED.test(w[1]) && !w[1].match(RATED)[1])) { xp ||= w[2]; if (w[1]) take(w[1]); return true; } return false; };
    for (let n = 0; n < 4 && --k >= 0;) { const c = cell(l[k]); if (bar(c)) { used(k); continue; } n++; if (take(c)) { used(k); continue; } if (who >= 0) break; who = k; const m = c.match(RATED); if (m?.[1]) cr ||= m[2] + m[3].replace(/\|/g, ' '); out[k] = m?.[1] ? m[1].replace(/[\s|]+$/, '') : c; if (!m?.[1] && !heading(l[k])) { const b = l.slice(0, k).findLastIndex(y => y.trim()), c2 = b >= 0 && cell(l[b]).match(RATED); if (!cr && c2 && !c2[1] && c2[3]) { take(cell(l[b])); used(b); } } break; }
    for (k = i + 1; k < l.length && k < i + 4; k++) { const c = cell(l[k]); if (bar(c)) continue; if (new RegExp(`^CR\\b.*${ROLE}|^[\\d,]+\\s*XP$|^(?:companion|retainer)$`, 'i').test(c) && take(c)) used(k); else break; }
    if (cr || xp) out[i] = [ty, cr && 'CR ' + cr, xp && 'XP ' + xp].filter(Boolean).join('\n');
  }
  return out.join('\n').split('\n');
}
function pages(t) {
  const l = beside(t.split('\n').map(quoted).map(x => /^\s*(?:```|~~~)/.test(x) ? '' : x)), at = starts(l), as = at.map((a, i) => one(l.slice(a.i, at[i + 1]?.i), a.nameless)); if (as.length && !as.some(d => gone(d) || fused(d))) return as;
  const flat = unfold(l.join('\n')).map(x => one(x, !!typed(x[0]))), sum = (x, f) => x.reduce((n, d) => n + f(d), 0);
  if (!flat.length || flat.length < as.length || as.length && flat.length === as.length && (sum(flat, gone) > sum(as, gone) || sum(flat, gone) === sum(as, gone) && sum(flat, blocks) <= sum(as, blocks))) return as;
  for (const d of flat) d.notes.push('The line breaks were lost in copying, so check where its abilities start and end.'); return flat;
}

// Everything in one text. `find` looks a built-in or homebrew monster up by name, for notes that only point at one.
export function read(text, find, file = '') {
  const t = String(text ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'), out = [], add = d => { if (!d.title && file) { d.title = file; d.notes = d.notes.filter(n => n !== 'It has no name.'); } out.push(d); };
  const fences = [...t.matchAll(/^[ \t>]*(`{3,}|~{3,})[ \t]*statblock[^\n]*\n([\s\S]*?)(?:\n[ \t>]*\1|$(?![\s\S]))/gim)].map(m => m[2].split('\n').map(quoted).join('\n')), front = t.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  const filled = y => /^(?:name|monster|creature|extends)[ \t]*:[ \t]*\S/m.test(y) || /^stats[ \t]*:[ \t]*\[\s*\d/m.test(y);
  if (fences.length) for (const y of fences) { if (filled(y)) add(fantasy(y, find)); }
  else if (front && /^statblock\s*:/m.test(front[1]) && filled(front[1])) add(fantasy(front[1], find));
  else if (/^stats\s*:/m.test(t) && /^name\s*:/m.test(t)) for (const y of t.split(/^---\s*$/m)) { if (filled(y)) add(fantasy(y, find)); }
  else pages(mend(front ? t.slice(front[0].length) : t)).forEach(add);
  if (!out.length && /\bstamina\b/i.test(t) && /\bfree strike\b|\bEV\b/i.test(t) && /\bmight\b/i.test(t) && /\bpresence\b/i.test(t)) out.push({ title: 'Draw Steel monster', only: 'steel', notes: [] });
  return out;
}

// A monster in the shape of the rules, written out in the app's format
export function toText(m) {
  const sg = n => n < 0 ? '-' + -n : '+' + n, ln = (t, v) => v ? `${t} ${v}\n` : '', blk = (t, l) => l?.length ? `\n## ${t}\n${l.map(([n, d]) => `**${n}.** ${d}`).join('\n\n')}\n` : '';
  return `# ${m.n}\n${m.sz || 'Medium'} ${m.t || 'creature'}, ${m.al || 'unaligned'}\nAC ${m.ac}${m.an ? ` (${m.an})` : ''}\nHP ${m.hp}${m.hd ? ` (${m.hd})` : ''}\n${ln('Speed', m.sp)}${AB.map((a, i) => `${a.toUpperCase()} ${m.ab[i]}`).join('  ')}\n${ln('Saves', AB.filter(a => m.sv?.[a] != null).map(a => `${cap(a)} ${sg(m.sv[a])}`).join(', '))}${ln('Skills', m.sk)}${ln('Vulnerable to', m.dv)}${ln('Resists', m.dr)}${ln('Immune to damage', m.di)}${ln('Immune to conditions', m.ci)}${ln('Senses', m.se)}${ln('Languages', m.la)}${ln('Source:', m.source)}CR ${crText(m.cr)}${m.ro ? ' ' + m.ro : ''}${m.xp !== (XP[m.cr] || 0) ? ` (${m.xp} XP)` : ''}\n${BLOCKS.map(([k, t]) => blk(t, m[k])).join('')}`;
}
