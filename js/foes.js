// Foes with a role, as Flee, Mortals! has them: minions in a fight, and whether a fight is well put together.
// Only sums and rules live here. js/views.js draws them and js/app.js acts on them.
export const ROLES = ['Leader', 'Solo', 'Support', 'Controller', 'Ambusher', 'Artillery', 'Brute', 'Skirmisher', 'Soldier', 'Minion', 'Companion', 'Retainer'];
export const roleOf = ro => { const w = String(ro || '').toLowerCase().match(/[a-z]+/g) || []; return w.includes('minion') ? 'Minion' : ROLES.find(r => r.toLowerCase() === w.find(x => ROLES.some(y => y.toLowerCase() === x))) || ''; };
export const isMinion = m => !!m && (roleOf(m.ro) === 'Minion' || (m.tr || []).some(([n]) => /^minion$/i.test(n.trim())));
export const nameOf = c => c.base || c.n; // "Goblin Lackey" of "Goblin Lackey 3"

// ---- minions
// What damage does: an attack or a failed save always fells one. Anything else has to do at least its hit points, or does nothing
export const falls = (max, n, other) => !other || n >= max;
export const more = (left, max) => left > 0 ? Math.ceil(left / Math.max(1, max)) : 0; // how many others the damage left over can fell
// The attacks minions can make together, worked out for k of them
export function together(m, k) {
  return (m?.a || []).filter(([n]) => /\bgroup attack\b/i.test(n)).flatMap(([n, d]) => {
    const t = String(d).replace(/\s+/g, ' ').replace(/−/g, '-'), b = t.match(/([+-]\d+) to hit\b/) || t.match(/Attack Roll:\W*([+-]\d+)/i), i = t.search(/\bHit:/); if (!b || i < 0) return [];
    const hit = t.slice(i + 4).replace(/^[*_\s]+/, ''), end = hit.search(/\.(?=\s|$)|, and /), first = end < 0 ? hit : hit.slice(0, end), rest = end < 0 ? '' : hit.slice(end).replace(/^(\.|, and) ?/, '');
    const dmg = first.replace(/(\d+)(?= [a-z][a-z, ]*?\bdamage\b)/gi, x => x * k);
    return [{ n: n.replace(/\s*\(group attack\)/i, '').trim(), bonus: +b[1] + k, dmg, rest: (rest && rest[0].toUpperCase() + rest.slice(1)).replace(/(\d+) (?:plus|\+) the number of [^.,;()]*? joined (?:the|this) (?:group )?attack/gi, (_, x) => String(+x + k)) }];
  });
}
// A fight's turns: minions of one stat block with the same initiative are a band and act together. `of` gives a combatant's band, or nothing
export function turns(list, of) {
  const out = []; for (const c of list) { const k = of(c), was = out.at(-1); if (k && was?.k === k && (was.l[0].init ?? null) === (c.init ?? null)) was.l.push(c); else out.push({ k, l: [c] }); } return out;
}

