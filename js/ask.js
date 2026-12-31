// The questions asked when a new page is made one answer at a time. {n} is the page's name. A fact without a question here is asked for by its label
import { STATUS, LIFE } from './rules.js';

const NAME = { npc: 'Who is this?', place: 'What is this place called?', faction: 'What is this group called?', deity: 'What is this deity called?', quest: 'What is this quest called?', item: 'What is this item called?', creature: 'What is this creature called?', event: 'What is this event called?', lore: 'What is this about?', note: 'What should this note be called?' };
const ASK = {
  npc: { Titles: ['Does {n} have any titles?', 'Lord of the Harbour, the Grey Widow'], Role: ['What does {n} do?', 'Innkeeper, spy, captain of the guard'], Ancestry: ['What ancestry is {n}?', 'Human, wood elf'], Age: ['How old is {n}?', 'Mid-forties, ancient'], 'Alive or dead': ['Is {n} alive?'], Home: ['Where does {n} live?'], Faction: ['Does {n} belong to a group?'], Family: ['Who is {n} related to?'], Deity: ['Who does {n} worship?'], Languages: ['Which languages does {n} speak?', 'Common, Elvish'], Wants: ['What does {n} want?', 'To get out of town, quietly'], 'Voice and manner': ['How does {n} talk and act at the table?', 'Whispers, never sits down'] },
  place: { Kind: ['What kind of place is {n}?', 'Harbour town, ruined keep, forest'], Region: ['What larger place is {n} in?'], Climate: ['What is the climate like?'], Ruler: ['Who rules or runs {n}?'], Government: ['How is it governed?', 'Council of guilds, a queen, nobody'], Population: ['How many live there?', 'About 900'], Peoples: ['Which peoples live there?', 'Mostly humans, some halflings'], Religion: ['Which faiths matter there?'], Trade: ['What does it buy and sell?', 'Salt and fish out, timber in'], 'Known for': ['What is {n} known for?', 'Fog, eels and a missing bell'] },
  faction: { Kind: ['What kind of group is {n}?', 'Cult, guild, noble house'], Leader: ['Who leads {n}?'], Headquarters: ['Where is it based?'], Goal: ['What is {n} trying to do?'], Symbol: ['What is its symbol?', 'A knotted cord'], Founded: ['When was it founded?'], Members: ['How many members does it have?', 'About thirty'], Deity: ['Does it serve a deity?'], Allies: ['Who are its allies?'], Enemies: ['Who are its enemies?'] },
  deity: { Titles: ['What titles does {n} have?', 'Lady of the Still Water'], Symbol: ['What is the holy symbol?', 'A white moon over a wave'], Portfolio: ['What is {n} the deity of?', 'The moon, tides, safe return'], Alignment: ['What alignment is {n}?'], 'Home plane': ['Where does {n} dwell?'], Worshipers: ['Who worships {n}?', 'Fishers, widows, pilots'] },
  quest: { Status: ['How far along is it?'], 'Given by': ['Who gives this quest?'], Where: ['Where does it take place?'], Reward: ['What is the reward?', '400 gp and a boat'] },
  item: { Kind: ['What kind of item is {n}?', 'Longsword, ring, letter'], Rarity: ['How rare is it?'], Attunement: ['Does it need attunement?', 'Yes, by a wizard'], Value: ['What is it worth?', '500 gp'], Creator: ['Who made it?'], 'Held by': ['Who has it now?'], 'Found at': ['Where can it be found?'] },
  creature: { AC: ['What is its armor class?', '15'], HP: ['How many hit points does it have?', '45'], 'Initiative bonus': ['What is its initiative bonus?', '2'], CR: ['What is its challenge rating?', '3, or 1/2'], Size: ['How big is it?'], 'Creature type': ['What type of creature is it?'], Alignment: ['What alignment is it?'], Languages: ['Which languages does it speak or understand?'], Habitat: ['Where does it live?'] },
  event: { Year: ['In which year did it happen?'], Date: ['On which day?', '12 Rimewatch'], Repeats: ['Does it come around every year?'], Lasts: ['How long does it last?', '1 day'], Kind: ['What kind of event is it?', 'Battle, festival, disaster'], Where: ['Where does it happen?'], Who: ['Who is involved?'], 'Part of': ['Is it part of something larger?'], Cause: ['What caused it?'], Outcome: ['How did it end?'] },
  lore: { Subject: ['What subject does it belong to?', 'Magic, history, religion'] }
};
const BODY = { npc: 'What do people notice about {n}?', place: 'What do you see, hear and smell when you arrive?', faction: 'What do people say about {n}?', deity: 'What do the faithful believe?', quest: 'What has to be done?', item: 'What does it look like, and what does it do?', creature: 'What does it look like, and how does it fight?', event: 'What happened?', lore: 'What is there to know?', note: 'What do you want to write down?' };

