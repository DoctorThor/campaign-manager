// A campaign's own calendar: months, weekdays, festivals between months, leap years, seasons and moons.
// It lives on the campaign as `cal`. A date is [year, month id, day]. A day also has a number, counted from the first day
// of year 0, which is what everything is worked out with. Events are World pages of type `event`: their Year and Date
// fields say when, as text, so the timeline and the players' website need nothing else. js/views.js draws all of it.
//   months:  { id, n, len, fest, every }   fest: stands between months, outside the week. every: leap rule, 0 for none. In years
//            that divide by it a month gets one more day; a festival with a rule exists only in those years
//   week:    { id, n }                      restart: every month begins on the first weekday
//   first:   [year, weekday]                which weekday that year begins on, unless the week restarts
//   seasons: { id, n, m, d, tone, like }    lasts until the next one begins. like: which weather it has, a key of LIKES
//   moons:   { id, n, cycle, y, m, d, tone }  full on that date, then every `cycle` days
export const TONES = { green: 'Green', gold: 'Gold', rust: 'Rust', blue: 'Blue', violet: 'Violet', grey: 'Grey' };
export const LIKES = { winter: 'Winter', spring: 'Spring', summer: 'Summer', autumn: 'Autumn', wet: 'Rainy season', dry: 'Dry season' };
const HINTS = [['winter', /winter|frost|\bcold\b/i], ['summer', /summer/i], ['autumn', /autumn|\bfall\b|harvest/i], ['spring', /spring|thaw/i], ['wet', /\b(wet|rains?|rainy|monsoon)\b/i], ['dry', /\bdry\b|drought/i]], HUE = { blue: 'winter', green: 'spring', gold: 'summer', rust: 'autumn' };
const likeOf = s => LIKES[s.like] ? s.like : HINTS.find(([, re]) => re.test(s.n))?.[0] || HUE[s.tone] || 'spring'; // until it is chosen, its name says, then its color
const int = (v, a, b, or) => { v = Math.floor(+v); return Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : or; }, name = (s, or) => String(s ?? '').trim() || or;
const list = (l, f) => (Array.isArray(l) ? l : []).filter(x => x?.id).map(f), YEARS = 1e6, cache = new WeakMap();
export const year = v => int(v, -YEARS, YEARS, 0);

export function ready(raw) { // the calendar with anything missing or odd put right, so nothing below has to check
  if (!raw || typeof raw !== 'object') return null; if (cache.has(raw)) return cache.get(raw);
  const months = list(raw.months, (m, i) => ({ id: m.id, n: name(m.n, `Month ${i + 1}`), len: int(m.len, 1, 400, 30), fest: !!m.fest, every: int(m.every, 0, 1000, 0) }));
  if (!months.some(m => !m.fest)) months.push({ id: 'month', n: 'Month 1', len: 30, fest: false, every: 0 });
  const week = list(raw.week, (w, i) => ({ id: w.id, n: name(w.n, `Day ${i + 1}`) })); if (!week.length) week.push({ id: 'day', n: 'Day' });
  const c = { era: name(raw.era, ''), months, week, restart: !!raw.restart, first: [year(raw.first?.[0]), int(raw.first?.[1], 0, week.length - 1, 0)] }, by = new Map(months.map(m => [m.id, m]));
  c.by = by; c.main = months.find(m => !m.fest); const tone = t => TONES[t] ? t : 'grey';
  const day = x => { const m = by.get(x.m) || c.main; return { m: m.id, d: int(x.d, 1, m.len + (m.every && !m.fest ? 1 : 0), 1) }; };
  c.seasons = list(raw.seasons, (s, i) => ({ id: s.id, n: name(s.n, `Season ${i + 1}`), ...day(s), tone: tone(s.tone), like: likeOf(s) })).sort((a, b) => months.indexOf(by.get(a.m)) - months.indexOf(by.get(b.m)) || a.d - b.d);
  c.moons = list(raw.moons, (x, i) => ({ id: x.id, n: name(x.n, `Moon ${i + 1}`), cycle: Math.max(1, Math.min(1e5, +x.cycle || 30)), y: year(x.y), ...day(x), tone: tone(x.tone) }));
  const [y, m, d] = Array.isArray(raw.now) ? raw.now : []; c.now = fit(c, [year(y ?? 1), m, d]); cache.set(raw, c); return c;
}

