// D&D rules data (SRD 5.2.1) and the maths used by sheets and encounters.
export const AB = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export const ABN = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
export const SKILLS = { Acrobatics: 'dex', 'Animal Handling': 'wis', Arcana: 'int', Athletics: 'str', Deception: 'cha', History: 'int', Insight: 'wis', Intimidation: 'cha', Investigation: 'int', Medicine: 'wis', Nature: 'int', Perception: 'wis', Performance: 'cha', Persuasion: 'cha', Religion: 'int', 'Sleight of Hand': 'dex', Stealth: 'dex', Survival: 'wis' };
export const CLASSES = { Barbarian: [12, '', 'str con'], Bard: [8, 'full cha', 'dex cha'], Cleric: [8, 'full wis', 'wis cha'], Druid: [8, 'full wis', 'int wis'], Fighter: [10, '', 'str con'], Monk: [8, '', 'str dex'], Paladin: [10, 'half cha', 'wis cha'], Ranger: [10, 'half wis', 'str dex'], Rogue: [8, '', 'dex int'], Sorcerer: [6, 'full cha', 'con cha'], Warlock: [8, 'pact cha', 'wis cha'], Wizard: [6, 'full int', 'int wis'] };
const FULL = ['2', '3', '42', '43', '432', '433', '4331', '4332', '43331', '43332', '433321', '433321', '4333211', '4333211', '43332111', '43332111', '433321111', '433331111', '433332111', '433332211'];
export function slotsFor(cls, lv) {
  const kind = (CLASSES[cls]?.[1] || '').split(' ')[0], o = {}; lv = Math.max(1, Math.min(20, lv || 1));
  if (kind === 'pact') return { [Math.min(5, Math.ceil(lv / 2))]: lv < 2 ? 1 : lv < 11 ? 2 : lv < 17 ? 3 : 4 };
  if (kind) [...FULL[(kind === 'half' ? Math.ceil(lv / 2) : lv) - 1]].forEach((n, i) => { o[i + 1] = +n; });
  return o;
}
export const mod = s => Math.floor(((+s || 10) - 10) / 2);
export const pb = lv => 2 + Math.floor((Math.max(1, +lv || 1) - 1) / 4);
export const crText = c => ({ 0.125: '1/8', 0.25: '1/4', 0.5: '1/2' }[c] ?? String(c));
// XP budget per character: low, moderate, high
const BUDGET = [[50, 75, 100], [100, 150, 200], [150, 225, 400], [250, 375, 500], [500, 750, 1100], [600, 1000, 1400], [750, 1300, 1700], [1000, 1700, 2100], [1300, 2000, 2600], [1600, 2300, 3100], [1900, 2900, 4100], [2200, 3700, 4700], [2600, 4200, 5400], [2900, 4900, 6200], [3300, 5400, 7800], [3800, 6100, 9800], [4500, 7200, 11700], [5000, 8700, 14200], [5500, 10700, 17200], [6400, 13200, 22000]];
export const budget = levels => levels.reduce((a, l) => BUDGET[Math.max(1, Math.min(20, +l || 1)) - 1].map((v, i) => v + a[i]), [0, 0, 0]);
export const XP = { 0: 10, 0.125: 25, 0.25: 50, 0.5: 100, 1: 200, 2: 450, 3: 700, 4: 1100, 5: 1800, 6: 2300, 7: 2900, 8: 3900, 9: 5000, 10: 5900, 11: 7200, 12: 8400, 13: 10000, 14: 11500, 15: 13000, 16: 15000, 17: 18000, 18: 20000, 19: 22000, 20: 25000, 21: 33000, 22: 41000, 23: 50000, 24: 62000, 25: 75000, 26: 90000, 27: 105000, 28: 120000, 29: 135000, 30: 155000 };
export const R = { monsters: [], spells: [], items: [], conditions: [] };
const BOOK = { monsters: [], spells: [], items: [], conditions: [] }; let own = {};
const shelve = k => { R[k] = own[k]?.length ? [...BOOK[k], ...own[k]].sort((a, b) => a.n.localeCompare(b.n)) : BOOK[k]; };
export const loadRules = () => Promise.all(Object.keys(R).map(async k => { BOOK[k] = await (await fetch(`data/${k}.json`)).json(); shelve(k); }));
export const SRD = 'System Reference Document 5.2.1', srcOf = r => r.source || (r.hb ? '' : SRD), srcKey = r => '=' + srcOf(r).toLowerCase(); // where a rule is from, and the same without regard to capitals
export const addOwn = l => { own = l; Object.keys(R).forEach(shelve); }; // homebrew sits among the built-in rules

export const TYPES = {
  npc: ['Character', ['Titles', 'Role', 'Ancestry', 'Age', 'Alive or dead', 'Home', 'Faction', 'Family', 'Deity', 'Languages', 'Wants', 'Voice and manner']],
  place: ['Place', ['Kind', 'Region', 'Climate', 'Ruler', 'Government', 'Population', 'Peoples', 'Religion', 'Trade', 'Known for']],
  faction: ['Faction', ['Kind', 'Leader', 'Headquarters', 'Goal', 'Symbol', 'Founded', 'Members', 'Deity', 'Allies', 'Enemies']],
  deity: ['Deity', ['Titles', 'Symbol', 'Portfolio', 'Alignment', 'Home plane', 'Worshipers']],
  quest: ['Quest', ['Status', 'Given by', 'Where', 'Reward']],
  item: ['Item', ['Kind', 'Rarity', 'Attunement', 'Value', 'Creator', 'Held by', 'Found at']],
  creature: ['Creature', ['AC', 'HP', 'Initiative bonus', 'CR', 'Size', 'Creature type', 'Alignment', 'Languages', 'Habitat']],
  event: ['Event', ['Year', 'Date', 'Repeats', 'Lasts', 'Kind', 'Where', 'Who', 'Part of', 'Cause', 'Outcome']],
  lore: ['Lore', ['Subject']],
  note: ['Note', []]
};
export const PLURAL = { npc: 'Characters', place: 'Places', faction: 'Factions', deity: 'Deities', quest: 'Quests', item: 'Items', creature: 'Creatures', event: 'Events', lore: 'Lore', note: 'Notes' };
export const LIFE = ['Alive', 'Dead', 'Missing', 'Undead', 'Unknown'];
export const STATUS = ['Not started', 'Active', 'Done', 'Failed'];
