// The months of a calendar as they are laid out on screen, and the calendar page of the players' website. js/public.js
// writes that page with today in it, so that it reads without scripts; js/site.js then turns the months with the same code.
import * as Cal from './calendar.js';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), some = (n, w) => `${n.toLocaleString('en')} ${w}${n === 1 ? '' : 's'}`;
export const away = n => !n ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : n > 0 ? `In ${some(n, 'day')}` : `${some(-n, 'day')} ago`;

export function spot(c, at) { // the month a day is shown in. A festival belongs to the month before it
  at = Cal.fit(c, at); const main = c.months.filter(m => !m.fest); let i = c.months.indexOf(c.by.get(at[1])); while (i >= 0 && c.months[i].fest) i--; return { at, y: at[0], m: i < 0 ? main[0] : c.months[i], main };
}
export function turn(c, { y, m, main }, n) { const i = main.indexOf(m) + n; return i < 0 ? [y - 1, main.at(-1).id, 1] : i >= main.length ? [y + 1, main[0].id, 1] : [y, main[i].id, 1]; }
export function sheet(c, { y, m, main }) { // festivals before the first month and after this one, the first day and the one past the last, and the empty places in the week
  const i = c.months.indexOf(m), after = [], ahead = []; for (let k = i + 1; k < c.months.length && c.months[k].fest; k++) after.push(c.months[k]); if (m === main[0]) for (let k = 0; k < i; k++) ahead.push(c.months[k]);
  const l = [...ahead, m, ...after].filter(x => Cal.days(x, y)), W = c.week.length, pad = Cal.weekday(c, [y, m.id, 1]);
  return { ahead, after, a: Cal.number(c, [y, l[0].id, 1]), z: Cal.number(c, [y, l.at(-1).id, Cal.days(l.at(-1), y)]) + 1, W, pad, over: (pad + Cal.days(m, y)) % W };
}
export const dayId = at => 'day-' + at.join('_');
export function moonIcon(x, p) { // lit on the right while it grows, as seen from the north
  const a = p.turn === null ? p.age : p.turn / 4, grow = a > .5, big = p.lit > .5, rx = +(9 * Math.abs(Math.cos(2 * Math.PI * a))).toFixed(2), lit = p.turn === 2 ? '' : p.turn === 0 ? '<circle cx="12" cy="12" r="9" class="lit"/>' : `<path class="lit" d="M12 3A9 9 0 0 ${grow ? 1 : 0} 12 21A${rx} 9 0 0 ${grow === big ? 1 : 0} 12 3Z"/>`;
  return `<svg class="moon t-${x.tone}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/>${lit}<circle cx="12" cy="12" r="9" class="rim"/></svg>`;
}

