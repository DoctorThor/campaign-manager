// The weather at a place on a day of the campaign's calendar. Nothing is stored: the same place, climate and day always give
// the same weather, on every device, and days next to each other are alike. "Roll again" only counts how often one day was
// rolled (`wx` on the place, by date). A place names its climate in its Climate field, or follows the place in its Region field.
import { season } from './calendar.js';
// Four numbers are winter, spring, summer, autumn. t: mean temperature, °C. wet: chance of rain or snow.
// swing: from the mean to the day's high or low. vary: how far one day strays from the next. wind, fog, storm: 0 to 1
const climate = (n, hint, t, wet, swing, vary, wind, fog, storm, x) => ({ n, hint, t, wet, swing, vary, wind, fog, storm, ...x });
export const CLIMATES = [
  climate('Arctic', 'ice all year', [-28, -16, 2, -13], [.25, .25, .35, .35], 4, 5, .65, .08, 0),
  climate('Subarctic', 'long winters', [-18, 0, 14, 0], [.3, .3, .4, .4], 6, 5, .4, .06, .1),
  climate('Continental', 'cold winters', [-7, 8, 22, 9], [.3, .35, .35, .3], 6, 5, .45, .05, .4),
  climate('Temperate', 'mild seasons', [3, 11, 20, 12], [.4, .38, .3, .4], 5, 3.5, .4, .08, .25),
  climate('Rainy coast', 'wet and foggy', [6, 10, 16, 11], [.65, .5, .4, .6], 3, 2.5, .6, .14, .1),
  climate('Mediterranean', 'dry summers', [10, 15, 25, 18], [.35, .22, .04, .25], 5.5, 3, .4, .04, .2),
  climate('Subtropical', 'humid summers', [11, 19, 28, 20], [.32, .35, .45, .3], 5, 3, .4, .06, .6),
  climate('Grassland', 'dry and windy', [-4, 9, 24, 10], [.15, .22, .2, .15], 8, 5, .7, .02, .5),
  climate('Savanna', 'one rainy season', [21, 26, 28, 26], [.04, .25, .6, .3], 7, 2, .4, .01, .6),
  climate('Rainforest', 'always hot, wet', [26, 27, 27, 27], [.6, .65, .7, .7], 4, 1.2, .2, .1, .6),
  climate('Desert', 'burning days', [13, 22, 33, 24], [.04, .03, .02, .03], 9, 3, .43, 0, .4, { sand: true }),
  climate('Cold desert', 'icy winters', [-8, 8, 23, 8], [.07, .07, .06, .05], 9, 5, .5, .01, .2, { sand: true }),
  climate('High mountains', 'often snow', [-12, -3, 8, -2], [.45, .45, .4, .4], 5, 4, .75, .15, .2),
  climate('Underground', 'always the same', [12, 12, 12, 12], [0, 0, 0, 0], 1, 1, 0, 0, 0, { deep: true })
];
const by = new Map(CLIMATES.map(c => [c.n.toLowerCase(), c]));
export const climateOf = s => by.get(String(s ?? '').trim().toLowerCase()) || null;

// ---- chance that comes out the same every time
function rnd(...k) { // 0 up to 1, from any words and numbers
  let h = 0x811c9dc5; for (const ch of k.join('|')) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193);
  h = Math.imul(h ^ h >>> 16, 0x85ebca6b); h = Math.imul(h ^ h >>> 13, 0xc2b2ae35); return ((h ^ h >>> 16) >>> 0) / 2 ** 32;
}
function lasting(seed, tag, n) { for (let i = 0; i < 12; i++, n--) if (rnd(seed, tag, 'new', n) > .45) break; return rnd(seed, tag, n); } // often the same as the day before
const drift = (seed, n) => [0, 1, 2, 3].reduce((a, i) => a + rnd(seed, 'warm', n - i), -2) / .8; // moves slowly, mostly between -1.5 and 1.5

// ---- the time of year
const at = (c, like) => { const i = ['winter', 'spring', 'summer', 'autumn'].indexOf(like), mean = l => l.reduce((a, b) => a + b) / 4;
  return i >= 0 ? [c.t[i], c.wet[i]] : like === 'wet' ? [mean(c.t), Math.min(.85, Math.max(...c.wet) * 1.2)] : like === 'dry' ? [mean(c.t), Math.min(...c.wet) * .6] : [mean(c.t), mean(c.wet)]; };
