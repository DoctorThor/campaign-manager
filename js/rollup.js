// Rolled details for World pages: a name and facts that fit each other and sound like one culture.
// A roll is { c, g, folk, v, pool, year }: the culture (see cultures.js), 0 for a man, 1 for a woman or null when it is not
// known, the people chosen or '', the facts so far, pool(k) with the names of pages a fact may point to, and the world's current year.
import { CULTURES, SETS } from './cultures.js';
import { d } from './dice.js';

const pick = l => l[d(l.length) - 1], odds = n => d(100) <= n, L = s => s.split('|'), low = s => s[0].toLowerCase() + s.slice(1), up = s => s[0].toUpperCase() + s.slice(1), num = n => n.toLocaleString('en');
const some = (l, n) => { const a = [...l], o = []; while (a.length && o.length < n) o.push(a.splice(d(a.length) - 1, 1)[0]); return o; };
const about = (a, b) => { const n = a + d(b - a + 1) - 1, r = 10 ** Math.max(0, String(n).length - 2); return Math.round(n / r) * r; };
const form = (s, g) => { const p = s.split('/'); return p[g ?? d(2) - 1] ?? p[0]; }, plain = (l, g) => g === null ? (x => x.length ? x : l)(l.filter(s => !s.includes('/'))) : l;
const title = s => s.replace(/(^|[\s-])(?!(?:of|in|on|its|and|the)\b)(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
const an = s => /^(seven|twin|three|two|four|crossed|bound) |scales$|^antlers$/.test(s) ? up(s) : (/^([aeiou]|hour)/.test(s) ? 'An ' : 'A ') + s;

export { CULTURES, SETS };
// Two cultures in one, named "A + B". Every list takes as much from either, and the parts are kept for what should show both
function blend(a, b) {
  const even = (x, y) => { const n = Math.max(x.length, y.length); return [x, y].flatMap(l => l.length ? Array.from({ length: n }, (_, i) => l[i % l.length]) : []); }, c = { ...a, n: `${a.n} + ${b.n}`, parts: [a, b], lang: [...new Set([...a.lang.split(', '), ...b.lang.split(', ')])].join(', '), faerun: a.faerun || b.faerun };
  for (const k of ['m', 'f', 's', 'kinds', 'gov', 'faith', 'goods', 'known', 'roles', 'ranks', 'groups', 'motifs', 'gods', 'gear']) c[k] = even(a[k], b[k]); c.lands = [0, 1].map(i => even(a.lands[i], b.lands[i])); return c;
}
const one = n => CULTURES.find(c => c.n === n), parts = c => c.parts || [c];
export const culture = n => { const [a, b] = String(n || '').split(' + ').map(one); return a && b && a !== b ? blend(a, b) : a; };
const among = s => SETS.find(x => '*' + x[0] === s);
const offered = s => one(s) || among(s) ? s : ''; // one culture, or any from a set
const from = (s, not) => one(s) || pick(CULTURES.filter(c => c !== not && (among(s)?.[2] || (() => true))(c)));
export const joined = (a, b) => b ? `${a} + ${b}` : a, halves = s => { const [a = '', b = ''] = String(s || '').split(' + '); return [offered(a), offered(b)]; };
export const akin = (a, b) => { const l = String(a || '').split(' + '); return !!a && String(b).split(' + ').some(x => l.includes(x)); };
export function choose(a, b = '') { if (!b) return from(a); const y = one(b), x = from(a, y), z = y || from(b, x); return x === z ? x : blend(x, z); }
export const FOLK = { human: ['Human', 'humans'], elf: ['Elf', 'elves', 'Elvish', 7], 'half-elf': ['Half-elf', 'half-elves', 'Elvish', 2], dwarf: ['Dwarf', 'dwarves', 'Dwarvish', 4], halfling: ['Halfling', 'halflings', 'Halfling', 1.6], gnome: ['Gnome', 'gnomes', 'Gnomish', 4], orc: ['Orc', 'orcs', 'Orc', .8], drow: ['Drow', 'drow', 'Elvish', 7], genasi: ['Genasi', 'genasi', 'Primordial', 1.2], giant: ['Giant', 'giants', 'Giant', 5], goblin: ['Goblin', 'goblins', 'Goblin', .8], goliath: ['Goliath', 'goliaths', 'Giant'], dragonborn: ['Dragonborn', 'dragonborn', 'Draconic'], tiefling: ['Tiefling', 'tieflings', 'Infernal'], aasimar: ['Aasimar', 'aasimar', 'Celestial', 1.6], triton: ['Triton', 'tritons', 'Aquan', 2], fey: ['Fey', 'fey folk', 'Sylvan', 12], undead: ['Undead', 'undead'] };
const COMMON = ['human', 'human', 'elf', 'half-elf', 'dwarf', 'halfling', 'gnome', 'orc', 'goblin', 'goliath', 'dragonborn', 'tiefling'];
const main = r => r.folk || pick(parts(r.c)).folk, called = (c, k) => { const l = parts(c).filter(p => p.folk === k); return (l.length && pick(l).as) || FOLK[k]; }; // one of them, and many
const folkOf = s => { const t = String(s || '').trim().toLowerCase(), l = Object.values(FOLK); return l.find(f => f[0].toLowerCase() === t) || l.find(f => t.split(/[^\p{L}-]+/u).includes(f[0].toLowerCase())); };

// ---- names
const given = (c, g = d(2) - 1) => pick(g ? c.f : c.m);
export function person(c, g = null) {
  g ??= d(2) - 1; const own = pick(parts(c)), a = given(pick(parts(c)), g); if (!own.s.length) return `${a} of ${land(own)}`; // in a blend the two names may come from either side
  const s = form(pick(own.s), g).replace('@', () => given(own, 0)); return own.last ? `${s} ${a}` : `${a} ${s}`;
}
// Names Faerûn has already given away, so that a new village is not called after a famous city
const TAKEN = /^(suzail|marsember|arabel|hill(s|)dale|ashdale|shadowdale|selgaunt|memnon|calimport|calimshan|sulmir|daggerford|waterdeep|immilmar|mulptan|urlingwood|luskan|mirabar|ruathheim|gundbarg|helgabal|trailsgate|bloodstone|alagh[ôo]n|nonthal|velprintalar|gildenglade|cimbar|airspur|lutcheq|telsflamm|two stars|skuld|djerad|tymanther|ashanther|lantar|blingstone|ched ?nasad|uruth ukrypt|dark arrow|obould|adbarrim|delzoun|earthheart|eastrift|underhome|silverymoon|evermeet|myth ardeep|iumathiel|starwood|greenwood|one stone|akanûl|helsheim|luiren|sshar?math)$/i;
export function land(c) { let a, b, t; do { a = pick(c.lands[0]); b = pick(c.lands[1]); if (a.endsWith(' ')) b = up(b.trimStart()); t = a + b; } while (a.trim().toLowerCase() === b.trim().toLowerCase() || TAKEN.test(t)); return t; }
const family = c => { const l = c.s.map(s => s.split('/')[0]).filter(s => !/^(of|the|who|von|ibn|never) |@|^never-/i.test(s)); return l.length ? pick(l) : given(c, 0); };
const fill = (t, r) => t.replace(/\{([FMPN])\}/g, (_, k) => k === 'F' ? family(r.c) : k === 'M' ? title(pick(r.c.motifs)) : k === 'P' ? land(r.c) : person(r.c));

// ---- the parts shared by every culture
const KINDS = L('Village=v|Market town=t|Walled city=c|Port=t|Crossroads hamlet=h|Mining town=t|Border fortress=t|Kingdom=r|Island=v|Ruined keep=x|Old forest=x|Mountain pass=x|Marsh=x|Inn on the road=h');
const SMALL = L('Council of elders>Head of the council>s|Everyone’s business, decided at a loud meeting>Speaker>s|The family that owns the mill>Miller>s|Nobody in charge, and proud of it>>s'), WILD = L('None|None. Travelers settle things among themselves|Claimed by two neighbors and ruled by neither|On paper it belongs to someone far away');
const KNOWN = L('a bell that rings by itself|a door with no building|the same dream on the first night|a duel nobody will talk about|bread worth a detour|a statue whose face has been removed|a well that answers|fog on clear days|one grave too many|horses that refuse the north road|a hero buried under the wrong name|a debt owed to something in the lake');
const GOODS = L('timber|grain|salt|iron|cloth|horses|stone|wine|hides|tools|lamp oil|livestock');
const ROLES = L('Innkeeper|Smuggler|Guard captain|Merchant|Healer|Thief|Scholar|Farmer|Messenger|Spy|Hunter|Gambler|Priest|Gravedigger|Tax collector|Sailor');
const WANTS = L('To get out of town, quietly|A name cleared, no matter whose fault it was|One more night with someone long dead|To be feared instead of pitied|Enough money to never be polite again|To find a sibling who left years ago|Proof that the old stories are true|To be forgiven, without having to ask|To see a rival fail in public|A quiet life, which is no longer possible|To finish a work that a teacher left behind|To return something stolen long ago|A title, and the land that goes with it|To keep a dangerous secret one more year|To be remembered in a song|A cure for an illness that has no name|To win back a lost home|To stop a wedding|To learn who sent the letters|An honest friend');
const VOICE = L('Whispers, never sits down|Laughs before the joke is over|Answers questions with questions|Slow and exact, as if dictating|Counts things under the breath|Stands a little too close|Never uses anyone’s name|Talks to the nearest animal first|Very polite, never smiles|Ends every sentence like a toast|Keeps looking at the door|Speaks of the dead as if they were in the next room|Loud, generous, easily hurt|Picks at a ring while lying|Quotes proverbs, some of them invented|Eats during every conversation|Bored by danger, thrilled by gossip|Rubs an old scar when it rains|Explains what everyone already knows|Goes silent when angry');
const GOALS = L('To put a forgotten heir on the throne|To control every road into the region|To keep something buried|To wake something that sleeps|To bring down one family, root and branch|To hold a monopoly and call it tradition|To protect travelers, for a fee|To gather the pieces of a broken relic|To end a war that pays too well|To find the next bearer of a prophecy|To replace the law with a better one|To repay a debt older than the group itself|To keep magic out of the wrong hands|To get rich before anyone notices how|To bury the truth about its founder|To guard a border that no longer exists');
const GROUPS = L('Thieves’ guild>The {M} Ring|Cult>Cult of the {M}|Adventuring company>Company of the {M}|Town watch>Watch of {P}|Secret council>The {M} Council');
const SEATS = L('A cellar under a market in {P}|An old fortress above {P}|The back room of an inn in {P}|A temple nobody visits near {P}|A ship that never stays in port|A fine house in {P}, with the shutters closed');
const PORT = L('The moon, tides, safe return>Lady of the Still Water/Lord of the Still Water>Fishers, widows, pilots>Tides|Harvest, bread, patience>Mother of Sheaves/Father of Sheaves>Farmers, millers, cooks>Harvest|Death, memory, the last road>The Patient Guide>Gravediggers, mourners, old soldiers>Last Road|War, courage, honest wounds>The Red Hand>Soldiers, duelists, orphans of war>Battle|Storms, sudden change>The Unasked-For>Sailors, rebels, gamblers>Storms|Craft, fire, stubbornness>Keeper of the First Forge>Smiths, masons, inventors>Forge|Love, jealousy, letters>The Open Window>Lovers, poets, spies>Rose|Knowledge, secrets, ink>The Unclosed Eye>Scholars, scribes, blackmailers>Library|Roads, trade, good luck>The One Who Walks Ahead>Merchants, pilgrims, thieves>Crossroads|The hunt, wild places>Antlered Queen/Antlered King>Hunters, hermits, outlaws>Deep Woods|Healing, rivers, mercy>The Gentle Hand>Healers, midwives, the sick>Spring|Night, dreams, prophecy>The Veiled One>Seers, insomniacs, burglars>Night|Justice, oaths, vengeance>Witness to Every Promise>Judges, guards, the wronged>Scales|The sun, truth, drought>The Unblinking>Farmers in wet years, paladins, witnesses>Noon').map(s => s.split('>'));
const PLANES = L('A hall behind the sunset|The bottom of the sea|An island that moves|The roots of the world tree|A palace on the far side of the moon|The border between two dreams|A mountain with no top|The Upper Planes|The Feywild|The Shadowfell|The Astral Sea|Walks among mortals, unrecognized');
const ALIGN = L('Lawful good|Neutral good|Chaotic good|Lawful neutral|Neutral|Chaotic neutral|Lawful evil|Neutral evil|Chaotic evil');
const QUESTS = L('The Missing {0}|The {M} Affair|Trouble at {P}|The Last {0}|A Debt in {P}|What the {0} Saw|The Theft of the {M}|The Road to {P}|The {0}’s Bargain|Silence in {P}');
const REWARDS = L('A deed to a small house with a large problem|A favor, to be called in once|A horse with a pedigree|A map with one place left blank|Passage on any ship|A pardon, signed and not yet dated|A sword that belonged to a hero|A seat at the next council');
const RARE = [['Common', 30, 100], ['Uncommon', 35, 400], ['Rare', 20, 4000], ['Very rare', 9, 40000], ['Legendary', 5, 200000], ['Artifact', 1, 0]];
const GEAR = L('Ring|Amulet|Dagger|Cloak|Staff|Letter|Key|Shield|Boots|Wand|Book|Helmet');
const ITEMS = L('The {M} {0}|{1}’s {0}|{0} of {P}|{0} of the {M}|The Last {0} of {P}');
const EVENTS = L('Battle>Battle of {P}>1 day|Siege>Siege of {P}>3 months|Festival>Feast of the {M}>3 days|Rebellion>The {M} Rising>1 year|Plague>The {P} Fever>2 years|Disaster>The Drowning of {P}>1 day|Disaster>The Burning of {P}>1 night|Royal wedding>The {P} Wedding>7 days|Treaty>Treaty of {P}>1 day|Murder>The {P} Murder>1 night|Discovery>The Finding of the {M}>1 day|Coronation>Crowning at {P}>1 day').map(s => s.split('>'));
const CAUSES = L('An insult at a banquet|A bad harvest, two years running|A forged letter|An heir born on the wrong day|A tax on something that had always been free|A door opened that should have stayed shut|An old treaty, read carefully for the first time|A prophecy, badly translated|A murder that suited everyone|Gold found under a holy place|A promise broken after a hundred years|Nobody agrees, and that is part of the problem');
const ENDS = L('Both sides claimed victory|A new family came to power|The place was never rebuilt|It ended in a marriage|The guilty were never named|A border moved by a single river|Everyone agreed to forget, and someone did not|It is still marked with a day of silence|The winner died within the year|Something was sealed away|The songs tell it the wrong way round|It is not really over');
const GOOD_DAY = L('It ran a day longer than planned|A stranger won the main prize|Two families made peace over dinner|It has been held every year since|Something was stolen during the fireworks|People still talk about the food');
const LORE = L('Magic>The {M} Cipher|History>The Lost Years of {P}|Religion>The {M} Heresy|Prophecy>The {M} Prophecy|Law>The Law of {P}|Folk tale>The Tale of the {M}|Customs>Wedding Customs of {P}|Language>The Old Tongue of {P}|Astronomy>The Sign of the {M}|Medicine>The {P} Cure').map(s => s.split('>'));
const BEASTS = { Aberration: 'Gazer|Whisperer|Mindworm', Beast: 'Boar|Wolf|Viper|Stag', Celestial: 'Herald|Lantern Lion', Construct: 'Sentinel|Guardian|Iron Hound', Dragon: 'Drake|Wyrmling|Serpent', Elemental: 'Ember|Stormling|Stone Walker', Fey: 'Trickster|Lantern Child|Bramble Hag', Fiend: 'Tempter|Imp|Hellhound', Giant: 'Ogre|Stone Giant|Hill Brute', Humanoid: 'Raider|Cultist|Poacher', Monstrosity: 'Lurker|Chimera|Stalker', Ooze: 'Slime|Creeping Jelly', Plant: 'Strangler|Walking Thorn', Undead: 'Wight|Drowned One|Revenant' };
const TONGUE = { Aberration: 'Deep Speech, telepathy 60 ft.', Celestial: 'Celestial, Common', Dragon: 'Draconic', Elemental: 'Primordial', Fey: 'Sylvan, Common', Fiend: 'Infernal, Common', Giant: 'Giant', Humanoid: 'Common', Construct: 'Understands its maker, cannot speak', Undead: 'The languages it knew in life' };
const HABITAT = L('Forest|Marsh|Mountain|Underground|Coast|Grassland|Desert|Old battlefields|Ruins|Sewers|Tundra|Deep water'), SIZES = L('Tiny|Small|Medium|Medium|Large|Large|Huge|Gargantuan');
const CR = L('1/8|1/4|1/2|1|1|2|2|3|3|4|5|6|7|8|9|10|12|14'), HP = { '1/8': 9, '1/4': 14, '1/2': 22 };
const CLIMES = { Arabic: 'Desert|Mediterranean|Cold desert', Aztec: 'Subtropical|Rainforest|High mountains', Chinese: 'Subtropical|Temperate|Continental', 'Egyptian, ancient': 'Desert', 'English, medieval': 'Temperate|Rainy coast', French: 'Temperate|Mediterranean|Rainy coast', German: 'Temperate|Continental|High mountains', 'Greek, ancient': 'Mediterranean', Indian: 'Savanna|Subtropical|Rainforest|Desert', Irish: 'Rainy coast', Italian: 'Mediterranean|High mountains', Japanese: 'Temperate|Subtropical|Rainy coast', Korean: 'Continental|Temperate', Malian: 'Savanna|Desert', Mongolian: 'Grassland|Cold desert', Norse: 'Subarctic|Rainy coast|Arctic', Persian: 'Desert|Cold desert|High mountains|Mediterranean', Polish: 'Continental|Temperate', Roman: 'Mediterranean', Spanish: 'Mediterranean|Grassland', 'High elven': 'Temperate|Rainy coast', Dwarven: 'High mountains|Underground', Orcish: 'Grassland|Savanna|Subarctic', Halfling: 'Temperate', Infernal: 'Desert|Underground', 'Deathless court': 'Rainy coast|Subarctic', 'Moon elf': 'Temperate|Continental', 'Wood elf': 'Temperate|Continental', Drow: 'Underground', 'Shield dwarf': 'High mountains|Subarctic|Underground', 'Gold dwarf': 'Underground|Savanna', 'Strongheart halfling': 'Subtropical|Temperate', 'Rock gnome': 'Rainy coast|Temperate', 'Deep gnome': 'Underground', 'Orc of the North': 'High mountains|Subarctic', 'Goblin of the hills': 'Temperate|High mountains', 'Dragonborn of Tymanther': 'Savanna|Desert', 'Goliath of the peaks': 'High mountains', Genasi: 'Desert|High mountains', 'Giant of the ordning': 'High mountains|Arctic|Subarctic', 'Uthgardt human': 'Subarctic|Continental', 'Illuskan human': 'Subarctic|Rainy coast', 'Calishite human': 'Desert|Mediterranean', 'Damaran human': 'Continental|Subarctic', 'Mulan human': 'Desert|Savanna', 'Rashemi human': 'Continental|Subarctic', 'Turami human': 'Mediterranean|Subtropical', Tidefolk: 'Rainy coast|Subtropical|Mediterranean' };

// ---- one fact
const shown = s => String(s || '').replace(/\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/g, (_, a, b) => b || a), is = (a, b) => shown(a).trim().toLowerCase() === b.toLowerCase();
const two = r => odds(55) ? r.c : null; // now and then something that is found everywhere
// One of the pages the world has already, more often the more there are, or else something new
function known(r, k, fresh, not = '') { const l = r.pool(k).filter(t => !shown(not).includes(t)); return l.length && d(l.length + 1) > 1 ? `[[${pick(l)}]]` : fresh(); }
const size = r => { const k = shown(r.v.Kind), m = [...r.c.kinds, ...KINDS].find(x => is(k, x.split('=')[0])); if (m) return m.split('=')[1]; return /hamlet|inn|farm|camp/i.test(k) ? 'h' : /village/i.test(k) ? 'v' : /city|capital/i.test(k) ? 'c' : /kingdom|empire|country|region|continent|duchy/i.test(k) ? 'r' : /ruin|forest|wood|mountain|swamp|marsh|cave|dungeon|desert|lake|sea\b|river/i.test(k) ? 'x' : 't'; };
const govs = () => [...CULTURES.flatMap(c => c.gov), ...SMALL];
const styled = (t, n) => !t ? n : /^\p{Lu}[^ ]*( \p{Lu}[^ ]*)*$/u.test(t) ? `${t} ${n}` : `${n}, ${/\b(of|the)\b.* \p{Lu}/u.test(t) ? t : low(t)}`;
const ago = (r, n) => r.year === null ? `About ${num(n)} years ago` : String(r.year - n);
const year = () => d(3) > 1 ? 1 + d(60) : 50 + d(450), cr = r => shown(r.v.CR).trim(), crn = r => ({ '1/8': .125, '1/4': .25, '1/2': .5 }[cr(r)] ?? (Number.isFinite(parseFloat(cr(r))) ? Math.min(30, parseFloat(cr(r))) : 1));
const goal = r => PORT.find(p => is(r.v.Portfolio, p[0])) || pick(PORT), rare = r => RARE.find(x => is(r.v.Rarity, x[0])) || RARE[1];
const symbol = r => { const [x, y] = r.c.parts || [], m = an(pick(r.c.motifs)); if (y && odds(50)) { const a = an(pick(x.motifs)), b = an(pick(y.motifs)); if (a !== b) return `${a} and ${low(b)}`; } return m + pick(['', '', ' inside a ring', ` on a ${pick(['red', 'black', 'blue', 'green', 'grey', 'white'])} field`, ', drawn in one line']); };

const MAKE = {
  npc: {
    Ancestry: r => called(r.c, r.folk || (odds(70) ? main(r) : pick(COMMON)))[0],
    Titles: r => form(pick(plain(r.c.ranks, r.g)), r.g),
    Role: r => form(pick(plain(two(r) ? r.c.roles : ROLES, r.g)), r.g),
    Age: r => { const f = folkOf(r.v.Ancestry) || FOLK.human, n = 16 + d(d(2) > 1 ? 30 : 60); return f === FOLK.undead ? `Died at ${n}, some time ago` : `About ${num(Math.round(n * (f[3] || 1)))}`; },
    'Alive or dead': r => is(r.v.Ancestry, 'Undead') ? 'Undead' : odds(88) ? 'Alive' : pick(['Dead', 'Missing', 'Unknown']),
    Home: r => known(r, 'Home', () => land(r.c)),
    Faction: r => known(r, 'Faction', () => fill(pick(r.c.groups).split('>')[1], r)),
    Family: r => { const g = d(2) - 1; return `${pick(g ? ['Daughter', 'Sister', 'Mother', 'Wife'] : ['Son', 'Brother', 'Father', 'Husband'])}: ${person(r.c, g)}${odds(40) ? `. ${pick(['Three children', 'A twin nobody mentions', 'An uncle with money', 'A grandmother who decides everything', 'Parents unknown', 'Two former spouses'])}` : ''}`; },
    Deity: r => known(r, 'Deity', () => pick(r.c.gods)),
    Languages: r => [...new Set(['Common', ...r.c.lang.split(', '), folkOf(r.v.Ancestry)?.[2]])].filter(Boolean).join(', '),
    Wants: () => pick(WANTS), 'Voice and manner': () => pick(VOICE)
  },
  place: {
    Kind: r => pick(odds(60) ? r.c.kinds : KINDS).split('=')[0],
    Region: r => known(r, 'Region', () => land(r.c)),
    Climate: r => pick(L(CLIMES[pick(parts(r.c)).n] || 'Temperate|Continental|Mediterranean|Grassland|Rainy coast|High mountains')),
    Government: r => { const z = size(r); if (z === 'x') return pick(WILD); const s = 'hv'.includes(z) || (z === 't' && odds(20)), own = r.c.gov.filter(g => g.endsWith(s ? '>s' : '>l')); return pick(s && odds(45) ? SMALL : own).split('>')[0]; },
    Ruler: r => { const own = r.c.gov.find(g => is(r.v.Government, g.split('>')[0])) || govs().find(g => is(r.v.Government, g.split('>')[0])), g = d(2) - 1; if (!own) return size(r) === 'x' ? pick(['Nobody', 'Whatever lives there', `${person(r.c, g)}, who lives there alone`]) : person(r.c, g); const t = own.split('>')[1]; return t ? styled(form(t, g), person(r.c, g)) : 'Nobody'; },
    Population: r => ({ h: () => `About ${about(12, 90)}`, v: () => `About ${num(about(110, 950))}`, t: () => `About ${num(about(1000, 9000))}`, c: () => `About ${num(about(11000, 95000))}`, r: () => `About ${num(about(150000, 3000000))}`, x: () => pick(['None that anyone admits to', 'A handful', 'Nobody stays long']) })[size(r)](),
    Peoples: r => { const [x, y] = some(parts(r.c), 2), a = r.folk || x.folk, both = y && !r.folk && (x.folk !== y.folk || x.as || y.as), m = both ? (x.as || FOLK[x.folk])[1] : called(r.c, a)[1], l = some([...new Set(COMMON)].filter(k => k !== a && k !== y?.folk), 2).map(k => FOLK[k][1]); if (both) l.unshift((y.as || FOLK[y.folk])[1]); if (size(r) === 'x') return `A few ${m}, passing through`; return pick([`Mostly ${m}, some ${l[0]}`, `Mostly ${m}, with ${l[0]} and ${l[1]}`, ...(both ? [] : [`Almost only ${m}`]), `${up(m)} and ${l[0]}, about even`, `${up(m)}, and a quarter where ${l[0]} live`]); },
    Religion: r => { const l = r.pool('Religion'); return l.length && odds(50) ? `[[${pick(l)}]]` : r.c.parts ? r.c.parts.map(p => pick(p.faith)).join('. ') : pick(r.c.faith); },
    Trade: r => { const [a, b] = r.c.parts && odds(80) ? some(r.c.parts, 2).reduce((l, p) => [...l, pick(p.goods.filter(g => g !== l[0]))], []) : some([...new Set(r.c.goods)], 2), c = pick(GOODS.filter(x => x !== a && x !== b)); return size(r) === 'x' ? `Nothing but ${a}, now and then` : `${up(a)} and ${b} out, ${c} in`; },
    'Known for': r => up(pick(two(r) && size(r) !== 'x' ? r.c.known : KNOWN))
  },
  faction: {
    Kind: r => pick(odds(70) ? r.c.groups : GROUPS).split('>')[0], Leader: r => person(r.c), Headquarters: r => known(r, 'Headquarters', () => fill(pick(SEATS), r)), Goal: () => pick(GOALS), Symbol: symbol,
    Founded: r => ago(r, year()), Members: () => pick([`About ${about(8, 60)}`, `About ${num(about(100, 900))}`, 'Fewer than it claims', 'Three, and a great many letters']), Deity: r => known(r, 'Deity', () => pick(r.c.gods)),
    Allies: r => known(r, 'Allies', () => fill(pick(r.c.groups).split('>')[1], r), r.v.Enemies), Enemies: r => known(r, 'Enemies', () => fill(pick([...r.c.groups, ...GROUPS]).split('>')[1], r), r.v.Allies)
  },
  deity: { Portfolio: () => pick(PORT)[0], Titles: r => form(goal(r)[1], null), Symbol: symbol, Alignment: () => pick(ALIGN), 'Home plane': () => pick(PLANES), Worshipers: r => goal(r)[2] },
  quest: { 'Given by': r => known(r, 'Given by', () => `${person(r.c)}, ${low(form(pick(r.c.roles.filter(x => !/[/,]/.test(x))), 0))}`), Where: r => known(r, 'Where', () => land(r.c)), Reward: r => odds(50) ? `${num(about(5, 90) * 10)} gp` : odds(50) ? `${num(about(5, 40) * 10)} gp and ${low(an(low(pick(r.c.gear))))}` : pick(REWARDS) },
  item: {
    Kind: r => pick(odds(70) ? r.c.gear : GEAR), Rarity: () => { let n = d(100); return RARE.find(x => (n -= x[1]) <= 0)[0]; }, Attunement: r => odds({ Common: 0, Uncommon: 50, Artifact: 100 }[rare(r)[0]] ?? 80) ? odds(75) ? 'Yes' : `Yes, by a ${pick(['wizard', 'cleric', 'bard', 'paladin', 'ranger', 'spellcaster'])}` : 'No',
    Value: r => rare(r)[2] ? `${num(rare(r)[2])} gp` : 'Priceless', Creator: r => person(r.c), 'Held by': r => known(r, 'Held by', () => odds(30) ? 'Nobody, for now' : person(r.c)), 'Found at': r => known(r, 'Found at', () => land(r.c))
  },
  creature: {
    'Creature type': () => pick(Object.keys(BEASTS)), CR: () => pick(CR), AC: r => String(Math.min(21, 11 + Math.floor(crn(r) / 3) + d(4))), HP: r => String(Math.round((HP[cr(r)] || (crn(r) < .125 ? 4 : 15 + 15 * crn(r))) * (85 + d(30)) / 100)), 'Initiative bonus': () => String(d(6) - 1),
    Size: r => is(r.v['Creature type'], 'Giant') ? pick(['Large', 'Huge']) : is(r.v['Creature type'], 'Humanoid') ? 'Medium' : pick(SIZES), Alignment: r => /^(beast|ooze|plant|construct)$/i.test(shown(r.v['Creature type']).trim()) ? 'Unaligned' : pick(/^(fiend|undead|aberration)$/i.test(shown(r.v['Creature type']).trim()) ? ALIGN.slice(6) : is(r.v['Creature type'], 'Celestial') ? ALIGN.slice(0, 3) : ALIGN),
    Languages: r => TONGUE[up(shown(r.v['Creature type']).trim().toLowerCase() || 'x')] || 'None', Habitat: r => known(r, 'Habitat', () => pick(HABITAT))
  },
  event: {
    Kind: () => pick(EVENTS)[0], Year: r => r.year === null ? '' : String(r.year - year()), Lasts: r => (EVENTS.find(e => is(r.v.Kind, e[0])) || pick(EVENTS))[2].replace('1 night', '1 day'), Where: r => known(r, 'Where', () => land(r.c)),
    Who: r => known(r, 'Who', () => `${person(r.c)} and ${fill(pick(r.c.groups).split('>')[1], r)}`), Cause: r => /festival|wedding|coronation|discovery/i.test(shown(r.v.Kind)) ? pick(['An old vow', 'A good year, for once', 'A dream that three people had', 'Peace, finally', 'A wager']) : pick(CAUSES), Outcome: r => pick(/festival|wedding|coronation|discovery/i.test(shown(r.v.Kind)) ? GOOD_DAY : ENDS)
  },
  lore: { Subject: () => pick(LORE)[0] }
};
// What follows from a fact is rolled again with it. '' is the name
const AFTER = { npc: { Ancestry: ['Age', 'Alive or dead', 'Languages'] }, place: { Kind: ['Government', 'Ruler', 'Population', 'Peoples', 'Trade'], Government: ['Ruler'] }, faction: { Kind: [''] }, deity: { Portfolio: ['Titles', 'Worshipers'] }, item: { Kind: [''], Rarity: ['Attunement', 'Value'] }, creature: { 'Creature type': ['Size', 'Alignment', 'Languages', ''], CR: ['AC', 'HP'] }, event: { Kind: ['Lasts', 'Cause', 'Outcome', ''] }, lore: { Subject: [''] } };
const HOLLOW = r => r.type === 'event' && r.year === null ? ['Year'] : []; // nothing sensible to roll without a calendar
const FITS = { faction: r => [...r.c.groups, ...GROUPS], event: () => EVENTS.map(e => e.join('>')), lore: () => LORE.map(e => e.join('>')) };

const NAME = {
  npc: r => person(r.c, r.g), place: r => land(r.c),
  faction: r => named(r, 'Kind'), event: r => named(r, 'Kind'), lore: r => named(r, 'Subject'),
  deity: r => !r.c.faerun && odds(60) ? pick(r.c.gods) : `${given(r.c)} of the ${goal(r)[3]}`,
  quest: r => fill(pick(QUESTS), r).replace('{0}', () => title(pick(ROLES))),
  item: r => { const k = title(shown(r.v.Kind).split(',')[0].trim() || (r.v.Kind = pick(r.c.gear))); return fill(pick(ITEMS), r).replace('{0}', () => k).replace('{1}', () => given(r.c)); },
  creature: r => { const t = Object.keys(BEASTS).find(x => is(r.v['Creature type'], x)) || (r.v['Creature type'] = pick(Object.keys(BEASTS))); return `${odds(50) ? land(r.c) : title(pick(L('ash|pale|black|hollow|salt|thorn|frost|blind|red|grave')))} ${pick(L(BEASTS[t]))}`; }
};
function named(r, k) { const l = FITS[r.type](r), own = l.filter(x => is(r.v[k], x.split('>')[0])), x = pick(own.length ? own : l).split('>'); if (!shown(r.v[k]).trim()) r.v[k] = x[0]; return fill(x[1], r); }

export const facts = type => Object.keys(MAKE[type] || {});
export const can = (type, k) => k === '' ? !!NAME[type] : !!MAKE[type]?.[k];
export const after = (type, k) => AFTER[type]?.[k] || [];
// A value for one fact, or for the name when k is ''. Tries to differ from what is there now
export function roll(r, k) { const f = k === '' ? NAME[r.type] : MAKE[r.type]?.[k]; if (!f || HOLLOW(r).includes(k)) return ''; let x; for (let i = 0; i < 12; i++) { x = f(r); if (x !== (k === '' ? r.name : r.v[k])) break; } return x; }
export const text = shown;
