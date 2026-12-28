// Turns a shared D&D Beyond character into the fields of a character sheet here.
// D&D Beyond has no documented public API: this reads the same JSON its own sheet uses, so every field may be missing.
import { AB, ABN, SKILLS, mod, pb, slotsFor } from './rules.js';

const arr = x => Array.isArray(x) ? x : [], num = x => Number.isFinite(+x) ? +x : 0, low = s => String(s || '').toLowerCase(), sgn = n => (n < 0 ? '-' : '+') + Math.abs(n);
const slug = s => low(s).replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const FULL = { bard: 1, cleric: 1, druid: 1, sorcerer: 1, wizard: 1 }, HALF = { paladin: 1, ranger: 1, artificer: 1 };
const SKILL_ID = { 2: 'Athletics', 3: 'Acrobatics', 4: 'Sleight of Hand', 5: 'Stealth', 6: 'Arcana', 7: 'History', 8: 'Investigation', 9: 'Nature', 10: 'Religion', 11: 'Animal Handling', 12: 'Insight', 13: 'Medicine', 14: 'Perception', 15: 'Survival', 16: 'Deception', 17: 'Intimidation', 18: 'Performance', 19: 'Persuasion' };

// The character number from a link such as https://www.dndbeyond.com/characters/12345678, or a bare number
export const ddbId = s => String(s || '').trim().match(/^(?:https?:\/\/)?(?:www\.)?dndbeyond\.com\/(?:profile\/[^/\s]+\/)?characters\/(\d{1,12})(?![\w])/i)?.[1] || String(s || '').trim().match(/^\d{4,12}$/)?.[0] || null;

