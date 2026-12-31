// The stronghold game: what players can order, what happens in between, and how a turn comes out. Nothing here draws or sends
// anything. The game is one document per campaign, kind `game`, kept with the private notes:
//   turn, when: { label, day, like }        the turn being played. day: the calendar day it begins, when there is a calendar
//   holds:   { id, n, locked, gold, supplies, walls, ready, parts: [{ id, t, lv, work }], units: [{ id, n, xp }], boons: [{ id, t }] }
//   players: { id, n, char, key, at: { hold id: 'owner' or 'guest' } }
//   orders:  { player id: { turn, hold, order, pick, note, at, gm } }    log: turns already played
//   draft:   { turn, rolls: { player id: d20 }, events: { hold id: event id }, words: { hold id: text } }    a turn being looked over
// The numbers are this app's own placeholders. The GM changes them to match the rulebook at the table, in the app, where they stay private.
import * as Cal from './calendar.js';
import helper from './helper.js';
export const PARTS = { keep: 'Keep', tower: 'Tower', temple: 'Temple', house: 'Establishment' };
export const GRADES = ['Green', 'Regular', 'Seasoned', 'Veteran', 'Elite'];
export const COSTS = { raise: ['Raise a unit', 500], drill: ['Drill a unit', 200], study: ['Research', 250], vigil: ['Hold a vigil', 100], intel: ['Gather intelligence', 100], mend: ['Repair the walls', 150], invite: ['Welcome a follower', 200], build: ['Build, for each level aimed at', 1000], land: ['Work the land earns, for each level of the best part', 150], trade: ['Do business earns, for each level of the establishment', 300], rent: ['Steady income each season', 100], upkeep: ['Upkeep of each unit, each season', 50], off: ['Percent off units, for each level of the keep', 10] };
const int = (v, a, b, or) => { v = v === '' || v === null ? NaN : Math.floor(+v); return Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : or; }, list = l => (Array.isArray(l) ? l : []).filter(x => x?.id), word = (s, or) => String(s ?? '').trim() || or;
export const WALLS = 10, STORES = 20;

export function ready(g) { // a copy with anything missing or odd put right
  const costs = Object.fromEntries(Object.entries(COSTS).map(([k, [, n]]) => [k, int(g.costs?.[k], 0, k === 'off' ? 20 : 1e6, n)]));
  const holds = list(g.holds).map(h => ({ id: h.id, n: word(h.n, 'The stronghold'), locked: !!h.locked, gold: int(h.gold, 0, 1e7, 0), supplies: int(h.supplies, 0, STORES, 0), walls: int(h.walls, 0, WALLS, WALLS), ready: !!h.ready,
    parts: list(h.parts).map(p => ({ id: p.id, t: PARTS[p.t] ? p.t : 'keep', lv: int(p.lv, 1, 5, 1), work: int(p.work, 0, 5, 0) })), units: list(h.units).map(u => ({ id: u.id, n: word(u.n, 'Unit'), xp: int(u.xp, 0, 4, 0) })), boons: list(h.boons).map(b => ({ id: b.id, t: word(b.t, '') })).filter(b => b.t) }));
  const players = list(g.players).map(p => ({ id: p.id, n: word(p.n, 'Player'), char: word(p.char, ''), key: p.key || '', at: Object.fromEntries(holds.filter(h => ['owner', 'guest'].includes(p.at?.[h.id])).map(h => [h.id, p.at[h.id]])) }));
  const turn = int(g.turn, 1, 1e6, 1); return { ...g, turn, when: g.when?.label ? g.when : { label: `Turn ${turn}` }, costs, holds, players, log: list(g.log), orders: Object.fromEntries(Object.entries(g.orders || {}).filter(([id, o]) => o?.turn === turn && players.some(p => p.id === id))), draft: g.draft?.turn === turn ? g.draft : null };
}

// ---- turns are seasons of the campaign's calendar
export function seasonAt(c, n) { // n: any day in it
  const q = c && Cal.season(c, n); if (!q) return null; const from = Cal.date(c, q.from); return { label: `${q.s.n}, from ${Cal.text(c, from)}`, day: q.from, like: q.s.like };
}
export const first = c => (c && seasonAt(c, Cal.number(c, c.now))) || { label: 'Turn 1' };
export function after(c, g) { const q = c && Number.isFinite(g.when.day) && Cal.season(c, g.when.day); return (q && q.to !== null && seasonAt(c, q.to)) || { label: `Turn ${g.turn + 1}` }; }
export const early = (c, g) => !!c && Number.isFinite(g.when.day) && Cal.number(c, c.now) < after(c, g).day; // the season on the calendar is not over yet

