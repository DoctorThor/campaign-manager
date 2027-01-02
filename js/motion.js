// Plans: what a villain, a faction or anyone else does while the party is busy elsewhere. A plan is kept on its World
// page as `plan`, and is the GM's alone: player view and the players' website never have it.
//   { from, hold, steps: [{ id, t, days, sign }] }
// from: the calendar date it began. days: how long a step takes, counted from the one before. sign: what the party may
// notice once it has happened. hold: the date it was stopped on, or nothing while it runs.
// Nothing is stored about what has happened: that always follows from the calendar's today, so turning the calendar back
// turns the plans back too, and two devices cannot disagree.
import * as Cal from './calendar.js';
export const DAYS = 10000, daysOf = v => { v = Math.floor(+v); return v >= 1 ? Math.min(DAYS, v) : 1; };
export const steps = d => (Array.isArray(d?.plan?.steps) ? d.plan.steps : []).filter(s => s?.id);
const num = (c, at) => Array.isArray(at) ? Cal.number(c, Cal.fit(c, [Cal.year(at[0]), at[1], at[2]])) : null;
export function state(c, d, today = Cal.number(c, c.now)) { // where a plan stands: each step with the day it happens on
  const hold = num(c, d.plan?.hold), now = hold === null ? today : Math.min(hold, today); let at = num(c, d.plan?.from) ?? today; const start = at;
  const l = steps(d).map(s => { const from = at; at += daysOf(s.days); return { ...s, days: daysOf(s.days), from, at, done: at <= now }; }), cur = l.find(s => !s.done) || null;
  return { l, cur, start, held: hold !== null && today >= hold, done: l.filter(s => s.done).length, left: cur ? cur.at - now : 0, part: cur ? Math.max(0, Math.min(1, (now - cur.from) / cur.days)) : 0 };
}
const order = (a, b) => a.at - b.at || a.title.localeCompare(b.title), named = d => d.title || '';
export const moving = (c, pages) => pages.filter(d => steps(d).length).map(d => ({ d, s: state(c, d) })).filter(x => x.s.cur && !x.s.held).sort((a, b) => a.s.cur.at - b.s.cur.at || named(a.d).localeCompare(named(b.d))); // soonest first
export function between(c, pages, a, b) { // the steps that fall from day a up to, not including, day b. A plan that is stopped has none ahead
  return pages.flatMap(d => { const s = state(c, d); return s.l.filter(x => x.at >= a && x.at < b && (x.done || !s.held)).map(x => ({ ...x, d, title: named(d) })); }).sort(order);
}
// ---- changes, each giving a new plan
export const begin = c => ({ from: c.now, hold: null, steps: [] });
const withStep = (p, id, f) => ({ ...p, steps: p.steps.map(s => s.id === id ? f(s) : s) });
export const later = (p, id, n) => withStep(p, id, s => ({ ...s, days: daysOf(daysOf(s.days) + n) })); // it, and all that follows
export const stop = (c, p) => ({ ...p, hold: c.now });
export function go(c, d) { // on again: the days it stood still are added to the step it was on
  const s = state(c, d), gap = s.held ? Cal.number(c, c.now) - num(c, d.plan.hold) : 0, p = { ...d.plan, hold: null }; return s.cur && gap > 0 ? later(p, s.cur.id, gap) : p;
}
export function add(c, d, step) { // after a plan has run out, a new step counts from today
  const s = state(c, d), p = d.plan, idle = s.cur || s.held ? 0 : Cal.number(c, c.now) - (s.l.at(-1)?.at ?? Cal.number(c, c.now)); return s.l.length ? { ...p, steps: [...p.steps, { ...step, days: daysOf(daysOf(step.days) + Math.max(0, idle)) }] } : { ...p, from: c.now, hold: null, steps: [step] };
}
export function drop(c, d, id) { // what comes after a step that already happened keeps its day
  const l = d.plan.steps, i = l.findIndex(s => s.id === id), past = state(c, d).l[i]?.done; return { ...d.plan, steps: l.filter(s => s.id !== id).map(s => past && s.id === l[i + 1]?.id ? { ...s, days: daysOf(daysOf(s.days) + daysOf(l[i].days)) } : s) };
}
export function clock(n, done, part) { // a circle cut into as many slices as there are steps, filled as they happen
  const at = t => { const a = 2 * Math.PI * t - Math.PI / 2; return `${(20 + 18 * Math.cos(a)).toFixed(2)} ${(20 + 18 * Math.sin(a)).toFixed(2)}`; }, slice = (a, b) => b - a >= .9999 ? '<circle cx="20" cy="20" r="18"/>' : `<path d="M20 20L${at(a)}A18 18 0 ${b - a > .5 ? 1 : 0} 1 ${at(b)}Z"/>`;
  return `<svg class="pclock" viewBox="0 0 40 40" aria-hidden="true">${done ? `<g class="full">${slice(0, done / n)}</g>` : ''}${part > 0 && done < n ? `<g class="some">${slice(done / n, (done + part) / n)}</g>` : ''}<circle cx="20" cy="20" r="18"/>${n > 1 ? `<path d="${Array.from({ length: n }, (_, i) => `M20 20L${at(i / n)}`).join('')}"/>` : ''}</svg>`;
}
