// Random tables. A table is a document of kind `table`: { title, rows, dice }, where rows is plain text with one result
// on each line. Lines may carry their own numbers, as they do in books ("1-3. Wolves"), and a line without one takes the
// next number. `dice` is only filled in when the person chose dice. All of it is the GM's own: player view and the
// players' website never show a table.
import { LINK } from './md.js';
import { roll, d as die } from './dice.js';

const NUM = '(\\d{1,4})(?:\\s*[-–—]\\s*(\\d{1,4}))?', SURE = new RegExp(`^${NUM}(?:\\s*[.):|](?=\\s|$)|\\s+[-–—](?=\\s)|\\t)\\s*(.*)$`), BARE = new RegExp(`^${NUM}\\s+(\\S.*)$`), DIE = /^(\d{0,3}d\d{1,4}(?:[+\-−]\d+)?)\b[\s:|.]*/i;
const no = s => /^0+$/.test(s) && s.length > 1 ? 10 ** s.length : +s; // 00 on percentile dice is 100
const clean = s => String(s || '').toLowerCase().replace(/\s/g, '').replace(/[−–]/g, '-');
export function reach(x) { // the lowest and highest total of dice, or null if they cannot be rolled
  const s = clean(x); if (!/d/.test(s) || !roll(s)) return null; let lo = 0, hi = 0;
  for (const m of s.matchAll(/([+-]?)(?:(\d*)d(\d+)(?:k[hl](\d+))?|(\d+))/g)) { const n = m[5] ? 1 : Math.min(+m[4] || 1e9, +m[2] || 1), a = m[5] ? +m[5] : n, b = m[5] ? +m[5] : n * m[3]; if (m[1] === '-') { lo -= b; hi -= a; } else { lo += a; hi += b; } }
  return [lo, hi];
}
const cells = l => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|(?![^[\]]*\]\])/).map(c => c.replace(/\\\|/g, '|').trim());

// { rows: [{ a, b, t }], dice, lo, hi, notes }. dice is null when every number from lo to hi is as likely as the next
export function parse(src, chosen) {
  let L = String(src ?? '').replace(/\r/g, '').split('\n').filter(l => l.trim()), dice = clean(chosen), bad = false; const notes = [];
  if (dice && !reach(dice)) { bad = true; dice = ''; }
  const head = s => { const m = s?.match(DIE); if (m && !dice && reach(m[1])) dice = clean(m[1]); };
  const line = L.findIndex(l => /\|/.test(l) && /-/.test(l) && /^[\s|:-]+$/.test(l)); if (line > 0) { head(cells(L[line - 1])[0]); L = L.filter((_, i) => i !== line && i !== line - 1); } // a table pasted from notes, with its heading
  L = L.map(l => /^\s*\|/.test(l) ? (c => c.length > 1 && /^\d{1,4}(\s*[-–—]\s*\d{1,4})?$/.test(c[0]) ? `${c[0]}. ${c.slice(1).filter(Boolean).join(', ')}` : c.filter(Boolean).join(', '))(cells(l)) : l.trim().replace(/^[-*+•]\s+/, '')).filter(Boolean);
  if (DIE.test(L[0]) && (SURE.test(L[1]) || BARE.test(L[1]))) head(L.shift()); // "d20 Rumor" over a numbered list
  // "1 A ship sank" is only a number when the whole list counts on that way. Otherwise "3 wolves" are three wolves
  let next = null; const counts = L.length > 1 && L.every(l => { const m = l.match(BARE), a = m && no(m[1]), ok = m && !SURE.test(l) && (next === null || a === next); next = ok ? no(m[2] ?? m[1]) + 1 : NaN; return ok; });
  const span = dice ? reach(dice) : null, rows = []; let at = span ? span[0] : 1;
  for (const l of L) { const m = l.match(SURE) || (counts && l.match(BARE)); let a = at, b = at, t = l; if (m) { a = no(m[1]); b = m[2] === undefined ? a : no(m[2]); if (b < a) [a, b] = [b, a]; t = m[3].trim(); } rows.push({ a, b, t }); at = b + 1; }
  let lo = span ? span[0] : Math.min(...rows.map(r => r.a)), hi = span ? span[1] : Math.max(...rows.map(r => r.b)); if (!rows.length) lo = hi = 0;
  if (!span && rows.length && lo > 1 && [4, 6, 8, 10, 12, 20].includes(hi / lo)) dice = `${lo}d${hi / lo}`; else if (!span && rows.length && lo > 1 && !chosen) lo = 1;
  if (bad) notes.push(`“${String(chosen).trim()}” cannot be rolled. Write dice like 2d6, or leave it empty.`);
  const say = l => { const out = []; for (const n of l) { const z = out.at(-1); if (z && z[1] === n - 1) z[1] = n; else out.push([n, n]); } return out.slice(0, 4).map(([a, b]) => a === b ? a : `${a} to ${b}`).join(', ') + (out.length > 4 ? ' and more' : ''); }, free = [], twice = [];
  if (rows.length && hi - lo < 10000) for (let n = lo; n <= hi; n++) { const k = rows.filter(r => r.a <= n && n <= r.b).length; if (!k) free.push(n); if (k > 1) twice.push(n); }
  const past = rows.filter(r => r.b < lo || r.a > hi).length;
  if (free.length) notes.push(`Nothing is written for ${say(free)}.`); if (twice.length) notes.push(`More than one line has ${say(twice)}. The first one counts.`);
  if (past) notes.push(`${past === 1 ? 'One line' : `${past} lines`} can never come up on ${dice}.`);
  return { rows, dice: dice || null, lo, hi, notes };
}
export const diceOf = p => p.dice || (p.lo === 1 ? `d${p.hi}` : `${p.lo} to ${p.hi}`);
export const numbers = r => r.a === r.b ? String(r.a) : `${r.a}–${r.b}`;