// ---- orders
const part = (h, t) => h.parts.filter(p => p.t === t).sort((a, b) => b.lv - a.lv)[0], best = h => Math.max(1, ...h.parts.map(p => p.lv)), cut = (h, c, n) => Math.round(n * (1 - Math.min(.9, (part(h, 'keep')?.lv || 0) * c.off / 100)));
const cold = g => g.when.like === 'winter', TROOPS = { foot: 'Infantry', bows: 'Archers', horse: 'Cavalry' }, STUDY = { spell: 'Strengthen a spell', lore: 'Study a mystery', craft: 'Make something' };
// n: the name. part: only with this part. as: who may give it. cost(h, c). picks(h). off(h): why not now. run(h, x) changes the stronghold and says what happened.
// x: { who, pick, luck, c, g, id }. luck: -1 badly, 0 as hoped, 1 better than hoped
const O = {
  __proto__: null,
  raise: { n: 'Raise a unit', part: 'keep', say: 'Recruit soldiers to defend the walls and march with you.', cost: (h, c) => cut(h, c, c.raise), picks: () => Object.entries(TROOPS), run(h, x) {
    const xp = Math.max(0, Math.min(4, (part(h, 'keep').lv >= 3 ? 1 : 0) + x.luck)), kind = TROOPS[x.pick], same = h.units.filter(u => u.n.startsWith(kind)).length; h.units.push({ id: x.id, n: same ? `${kind} ${same + 1}` : kind, xp });
    return [`${x.who} put out a call for recruits, and only untried hands answered.`, `${x.who} put out a call for recruits, and enough good hands answered.`, `${x.who} put out a call for recruits, and old soldiers came out of retirement for it.`][x.luck + 1] + ` ${h.units.at(-1).n} joined, ${GRADES[xp].toLowerCase()}.`; } },
  drill: { n: 'Drill a unit', part: 'keep', say: 'Train one of your units, so it fights better.', cost: (h, c) => cut(h, c, c.drill), picks: h => h.units.filter(u => u.xp < 4).map(u => [u.id, `${u.n}, ${GRADES[u.xp].toLowerCase()} now`]), off: h => !h.units.length ? 'There are no units to train yet.' : h.units.every(u => u.xp > 3) ? 'Every unit is as good as it gets.' : '', run(h, x) {
    const u = h.units.find(y => y.id === x.pick); if (!u) return `${x.who} came to drill a unit that was no longer there.`; if (x.luck < 0) { const back = Math.floor(x.paid / 2); h.gold += back; return `${x.who} drilled ${u.n} until sickness went through the barracks. They are no better for it, but half the gold is left.`; }
    u.xp = Math.min(4, u.xp + 1 + x.luck); return `${x.who} drilled ${u.n} ${x.luck ? 'harder than anyone thought they could bear' : 'from first light to supper'}. They are ${GRADES[u.xp].toLowerCase()} now.`; } },
  study: { n: 'Research in the tower', part: 'tower', say: 'Spend the season on magic. What you learn is used at the table.', cost: (h, c) => c.study, picks: () => Object.entries(STUDY), run(h, x) {
    if (x.luck < 0) { h.gold += Math.floor(x.paid / 2); return `${x.who} was close to an answer when the notes caught fire. Half the gold is left, and most of the eyebrows.`; }
    const t = { spell: 'a stronger version of one spell', lore: 'the answer to one question', craft: 'one thing made in the tower' }[x.pick]; h.boons.push({ id: x.id, t: `${x.who}’s research: ${t}${x.luck ? ', better than planned' : ''}` }); return `The tower windows were lit all season. ${x.who} came down with ${t}${x.luck ? ', and it came out better than planned' : ''}.`; } },
  vigil: { n: 'Hold a vigil in the temple', part: 'temple', say: 'Ask for your god’s favor. It helps you at the table.', cost: (h, c) => c.vigil, run(h, x) {
    if (x.luck < 0) return `${x.who} kept vigil in the temple, night after night, and heard only the wind.`; h.boons.push({ id: x.id, t: x.luck ? `A clear sign of favor for ${x.who}` : `A sign of favor for ${x.who}` }); return `${x.who} kept vigil in the temple. ${x.luck ? 'On the last night every candle lit itself.' : 'Toward the end, the bell rang once with nobody near it.'}`; } },
  intel: { n: 'Gather intelligence', part: 'house', say: 'Send people to listen in the right rooms.', cost: (h, c) => c.intel, run(h, x) { if (x.luck < 0) return `${x.who}’s people asked too many questions and had to leave town quickly.`; h.boons.push({ id: x.id, t: `${x.luck ? 'Two secrets' : 'A secret'} from ${x.who}’s people` }); return `${x.who}’s people came back with ${x.luck ? 'two secrets' : 'a secret'} worth knowing.`; } },
  trade: { n: 'Do business', part: 'house', say: 'Bring in gold, with few questions asked.', gain: (h, c) => `Brings in about ${(part(h, 'house').lv * c.trade).toLocaleString('en')} gp`, run(h, x) { const n = Math.round(part(h, 'house').lv * x.c.trade * [.5, 1, 1.5][x.luck + 1]); h.gold += n; return `${x.who} did ${['slow', 'good', 'remarkable'][x.luck + 1]} business and brought in ${n.toLocaleString('en')} gp.`; } },
  land: { n: 'Work the land', say: 'Bring in gold, or fill the storerooms.', picks: () => [['gold', 'For gold'], ['food', 'For supplies']], gain: (h, c, g) => `Brings in about ${Math.round(best(h) * c.land * (cold(g) ? .5 : 1)).toLocaleString('en')} gp, or ${cold(g) ? 2 : 4} supplies`, run(h, x) {
    if (x.pick === 'food') { const n = (cold(x.g) ? 2 : 4) + x.luck; h.supplies = Math.min(STORES, h.supplies + n); return `${x.who} saw to the ${cold(x.g) ? 'traps and the ice fishing' : 'fields and the herds'}, and ${n} supplies went into the storerooms.`; }
    const n = Math.round(best(h) * x.c.land * (cold(x.g) ? .5 : 1) * [.6, 1, 1.4][x.luck + 1]); h.gold += n; return `${x.who} saw to the ${cold(x.g) ? 'woodcutters and the mill' : 'farms and the market'}, which brought in ${n.toLocaleString('en')} gp.`; } },
  mend: { n: 'Repair the walls', say: 'Strong walls keep trouble out.', cost: (h, c) => c.mend, off: h => h.walls >= WALLS ? 'The walls are whole.' : '', run(h, x) { const n = Math.min(WALLS - h.walls, 3 + x.luck); h.walls += n; return n ? `${x.who} had the masons on the walls all season. ${h.walls === WALLS ? 'They are whole again.' : 'They stand firmer now.'}` : `${x.who} sent for masons, but the walls were already whole.`; } },
  invite: { n: 'Welcome a follower', say: 'Send word that you need good people. See who comes at the table.', cost: (h, c) => c.invite, run(h, x) { if (x.luck < 0) return `${x.who} sent word far and wide. Whoever was coming has not arrived.`; h.boons.push({ id: x.id, t: `A follower is on the way for ${x.who}${x.luck ? ', and seems promising' : ''}` }); return `${x.who} sent word far and wide, and someone is on the way.`; } },
  scout: { n: 'Send out scouts', say: 'A warning in time halves the harm from trouble this season.', run(h, x) { h.ready = true; return `${x.who} kept scouts on the roads all season.`; } },
  build: { n: 'Build', say: 'Work toward the next level. Each level takes as many builds as its number.', cost: (h, c) => c.build * Math.min(5, 1 + Math.min(...h.parts.filter(p => p.lv < 5).map(p => p.lv))), costs: 'From', picks: h => h.parts.filter(p => p.lv < 5).map(p => [p.id, `${PARTS[p.t]}, to level ${p.lv + 1} (${p.work} of ${p.lv + 1} done)`]), hide: h => h.parts.every(p => p.lv > 4), pay: (h, c, pick) => c.build * ((h.parts.find(p => p.id === pick)?.lv || 0) + 1), run(h, x) {
    const p = h.parts.find(y => y.id === x.pick); if (!p || p.lv > 4) { h.gold += x.paid; return `${x.who} found nothing left to build there, so the gold stayed in the chest.`; } p.work += x.luck < 0 ? 0 : 1 + x.luck; if (x.luck < 0) { h.gold += Math.floor(x.paid / 2); return `Bad ground held up ${x.who}’s builders. Half the gold is left.`; }
    if (p.work > p.lv) { p.lv++; p.work = 0; return `${x.who}’s builders took down the last scaffold. The ${PARTS[p.t].toLowerCase()} is level ${p.lv} now.`; } return `${x.who}’s builders are ${p.work} of ${p.lv + 1} parts of the way to a level ${p.lv + 1} ${PARTS[p.t].toLowerCase()}.`; } },
  // for guests, who spend no gold
  forage: { n: 'Hunt and forage', as: 'guest', say: 'Bring something back for the storerooms.', gain: () => 'Adds about 2 supplies', run(h, x) { const n = 2 + x.luck; h.supplies = Math.min(STORES, h.supplies + n); return `${x.who} went hunting for the kitchen and brought back ${n} ${n === 1 ? 'supply' : 'supplies'}.`; } },
  hands: { n: 'Lend a hand with repairs', as: 'guest', say: 'Carry stone for the masons.', gain: () => 'Mends the walls a little', off: h => h.walls >= WALLS ? 'The walls are whole.' : '', run(h, x) { h.walls = Math.min(WALLS, h.walls + 1 + Math.max(0, x.luck)); return `${x.who} carried stone for the masons, and the walls are better for it.`; } },
  watch: { n: 'Keep watch', as: 'guest', say: 'A warning in time halves the harm from trouble this season.', run(h, x) { h.ready = true; return `${x.who} kept watch from the highest window.`; } },
  // while monsters hold it
  spy: { n: 'Spy on it', as: 'locked', say: 'Learn something about what lives there before you go in.', run(h, x) { if (x.luck < 0) return `${x.who} watched from the trees until something watched back.`; h.boons.push({ id: x.id, t: `${x.luck ? 'Two things' : 'One thing'} ${x.who} learned about what holds it` }); return `${x.who} lay in the wet grass for days and learned ${x.luck ? 'two things' : 'something'} about what holds it.`; } }
};
export const orderName = (id, pick, h) => { const o = O[id]; if (!o) return ''; const p = pick && o.picks?.(h).find(x => x[0] === pick)?.[1]; return o.n + (p ? `: ${p.replace(/,.*/, '')}` : ''); };
function offered(g, p, h) { // what one player may order at one stronghold
  const as = p.at[h.id], c = g.costs; if (!as || (h.locked && as !== 'owner')) return [];
  return Object.entries(O).filter(([, o]) => h.locked ? o.as === 'locked' : (o.as || 'owner') === as && (!o.part || part(h, o.part)) && !o.hide?.(h)).map(([id, o]) => {
    const cost = o.cost?.(h, c) || 0, off = o.off?.(h) || (cost > h.gold ? `Costs ${cost.toLocaleString('en')} gp, more than the treasury holds.` : ''), picks = (o.picks?.(h) || []).map(([id, n]) => ({ id, n }));
    return { id, n: o.n, say: o.say, group: o.part ? PARTS[o.part] : '', cost: cost ? `${o.costs ? o.costs + ' ' : ''}${cost.toLocaleString('en')} gp` : o.gain?.(h, c, g) || 'Free', ...(off ? { off } : {}), ...(picks.length ? { picks } : {}) };
  });
}

