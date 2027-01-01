// Homebrew: the monsters, spells, magic items and conditions people write themselves. Each is a document of
// kind `brew`, shared by every campaign, that is turned into the same shape as the built-in rules.
import { AB, XP } from './rules.js';
export const ONE = { monsters: 'monster', spells: 'spell', items: 'magic item', conditions: 'condition' };
export const SIZES = ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan'];
export const SCHOOLS = ['Abjuration', 'Conjuration', 'Divination', 'Enchantment', 'Evocation', 'Illusion', 'Necromancy', 'Transmutation'];
export const CASTERS = ['Bard', 'Cleric', 'Druid', 'Paladin', 'Ranger', 'Sorcerer', 'Warlock', 'Wizard'];
export const RARITIES = ['Common', 'Uncommon', 'Rare', 'Very Rare', 'Legendary', 'Artifact', 'Rarity Varies'];
export const BLOCKS = [['tr', 'Traits', 'trait'], ['a', 'Actions', 'action'], ['b', 'Bonus actions', 'bonus action'], ['r', 'Reactions', 'reaction'], ['l', 'Legendary actions', 'legendary action'], ['my', 'Mythic actions', 'mythic action'], ['lr', 'Lair actions', 'lair action'], ['vl', 'Villain actions', 'villain action']];
const TEXT = ['sz', 't', 'al', 'an', 'ro', 'hd', 'sp', 'sk', 'dv', 'dr', 'di', 'ci', 'se', 'la'];
const num = (v, d = 0) => v === '' || v == null || !isFinite(v) ? d : +v, str = v => v == null ? '' : String(v);

export const blank = tab => ({ monsters: { sz: 'Medium', cr: '1', ac: 12, sp: '30 ft.', ab: Object.fromEntries(AB.map(a => [a, 10])), gm: true }, spells: { lv: '1', sc: 'Evocation', cl: [], ct: 'Action', rg: '60 feet', co: 'V, S', du: 'Instantaneous' }, items: { r: 'Uncommon' }, conditions: {} })[tab];
// "6d8 + 12" is 39 hit points on average
export function average(hd) {
  const s = str(hd).replace(/\s/g, '').replace(/−/g, '-'); if (!/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/i.test(s)) return null;
  return Math.max(1, Math.floor(s.match(/[+-]?[^+-]+/g).reduce((n, p) => { const k = p[0] === '-' ? -1 : 1, [a, b] = p.replace(/^[+-]/, '').toLowerCase().split('d'); return n + k * (b ? (+a || 1) * (+b + 1) / 2 : +a); }, 0)));
}
export function toRule(d) {
  const o = { i: 'hb-' + d.id, hb: d.id, gm: !!d.gm, n: str(d.title).trim() || `Unnamed ${ONE[d.tab]}` };
  if (str(d.source).trim()) o.source = str(d.source).trim(); // the book or place it is from
  if (d.tab === 'spells') return { ...o, lv: num(d.lv), sc: str(d.sc), cl: Array.isArray(d.cl) ? d.cl.map(str) : [], ct: str(d.ct), ri: !!d.ri, rg: str(d.rg), co: str(d.co), du: str(d.du), cn: !!d.cn, d: str(d.d), h: str(d.h) };
  if (d.tab === 'items') return { ...o, r: str(d.r), at: !!d.at, d: [d.ty && `*${str(d.ty).trim()}*`, str(d.d)].filter(Boolean).join('\n\n') };
  if (d.tab === 'conditions') return { ...o, d: str(d.d) };
  const cr = num(d.cr), m = { ...o, ac: num(d.ac, 10), hp: num(d.hp, null) ?? average(d.hd) ?? 1, cr, xp: num(d.xp, null) ?? XP[cr] ?? 0, ab: AB.map(a => num(d.ab?.[a], 10)), sv: {} };
  for (const k of TEXT) m[k] = str(d[k]);
  for (const a of AB) if (num(d.sv?.[a], null) !== null) m.sv[a] = +d.sv[a];
  for (const [k] of BLOCKS) { const l = (Array.isArray(d[k]) ? d[k] : []).filter(x => x.n || x.d).map(x => [str(x.n) || 'Unnamed', str(x.d)]); if (l.length) m[k] = l; }
  return m;
}
// a stat block read from text, as fields of a homebrew monster
export const fromStat = (d, id) => ({ title: d.title, source: str(d.source), ...Object.fromEntries(TEXT.map(k => [k, str(d[k])])), ac: d.ac, hp: d.hp, cr: d.cr, xp: d.xp ?? '', ab: { ...d.ab }, sv: { ...d.sv }, ...Object.fromEntries(BLOCKS.map(([k]) => [k, (d[k] || []).map(([n, t]) => ({ id: id(), n, d: t }))])) });
export function fromRule(tab, r, id) { // starts a homebrew copy of something in the rules
  const title = r.n + ' (copy)';
  if (tab === 'spells') return { title, lv: String(r.lv), sc: r.sc, cl: [...r.cl], ct: r.ct, ri: r.ri ? '1' : '', rg: r.rg, co: r.co, du: r.du, cn: r.cn ? '1' : '', d: r.d, h: r.h || '' };
  if (tab === 'items') { const k = r.d.match(/^((?:Armor|Weapon|Wondrous Item|Potion|Ring|Rod|Staff|Wand|Scroll)\b[^\n]*)\n/); return { title, ty: k ? k[1].trim() : '', r: r.r, at: r.at ? '1' : '', d: k ? r.d.slice(k[0].length).trim() : r.d }; }
  if (tab === 'conditions') return { title, d: r.d };
  return { title, gm: true, cr: String(r.cr), xp: r.xp === (XP[r.cr] || 0) ? '' : r.xp, ac: r.ac, hp: r.hp, ab: Object.fromEntries(AB.map((a, i) => [a, r.ab[i]])), sv: { ...r.sv }, ...Object.fromEntries(TEXT.map(k => [k, r[k] || ''])), ...Object.fromEntries(BLOCKS.map(([k]) => [k, (r[k] || []).map(([n, d]) => ({ id: id(), n, d }))])) };
}