// ---- counting days
const leaps = (y, n) => Math.ceil(y / n), leap = (m, y) => m.every > 0 && y % m.every === 0;
export const days = (m, y) => m.fest ? (m.every && !leap(m, y) ? 0 : m.len) : m.len + (leap(m, y) ? 1 : 0); // 0: not in this year
const until = (l, y) => l.reduce((n, m) => n + (m.fest && m.every ? leaps(y, m.every) * m.len : m.len * y + (m.every ? leaps(y, m.every) : 0)), 0); // days before a year
export const yearDays = (c, y) => c.months.reduce((n, m) => n + days(m, y), 0);
export function number(c, [y, id, d]) { // null for a day that does not exist
  let n = until(c.months, y); for (const m of c.months) { const l = days(m, y); if (m.id === id) return d >= 1 && d <= l ? n + d - 1 : null; n += l; } return null;
}
export function date(c, n) {
  let y = Math.floor(n / (until(c.months, 1000) / 1000)); while (until(c.months, y) > n) y--; while (until(c.months, y + 1) <= n) y++;
  n -= until(c.months, y); for (const m of c.months) { const l = days(m, y); if (n < l) return [y, m.id, n + 1]; n -= l; }
}
export function fit(c, [y, id, d]) { // the nearest day that does exist
  const m = c.by.get(id) || c.main, l = days(m, y); if (l) return [y, m.id, int(d, 1, l, 1)];
  const i = c.months.indexOf(m), o = [...c.months.slice(0, i).reverse(), ...c.months.slice(i)].find(x => days(x, y)); return [y, o.id, days(o, y)];
}
export function weekday(c, [y, id, d]) { // null on a festival, which stands outside the week
  if (c.by.get(id).fest) return null; const W = c.week.length; if (c.restart) return (d - 1) % W;
  const l = c.months.filter(m => !m.fest); let n = until(l, y) - until(l, c.first[0]) + d - 1; for (const m of l) { if (m.id === id) break; n += days(m, y); }
  return (((n + c.first[1]) % W) + W) % W;
}

// ---- dates as words
export const yearText = (c, y) => y + (c.era ? ' ' + c.era : '');
export const dayText = (c, [, id, d]) => { const m = c.by.get(id); return m.fest && m.len === 1 ? m.n : `${d} ${m.n}`; };
export const text = (c, at) => `${dayText(c, at)} ${yearText(c, at[0])}`;
const finder = new WeakMap(), plain = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function month(c, s) { // the longest month name in a text, and where it stands
  if (!finder.has(c)) finder.set(c, [...c.months].sort((a, b) => b.n.length - a.n.length).map(m => [m, new RegExp(`(?<![\\p{L}\\p{N}])${plain(m.n)}(?![\\p{L}\\p{N}])`, 'iu')]));
  for (const [m, re] of finder.get(c)) { const x = re.exec(s); if (x) return { m, at: x.index, to: x.index + x[0].length }; } return null;
}
export const yearOf = s => { const m = String(s ?? '').replace(/(\d),(?=\d{3})/g, '$1').match(/-?\d+(\.\d+)?/); return m && Number.isInteger(+m[0]) && Math.abs(+m[0]) <= YEARS ? +m[0] : null; };
export function read(c, s) { // '14 Hammer 1489', 'Hammer 14' or 'Midwinter' as { m, d, y }; y is null when it does not say
  s = String(s ?? ''); const f = month(c, s); if (!f) return null; const nums = [...(s.slice(0, f.at) + ' ' + s.slice(f.to)).matchAll(/(?<![\p{L}\p{N}])(-?\d+)(?:st|nd|rd|th)?(?![\p{L}\p{N}])/giu)].map(x => +x[1]);
  const { m } = f, d = m.fest && m.len === 1 ? (nums[0] === 1 && nums.length > 1 ? nums.shift() : 1) : nums.shift(); if (!(d >= 1 && d <= m.len + (m.every && !m.fest ? 1 : 0))) return null;
  return { m: m.id, d, y: nums.length && Math.abs(nums[0]) <= YEARS ? nums[0] : null };
}
export const renamed = (was, id, to, s) => { const f = typeof s === 'string' && month(was, s); return f && f.m.id === id ? s.slice(0, f.at) + to + s.slice(f.to) : s; }; // a date's text once a month has a new name

// ---- events
export const yearly = d => /every year|yearly|annual/i.test(d.fields?.Repeats || '');
export function place(c, d) { // when an event page is, or null if it names no day of this calendar
  const f = d.fields || {}, r = read(c, f.Date); if (!r) return null; const y = yearOf(f.Year) ?? r.y, rep = yearly(d); if (y === null && !rep) return null;
  const len = Math.max(1, Math.min(400, yearOf(f.Lasts) || 1)); if (!rep && number(c, [y, r.m, r.d]) === null) return null; return { y, m: r.m, d: r.d, len, rep };
}
export function between(c, l, a, b) { // what happens from day a up to, not including, day b: [{ d, n, len }], in order
  const out = [], ya = date(c, a)[0], yb = date(c, b - 1)[0];
  for (const d of l) { const p = place(c, d); if (!p) continue; const add = y => { const n = number(c, [y, p.m, p.d]); if (n !== null && n < b && n + p.len > a) out.push({ d, n, len: p.len }); };
    if (!p.rep) add(p.y); else for (let y = Math.max(ya - 1 - Math.ceil(p.len / yearDays(c, ya)), p.y ?? -Infinity); y <= yb; y++) add(y); }
  return out.sort((x, y) => x.n - y.n || y.len - x.len);
}
export function rank(c, d) { // for sorting events by date within a year; undated ones come after
  const p = c && place(c, d); return p ? number(c, [p.y ?? 0, p.m, p.d]) - until(c.months, p.y ?? 0) : 1e9;
}