function norm(cal, c, n) { // what is usual on this day: the middle of a season is most like itself, and its ends lean towards its neighbours
  const q = season(cal, n); if (!q) return at(c, ''); const here = at(c, q.s.like); if (q.to === null) return here;
  const mid = (q.from + q.to - 1) / 2, o = season(cal, n < mid ? q.from - 1 : q.to); if (!o || o.to === null || n === mid) return here;
  const k = Math.abs(n - mid) / Math.abs((o.from + o.to - 1) / 2 - mid), there = at(c, o.s.like); return here.map((v, i) => v + (there[i] - v) * k);
}

const WINDS = ['No wind', 'A light breeze', 'A fresh wind', 'Strong wind', 'A gale'], FROM = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const DEEP = [['Still, dry air', 'cave'], ['Damp air', 'cave'], ['Water dripping from above', 'cave'], ['Low mist along the floor', 'fog'], ['A cold draught', 'cave']];
const F = c => Math.round(c * 9 / 5 + 32); export const celsius = f => Math.round((f - 32) * 5 / 9);

// seed: the place. n: the number of the day. again: how often this day was rolled again
export function weather(cal, c, seed, n, again = 0) { // { n: words, icon, hi, lo: °F, wind, notes: [[name, rule]] }
  const s = again ? `${seed} ${n} ${again}` : seed, r = tag => rnd(s, tag, n), [mean, p] = norm(cal, c, n), t = mean + drift(s, n) * c.vary, notes = [];
  if (c.deep) { const [name, icon] = DEEP[Math.floor(lasting(s, 'deep', n) * DEEP.length)]; return { n: name, icon, hi: F(t + c.swing), lo: F(t - c.swing), wind: '', notes }; }
  const u = lasting(s, 'sky', n), wet = u < p, hard = wet && r('hard') > .68, light = wet && r('hard') < .35, clear = (u - p) / (1 - p), damp = Math.min(1, p * 2), fair = clear > .25 + .5 * damp; // dry places have the clearest skies
  const w = r('wind') * (.35 + c.wind) + (hard ? .2 : 0), wind = w > .98 ? 4 : w > .76 ? 3 : w > .42 ? 2 : w > .14 ? 1 : 0, blow = wind > 2;
  const hi = F(t + c.swing * (wet ? .5 : fair ? 1.15 : .8)), lo = F(t - c.swing * (wet ? .6 : fair ? 1.15 : .8)), snow = t < 0, sleet = !snow && t < 2, storm = hard && t > 12 && r('storm') < c.storm, fog = !wet && wind < 2 && r('fog') < c.fog * 1.6, sand = c.sand && !wet && blow;
  const [name, icon] = storm ? ['Thunderstorm', 'storm'] : wet ? snow ? hard && blow ? ['Blizzard', 'snow'] : [hard ? 'Heavy snow' : light ? 'Light snow' : 'Snow', 'snow'] : sleet ? [hard ? 'Heavy sleet' : 'Sleet', 'snow'] : [hard ? 'Heavy rain' : light ? 'Drizzle' : 'Rain', 'rain']
    : sand ? ['Sandstorm', 'wind'] : fog ? [t < 0 ? 'Freezing fog' : 'Fog', 'fog'] : fair ? ['Clear sky', 'sun'] : clear > .05 + .25 * damp ? ['Some clouds', 'part'] : ['Overcast', 'cloud'];
  if (lo <= 0) notes.push(['Extreme cold', 'At 0°F or lower, a DC 10 Constitution save each hour or 1 Exhaustion level. Resistance or Immunity to Cold succeeds.']);
  if (hi >= 100) notes.push(['Extreme heat', 'At 100°F or higher without water to drink, a Constitution save each hour or 1 Exhaustion level. DC 5, and 1 more each hour. Disadvantage in Medium or Heavy armor. Resistance or Immunity to Fire succeeds.']);
  if (hard) notes.push(['Heavy precipitation', `Lightly Obscured, with Disadvantage on Wisdom (Perception) checks.${snow || sleet ? '' : ' Open flames go out.'}`]);
  if (blow) notes.push(['Strong wind', `Disadvantage on ranged weapon attacks. Open flames go out. Anything flying must land by the end of its turn or fall.${sand ? ' The sand gives Disadvantage on Wisdom (Perception) checks.' : ''}`]);
  return { n: name, icon, hi, lo, wind: WINDS[wind] + (wind ? ` from the ${FROM[Math.floor(lasting(s, 'from', n) * 8)]}` : ''), notes };
}