// Pages offered while typing. An answer that names one of them becomes a link
const WHO = ['npc', 'pc', 'faction'], PAGES = { Home: ['place'], Region: ['place'], Headquarters: ['place'], Where: ['place'], 'Found at': ['place'], Habitat: ['place'], 'Home plane': ['place'], Faction: ['faction'], Leader: ['npc', 'pc', 'deity'], Ruler: WHO, 'Given by': WHO, 'Held by': WHO, Creator: WHO, Who: WHO, Family: ['npc', 'pc'], Allies: WHO, Enemies: WHO, Deity: ['deity'], Religion: ['deity'], 'Part of': ['event'] };
const ALIGN = ['Lawful good', 'Neutral good', 'Chaotic good', 'Lawful neutral', 'Neutral', 'Chaotic neutral', 'Lawful evil', 'Neutral evil', 'Chaotic evil', 'Unaligned'];
const HINTS = { Rarity: ['Common', 'Uncommon', 'Rare', 'Very rare', 'Legendary', 'Artifact'], Size: ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan'], Alignment: ALIGN, 'Creature type': ['Aberration', 'Beast', 'Celestial', 'Construct', 'Dragon', 'Elemental', 'Fey', 'Fiend', 'Giant', 'Humanoid', 'Monstrosity', 'Ooze', 'Plant', 'Undead'] };

export const steps = facts => ['', ...facts, 'body', 'secret']; // the name first, then the facts, then the text. Facts all start with a capital
export const pagesFor = k => PAGES[k] || [];
export function question(type, k, name) { // { q, ph, area, pick, hints }
  const [q, ph] = k === '' ? [NAME[type]] : k === 'body' ? [BODY[type]] : k === 'secret' ? ['Is there anything only you should know?', 'This part stays hidden from players.'] : ASK[type]?.[k] || [k + '?'];
  return { q: q.replaceAll('{n}', () => name), ph: ph || '', area: k === 'body' || k === 'secret', pick: { Status: ['', ...STATUS], 'Alive or dead': ['', ...LIFE], Repeats: ['', 'Every year'] }[k], hints: HINTS[k] || [] };
}
// Turns names of pages into links: the whole answer, or each part between commas. `find` gives { title } for a name that may be linked
export function linked(v, find) {
  if (v.includes('[[')) return v;
  const one = t => { const d = t && find(t); return !d || /[[\]|]/.test(d.title + t) ? null : d.title.toLowerCase() === t.toLowerCase() ? `[[${d.title}]]` : `[[${d.title}|${t}]]`; };
  return one(v) || v.split(',').map(p => { const t = p.trim(), l = one(t); return l ? p.replace(t, () => l) : p; }).join(',');
}
// Both texts as one page body. A line of colons would end the hidden block early, so it loses them
export const textOf = (body, secret) => [body.trim(), secret.trim() && `:::secret\n${secret.trim().replace(/:{3,}/g, '')}\n:::`].filter(Boolean).join('\n\n');