// What one player sees, which is all their link can open. The GM's own numbers, other links and other strongholds are not in it
export function view(raw, id) {
  const g = ready(raw), p = g.players.find(x => x.id === id); if (!p) return null; const last = g.log[0];
  return { turn: g.turn, label: g.when.label, me: { id, n: p.n, char: p.char }, holds: g.holds.filter(h => p.at[h.id]).map(h => ({ id: h.id, n: h.n, as: p.at[h.id], locked: h.locked, gold: h.gold, supplies: h.supplies, walls: h.walls, parts: h.parts.map(({ t, lv }) => ({ t, lv })), units: h.units.map(u => ({ n: u.n, xp: u.xp })), boons: h.boons.map(b => b.t),
    crew: g.players.filter(x => x.at[h.id]).map(x => ({ id: x.id, n: x.char || x.n })), orders: offered(g, p, h), story: g.log.slice(0, 6).flatMap(t => { const s = t.holds.find(x => x.id === h.id); return s?.text ? [{ label: t.label, text: s.text, delta: s.delta || {}, now: t === last }] : []; }) })) };
}
export const fits = (g, id, move) => helper.fits(view(g, id), move);

// ---- what happens in between. `like`: only in these seasons. Harm is halved for a stronghold that was warned
const E = [
  ['peddler', 'A peddler at the gate', 'A peddler sheltered for three nights and paid in goods.', { supplies: 2 }],
  ['tax', 'Grateful villages', 'Two villages sent what they could, thankful for safe roads.', { gold: 200 }],
  ['prints', 'Giant footprints', 'Huge footprints crossed the far pasture in the night, and a barn was gone in the morning.', { supplies: -2 }],
  ['boulder', 'Boulders in the night', 'Somebody very large threw boulders at the walls until dawn, then lost interest.', { walls: -3 }],
  ['deserter', 'Strangers with swords', 'A band of soldiers without a lord asked to stay. They are rough, but willing.', { unit: 'Sellswords' }],
  ['raid', 'A raid on the stores', 'Raiders came for the storerooms and got further than they should have.', { supplies: -3, gold: -100 }],
  ['wedding', 'A wedding in the hall', 'Two of the household married, and everyone gave more than they could afford.', { gold: -100, boon: 'The household is in high spirits' }],
  ['wyvern', 'Wings over the towers', 'Something with a barbed tail nested on the roof and took half the slates with it.', { walls: -2 }],
  ['vein', 'Silver in the stream', 'Children found silver in the stream. The stream has never been so popular.', { gold: 400 }],
  ['bard', 'A song that travels', 'A bard wrote a song about the place. It is not accurate, but it is catchy.', { boon: 'A song has made you known' }],
  ['thief', 'Light fingers', 'The new clerk was very good with numbers, and left with some of them.', { gold: -250 }],
  ['refugees', 'People on the road', 'Families driven from their farms came to the gate. Nobody was turned away.', { supplies: -2, boon: 'The people you took in owe you a kindness' }],
  ['cellar', 'A door behind the barrels', 'A wall in the cellar fell in, and behind it was a door that nobody had drawn on any plan.', { boon: 'An unopened door in the cellar' }],
  ['quiet', 'A quiet season', 'Nothing happened worth writing down, which the steward wrote down.', {}],
  ['harvest', 'A fat harvest', 'The barns were so full that the cats complained.', { supplies: 4 }, ['autumn', 'summer']],
  ['drought', 'Dry wells', 'The wells ran low and the gardens went brown.', { supplies: -3 }, ['summer', 'dry']],
  ['fair', 'The summer fair', 'The fair filled the outer yard, and the tolls filled the chest.', { gold: 300 }, ['summer', 'spring']],
  ['snow', 'Snowed in', 'Snow closed the road for weeks, and the household ate through the stores.', { supplies: -2 }, ['winter']],
  ['wolves', 'Wolves at the wall', 'Hungry wolves circled the walls every night. The watch learned to sleep standing up.', { supplies: -1 }, ['winter']],
  ['aurora', 'Lights in the north', 'Green light hung over the towers for nine nights, and people swore it spoke.', { boon: 'Something was said by the lights in the north' }, ['winter']],
  ['flood', 'The river rises', 'Meltwater took the footbridge and a corner of the outer wall.', { walls: -2 }, ['spring', 'wet']],
  ['foals', 'Foals and lambs', 'It was a good spring for the herds.', { supplies: 3 }, ['spring']],
  ['storm', 'The great storm', 'Wind took the weathercock, two chimneys and a good stretch of battlement.', { walls: -3 }, ['autumn', 'wet']]
].map(([id, n, text, does, like]) => ({ id, n, text, does, like }));
export const eventsFor = g => E.filter(e => !e.like || !g.when?.like || e.like.includes(g.when.like));
export const does = e => Object.entries(e.does).map(([k, v]) => k === 'boon' ? 'something for the table' : k === 'unit' ? 'a new unit' : `${v > 0 ? '+' : '−'}${Math.abs(v)} ${k === 'gold' ? 'gp' : k}`).join(', ') || 'no change';
export function draw(raw, h, rnd = Math.random, not = '') { // an event for a stronghold, not one it had lately
  const g = ready(raw), had = new Set(g.log.slice(0, 5).flatMap(t => t.holds.filter(x => x.id === h).map(x => x.event))), l = eventsFor(g).filter(e => e.id !== not && !had.has(e.id)); return (l.length ? l : E)[Math.floor(rnd() * (l.length || E.length))].id;
}
export function begin(raw, rnd = Math.random) { const g = ready(raw); return { turn: g.turn, rolls: Object.fromEntries(g.players.map(p => [p.id, 1 + Math.floor(rnd() * 20)])), events: Object.fromEntries(g.holds.filter(h => !h.locked).map(h => [h.id, draw(g, h.id, rnd)])), words: {} }; }

