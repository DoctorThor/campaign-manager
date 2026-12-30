// What the calendar widget on the Android home screen shows: the months around the campaign's current day, worked out
// ahead of time, since nothing here runs while the app is closed. android/ CalWidget.java draws it. Days go by their number.
//   list: { a, z, y, t, pad, n, first, last, tone, moon, ev }  a, z: the first day shown and the one past the last. t: the month's name.
//         pad: empty places before day 1. n: days in the month. first, last: names of the festival days before and after it
//         tone: one letter a day for its season, - for none. moon: [day, letter, full]. ev: [title, id, day, length, played]
import * as Cal from './calendar.js';
import { sheet, spot, turn } from './almanac.js';
const letter = t => ({ green: 'g', gold: 'o', rust: 'r', blue: 'b', violet: 'v', grey: 'y' })[t], short = s => s.length > 80 ? s.slice(0, 79) + '…' : s;

export function months(c, events, plays, back = 12, on = 24) { // plays: sessions as { id, title, n }
  const today = Cal.number(c, c.now), list = []; let s = spot(c, c.now); for (let i = 0; i < back; i++) s = spot(c, turn(c, s, -1));
  for (let i = 0; i <= back + on; i++, s = spot(c, turn(c, s, 1))) {
    const { ahead, after, a, z, pad } = sheet(c, s), names = l => l.flatMap(f => Array.from({ length: Cal.days(f, s.y) }, (_, k) => Cal.dayText(c, [s.y, f.id, k + 1]))), moon = []; let tone = '';
    for (let n = a; n < z;) { const q = Cal.season(c, n), to = Math.min(z, Math.max(n + 1, q?.to ?? z)); tone += (q ? letter(q.s.tone) : '-').repeat(to - n); n = to; }
    for (const x of c.moons) for (let n = a; n < z; n++) { const p = Cal.phase(c, x, n); if (p.turn === 0 || p.turn === 2) moon.push([n, letter(x.tone), p.turn === 0 ? 1 : 0]); }
    list.push({ a, z, y: Cal.yearText(c, s.y), t: s.m.n, pad, n: Cal.days(s.m, s.y), first: names(ahead), last: names(after), tone, moon,
      ev: [...Cal.between(c, events, a, z).map(e => [short(e.d.title), e.d.id, e.n, e.len, 0]), ...plays.filter(p => p.n >= a && p.n < z).map(p => [short(p.title), p.id, p.n, 1, 1])].slice(0, 120) });
  }
  return { today, week: c.week.map(w => w.n), list };
}