// ---- the sky and the seasons
export function season(c, n) { // { s, from, to }: the season a day is in, the day it began and the day the next one does
  if (!c.seasons.length) return null; const y = date(c, n)[0], starts = [];
  for (let k = y - 1; k <= y + 1; k++) for (const s of c.seasons) starts.push([number(c, fit(c, [k, s.m, s.d])), s]);
  starts.sort((a, b) => a[0] - b[0]); const i = starts.findLastIndex(x => x[0] <= n); return i < 0 ? null : { s: starts[i][1], from: starts[i][0], to: starts[i + 1]?.[0] ?? null };
}
const PHASES = ['Full', 'Waning gibbous', 'Last quarter', 'Waning crescent', 'New', 'Waxing crescent', 'First quarter', 'Waxing gibbous'];
// age: 0 at full, .5 at new. turn: the quarter that falls on this very day, if one does. full: days until it is next full
export function phase(c, moon, n) {
  const at = number(c, fit(c, [moon.y, moon.m, moon.d])), k = moon.cycle, q = k / 4, t = n - at, i = Math.round(t / q), hit = Math.round(i * q) === t, quarter = ((i % 4) + 4) % 4, age = (((t / k) % 1) + 1) % 1;
  let f = Math.ceil(t / k); while (Math.round(f * k) < t) f++; while (Math.round((f - 1) * k) >= t) f--;
  return { age, lit: (1 + Math.cos(2 * Math.PI * age)) / 2, turn: hit ? quarter : null, n: PHASES[hit ? quarter * 2 : Math.floor(age * 4) * 2 + 1], full: Math.round(f * k) - t };
}

// ---- starting points
const numbered = (w, n) => Array.from({ length: n }, (_, i) => `${w} ${i + 1}`);
export const STARTS = { plain: ['Start simple', '12 months of 30 days and a week of 7, to rename and reshape.'], earth: ['Like our own', 'January to December, with leap years.'], harptos: ['Forgotten Realms', 'The Calendar of Harptos, with its festivals, tendays and the moon Selûne.'] };
export function start(kind, uid) {
  const W = l => l.map(n => ({ id: uid(), n })), M = (n, len = 30, x = {}) => ({ id: uid(), n, len, fest: false, every: 0, ...x }), F = (n, every = 0) => M(n, 1, { fest: true, every });
  const four = (months, l) => ['Spring', 'Summer', 'Autumn', 'Winter'].map((n, i) => ({ id: uid(), n, m: months.find(m => m.n === l[i][0]).id, d: l[i][1], tone: ['green', 'gold', 'rust', 'blue'][i] }));
  const done = (c, seasons, y, moon) => ({ restart: false, first: [y, 0], ...c, seasons: four(c.months, seasons), moons: [{ id: uid(), n: moon[0], cycle: moon[1], y, m: c.months[0].id, d: moon[2], tone: 'grey' }], now: [y, c.months[0].id, 1] });
  if (kind === 'harptos') { const months = [M('Hammer'), F('Midwinter'), M('Alturiak'), M('Ches'), M('Tarsakh'), F('Greengrass'), M('Mirtul'), M('Kythorn'), M('Flamerule'), F('Midsummer'), F('Shieldmeet', 4), M('Eleasis'), M('Eleint'), F('Highharvestide'), M('Marpenoth'), M('Uktar'), F('Feast of the Moon'), M('Nightal')];
    const c = done({ era: 'DR', months, week: W(['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th']), restart: true }, [['Ches', 19], ['Kythorn', 20], ['Eleint', 21], ['Nightal', 20]], 1488, ['Selûne', 30.4375, 1]); c.now[0] = 1489; return c; }
  if (kind === 'earth') return done({ era: '', months: [['January', 31], ['February', 28, { every: 4 }], ['March', 31], ['April', 30], ['May', 31], ['June', 30], ['July', 31], ['August', 31], ['September', 30], ['October', 31], ['November', 30], ['December', 31]].map(x => M(...x)), week: W(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']) }, [['March', 20], ['June', 21], ['September', 22], ['December', 21]], 1, ['Moon', 29.53, 14]);
  return done({ era: '', months: numbered('Month', 12).map(n => M(n)), week: W(numbered('Day', 7)) }, [['Month 3', 1], ['Month 6', 1], ['Month 9', 1], ['Month 12', 1]], 1, ['Moon', 30, 15]);
}
export function unused(l, w) { let i = l.length + 1; while (l.some(x => x.n.toLowerCase() === `${w} ${i}`.toLowerCase())) i++; return `${w} ${i}`; } // a name for a new month, weekday, season or moon