// Plays the turn from the dice and events in the draft. The same draft always comes out the same way, so it can be looked over first
export function play(raw) {
  const g = ready(raw), d = g.draft || { rolls: {}, events: {} };
  return g.holds.map(was => {
    const h = structuredClone(was), lines = []; h.ready = false;
    for (const p of g.players) {
      const m = g.orders[p.id]; if (m?.hold !== h.id || !p.at[h.id]) continue; const o = O[m.order], as = h.locked ? 'locked' : p.at[h.id]; if (!o || (o.as || 'owner') !== as || (o.part && !part(h, o.part))) continue;
      const who = p.char || p.n, r = d.rolls[p.id] || 10, luck = r <= 3 ? -1 : r >= 18 ? 1 : 0, paid = o.pay ? o.pay(h, g.costs, m.pick) : o.cost?.(h, g.costs) || 0;
      if (paid > h.gold) { lines.push(`${who} meant to ${o.n[0].toLowerCase() + o.n.slice(1)}, but the treasury could not cover it.`); continue; }
      h.gold -= paid; lines.push(o.run(h, { who, pick: m.pick, luck, c: g.costs, g, paid, id: `t${g.turn}${p.id}` }));
    }
    let event = '';
    if (!h.locked) {
      const e = E.find(x => x.id === d.events?.[h.id]); 
      if (e) {
        event = e.id; const { gold = 0, supplies = 0, walls = 0, unit, boon } = e.does, soft = v => v < 0 && h.ready ? Math.ceil(v / 2) : v, bad = [gold, supplies, walls].some(v => v < 0); lines.push(e.text + (bad && h.ready ? ' The warning came in time, so it could have been much worse.' : ''));
        h.gold = Math.max(0, h.gold + soft(gold)); h.supplies = Math.max(0, Math.min(STORES, h.supplies + soft(supplies))); h.walls = Math.max(0, Math.min(WALLS, h.walls + soft(walls)));
        if (unit) h.units.push({ id: `t${g.turn}u${h.id}`, n: unit, xp: 1 }); if (boon) h.boons.push({ id: `t${g.turn}e${h.id}`, t: boon });
      }
      h.gold += g.costs.rent; const due = h.units.length * cut(h, g.costs, g.costs.upkeep), eat = 1 + Math.ceil(h.units.length / 2) + (cold(g) ? 1 : 0), short = h.gold < due || h.supplies < eat;
      const why = h.gold < due ? 'pay' : 'food'; h.gold = Math.max(0, h.gold - due); h.supplies = Math.max(0, h.supplies - eat);
      if (short && h.units.length) { const u = [...h.units].sort((a, b) => a.xp - b.xp)[0]; if (u.xp) { u.xp--; lines.push(`There was not enough ${why} to go around, and the best of ${u.n} drifted away. They are ${GRADES[u.xp].toLowerCase()} now.`); } else { h.units.splice(h.units.indexOf(u), 1); lines.push(`There was not enough ${why} to go around, and ${u.n} left.`); } }
      else if (short) lines.push('The storerooms are empty, and the household is living on soup.');
    }
    h.ready = false; if (!lines.length) lines.push(h.locked ? 'Smoke still rises from chimneys that should be cold.' : 'The household kept things running.');
    return { h, event, text: d.words?.[h.id] ?? lines.join('\n'), delta: { gold: h.gold - was.gold, supplies: h.supplies - was.supplies, walls: h.walls - was.walls } };
  });
}
export function finish(raw, next) { // the fields that change when a turn is over
  const g = ready(raw), out = play(g); return { turn: g.turn + 1, when: next, holds: out.map(x => x.h), orders: {}, draft: null, log: [{ id: 't' + g.turn, turn: g.turn, label: g.when.label, holds: out.map(({ h, event, text, delta }) => ({ id: h.id, event, text, delta })) }, ...g.log].slice(0, 12) };
}