// ---- balance. For each level: the CR a character can take in an easy, standard and hard fight, and the highest CR to use at all
const CRS = [[.125, .125, .25, 1], [.125, .25, .5, 3], [.25, .5, .75, 4], [.5, .75, 1, 6], [1, 1.5, 2.5, 8], [1.5, 2, 3, 9], [2, 2.5, 3.5, 10], [2.5, 3, 4, 12], [3, 3.5, 4.5, 13], [3.5, 4, 5, 15], [4, 4.5, 5.5, 16], [4.5, 5, 6, 17], [5, 5.5, 6.5, 19], [5.5, 6, 7, 20], [6, 6.5, 7.5, 22], [6.5, 7, 8, 24], [7, 7.5, 8.5, 25], [7.5, 8, 9, 26], [8, 8.5, 9.5, 28], [8.5, 9, 10, 30]];
export const HARD = ['Trivial', 'Easy', 'Standard', 'Hard', 'Extreme'], POINTS = [0, 1, 2, 4, 8];
export const perFoe = cr => cr >= 9 ? 10 : cr >= 5 ? 8 : 5; // how many minions count as one creature
const row = lv => CRS[Math.max(1, Math.min(20, lv)) - 1], FRONT = ['Brute', 'Minion', 'Soldier'], BUSY = [...FRONT, 'Skirmisher'];
const an = r => (/^[AEIOU]/.test(r) ? 'an ' : 'a ') + r.toLowerCase(), some = (n, t) => `${n} ${t}${n === 1 ? '' : 's'}`;
// foes: [{ n, k (its stat block), role, cr (null when not known) }], levels: of the characters, keepers: how many of them are beasthearts
export function balance(foes, levels, keepers = 0) {
  const side = foes.filter(f => f.role === 'Companion' || f.role === 'Retainer'), l = foes.filter(f => !side.includes(f)), big = l.filter(f => f.role !== 'Minion'), mins = l.filter(f => f.role === 'Minion');
  const num = r => l.filter(f => f.role === r).length, any = rs => rs.some(num), plain = big.filter(f => !f.role).length, tips = [], tip = (ok, t) => tips.push({ ok, t });
  const mix = [...ROLES.filter(r => foes.some(f => f.role === r)).map(r => [r, foes.filter(f => f.role === r).length]), ...(plain ? [['', plain]] : [])], out = { mix, tips, side: side.length, plain, unknown: l.filter(f => f.cr == null).length };
  if (!l.length) return out;
  // who is in it
  const kinds = new Set(l.map(f => f.role)), solos = num('Solo'), lead = num('Leader') + num('Support');
  if (solos && l.length > 1) tip(false, solos > 1 ? 'Solo creatures are each built to face the whole party. Use one of them.' : 'A solo creature is built to face the whole party by itself. Leave out the others.');
  else if (solos) tip(true, 'A solo creature on its own, as it is meant to be.');
  else if (!plain && kinds.size === 1 && l.length > 1) tip(false, `Every foe is ${an([...kinds][0])}, which tends to make a slow, samey fight. Swap one or two for another role.`);
  else if (!plain && l.length === 1 && !lead) tip(null, `One ${[...kinds][0].toLowerCase()} alone. Solo creatures are the ones made to be met by themselves.`);
  else if ([...kinds].filter(Boolean).length > 1) tip(true, 'A mix of roles, so the fight has more than one thing going on.');
  if (lead > 1) tip(false, `${[num('Leader') && some(num('Leader'), 'leader'), num('Support') && some(num('Support'), 'support creature')].filter(Boolean).join(' and ')}. Use one leader or support creature, because what they give their allies adds up quickly.`);
  if (num('Controller') > 2) tip(false, `${num('Controller')} controllers. One or two is plenty, for the players and for you.`);
  if (!plain && !solos) { // someone without a role could be the one in front
    if (num('Artillery') && l.length > 1 && !any(FRONT)) tip(false, 'The artillery has nobody to stand behind. Add brutes, minions or soldiers.');
    if (num('Controller') && l.length > 1 && !any(BUSY)) tip(false, 'The controllers have nobody to keep the characters busy. Add brutes, minions, skirmishers or soldiers.');
    if (num('Ambusher') && l.length > 1 && !any(BUSY)) tip(false, 'Ambushers need others to hold the party’s attention while they hide. Add brutes, minions, skirmishers or soldiers.');
    if (lead && !any([...BUSY, 'Artillery'])) tip(false, 'The leader or support creature has nobody to strengthen. Add artillery, brutes, minions, skirmishers or soldiers.');
  }
  if (num('Ambusher')) tip(null, 'Ambushers need cover to hide in, so give the place plenty of it.');
  // how hard it is
  const n = levels.length, avg = n ? Math.floor(levels.reduce((a, b) => a + b, 0) / n) : 0; if (!n) return out;
  const helpers = Math.max(0, side.length - Math.min(keepers, side.filter(f => f.role === 'Companion').length)), all = [...levels, ...Array(helpers).fill(Math.max(1, avg - 2))], size = all.length, lv = Math.floor(all.reduce((a, b) => a + b, 0) / size), [easy, std, hard, cap] = row(lv);
  const weigh = f => f.role === 'Minion' ? (f.cr || 0) / perFoe(f.cr || 0) : f.cr || 0, cr = Math.round(l.reduce((a, f) => a + weigh(f), 0) * 1e4) / 1e4, e = 1e-6, budget = [easy, std, hard].map(x => x * size);
  Object.assign(out, { level: lv, size, cr, budget, cap });
  const alone = solos === 1 && l.length === 1 && l[0].cr != null, up = alone && l[0].cr <= 4 && l[0].cr > cap ? row(lv + (size > 5 ? 2 : 1))[3] : cap; // low solos may face a party a level or two lower
  let d; if (alone) { const g = Math.floor(up - l[0].cr) + (size > 5 ? 1 : 0); d = l[0].cr > up ? 4 : g <= 2 ? 3 : g <= 4 ? 2 : g <= 6 ? 1 : 0; out.solo = true; }
  else if (cr < budget[0] - e) d = 0; else if (cr > budget[2] + e) d = 4; else d = [3, 2, 1].reduce((a, i) => Math.abs(budget[i - 1] - cr) < Math.abs(budget[a - 1] - cr) - e ? i : a, 3);
  const over = [...new Set(l.filter(f => f.cr > (alone ? up : cap)).map(f => f.n))]; out.hard = d; out.points = POINTS[d];
  if (over.length) tip(false, `${over.join(' and ')} ${over.length > 1 ? 'are' : 'is'} above CR ${cap}, the highest to use against level ${lv}. ${over.length > 1 ? 'They hit' : 'It hits'} harder than the characters can take.`);
  if (big.length > 3 * size) tip(false, `${big.length} creatures besides minions. More than three for each character makes a fight harder than its CR says.`);
  if (mins.length) {
    const far = [...new Set(mins.filter(f => f.cr != null && Math.abs(f.cr - lv) > 2).map(f => f.n))], worth = mins.reduce((a, f) => a + 1 / perFoe(f.cr || 0), 0), most = lv > 10 ? 30 : 20;
    if (far.length) tip(null, `${far.join(' and ')}: minions work best within 2 CR of the characters’ level, which is ${lv}. ${mins.some(f => f.cr < lv - 2) ? 'Much weaker ones are easy to ignore.' : 'Much stronger ones hit too hard.'}`);
    if (worth < 1 - e) tip(false, `${some(mins.length, 'minion')} ${mins.length > 1 ? 'are' : 'is'} too few to matter. It takes ${perFoe(mins[0].cr || 0)} of these to count as one creature.`);
    if (mins.length > 5 * size) tip(false, `${mins.length} minions is more than five for each character. Give some of them another initiative, so that they do not all act at once.`);
    else if (mins.length > most) tip(false, `${mins.length} minions makes a long fight. At this level, ${lv > 10 ? '20 to 30' : '10 to 20'} works well.`);
    if (!big.length) tip(null, 'Minions are more fun with a few full creatures among them.');
  }
  return out;
}