// One roll. Dice written in a result are rolled as well, and the name of another table in [[ ]] is replaced by a roll on
// that one. look(name, renamed) finds a table. Returns { n, text, how }, with other links left as they are
const INNER = new RegExp(`\`[^\`]*\`|${LINK.source}|\\b(\\d{0,3}d\\d{1,4}(?:\\s?[+\\-−–]\\s?\\d+\\b)?)(?:\\s?[x×*]\\s?(\\d[\\d,]*)\\b)?(?![\\w])`, 'gi');
export function draw(t, look = () => null, left = { n: 40 }, deep = 0) {
  const p = parse(t.rows, t.dice); if (!p.rows.length) return null; left.n--;
  const r = p.dice ? roll(p.dice) : null, n = r ? r.total : p.lo + die(p.hi - p.lo + 1) - 1, row = p.rows.find(x => x.a <= n && n <= x.b), how = [`${deep ? `${t.title || 'Untitled'}, ` : ''}${diceOf(p)}: ${n}`];
  const text = (row?.t || '').replace(INNER, (m, name, as, x, by) => {
    if (x) { const k = roll(x); if (!k) return m; const v = k.total * (by ? +by.replace(/,/g, '') : 1); how.push(`${m.trim()}: ${v.toLocaleString('en')}`); return v.toLocaleString('en'); }
    const o = name && deep < 6 && left.n > 0 && look(name.trim(), !!as); if (!o) return m; const y = draw(o, look, left, deep + 1); if (!y) return m; how.push(...y.how); return y.text;
  });
  return { n, text, how };
}

// Several rolls on the same table at once. One roll is as above; more come as { all: [each of them], text }, with text as a list
export function drawMany(t, times, look) {
  const all = Array.from({ length: times }, () => draw(t, look)); if (times < 2 || !all[0]) return all[0];
  return { all, text: all.filter(r => r.text).map(r => '- ' + r.text).join('\n') };
}
export const TIMES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20];

// Tables to start from
export const STARTERS = [
  ['Names', 'People met without warning', 'Alda Fenwick\nBrannoc Tull\nCessaly Marsh\nDorrin Oake\nEdda Quill\nFarrow Kest\nGwenna Stroud\nHale Ironmonger\nIsolde Wren\nJorah Pike\nKestra Vane\nLudo Ambry\nMaren Holt\nNils Sedge\nOswin Thatcher\nPetra Lorn\nRook Hallow\nSunniva Dale\nTobin Carrow\nYsolt Brand'],
  ['Inns and taverns', 'Signs over the door', 'The Crooked Lantern\nThe Salted Hen\nThe Three Widows\nThe Drowsy Ox\nThe Last Candle\nThe Blind Ferryman\nThe Copper Kettle\nThe Hanged Hare\nThe Miller’s Debt\nThe Fox and Bell\nThe Quiet Goose\nThe Broken Oar'],
  ['Pocket loot', 'What someone was carrying', '2d6 copper pieces and a button\n3d6 silver pieces in a knotted sock\n1d4 x 10 gold pieces, sewn into a hem\nA key with a number scratched on it\nA love letter, unsigned\nHalf of a torn map\nA vial of lamp oil and a flint\nA carved bone whistle that makes no sound\nA list of names, 1d4 of them crossed out\nA silver ring worth 25 gp\nA pawn ticket for a sword\nA stone that is always warm'],
  ['Rumors', 'Overheard at the next table', 'The well on the north road tastes of iron again\nSomeone is paying double for live ravens\nThe old lord was buried without his hand\nA ship came in last night with nobody aboard\nThe toll keeper has not aged in twenty years\nThere are lights in the quarry, and the quarry is shut\nThe new priest never goes into the crypt\nA child drew the same door on every wall in the village'],
  ['On the road', 'Uses 2d6, so the middle comes up most', '2. A traveler who knows their names already\n3. A grave by the road, freshly dug and empty\n4. 1d4 + 1 bandits asking for a toll\n5. A cart with a broken wheel and a nervous driver\n6. Heavy rain, and one dry barn\n7. Nothing but birdsong\n8. A peddler with 1d6 things worth buying\n9. 2d4 wolves, keeping their distance\n10. Smoke from a farm, an hour away\n11. A wounded messenger with a sealed letter\n12. Something very large, flying low', '2d6'],
];
