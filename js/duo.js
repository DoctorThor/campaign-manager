// Two pages side by side. Each side is the app's own screens in a frame of their own (side.html), so a side lays itself
// out like a phone as wide as it is, and keeps its own place, dialogs and unfinished typing. The frames share one copy
// of the campaign with the window around them, which keeps the sections, the top bar, recording and sync (js/side-*.js).
// This file runs in that window. The screens reach it as `cm.duo`, and it reaches theirs as `cm` of each frame.
import { esc } from './md.js';
import { icon } from './views.js';

export const D = { on: false, a: null, b: null, pin: null, at: 'a', n: 0 }; // a and b: { h: route, page: tab of that page }. at: the side last used. n: how far Back goes
export const NARROW = 560; // below this there is room for one side, as on the cover of a folded phone
const $ = s => document.querySelector(s), root = document.documentElement, T = { a: {}, b: {} }, waits = { a: [], b: [] }; let H; // H: what app.js gives
export const setup = h => { H = h; };
export const other = s => s === 'a' ? 'b' : 'a', one = () => innerWidth < NARROW, target = () => D.pin ? other(D.pin) : D.at; // a pinned side stays put, so everything new opens beside it
const frame = s => $(`#side-${s}`); export const app = s => { const c = frame(s)?.contentWindow?.cm; return c?.ready ? c : null; };
export const apps = () => D.on ? ['a', 'b'].map(app).filter(Boolean) : [];
export const use = (s, f) => { const c = app(s); c ? f(c) : waits[s].push(f); }; // now, or as soon as that side has opened
export function ready(s) { for (const f of waits[s].splice(0)) f(app(s)); }

const snap = () => ({ a: D.a, b: D.b, pin: D.pin, at: D.at, n: D.n }), keep = () => H.keep(D.on ? snap() : null);
const note = () => { history.replaceState({ duo: snap() }, ''); keep(); };
// Back and Forward belong to the window: each step there holds what both sides showed
function step(next) { Object.assign(D, next, { n: D.n + 1 }); history.pushState({ duo: snap() }, ''); keep(); paint(); }

export function nav(s, h, carry = {}) { // opens a page on one side
  if (D[s].h !== h) step({ [s]: { h }, at: s }); else touch(s); use(s, c => c.load(h, carry));
}
export function touch(s) { if (D.at === s) return; D.at = s; note(); paint(); H.nav(); }
export function page(s, k) { D[s] = { ...D[s], page: k }; note(); }
export function drawn(s, t) { T[s] = t; paint(); H.nav(); } // a side has drawn itself and says what it shows
export function named(s, t) { T[s].title = t; paint(); } // its name while that is being typed
export const tab = () => T[target()].tab, title = s => T[s].title || '';
export function pin(s) { D.pin = D.pin === s ? null : s; note(); paint(); apps().forEach(c => c.again()); H.nav(); }

export function start(x, push, carry = {}) {
  Object.assign(D, { a: { h: 'home' }, b: { h: 'side' }, pin: null, at: 'a', n: 0 }, x, { on: true }); root.classList.add('duo'); const box = $('#duo'); box.hidden = false;
  box.innerHTML = ['a', 'b'].map(s => `<div class="sd" data-side="${s}"><div class="sdh"><button class="flip" data-act="duoFlip">${icon('swap')}<span></span></button><h2></h2><button class="stay" data-act="duoPin" data-x="${s}"></button><button class="x" data-act="duoClose" data-x="${s}">×</button></div><iframe id="side-${s}" title="${s === 'a' ? 'Left' : 'Right'} page" src="side.html#${D[s].h}"></iframe></div>`).join('');
  for (const s of ['a', 'b']) { T[s] = {}; waits[s] = []; if (s === 'a' && Object.keys(carry).length || D[s].page) use(s, c => c.load(D[s].h, { ...(s === 'a' && carry), page: D[s].page })); }
  if (push) { D.n = 1; history.pushState({ duo: snap() }, ''); } else history.replaceState({ duo: snap() }, ''); keep(); paint();
}
export function stop() { apps().forEach(c => c.end()); D.on = false; root.classList.remove('duo'); const box = $('#duo'); box.hidden = true; box.innerHTML = ''; keep(); }
export function back(x) { // to an earlier step
  if (!D.on) return start(x); const was = { a: D.a.h, b: D.b.h }; Object.assign(D, { page: undefined }, x); keep(); paint();
  for (const s of ['a', 'b']) use(s, c => was[s] !== D[s].h || D[s].page ? c.load(D[s].h, { page: D[s].page }) : c.again());
}
export function paint() {
  if (!D.on) return; root.classList.toggle('one', one()); const to = target();
  for (const e of document.querySelectorAll('.sd')) {
    const s = e.dataset.side, p = D.pin === s, b = e.querySelector('.stay'), where = s === 'a' ? 'left' : 'right'; e.classList.toggle('at', D.at === s); e.classList.toggle('to', s === to); e.querySelector('h2').textContent = title(s);
    const html = `${icon('pin')}<span>${p ? 'Pinned' : 'Pin'}</span>`; if (b.innerHTML !== html) b.innerHTML = html; b.className = 'stay' + (p ? ' on' : ''); b.setAttribute('aria-pressed', p); b.title = p ? 'This page stays. What you tap on it opens on the other side' : 'Keep this page here, and open what you tap on it on the other side'; b.setAttribute('aria-label', `Pin the ${where} page`);
    e.querySelector('.x').setAttribute('aria-label', `Close the ${where} page`); const f = e.querySelector('.flip'); f.querySelector('span').innerHTML = esc(title(other(s)) || 'Other page'); f.setAttribute('aria-label', `Show the other page, ${title(other(s))}`);
  }
}