// ---- the players' page. `events` are { id, title, fields } with nothing in them but what players may know. `live`: scripts run, so days can be chosen
export function page(c, events, day, live) {
  const s = spot(c, day), { at, y, m, main } = s, { ahead, after, a, z, W, pad, over } = sheet(c, s), ev = Cal.between(c, events, a, z), today = Cal.number(c, c.now), sel = Cal.number(c, at), link = d => `<a href="p/${d.id}.html">${esc(d.title)}</a>`, days = e => esc(Cal.dayText(c, Cal.date(c, e.n)));
  const cell = (x, d) => {
    const w = [y, x.id, d], n = Cal.number(c, w), l = ev.filter(e => n >= e.n && n < e.n + e.len), q = Cal.season(c, n), moons = c.moons.map(o => [o, Cal.phase(c, o, n)]).filter(([, p]) => p.turn === 0 || p.turn === 2);
    const text = Cal.dayText(c, w), say = [x.fest ? '' : ` ${x.n}`, n === today && 'today', ...moons.map(([o, p]) => `${o.n} ${p.n.toLowerCase()}`)].filter((t, i) => !i || t).join(', '), cls = `day${x.fest ? ' fest' : ''}${n === today ? ' now' : ''}${live && n === sel ? ' sel' : ''}${q ? ` t-${q.s.tone}` : ''}`;
    const body = `<span class="dn"><b>${x.fest ? esc(text) : d}</b><span class="sr">${esc(say)}</span>${moons.map(([o, p]) => moonIcon(o, p)).join('')}</span>${q?.from === n ? `<small class="sn">${esc(q.s.n)}</small>` : ''}${l.slice(0, l.length > 3 ? 2 : 3).map(e => `<span class="ev${e.n < n ? ' on' : ''}">${esc(e.d.title)}</span>`).join('')}${l.length > 3 ? `<small class="mo">${l.length - 2} more</small>` : ''}`;
    return live ? `<button type="button" id="${esc(dayId(w))}" class="${cls}" data-day="${esc(w.join('/'))}" aria-pressed="${n === sel}">${body}</button>` : `<div class="${cls}">${body}</div>`;
  };
  const row = f => Array.from({ length: Cal.days(f, y) }, (_, k) => cell(f, k + 1)).join(''), fests = l => l.some(f => Cal.days(f, y)) ? `<div class="fests">${l.map(row).join('')}</div>` : '', gap = n => n ? `<i style="grid-column:span ${n}"></i>` : '';
  const next = Cal.between(c, events, today, today + Cal.yearDays(c, c.now[0]) + 1).filter(e => e.n >= today).slice(0, 6), list = (h, l, f) => l.length ? `<section><h2>${h}</h2><ul class="evs">${l.map(e => `<li>${link(e.d)}<small>${f(e)}</small></li>`).join('')}</ul></section>` : '';
  return `<div class="calhead"><h1>${esc(m.n)} <span>${esc(Cal.yearText(c, y))}</span></h1>${live ? `<div class="calbar"><button type="button" data-turn="-1" aria-label="Previous month">←</button><button type="button" data-turn="1" aria-label="Next month">→</button><select id="calm" aria-label="Month">${main.map(x => `<option value="${esc(x.id)}"${x === m ? ' selected' : ''}>${esc(x.n)}</option>`).join('')}</select><input id="caly" type="number" inputmode="numeric" aria-label="Year" value="${y}"><button type="button" id="calt">Today</button></div>` : ''}</div>
<div class="calv"><div class="calbox">${fests(ahead)}<div class="cal" style="--w:${W}">${c.week.map(w => `<span class="wd" title="${esc(w.n)}">${esc(w.n)}</span>`).join('')}${gap(pad)}${row(m)}${gap(over && W - over)}</div>${fests(after)}</div>
<div class="calside"><section${live ? ' aria-live="polite"' : ''}><h2>${esc(Cal.text(c, at))}</h2>${info(c, at, sel, today, ev, link)}</section>
${list('In ' + esc(m.n), ev, e => days(e) + (e.len > 1 ? `, ${some(e.len, 'day')}` : ''))}${list('Coming up', next.filter(e => !ev.some(x => x.d === e.d && x.n === e.n)), e => `${days(e)}, ${away(e.n - today).toLowerCase()}`)}</div></div>`;
}
function info(c, at, n, today, ev, link) {
  const w = Cal.weekday(c, at), q = Cal.season(c, n), l = ev.filter(e => n >= e.n && n < e.n + e.len);
  return `<p class="mut">${esc([w !== null && !/^\d/.test(c.week[w].n) && c.week[w].n, away(n - today)].filter(Boolean).join('. '))}</p>${l.length ? `<ul class="evs">${l.map(e => `<li>${link(e.d)}<small>${e.len > 1 ? `Day ${n - e.n + 1} of ${e.len}` : Cal.yearly(e.d) ? 'Every year' : ''}</small></li>`).join('')}</ul>` : ''}${q ? `<p class="sky"><i class="sw t-${q.s.tone}"></i><span><b>${esc(q.s.n)}</b><small>Day ${n - q.from + 1}${q.to === null ? '' : `, ${some(q.to - n, 'day')} left`}</small></span></p>` : ''}${c.moons.map(x => { const p = Cal.phase(c, x, n); return `<p class="sky">${moonIcon(x, p)}<span><b>${esc(x.n)}</b><small>${p.n}${p.full ? `, full in ${some(p.full, 'day')}` : ''}</small></span></p>`; }).join('')}`;
}
// Turns the page written by the app into one where months and days can be chosen. The day looked at is kept in the address, so Back returns to it
export function start(box) {
  const { cal, events } = JSON.parse(box.dataset.cal), c = Cal.ready(cal); let day = c.now;
  const read = () => { let l; try { l = decodeURIComponent(location.hash.slice(1)).split('/'); } catch { return c.now; } return l.length === 3 && c.by.has(l[1]) ? Cal.fit(c, [Cal.year(l[0]), l[1], +l[2]]) : c.now; };
  const draw = focus => { box.innerHTML = page(c, events, day, true); if (focus) document.getElementById(focus)?.focus(); }, go = (at, focus) => { day = Cal.fit(c, at); history.replaceState(null, '', '#' + day.map(encodeURIComponent).join('/')); draw(focus); };
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; if (b.id === 'calt') return go(c.now, 'calt'); if (b.dataset.day) { const [y, m, d] = b.dataset.day.split('/'); return go([+y, m, +d], b.id); }
    if (b.dataset.turn) { go(turn(c, spot(c, day), +b.dataset.turn)); box.querySelector(`[data-turn="${b.dataset.turn}"]`).focus(); }
  });
  box.addEventListener('change', e => { const s = spot(c, day); if (e.target.id === 'calm') go([s.y, e.target.value, 1], 'calm'); if (e.target.id === 'caly') go([e.target.value === '' ? s.y : Cal.year(e.target.value), s.m.id, 1], 'caly'); });
  box.addEventListener('keydown', e => { if (!e.target.classList.contains('day') || e.ctrlKey || e.altKey || e.metaKey) return; const l = [...box.querySelectorAll('.day')], W = c.week.length, k = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: W, ArrowUp: -W }[e.key], to = k && l[l.indexOf(e.target) + k]; if (to) { e.preventDefault(); to.focus(); } });
  addEventListener('hashchange', () => { day = read(); draw(); }); day = read(); draw();
}
