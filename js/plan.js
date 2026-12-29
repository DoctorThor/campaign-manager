// The written parts of a session: what is prepared before it, kept during it and tied up after it.
// Texts are Markdown. Lists hold { id, t, done }. A loose end's `done` is the id of the session that settled it.
// All of it is the GM's own. None of it is read by js/public.js, and player view hides it.
export const TEXTS = { recap: 'Recap', opening: 'Opening scene', prep: 'Prep', notes: 'Live notes', summary: 'Summary' };
export const LISTS = { clues: 'Secrets and clues', loose: 'Loose ends' };
export const order = (a, b) => String(b.date).localeCompare(String(a.date)) || (b.num || 0) - (a.num || 0) || (b.created || 0) - (a.created || 0); // newest first
export const writing = s => [...Object.keys(TEXTS).map(k => s[k]), ...Object.keys(LISTS).flatMap(k => (s[k] || []).map(x => x.t))].filter(Boolean);

export const before = (s, all) => all.filter(x => x.id !== s.id && order(s, x) < 0).sort(order); // earlier sessions, latest first
// Loose ends that earlier sessions left: [[session, loose end]]. They stay in the session they came from, so one tick
// settles them everywhere, and one written down late still reaches a session that was already prepared.
export const carried = (s, all) => before(s, all).flatMap(x => (x.loose || []).filter(l => l.t?.trim() && (!l.done || l.done === s.id)).map(l => [x, l]));
export const lastSummary = (s, all) => before(s, all)[0]?.summary?.trim() || '';

export function relinked(s, fix) { // the parts that change when a page gets a new name
  const o = {}; for (const k of Object.keys(TEXTS)) if (s[k] && fix(s[k]) !== s[k]) o[k] = fix(s[k]);
  for (const k of Object.keys(LISTS)) if ((s[k] || []).some(x => fix(x.t) !== x.t)) o[k] = s[k].map(x => ({ ...x, t: fix(x.t) })); return o;
}
export function markdown(s, name) { // for backups; `name` turns the id of a page into its title, or nothing if it is gone
  const out = [], list = k => (s[k] || []).filter(x => x.t).map(x => `- [${x.done ? 'x' : ' '}] ${x.t}`).join('\n'), add = (t, x) => x?.trim() && out.push(`## ${t}\n\n${x.trim()}`);
  for (const k of ['recap', 'opening']) add(TEXTS[k], s[k]); add(TEXTS.prep, [s.prep?.trim(), (s.use || []).map(u => name(u.to)).filter(Boolean).map(n => `- [[${n}]]`).join('\n')].filter(Boolean).join('\n\n'));
  add(LISTS.clues, list('clues')); add(TEXTS.notes, s.notes); add(TEXTS.summary, s.summary); add(LISTS.loose, list('loose')); return out.join('\n\n');
}