export function fromDdb(c) {
  const classes = arr(c.classes).filter(x => x?.definition), level = classes.reduce((n, x) => n + num(x.level), 0) || 1, p = pb(level), inv = arr(c.inventory).filter(x => x?.definition);
  const worn = i => i.equipped && (!i.definition.canAttune || i.isAttuned), owns = (cl, id) => id != null && [...arr(cl.classFeatures), ...arr(cl.subclassDefinition?.classFeatures)].some(f => (f.definition || f).id === id);
  // 2024 backgrounds carry the ability increases, yet an older species still lists its own
  const bgUps = `${low(c.background?.definition?.name)} ability score improvements`, noRace = arr(c.feats).some(f => ['ability score improvements', bgUps].includes(low(f.definition?.name).trim()));
  const mods = Object.entries(c.modifiers || {}).flatMap(([src, l]) => arr(l).map(m => ({ ...m, src }))).filter(m => {
    if (m.src === 'race' && noRace && m.type === 'bonus' && /-score$/.test(m.subType)) return false; // isGranted false only means the player picked it
    if (m.src === 'item') { const from = inv.filter(i => i.definition.id != null && i.definition.id === m.componentId); if (from.length && !from.some(worn)) return false; }
    if (m.src === 'class' && m.availableToMulticlass === false) { const cl = classes.find(x => owns(x, m.componentId)); if (cl && cl.isStartingClass === false) return false; }
    // the paladin's aura is a switch on the sheet here, since it depends on who is standing near
    if (m.type === 'bonus' && /saving-throws$/.test(m.subType) && m.src === 'class' && (m.statId === 6 || classes.some(x => [...arr(x.classFeatures), ...arr(x.subclassDefinition?.classFeatures)].some(f => (f.definition || f).id === m.componentId && m.componentId != null && /aura of protection/i.test((f.definition || f).name))))) return false;
    return true;
  });
  const custom = arr(c.characterValues).filter(v => v && v.value != null), cv = (types, id) => custom.filter(v => types.includes(v.typeId) && (id === undefined || String(v.valueId) === String(id)));

  // ability scores
  const ab = {}, stat = (l, i) => arr(l).find(s => s.id === i)?.value;
  AB.forEach((a, i) => {
    const sub = low(ABN[a]) + '-score', plus = mods.filter(m => m.type === 'bonus' && m.subType === sub).reduce((n, m) => n + num(m.fixedValue ?? m.value), 0), cap = 20 + mods.filter(m => m.type === 'bonus' && m.subType === 'ability-score-maximum' && m.statId === i + 1).reduce((n, m) => n + num(m.fixedValue ?? m.value), 0), set = Math.max(0, ...mods.filter(m => m.type === 'set' && m.subType === sub).map(m => num(m.fixedValue ?? m.value)));
    ab[a] = stat(c.overrideStats, i + 1) ?? Math.max(Math.min(cap, num(stat(c.stats, i + 1) ?? 10) + num(stat(c.bonusStats, i + 1)) + plus), set);
  });
  const m = Object.fromEntries(AB.map(a => [a, mod(ab[a])])), byId = id => m[AB[id - 1]] || 0;
  const val = x => num(x.fixedValue ?? x.value) + (x.statId ? byId(x.statId) : 0) + (arr(x.bonusTypes).includes(1) ? p : 0);
  const sum = (...subs) => mods.filter(x => x.type === 'bonus' && !x.restriction && subs.includes(x.subType)).reduce((n, x) => n + val(x), 0);
  const has = (type, sub) => mods.some(x => x.type === type && low(x.subType) === sub);

  // saves and skills: training, plus any flat bonus on top
  const saves = {}, saveB = {}, skills = {}, skillB = {};
  AB.forEach(a => { const n = low(ABN[a]) + '-saving-throws'; if (has('proficiency', n)) saves[a] = 1; const b = sum('saving-throws', n); if (b) saveB[a] = b; });
  for (const [n, a] of Object.entries(SKILLS)) {
    const s = slug(n), id = Object.keys(SKILL_ID).find(k => SKILL_ID[k] === n), own = cv([26], id)[0], checks = x => has(x, 'ability-checks') || has(x, low(ABN[a]) + '-ability-checks');
    const t = own ? [0, 0, 0.5, 1, 2][num(own.value)] ?? 0 : has('expertise', s) ? 2 : has('proficiency', s) ? 1 : has('half-proficiency', s) || checks('half-proficiency') ? 0.5 : 0; if (t) skills[n] = t;
    const b = sum(s, 'ability-checks', low(ABN[a]) + '-ability-checks') + cv([24, 25], id).reduce((x, v) => x + num(v.value), 0); if (b) skillB[n] = b;
  }

  // hit points
  const perLevel = mods.filter(x => x.type === 'bonus' && x.subType === 'hit-points-per-level').reduce((n, x) => n + val(x) * num((classes.find(k => owns(k, x.componentId)) || { level }).level), 0);
  const max = c.overrideHitPoints ?? num(c.baseHitPoints) + m.con * level + num(c.bonusHitPoints) + perLevel + sum('hit-points');

  // Armor Class
  const on = inv.filter(worn), suit = on.find(i => [1, 2, 3].includes(i.definition.armorTypeId)), shield = on.find(i => i.definition.armorTypeId === 4), maxDex = Math.max(2, ...mods.filter(x => x.type === 'set' && x.subType === 'ac-max-dex-armored-modifier').map(val));
  let ac = suit ? num(suit.definition.armorClass) + [0, m.dex, Math.min(m.dex, maxDex), 0][suit.definition.armorTypeId] + sum('armored-armor-class') + (suit.definition.armorTypeId === 3 ? mods.filter(x => x.type === 'bonus' && x.subType === 'armored-armor-class' && /^while wearing heavy armor$/i.test(x.restriction)).reduce((n, x) => n + val(x), 0) : 0)
    : Math.max(10 + m.dex, ...mods.filter(x => x.type === 'set' && x.subType === 'unarmored-armor-class').map(x => 10 + val(x) + (has('ignore', 'unarmored-dex-ac-bonus') ? 0 : m.dex))) + sum('unarmored-armor-class');
  ac += sum('armor-class') + (shield ? num(shield.definition.armorClass) || 2 : 0) + cv([2, 3]).reduce((n, v) => n + num(v.value), 0);
  if (cv([1])[0]) ac = num(cv([1])[0].value);
  const walk = num(c.race?.weightSpeeds?.normal?.walk) || 30, speed = Math.max(walk, ...mods.filter(x => x.type === 'set' && x.subType === 'innate-speed-walking').map(val)) + sum('speed', 'speed-walking') + (suit ? 0 : sum('unarmored-movement'));

  // attacks: weapons in hand. Items carry an id from D&D Beyond, so the next update replaces them and leaves your own alone
  const hands = classes.some(x => x.definition.name === 'Monk'), attacks = [];
  for (const i of inv.filter(i => i.equipped && i.definition.damage?.diceString)) {
    const d = i.definition, props = [...arr(d.properties).map(x => x?.name), ...arr(d.grantedModifiers).filter(x => x.type === 'weapon-property').map(x => x.subType === 'finesse' ? 'Finesse' : '')], far = d.attackType === 2, group = { 1: 'simple-weapons', 2: 'martial-weapons' }[d.categoryId], magic = worn(i) ? arr(d.grantedModifiers).filter(x => x.type === 'bonus' && x.subType === 'magic').reduce((n, x) => n + num(x.value), 0) : 0;
    let use = props.includes('Finesse') || (hands && !far && d.isMonkWeapon) ? Math.max(m.str, m.dex) : far ? m.dex : m.str;
    if (cv([28, 29], i.id).some(v => /^true$/i.test(v.value))) for (const x of mods.filter(x => x.type === 'replace-weapon-ability')) { const a = AB.find(a => x.subType === low(ABN[a]) + '-score'); if (a) use = Math.max(use, m[a]); }
    const trained = !group || has('proficiency', group) || has('proficiency', slug(d.type || d.name)) || has('proficiency', slug(d.name)), b = use + (trained ? p : 0) + magic + sum(far ? 'ranged-weapon-attacks' : 'melee-weapon-attacks', 'weapon-attacks');
    const own = t => cv([t], i.id).reduce((n, v) => n + num(v.value), 0), hit = cv([13], i.id)[0] ? own(13) : b + own(12), dmg = use + magic + own(10); // the player's own numbers for this weapon
    attacks.push({ id: 'ddb-w' + i.id, n: String(cv([8], i.id)[0]?.value || d.name || 'Weapon'), b: sgn(hit), d: d.damage.diceString + (dmg ? sgn(dmg) : '') });
  }

  // spells and slots
  const caster = classes.find(x => x.definition.spellCastingAbilityId || x.subclassDefinition?.spellCastingAbilityId), spAb = caster ? AB[(caster.definition.spellCastingAbilityId || caster.subclassDefinition.spellCastingAbilityId) - 1] : '';
  const spells = new Map(), spell = (e, known) => { const d = e?.definition; if (!d?.name) return; const k = slug(d.name), prep = !d.level || !!(known || e.prepared || e.alwaysPrepared || e.countsAsKnownSpell); if (!spells.has(k)) spells.set(k, { id: 'ddb-s-' + k, i: k, n: d.name, lv: num(d.level), prep }); else if (prep) spells.get(k).prep = true; };
  for (const l of arr(c.classSpells)) for (const e of arr(l.spells)) spell(e);
  for (const [k, l] of Object.entries(c.spells || {})) for (const e of arr(l)) spell(e, k !== 'class');
  const slots = {}, add = (l, n, used) => { if (n > 0) { const s = slots[l] ||= { max: 0, used: 0 }; s.max += n; s.used = Math.min(s.max, s.used + Math.max(0, num(used))); } }, usedAt = (k, l) => arr(c[k]).find(s => s.level === l)?.used;
  const magi = classes.map(x => { const n = low(x.definition.name), sub = x.subclassDefinition, r = x.definition.canCastSpells !== false && x.definition.spellRules || (sub?.canCastSpells && sub.spellRules) || null, third = !FULL[n] && !HALF[n] && sub && (sub.spellCastingAbilityId || sub.canCastSpells); return { n, lv: num(x.level), r, div: FULL[n] ? 1 : HALF[n] ? 2 : third ? 3 : 0 }; }).filter(x => x.n !== 'warlock' && x.div);
  let table = [];
  if (magi.length === 1) { const x = magi[0], row = x.r?.levelSpellSlots?.[x.lv]; table = Array.isArray(row) ? row : Object.values(x.div === 1 ? slotsFor('Wizard', x.lv) : x.div === 2 ? slotsFor('Paladin', x.lv) : x.lv < 3 ? {} : slotsFor('Wizard', Math.ceil(x.lv / 3))); }
  else if (magi.length) { const n = magi.reduce((s, x) => s + (x.div === 2 && x.r?.multiClassSpellSlotRounding === 2 ? Math.ceil : Math.floor)(x.lv / x.div), 0); table = n ? Object.values(slotsFor('Wizard', n)) : []; }
  table.forEach((n, i) => add(i + 1, num(n), usedAt('spellSlots', i + 1)));
  const lock = classes.find(x => x.definition.name === 'Warlock'); if (lock) for (const [l, n] of Object.entries(slotsFor('Warlock', lock.level))) add(l, n, usedAt('pactMagic', +l));

  // limited uses, belongings, features
  const res = new Map(); for (const l of Object.values(c.actions || {})) for (const a of arr(l)) { const u = a?.limitedUse; if (!u || !a.name) continue; const by = (n, x, op) => op === 2 ? n * x : n + x; let n = num(u.maxUses); if (u.statModifierUsesId) n = by(n, Math.max(1, byId(u.statModifierUsesId)), u.operator); if (u.useProficiencyBonus) n = by(n, p, u.proficiencyBonusOperator); if (n > 0) res.set(slug(a.name), { id: 'ddb-r-' + slug(a.name), n: a.name, max: n, used: Math.min(n, Math.max(0, num(u.numberUsed))) }); }
  const things = [...inv.map(i => ({ id: 'ddb-i' + i.id, n: String(cv([8], i.id)[0]?.value || i.definition.name) + (i.isAttuned ? ' (attuned)' : ''), q: i.quantity ?? 1 })), ...arr(c.customItems).filter(i => i?.name).map((i, k) => ({ id: 'ddb-c' + (i.id ?? k), n: i.name, q: i.quantity ?? 1 }))];
  const names = l => [...new Set(arr(l).map(f => f?.definition?.name || f?.name).filter(Boolean))], group = (t, l) => l.length ? `**${t}**\n\n${l.map(n => '- ' + n).join('\n')}` : '';
  const features = [group('Background', names([c.background])), ...classes.map(x => group([x.definition.name, x.subclassDefinition?.name].filter(Boolean).join(', '), names([...arr(x.classFeatures), ...arr(x.subclassDefinition?.classFeatures)].filter(f => num((f.definition || f).requiredLevel) <= num(x.level))))), group('Species', names(c.race?.racialTraits)), group('Feats', names(c.feats))].filter(Boolean).join('\n\n');
  const coins = Object.entries(c.currencies || {}).filter(([, n]) => n > 0), rank = ['pp', 'gp', 'ep', 'sp', 'cp'];

  return {
    // follow D&D Beyond every time
    now: { removed: Math.max(0, num(c.removedHitPoints)), temp: num(c.temporaryHitPoints), insp: !!c.inspiration, exh: num(arr(c.conditions).find(x => x?.id === 4)?.level), hd: classes.reduce((n, x) => n + num(x.hitDiceUsed), 0), ds: { s: num(c.deathSaves?.successCount), f: num(c.deathSaves?.failCount) } },
    // follow D&D Beyond when it changes there, so a correction made here stays
    sheet: { name: c.name || 'Unnamed', species: c.race?.fullName || c.race?.baseRaceName || '', cls: classes.length > 1 ? classes.map(x => `${x.definition.name} ${x.level}`).join(' / ') : classes[0]?.definition.name || '', level, ab, max, ac, speed, initB: sum('initiative'), passB: sum('passive-perception'), spAb: spAb || '', saves, saveB, skills, skillB, gold: coins.sort((a, b) => rank.indexOf(a[0]) - rank.indexOf(b[0])).map(([k, n]) => `${n} ${k}`).join(', '), features },
    slots, lists: { attacks, spells: [...spells.values()], res: [...res.values()], inv: things },
    mates: arr(c.campaign?.characters).map(x => ({ id: String(x?.characterId || ''), n: String(x?.characterName || '') })).filter(x => /^\d+$/.test(x.id) && x.id !== String(c.id)), campaign: c.campaign?.name || ''
  };
}

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// What to change on sheet d. `fighting` leaves hit points alone while the character is in a running encounter
export function updates(d, x, fighting = false) {
  const was = d.ddbWas || {}, out = {}, set = (k, v) => { if (!eq(d[k], v)) out[k] = v; };
  for (const [k, v] of Object.entries(x.sheet)) if (!d.ddbWas || !eq(was[k], v)) set(k, v);
  const { removed, temp, ds, ...rest } = x.now, max = out.max ?? d.max ?? x.sheet.max;
  for (const [k, v] of Object.entries(rest)) set(k, v);
  if (!fighting) { set('hp', Math.max(0, max - removed)); set('temp', temp); set('ds', ds.s || ds.f ? ds : {}); }
  set('slots', x.slots);
  for (const [k, l] of Object.entries(x.lists)) { const have = new Set(l.map(i => low(i.n))); set(k, [...l, ...arr(d[k]).filter(i => !String(i.id).startsWith('ddb-') && !have.has(low(i.n)))]); }
  if (!eq(d.ddbWas, x.sheet)) out.ddbWas = x.sheet;
  return out;
}
