import * as S from './store.js';
import * as Rules from './rules.js';
import { ONE, blank, toRule, fromRule, fromStat } from './brew.js';
import { toText as statText } from './stat.js';
import * as Photo from './photo.js';
import * as Paste from './paste.js';
import * as V from './views.js';
import { esc, LINK } from './md.js';
import { roll, d as die } from './dice.js';
import * as Rec from './rec.js';
import * as Sync from './sync.js';
import * as Ear from './scribe.js';
import * as Talk from './speak.js';
import { misheard } from './mentions.js';
import { steps, pagesFor, linked as named, textOf } from './ask.js';
import * as Up from './rollup.js';
import { linked } from './gaps.js';
import { lookOf } from './looks.js';
import * as Foes from './foes.js';
import * as Mix from './combine.js';
import { HID, GONE, mark, unmark } from './lines.js';
import { zip, unzip } from './zip.js';
import { tree } from './tree.js';
import { same, spot as confSpot } from './merge.js';
import { sample } from './sample.js';
import { ddbId, fromDdb, updates } from './ddb.js';
import * as Host from './host.js';
import * as Pub from './publish.js';
import * as Tab from './tables.js';
import { broken, isShared } from './public.js';
import * as Folder from './folder.js';
import * as Far from './measure.js';
import { settle, reach, spacing, within } from './web.js';
import * as Cal from './calendar.js';
import { turn } from './almanac.js';
import * as Motion from './motion.js';
import { TEXTS, lastSummary, markdown, relinked, writing } from './plan.js';
import * as Duo from './duo.js';

const { R, TYPES, PLURAL, XP, CLASSES, loadRules, addOwn, mod, slotsFor } = Rules, { desk, phone, host } = Host;
const { st, live, titleOf } = V, $ = s => document.querySelector(s), main = $('#main'), dlg = $('#dlg');
const { rec, player } = Rec, sid = S.uid;
if (desk) document.documentElement.classList.add('desktop');

// ---- two pages side by side. These screens then run three times: once in the window, and once in a frame for each side.
// `up` is the window around a side, and nothing anywhere else. What one screen needs of another goes through its `cm`.
const up = parent !== self && parent.cm || null, me = up && self.frameElement.id.slice(5), D = Duo.D, offs = [], gone = new AbortController();
const pinned = () => !!up && up.duo.D.pin === me, others = () => up ? [up, up.duo.app(up.duo.other(me))].filter(Boolean) : Duo.apps();
const hub = self.cm = { st, duo: Duo, own: x => structuredClone(x), typer: null, parts: { store: S, rec: Rec, sync: Sync, scribe: Ear, folder: Folder, rules: Rules, host: Host } };
if (up) { // one campaign, one set of dice rolls and so on, whichever side is used
  for (const k of ['camp', 'playerView', 'folds', 'open', 'here', 'sent', 'usage', 'unsent', 'rolls', 'drawn', 'times', 'adv', 'ddb', 'mixed', 'theme', 'install', 'over']) Object.defineProperty(st, k, { get: () => up.st[k], set: v => { up.st[k] = v; } });
  Object.defineProperty(st, 'beside', { get: pinned });
}

// ---- routing and drawing
let route = '', down = false, stale = false, lastRoute = null;
const lost = () => { const d = route.startsWith('d-') && S.docs.get(route.slice(2)); return !!d && !!d.deleted; }; // the page that was open here has just been deleted
const beside = (h, c = {}) => { const e = st.edit && h === 'd-' + st.edit; if (e) st.edit = null; const t = st.local['tab' + h.slice(2)], x = said; said = ''; up.duo.nav(up.duo.other(me), h, { ...c, edit: e, said: x, cal: st.cal, ...(t && { tab: t }), ...(h === 'world' && { filter: st.filter, type: st.type }), ...(h === 'rules' && { rules: { ...st.rules } }) }); };
const go = h => {
  if (D.on) return Duo.nav(Duo.target(), h); if (up) return pinned() && h !== 'home' && h !== route && !lost() ? beside(h) : up.duo.nav(me, h);
  if (location.hash === '#' + h) draw(); else location.hash = h;
};
function load(h, c) { // opens a page on this side, with what came along from the other one
  flush(); if (c.cal) st.cal = c.cal; if ('filter' in c) { st.filter = c.filter; st.type = c.type; } if (c.rules) st.rules = { ...c.rules }; if (c.said) said = c.said; if (c.tab) toTab(h.slice(2), c.tab); if (c.edit) st.edit = h.slice(2);
  history.replaceState(c.page ? { page: c.page } : null, '', '#' + h); arrive(); if (c.place) { putAt(c.place); Promise.all([...document.fonts].map(f => f.load())).then(() => { if (route === h) putAt(c.place); }, () => {}); } // once more when the fonts are in, which break the lines elsewhere
  if (c.edit && !c.place) $(`#f-${st.edit}-title, #f-${st.edit}-name`)?.focus();
}
const VIEWS = { home: V.home, world: V.world, graph: V.graph, timeline: V.timeline, plans: V.plans, images: V.images, tables: V.tabs, players: V.players, pcs: V.pcs, encs: V.encs, sessions: V.sessList, maps: V.maps, rules: V.rules, calendar: V.calendar, calset: V.calset, options: V.options, side: V.blank };
const KIND = { entry: ['world', V.entry], pc: ['pcs', V.pc], enc: ['encs', V.enc], sess: ['sessions', V.sess], map: ['maps', V.map], image: ['world', V.image], table: ['world', V.table], brew: ['rules', V.brew] };

function draw() {
  if (D.on) { stale = false; V.fresh(); return around(); }
  V.fresh(); stale = false; route = location.hash.slice(1) || 'home'; if (route !== lastRoute) st.peek = new Set();
  let html, tab = route;
  if (route.startsWith('d-')) {
    const d = S.docs.get(route.slice(2)), k = d && !d.deleted && KIND[d.kind];
    if (k && d.camp !== st.camp) pick(d.camp); if (k && d.kind === 'entry' && route !== lastRoute) st.peek = new Set(V.folders().path(d.folder).map(f => f.id)); // the folders around it stand open
    tab = k ? k[0] : 'home'; html = k ? k[1](d) : '<p class="empty">This page was deleted. <a href="#home">Go home</a></p>';
  } else if (/^r-/.test(route)) { const [, k, i] = route.match(/^r-([a-z]+)-(.+)$/) || []; tab = 'rules'; html = V.ruleAt(k, i); }
  else if (route === 'options') html = V.options();
  else if (!S.docs.get(st.camp)) html = V.welcome();
  else html = (VIEWS[route] || V.home)();
  if (['graph', 'timeline', 'images', 'tables', 'plans', 'players'].includes(tab)) tab = 'world'; if (tab === 'calset') tab = 'calendar';
  if (!up) bars(tab, route);
  const a = document.activeElement, id = a && a.id, sel = a && 'selectionStart' in a ? safe(() => [a.selectionStart, a.selectionEnd]) : null, same = lastRoute === route;
  const keep = same ? ['#main', '#mscroll', '.side', '.pick', '.pane', '.brewp', '#script'].map(q => { const e = $(q); return e && [q, e.scrollTop, e.scrollLeft]; }).filter(Boolean) : [];
  const typed = same ? [...main.querySelectorAll('input[id]:not([data-f],[data-live],[data-ini],[data-mark],[type=range],[type=checkbox])')].filter(e => e.value !== e.defaultValue).map(e => [e.id, e.value]) : []; // half-filled forms survive a redraw
  const folds = () => { const n = {}; return [...main.querySelectorAll('details')].map(e => { const k = e.querySelector('summary')?.textContent || ''; n[k] = (n[k] || 0) + 1; return [k + n[k], e]; }); }, was = same ? new Map(folds().map(([k, e]) => [k, e.open])) : null; // boxes and cards stay as they were folded
  main.innerHTML = html; if (was?.size) for (const [k, e] of folds()) if (was.has(k)) e.open = was.get(k);
  for (const t of main.querySelectorAll('.tabs>.on')) { const p = t.parentNode; if (t.offsetLeft - p.offsetLeft + t.offsetWidth > p.clientWidth) p.scrollLeft = t.offsetLeft - p.offsetLeft - 30; } // on a phone the chosen tab may lie past the edge
  typed.forEach(([i, v]) => { const e = document.getElementById(i); if (e) e.value = v; });
  keep.forEach(([q, t, l]) => { const e = $(q); if (e) { e.scrollTop = t; e.scrollLeft = l; } });
  if (id && same) { const e = document.getElementById(id); if (e && e !== document.activeElement) { e.focus({ preventScroll: true }); if (sel && sel[0] !== null) safe(() => e.setSelectionRange(...sel)); else if (e.type === 'number') e.select(); } } // number boxes cannot report a selection, so typing after Tab must still replace
  if (!same) { main.scrollTop = 0; scrollTo(0, 0); lastRoute = route; if (!route.startsWith('d-') || !st.edit) main.focus({ preventScroll: true }); }
  if (!up) naming(route);
  pictures(); if (route === 'graph') graph(); gaugeDraw(); pinchable(); dress(lookOf(S.docs.get(st.camp))); if (!up) widgets(); if (Talk.lost()) Talk.stop(); inner.clear(); seeSoon();
  if (up) up.duo.drawn(me, { tab, title: V.nameOf(route) });
}
const bars = (tab, r) => { $('#nav').innerHTML = V.nav(tab, r); $('#nav').hidden = !S.docs.get(st.camp); $('#top').innerHTML = V.top(D.on); };
const naming = r => { document.title = (r.startsWith('d-') ? titleOf(S.docs.get(r.slice(2))) + ' – ' : '') + (S.docs.get(st.camp)?.name || 'Campaign Manager'); };
const widgets = () => { widget(); clearTimeout(widgetSoon); widgetSoon = setTimeout(calWidget, 800); };
function around() { const r = D[Duo.target()].h; bars(Duo.tab(), r); naming(r); dress(lookOf(S.docs.get(st.camp))); widgets(); } // the window around two pages
// ---- keeping the place when the width changes, as it does when a phone is folded or turned: the lines break elsewhere, so
// what was at the top of the screen is put back there. The same goes for boxes that scroll by themselves
let at1 = null, seeing; const inner = new Map(), PARTS = 'h1,h2,h3,h4,p,li,tr,dt,textarea,.fld,.room,.pcard,img', box1 = () => getComputedStyle(main).overflowY === 'auto' ? main : document.scrollingElement;
const edge = () => Math.max(0, main.getBoundingClientRect().top, up ? 0 : $('#top').getBoundingClientRect().bottom);
function see() { const y = edge(); at1 = null; if (box1().scrollTop < 8) return; for (const e of main.querySelectorAll(PARTS)) { const r = e.getBoundingClientRect(); if (r.height && r.bottom > y + 2) { at1 = { e, f: r.top < y ? (y - r.top) / r.height : 0, off: Math.max(0, r.top - y) }; return; } } }
const seeSoon = () => { clearTimeout(seeing); seeing = setTimeout(see, 120); };
function settleAt(p) { if (!p?.e?.isConnected) return; const r = p.e.getBoundingClientRect(); box1().scrollTop += r.top - (edge() + p.off - p.f * r.height); }
const where = () => at1 && { i: [...main.querySelectorAll(PARTS)].indexOf(at1.e), f: at1.f, off: at1.off }, putAt = p => { if (p) settleAt({ ...p, e: main.querySelectorAll(PARTS)[p.i] }); see(); };
addEventListener('scroll', e => { const t = e.target; if (t === document || t === main) seeSoon(); else if (main.contains(t)) inner.set(t, [(t.scrollLeft + t.clientWidth / 2) / t.scrollWidth, (t.scrollTop + t.clientHeight / 2) / t.scrollHeight]); }, { capture: true, passive: true });
let wide = innerWidth; addEventListener('resize', () => {
  if (D.on) { Duo.paint(); frame(); } if (innerWidth === wide) return; wide = innerWidth; clearTimeout(seeing); settleAt(at1);
  for (const [e, [x, y]] of inner) if (e.isConnected) { e.scrollLeft = x * e.scrollWidth - e.clientWidth / 2; e.scrollTop = y * e.scrollHeight - e.clientHeight / 2; }
  const t = document.activeElement; if (t?.tagName === 'TEXTAREA' && t.scrollHeight > t.clientHeight) { const y = t.selectionEnd / (t.value.length || 1) * t.scrollHeight; if (y < t.scrollTop || y > t.scrollTop + t.clientHeight - 30) t.scrollTop = y - t.clientHeight / 2; } // about where the cursor is
});
const safe = f => { try { return f(); } catch { return null; } };
// Wait for a tap or a keystroke to finish before replacing what is under it
function refresh() { stale = true; setTimeout(tryDraw); } // after the keypress, so Tab has already moved on
function tryDraw() {
  if (!stale || down) return; const a = document.activeElement;
  if (a && main.contains(a) && a.dataset.live !== undefined) return drawList();
  if (a && main.contains(a) && /TEXTAREA|INPUT/.test(a.tagName) && !['range', 'checkbox'].includes(a.type) && a.dataset.dirty) return;
  draw();
}
addEventListener('pointerdown', () => { down = true; }, true);
for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => setTimeout(() => { down = false; tryDraw(); }, 30), true);
const toTab = (id, k) => { st.local['tab' + id] = k; };
let said = ''; // a search that was found in a transcript opens it already filtered
const arrive = () => { flush(); st.local.pin = st.local.gauge = st.local.cut = st.local.many = st.local.dest = null; st.tq = said; said = ''; if (st.tq) toTab(location.hash.slice(3), 'during'); if (location.hash.slice(1) !== 'd-' + st.edit) st.edit = null; draw(); if (dlg.open) dlg.close(); };
addEventListener('hashchange', () => { if (!D.on && !up) arrive(); });
addEventListener('popstate', e => { if (up) return; const x = e.state?.duo; if (x) { if (!D.on) { flush(); st.edit = null; main.innerHTML = ''; route = ''; } Duo.back(x); } else if (D.on) { Duo.stop(); arrive(); } });
function drawList() { stale = false; const im = $('#ilist'); if (im) { im.innerHTML = V.imageList(); pictures(im); } const c = $('#script'), tq = $('#tq'); if (c && tq) c.innerHTML = V.scriptRows(tq.dataset.x); const l = $('#plist'); if (l) l.innerHTML = V.pageList(route.startsWith('d-') ? route.slice(2) : null); const r = $('#rrows'); if (r) r.innerHTML = V.ruleRows(st.rules.tab, st.rules.q, st.rules.f, 'openRule', '', st.rules.s); }
async function pictures(root = document) { for (const e of root.querySelectorAll('img[data-blob]:not([src])')) { const u = await S.blobUrl(e.dataset.blob); if (u) e.src = u; else e.alt = 'This picture has not reached this device yet.'; } }

const ownRules = () => { const l = {}; for (const d of S.list('brew')) if (ONE[d.tab]) (l[d.tab] ??= []).push(toRule(d)); addOwn(l); };
offs.push(S.onChange((id, why) => {
  const afar = why === 'typing' && (up || hub).typer !== self; // typed on the other side
  if (S.docs.get(id)?.kind === 'brew') { if (!up) ownRules(); const p = $('#brewp'); if (p && why === 'typing' && route === 'd-' + id) p.innerHTML = V.brewView(S.docs.get(id)); }
  if (why === 'typing' && $('#tabp') && route === 'd-' + id) $('#tabp').innerHTML = V.tabSee(S.docs.get(id));
  V.dirtyIndex(); changed = true; edits++; if (why !== 'remote' && !up) Sync.schedule();
  if (S.docs.get(id)?.kind === 'conf') here().then(refresh); // what still has to be copied depends on where recordings are kept
  if (!up) { clearTimeout(widgetSoon); widgetSoon = setTimeout(() => { widget(); calWidget(); }, 800); }
  if (up && route === 'd-' + id) up.duo.named(me, V.nameOf(route));
  if (why === 'typing' && !afar) return;
  const a = document.activeElement; // text being edited here takes in what another device sent
  if ((why === 'remote' || afar) && a?.dataset.doc === id && a.dataset.f && !a.dataset.dirty) { const v = a.dataset.f.split('.').reduce((o, k) => o?.[k], S.docs.get(id)); if (typeof v === 'string' && v !== a.value) { const p = a.selectionStart; a.value = v; safe(() => a.setSelectionRange(p, p)); } }
  refresh();
}));
if (!up) S.onFail(e => toast(e?.name === 'QuotaExceededError' ? 'This device is out of storage, so that change was not saved.' : 'That change could not be saved on this device.'));

let changed = false; // since the last automatic backup
// ---- fields: every change goes straight to the device
let pend = null, ptimer;
function setField(el, why) {
  const { doc, f, t } = el.dataset, d = S.docs.get(doc); if (!d || d.deleted) return;
  (up || hub).typer = self; let v = el.value; if (t === 'n') v = v === '' ? null : +v;
  if (f === 'tagText') return S.patch(doc, { tags: [...new Set(v.split(',').map(x => x.trim().replace(/^#/, '')).filter(Boolean))] }, why);
  if (f === 'active') v = v === 'true';
  if (f === 'title' && ['entry', 'brew', 'table'].includes(d.kind) || f === 'name' && d.kind === 'enc') return rename(d, v, why, f);
  const ks = f.split('.'), copy = structuredClone(d); let o = copy; while (ks.length > 1) { const k = ks.shift(), own = Array.isArray(o) && o.find(x => x.id === k); if (Array.isArray(o) && !own && !o[k]) return; o = own || (o[k] ??= {}); } o[ks[0]] = v;
  S.patch(doc, { [f.split('.')[0]]: copy[f.split('.')[0]] }, why);
}
let oldTitle = {};
function rename(d, v, why, f = 'title') { oldTitle[d.id] ??= d[f] || ''; S.patch(d.id, { [f]: v }, why); }
function relink(id) { // once a page has a new name, links to the old one follow it
  const was = oldTitle[id], d = S.docs.get(id); delete oldTitle[id]; const to = d?.kind === 'enc' ? d.name : d?.title, enc = d?.kind === 'enc', tab = d?.kind === 'table';
  if (tab && was !== undefined && !d.deleted && to?.trim() && V.tables(to).length > 1) { const name = V.freeName(to, id, V.tables); S.patch(id, { title: name }); oldTitle[id] = was ?? to; toast(`Another table is called ${to}, so this one is now ${name}`); return relink(id); }
  if (!was || !d || d.deleted || was === to || !to?.trim() || (enc ? V.fights(was).length : tab ? V.tables(was).length : V.find(was))) return; let n = 0;
  // A fight, a table and a page can share a name. Then a card belongs to the fight, or else the table, and a link to the page. Inside tables a link means the table first
  const fight = V.fights(was).length > 0, other = V.tables(was).length > 0, card = enc || (!fight && (tab || !other)), plain = enc ? !V.find(was) : !tab || (!V.find(was) && !fight); let inTab = false;
  const re = new RegExp('(!?)\\[\\[\\s*' + was.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*(\\|[^\\]]*)?\\]\\]', 'gi'), fix = s => typeof s === 'string' ? s.replace(re, (m, p, a) => (p && /^\|\s*table\s*$/i.test(a || '') ? tab : p ? card : inTab ? tab || (plain && !other) : plain) ? `${p}[[${to}${a || ''}]]` : m) : s;
  if (enc && !/[[\]|]/.test(to) && V.fights(to).length > 1 && ['entry', 'sess', 'image', 'pc'].flatMap(live).some(x => JSON.stringify(x) !== JSON.stringify(x, (_, y) => fix(y)))) { const name = V.freeName(to, id); S.patch(id, { name }); oldTitle[id] = was; toast(`Another fight is called ${to}, so this one is now ${name}`); return relink(id); }
  for (const x of ['entry', 'pc', 'sess', 'map', 'image', 'table'].flatMap(live)) { inTab = x.kind === 'table'; const o = x.kind === 'sess' ? relinked(x, fix) : {}; for (const k of ['body', 'notes', 'features', 'rows']) if (fix(x[k]) !== x[k]) o[k] = fix(x[k]); if (x.fields) { const f = Object.fromEntries(Object.entries(x.fields).map(([k, y]) => [k, fix(y)])); if (JSON.stringify(f) !== JSON.stringify(x.fields)) o.fields = f; } if (x.plan?.steps) { const l = x.plan.steps.map(y => ({ ...y, t: fix(y.t), ...(y.sign && { sign: fix(y.sign) }) })); if (JSON.stringify(l) !== JSON.stringify(x.plan.steps)) o.plan = { ...x.plan, steps: l }; } if (Object.keys(o).length) { S.patch(x.id, o); n++; } }
  if (n) toast(`Updated links in ${n} page${n > 1 ? 's' : ''}`);
}
function flush() { clearTimeout(ptimer); if (pend) { const e = pend; pend = null; delete e.dataset.dirty; setField(e, 'typing'); } }
document.addEventListener('input', e => {
  const t = e.target, L = t.dataset.live;
  if (L === 'filter') { st.filter = t.value; return drawList(); } if (L === 'rq') { st.rules.q = t.value; return drawList(); }
  if (L === 'iq') { st.iq = t.value; return drawList(); }
  if (L === 'tq') { st.tq = t.value; return drawList(); }
  if (L === 'sb') { clearTimeout(sbTimer); sbTimer = setTimeout(statDraw, 250); return; }
  if (L === 'card') { $('#cards').innerHTML = V.cardRows(t.value); return; }
  if (L === 'pal') return palette(t.value); if (L === 'pk') return pickRows(); if (L === 'use') { $('#uses').innerHTML = V.useRows(t.dataset.x, t.value); return; }
  if (t.dataset.f && t.tagName !== 'SELECT') { if (pend && pend !== t) flush(); pend = t; t.dataset.dirty = 1; clearTimeout(ptimer); ptimer = setTimeout(flush, 500); } if (t.closest('.ta')) autolink(t);
});
document.addEventListener('change', async e => {
  const t = e.target, L = t.dataset.live;
  if (L === 'type') { st.type = t.value; return drawList(); } if (L === 'rf') { if (dlg.open) return pickRows(); st.rules.f = t.value; return drawList(); } if (L === 'rs') { if (dlg.open) return pickRows(); st.rules.s = t.value; return drawList(); }
  if (L === 'calm') return calTo([V.calSpot().y, t.value, 1]); if (L === 'caly') { const v = V.calSpot(); return calTo([t.value === '' ? v.y : Cal.year(t.value), v.m.id, 1]); }
  if (t.dataset.times !== undefined) { st.times = +t.value; if (t.id === 'tn-menu') { modal('Random table', V.tabMenu()); $('#tn-menu').focus(); } return refresh(); }
  if (t.dataset.cal) return calField(t);
  if (t.dataset.f) { if (pend === t) flush(); else setField(t); if (t.dataset.f === 'title' || t.dataset.f === 'name') relink(t.dataset.doc); return refresh(); }
  if (t.dataset.ini) { const [en, c] = t.dataset.ini.split(' '); return comb(en, c, { init: t.value === '' ? null : +t.value }); }
  if (t.dataset.band) { const [en, c] = t.dataset.band.split(' '), e = S.docs.get(en), m = new Set(V.mates(e, c).map(y => y.id)); return S.patch(en, { list: e.list.map(y => m.has(y.id) ? { ...y, init: t.value === '' ? null : +t.value } : y) }); } // all of a band at once
  if (t.dataset.temp) { const [en, c] = t.dataset.temp.split(' '), y = V.resolve(S.docs.get(en).list.find(z => z.id === c)), temp = Math.max(0, Math.floor(+t.value) || 0); t.value = temp || ''; return y.src ? S.patch(y.pc, { temp }) : comb(en, c, { temp }); } // a party member's are kept on their sheet
  if (t.dataset.mark) { const [s, m] = t.dataset.mark.split(' '); return S.patch(s, { marks: S.docs.get(s).marks.map(x => x.id === m ? { ...x, n: t.value } : x) }); }
  if (t.dataset.show) { flush(); const d = S.docs.get(t.dataset.show); S.patch(d.id, { show: { ...d.show, [t.dataset.k]: t.checked } }); const id = t.id; dlg.querySelector('.share').outerHTML = V.shareBox(S.docs.get(d.id), ticked(), trail.length > 0); pictures(dlg); alsoCount(); return document.getElementById(id)?.focus(); }
  if (t.dataset.tick) { const [s, k, i, by] = t.dataset.tick.split(' '); return S.patch(s, { [k]: S.docs.get(s)[k].map(x => x.id === i ? { ...x, done: t.checked ? by : '' } : x) }); }
  if (t.dataset.sb) { sb.list[t.dataset.sb].on = t.checked; return statCount(); } if (t.dataset.sbh) { sb.list[t.dataset.sbh].how = t.value; return; }
  if (t.dataset.ru) return rollSet(t); if (t.dataset.rk) { const w = st.local.ro, k = t.dataset.rk; if (t.checked) { w.on.add(k); rollRow(w, k); } else { w.on.delete(k); delete w.v[k]; } return rollDraw(); }
  if (t.dataset.mix) { const m = st.local.mix; t.checked ? m.off.delete(t.dataset.mix) : m.off.add(t.dataset.mix); return mixDraw(); }
  if (t.name === 'mixb') { st.local.mix.both = t.value === '1'; return mixDraw(); }
  if (t.id === 'mixf' || t.id === 'mixi') { const m = st.local.mix; t.id === 'mixf' ? mixTo(t.value, t.value === m.into ? m.from : m.into) : mixTo(t.value === m.from ? m.into : m.from, t.value); return mixDraw(); }
  if (t.dataset.also) return alsoCount();
  if (t.dataset.gap) { const g = st.local.gap; t.checked ? g.on.add(t.dataset.gap) : g.on.delete(t.dataset.gap); return gapDraw(); }
  if (t.dataset.many) { const on = st.local.many; t.checked ? on.add(t.dataset.many) : on.delete(t.dataset.many); return draw(); }
  if (t.dataset.aura) return S.patch(t.dataset.aura, { aura: t.checked });
  if (t.id === 'scrub') return playAt(t.dataset.x, +t.value);
  if (t.dataset.opt === 'theme') { await S.setKV('theme', t.value); return theme(t.value); }
  if (t.dataset.opt === 'keep') return t.value === 'folder' ? A.folderPick() : A.folderOff();
  if (t.dataset.opt === 'wifi') { await Folder.wifi(t.checked); Sync.schedule(500); return refresh(); }
  if (t.dataset.opt === 'audio') { await Sync.setOpt({ audio: t.checked }); return refresh(); }
});
addEventListener('pagehide', flush);
document.addEventListener('focusout', () => setTimeout(tryDraw, 60));

// ---- [[ autocomplete
let acList = [], acI = 0, acCard = false;
function autolink(t) {
  const box = $('#ac'); if (!box) return; const at = t.closest('.ta'); if (box.parentNode !== at) at.append(box); const m = t.value.slice(0, t.selectionStart).match(/(!?)\[\[([^\[\]|\n]{0,60})$/); if (!m) { box.hidden = true; return; }
  const q = m[2].toLowerCase(), own = [...['entry', 'pc', 'sess', 'map'].flatMap(live), ...S.list('brew').filter(d => d.title?.trim())].map(titleOf); acCard = !!m[1]; if (acCard && !q.trim()) { box.hidden = true; return; } acList = [...new Set(acCard ? V.cardNames() : [...own, ...live('enc').map(titleOf), ...live('table').map(titleOf)])].filter(x => x.toLowerCase().includes(q)).sort((a, b) => a.toLowerCase().indexOf(q) - b.toLowerCase().indexOf(q) || a.localeCompare(b)).slice(0, 6);
  if (!acCard && q.trim() && !acList.some(x => x.toLowerCase() === q)) acList.push(m[2].trim()); acI = 0; box.hidden = !acList.length; acShow();
}
const acShow = () => { $('#ac').innerHTML = acList.map((x, i) => `<button data-act="ac" data-x="${i}" class="${i === acI ? 'on' : ''}">${esc(x)}${acCard || V.find(x) ? '' : V.fights(x).length ? ' <small>fight</small>' : V.tables(x).length ? ' <small>table</small>' : ' <small>new page</small>'}</button>`).join(''); };
function acPick(i) { const t = $('#ac').closest('.ta').querySelector('textarea,input'), p = t.selectionStart, a = t.value.slice(0, p).replace(/\[\[[^\[\]\n]*$/, '[[' + acList[i] + ']]'), b = t.value.slice(p).replace(/^\]\]/, ''); t.value = a + b; t.focus(); t.setSelectionRange(a.length, a.length); $('#ac').hidden = true; t.dispatchEvent(new Event('input', { bubbles: true })); }
addEventListener('keydown', e => {
  const tb = e.target.closest?.('[role=tab]'), step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (tb && step && !e.altKey) { const l = [...tb.parentNode.children]; e.preventDefault(); return l[(l.indexOf(tb) + step + l.length) % l.length].click(); }
  const box = $('#ac');
  if (box && !box.hidden && box.parentNode === e.target.closest?.('.ta')) { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); acI = (acI + (e.key === 'ArrowDown' ? 1 : acList.length - 1)) % acList.length; return acShow(); } if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); return acPick(acI); } if (e.key === 'Escape') { box.hidden = true; return; } }
  if (e.target.classList?.contains('day') && !e.ctrlKey && !e.altKey && !e.metaKey) { const l = [...document.querySelectorAll('.day')], k = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: V.cal().week.length, ArrowUp: -V.cal().week.length }[e.key], to = k && l[l.indexOf(e.target) + k]; if (to) { e.preventDefault(); return to.focus(); } }
  if (st.local.gauge && !dlg.open && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && gaugeKey(e)) return e.preventDefault();
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); act('search'); }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'm' && rec.on) { e.preventDefault(); act('mark'); }
  if (e.ctrlKey && e.key === '\\') { e.preventDefault(); up ? up.act('duo') : A.duo(); }
  if (e.target.id === 'pal' && e.key === 'Enter') { e.preventDefault(); dlg.querySelector('.pick a, .pick button')?.click(); }
});

// ---- messages and dialogs
let ttimer; function toast(text, label, fn) { const on = D.on && Duo.app(Duo.target()); if (on) return on.toast(text, label, fn); const t = $('#toast'); t.innerHTML = `<span>${esc(text)}</span>${label ? `<button>${esc(label)}</button>` : ''}`; t.className = 'on'; if (label) t.querySelector('button').onclick = () => { t.className = ''; fn(); }; clearTimeout(ttimer); ttimer = setTimeout(() => { t.className = ''; }, label ? 9000 : 3500); }
function modal(title, html) { dlg.innerHTML = `<div class="dh"><h2>${esc(title)}</h2><button class="x" data-act="close" aria-label="Close">×</button></div>${html}`; if (!dlg.open) dlg.showModal(); pictures(dlg); }
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); }); dlg.addEventListener('close', () => { if (!dlg.open) dlg.innerHTML = ''; /* it may be open again by now */ if (st.local.gauge?.mode === 'scale') st.local.gauge.pts = []; askDone(); snapEnd(); refresh(); });
function files(accept, multiple = false, camera = false) { return new Promise(ok => { const i = document.createElement('input'); i.type = 'file'; if (camera) i.capture = 'environment'; i.accept = accept; i.multiple = multiple; i.onchange = () => ok([...i.files]); i.oncancel = () => ok([]); i.click(); }); }
const readable = async file => await createImageBitmap(file).catch(() => null) || (toast('That file is not a picture this device can read.'), null);
function redraw(b, max, q) { const k = Math.min(1, max / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = b.width * k; c.height = b.height * k; const g = c.getContext('2d'); if (!g) return null; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height); return new Promise(ok => c.toBlob(ok, 'image/jpeg', q)); }
async function shrink(file, max) { // keep pictures small enough to sync
  const b = await readable(file); return !b ? null : Math.max(b.width, b.height) <= max && file.size < 1.5e6 && /webp|jpeg|png/.test(file.type) ? file : redraw(b, max, .86);
}
async function mapPicture(file) { // people zoom far into maps, so these keep much more detail. Large ones are always JPEG, which a phone can open without unpacking all of it
  const b = await readable(file); if (!b) return null; const wide = b.width, tall = b.height, done = blob => (b.close(), { blob, tall: tall / wide });
  if (Math.max(wide, tall) <= 12000 && (file.type === 'image/jpeg' ? file.size < 15e6 : file.size < 1.5e6 && /webp|png/.test(file.type))) return done(file);
  for (const [max, q] of [[12000, .86], [12000, .7], [8192, .8], [4096, .86]]) { const out = await redraw(b, max, q); if (out && out.size < 30e6) return done(out); } // a device short of memory may only manage a smaller one
  toast('That picture is too large for this device.'); return done(null);
}
async function save(name, blob) {
  if (phone) return phone.save(name, blob).then(() => toast('Saved in Downloads, Campaign Manager'), () => toast('That file could not be saved. Check that this device has space.'));
  const f = new File([blob], name, { type: blob.type });
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60e3);
}
const fileName = s => (s || 'Untitled').replace(/[\\/:*?"<>|#^[\]]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) || 'Untitled';

// ---- helpers
function pick(id) { if (!id) return; const was = st.camp; st.camp = id; V.dirtyIndex(); S.setKV('camp', id); if (was !== id) for (const c of others()) c.moved(); }
const taken = d => `${titleOf(d)} is already the name of something else (${V.kindName(d).toLowerCase()}). Choose another name.`;
const firstWords = s => { const l = s.split('\n')[0].replace(/[[\]#*>|]/g, '').trim(), c = l.slice(0, 50); return (l.length > 50 ? c.replace(/\s+\S*$/, '') + '…' : c) || 'Note'; };
const make = (kind, x) => S.put({ kind, camp: st.camp, ...x });
function newEntry(type, title = '', folder = null) { const d = make('entry', { type, title, ...(folder && { folder }), fields: type === 'quest' ? { Status: 'Active' } : {}, body: '', tags: [] }); st.edit = d.id; if (dlg.open) dlg.close(); go('d-' + d.id); setTimeout(() => $(title ? `#f-${d.id}-body` : `#f-${d.id}-title`)?.focus(), 50); return d; }
const comb = (en, c, x) => S.patch(en, { list: S.docs.get(en).list.map(y => y.id === c ? { ...y, ...x } : y) });
const newFight = name => make('enc', { name, list: live('pc').filter(p => p.active !== false).map(p => ({ id: sid(), pc: p.id, n: p.name })), round: 0, turn: null });
const foe = m => ({ id: sid(), i: m.i, n: m.n, ac: m.ac, hp: m.hp, max: m.hp, im: mod(m.ab[1]), xp: m.xp || 0, cr: m.cr, ...(m.ro && { ro: m.ro }), conds: [] });
function addFoes(en, list) { const e = S.docs.get(en), l = [...(e.list || [])]; for (const c of list) { const base = c.n, n = l.filter(x => x.n === base || x.base === base); if (n.length) { if (n.length === 1 && !n[0].base && !n[0].pc) l[l.indexOf(n[0])] = { ...n[0], base, n: base + ' 1' }; const top = Math.max(1, ...l.filter(x => x.base === base).map(x => +x.n.slice(base.length) || 1)); c.base = base; c.n = `${base} ${top + 1}`; } if (e.round) { const k = V.band(c), mate = k && l.filter(x => V.band(x) === k && x.init != null).sort((a, b) => (b.hp > 0) - (a.hp > 0))[0]; c.init = mate ? mate.init : die(20) + (c.im || 0); } l.push(c); } S.patch(en, { list: l }); }
function fell(en, y, left, was) { // `was` is the damage left over that did it
  const hp = y.hp; st.over = left > 0 ? { en, c: was ? was.c : y.id, left } : null; comb(en, y.id, { hp: 0 }); draw(); toast(`${y.n} is down`, 'Undo', () => { st.over = was; comb(en, y.id, { hp }); draw(); });
}
function hurt(cur, max, temp, k, n) { if (k === 'temp') return { temp: Math.max(temp || 0, n) }; if (k === 'heal') return { hp: Math.min(max, Math.max(0, cur) + n) }; const t = Math.min(temp || 0, n); return { hp: Math.max(0, cur - n + t), temp: (temp || 0) - t }; }
function doRoll(x, label, adv = 0, plain) { // `plain` when a 20 is no critical hit
  const r = roll(x, adv); if (!r) return toast('Try something like 2d6+3'); if (plain && r.nat === 20) r.plain = true; st.rolls.unshift({ ...r, x, label, at: Date.now() }); st.rolls.length = Math.min(st.rolls.length, 40);
  if (dlg.open && $('#dlog')) $('#dlog').innerHTML = rollLog(); else { const t = $('#toast'); toast(''); t.className = 'on rolled' + (r.nat === 20 && !plain ? ' crit' : r.nat === 1 ? ' fumble' : ''); t.innerHTML = `<b>${r.total}</b><span>${esc(label || x)}<small>${esc(x)}: ${esc(r.detail)}</small></span>`; clearTimeout(ttimer); ttimer = setTimeout(() => { t.className = ''; }, 6000); }
  return r;
}
const cameUp = id => [...st.rolls.map(r => r.tab).filter(Boolean), ...Object.values(st.drawn).flat()].find(r => r.id === id); // a result of a random table
const rollLog = () => st.rolls.map(r => r.tab ? `<li><b>${r.tab.all ? '×' + r.tab.all.length : r.tab.n}</b>${V.drawn1(r.tab, 0, true)}</li>` : `<li><b class="${r.nat === 20 && !r.plain ? 'crit' : r.nat === 1 ? 'fumble' : ''}">${r.total}</b><span>${esc(r.label || r.x)}<small>${esc(r.x)}: ${esc(r.detail)}</small></span></li>`).join('') || '<li class="mut">Rolls appear here.</li>';
async function here() { st.here = new Set(await S.blobKeys()); st.sent = await S.getKV('sent') || {}; st.unsent = Folder.canSend() ? (await Folder.waiting()).length : 0; const e = await navigator.storage?.estimate?.().catch(() => null); st.usage = { ...(e || {}), kept: await navigator.storage?.persisted?.().catch(() => false) }; }
async function playAt(id, ms) { try { if (await Rec.seek(id, ms) === false) toast(Folder.home() && !Folder.shelf.ok ? 'The folder with your recordings cannot be found.' : Folder.inFolder() ? 'That part is not on this device.' : 'That part is on another device. Download it first.'); } catch (e) { toast(e.message); } refresh(); }

// ---- the search palette and pickers
function palette(q) {
  q = q.trim(); const l = q.toLowerCase(), all = V.visible(['entry', 'pc', 'sess', 'enc', 'map', 'image', ...(st.playerView ? [] : ['table'])].flatMap(live)), hit = all.map(d => { const t = titleOf(d).toLowerCase(); return [d, !l ? 4 - d.updated / 1e14 : t === l ? 0 : t.startsWith(l) ? 1 : t.includes(l) ? 2 : (d.tags || []).some(x => x.toLowerCase().includes(l)) ? 3 : JSON.stringify([d.body, d.rows, d.fields, d.notes, d.kind === 'sess' && writing(d), (d.marks || []).map(m => m.n)]).toLowerCase().includes(l) && !st.playerView ? 4 : d.kind === 'sess' && l.length > 2 && !st.playerView && Ear.lowText(d.id).includes(l) ? 5 : 9]; }).filter(x => x[1] < 9).sort((a, b) => a[1] - b[1]).slice(0, 12);
  const name = { pc: 'Party', sess: 'Session', enc: 'Encounter', map: 'Map', image: 'Image', table: 'Random table' }, rule = l.length > 1 ? Object.keys(R).flatMap(t => R[t].filter(x => x.n.toLowerCase().includes(l) && !(x.gm && st.playerView)).sort((a, b) => !!b.hb - !!a.hb).slice(0, 4).map(x => [t, x])) : [];
  $('#palr').innerHTML = hit.map(([d, n]) => `<li><a href="#d-${d.id}"${n === 5 ? ` data-said="${esc(q)}"` : ''}><b>${esc(titleOf(d))}</b><small>${n === 5 ? 'Said in session' : name[d.kind] || TYPES[d.type]?.[0] || ''}</small></a></li>`).join('') + rule.map(([t, x]) => `<li><button data-act="rule" data-x="${t} ${esc(x.i)}"><b>${esc(x.n)}${x.hb ? ' <em>Yours</em>' : ''}</b><small>${{ monsters: 'Monster', spells: 'Spell', items: 'Magic item', conditions: 'Condition' }[t]}</small></button></li>`).join('') + (q && !st.playerView && !V.find(q) ? `<li><button data-act="createLinked" data-x="${esc(q)}"><b>Create “${esc(q)}”</b><small>New page</small></button></li>` : '');
}
let pk = null;
function picker(title, tab, act, x) { pk = { tab, act, x }; modal(title, `<div class="tools"><input id="pq" data-live="pk" type="search" placeholder="Search" aria-label="Search" autocomplete="off">${V.ruleFilter(tab, '')}${V.sourceFilter(tab)}</div><ul class="pick" id="pkr"></ul>`); pickRows(); }
function pickRows() {
  const q = $('#pq').value, f = $('#dlg #rf')?.value || '', s = $('#dlg #rs')?.value || '', own = pk.tab === 'monsters' ? live('entry').filter(d => d.type === 'creature' && titleOf(d).toLowerCase().includes(q.toLowerCase()) && !f && (!s || s === 'own')) : [];
  $('#pkr').innerHTML = own.map(d => `<li><button data-act="addOwn" data-x="${pk.x} ${d.id}"><b>${esc(titleOf(d))}</b><small>Yours</small></button></li>`).join('') + V.ruleRows(pk.tab, q, f, pk.act, pk.x, s);
}

// ---- putting something into the text being written
let area = '', slot = null; // the box last written in, and where the cursor was when a menu opened
document.addEventListener('focusin', e => { if (e.target.matches?.('.ta textarea')) area = e.target.id; });
const box = () => { const t = area && document.getElementById(area); return t && main.contains(t) ? t : $('#main .ta textarea'); };
function hold() { const t = box(); if (!t) return false; flush(); const end = t.id === area ? null : t.value.length; slot = { id: t.id, a: end ?? t.selectionStart, b: end ?? t.selectionEnd }; return true; }
function put(make) { // make(selected lines) gives { text, from, to }: a block of its own, and what to select in it
  if (dlg.open) dlg.close(); const t = document.getElementById(slot?.id); if (!t) return; const v = t.value; let a = Math.min(slot.a, v.length), b = Math.min(slot.b, v.length);
  if (a !== b) a = v.lastIndexOf('\n', a - 1) + 1; const nl = v.indexOf('\n', b), end = nl < 0 ? v.length : nl; if (a !== b) b = end; else if (a && v[a - 1] !== '\n') a = b = end + (/^>/.test(v.slice(v.lastIndexOf('\n', a - 1) + 1)) ? v.slice(end).match(/^(?:\n>.*)*/)[0].length : 0); // whole lines, or after the line with the cursor, or before it from its start. A box is never split
  const o = make(v.slice(a, b)), head = v.slice(0, a).replace(/\n+$/, ''), tail = v.slice(b).replace(/^\n+/, ''), at = head ? head.length + 2 : 0;
  t.value = (head ? head + '\n\n' : '') + o.text + '\n\n' + tail; const last = o.text.length + (tail ? 0 : 2); t.focus(); t.setSelectionRange(at + (o.from ?? last), at + (o.to ?? last)); t.dispatchEvent(new Event('input', { bubbles: true })); flush();
}
const putCard = (name, kind) => /[[\]|]/.test(name) ? toast('A name with [, ] or | cannot be written as a card. Change the name first.') : put(() => ({ text: `![[${name}${kind ? '|' + kind : ''}]]` }));
// monsters, spells, magic items, conditions and tables read from pasted text and chosen files, shown before any is saved
let sb = { files: [], list: [] }, sbTimer;
function statDraw() {
  const box = $('#sbl'); if (!box) return; const low = s => s.trim().toLowerCase(), find = n => R.monsters.find(m => m.hb && low(m.n) === low(n)) || R.monsters.find(m => low(m.n) === low(n)), lost = [], kind = $('#sbk').value, seen = new Set(), was = new Map(sb.list.map(x => [x.key, x]));
  const all = [...sb.files, { t: $('#sbt').value }].flatMap(({ n, t }) => { const l = Paste.read(t, { kind, hint: sb.hint, find, file: n?.replace(/\.\w+$/, '') }); if (!l.length && t.trim()) lost.push((n ? `${n}: nothing found in it. ` : 'Nothing found in this text yet. ') + V.missed(kind)); return l; });
  const body = d => d.kind === 'table' ? JSON.stringify(Tab.parse(d.rows, d.dice)) : JSON.stringify(toRule({ ...d, id: '', gm: true }));
  sb.list = all.map(d => {
    const tab = d.tab, key = low(d.title), id = `${tab} ${key}`, x = { d, tab, key: id, ok: !d.only, notes: [...d.notes], on: true, how: 'swap' }; if (d.only) { x.on = false; x.r = { n: d.title }; x.notes.push(d.only === 'steel' ? 'This is for Draw Steel, MCDM’s own game. Its numbers do not fit 5e, so it cannot be added here. Their 5e stat blocks, as in Flee, Mortals!, can.' : d.only === 'here' ? 'This only names a monster that is already in the app, so there is nothing to add.' : 'This only names a monster and holds none of its numbers, so there is nothing to add.'); return x; }
    let own; if (tab === 'tables') {
      if (!S.docs.get(st.camp)) { x.on = x.ok = false; x.notes.push('Tables belong to a campaign. Start one first.'); } own = key && S.docs.get(st.camp) && V.tables(d.title)[0];
      x.doc = { kind: 'table', camp: st.camp, title: d.title, rows: d.rows, ...(d.dice && { dice: d.dice }), gm: true }; x.r = { n: d.title || 'Table without a name' }; if (!key) x.notes.push('It has no name. Write one on the line above it, or after adding it.'); x.notes.push(...Tab.parse(d.rows, d.dice).notes);
    } else {
      const { notes, only, ...rest } = d, doc = { kind: 'brew', tab, ...(tab === 'monsters' ? fromStat(d, sid) : rest) }; own = key && S.list('brew').find(b => b.tab === tab && low(b.title || '') === key); doc.source ||= $('#sbs').value.trim() || own?.source || ''; x.doc = doc; x.r = toRule({ ...doc, id: 'new' }); if (!key && tab !== 'monsters') x.notes.push('It has no name.');
    }
    if (key && seen.has(id)) { x.on = false; x.notes.push('Another one in this import has the same name.'); } else if (own) { if (body(own) === body(x.doc)) { x.on = false; x.notes.push('You already have this one, exactly like this.'); } else { x.old = own.id; x.notes.push(`You already have a ${V.WHAT[tab][0]} with this name.`); } } seen.add(id);
    const w = was.get(id); if (w && w.old === x.old && w.ok) { x.how = w.how; if (x.on) x.on = w.on; } return x;
  });
  box.innerHTML = V.doubts((sb.doubt ?? []).filter(w => $('#sbt').value.includes(w)), sb.photo) + V.statList(sb.list, lost); statCount();
}
function statCount() { const b = $('[data-act=statAdd]'), l = sb.list.filter(x => x.on); if (b) { b.textContent = l.length ? `Add ${V.tally(l)}` : 'Nothing chosen'; b.disabled = !l.length; } }
// photos of book pages: one after the other the page is marked by its corners and read, and its text joins the rest. Nothing leaves the device
let snap = null; const SHOT = 4200;
async function snapIn(l) { if (!l.length || !$('#sbt')) return; if (snap) { snap.l.push(...l); return snapHead(); } snap = { l, i: -1 }; await snapNext(); }
function snapEnd() { const on = snap; snap = null; if (on) { on.pic = null; Photo.stop(); } const f = $('#sbf'), p = $('#sbp'); if (f) f.hidden = false; if (p) p.innerHTML = ''; }
function snapHead() { const h = $('#sbp h3'); if (h) h.textContent = snap.l.length > 1 ? `Photo ${snap.i + 1} of ${snap.l.length}` : 'Mark the page'; }
async function snapNext() {
  const s = snap, f = s.l[++s.i]; if (!f) { snapEnd(); statDraw(); $('#sbl')?.scrollIntoView({ block: 'nearest' }); return; }
  $('#sbf').hidden = true; $('#sbp').innerHTML = '<p class="mut">Opening the photo…</p>'; const b = await readable(f); if (snap !== s) return b?.close(); if (!b) return snapNext();
  const k = Math.min(1, SHOT / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = b.width * k; c.height = b.height * k; c.getContext('2d', { willReadFrequently: true }).drawImage(b, 0, 0, c.width, c.height); b.close();
  const t = 240 / Math.max(c.width, c.height), m = document.createElement('canvas'); m.width = Math.max(8, c.width * t); m.height = Math.max(8, c.height * t); const g = m.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, m.width, m.height); s.pic = c; s.at = Photo.corners(g.getImageData(0, 0, m.width, m.height)); snapDraw();
}
function snapDraw() { // a smaller copy is shown, the large one is read
  const s = snap, box = $('#sbp'), k = Math.min(1, 1400 / Math.max(s.pic.width, s.pic.height)); box.classList.remove('busy'); box.innerHTML = V.snapForm(); snapHead(); const c = box.querySelector('canvas'); c.width = s.pic.width * k; c.height = s.pic.height * k; c.getContext('2d').drawImage(s.pic, 0, 0, c.width, c.height);
  box.querySelector('.snap').style.setProperty('--r', c.width / c.height); for (const b of box.querySelectorAll('.knob')) snapHold(b); snapMark(); dlg.scrollTop = 0;
}
function snapMark() { const l = snap.at; $('#sbp polygon').setAttribute('points', l.map(([x, y]) => `${x * 100},${y * 100}`).join(' ')); document.querySelectorAll('#sbp .knob').forEach((b, i) => { b.style.left = l[i][0] * 100 + '%'; b.style.top = l[i][1] * 100 + '%'; }); }
function snapHold(b) {
  const i = +b.dataset.k, box = b.parentNode, set = (x, y) => { if (!snap || snap.busy) return; const at = snap.at.map((p, j) => j === i ? [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))] : p); if (at.every(([x, y], j) => { const [a, b] = at[(j + 1) % 4], [c, d] = at[(j + 2) % 4]; return (a - x) * (d - b) - (b - y) * (c - a) > .004; })) { snap.at = at; snapMark(); } }; // never crossed over or folded in
  b.onpointerdown = e => { const r = box.getBoundingClientRect(), [x, y] = snap.at[i], dx = x - (e.clientX - r.left) / r.width, dy = y - (e.clientY - r.top) / r.height; b.setPointerCapture(e.pointerId); b.onpointermove = m => set((m.clientX - r.left) / r.width + dx, (m.clientY - r.top) / r.height + dy); };
  b.onpointerup = b.onpointercancel = () => { b.onpointermove = null; }; b.onkeydown = e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); const n = e.shiftKey ? .03 : .005; set(snap.at[i][0] + d[0] * n, snap.at[i][1] + d[1] * n); } };
}
dlg.addEventListener('paste', e => { const l = $('#sbt') ? [...e.clipboardData?.files ?? []].filter(f => f.type.startsWith('image/')) : []; if (l.length) { e.preventDefault(); snapIn(l); } });
// ---- a new page by questions. The page is made once it has a name and keeps every answer, so closing the window early loses nothing
function begin(type, title = '', folder = null) {
  const how = $('#dlg input[name=how]:checked'); if (how) S.setKV('ask', how.value); if (how?.value === '2' && Up.can(type, '')) return rollUp({ type, name: title, folder }); if (how?.value !== '1') return newEntry(type, title, folder);
  st.local.ask = { type, id: null, i: 0, name: title, val: title, text: '', secret: '', folder, cult: '', cult2: '', v: {} }; lastCult().then(c => { const w = st.local.ask; if (!w || w.c || w.cult || w.cult2) return; [w.cult, w.cult2] = Up.halves(c); if ($('#wc')) { $('#wc').value = w.cult; $('#wc2').value = w.cult2; } }); askDraw(); if (title && askKeep()) { st.local.ask.i = 1; askDraw(); }
}
const askSteps = () => steps(TYPES[st.local.ask.type][1]);
function askDraw() {
  const w = st.local.ask, all = askSteps(), k = all[w.i], d = S.docs.get(w.id); w.val = k === '' ? w.name : k === 'body' ? w.text : k === 'secret' ? w.secret : d.fields?.[k] || '';
  modal(`New ${TYPES[w.type][0].toLowerCase()}`, V.askBox(w, d, all, rollable(w.type).includes(k) || (k === '' && Up.can(w.type, '')))); const e = $('#wq'); e.focus(); e.oninput = () => { w.val = e.value; if (w.i && w.i < all.length - 1) $('#wqn').textContent = w.val.trim() ? 'Next' : 'Skip'; };
}
function askKeep() { // false when the page cannot have this name
  const w = st.local.ask, k = askSteps()[w.i], v = w.val.trim(), no = t => { if (dlg.open) { $('#wqe').textContent = t; $('#wq').focus(); } return false; };
  if (k === '') {
    if (!v) return no('It needs a name first.'); const has = V.find(v); if (has && has.id !== w.id) return no(taken(has)); w.name = v;
    if (w.id) S.patch(w.id, { title: v }); else w.id = make('entry', { type: w.type, title: v, ...(w.folder && { folder: w.folder }), fields: w.type === 'quest' ? { Status: 'Active' } : {}, body: '', tags: [] }).id; return true;
  }
  const d = S.docs.get(w.id); if (!d || d.deleted) return true;
  if (k === 'body' || k === 'secret') { w[k === 'body' ? 'text' : k] = w.val; const body = textOf(w.text, w.secret); if (body !== d.body) S.patch(w.id, { body }); return true; }
  const to = v && named(v, t => { const p = V.find(t); return p && p.id !== w.id && pagesFor(k).includes(p.kind === 'pc' ? 'pc' : p.type) ? { title: titleOf(p) } : null; }); if (to !== (d.fields?.[k] || '')) S.patch(w.id, { fields: { ...d.fields, [k]: to } }); return true;
}
function askDone() { const w = st.local.ask; if (!w || dlg.open) return; if (w.id) askKeep(); st.local.ask = null; if (w.id && w.used) S.patch(w.id, { culture: w.c.n }); if (w.id) { go('d-' + w.id); Sync.schedule(1000); } }
// ---- rolled details: a whole page at once, more facts for one that exists, or one answer to a question
const howAsk = async () => { const a = await S.getKV('ask'); return a === true ? '1' : a || '0'; }; // it used to be yes or no
const lastCult = async () => (await S.getKV('cult'))?.[st.camp] || '', keepCult = async w => S.setKV('cult', { ...await S.getKV('cult'), [st.camp]: Up.joined(w.cult, w.cult2) });
const rollYear = () => V.cal()?.now?.[0] ?? null, rollable = type => Up.facts(type).filter(k => k !== 'Year' || rollYear() !== null);
// Pages a fact may point to: never hidden ones, and those of the same culture before those of none. Another culture's are left out
function rollPool(w, k) {
  const over = k === 'Region' ? new Set(live('entry').map(d => Up.text(d.fields?.Region).trim().toLowerCase())) : null, wide = d => over.has(titleOf(d).toLowerCase()) || /region|kingdom|empire|country|duchy|county|continent|realm|province|republic|island/i.test(d.fields?.Kind || ''); // an inn is not a region
  const l = live('entry').filter(d => !d.gm && d.id !== w.id && pagesFor(k).includes(d.type) && d.title?.trim() && !/[[\]|]/.test(d.title) && V.find(titleOf(d))?.id === d.id && (k !== 'Region' || wide(d))), own = l.filter(d => Up.akin(d.culture, w.c.n)); return (own.length ? own : l.filter(d => !d.culture)).map(titleOf);
}
const roller = (w, v) => ({ type: w.type, c: w.c, g: w.g, folk: w.folk || '', name: w.name, v, year: rollYear(), pool: k => rollPool(w, k) });
const freshName = r => { let n; for (let i = 0; i < 30; i++) { n = Up.roll(r, ''); if (!V.find(n)) break; } return n; };
const rollNow = w => ({ ...S.docs.get(w.id)?.fields, ...w.v }); // what the page would say
function rollRow(w, k) { if (k === '') w.name = freshName(roller(w, rollNow(w))); else w.v[k] = Up.roll(roller(w, rollNow(w)), k); }
function rollFrom(w, k) { const seen = new Set(), go = k => { if (seen.has(k)) return; seen.add(k); rollRow(w, k); for (const x of Up.after(w.type, k)) if (x === '' ? !w.id && !w.typed : w.on.has(x)) go(x); }; go(k); }
function rollAll(w) {
  w.c = Up.choose(w.cult, w.cult2); w.g = w.sex !== '' ? +w.sex : w.id ? null : Math.random() < .5 ? 0 : 1; w.v = {}; for (const k of rollable(w.type)) if (w.on.has(k)) rollRow(w, k);
  const near = w.type === 'place' && w.on.has('Climate') && V.climates({ type: 'place', fields: { Region: rollNow(w).Region } })[0][1].match(/^Same as .*\((.+)\)$/); if (near) w.v.Climate = near[1]; // like the place it lies in, until rolled by itself
  if (!w.id && !w.typed) rollRow(w, '');
}
// The culture of the page itself, or else that of the place it belongs to
function cultOf(d) { const seen = new Set(); while (d && !seen.has(d.id)) { seen.add(d.id); if (Up.culture(d.culture)) return d.culture; const t = ['Region', 'Home', 'Headquarters', 'Where'].map(k => Up.text(d.fields?.[k]).trim()).find(Boolean); d = t && V.find(t); } return ''; }
async function rollUp({ id = null, type, name = '', folder = null }) {
  flush(); const last = await lastCult(), d = S.docs.get(id), t = d ? d.type : type, full = k => String(d?.fields?.[k] || '').trim() || (k === 'Climate' && d && V.climates(d)[0][1] !== 'Not set');
  const w = st.local.ro = { id, type: t, name, typed: !!name, folder, sex: '', folk: '', ...(([cult, cult2]) => ({ cult, cult2 }))(Up.halves(cultOf(d) || last)), v: {}, on: new Set(rollable(t).filter(k => !full(k))) }; rollAll(w); rollDraw();
}
function rollDraw() {
  const w = st.local.ro, d = S.docs.get(w.id), top = dlg.scrollTop, a = document.activeElement?.id; modal(w.id ? `Roll details for ${titleOf(d)}` : `Roll up a new ${Up.text(TYPES[w.type][0]).toLowerCase()}`, V.rollBox(w, d, rollable(w.type))); dlg.scrollTop = top; const e = a && document.getElementById(a); (e || $('#ru-all')).focus({ preventScroll: true });
  const n = $('#ru-name'); if (n) n.oninput = () => { w.name = n.value; w.typed = !!n.value.trim(); $('#ru-e').textContent = ''; };
}
function rollUse() {
  const w = st.local.ro, v = Object.fromEntries(Object.entries(w.v).filter(([k, x]) => w.on.has(k) && x)), d = S.docs.get(w.id);
  if (!w.id) {
    const name = w.name.trim(), has = name && V.find(name); if (!name || has) { $('#ru-e').textContent = name ? taken(has) : 'It needs a name.'; $('#ru-name').focus(); return; }
    const made = make('entry', { type: w.type, title: name, ...(w.folder && { folder: w.folder }), culture: w.c.n, fields: { ...(w.type === 'quest' && { Status: 'Active' }), ...v }, body: '', tags: [] }); dlg.close(); return go('d-' + made.id);
  }
  if (!d || d.deleted || d.type !== w.type) { dlg.close(); return toast('That page has changed in the meantime. Open it again.'); }
  const was = d.fields || {}, cult = d.culture; S.patch(w.id, { fields: { ...was, ...v }, culture: w.c.n }); dlg.close(); draw(); const n = Object.keys(v).length;
  toast(`Filled in ${n} detail${n > 1 ? 's' : ''}`, 'Undo', () => { flush(); const now = S.docs.get(w.id); if (!now || now.deleted) return; const f = { ...now.fields }; for (const k in v) if (f[k] === v[k]) was[k] === undefined ? delete f[k] : f[k] = was[k]; S.patch(w.id, { fields: f, culture: cult }); draw(); });
}
function rollSet(t) { // one of the lists in the window was changed
  const k = t.dataset.ru, asks = t.id.startsWith('wc'), w = asks ? st.local.ask : st.local.ro; w[k] = t.value; if (k.startsWith('cult')) keepCult(w);
  if (asks) { w.c = null; w.v = {}; return; }
  if (k === 'folk') { const main = w.type === 'npc' ? 'Ancestry' : 'Peoples'; w.on.add(main); rollFrom(w, main); } else rollAll(w); rollDraw();
}
// ---- folders
let moving = null; const keepFolds = () => S.setKV('folds', [...st.folds]);
const putIn = (l, to) => { for (const d of l) S.put({ ...d, folder: to }, 'local', d.updated); }; // sorting is not an edit, so Recent pages stays as it was
function moveHere(to) {
  const m = moving, T = V.folders(); moving = null; if (!m) return dlg.close(); const where = to ? `to ${T.by.get(to)?.n}` : 'out of its folder';
  if (m.fold) {
    const f = T.by.get(m.fold), c = S.docs.get(st.camp); if (!f || f.up === to || T.under(f.id).includes(to)) return dlg.close(); if (T.twin(f.n, to, f.id)) { dlg.close(); return toast(`There is already a folder called ${f.n} there. Rename one of them first.`); }
    const set = up => { const now = S.docs.get(c.id); S.patch(c.id, { folders: (now.folders || []).map(x => x.id === f.id ? { ...x, up } : x) }); }; set(to); if (to) { st.folds.add(to); keepFolds(); } dlg.close(); return toast(`Moved ${f.n} ${to ? where : 'to the top'}`, 'Undo', () => set(f.up));
  }
  const l = m.ids.map(i => S.docs.get(i)).filter(d => d && !d.deleted && V.folderOf(d) !== to), was = new Map(l.map(d => [d.id, V.folderOf(d)])); putIn(l, to); st.local.many = st.local.dest = null; if (route.startsWith('d-')) for (const f of V.folders().path(to)) st.peek.add(f.id); if (dlg.open) dlg.close(); draw();
  if (l.length) toast(`Moved ${l.length === 1 ? titleOf(l[0]) : `${l.length} pages`} ${to || l.length === 1 ? where : 'out of their folders'}`, 'Undo', () => { for (const [i, f] of was) { const d = S.docs.get(i); if (d && !d.deleted && (d.folder || null) === to) putIn([d], f); } });
}
// With a mouse, pages and folders can be dragged onto a folder
let drag = null; const dropAt = e => drag && !st.playerView && e.target.closest?.('#plist [data-fold]'), lit = el => { for (const x of document.querySelectorAll('.drop')) if (x !== el) x.classList.remove('drop'); el?.classList.add('drop'); };
document.addEventListener('dragstart', e => { const a = e.target.closest?.('#plist .pl a'), b = e.target.closest?.('#plist .fh [data-act=fold]'); drag = a ? { ids: [a.hash.slice(3)] } : b ? { fold: b.dataset.x } : null; if (drag) { e.dataTransfer.effectAllowed = 'move'; if (b) e.dataTransfer.setData('text/plain', b.textContent); } });
document.addEventListener('dragover', e => { const el = dropAt(e); lit(el || null); if (el) e.preventDefault(); });
document.addEventListener('drop', e => { const el = dropAt(e); lit(null); if (!el) return; e.preventDefault(); moving = drag; drag = null; moveHere(el.dataset.fold || null); });
document.addEventListener('dragend', () => { drag = null; lit(null); down = false; tryDraw(); });
function gapDraw() { const { ids, html } = V.gapBox(), a = document.activeElement?.id, top = $('.gaps')?.scrollTop; st.local.gap.ids = ids; modal('Find missing links', html); if (top) $('.gaps').scrollTop = top; if (a) document.getElementById(a)?.focus({ preventScroll: true }); }

const noModel = why => modal('The speech model did not download', `<p>${{ space: 'This computer is out of storage. Free about 1 GB and try again.', damaged: 'The file arrived damaged and was thrown away. Try again.', server: 'The download site did not answer properly. Try again later.' }[why] || 'The connection dropped. Try again and it carries on from where it stopped.'}</p>`);
const micFailed = e => modal('The microphone did not start', phone ? e.message === 'denied' ? `<p>Campaign Manager is not allowed to use the microphone. Open its settings, then Permissions, then Microphone, and choose “Allow only while using the app”.</p>${V.btn('appSettings', 'Open settings', '', 'go')}` : '<p>Another app may be using the microphone. Close it and try again.</p>' : `<p>${e.name === 'NotAllowedError' ? desk ? 'Windows is blocking the microphone. Open Settings, Privacy &amp; security, Microphone, and turn on “Let desktop apps access your microphone”.' : 'The browser is blocking the microphone for this app. Allow it in the site or app permissions, then try again.' : e.name === 'NotFoundError' ? 'No microphone was found.' : esc(e.message)}</p>`);
let near = []; // the misheard names last offered
function correct(id, a, b) { const c = S.docs.get(S.docs.get(id).camp), one = { id: sid(), a, b }; S.patch(c.id, { fixes: [...(c.fixes || []).filter(x => x.a.toLowerCase() !== a.toLowerCase()), one] }); return Ear.refix(id, [one]); }
const scriptText = id => Ear.lines(id).map(([t, x]) => `[${V.clock(t)}] ${x}`).join('\n');
// ---- choosing lines of a transcript: st.local.cut is { id, sel: Set of "part place", last }
const boxes = () => [...document.querySelectorAll('#script [data-cut]')];
function choose(box, reach) { // with Shift, everything from the last one
  const c = st.local.cut, l = boxes(), a = l.findIndex(b => b.dataset.cut === c.last), z = l.indexOf(box); if (reach && a >= 0) for (const b of l.slice(Math.min(a, z), Math.max(a, z) + 1)) b.checked = box.checked;
  c.last = box.dataset.cut; chosen();
}
function chosen() { const c = st.local.cut; for (const b of boxes()) c.sel[b.checked ? 'add' : 'delete'](b.dataset.cut); $('#cutbar').innerHTML = V.cutBar(c.id); }
function cutTo(id, how, words) {
  const { sel } = st.local.cut, d = Ear.script(id), there = new Set(Ear.lines(id).map(l => `${l[3]} ${l[4]}`)), { fields, was } = mark(d, [...sel].filter(k => there.has(k)), how), n = was.length; sel.clear(); st.local.cut.last = null; if (!n) return draw();
  S.patch(d.id, fields); draw(); $('#script')?.focus({ preventScroll: true }); toast(`${n} line${n > 1 ? 's' : ''} ${words}`, 'Undo', () => { const x = Ear.script(id); if (x) S.patch(x.id, unmark(x, was)); });
}
// ---- the calendar: st.cal holds the day looked at, S.docs.get(st.camp).cal everything that is kept
function calTo(at) { st.cal = { camp: st.camp, at }; draw(); }
// Sharing. A page opened from the calendar's list, from the names to check on another page or from the last look before publishing leads back there
let trail = [], lately = []; const shareEnd = () => { const f = trail.pop(); if (f) f(); else dlg.close(); };
const ticked = () => new Set([...dlg.querySelectorAll('[data-also]:checked')].map(x => x.dataset.also));
const shareOpen = (id, on) => { const d = S.docs.get(id); modal(titleOf(d), V.shareBox(d, on, trail.length > 0)); };
function shareAll(ids) { lately = ids.map(i => S.docs.get(i)).filter(d => d && !d.deleted && !broken(d)).map(d => [d.id, { share: d.share ?? false, gm: d.gm ?? false }]); for (const [i] of lately) S.patch(i, { share: true, gm: false }); const n = lately.length; shareEnd(); if (route !== 'players') toast(n > 1 ? `Shared ${n} pages. Players see them once you publish.` : 'Shared. Players see it once you publish.', 'Player website', () => go('players')); }
function alsoCount() { const l = [...dlg.querySelectorAll('[data-also]:not(:disabled,[data-gm])')], a = $('#sact'), all = $('#dlg [data-act=alsoAll]'); a.outerHTML = V.shareActs(a.dataset.x, ticked().size, trail.length > 0); if (all) all.textContent = l.every(x => x.checked) ? 'Untick all' : 'Tick all'; }
async function replan(on = new Set()) { // more was shared from the last look, so it is worked out again. Until then nothing can be published
  const r = ready; if (!r) return dlg.close(); ready = null; dlg.querySelectorAll('button:not(.x)').forEach(b => { b.disabled = true; });
  try { ready = { id: r.id, plan: await Pub.review(r.id, r.plan.at) }; } catch (e) { V.pub.err = e.message; dlg.close(); return; }
  if (dlg.open && route === 'players') { modal('Before you publish', V.plan(ready.plan, on, lately.map(([i]) => titleOf(S.docs.get(i))))); alsoCount(); $('#sact .go').focus({ preventScroll: true }); }
}
const sitePut = x => { const c = S.docs.get(st.camp); S.patch(c.id, { site: { ...c.site, ...x } }); };
const planPut = (d, plan, text) => { const was = d.plan; S.patch(d.id, { plan }); toast(text, 'Undo', () => S.patch(d.id, { plan: was })); };
const calRaw = () => structuredClone(S.docs.get(st.camp).cal), calPut = cal => S.patch(st.camp, { cal });
let news = null; function calToday(at, words) { const c = V.cal(), was = S.docs.get(st.camp).cal.now, n = Cal.number(c, at), l = Cal.between(c, live('entry').filter(d => d.type === 'event'), n, n + 1).filter(e => e.n === n && !(st.playerView && e.d.gm)).map(e => titleOf(e.d)); calPut({ ...calRaw(), now: at }); calTo(at); const from = Cal.number(c, c.now); if (!st.playerView && Motion.between(V.cal(), live('entry'), from + 1, n + 1).length) { news = { from, was }; modal(n - from === 1 ? 'While a day passed' : `While ${n - from} days passed`, `<div id="news">${V.planNews(from)}</div>`); return; } toast(`${words} ${Cal.dayText(c, at)}${l.length ? `. ${l.join(', ')}` : ''}`, 'Undo', () => { calPut({ ...calRaw(), now: was }); calTo(was); }); }
function calDates(fix) { // the words of every date follow a month or an era with a new name
  for (const d of live('entry')) if (d.type === 'event') { const f = { ...d.fields }; for (const k of ['Date', 'Year']) if (f[k]) f[k] = fix(f[k], k); if (JSON.stringify(f) !== JSON.stringify(d.fields)) S.patch(d.id, { fields: f }); }
  for (const s of live('sess')) if (s.day && fix(s.day, 'day') !== s.day) S.patch(s.id, { day: fix(s.day, 'day') });
}
const calGet = (c, [k, id, f]) => k === 'restart' ? (c.restart ? 1 : '') : k === 'era' ? c.era : k === 'first' ? Cal.weekday(c, [c.now[0], c.months.find(m => !m.fest).id, 1]) : f === 'fest' ? (c[k].find(x => x.id === id).fest ? 1 : '') : f === 'every' ? c[k].find(x => x.id === id).every || '' : c[k].find(x => x.id === id)[f];
function calField(t) {
  const c = V.cal(), raw = calRaw(), path = t.dataset.cal.split('.'), [k, id, f] = path, v = t.value.trim(), back = why => { t.value = calGet(c, path); if (why) toast(why); }; let after = null;
  if (k === 'era') { raw.era = v; if (c.era && c.era !== v) after = () => calDates((s, w) => w !== 'Date' && s.endsWith(' ' + c.era) ? (s.slice(0, -c.era.length) + v).trim() : s); }
  else if (k === 'restart') raw.restart = !!v; else if (k === 'first') raw.first = [c.now[0], +v];
  else {
    const x = raw[k].find(y => y.id === id); if (!x) return;
    if (f === 'n') { if (!v) return back(); if (c[k].some(y => y.id !== id && y.n.toLowerCase() === v.toLowerCase())) return back(`There is already a ${v}. Choose another name.`); if (k === 'months') after = () => calDates((s, w) => w === 'Year' ? s : Cal.renamed(c, id, v, s)); x.n = v; }
    else if (f === 'fest') { if (v && !c.months.some(m => !m.fest && m.id !== id)) return back('A year needs at least one month.'); x.fest = !!v; }
    else if (['m', 'tone', 'like'].includes(f)) x[f] = v; else { if (v === '' && f !== 'every') return back(); x[f] = +v || 0; }
  }
  calPut(raw); after?.(); t.value = t.defaultValue = calGet(V.cal(), path); refresh(); // the box shows what was kept, which can differ from what was typed
}
// ---- actions
let ready = null; // what was checked and is waiting for a yes
let opened = null; // a backup that was read and is waiting for a yes
// What comes back together: a campaign with everything deleted with it, a session with its transcript, and the campaign a lone item belonged to
const pal = (h, l) => { const d = h.doc, out = [h]; if (d.kind === 'camp') out.push(...l.filter(x => x.doc.camp === d.id)); if (d.kind === 'sess') out.push(...l.filter(x => x.doc.kind === 'script' && x.doc.sess === d.id)); if (d.kind !== 'camp' && d.camp && S.docs.get(d.camp)?.deleted) out.unshift(...l.filter(x => x.doc.id === d.camp)); return out; };
const sameDoc = (a, b) => { const o = ({ updated, ...x }) => x; return same(o(a), o(b)); };
// ---- two campaigns into one. st.local.mix is { from, into, off: Set of what stays apart, both }
function mixDraw() { const top = $('.gaps')?.scrollTop, a = document.activeElement?.id; modal('Combine two campaigns', V.mixBox()); if (top) $('.gaps').scrollTop = top; if (a) document.getElementById(a)?.focus({ preventScroll: true }); }
function mixTo(from, into) { const l = Mix.plan([...S.docs.values()], from, into).pairs; st.local.mix = { from, into, both: st.local.mix?.both ?? true, off: new Set(l.filter(p => !p.sure).map(p => p.b.id)) }; }
function takeApart() {
  const m = st.mixed; if (!m) return; flush(); const { put, gone } = Mix.apart([...S.docs.values()], m); st.edit = null; for (const [d, at] of put) S.put(d, 'local', at); for (const id of gone) S.remove(id);
  st.mixed = null; S.setKV('mixed', null); pick(m.open); toast(`${m.names[0]} and ${m.names[1]} are separate again`); go('options');
}
function strays() { // what another device sent for a campaign that has been combined
  const { list, home } = Mix.strays([...S.docs.values()]); for (const d of list) S.put(d, 'local', d.updated);
  if (S.docs.get(st.camp)?.deleted) { pick(home(st.camp) || S.list('camp')[0]?.id); refresh(); }
}
const A = {
  close: () => dlg.close(), search() { modal('Search', '<input id="pal" data-live="pal" type="search" placeholder="Pages, sessions, monsters, spells…" aria-label="Search everything" autocomplete="off"><ul class="pick" id="palr"></ul>'); $('#pal').focus(); palette(''); },
  playerView() { flush(); st.playerView = !st.playerView; st.local.gauge = null; toast(st.playerView ? 'Player view: secrets are hidden' : 'GM view'); draw(); others().forEach(c => c.again()); },
  roll(x, el) { doRoll(x, el.dataset.l || '', 0, el.dataset.nocrit); },
  diceBox() { modal('Dice', `<div class="dq">${[4, 6, 8, 10, 12, 20, 100].map(n => `<button data-act="dq" data-x="${n}">d${n}</button>`).join('')}</div><div class="tabs adv">${[[-1, 'Disadvantage'], [0, 'Normal'], [1, 'Advantage']].map(([v, t]) => `<button data-act="adv" data-x="${v}" class="${st.adv === v ? 'on' : ''}">${t}</button>`).join('')}</div><form data-form="dice" class="inline"><input id="dx" name="x" placeholder="2d6+3" aria-label="Dice to roll" autocomplete="off" autocapitalize="none"><button class="go">Roll</button></form>${V.tabDice()}<ul id="dlog" class="dlog">${rollLog()}</ul>`); },
  dq: n => doRoll('1d' + n, '', st.adv), adv(v) { st.adv = +v; A.diceBox(); },
  sample() { const l = sample(sid, Rec.localDate()), c = l[0].id; for (const d of l) { if (d.want) { d.list = d.want.flatMap(([i, n]) => { const m = R.monsters.find(x => x.i === i); return m ? Array.from({ length: n }, (_, k) => ({ ...foe(m), ...(n > 1 ? { base: m.n, n: `${m.n} ${k + 1}` } : {}) })) : []; }); d.list.push(...l.filter(x => x.kind === 'pc').map(p => ({ id: sid(), pc: p.id, n: p.name }))); delete d.want; } S.put(d); } pick(c); go('home'); },
  look(k) { const c = S.docs.get(st.camp); if (c && lookOf(c) !== k) { S.put({ ...c, look: k }); draw(); } },
  pickCamp(id) { pick(id); go('home'); },
  // pages
  async newMenu() { modal('New page', V.newBox(await howAsk())); }, askBack() { askKeep(); st.local.ask.i--; askDraw(); }, askEnd() { dlg.close(); },
  askRoll() {
    const w = st.local.ask, k = askSteps()[w.i], e = $('#wq'), d = S.docs.get(w.id); w.c ??= Up.choose(w.cult, w.cult2); w.used = true; w.g ??= Math.random() < .5 ? 0 : 1;
    const v = { ...w.v, ...Object.fromEntries(Object.entries(d?.fields || {}).filter(x => x[1])) }, r = roller(w, v); let x; if (k === '') { r.name = e.value; x = freshName(r); w.v = v; } else if (!e.value && w.v[k]) x = w.v[k]; else { v[k] = e.value; x = Up.roll(r, k); }
    e.value = w.val = Up.text(x); $('#wqe').textContent = ''; if (w.i && w.i < askSteps().length - 1) $('#wqn').textContent = 'Next';
  },
  rollUp(id) { rollUp({ id }); }, rollAll() { const w = st.local.ro; rollAll(w); rollDraw(); }, rollOne(k) { const w = st.local.ro; if (k === '') w.typed = false; else w.on.add(k); rollFrom(w, k); rollDraw(); },
  newEntry(x) { const [t, f] = x.split(' '); begin(t, '', f || null); }, async createLinked(t) { modal(`Create “${t}”`, V.newBox(await howAsk(), t)); }, createAs(x) { const i = x.indexOf(' '); begin(x.slice(0, i), x.slice(i + 1)); },
  pageTab(k) { flush(); history.replaceState({ page: k }, ''); if (up) up.duo.page(me, k); draw(); $('#tab-' + k)?.focus({ preventScroll: true }); },
  edit(x) { const [id, k] = x.split(' '); flush(); history.replaceState(null, ''); if (up) up.duo.page(me); st.edit = id; draw(); const e = k ? $(`#f-${id}-${k}`) : $(`#f-${id}-body, #f-${id}-notes, .part textarea`); e?.focus({ preventScroll: !k }); }, doneEdit(id) { flush(); relink(id); st.edit = null; draw(); },
  tag(t) { st.filter = '#' + t; go('world'); },
  // folders
  fold(id) { if (V.unfolded(id)) { st.folds.delete(id); st.peek.delete(id); } else st.folds.add(id); keepFolds(); drawList(); $('#fo-' + id)?.focus({ preventScroll: true }); },
  foldMenu(id) { const f = V.folders().by.get(id); if (f) modal(f.n, V.foldMenu(f)); },
  foldNew(up) { const f = V.folders().by.get(up); modal(f ? `New folder in ${f.n}` : 'New folder', V.foldForm('new', up)); $('#fnm').focus(); },
  foldName(id) { modal('Rename folder', V.foldForm('name', id, V.folders().by.get(id).n)); $('#fnm').select(); },
  async foldPage(id) { modal(`New page in ${V.folders().by.get(id).n}`, V.newBox(await howAsk(), '', id)); },
  foldMove(id) { moving = { fold: id }; modal(`Move ${V.folders().by.get(id).n}`, V.moveBox(moving)); },
  foldFill(id) { dlg.close(); st.local.many = new Set(); st.local.dest = id; draw(); scrollTo(0, 0); main.scrollTop = 0; },
  foldDel(id) { // what was in it moves up to where it stood
    const T = V.folders(), f = T.by.get(id); if (!f) return dlg.close(); const c = S.docs.get(st.camp), l = live('entry').filter(d => d.folder === id), kids = new Set(f.kids.map(k => k.id)), was = c.folders.find(x => x.id === id);
    S.patch(c.id, { folders: c.folders.filter(x => x.id !== id).map(x => kids.has(x.id) ? { ...x, up: f.up } : x) }); putIn(l, f.up); dlg.close();
    toast(`Deleted the folder ${f.n}${l.length ? `. Its ${l.length === 1 ? 'page is' : `${l.length} pages are`} ${f.up ? `in ${T.by.get(f.up).n}` : 'under Not in a folder'}` : ''}`, 'Undo', () => {
      const now = S.docs.get(c.id); if (!now || now.deleted) return; S.patch(c.id, { folders: [...(now.folders || []).filter(x => x.id !== id).map(x => kids.has(x.id) && (x.up || null) === f.up ? { ...x, up: id } : x), was] });
      putIn(l.map(d => S.docs.get(d.id)).filter(d => !d.deleted && (d.folder || null) === f.up), id); });
  },
  putIn(id) { flush(); moving = { ids: [id] }; modal(`Where does ${titleOf(S.docs.get(id))} go?`, V.moveBox(moving)); },
  moveTo: to => moveHere(to || null),
  sort() { st.local.many = st.local.many ? null : new Set(); st.local.dest = null; draw(); ($('#plist .sticky button:not(:disabled)') || $('.head [data-act=sort]'))?.focus({ preventScroll: true }); },
  sortAll() { const on = st.local.many, l = V.inSight(), all = l.every(d => on.has(d.id)); for (const d of l) on[all ? 'delete' : 'add'](d.id); draw(); $('[data-act=sortAll]')?.focus({ preventScroll: true }); },
  sortGo() { const ids = [...st.local.many].filter(i => !S.docs.get(i)?.deleted); moving = { ids }; if (V.folders().by.has(st.local.dest)) return moveHere(st.local.dest); modal(`Move ${ids.length} page${ids.length > 1 ? 's' : ''}`, V.moveBox(moving)); },
  fmtHelp() { modal('Formatting guide', V.guide()); },
  boxMenu() { if (hold()) modal('Add a box', V.boxMenu()); },
  box(k) { put(s => {
    const [, r] = k.split(/-(.*)/), rare = { veryrare: 'very rare' }[r] || r, [name, body] = r ? ['Item name', `*Wondrous item, ${rare}*\n\nWhat it does.`] : { infobox: ['', '- **Ruler:** \n- **Known for:** '], read: ['', 'What the players see, hear and smell.'], spell: ['Spell name', '*Level 1 evocation*\n\n**Casting time:** Action\n**Range:** 60 feet\n**Duration:** Instantaneous\n\nWhat it does.'] }[k] || ['Title', 'Text'];
    const first = `> [!${k}]${name ? ' ' + name : ''}`, text = first + '\n' + (s.trim() ? s.trim() : body).split('\n').map(l => l ? '> ' + l : '>').join('\n'); return name ? { text, from: first.length - name.length, to: first.length } : { text, from: first.length + 3, to: text.length }; }); },
  cardMenu() { if (!hold()) return; modal('Add a fight or stat block', `<input id="cq" data-live="card" type="search" placeholder="Fight, monster, spell, magic item" aria-label="Search" autocomplete="off"><ul class="pick" id="cards">${V.cardRows('')}</ul>`); $('#cq').focus(); },
  cardPut(x) {
    const [k, i] = x.split(' '); if (k === 'page') return putCard(titleOf(S.docs.get(i))); if (k === 'table') { const n = titleOf(S.docs.get(i)); return putCard(n, V.fights(n).length ? 'table' : ''); } if (k !== 'fight') { const r = R[k].find(y => y.i === i), c = V.cardOf(r.n); return putCard(r.n, c.r === r ? '' : V.KIND[k]); }
    let name = titleOf(S.docs.get(i)); if (V.fights(name)[0]?.id !== i) { const was = name; name = V.freeName(name, i); S.patch(i, { name }); toast(`Another fight is called ${was}, so this one is now ${name}`); } putCard(name);
  },
  cardNew(q) { const name = V.freeName(q.replace(/[[\]|]/g, '').trim() || 'New fight'); newFight(name); putCard(name); },
  gaps(id) { flush(); st.local.gap = { id, on: new Set() }; if (id) V.gapBox().ids.forEach(x => st.local.gap.on.add(x)); gapDraw(); },
  gapAll() { const g = st.local.gap; g.on = new Set(g.on.size < g.ids.length ? g.ids : []); gapDraw(); $('[data-act=gapAll]')?.focus(); },
  gapOff(p) { const c = S.docs.get(st.camp); S.patch(c.id, { unlinked: [...(c.unlinked || []).filter(y => y.id !== p), { id: p }] }); st.local.gap.on.delete(p); gapDraw(); },
  gapOn(p) { const c = S.docs.get(st.camp); S.patch(c.id, { unlinked: c.unlinked.filter(y => y.id !== p) }); gapDraw(); },
  gapGo() {
    const { id, on } = st.local.gap, old = []; let n = 0; for (const d of id ? [S.docs.get(id)] : ['entry', 'sess', 'pc', 'image'].flatMap(live)) { const l = V.unlinked(d).filter(g => on.has(g.id)); if (!l.length) continue; const o = linked(d, l); old.push([d.id, Object.fromEntries(Object.keys(o).map(k => [k, d[k]])), o]); n += l.length; }
    for (const [i, , o] of old) S.patch(i, o); dlg.close(); toast(`Added ${n} link${n > 1 ? 's' : ''}${old.length > 1 ? ` on ${old.length} pages` : ''}`, 'Undo', () => { for (const [i, was, o] of old) { const d = S.docs.get(i); if (d && !d.deleted) S.patch(i, Object.fromEntries(Object.keys(o).filter(k => same(d[k], o[k])).map(k => [k, was[k]]))); } }); // what was changed since stays
  },
  fmt(k) { const t = box(), a = t.selectionStart, b = t.selectionEnd, s = t.value.slice(a, b), ls = t.value.lastIndexOf('\n', a - 1) + 1; let v, c;
    if (['head', 'list', 'task'].includes(k)) { const p = { head: '## ', list: '- ', task: '- [ ] ' }[k], block = t.value.slice(ls, b).split('\n').map(l => p + l).join('\n'); v = t.value.slice(0, ls) + block + t.value.slice(b); c = ls + block.length; }
    else { const [p, q] = { bold: ['**', '**'], italic: ['*', '*'], link: ['[[', s ? ']]' : ''], secret: ['\n:::secret\n', '\n:::\n'] }[k]; v = t.value.slice(0, a) + p + s + q + t.value.slice(b); c = a + p.length + s.length; }
    t.value = v; t.focus(); t.setSelectionRange(c, c); t.dispatchEvent(new Event('input', { bubbles: true })); },
  ac: i => acPick(+i),
  async setImg(id) { const [f] = await files('image/*'); if (!f) return; const d = S.docs.get(id); if (d.kind === 'map') return newPicture(d, f); const b = await shrink(f, d.kind === 'image' ? 2400 : 1600); if (b) { S.patch(id, { img: await S.saveBlob(b) }); await here(); } },
  rmImg(id) { const d = S.docs.get(id), old = d.img; S.patch(id, { img: null }); toast('Picture removed', 'Undo', () => S.patch(id, { img: old })); },
  toggleGm: id => { const gm = !S.docs.get(id).gm; S.patch(id, gm ? { gm, share: false } : { gm }); },
  // the players' website
  shareEvt(id) { flush(); trail = [() => modal('Share the calendar', V.calBox())]; shareOpen(id); },
  share(id) { flush(); trail = []; shareOpen(id); },
  shareYes(id) { flush(); shareAll([id, ...ticked()]); },
  peek(id) { // what players would see on a page named in the open box, and back again with the ticks kept
    flush(); const from = $('#sact').dataset.x, on = ticked(), top = dlg.scrollTop; lately = [];
    trail.push(async () => { from ? shareOpen(from, on) : await replan(on); if (!dlg.open) return; dlg.scrollTop = top; ($(`#dlg [data-act=peek][data-x="${id}"]`) || $('#sact .go'))?.focus({ preventScroll: true }); if ($('#sact')) alsoCount(); });
    shareOpen(id); dlg.scrollTop = 0;
  },
  shareBack() { flush(); shareEnd(); },
  alsoAll() { const l = [...dlg.querySelectorAll('[data-also]:not(:disabled,[data-gm])')], on = !l.every(x => x.checked); l.forEach(x => { x.checked = on; }); alsoCount(); },
  alsoGo() { flush(); if (!$('#sact').dataset.x) trail = [() => replan()]; shareAll([...ticked()]); },
  alsoUndo() { const on = ticked(); for (const [i, was] of lately) S.patch(i, was); lately = []; replan(on); },
  unshare(id) { flush(); S.patch(id, { share: false }); shareEnd(); toast('No longer shared. Publish to take it off the website.', 'Player website', () => go('players')); },
  tell(id) { flush(); modal('Share this transcript', V.tellBox(S.docs.get(id))); },
  tellYes(id) { const d = Ear.script(id); S.patch(d.id, { share: true, told: Object.fromEntries(Object.keys(d.parts).map(p => [p, 1])) }); dlg.close(); toast('Shared. Players see it once you publish.', 'Player website', () => go('players')); },
  untell(id) { S.patch(Ear.script(id).id, { share: false, told: {} }); dlg.close(); toast('No longer shared. Publish to take it off the website.', 'Player website', () => go('players')); },
  cutOn(id) { flush(); st.local.cut = { id, sel: new Set(), last: null }; if (dlg.open) dlg.close(); draw(); $('.script').scrollIntoView({ block: 'start' }); $('#script').focus({ preventScroll: true }); },
  cutOff() { st.local.cut = null; draw(); }, cutNone() { st.local.cut.sel.clear(); draw(); },
  cutFill() { const l = boxes(), on = l.filter(b => b.checked); for (const b of l.slice(l.indexOf(on[0]), l.indexOf(on.at(-1)) + 1)) b.checked = true; chosen(); },
  cutGone: id => cutTo(id, GONE, 'deleted'), cutHide: id => cutTo(id, HID, 'hidden from players'), cutShow: id => cutTo(id, 0, 'shown to players'),
  async copySite(u) { await navigator.clipboard.writeText(u); toast('Link copied'); },
  siteOff() { flush(); const c = S.docs.get(st.camp); S.patch(c.id, { site: { ...c.site, repo: '', at: 0 } }); },
  async pubCheck() {
    if (V.pub.busy) return; flush(); const id = st.camp; V.pub.err = ''; V.pub.busy = 'Checking…'; draw(); ready = null; trail = []; lately = [];
    try { ready = { id, plan: await Pub.prepare(id) }; } catch (e) { V.pub.err = e.message; } V.pub.busy = ''; draw(); if (ready && route === 'players') modal('Before you publish', V.plan(ready.plan));
  },
  async pubGo() {
    const r = ready; ready = null; if (!r || V.pub.busy) return; const say = t => { V.pub.busy = t; if (route === 'players') draw(); }; say('Publishing…'); dlg.close();
    try { await Pub.publish(r.plan, say); const c = S.docs.get(r.id); S.patch(r.id, { site: { ...c.site, at: Date.now() } }); toast('Published. It can take a minute or two to appear.'); } catch (e) { V.pub.err = e.message; } V.pub.busy = ''; if (route === 'players') draw();
  },
  useConf(x) { // puts the other version where it belongs, inside a list or the side bar too
    flush(); const [id, c] = x.split(' '), was = S.docs.get(id), d = structuredClone(was), k = d.conflicts?.find(y => y.id === c), p = k && confSpot(d, k); if (!p) return toast('The place this text belonged to is no longer on this page.');
    const top = (k.path || [k.key])[0]; p.at[p.key] = k.text; S.patch(id, { [top]: d[top], conflicts: d.conflicts.filter(y => y.id !== c) }); toast('Switched to that version', 'Undo', () => S.patch(id, { [top]: was[top], conflicts: was.conflicts }));
  },
  dropConf(x) { const [id, c] = x.split(' '), was = S.docs.get(id).conflicts; S.patch(id, { conflicts: was.filter(y => y.id !== c) }); toast('Discarded', 'Undo', () => S.patch(id, { conflicts: was })); },
  del(id) {
    const d = S.docs.get(id); if (rec.on && (rec.sess === id || d.kind === 'camp')) return toast('Stop recording first.');
    if (d.kind === 'camp') { if (!st.open['dc' + id]) { st.open['dc' + id] = 1; setTimeout(() => { delete st.open['dc' + id]; }, 5000); return draw(); } const all = [...S.docs.values()].filter(x => !x.deleted && (x.camp === id || x.id === id)); all.forEach(x => S.remove(x.id)); if (st.camp === id) { st.camp = null; pick(S.list('camp')[0]?.id); } toast(`Deleted ${d.name}`, 'Undo', () => { all.forEach(x => S.put(x)); pick(id); refresh(); }); return refresh(); }
    const tr = d.kind === 'sess' && Ear.script(id); if (Ear.job.sess === id) Ear.stop();
    flush(); st.edit = null; S.remove(id); if (tr) S.remove(tr.id); go(d.kind === 'image' ? 'images' : d.kind === 'table' ? 'tables' : KIND[d.kind][0]); toast(`Deleted ${titleOf(d)}`, 'Undo', () => { S.put(d); if (tr) S.put(tr); go('d-' + id); });
  },
  // earlier versions and the trash
  async history(id) { flush(); const d = S.docs.get(id); if (!d || d.deleted) return; modal(`History of ${titleOf(d)}`, V.histList(d, await S.history(id))); },
  async histShow(x) { const [id, key] = x.split(' '), h = await S.version(+key), d = S.docs.get(id); if (h && d) modal(`An earlier ${titleOf(d)}`, V.histView(h, d)); },
  async histBack(x) {
    flush(); const [id, key] = x.split(' '), h = await S.version(+key), cur = S.docs.get(id); if (!h || !cur || cur.deleted) return;
    const now = Object.fromEntries(['share', 'gm', 'show', 'told', 'audio', 'camp', 'folder'].filter(k => k in cur || k in h.doc).map(k => [k, cur[k]])); // sharing and recordings stay as they are
    S.keep(id, 'restore'); S.put({ ...h.doc, ...now }); if (st.edit === id) st.edit = null; dlg.close(); draw(); toast('That version is back', 'Undo', () => { S.keep(id, 'restore'); S.put(cur); });
  },
  async trash() { flush(); const l = await S.trash(), ids = new Set(l.map(h => h.id)), gone = id => ids.has(id), top = l.filter(h => !(h.doc.kind !== 'camp' && h.doc.camp && gone(h.doc.camp)) && !(h.doc.kind === 'script' && gone(h.doc.sess))); modal('Trash', V.trashList(top.map(h => [h, pal(h, l).length]))); },
  async untrash(key) {
    const l = await S.trash(), h = l.find(x => x.key === +key); if (!h) return A.trash(); const all = pal(h, l);
    for (const x of all) S.put(x.doc); if (h.doc.kind === 'camp') pick(h.doc.id); await here(); toast(all.length > 1 ? `${titleOf(h.doc)} is back, with ${all.length - 1} more` : `${titleOf(h.doc)} is back`, 'Open', () => go(KIND[h.doc.kind] ? 'd-' + h.doc.id : 'home')); A.trash();
  },
  // two campaigns into one
  mix(from) {
    flush(); const l = S.list('camp'); if (l.length < 2) return; const into = l.some(c => c.id === st.camp) && st.camp !== from ? st.camp : l.find(c => c.id !== from).id, all = [...S.docs.values()], n = c => Mix.plan(all, c.id, into).pairs.length;
    st.local.mix = null; mixTo(from || l.filter(c => c.id !== into).map(c => [n(c), c]).sort((a, b) => b[0] - a[0])[0][1].id, into); mixDraw(); // the most alike one is the likeliest
  },
  mixFlip() { const m = st.local.mix; mixTo(m.into, m.from); mixDraw(); $('[data-act=mixFlip]')?.focus(); },
  mixAll() { const m = st.local.mix, l = Mix.plan([...S.docs.values()], m.from, m.into).pairs; m.off = new Set(m.off.size ? [] : l.map(p => p.b.id)); mixDraw(); $('[data-act=mixAll]')?.focus(); },
  async mixGo() {
    const m = st.local.mix, all = [...S.docs.values()], a = S.docs.get(m?.into), b = S.docs.get(m?.from); if (!a || !b || a.deleted || b.deleted) return dlg.close(); if (rec.on) return toast('Stop recording first.');
    flush(); if (Ear.job.sess && S.docs.get(Ear.job.sess)?.camp === b.id) Ear.stop(); const on = new Set(Mix.plan(all, b.id, a.id).pairs.map(p => p.b.id).filter(id => !m.off.has(id))), { put, made } = Mix.combine(all, b.id, a.id, { on, both: m.both, uid: S.uid }), n = Mix.plan(all, b.id, a.id).all;
    const keep = { at: Date.now(), from: b.id, into: a.id, open: st.camp, names: [b.name, a.name], was: put.filter(([d]) => !made.includes(d.id)).map(([d, at]) => [S.docs.get(d.id), at]), made: put.filter(([d]) => made.includes(d.id)).map(([d, at]) => [d.id, at]) };
    try { await S.setKV('mixed', keep); } catch { return toast('This device is out of storage, so nothing was combined.'); } // the way back is kept first
    st.mixed = keep; st.edit = null; for (const [d, at] of put) { if (on.size && S.docs.get(d.id)?.camp === a.id && !d.deleted) S.keep(d.id, 'combine'); S.put(d, 'local', at); }
    pick(a.id); dlg.close(); go('home'); toast(`${b.name} is now part of ${a.name}, with ${n.toLocaleString()} item${n === 1 ? '' : 's'}`, 'Undo', takeApart);
  },
  mixUndo: takeApart,
  // party
  newPc() { const d = make('pc', { name: '', level: 1, ab: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, hp: 10, max: 10, temp: 0, ac: 10, speed: 30, active: true, conds: [] }); st.open[d.id + 'ed'] = 1; go('d-' + d.id); setTimeout(() => $(`#f-${d.id}-name`)?.focus(), 50); },
  ddbAdd(id) { modal(id ? 'Follow a D&D Beyond character' : 'Add from D&D Beyond', `<form data-form="ddb" data-x="${id || ''}"><label class="fld"><span>${id ? 'Character link' : 'Character links, one on each line'}</span><textarea id="dl" name="l" rows="${id ? 2 : 5}" required placeholder="https://www.dndbeyond.com/characters/12345678"></textarea></label><p class="mut">Each player sets Character Privacy to Public on D&amp;D Beyond and sends you the link to their sheet. You paste it once. ${id ? 'What D&amp;D Beyond holds replaces what is on this sheet. Your notes and conditions stay.' : 'The app then updates the character each time it opens with a connection.'}</p><p class="err" id="derr"></p><button class="go">${id ? 'Follow' : 'Add'}</button></form>`); $('#dl').focus(); },
  ddbAll: () => ddbUpdate(true), ddbUnlink(id) { const { ddb, ddbWas } = S.docs.get(id); S.patch(id, { ddb: undefined, ddbWas: undefined }); toast('This sheet no longer follows D&D Beyond', 'Undo', () => S.patch(id, { ddb, ddbWas })); },
  async ddbMate(x) { const l = x.split(' '), bad = []; for (const id of l) { if (live('pc').some(d => d.ddb === id)) continue; const why = await ddbTake(id); if (why) bad.push(`${st.ddb.mates.find(m => m.id === id)?.n || 'Character'}: ${V.DDB_WHY[why]}`); } if (bad.length === 1) toast(bad[0]); else if (bad.length) modal('Some characters were not added', bad.map(t => `<p>${esc(t)}</p>`).join('')); },
  pcTab(k) { flush(); st.tab = k; draw(); $('#tab-' + k)?.focus({ preventScroll: true }); },
  togglePc(id) { flush(); st.open[id + 'ed'] = !st.open[id + 'ed']; draw(); }, openSec(k) { flush(); st.open[k] = !st.open[k]; draw(); },
  classSetup(id) { const d = S.docs.get(id), c = CLASSES[d.cls]; if (!c) return toast('Choose a class first.'); const s = slotsFor(d.cls, d.level); S.patch(id, { saves: Object.fromEntries(c[2].split(' ').map(a => [a, 1])), slots: Object.fromEntries(Object.entries(s).map(([l, n]) => [l, { max: n, used: Math.min(n, d.slots?.[l]?.used || 0) }])) }); toast('Saves and spell slots set for ' + d.cls); },
  prof(x) { const [id, k, ...n] = x.split(' '), key = n.join(' '), d = S.docs.get(id), v = (Math.floor(d[k]?.[key] || 0) + 1) % (k === 'saves' ? 2 : 3); S.patch(id, { [k]: { ...d[k], [key]: v } }); },
  insp: id => S.patch(id, { insp: !S.docs.get(id).insp }),
  ds(x) { const [id, k, n] = x.split(' '), d = S.docs.get(id), v = +n; S.patch(id, { ds: { ...d.ds, [k]: d.ds?.[k] === v ? v - 1 : v } }); },
  slot(x) { const [id, l, i] = x.split(' '), s = S.docs.get(id).slots, left = s[l].max - (s[l].used || 0); S.patch(id, { slots: { ...s, [l]: { ...s[l], used: (s[l].used || 0) + (+i < left ? 1 : -1) } } }); },
  addItem(x) { const [id, k] = x.split(' '), n = { id: sid(), n: '', ...(k === 'inv' ? { q: 1 } : k === 'res' ? { max: 1, used: 0 } : {}) }; if (k === 'attacks') st.open[id + 'att'] = 1; st.tab = k === 'inv' ? 'inv' : 'actions'; const l = [...(S.docs.get(id)[k] || []), n]; S.patch(id, { [k]: l }); setTimeout(() => $(`#f-${id}-${k}_${l.length - 1}_n`)?.focus(), 60); },
  rmItem(x) { const [id, k, i] = x.split(' '), old = S.docs.get(id)[k]; S.patch(id, { [k]: old.filter(y => y.id !== i) }); toast('Removed', 'Undo', () => S.patch(id, { [k]: old })); },
  resUse(x) { const [id, r] = x.split(' '); S.patch(id, { res: S.docs.get(id).res.map(y => y.id === r ? { ...y, used: ((y.used || 0) + 1) % ((+y.max || 1) + 1) } : y) }); },
  hitDie(id) { const d = S.docs.get(id); if ((d.hd || 0) >= (d.level || 1)) return toast('No Hit Dice left.'); const m = mod(d.ab?.con), r = doRoll(`1d${CLASSES[d.cls]?.[0] || 8}${m < 0 ? '-' : '+'}${Math.abs(m)}`, `${d.name || 'Character'} Hit Die`); S.patch(id, { hd: (d.hd || 0) + 1, hp: Math.min(d.max, (d.hp || 0) + Math.max(1, r.total)) }); },
  rest(x) { const [id, k] = x.split(' '), d = S.docs.get(id), all = k === 'long', pact = d.cls === 'Warlock'; S.patch(id, { ...(all ? { hp: d.max, temp: 0, hd: 0, ds: {}, exh: Math.max(0, (d.exh || 0) - 1), res: (d.res || []).map(r => ({ ...r, used: 0 })) } : {}), ...(all || pact ? { slots: Object.fromEntries(Object.entries(d.slots || {}).map(([l, s]) => [l, { ...s, used: 0 }])) } : {}) }); toast(all ? 'Long rest: hit points, Hit Dice, slots and uses are back' : pact ? 'Short rest: pact slots are back. Spend Hit Dice to heal' : 'Short rest: spend Hit Dice to heal', 'Undo', () => S.patch(id, { hp: d.hp, temp: d.temp, hd: d.hd || 0, ds: d.ds || {}, exh: d.exh || 0, res: d.res || [], slots: d.slots || {} })); },
  pcCond(x) { const [id, ...c] = x.split(' '), n = c.join(' '), l = S.docs.get(id).conds || []; S.patch(id, { conds: l.includes(n) ? l.filter(y => y !== n) : [...l, n] }); },
  pickSpell: id => picker('Add a spell', 'spells', 'addSpell', id),
  addSpell(x) { const [id, i] = x.split(' '), s = R.spells.find(y => y.i === i), d = S.docs.get(id); if ((d.spells || []).some(y => y.i === i)) return toast(`${s.n} is already on the sheet`); S.patch(id, { spells: [...(d.spells || []), { id: sid(), i, n: s.n, lv: s.lv }] }); toast('Added ' + s.n); },
  // encounters
  newEnc() { go('d-' + newFight('New encounter').id); },
  many() { st.local.many = st.local.many ? null : new Set(); draw(); $('[data-act=many]')?.focus(); },
  manyAll() { const on = st.local.many, l = live('enc'); st.local.many = new Set(l.every(e => on.has(e.id)) ? [] : l.map(e => e.id)); draw(); $('[data-act=manyAll]')?.focus(); },
  manyDel() {
    const l = live('enc').filter(e => st.local.many.has(e.id)).sort((a, b) => a.updated - b.updated); if (!l.length) return; st.local.many = null;
    for (const e of l) S.remove(e.id); draw(); main.focus({ preventScroll: true });
    toast(l.length > 1 ? `Deleted ${l.length} encounters` : `Deleted ${titleOf(l[0])}`, 'Undo', () => { const at = Date.now(); l.forEach((e, i) => S.put(e, 'local', at + i)); }); // a moment apart, so they come back in the same order
  },
  pickMon: id => picker('Add a monster', 'monsters', 'addMon', id), addMon(x) { const [en, i] = x.split(' '), m = R.monsters.find(y => y.i === i); addFoes(en, [foe(m)]); toast('Added ' + m.n); },
  addFive(x) { const [en, i] = x.split(' '), m = R.monsters.find(y => y.i === i); addFoes(en, [1, 2, 3, 4, 5].map(() => foe(m))); toast(`Added 5 × ${m.n}`); },
  addOwn(x) { const [en, id] = x.split(' '), d = S.docs.get(id), n = k => parseInt(d.fields?.[k]) || 0, cr = String(d.fields?.CR || '').split('/'), c = cr[1] ? cr[0] / cr[1] : +cr[0] || 0, hp = n('HP') || 1; addFoes(en, [{ id: sid(), from: id, n: titleOf(d), ac: n('AC') || 10, hp, max: hp, im: n('Initiative bonus'), xp: XP[c] || 0, ...(d.fields?.CR && { cr: c }), conds: [] }]); toast('Added ' + titleOf(d)); },
  addParty(en) { const have = new Set((S.docs.get(en).list || []).map(c => c.pc)), l = live('pc').filter(p => p.active !== false && !have.has(p.id)); if (!l.length) return toast(live('pc').length ? 'The party is already here.' : 'Add characters to your party first.'); S.patch(en, { list: [...(S.docs.get(en).list || []), ...l.map(p => ({ id: sid(), pc: p.id, n: p.name }))] }); },
  addCustom(en) { modal('Add someone else', `<form data-form="custom" data-x="${en}" class="grid"><label class="fld"><span>Name</span><input id="cn" name="n" required autocomplete="off"></label>${[['ac', 'Armor Class', 12], ['hp', 'Hit points', 10], ['im', 'Initiative bonus', 0]].map(([k, t, v]) => `<label class="fld"><span>${t}</span><input id="c${k}" name="${k}" type="number" inputmode="numeric" value="${v}"></label>`).join('')}<label class="chk"><input type="checkbox" name="ally" id="cally"> On the party’s side</label><button class="go">Add</button></form>`); },
  startEnc(en) { const e = S.docs.get(en); if (!e.list?.length) return toast('Add someone to fight first.'); const one = new Map(e.list.filter(c => c.init != null).map(c => [V.band(c), c.init])), roll1 = c => { const k = V.band(c); if (k && one.has(k)) return one.get(k); const r = die(20) + (c.pc ? V.initOf(S.docs.get(c.pc) || {}) : c.im || 0); if (k) one.set(k, r); return r; }, list = e.list.map(c => ({ ...c, init: c.init ?? roll1(c) })), n = { ...e, list }; S.patch(en, { list, round: 1, turn: V.order(n)[0].id }); toast('Initiative rolled. Type over any number to change it.'); },
  turn(x) { const [en, s] = x.split(' '), e = S.docs.get(en), l = V.turnsOf(e); if (!l.length) return; let i = l.findIndex(t => t.some(c => c.id === e.turn)), r = e.round; const alive = t => t.some(c => c.pc || c.hp > 0); st.over = null; for (let n = 0; n < l.length; n++) { i += +s; if (i >= l.length) { i = 0; r++; } if (i < 0) { if (r <= 1) return; i = l.length - 1; r--; } if (alive(l[i])) break; } S.patch(en, { turn: (l[i].find(c => c.pc || c.hp > 0) || l[i][0]).id, round: r }); setTimeout(() => $('.fight .cur')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60); },
  endEnc(en) { const e = S.docs.get(en); st.over = null; S.patch(en, { round: 0, turn: null, list: e.list.map(c => ({ ...c, init: null, ...(c.pc ? {} : { hp: c.max, temp: 0, conds: [] }) })) }); toast('Fight ended and foes reset', 'Undo', () => S.patch(en, { round: e.round, turn: e.turn, list: e.list })); },
  openC(k, el) { st.open[k] = !st.open[k]; draw(); if (st.open[k] && el?.dataset.side && pinned()) beside(el.dataset.side); }, sideTo: h => beside(h),
  cCond(x) { const [en, c, ...n] = x.split(' '), name = n.join(' '), y = V.resolve(S.docs.get(en).list.find(z => z.id === c)), l = y.conds || [], next = l.includes(name) ? l.filter(z => z !== name) : [...l, name]; y.pc ? S.patch(y.pc, { conds: next }) : comb(en, c, { conds: next }); },
  dupC(x) { const [en, c] = x.split(' '), y = S.docs.get(en).list.find(z => z.id === c); addFoes(en, [{ ...y, id: sid(), n: y.base || y.n, base: undefined, hp: y.max, temp: 0, conds: [], init: null }]); },
  gangN(x) { const i = x.lastIndexOf(' '); st.local['n' + x.slice(0, i)] = +x.slice(i + 1); draw(); },
  minUp(x) { const [en, c] = x.split(' '); comb(en, c, { hp: S.docs.get(en).list.find(y => y.id === c).max }); },
  overTake(x) { const [en, c] = x.split(' '), v = st.over, y = S.docs.get(en).list.find(z => z.id === c); if (!v || !(y?.hp > 0)) return; fell(en, y, v.left - y.max, v); },
  overDone() { st.over = null; draw(); },
  rmBand(x) { const [en, c] = x.split(' '), e = S.docs.get(en), m = new Set(V.mates(e, c).map(y => y.id)), was = { turn: e.turn, round: e.round }; if (m.has(e.turn) && e.list.length > m.size) A.turn(en + ' 1'); S.patch(en, { list: e.list.filter(y => !m.has(y.id)) }); toast('Removed', 'Undo', () => S.patch(en, { list: e.list, ...was })); },
  rmC(x) { const [en, c] = x.split(' '), e = S.docs.get(en); if (e.turn === c && e.list.length > 1) { const m = V.mates(e, c).filter(y => y.id !== c); if (m.length) S.patch(en, { turn: m[0].id }); else A.turn(en + ' 1'); } const e2 = S.docs.get(en), old = e2.list; S.patch(en, { list: old.filter(y => y.id !== c) }); toast('Removed', 'Undo', () => S.patch(en, { list: old })); },
  // random tables
  tabNew() { modal('New table', V.tabNew()); },
  tabMake(i) { const [n, , rows, dice] = Tab.STARTERS[i] || ['', '', '']; const d = make('table', { title: n && V.freeName(n, '', V.tables), rows, ...(dice && { dice }), gm: true }); dlg.close(); if (!n) st.edit = d.id; go('d-' + d.id); if (!n) setTimeout(() => $(`#f-${d.id}-title`)?.focus(), 60); },
  tabRoll(id) { // on its own page, in a list, in a note or from the dice
    flush(); const d = S.docs.get(id), r = d && Tab.drawMany(d, st.times, V.tableIn); if (!r) return toast('This table has no results yet.');
    Object.assign(r, { id: sid(), of: titleOf(d) }); st.drawn[id] = [r, ...(st.drawn[id] || [])].slice(0, 40); st.rolls.unshift({ tab: r }); st.rolls.length = Math.min(st.rolls.length, 40); if (dlg.open && $('#dlog')) { $('#dlog').innerHTML = rollLog(); dlg.scrollTop = 0; refresh(); } else draw();
  },
  tabNote(x) { // writes it into the live notes of a session
    flush(); const r = cameUp(x), s = V.noteSpot(); if (!r || !s) return; const line = `**${r.of}:**${r.all ? '\n' : ' '}${r.text}`; r.kept = s.id; S.patch(s.id, { notes: [(s.notes || '').trimEnd(), line].filter(Boolean).join('\n\n') }); if ($('#dlog')) $('#dlog').innerHTML = rollLog(); refresh();
    toast(`Added to the live notes of ${titleOf(s)}`, 'Undo', () => { const n = S.docs.get(s.id)?.notes || '', at = n.lastIndexOf(line); r.kept = null; if (at >= 0) S.patch(s.id, { notes: (n.slice(0, at).trimEnd() + n.slice(at + line.length)).trimStart() }); if ($('#dlog')) $('#dlog').innerHTML = rollLog(); refresh(); });
  },
  async tabCopy(x, el) { await navigator.clipboard.writeText(cameUp(x).text.replace(LINK, (_, t, a) => a || t)); el.textContent = 'Copied'; },
  tabMenu() { if (hold()) modal('Random table', V.tabMenu()); },
  tabType(id) { // at the cursor, in place of what was selected. Several become a list of their own
    const r = Tab.drawMany(S.docs.get(id), st.times, V.tableIn), t = document.getElementById(slot?.id); dlg.close(); if (!r || !t) return; if (!r.text) return toast('It came up with nothing. Try again.'); if (r.all) { slot.a = slot.b; return put(() => ({ text: r.text })); } const a = Math.min(slot.a, t.value.length), b = Math.min(slot.b, t.value.length), gap = a && !/[\s(“"'\[]/.test(t.value[a - 1]) ? ' ' : '';
    t.value = t.value.slice(0, a) + gap + r.text + t.value.slice(b); const at = a + gap.length; t.focus(); t.setSelectionRange(at + r.text.length, at + r.text.length); t.dispatchEvent(new Event('input', { bubbles: true })); flush(); toast(r.how.join('. '));
  },
  // rules
  rtab(k) { st.rules = { tab: k, q: '', f: '', s: '' }; draw(); }, openRule(x) { if (pinned()) return beside('r-' + x.replace(' ', '-')); st.rules.open = x.split(' ')[1]; draw(); if (innerWidth < 900) scrollTo(0, 0); else $('.pane').scrollTop = 0; }, closeRule() { st.rules.open = null; draw(); },
  rule(x) { if (pinned() && !dlg.open) return beside('r-' + x.replace(' ', '-')); const [t, i] = x.split(' '), r = R[t].find(y => y.i === i); if (r) modal(r.n, V.rule(t, r) + (r.hb ? `<div class="acts"><a class="btn" href="#d-${r.hb}">Open to edit</a></div>` : '')); },
  // homebrew: kept outside any one campaign, so it can be used in all of them
  brewMake(x) { const d = S.put({ kind: 'brew', ...x }); st.edit = d.id; if (dlg.open) dlg.close(); go('d-' + d.id); setTimeout(() => { const e = $(`#f-${d.id}-title`); if (e && !document.activeElement?.matches('input,textarea,select')) { e.focus(); e.select(); } }, 60); },
  brewNew: tab => A.brewMake({ tab, title: '', ...blank(tab) }),
  brewCopy(x) { const [tab, i] = x.split(' '), r = R[tab].find(y => y.i === i); if (!r) return; if (!r.hb) return A.brewMake({ tab, ...fromRule(tab, r, sid) }); const { id, created, updated, conflicts, ...d } = structuredClone(S.docs.get(r.hb)); A.brewMake({ ...d, title: titleOf(d) + ' (copy)' }); },
  statIn(hint) { sb = { files: [], list: [], hint }; modal('Import', V.statForm(hint)); if (!$('[data-act=statShot]')) $('#sbt').focus(); },
  async statShot() { snapIn(await files('image/*', false, true)); }, async statPics() { snapIn(await files('image/*', true)); },
  snapTurn() { const s = snap, o = s.pic, c = document.createElement('canvas'); c.width = o.height; c.height = o.width; const g = c.getContext('2d', { willReadFrequently: true }); g.translate(c.width, 0); g.rotate(Math.PI / 2); g.drawImage(o, 0, 0); s.pic = c; const p = s.at.map(([x, y]) => [1 - y, x]); s.at = [p[3], p[0], p[1], p[2]]; snapDraw(); },
  snapAll() { snap.at = Photo.WHOLE; snapMark(); }, snapSkip() { if (snap.busy) { snap.busy = null; Photo.stop(); } snapNext(); },
  async snapRead() {
    const s = snap, mine = s.busy = {}, on = () => snap === s && s.busy === mine, say = (t, n) => { if (!on()) return; $('#sbw').textContent = t; if (n != null) $('#sbp progress').value = n; }; $('#sbp').classList.add('busy'); $('#sbp').querySelectorAll('button:not([data-act=snapSkip])').forEach(b => { b.disabled = true; }); $('#sbp .going').hidden = false; $('#sbp .going').scrollIntoView({ block: 'nearest' }); say('Straightening the page…', 0); await new Promise(ok => setTimeout(ok, 60)); if (!on()) return;
    let r; try { const p = s.pic, page = Photo.even(Photo.cut(p.getContext('2d').getImageData(0, 0, p.width, p.height), s.at)); say('Reading the page…'); r = await Photo.words(page, n => say('Reading the page…', n)); } catch (e) { if (!on()) return; console.warn(e); s.busy = null; snapDraw(); return toast('That photo could not be read on this device.'); }
    if (!on()) return; s.busy = null; if (!r.text.trim()) { snapDraw(); return toast('No text was found in that photo. Check the corners and which way up it is, or take it closer and in better light.'); }
    const t = $('#sbt'), was = t.value.trimEnd(); t.value = was + (was ? /[.!?)]$/.test(was) ? '\n\n' : '\n' : '') + r.text; (sb.doubt ??= []).push(...r.doubt); sb.photo = true; snapNext();
  },
  statEx() { $('#sbt').value = [$('#sbt').value.trimEnd(), V.EX[$('#sbk').value || sb.hint]].filter(Boolean).join('\n\n'); statDraw(); },
  async statFiles() { const l = await files('.md,.markdown,.txt,.yaml,.yml,text/plain,text/markdown', true); for (const f of l) { if (f.size > 5e6) { toast(`${f.name} is too large.`); continue; } sb.files = [...sb.files.filter(x => x.n !== f.name), { n: f.name, t: await f.text() }]; } statDraw(); },
  statAdd() {
    clearTimeout(sbTimer); statDraw(); const take = sb.list.filter(x => x.on), back = [], made = []; if (!take.length) return;
    for (const x of take) { const old = x.old && x.how === 'swap' && S.docs.get(x.old); if (old && !old.deleted) { S.keep(old.id, 'edit'); back.push(old); S.put({ ...x.doc, id: old.id, created: old.created, gm: old.gm }); made.push(old.id); } else made.push(S.put({ ...x.doc, ...(x.tab === 'monsters' && { gm: true }), ...(x.tab === 'tables' && x.doc.title && { title: V.freeName(x.doc.title, '', V.tables) }) }).id); }
    const n = made.length, r = take.findIndex(x => x.tab !== 'tables'); dlg.close(); if (r >= 0) { st.rules = { ...st.rules, tab: take[r].tab, q: '', f: '', s: 'own', open: 'hb-' + made[r] }; go('rules'); } else go(n === 1 ? 'd-' + made[0] : 'tables'); refresh();
    toast(`Added ${n === 1 && take[0].d.title || V.tally(take)}`, 'Undo', () => { const kept = new Set(back.map(d => d.id)); for (const d of back) S.put(d); for (const id of made) if (!kept.has(id)) S.remove(id); refresh(); });
  },
  async statCopy(x) { const [tab, i] = x.split(' '), m = R[tab].find(y => y.i === i); if (!m) return; await navigator.clipboard.writeText(tab === 'monsters' ? statText(m) : Paste.toText(tab, m)); toast(`Copied ${m.n} as text`); },
  brewEdit(id) { st.edit = id; go('d-' + id); },
  brewClass(x) { const [id, c] = x.split(' '), l = S.docs.get(id).cl || []; S.patch(id, { cl: l.includes(c) ? l.filter(y => y !== c) : [...l, c].sort() }); },
  brewAdd(x, _, y = {}) { const [id, k] = x.split(' '), l = [...(S.docs.get(id)[k] || []), { id: sid(), n: '', d: '', ...y }]; S.patch(id, { [k]: l }); setTimeout(() => $(`#f-${id}-${k}_${l.length - 1}_n`)?.focus(), 60); },
  brewAttack(x) { A.brewAdd(x, null, { d: 'Melee Attack Roll: +5, reach 5 ft. Hit: 7 (1d8 + 3) Slashing damage.' }); },
  brewRm(x) { const [id, k, i] = x.split(' '), old = S.docs.get(id)[k]; S.patch(id, { [k]: old.filter(y => y.id !== i) }); toast('Removed', 'Undo', () => S.patch(id, { [k]: old })); },
  monToWorld(i) { const m = R.monsters.find(y => y.i === i), b = l => (l || []).map(([n, d]) => `**${n}.** ${d}`).join('\n\n'), d = make('entry', { type: 'creature', title: V.find(m.n) ? m.n + ' (copy)' : m.n, tags: [], fields: { AC: String(m.ac), HP: String(m.hp), 'Initiative bonus': String(mod(m.ab[1])), CR: String(m.cr) }, body: [`*${m.sz} ${m.t}*`, m.tr && '## Traits\n\n' + b(m.tr), m.a && '## Actions\n\n' + b(m.a), m.b && '## Bonus actions\n\n' + b(m.b), m.r && '## Reactions\n\n' + b(m.r), m.l && '## Legendary actions\n\n' + b(m.l), m.my && '## Mythic actions\n\n' + b(m.my), m.lr && '## Lair actions\n\n' + b(m.lr), m.vl && '## Villain actions\n\n' + b(m.vl)].filter(Boolean).join('\n\n') }); go('d-' + d.id); toast('Copied. Change it however you like.'); },
  // sessions
  newSess() { const n = Math.max(0, ...live('sess').map(s => s.num || 0)) + 1, d = make('sess', { title: `Session ${n}`, num: n, date: Rec.localDate(), notes: '', marks: [], audio: [], ...(V.cal() && { day: Cal.text(V.cal(), V.cal().now) }) }); st.edit = d.id; go('d-' + d.id); },
  sessTab(x) { const [id, k] = x.split(' '); flush(); toTab(id, k); draw(); $('#tab-' + k)?.focus({ preventScroll: true }); },
  fromLast(id) { flush(); S.patch(id, { recap: lastSummary(S.docs.get(id), live('sess')) }); },
  usePick(id) { flush(); modal('Add pages, fights and tables', `<input id="uq" data-live="use" data-x="${id}" type="search" placeholder="Search" aria-label="Search" autocomplete="off"><ul class="pick" id="uses">${V.useRows(id, '')}</ul>`); $('#uq').focus(); },
  useAdd(x) { const [id, to] = x.split(' '), l = S.docs.get(id).use || []; S.patch(id, { use: l.some(u => u.to === to) ? l.filter(u => u.to !== to) : [...l, { id: sid(), to }] }); $('#uses').innerHTML = V.useRows(id, $('#uq').value); $(`[data-act=useAdd][data-x="${x}"]`)?.focus(); },
  async recStart(id) { flush(); if (!Rec.supported()) return toast(desk ? 'Audio recording is not available on this computer.' : 'This browser cannot record audio. Try Chrome, Edge, Firefox or Safari.'); player.el.pause(); try { const o = await S.getKV('mic') || {}; await Rec.start(id, o); toTab(id, 'during'); navigator.storage?.persist?.(); } catch (e) { micFailed(e); } draw(); },
  recPause: () => Rec.pause(), async recStop() { const s = rec.sess; await Rec.stop(); await here(); toast('Recording saved on this device'); Sync.schedule(1000); Folder.run(); toTab(s, 'during'); go('d-' + s); refresh(); },
  duo() { // opens the second page, or goes back to one
    if (D.on) return A.duoClose(Duo.other(D.pin || D.at)); if (!S.docs.get(st.camp) || innerWidth < Duo.NARROW) return; flush(); see(); const edit = st.edit === route.slice(2), carry = { edit, cal: st.cal, said: st.tq, tab: st.local['tab' + route.slice(2)], filter: st.filter, type: st.type, rules: st.rules, page: history.state?.page, place: where() }, h = route; if (dlg.open) dlg.close();
    main.innerHTML = ''; route = ''; st.edit = null; if (Talk.talk.on) Talk.stop(); Duo.start({ a: { h }, b: { h: 'side' }, pin: 'a', at: 'a' }, true, carry); draw();
  },
  duoPin: s => Duo.pin(s), duoFlip: () => Duo.touch(Duo.other(D.at)),
  duoClose(s) { // the other page stays, as it is
    const to = Duo.other(s), c = Duo.app(to), x = c?.leave() || {}, h = D[to].h === 'side' ? 'home' : D[to].h; Duo.stop(); history.pushState(x.page ? { page: x.page } : null, '', '#' + h);
    if (x.st) Object.assign(st, x.st); if (x.local) Object.assign(st.local, x.local); said = x.said || ''; lastRoute = null; arrive(); if (x.place) putAt(x.place);
  },
  back: () => history.back(), forward: () => history.forward(), appMenu(_, el) { const r = el.getBoundingClientRect(); desk.menu(r.left, r.bottom); }, showBackups: () => desk.showBackups(),
  async quickRec() { if (!S.docs.get(st.camp)) return toast('Name your campaign first.'); const s = V.sessions().find(x => x.date === Rec.localDate()); if (s) go('d-' + s.id); else A.newSess(); await A.recStart(s?.id || st.edit); },
  note() { // a quick one, from the widget
    if (!S.docs.get(st.camp)) return toast('Name your campaign first.'); const s = current(), was = $('#wn') && $('#qn')?.value;
    modal('Add a session note', `<form data-form="note" data-x="${s?.id || ''}" class="note"><textarea id="qn" name="n" rows="5" required placeholder="What do you want to remember?" aria-label="Note"></textarea><p class="mut">${s ? `Goes into the live notes of ${s.num ? s.num + '. ' : ''}${esc(titleOf(s))}` : 'Starts your first session and goes into its live notes'}</p><div class="acts"><button class="go">Save note</button><button type="button" data-act="worldNote">World note instead</button></div></form>`); $('#qn').value = was || ''; $('#qn').focus();
  },
  worldNote() { // a new page, or more for one there is
    if (!S.docs.get(st.camp)) return toast('Name your campaign first.'); const was = $('#qn')?.value;
    modal('Add a world note', `<form data-form="worldNote" class="note"><input id="wn" name="t" list="wnl" maxlength="120" placeholder="Page name, new or existing" aria-label="Page name" autocomplete="off"><datalist id="wnl">${live('entry').filter(d => d.title?.trim()).map(d => `<option value="${esc(titleOf(d))}">`).join('')}</datalist><textarea id="qn" name="n" rows="5" required placeholder="What do you want to remember?" aria-label="Note"></textarea><label class="fld" id="wk"><span>Kind of page</span><select name="k">${Object.entries(TYPES).reverse().map(([k, [t]]) => `<option value="${k}">${t}</option>`).join('')}</select></label><p class="mut" id="wh"></p><div class="acts"><button class="go">Save note</button><button type="button" data-act="note">Session note instead</button></div></form>`);
    const show = () => { const t = $('#wn').value.trim(), d = t && V.find(t); $('#wk').hidden = !!d; $('#wh').textContent = !d ? t ? 'Makes a new page' : 'Makes a new page, named after the first words if you leave the name empty' : d.kind !== 'entry' ? taken(d) : `Goes at the end of ${titleOf(d)}${isShared(d) ? ', which is shared: players will see it when you next publish' : ''}`; };
    $('#wn').oninput = show; show(); $('#qn').value = was || ''; $('#wn').focus();
  },
  mark() { if (!rec.on) return toast('Moments can be marked while a session is recording.'); const id = rec.sess, m = { id: sid(), t: Math.round(Rec.now()), n: '' }; S.patch(id, { marks: [...(S.docs.get(id).marks || []), m] }); modal(`Marked at ${V.clock(m.t)}`, `<form data-form="mark" data-x="${id} ${m.id}"><input id="mkn" name="n" placeholder="What happened? You can fill this in later" aria-label="What happened" autocomplete="off"><button class="go">Save</button></form>`); $('#mkn').focus(); },
  rmMark(x) { const [s, m] = x.split(' '), old = S.docs.get(s).marks; S.patch(s, { marks: old.filter(y => y.id !== m) }); toast('Removed', 'Undo', () => S.patch(s, { marks: old })); },
  goMark(x) { const [s, m] = x.split(' '); if (rec.on) return toast('Playback waits until recording stops.'); playAt(s, Math.max(0, S.docs.get(s).marks.find(y => y.id === m).t - 5000)); },
  play(id) { if (rec.on) return toast('Playback waits until recording stops.'); if (player.sess === id && !player.el.paused) { player.el.pause(); return refresh(); } const p = player.sess === id ? Rec.position() : 0; playAt(id, p >= Rec.audioEnd(S.docs.get(id)) - 500 ? 0 : p); },
  skip(x) { const [id, n] = x.split(' '); if (!rec.on) playAt(id, Math.max(0, (player.sess === id ? Rec.position() : 0) + +n)); },
  rate() { player.rate = { 1: 1.25, 1.25: 1.5, 1.5: 2, 2: 1 }[player.rate]; player.el.playbackRate = player.rate; draw(); },
  async recOpts() { const o = await S.getKV('mic') || {}, l = phone ? await phone.mics() : (await navigator.mediaDevices?.enumerateDevices?.() || []).filter(d => d.kind === 'audioinput' && d.deviceId); modal('Microphone', `<form data-form="mic" class="grid"><label class="fld"><span>Microphone</span><select name="mic" id="mmic"><option value="">Device default</option>${l.map((d, i) => `<option value="${esc(d.deviceId)}"${o.mic === d.deviceId ? ' selected' : ''}>${esc(d.label || 'Microphone ' + (i + 1))}</option>`).join('')}</select></label><label class="fld"><span>Quality</span><select name="bits" id="mbits">${[[24000, 'Small, 11 MB an hour'], [32000, 'Standard, 14 MB an hour'], [64000, 'High, 29 MB an hour']].map(([v, t]) => `<option value="${v}"${(o.bits || 32000) === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label><label class="chk"><input type="checkbox" name="clean" id="mclean"${o.clean ? ' checked' : ''}> Reduce background noise. Leave this off if quiet players sound cut off</label><button class="go">Save</button></form>${l.some(d => d.label) ? '' : '<p class="mut">Names appear after you have recorded once.</p>'}`); },
  async attach(id) { const l = await files('audio/*,video/mp4,video/webm,.m4a,.mp3,.wav,.ogg', true); for (const f of l) { const dur = await new Promise(ok => { const a = new Audio(URL.createObjectURL(f)); a.onloadedmetadata = () => { if (isFinite(a.duration)) ok(a.duration * 1000); else { a.ondurationchange = () => isFinite(a.duration) && ok(a.duration * 1000); a.currentTime = 1e8; } }; a.onerror = () => ok(0); }); if (!dur) { toast(`${f.name} could not be read as audio.`); continue; } const ref = await S.saveBlob(new Blob([f], { type: f.type || 'audio/mpeg' })), s = S.docs.get(id); S.patch(id, { audio: [...(s.audio || []), { id: ref.blob, ...ref, t0: Rec.audioEnd(s), dur, at: f.lastModified }] }); if (f.size > 70e6 && !Folder.inFolder()) toast(`${f.name} is too large to sync, so it stays on this device.`); } await here(); refresh(); Folder.run(); },
  async hear(id) {
    if (rec.on) return toast('Transcription waits until recording stops.'); let why;
    if (!Ear.job.ready) { st.local.hearNext = id; why = await Ear.getModel(); st.local.hearNext = null; if (why) { refresh(); return why === 'stopped' ? toast('Download stopped. It carries on from here next time.') : noModel(why); } }
    try { why = await Ear.run(id, st.here); if (!why) toast('The transcript is ready', 'Read it', () => { toTab(id, 'during'); go('d-' + id); }); Sync.schedule(1000); } catch (e) { modal('The recording was not transcribed', `<p>${e.name === 'EncodingError' ? 'The app could not read this audio file.' : e.name === 'RangeError' || /memory|allocat/i.test(e.message) ? 'This audio file is too long to read in one go. Split it into files of about two hours and add those.' : esc(e.message)}</p><p>Anything already transcribed has been kept.</p>`); } refresh();
  },
  async talk() { // voice typing, on or off
    if (Talk.talk.on) return Talk.stop(); if (!desk) return; await Promise.all(others().map(c => c.hush())); if (dlg.open) return toast('Close this window first, then start voice typing.');
    const a = document.activeElement, t = a?.matches('#main input[type=text][data-f], #main [data-form=addLine] input') ? a : box(); if (!t) return toast('Click in the text you want to add to, then start voice typing.');
    if (Ear.job.getting) return toast('The speech model is still downloading.'); if (!Ear.job.ready) return modal('Voice typing', `<p>Speak, and the app types your words where the cursor is. It needs an English speech model, which downloads once (${V.bytes(Ear.job.total)}) and also makes transcripts. After that it works offline, and what you say never leaves this computer.</p>${V.btn('talkGet', 'Download the speech model', '', 'go')}`);
    if (document.activeElement !== t) { const n = t.id === area ? null : t.value.length; t.focus(); if (n !== null) t.setSelectionRange(n, n); } player.el.pause();
    try { await Talk.start(t.id, (await S.getKV('mic'))?.mic); } catch (e) { micFailed(e); }
  },
  async talkGet() { dlg.close(); const why = await Ear.getModel(); talkDraw(); if (why) return why === 'stopped' ? toast('Download stopped. It carries on from here next time.') : noModel(why); toast('Voice typing is ready', box() ? 'Start' : '', () => A.talk()); },
  talkHelp() { modal('What you can say', V.talkHelp()); }, talkNo() { Talk.refuse(); talkDraw(); }, talkName() { const x = Talk.correct(), c = S.docs.get(st.camp); if (x && c) S.patch(c.id, { fixes: [...(c.fixes || []).filter(y => y.a.toLowerCase() !== x.said.toLowerCase()), { id: sid(), a: x.said, b: x.name }] }); talkDraw(); },
  hearStop() { Ear.job.getting ? Ear.stopModel() : Ear.stop(); },
  hearAt(x) { const [s, t] = x.split(' '); if (rec.on) return toast('Playback waits until recording stops.'); playAt(s, Math.max(0, +t - 300)); },
  fixName(id) { const l = S.docs.get(S.docs.get(id).camp)?.fixes || [], pick = getSelection().toString().trim().slice(0, 60); modal('Correct a name', `<form data-form="fixName" data-x="${id}"><div><div class="grid"><label class="fld"><span>The transcript says</span><input id="fxa" name="a" required maxlength="60" autocomplete="off" value="${esc(pick)}"></label><label class="fld"><span>It should say</span><input id="fxb" name="b" required maxlength="60" autocomplete="off" list="fxl"></label></div><datalist id="fxl">${['entry', 'pc'].flatMap(live).map(d => `<option value="${esc(titleOf(d))}">`).join('')}</datalist><p class="mut">Changes it everywhere in this transcript, and in every later one in this campaign.</p><button class="go">Correct</button></div></form>${l.length ? `<h3>Corrected from now on</h3><ul class="rows">${l.map(f => `<li class="cr"><span>${esc(f.a)} → <b>${esc(f.b)}</b></span><button class="x" data-act="rmFix" data-x="${id} ${f.id}" aria-label="Stop correcting ${esc(f.a)}">×</button></li>`).join('')}</ul>` : ''}`); $(pick ? '#fxb' : '#fxa').focus(); },
  rescan(id) { near = misheard(Ear.lines(id).map(l => l[1]), V.names()); modal('Links in this transcript', V.scanned(id, near)); refresh(); },
  nearFix(x) { const [id, i] = x.split(' '); correct(id, near[i].said, near[i].name); A.rescan(id); },
  unlinkName(x) { const [id, p] = x.split(' '), c = S.docs.get(st.camp); S.patch(c.id, { unlinked: [...(c.unlinked || []).filter(y => y.id !== p), { id: p }] }); A.rescan(id); },
  linkName(x) { const [id, p] = x.split(' '), c = S.docs.get(st.camp); S.patch(c.id, { unlinked: c.unlinked.filter(y => y.id !== p) }); A.rescan(id); },
  rmFix(x) { const [id, f] = x.split(' '), c = S.docs.get(S.docs.get(id).camp); S.patch(c.id, { fixes: c.fixes.filter(y => y.id !== f) }); A.fixName(id); },
  async copyScript(id) { await navigator.clipboard.writeText(scriptText(id)); toast('Transcript copied'); },
  saveScript(id) { save(`${fileName(titleOf(S.docs.get(id)))} transcript.txt`, new Blob([scriptText(id)], { type: 'text/plain' })); },
  delScript(id) { const d = Ear.script(id); S.remove(d.id); toast('Transcript deleted', 'Undo', () => S.put(d)); },
  async dropModel() { await Talk.stop(); await Ear.dropModel(); toast('Speech model removed'); },
  freeAsk() { flush(); if (V.freeable().length) modal('Free up space', V.freeBox()); },
  async freeGo() { // only what another place is known to hold right now
    dlg.close(); if (Sync.config()) { toast('Checking what is kept elsewhere…'); await Sync.run(); if (Sync.sync.state !== 'ok') return toast('That needs a connection, to be sure every copy is there. Nothing was removed.'); }
    await here(); const l = V.freeable(); let n = 0; for (const p of l) { if (player.sess && S.docs.get(player.sess)?.audio?.some(x => x.blob === p.blob)) { player.el.pause(); player.el.removeAttribute('src'); player.i = -1; } await S.dropBlob(p.blob); n += p.size || 0; }
    await here(); refresh(); toast(l.length ? `Freed ${V.bytes(n)} on this device` : 'Nothing could be removed just now');
  },
  async fetchAudio(id) { toast('Downloading the recording…'); try { for (const p of S.docs.get(id).audio) if (!st.here.has(p.blob) && Sync.available(p.blob)) { await Sync.fetchMedia(p); await here(); } toast('The recording is on this device now'); } catch { toast('The download stopped. Check your connection and try again.'); } refresh(); },
  async saveAudio(id) { const s = S.docs.get(id), l = s.audio.filter(p => st.here.has(p.blob)), ext = t => /mp4/.test(t) ? 'm4a' : /mpeg/.test(t) ? 'mp3' : /ogg/.test(t) ? 'ogg' : /wav/.test(t) ? 'wav' : 'webm', name = fileName(titleOf(s)), get = async p => (await S.getBlob(p.blob)).blob; if (!l.length) return toast('Download the recording to this device first.'); if (l.length === 1) return save(`${name}.${ext(l[0].type)}`, await get(l[0])); toast('Packing the recording…'); save(name + '.zip', await zip(await Promise.all(l.map(async (p, i) => ({ name: `${name} part ${String(i + 1).padStart(2, '0')}.${ext(p.type)}`, data: await get(p) }))))); },
  async delAudio(id) { if (Folder.home() && !Folder.shelf.ok) return toast('Connect the drive with your recordings folder first.'); if (!st.open['da' + id]) { st.open['da' + id] = 1; setTimeout(() => { delete st.open['da' + id]; refresh(); }, 6000); return draw(); } delete st.open['da' + id]; player.el.pause(); player.sess = null; const a = S.docs.get(id).audio; S.patch(id, { audio: [] }); for (const p of a) await S.dropBlob(p.blob, true, true); await here(); toast(Folder.canSend() ? `Recording deleted. Any copy in the folder on ${Folder.conf().name} stays` : 'Recording deleted'); refresh(); },
  // images that are not maps
  async newImages(page) {
    const l = await files('image/*', true), camp = st.camp, new_ = []; if (!l.length) return; if (l.length > 3) toast(`Adding ${l.length} images…`);
    for (const f of l) { const b = await shrink(f, 2400); if (b) new_.push(make('image', { camp, title: f.name.replace(/\.\w+$/, '').replace(/_+/g, ' ').trim(), img: await S.saveBlob(b), body: '', on: page ? [{ id: page }] : [] })); }
    if (!new_.length) return; await here(); const n = new_.length; if (!page && n === 1) { st.edit = new_[0].id; go('d-' + st.edit); } else refresh();
    if (page || n > 1 || n < l.length) toast(`${n} image${n > 1 ? 's' : ''} added${n < l.length ? `. ${l.length - n} could not be read on this device` : ''}`);
  },
  imgOff(x) { const [id, p] = x.split(' '), old = S.docs.get(id).on; S.patch(id, { on: old.filter(y => y.id !== p) }); toast('Removed from that page', 'Undo', () => S.patch(id, { on: old })); },
  toImage(id) { // for pictures that were kept under Maps. Links to its name keep working, and the pages that had one show it
    flush(); const m = S.docs.get(id), on = V.backlinks(m).filter(x => x.kind === 'entry').map(x => ({ id: x.id })), d = make('image', { title: titleOf(m), img: m.img, gm: m.gm, body: '', on, linked: true }), old = S.remove(id); go('d-' + d.id);
    toast('Moved to World, Images', 'Undo', () => { S.remove(d.id); S.put(old); go('d-' + id); });
  },
  // maps
  async newMap() { const [f] = await files('image/*'); if (!f) return; toast('Adding the map…'); const m = await mapPicture(f); if (!m?.blob) return; const img = await S.saveBlob(m.blob); await here(); toast('Map added'); go('d-' + make('map', { title: f.name.replace(/\.\w+$/, ''), img, pins: [] }).id); },
  zoom(x) { const [id, n] = x.split(' '), r = $('#mscroll').getBoundingClientRect(); zoomMap((st.local['z' + id] || 100) * 1.5 ** n, r.left + r.width / 2, r.top + r.height / 2); },
  gauge(id) { const g = st.local.gauge; st.local.pin = null; st.local.gauge = g ? null : { id, pts: [] }; if (g) return draw(); A.gaugeMode('line'); },
  gaugeMode(mode) { const { id } = st.local.gauge, need = !Far.ok(S.docs.get(id).scale) && mode !== 'scale'; st.local.gauge = { id, mode: need ? 'scale' : mode, then: need ? mode : 'line', pts: [] }; draw(); },
  gaugeEnd() { const g = st.local.gauge; if (g.pts.length > 1) g.done = true; gaugeDraw(); }, gaugeBack() { const g = st.local.gauge; g.pts.pop(); g.done = false; g.at = null; gaugeDraw(); }, gaugeClear() { const g = st.local.gauge; g.pts = []; g.done = false; gaugeDraw(); },
  pinMode(id) { st.local.gauge = null; st.local.pin = st.local.pin === id ? null : id; draw(); },
  pin(x) { const [id, p] = x.split(' '), m = S.docs.get(id), pin = m.pins.find(y => y.id === p), d = S.docs.get(pin.to), ok = d && !d.deleted; if (st.playerView) return modal(ok ? titleOf(d) : pin.n || 'Pin', ok ? (d.kind === 'brew' ? V.brewView(d) : V.md(d.body)) : ''); modal(ok ? titleOf(d) : pin.n || 'Pin', `${ok ? d.kind === 'brew' ? V.brewView(d) : `<div class="md">${V.md((d.body || '').slice(0, 700)) || '<p class="mut">Nothing written yet.</p>'}</div>` : ''}<div class="acts">${ok ? `<a class="btn go" href="#d-${d.id}">Open</a>` : ''}<button class="bad" data-act="rmPin" data-x="${x}">Remove pin</button></div>`); },
  rmPin(x) { const [id, p] = x.split(' '), old = S.docs.get(id).pins; S.patch(id, { pins: old.filter(y => y.id !== p) }); dlg.close(); toast('Pin removed', 'Undo', () => S.patch(id, { pins: old })); },
  // the calendar
  calNew(k) { calPut(Cal.start(k, sid)); st.cal = null; go('calset'); toast('Your calendar is ready. Change anything you like'); },
  calDay(x) { const [y, m, d] = x.split(' '); calTo([+y, m, +d]);  },
  calGo: n => calTo(turn(V.cal(), V.calSpot(), +n)),
  calNow: () => calTo(V.cal().now), calSet: () => calToday(V.calSpot().at, 'Today is now'),
  // plans
  planStep(x) { flush(); const [id, s] = x.split(' '), d = S.docs.get(id); modal(s ? 'A step' : Motion.steps(d).length ? 'The next step' : `A plan for ${titleOf(d)}`, V.planForm(d, s)); $('#pst')?.focus(); },
  planLate(id) { modal('Set the plan back', V.planLate(S.docs.get(id))); $('#pld').select(); },
  planStop(id) { const d = S.docs.get(id); planPut(d, Motion.stop(V.cal(), d.plan), 'The plan has stopped'); }, planGo(id) { const d = S.docs.get(id); planPut(d, Motion.go(V.cal(), d), 'The plan goes on'); },
  planRm(id) { const d = S.docs.get(id); planPut(d, null, 'Removed the plan'); }, planDrop(x) { const [id, s] = x.split(' '), d = S.docs.get(id); dlg.close(); planPut(d, Motion.drop(V.cal(), d, s), 'Removed the step'); },
  planWait(x) { const [id, s] = x.split(' '), d = S.docs.get(id), c = V.cal(), y = Motion.state(c, d).l.find(z => z.id === s); S.patch(id, { plan: Motion.later(d.plan, s, Cal.number(c, c.now) + 7 - y.at) }); $('#news').innerHTML = V.planNews(news.from); },
  planClue(id) { const c = V.cal(), s = S.docs.get(id), have = new Set((s.clues || []).map(x => x.t)), l = Motion.between(c, live('entry'), news.from + 1, Cal.number(c, c.now) + 1).filter(x => x.sign && !have.has(x.sign)); S.patch(id, { clues: [...(s.clues || []), ...l.map(x => ({ id: sid(), t: x.sign, done: '' }))] }); $('#news').innerHTML = V.planNews(news.from); },
  planBack() { dlg.close(); calPut({ ...calRaw(), now: news.was }); calTo(V.cal().now); toast(`Today is ${Cal.dayText(V.cal(), V.cal().now)} again`); },
  calPass() { const c = V.cal(); calToday(Cal.date(c, Cal.number(c, c.now) + 1), 'Today is now'); },
  wxRoll(id) { // another roll of today's weather at one place
    const c = V.cal(), k = c.now.join(' '), was = S.docs.get(id).wx?.[k] || 0, put = n => { const d = S.docs.get(id); if (d) S.patch(id, { wx: { ...d.wx, [k]: n } }); }; put(was + 1); draw(); $('[data-act=wxRoll]')?.focus(); toast(`New weather for ${Cal.dayText(c, c.now)}`, 'Undo', () => { put(was); draw(); });
  },
  calShow(id) { const c = V.cal(), p = Cal.place(c, S.docs.get(id)); if (!p) return; flush(); st.cal = { camp: st.camp, at: Cal.fit(c, [p.y === null || p.rep ? Math.max(c.now[0], p.y ?? c.now[0]) : p.y, p.m, p.d]) }; go('calendar'); },
  calEvt(x) { flush(); const d = x && x !== 'here' ? S.docs.get(x) : null, v = V.calSpot(); modal(d ? `When is ${titleOf(d)}?` : 'New event', V.evtForm(d, v.at)); $(d ? '#evd' : '#evn').focus(); },
  calAdd(k) {
    const raw = calRaw(), c = V.cal(), l = k === 'fest' ? 'months' : k, w = { months: 'Month', fest: 'Festival', week: 'Day', seasons: 'Season', moons: 'Moon' }[k], id = sid(), n = Cal.unused(c[l], w), m = c.months.find(y => !y.fest).id;
    raw[l] = [...(raw[l] || []), { id, n, ...{ months: { len: 30, fest: false, every: 0 }, fest: { len: 1, fest: true, every: 0 }, week: {}, seasons: { m, d: 1, tone: 'grey' }, moons: { cycle: 30, y: c.now[0], m, d: 1, tone: 'blue' } }[k] }]; calPut(raw); draw(); const e = $(`#c-${l}_${id}_n`); e.focus(); e.select();
  },
  calRm(x) { const [k, id] = x.split(' '), raw = calRaw(), was = raw[k], c = V.cal(), n = c[k].find(y => y.id === id)?.n; calPut({ ...raw, [k]: was.filter(y => y.id !== id) }); toast(`Removed ${n}`, 'Undo', () => calPut({ ...calRaw(), [k]: was })); },
  calUp(id) { const raw = calRaw(), i = raw.months.findIndex(m => m.id === id); if (i < 1) return; raw.months.splice(i - 1, 0, ...raw.months.splice(i, 1)); calPut(raw); draw(); $(`[data-act=calUp][data-x="${id}"]`)?.focus(); },
  calShare() { flush(); modal('Share the calendar', V.calBox()); },
  calShareYes() { sitePut({ cal: true }); dlg.close(); draw(); toast('Shared. Players see it once you publish.', 'Player website', () => go('players')); },
  calUnshare() { sitePut({ cal: false }); dlg.close(); draw(); toast('No longer shared. Publish to take it off the website.', 'Player website', () => go('players')); },
  calDrop() { const { cal: was, site } = S.docs.get(st.camp), camp = st.camp; S.patch(camp, { cal: null, ...(site?.cal && { site: { ...site, cal: false } }) }); // a new calendar is not shared until asked
    go('calendar'); toast('Calendar removed. Your events are still in World', 'Undo', () => S.patch(camp, { cal: was, ...(site?.cal && { site: { ...S.docs.get(camp).site, cal: true } }) })); },
  // options
  async install() { st.install.prompt(); await st.install.userChoice; st.install = null; draw(); },
  async syncNow() { await Sync.run(); refresh(); }, async unsync() { await Sync.disconnect(); toast('This device no longer syncs. Everything on it is still here.'); draw(); },
  async backup(k = 'all') { toast('Packing your backup…'); save(`Campaign backup ${Rec.localDate()}.zip`, await pack(k)); if (!host) toast('Backup saved'); },
  async folderPick() { flush(); try { if (await Folder.choose()) { toast('Recordings are kept in that folder from now on'); Sync.schedule(500); } } catch { toast('Nothing can be saved in that folder. Choose another one.'); } await here(); draw(); },
  folderOff() { if (!Folder.home() || !Folder.shelf.files.length) return A.folderLeave(''); modal('Keep recordings on GitHub', V.leaveFolder()); },
  async folderLeave(all) { dlg.close(); Folder.useGitHub(all === 'all'); await here(); Sync.schedule(500); toast('New recordings go to GitHub from now on'); draw(); },
  folderOpen: () => desk.shelf('open'), async folderAgain() { await Folder.run(true); await here(); draw(); },
  async folderSend() { toast(`Looking for ${Folder.conf().name}…`); await Folder.run(true); await here(); toast(!st.unsent ? 'Every recording is on your computer now' : Folder.line.missed ? 'Your computer did not answer. Check that Campaign Manager is open there and both are on the same Wi-Fi.' : 'Not every recording could be sent yet. It will be tried again.'); draw(); },
  appSettings: () => phone.settings(), checkUpdate: () => desk ? deskUpdate() : lookForUpdate(true), pinWidget: k => phone.pinWidget(k).catch(() => toast('Hold a finger on your home screen, choose Widgets, then Campaign Manager.')),
  async restore() { // reads the backup and shows what it would change; nothing is taken in yet. The pictures file of the automatic backups can be chosen with it
    const l = await files('.zip,application/zip', true); if (!l.length) return; try {
      const zs = []; for (const f of l) zs.push(await unzip(f)); const z = zs.find(x => x.has('restore/data.json')), j = z?.get('restore/data.json'); if (!j) throw new Error(zs.some(x => x.has('restore/pictures.json')) ? `That file holds only pictures. Choose a Campaign backup together with it.` : 'That zip is not a Campaign Manager backup.'); const data = JSON.parse(await (await j()).text()), ok = x => /^[a-z0-9]{4,40}$/.test(x);
      const docs = data.docs.filter(d => d && ok(d.id) && !d.deleted && ['camp', 'script', ...Object.keys(KIND)].includes(d.kind)), p = { all: docs.length, at: data.at || Math.max(0, ...docs.map(d => d.updated || 0)), missing: [], newer: [], older: [] };
      for (const d of docs) { const cur = S.docs.get(d.id); if (!cur || cur.deleted) p.missing.push(d); else if (!sameDoc(cur, d)) (cur.updated < d.updated ? p.newer : p.older).push(d); }
      opened = { z, more: zs.filter(x => x !== z), docs, p }; modal('Open a backup', V.backupPlan(p));
    } catch (e) { toast(e.message || 'That backup could not be read.'); }
  },
  async restoreGo(how) {
    const o = opened; opened = null; if (!o) return; dlg.close(); flush(); try {
      const take = [...o.p.missing, ...o.p.newer, ...(how === 'all' ? o.p.older : [])], type = new Map(o.docs.flatMap(S.blobRefs).map(r => [r.blob, r.type])), have = new Set(await S.blobKeys());
      const from = async (z, all) => { for (const [name, get] of z) { const m = name.match(/^restore\/media\/([a-z0-9]{4,40})$/); if (m && !have.has(m[1]) && (all || type.has(m[1]))) { await S.saveBlob(await get(), type.get(m[1]) || 'image/jpeg', m[1]); have.add(m[1]); } } };
      await from(o.z, true); for (const z of o.more) await from(z); const lack = () => [...type].filter(([id, t]) => /^image/.test(t) && !have.has(id)).length;
      if (desk && lack()) { const r = await fetch('backups/pictures').catch(() => null); if (r?.ok) await from(await unzip(await r.blob())).catch(() => {}); } // the pictures of the automatic backups lie beside them
      for (const d of take) { S.keep(d.id, 'backup'); S.put(d); }
      if (!S.docs.get(st.camp) || S.docs.get(st.camp).deleted) pick(S.list('camp')[0]?.id); st.edit = null; await here(); go('home');
      const come = o.p.missing.find(d => d.kind === 'camp' && d.id !== st.camp), n = lack(), said = (take.length ? `Restored ${take.length} item${take.length > 1 ? 's' : ''}` : 'Everything in that backup is already here') + (n && !Sync.config() ? `. ${n} picture${n > 1 ? 's are' : ' is'} not in that file: open it again and choose “${PICS}” with it` : '');
      if (come) toast(`${said}. ${come.name} is a campaign of its own.`, 'Combine…', () => A.mix(come.id)); else toast(said);
    } catch (e) { toast(e.message || 'That backup could not be read.'); }
  },
  async importMd() {
    const l = await files('.md,.markdown,.txt,text/markdown', true); let n = 0; for (const f of l) { let t = (await f.text()).replace(/\r/g, ''), type = 'note', tags = [], alias = ''; const title = f.name.replace(/\.\w+$/, ''), fields = {}, m = t.match(/^---\n([\s\S]*?)\n---\n*/);
      if (m) { t = t.slice(m[0].length); let key = null; for (const line of m[1].split('\n')) { const it = line.match(/^\s+-\s+(.*)$/), kv = line.match(/^"?([^":]+)"?:\s*(.*)$/), cl = v => v.trim().replace(/^["']|["']$/g, ''); if (it && key) { if (key === 'tags') tags.push(cl(it[1])); if (key === 'aliases') alias += (alias ? ', ' : '') + cl(it[1]); } else if (kv) { key = kv[1].trim(); const v = kv[2].trim(), arr = v.startsWith('[') && !v.startsWith('[[') ? v.slice(1, -1).split(',').map(cl).filter(Boolean) : null; if (key === 'type' && TYPES[cl(v)]) type = cl(v); else if (key === 'tags') tags = arr || (v ? [cl(v)] : []); else if (key === 'aliases') alias = (arr || [cl(v)]).join(', '); else if (v) fields[key] = cl(v); } } }
      if (V.find(title)) continue; make('entry', { title, type, tags, alias, fields, body: t }); n++; } if (l.length) toast(`Imported ${n} page${n === 1 ? '' : 's'}${n < l.length ? `. ${l.length - n} skipped because that name exists` : ''}`); }
};
// In the window around two pages, what is pressed in the top bar or the menu happens on a side. These few stay with the window
const HERE = new Set(['appMenu', 'back', 'forward', 'showBackups', 'playerView', 'recPause', 'duo', 'duoPin', 'duoFlip', 'duoClose']);
const act = (k, x, el) => D.on && !HERE.has(k) ? Duo.use(Duo.target(), c => c.act(k, x, el)) : A[k]?.(x, el);
const FORM = {
  rolled() { rollUse(); },
  newCamp(f) { const d = S.put({ kind: 'camp', name: f.name.value.trim() }); pick(d.id); go('home'); navigator.storage?.persist?.(); },
  dice(f) { doRoll(f.x.value, '', st.adv); },
  hp(f, x, k) { const n = Math.floor(+f.n.value); if (!(n > 0)) return f.n.focus(); const d = S.docs.get(x), o = hurt(d.hp || 0, d.max || 0, d.temp, k, n); f.n.value = ''; if (o.hp > 0) o.ds = {}; S.patch(x, o); },
  chp(f, x, k) { const n = Math.floor(+f.n.value); if (!(n > 0)) return f.n.focus(); const [en, c] = x.split(' '), y = V.resolve(S.docs.get(en).list.find(z => z.id === c)), o = hurt(y.hp, y.max, y.src?.temp ?? y.temp, k, n); f.n.value = ''; y.pc ? S.patch(y.pc, o) : comb(en, c, o); if (y.src && k === 'dmg' && y.conds?.length === 0 && o.hp === 0) toast(`${y.n} is down`); },
  mhit(f, x, k) { // a minion: an attack or a failed save fells it whatever the damage, and the rest may carry over
    const n = Math.floor(+f.n.value) || 0, other = k === 'other'; if (other && !(n > 0)) return f.n.focus(); const [en, c] = x.split(' '), y = S.docs.get(en).list.find(z => z.id === c); f.n.value = ''; st.over = null;
    if (!Foes.falls(y.max, n, other)) { toast(`${n} is less than its ${y.max} hit points, so ${y.n} takes nothing`); return draw(); } fell(en, y, other ? 0 : n - y.max, null);
  },
  plan(f, x, k) { // a step, new or changed
    const [id, s] = x.split(' '), d = S.docs.get(id), c = V.cal(), t = f.t.value.trim(), sign = f.sign.value.trim(), days = Motion.daysOf(f.days?.value); if (!t || !d || !c) return;
    S.patch(id, { plan: s ? { ...d.plan, steps: d.plan.steps.map(y => y.id === s ? { ...y, t, sign, ...(f.days && { days }) } : y) } : Motion.add(c, { ...d, plan: Motion.steps(d).length ? d.plan : Motion.begin(c) }, { id: sid(), t, sign, days }) });
    if (st.edit === id) st.edit = null; dlg.close(); go('d-' + id); if (k === 'more') setTimeout(() => A.planStep(id), 80); // once the page has opened, which closes dialogs
  },
  planLate(f, x) { const [id, s] = x.split(' '), d = S.docs.get(id), n = Motion.daysOf(f.n.value); dlg.close(); planPut(d, Motion.later(d.plan, s, n), `Set back ${n} day${n > 1 ? 's' : ''}`); },
  planNew(f) { const d = live('entry').find(y => titleOf(y).toLowerCase() === f.n.value.trim().toLowerCase()); d ? A.planStep(d.id) : toast('No World page has that name. Make the page first, then give it a plan.'); },
  custom(f, en) { addFoes(en, [{ id: sid(), n: f.n.value.trim(), ac: +f.ac.value, hp: +f.hp.value || 1, max: +f.hp.value || 1, im: +f.im.value || 0, xp: 0, conds: [], ally: f.ally.checked }]); dlg.close(); },
  async ddb(f, x) {
    const lines = f.l.value.split(/[\n,]+|\s+(?=https?:)/).map(s => s.trim()).filter(Boolean), b = f.querySelector('.go'), left = [], errs = [], label = b.textContent; b.disabled = true; b.textContent = 'Reading D&D Beyond…'; let n = 0;
    for (const s of x ? lines.slice(0, 1) : lines) { const id = ddbId(s), why = !id ? 'That is not a link to a D&D Beyond character.' : live('pc').some(d => d.ddb === id && d.id !== x) ? 'That character is already in the party.' : V.DDB_WHY[await ddbTake(id, x)]; if (why) { left.push(s); errs.push(`${s}: ${why}`); } else n++; }
    if (n) toast(`${n} character${n > 1 ? 's' : ''} added from D&D Beyond`); if (!left.length) return dlg.open && f.isConnected && dlg.close();
    if (!f.isConnected) return; f.l.value = left.join('\n'); $('#derr').innerText = errs.join('\n'); b.disabled = false; b.textContent = label;
  },
  ask() { const w = st.local.ask; if (!askKeep()) return; if (w.i === askSteps().length - 1) return dlg.close(); w.i++; askDraw(); },
  imgOn(f, id) {
    const t = f.n.value.trim(), d = live('entry').find(e => titleOf(e).toLowerCase() === t.toLowerCase()) || V.find(t); if (d?.kind !== 'entry') { toast(`There is no page called ${t}.`); return f.n.focus(); }
    const on = S.docs.get(id).on || []; f.n.value = ''; if (!on.some(p => p.id === d.id)) S.patch(id, { on: [...on, { id: d.id }] });
  },
  addLine(f, x) { const t = f.t.value.trim(), [s, k] = x.split(' '); if (!t) return; flush(); f.t.value = ''; S.patch(s, k in TEXTS ? { [k]: [(S.docs.get(s)[k] || '').trimEnd(), t].filter(Boolean).join('\n\n') } : { [k]: [...(S.docs.get(s)[k] || []), { id: sid(), t, done: '' }] }); },
  note(f, x) {
    const t = f.n.value.trim(); if (!t) return; if (!S.docs.get(x) || S.docs.get(x).deleted) { A.newSess(); x = st.edit; }
    S.patch(x, { notes: [S.docs.get(x).notes?.trimEnd(), t].filter(Boolean).join('\n\n') }); toTab(x, 'during'); dlg.close(); toast('Note saved', 'Open', () => go('d-' + x)); Sync.schedule(1000);
  },
  fold(f, x) {
    const [how, id] = x.split(' '), n = f.n.value.trim().replace(/\s+/g, ' '), T = V.folders(), up = how === 'new' ? id || null : how === 'name' ? T.by.get(id)?.up || null : null, c = S.docs.get(st.camp); if (!n) return;
    if (T.twin(n, up, how === 'name' ? id : null)) { $('#fer').textContent = `There is already a folder called ${n} here.`; return f.n.focus(); }
    if (how === 'name') { S.patch(c.id, { folders: c.folders.map(y => y.id === id ? { ...y, n } : y) }); return dlg.close(); }
    const nid = sid(); S.patch(c.id, { folders: [...(c.folders || []), { id: nid, n, up }] }); if (up) { st.folds.add(up); keepFolds(); }
    if (how === 'move') return moveHere(nid); dlg.close(); toast(`Made the folder ${n}`, 'Choose pages for it', () => { if (route !== 'world') { go('world'); setTimeout(() => A.foldFill(nid), 60); } else A.foldFill(nid); });
  },
  worldNote(f) {
    const n = f.n.value.trim(); if (!n) return; const t = f.t.value.trim() || firstWords(n); let d = V.find(t); if (d && d.kind !== 'entry') { f.t.value = t; f.t.oninput(); return f.t.focus(); }
    if (d) S.patch(d.id, { body: [d.body?.trimEnd(), n].filter(Boolean).join('\n\n') }); else d = make('entry', { type: f.k.value, title: t, fields: f.k.value === 'quest' ? { Status: 'Active' } : {}, body: n, tags: [] });
    dlg.close(); toast(`Saved in ${t}`, 'Open', () => go('d-' + d.id)); Sync.schedule(1000);
  },
  calEvt(f, id) {
    const c = V.cal(), d = id && S.docs.get(id), rep = !!f.rep.value, y = f.y.value === '' ? null : Cal.year(f.y.value), m = c.by.get(f.m.value), day = +f.d.value, len = Math.floor(+f.len.value) || 1, err = t => { $('#everr').textContent = t; }, t = d ? '' : f.t.value.trim();
    if (y === null && !rep) return err('Fill in the year, or let the event repeat every year.');
    const most = m.len + (m.every && !m.fest ? 1 : 0), at = [y ?? 0, m.id, day]; if (day > most || (!rep && Cal.number(c, at) === null)) return err(Cal.days(m, at[0]) || rep ? `${m.n} has ${rep ? most : Cal.days(m, at[0])} day${(rep ? most : Cal.days(m, at[0])) === 1 ? '' : 's'}${rep ? '' : ' that year'}.` : `There is no ${m.n} in ${Cal.yearText(c, y)}.`);
    if (!d) { if (!t) return; const has = V.find(t); if (has) return err(taken(has)); }
    const fields = { ...d?.fields, Date: Cal.dayText(c, at), Year: y === null ? '' : Cal.yearText(c, y), Repeats: rep ? 'Every year' : '', Lasts: len > 1 ? `${len} days` : '' }, e = d ? S.patch(id, { fields }) : make('entry', { type: 'event', title: t, fields, body: '', tags: [] });
    dlg.close(); if (route === 'calendar') calTo(Cal.fit(c, [y ?? V.calSpot().y, m.id, day])); if (!d) toast(`Added ${t}`, 'Write more', () => { st.edit = e.id; go('d-' + e.id); });
  },
  mark(f, x) { const [s, m] = x.split(' '); S.patch(s, { marks: S.docs.get(s).marks.map(y => y.id === m ? { ...y, n: f.n.value } : y) }); dlg.close(); },
  fixName(f, id) { const a = f.a.value.trim(), b = f.b.value.trim(); if (!a || !b || a === b) return; const n = correct(id, a, b); dlg.close(); toast(n ? `Corrected in ${n} line${n > 1 ? 's' : ''}` : `“${a}” is not in this transcript. Later ones will be corrected`); },
  async mic(f) { await S.setKV('mic', { mic: f.mic.value, bits: +f.bits.value, clean: f.clean.checked }); dlg.close(); toast('Saved for this device'); },
  async site(f) { const b = f.querySelector('.go'), c = S.docs.get(st.camp), repo = Pub.cleanRepo(f.repo.value); b.disabled = true; $('#werr').textContent = ''; try { await Pub.look(repo, c.id); S.patch(c.id, { site: { ...c.site, repo } }); toast('Connected'); draw(); } catch (e) { $('#werr').textContent = e.message; b.disabled = false; } },
  scale(f, id) {
    const n = +f.n.value, unit = f.unit.value.trim(), g = st.local.gauge, old = S.docs.get(id).scale || null; if (!(n > 0) || !unit) return; const s = Far.scaleFrom(g.pts, n, unit, tall());
    S.patch(id, { scale: s }); st.local.gauge = { id, mode: g.then, pts: [] }; dlg.close(); draw(); toast(`Scale set. The whole map is ${Far.say(s[0], unit)} across.`, 'Undo', () => { st.local.gauge = null; S.patch(id, { scale: old }); draw(); });
  },
  async connect(f) { const b = f.querySelector('.go'); b.disabled = true; b.textContent = 'Connecting…'; $('#cerr').textContent = ''; try { await Sync.connect(f.repo.value, f.token.value); if (f.device.value) await Sync.setOpt({ device: f.device.value.trim() }); if (!S.docs.get(st.camp)) pick(S.list('camp')[0]?.id); toast('Connected'); draw(); } catch (e) { $('#cerr').textContent = e.message; b.disabled = false; b.textContent = 'Connect'; } }
};
document.addEventListener('submit', e => { const f = e.target; if (!f.dataset.form) return; e.preventDefault(); FORM[f.dataset.form](f, f.dataset.x, e.submitter?.value); });
document.addEventListener('mousedown', e => { if (e.target.closest('.mdt,#ac') || (e.button === 1 && e.target.closest('#mscroll'))) e.preventDefault(); });
document.addEventListener('click', e => {
  const sh = e.target.closest('.msheet.adding'); if (sh && !e.target.closest('.pin')) return addPin(sh, e);
  const gs = e.target.closest('.msheet.gauging'); if (gs) return gaugeTap(e);
  if (e.target.dataset?.cut) return choose(e.target, e.shiftKey);
  const b = e.target.closest('[data-act]'); if (b) { if (b.tagName === 'A') e.preventDefault(); return act(b.dataset.act, b.dataset.x, b); }
  const l = (up || D.on) && e.target.closest('a[href^="#"]'); if (l) { // the sides are steered from here, since the browser's own history belongs to the window
    e.preventDefault(); const h = l.getAttribute('href').slice(1), far = up && h !== route && (pinned() ? !l.closest('.tabs') : e.ctrlKey); said = l.dataset.said || ''; if (dlg.open) dlg.close(); return far ? beside(h) : Duo.D.on ? go(h) : up.duo.nav(me, h);
  }
  const a = e.target.closest('dialog a[href^="#"]'); if (a) { if (a.dataset.said) { said = a.dataset.said; if (a.hash === location.hash) { st.tq = said; said = ''; draw(); } } dlg.close(); }
});
// As far as three screen pixels for each one in the picture, so a larger picture can be zoomed further
const deepest = () => Math.max(1200, 300 * ($('.msheet img')?.naturalWidth || 0) / $('#mscroll').clientWidth);
// A sharper picture for a map that is already here. Pins and the scale are kept as parts of the whole, so they still fit if the shape is the same
async function newPicture(d, f) {
  const was = tall(), old = { img: d.img, ...(d.scale ? { scale: d.scale } : {}) }; toast('Changing the picture…'); const m = await mapPicture(f); if (!m?.blob) return;
  S.patch(d.id, { img: await S.saveBlob(m.blob), ...(Far.ok(d.scale) ? { scale: [d.scale[0], d.scale[1], +m.tall.toFixed(5)] } : {}) }); await here(); draw();
  toast(was && Math.abs(m.tall / was - 1) > .01 && (d.pins?.length || d.scale) ? 'Picture changed. It has a different shape, so check the pins and the scale.' : 'Picture changed', 'Undo', () => { S.patch(d.id, old); draw(); });
}
// Zooms the open map and keeps the spot at x, y on the screen where it is
function zoomMap(to, x, y) {
  const b = $('#mscroll'), s = $('.msheet'), a = s.getBoundingClientRect(), z = Math.max(100, Math.min(deepest(), to)); st.local['z' + s.dataset.map] = z; s.style.width = z + '%';
  const n = s.getBoundingClientRect(); b.scrollLeft += n.left + (x - a.left) / a.width * n.width - x; b.scrollTop += n.top + (y - a.top) / a.height * n.height - y; gaugeDraw();
}
// Ctrl + wheel zooms the map at the pointer. A pinch on a touchpad arrives as the same event, in smaller steps.
document.addEventListener('wheel', e => {
  if (!e.ctrlKey || !e.target.closest('#mscroll')) return; e.preventDefault(); const id = $('.msheet').dataset.map, d = e.deltaMode ? e.deltaY * 20 : e.deltaY;
  zoomMap((st.local['z' + id] || 100) * Math.exp(-Math.max(-20, Math.min(20, d)) * .01), e.clientX, e.clientY);
}, { passive: false });
// Two fingers zoom the map at the spot between them, and move it
function pinchable() {
  const b = $('#mscroll'); if (!b || b.ontouchstart) return; let last = null; const two = ([p, q]) => ({ d: Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY) || 1, x: (p.clientX + q.clientX) / 2, y: (p.clientY + q.clientY) / 2 });
  b.ontouchstart = e => { last = e.touches.length === 2 ? two(e.touches) : null; if (last) e.preventDefault(); };
  b.ontouchmove = e => { if (!last || e.touches.length !== 2) return; e.preventDefault(); const n = two(e.touches); b.scrollLeft += last.x - n.x; b.scrollTop += last.y - n.y; zoomMap((st.local['z' + $('.msheet').dataset.map] || 100) * n.d / last.d, n.x, n.y); last = n; };
  b.ontouchend = b.ontouchcancel = () => { last = null; };
}
// Dragging with the middle button moves the map
document.addEventListener('pointerdown', e => {
  const b = e.button === 1 && e.target.closest('#mscroll'); if (!b) return; let x = e.clientX, y = e.clientY; b.setPointerCapture(e.pointerId); b.classList.add('panning');
  b.onpointermove = m => { b.scrollLeft += x - m.clientX; b.scrollTop += y - m.clientY; x = m.clientX; y = m.clientY; };
  b.onlostpointercapture = () => { b.onpointermove = b.onlostpointercapture = null; b.classList.remove('panning'); };
});
// ---- measuring on a map: st.local.gauge holds the points, and nothing drawn here is saved but the scale
let press = null; // where the mouse went down, so a line can also be dragged out
const tall = () => { const i = $('.msheet img'); return i.naturalWidth ? i.naturalHeight / i.naturalWidth : 0; };
const spot = (x, y) => { const r = $('.msheet').getBoundingClientRect(), p = (v, a, n) => +Math.max(0, Math.min(100, 100 * (v - a) / n)).toFixed(3); return { x: p(x, r.left, r.width), y: p(y, r.top, r.height) }; };
function gaugeAdd(p) { const g = st.local.gauge; if (g.done) { g.pts = []; g.done = false; } g.pts.push(p); if (g.mode !== 'path' && g.pts.length === 2) g.done = true; }
function gaugeTap(e) {
  const g = st.local.gauge, dragged = press?.on; press = null; if (!tall()) return toast('Wait for the map picture to load first.');
  if (e.detail > 1 && !dragged) { if (g.mode === 'path') A.gaugeEnd(); return; } // the first click of the two already added the point
  gaugeAdd(spot(e.clientX, e.clientY)); g.at = null; gaugeDraw(); if (g.mode === 'scale' && g.done) askScale(g);
}
function askScale(g) {
  const a = $('.msheet').getBoundingClientRect(), [p, q] = g.pts; if (Math.hypot((q.x - p.x) * a.width, (q.y - p.y) * a.height) < 800) { A.gaugeClear(); return toast('Those two points are too close together. Pick a longer distance, or zoom in.'); }
  const unit = S.docs.get(g.id).scale?.[1] || live('map').find(m => Far.ok(m.scale))?.scale[1] || 'miles';
  modal('Set the scale', `<form data-form="scale" data-x="${g.id}" class="grid"><p>How far is it between the two points?</p><label class="fld"><span>Distance</span><input id="scn" name="n" type="number" min="0" step="any" inputmode="decimal" required></label><label class="fld"><span>Unit</span><input id="scu" name="unit" list="units" maxlength="20" required autocomplete="off" value="${esc(unit)}"></label><datalist id="units">${Far.UNITS.map(u => `<option value="${u}">`).join('')}</datalist><button class="go">Set scale</button></form>`); $('#scn').focus();
}
function gaugeKey(e) {
  const g = st.local.gauge; if (e.ctrlKey || e.altKey || e.metaKey) return false;
  if (e.key === 'Escape') { g.pts.length && !g.done ? A.gaugeClear() : A.gauge(); return true; }
  if (e.key === 'Backspace' && g.pts.length) { A.gaugeBack(); return true; }
  if (e.key === 'Enter' && g.mode === 'path' && e.target.tagName !== 'BUTTON') { A.gaugeEnd(); return true; }
}
function gaugeDraw() {
  const g = st.local.gauge, svg = $('#gsvg'); if (!g || !svg) return; const s = S.docs.get(g.id).scale, w = $('.msheet').clientWidth, h = w * tall();
  const pts = g.at && g.pts.length && !g.done ? [...g.pts, g.at] : g.pts, line = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(''), dots = pts.map(p => `M${p.x} ${p.y}h.001`).join('');
  svg.innerHTML = ['edge', 'ink'].map(c => `<path class="${c}" d="${line}"/><path class="${c} dot" d="${dots}"/>`).join('');
  const legs = pts.length - 1, sum = g.mode !== 'scale' && legs > 0 && Far.ok(s) ? Far.say(Far.length(pts, s), s[1]) : '', tag = (x, y, up, t, c) => `<span class="${c}" style="left:${x}%;top:${y}%;transform:translate(${-x}%,${up})">${esc(t)}</span>`, end = pts.at(-1);
  $('#glab').innerHTML = !sum ? '' : (legs > 1 ? pts.slice(1).map((b, i) => { const a = pts[i]; return Math.hypot((b.x - a.x) * w, (b.y - a.y) * h) < 9000 ? '' : tag((a.x + b.x) / 2, (a.y + b.y) / 2, '-50%', Far.say(Far.length([a, b], s), s[1]), 'leg'); }).join('') : '') + tag(end.x, end.y, h - end.y / 100 * h > 48 ? '14px' : 'calc(-100% - 14px)', sum, '');
  const tap = desk ? 'Click' : 'Tap', n = g.pts.length;
  $('#gtext').innerHTML = g.mode === 'scale' ? (n ? 'Now the other end.' : `${Far.ok(s) ? '' : 'This map has no scale yet. '}${tap} both ends of a distance you know, such as the map’s scale bar.`)
    : sum ? `<b>${esc(sum)}</b>${g.mode === 'path' ? ` ${legs === 1 ? 'in 1 leg' : `in ${legs} legs`}` : ''}` : n ? `${tap} the ${g.mode === 'path' ? 'next' : 'other'} point.` : `${tap} where to start.`;
  const show = (a, on) => { $(`.gbar [data-act=${a}]`).hidden = !on; }; show('gaugeEnd', g.mode === 'path' && n > 1 && !g.done); show('gaugeBack', g.mode === 'path' && n > 0); show('gaugeClear', n > 0);
}
document.addEventListener('pointerdown', e => { press = e.button === 0 && e.pointerType !== 'touch' && e.target.closest('.gauging') ? { x: e.clientX, y: e.clientY } : null; });
document.addEventListener('pointermove', e => {
  const g = st.local.gauge; if (!g || dlg.open || e.pointerType === 'touch' || e.buttons & 4 || !tall()) return;
  if (press && !press.on && e.buttons & 1 && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6) { press.on = true; if (g.done || !g.pts.length) gaugeAdd(spot(press.x, press.y)); }
  const at = e.target.closest('.gauging') ? spot(e.clientX, e.clientY) : null; if (!at && !g.at) return; g.at = at; if (g.pts.length && !g.done) gaugeDraw();
});
document.addEventListener('load', e => { if (e.target.closest?.('.gauging')) gaugeDraw(); }, true); // a redraw loads the picture again, and the labels need its shape
document.addEventListener('dragstart', e => { if (e.target.closest?.('.gauging')) e.preventDefault(); });
function addPin(sh, e) {
  const r = sh.getBoundingClientRect(), id = sh.dataset.map, at = { x: +(100 * (e.clientX - r.left) / r.width).toFixed(2), y: +(100 * (e.clientY - r.top) / r.height).toFixed(2) }; st.local.pin = null;
  const l = [...live('entry'), ...live('map').filter(m => m.id !== id), ...live('sess')].sort((a, b) => titleOf(a).localeCompare(titleOf(b)));
  modal('What is here?', `<form class="inline" id="pf"><input id="pn" name="n" list="pnl" required placeholder="Page name, or a new one" aria-label="Page name" autocomplete="off"><datalist id="pnl">${l.map(d => `<option value="${esc(titleOf(d))}">`).join('')}</datalist><button class="go">Pin it</button></form>`); $('#pn').focus();
  $('#pf').onsubmit = ev => { ev.preventDefault(); const n = $('#pn').value.trim(), to = V.find(n) || make('entry', { type: 'place', title: n, fields: {}, body: '', tags: [] }); S.patch(id, { pins: [...(S.docs.get(id).pins || []), { id: sid(), ...at, to: to.id, n }] }); dlg.close(); };
}

// ---- link graph
function graph() {
  const c = $('#graph'), g = c.getContext('2d'), tone = {}, col = k => tone[k], box = $('#gbox');
  const tones = () => { for (const k of ['--line', '--red', '--blue', '--ink', '--bg']) { c.style.color = `var(${k})`; tone[k] = getComputedStyle(c).color; } }; // canvas needs resolved colours
  const docs = V.visible(['entry', 'pc', 'sess', 'map'].flatMap(live)), N = docs.map(d => ({ d, n: 0 })), by = new Map(N.map(n => [n.d.id, n])), E = [], seen = new Set();
  const add = (a, b) => { const k = [a.d.id, b?.d.id].sort().join(); if (b && a !== b && !seen.has(k)) { seen.add(k); E.push([a, b]); a.n++; b.n++; } };
  for (const n of N) { for (const t of V.outLinks(n.d)) { const d = V.find(t); if (d) add(n, by.get(d.id)); } for (const p of n.d.pins || []) add(n, by.get(p.to)); }
  if (!N.length) { box.innerHTML = '<p class="empty">Write a few pages and link them with [[double brackets]]. The web between them appears here.</p>'; return; }
  const key = [st.camp, ...N.map(n => n.d.id), ...seen].join(), was = graph.last?.key === key ? graph.last : null; // a redraw, after a sync say, keeps the web and the view as they were
  if (was) N.forEach((n, i) => { [n.x, n.y] = was.at[i]; }); else settle(N, E);
  const xs = N.map(n => n.x), ys = N.map(n => n.y), X = [Math.min(...xs), Math.max(...xs)], Y = [Math.min(...ys), Math.max(...ys)], apart = spacing(xs, ys), now = graph.last = { key, at: N.map(n => [n.x, n.y]) }, top = [...N].sort((a, b) => b.n - a.n);
  let z = 1, ox = 0, oy = 0, w, h; const best = () => Math.min(1.8, Math.max(40, w - 120) / (X[1] - X[0] + 1), Math.max(40, h - 80) / (Y[1] - Y[0] + 1)), fit = () => { z = best(); ox = w / 2 - z * (X[0] + X[1]) / 2; oy = h / 2 - z * (Y[0] + Y[1]) / 2; };
  const paint = () => {
    ox = within(ox, z, ...X, w); oy = within(oy, z, ...Y, h); Object.assign(now, { z, ox, oy, w, h }); tones(); const r = devicePixelRatio || 1; g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h);
    g.strokeStyle = col('--line'); g.lineWidth = E.length > 600 ? Math.min(1.5, Math.max(.4, z)) : 1.5; g.beginPath(); for (const [a, b] of E) { g.moveTo(a.x * z + ox, a.y * z + oy); g.lineTo(b.x * z + ox, b.y * z + oy); } g.stroke();
    const room = z * apart, dot = n => Math.max(2, (5 + Math.min(9, n.n * 1.3)) * Math.min(1, room / 50)), on = []; // dots shrink before they cover each other
    for (const n of N) { const x = n.x * z + ox, y = n.y * z + oy, s = dot(n), box = n.d.type === 'place' || n.d.kind === 'map'; if (x < -99 || y < -30 || x > w + 99 || y > h + 30) continue; g.fillStyle = n.d.kind === 'pc' ? col('--red') : box ? col('--blue') : col('--ink'); g.beginPath(); box ? g.rect(x - s, y - s, 2 * s, 2 * s) : g.arc(x, y, s, 0, 7); g.fill(); }
    g.font = '600 13px "Source Sans 3",sans-serif'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = col('--bg'); g.fillStyle = col('--ink');
    for (const n of top) { // names, the most linked first, each only where it covers no other
      const x = n.x * z + ox, y = n.y * z + oy + dot(n) + 15; if (x < -99 || y < 0 || x > w + 99 || y > h + 30) continue; const t = titleOf(n.d), l = (n.w ??= g.measureText(t).width) / 2 + 3; if (on.some(o => Math.abs(o[0] - x) < o[2] + l && Math.abs(o[1] - y) < 16)) continue;
      on.push([x, y, l]); g.strokeText(t, x, y); g.fillText(t, x, y);
    }
  };
  const size = first => { w = c.clientWidth; h = c.clientHeight; const r = devicePixelRatio || 1; c.width = w * r; c.height = h * r; if (first) { if (was?.w === w && was.h === h) ({ z, ox, oy } = was); else fit(); } paint(); }; size(true); graph.ro?.disconnect(); graph.ro = new ResizeObserver(() => c.isConnected ? size() : graph.ro.disconnect()); graph.ro.observe(c);
  const P = new Map(); let moved = 0; const zoom = (f, x, y) => { const [lo, hi] = reach(best()), n = Math.max(lo, Math.min(hi, z * f)); ox = x - (x - ox) * n / z; oy = y - (y - oy) * n / z; z = n; paint(); };
  c.onpointerdown = e => { c.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.offsetX, e.offsetY]); if (P.size === 1) moved = 0; };
  c.onpointermove = e => { const p = P.get(e.pointerId); if (!p) return; const q = [e.offsetX, e.offsetY]; moved += Math.hypot(q[0] - p[0], q[1] - p[1]); if (P.size === 1) { ox += q[0] - p[0]; oy += q[1] - p[1]; paint(); } else { const o = [...P].find(([k]) => k !== e.pointerId)[1]; zoom(Math.hypot(q[0] - o[0], q[1] - o[1]) / (Math.hypot(p[0] - o[0], p[1] - o[1]) || 1), (q[0] + o[0]) / 2, (q[1] + o[1]) / 2); } P.set(e.pointerId, q); };
  c.onpointerup = c.onpointercancel = e => { P.delete(e.pointerId); if (e.type === 'pointerup' && moved < 8 && !P.size) { const n = N.map(n => [Math.hypot(n.x * z + ox - e.offsetX, n.y * z + oy - e.offsetY), n]).sort((a, b) => a[0] - b[0])[0]; if (n[0] < 28) go('d-' + n[1].d.id); } };
  c.onwheel = e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * .0015), e.offsetX, e.offsetY); };
}

// ---- recording bar and playback clock
let barKey = ''; offs.push(Rec.onRec(() => {
  if (up) { const k = `${rec.on}${rec.paused}${rec.sess}`; if (k !== barKey) { barKey = k; refresh(); } return; }
  const b = $('#bar'), k = rec.on ? `${rec.paused}${rec.warn}${rec.sess}` : ''; b.hidden = !rec.on; document.body.classList.toggle('taping', rec.on);
  if (k !== barKey) { if (!!barKey !== rec.on) { desk?.recording(rec.on); if (!rec.on && phone) { if (rec.warn) toast(rec.warn); here().then(refresh); } } barKey = k; b.innerHTML = V.recBar(); refresh(); widget(); } if (rec.on) { const t = $('#rtime'); if (t) t.textContent = V.clock(Rec.now()); const l = $('#rlv'); if (l) l.style.transform = `scaleX(${rec.paused ? 0 : rec.level})`; }
}));
player.el.addEventListener('timeupdate', () => { const t = $('#ptime'), s = $('#scrub'); if (t && s?.dataset.x === player.sess) { t.textContent = V.clock(Rec.position()); if (document.activeElement !== s || !down) s.value = Rec.position(); } }, { signal: gone.signal });
player.el.addEventListener('timeupdate', () => { // the line being heard
  const c = $('#script'); if (!c || route !== 'd-' + player.sess) return; const t = Rec.position() + 50; let on = null; for (const e of c.children) if (e.dataset.t) { if (+e.dataset.t > t) break; on = e; }
  const was = c.querySelector('.now'); if (was === on) return; was?.classList.remove('now'); on?.classList.add('now'); if (on && !player.el.paused && !c.matches(':hover,:focus-within')) c.scrollTop = on.offsetTop - c.clientHeight / 3;
}, { signal: gone.signal });
// ---- voice typing: the strip at the bottom, and what happens around it
const getting = () => Ear.job.getting && !st.local.hearNext; let talkKey = '';
function talkDraw() {
  const b = $('#talk'), t = Talk.talk, load = getting(), k = t.on ? V.talkBar() : load ? 'load' : ''; b.hidden = !k; document.body.classList.toggle('talking', !!k); if (t.on && k === talkKey) return; talkKey = k;
  b.innerHTML = t.on ? k : load ? `<p>${V.heard()}</p><div class="meter"><i style="width:${V.heardBar()}%"></i></div>${V.btn('hearStop', 'Stop')}` : ''; for (const e of [...document.querySelectorAll('.ic[data-act=talk], .mdt [data-act=talk]'), ...(up ? parent.document.querySelectorAll('.ic[data-act=talk]') : [])]) e.classList.toggle('on', t.on);
}
Talk.setup({
  tell(what, x) {
    if (what === 'level') { const l = $('#tlv'); if (l) l.style.transform = `scale(${.35 + .65 * Talk.talk.level})`; return; } talkDraw();
    if (what === 'failed') modal('Voice typing stopped', `<p>${esc(x.message)}</p><p>What was typed so far is kept.</p>`); if (what === 'off' && x) toast(x === 'quiet' ? 'Voice typing stopped, because nothing was said for two minutes' : 'The microphone was disconnected, so voice typing stopped');
  },
  names: () => V.names(), fixes: () => S.docs.get(st.camp)?.fixes,
  field(doc, f, change) { flush(); const d = S.docs.get(doc), v = f.split('.').reduce((o, k) => Array.isArray(o) ? o.find(x => x.id === k) || o[k] : o?.[k], d); if (d && !d.deleted && (v === undefined || typeof v === 'string')) setField({ value: change(v || ''), dataset: { doc, f } }); }
});
document.addEventListener('mousedown', e => { if (e.target.closest('#talk, [data-act=talk]')) e.preventDefault(); }); // the cursor stays in the text
offs.push(Ear.onScribe(soft => {
  if (!up && D.on) return; if (getting() || talkKey === 'load') talkDraw(); const h = $('#heard'); if (!soft || !h) return refresh(); h.textContent = V.heard(); $('#heardb').style.width = V.heardBar() + '%'; }));
for (const k of ['pause', 'play']) player.el.addEventListener(k, () => route === 'd-' + player.sess && refresh(), { signal: gone.signal });
addEventListener('beforeunload', e => { flush(); if (rec.on && !host) e.preventDefault(); });

// ---- characters that follow D&D Beyond (not on the web: a page may not read that site)
const fighting = id => [...S.docs.values()].some(e => e.kind === 'enc' && !e.deleted && e.round > 0 && (e.list || []).some(c => c.pc === id));
const mates = (x, camp) => { const m = new Map(st.ddb.mates.map(y => [y.id, y])); x.mates.forEach(y => m.set(y.id, { ...y, camp })); st.ddb.mates = [...m.values()]; };
async function ddbTake(id, into) { // adds one character, or links a sheet already here; returns why it could not
  const camp = st.camp, r = await host.ddb(id); if (!r.data) return r.why; let x; try { x = fromDdb(r.data); } catch { return 'changed'; }
  mates(x, camp); flush(); st.ddb.at = Date.now(); const d = into ? S.docs.get(into) : { kind: 'pc', camp, active: true, conds: [] }; if (!d || d.deleted) return;
  const u = updates({ ...d, ddbWas: undefined }, x, into && fighting(into)); into ? S.patch(into, { ...u, ddb: id }) : S.put({ id: sid(), ...d, ...u, ddb: id }); delete st.ddb.bad[into]; refresh();
}
async function ddbUpdate(asked) {
  const s = st.ddb, l = S.list('pc').filter(d => d.ddb && d.active !== false); if (s.busy || !l.length) return; if (asked && Date.now() - s.at < 10000) return toast('Just updated. Try again in a moment.'); s.busy = true; refresh(); let ok = 0; const bad = {};
  for (const { id, ddb } of l) { // one at a time, to go easy on their site
    const r = await host.ddb(ddb).catch(() => ({ why: 'offline' })); let why = r.why;
    if (r.data) try { const x = fromDdb(r.data); flush(); const d = S.docs.get(id); if (d && !d.deleted && d.ddb === ddb) { mates(x, d.camp); const u = updates(d, x, fighting(id)); if (Object.keys(u).length) S.patch(id, u); } ok++; } catch { why = 'changed'; }
    if (why) bad[id] = why;
    if (why === 'offline' || why === 'busy') { l.slice(l.findIndex(y => y.id === id)).forEach(y => { bad[y.id] = why; }); break; }
  }
  s.bad = bad; s.busy = false; if (ok) s.at = Date.now(); refresh();
  const n = Object.keys(bad).length; if (asked || ok) toast(n ? `${ok} of ${l.length} characters updated. See Party for the rest` : `${ok} character${ok > 1 ? 's' : ''} updated from D&D Beyond`);
}

// ---- backups
async function pack(k) {
    const out = [], used = new Set(), trees = new Map(), at = d => { if (!trees.has(d.camp)) trees.set(d.camp, tree(S.docs.get(d.camp)?.folders)); return trees.get(d.camp).path(d.folder).map(f => fileName(f.n)).join('/') || PLURAL[d.type] || 'Notes'; }, y = o => '---\n' + Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)).map(([a, v]) => `${JSON.stringify(a)}: ${JSON.stringify(v)}`).join('\n') + '\n---\n\n', uniq = n => { let x = n, i = 2; while (used.has(x.toLowerCase())) x = `${n} (${i++})`; used.add(x.toLowerCase()); return x + '.md'; };
    const all = [...S.docs.values()].filter(d => !d.deleted && d.kind !== 'conf'), cn = id => fileName(S.docs.get(id)?.name || 'Campaign');
    for (const d of all) { const n = fileName(titleOf(d)); if (d.kind === 'entry') out.push({ name: uniq(`${cn(d.camp)}/${at(d)}/${n}`), data: y({ type: d.type, tags: d.tags, aliases: (d.alias || '').split(',').map(x => x.trim()).filter(Boolean), ...d.fields }) + (d.body || '') }); if (d.kind === 'table') { const p = Tab.parse(d.rows, d.dice); out.push({ name: uniq(`${cn(d.camp)}/Tables/${n}`), data: `| ${Tab.diceOf(p)} | Result |\n|---|---|\n` + p.rows.map(r => `| ${Tab.numbers(r)} | ${r.t.replace(/\|/g, '\\|')} |`).join('\n') + '\n' }); } if (d.kind === 'sess') out.push({ name: uniq(`${cn(d.camp)}/Sessions/${n}`), data: y({ date: d.date, 'in-world date': d.day }) + markdown(d, i => { const x = S.docs.get(i); return x && !x.deleted && titleOf(x); }) + (d.marks?.length ? '\n\n## Marked moments\n\n' + d.marks.map(m => `- ${V.clock(m.t)} ${m.n || ''}`).join('\n') : '') }); if (d.kind === 'sess' && Ear.script(d.id)) out.push({ name: uniq(`${cn(d.camp)}/Sessions/${n} transcript`), data: scriptText(d.id) }); }
    out.push({ name: 'restore/data.json', data: JSON.stringify({ app: 'campaign-manager', v: 1, at: Date.now(), docs: all }) }); const refs = new Set(all.flatMap(S.blobRefs).map(r => r.blob));
    if (k !== 'notes') for (const id of refs) { const b = k === 'all' ? await S.getBlob(id) : await S.idbGet('blobs', id); if (b && (k === 'all' || /^image/.test(b.type))) out.push({ name: 'restore/media/' + id, data: b.blob }); }
    return zip(out);
}
// The automatic copy, not on the web. Notes are small, so there is one for each day. Pictures never change once they are in, so they
// are kept once, in a file beside the notes that is only written again when a picture has come or gone. Nothing is held in memory whole
const PICS = 'Campaign pictures.zip';
async function pictures1() { const l = (await S.idbAll('blobs')).filter(b => /^image/.test(b.type)).sort((a, b) => a.id < b.id ? -1 : 1); return { key: l.map(b => b.id).join(' '), zip: () => zip([{ name: 'restore/pictures.json', data: JSON.stringify(Object.fromEntries(l.map(b => [b.id, b.type]))) }, ...l.map(b => ({ name: 'restore/media/' + b.id, data: b.blob }))]) }; }
async function keepCopy(z, pics, also) { if (phone) return phone.backup(z, pics ? PICS : ''); await desk.backup('start', pics ? 'pictures' : ''); for (let i = 0; i < z.size; i += 8e6) await desk.backup('add', await z.slice(i, i + 8e6).arrayBuffer()); return desk.backup('end', also); }
async function autoBackup() {
  if (!changed || !S.list('camp').length) return; changed = false;
  try {
    const also = Folder.home(); await keepCopy(await pack('notes'), false, also);
    const p = await pictures1(); if (p.key && (p.key !== await S.getKV('picsKept') || (desk && !await desk.backup('has')))) { await keepCopy(await p.zip(), true, also); await S.setKV('picsKept', p.key); }
  } catch { changed = true; }
}

const follow = () => { ddbUpdate(); addEventListener('online', () => { if (!st.ddb.at || Object.values(st.ddb.bad).includes('offline')) ddbUpdate(); }); };

// ---- the desktop program's menus, shortcuts and closing
function desktop() {
  setInterval(autoBackup, 20 * 60e3); Ear.init(); follow();
  desk.onCommand(async (c, x) => {
    if (c === 'go') return Duo.app(Duo.target()) && D.on ? act('goTo', x) : go(x); if (c === 'scribe') return Ear.progress(x);
    if (c === 'act') return S.docs.get(st.camp) || ['restore', 'back', 'forward'].includes(x) ? act(x) : toast('Name your campaign first.');
    if (c === 'post') return desk.answer(x.n, await (x.hello ? Folder.greet(x.id, x.hello, x.size) : Folder.receive(x.id, x.bytes)).catch(() => null));
    if (c === 'mark' && rec.on) { const s = S.docs.get(rec.sess), t = Math.round(Rec.now()); S.patch(s.id, { marks: [...(s.marks || []), { id: sid(), t, n: '' }] }); return toast(`Marked at ${V.clock(t)}`); }
    if (c === 'update') return deskReady(x);
    if (c === 'closing') { for (const c of Duo.apps()) c.flush(); await Promise.race([Promise.all([Talk.stop(), ...Duo.apps().map(c => c.hush())]), new Promise(r => setTimeout(r, 2500))]); flush(); try { if (rec.on) await Rec.stop(); await autoBackup(); await Promise.race([Folder.run().then(() => Sync.run()).then(() => Sync.run()), new Promise(r => setTimeout(r, 4500))]); await S.settled(); } finally { desk.closed(); } } // the last changes reach the other devices before the window goes
  });
}

// ---- the Android app's theme, back button and updates
function theme(k) { st.theme = k; document.documentElement.style.colorScheme = k === 'system' ? 'light dark' : k; frame(); others().forEach(c => c.toned()); }
function dress(k) { document.documentElement.dataset.look = k; safe(() => localStorage.setItem('look', k)); frame(); } // the open campaign's colors, remembered here so the next start opens in them
safe(() => { const k = localStorage.getItem('look'); if (k) document.documentElement.dataset.look = lookOf({ look: k }); });
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => frame()); // also when the desktop app's theme is switched
let framed = ''; function frame() { if (up) return; // the system bars take the colours beside them
  const tint = $('meta[name=theme-color]'); tint.style.color = 'var(--frame)'; const g = document.createElement('canvas').getContext('2d'); g.fillStyle = getComputedStyle(tint).color; tint.content = g.fillStyle; desk?.tint?.(g.fillStyle);
  if (!phone) return; const c = document.createElement('canvas').getContext('2d'), hex = q => { c.fillStyle = getComputedStyle($(q)).backgroundColor; return c.fillStyle; }, k = [hex('body'), hex($('#nav').offsetWidth === innerWidth ? '#nav' : 'body')].join(' ');
  if (k !== framed && !/rgba/.test(k)) { framed = k; phone.bars(...k.split(' ')); }
}
// The home screen widget shows the newest session, or the one being recorded. It is told only when that changes.
const current = () => (rec.on && S.docs.get(rec.sess)) || V.sessions()[0];
let widgetSoon, widgetWas = ''; function widget() {
  if (!phone) return; const s = current(), c = S.docs.get(s?.camp || st.camp);
  const k = JSON.stringify(c && !c.deleted ? { camp: c.name || 'Campaign', ...(s && { id: s.id, name: (s.num ? s.num + '. ' : '') + titleOf(s), date: s.date }) } : {}); if (k !== widgetWas) { widgetWas = k; phone.widget(k).catch(() => { widgetWas = ''; }); }
}
let edits = 0, glanced = '', glanceWas = ''; function calWidget() { // the calendar one is worked out again only after something has changed
  if (!phone) return; const c = S.docs.get(st.camp), key = [st.camp, st.playerView, edits].join(' '); if (key === glanced) return; glanced = key;
  const k = JSON.stringify(c && !c.deleted ? { camp: c.name || 'Campaign', id: c.id, ...V.glance() } : {}); if (k !== glanceWas) { glanceWas = k; phone.calWidget(k).catch(() => { glanced = glanceWas = ''; }); }
}
function asked() { // a tap on a widget
  const k = phone.asked(); if (!k) return; if (D.on) return Duo.use(Duo.target(), c => c.wanted(k)); wanted(k); }
function wanted(k) {
  flush(); if (dlg.open) dlg.close();
  if (k === 'record') return rec.on ? go('d-' + rec.sess) : A.quickRec(); if (['search', 'note', 'worldNote'].includes(k)) { A[k](); return phone.keyboard(); }
  const [w, n] = k.split(' '); if (w === 'cal' || w === 'evt') { // a day on the calendar widget, by its number
    const c = V.cal(); if (!c) return go('calendar'); st.cal = { camp: st.camp, at: Cal.date(c, +n) }; if (w === 'cal') return go('calendar'); A.calEvt(); return phone.keyboard();
  }
  go(k);
}
const newer = (v, when, go) => toast(`Version ${v} is ready. ${when}`, 'Update now', () => rec.on ? toast('Stop recording first, then update.') : go());
const NO_NET = 'GitHub could not be reached. Try again when you are online.';
async function deskUpdate() {
  const r = await desk.look(); if (r.why) return toast(NO_NET); if (r.ready) return deskReady(r.ready);
  toast(r.getting ? `Downloading version ${r.getting}. It installs when you close the app` : 'This is the newest version');
}
const deskReady = v => newer(v, 'It installs when you close the app.', () => desk.update());
let looking = false; async function lookForUpdate(asked) { // downloads a new version, which installs a minute after the app is left, or asks first where Android wants that
  if (looking) return asked && toast('Still downloading the new version'); looking = true;
  try {
    const r = await fetch('https://api.github.com/repos/DoctorThor/campaign-manager/releases/latest'); if (!r.ok && r.status !== 404) throw 0; const j = r.ok ? await r.json() : {}, v = String(j.tag_name || '').replace(/^v/, ''), a = (j.assets || []).find(x => /\.apk$/.test(x.name)), num = x => x.split('.').reduce((n, y) => n * 1000 + (parseInt(y) || 0), 0);
    if (!a || num(v) <= num(phone.version)) { S.setKV('looked', Date.now()); if (asked) toast('This is the newest version'); return; }
    const u = await phone.updates(); if (!u.can) { S.setKV('looked', Date.now()); return toast(`Version ${v} is ready. Let the app install its own updates`, 'Allow', () => { S.setKV('looked', 0); phone.allowUpdates(); }); }
    if (asked) toast(`Downloading version ${v}`); await phone.getUpdate(a.browser_download_url); S.setKV('looked', Date.now());
    newer(v, u.quiet ? 'It installs after you leave the app.' : '', async () => { flush(); await S.settled(); phone.installUpdate().catch(() => toast('The update could not be installed')); });
  } catch { if (asked) toast(NO_NET); } finally { looking = false; }
}
const updateSoon = () => S.getKV('looked').then(t => { if (navigator.onLine && !rec.on && Date.now() - (t || 0) > 4 * 3600e3) lookForUpdate(); });
function android() {
  self.goingBack = () => { if (D.on) { const l = D.at === 'a' ? ['a', 'b'] : ['b', 'a']; return l.some(s => Duo.app(s)?.shut()) ? 'done' : D.n ? 'back' : 'leave'; } if (dlg.open) { dlg.close(); return 'done'; } const b = $('#ac'); if (b && !b.hidden) { b.hidden = true; return 'done'; } return route === 'home' ? 'leave' : 'back'; };
  let last = Date.now(); const daily = () => { if (changed && Date.now() - last > 10 * 60e3) { last = Date.now(); autoBackup(); } };
  setInterval(daily, 5 * 60e3); document.addEventListener('visibilitychange', () => { if (document.hidden) { flush(); widget(); calWidget(); daily(); } else updateSoon(); });
  addEventListener('resize', frame); follow(); self.asked = asked; asked();
  updateSoon();
}

// ---- tidying: old versions go, and so do pictures and recordings that nothing uses any more
let swept = 0;
async function tidy() { // only when this device has just agreed with the others, or does not sync at all
  if (Date.now() - swept < 6 * 3600e3 || rec.on || (Sync.config() && Sync.sync.state !== 'ok')) return; swept = Date.now();
  try { await S.prune(); if (await S.sweep()) { await here(); Sync.schedule(2000); refresh(); } } catch { swept = 0; }
}
// ---- recordings kept in a folder on one computer
let foldWas = ''; offs.push(Folder.onFolder(async () => { await here(); const k = JSON.stringify([Folder.shelf, Folder.line, st.unsent]); if (k === foldWas) return; foldWas = k; if (route === 'options' || route.startsWith('d-')) refresh(); }));
// ---- start
let syncWas = ''; offs.push(Sync.onSync(async why => { if (up) { if (why === 'media' || Sync.sync.state !== syncWas) { syncWas = Sync.sync.state; if (/^(options|home|d-.*)$/.test(route)) refresh(); } return; } if (why === 'media') { await Folder.run(); await here(); return refresh(); } $('#top').innerHTML = V.top(D.on); if (Sync.sync.state !== syncWas) { syncWas = Sync.sync.state; if (syncWas === 'ok') { strays(); tidy(); Folder.run(); } await here(); if (!S.docs.get(st.camp) && S.list('camp').length) pick(S.list('camp')[0].id); if (route === 'options' || route.startsWith('d-') || route === 'home') refresh(); } }));
addEventListener('beforeinstallprompt', e => { e.preventDefault(); st.install = e; if (route === 'options') refresh(); else if (S.docs.get(st.camp)) toast('You can install this as an app', 'Install', () => A.install()); });
async function boot() {
  if (up) return half(); if (phone) { document.documentElement.classList.add('phone'); theme('dark'); }
  try { await S.open(); if (phone) theme(await S.getKV('theme') || 'dark'); } catch { main.innerHTML = `<p class="empty">${desk ? 'Your campaign files could not be opened. Close any other copy of Campaign Manager and try again.' : 'This browser will not let the app store anything, so it cannot run here. Private windows often cause this.'}</p>`; return; }
  await loadRules(); ownRules(); st.camp = await S.getKV('camp'); st.folds = new Set(await S.getKV('folds') || []); st.mixed = await S.getKV('mixed') || null; if (st.mixed?.at < Date.now() - S.KEEP * 864e5) { st.mixed = null; S.setKV('mixed', null); } if (!S.docs.get(st.camp) || S.docs.get(st.camp).deleted) st.camp = S.list('camp')[0]?.id || null;
  await Folder.init();
  const n = await Rec.recover().catch(() => 0); await here(); const two = await S.getKV('duo'); if (two?.a && two.b && S.docs.get(st.camp)) Duo.start({ ...two, n: history.state?.duo?.n || 0 }); draw(); if (n) toast('A recording that was cut off has been saved');
  await Sync.init(flush); if (!Sync.config()) tidy(); setInterval(tidy, 3600e3); Folder.run(); setInterval(() => Folder.run(), 5 * 60e3);
  if (desk) return desktop(); if (phone) return android();
  if ('serviceWorker' in navigator) {
    const had = !!navigator.serviceWorker.controller, r = await navigator.serviceWorker.register('sw.js').catch(() => null); if (!r) return; let re = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !re && !rec.on) { re = true; flush(); location.reload(); } });
    const offer = w => w && had && toast('A new version is ready', 'Update', () => { if (rec.on) return toast('Stop recording first, then update.'); w.postMessage('update'); });
    offer(r.waiting); r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => w.state === 'installed' && offer(w)); });
  }
}
// ---- one side of two pages
Object.assign(hub, {
  act: (k, x, el) => k === 'goTo' ? up.duo.nav(me, x) : A[k]?.(x, el), load: (h, c) => load(h, c), toast: (...a) => toast(...a), again: () => { st.local.gauge = null; flush(); draw(); }, flush: () => flush(), wanted: k => wanted(k), hush: () => Talk.stop(), toned: () => { document.documentElement.style.colorScheme = parent.document.documentElement.style.colorScheme; },
  moved() { V.dirtyIndex(); if (!up) return refresh(); const d = route.startsWith('d-') && S.docs.get(route.slice(2)); d && d.camp && d.camp !== st.camp ? up.duo.nav(me, 'home') : refresh(); },
  shut() { if (dlg.open) { dlg.close(); return true; } const b = $('#ac'); if (b && !b.hidden) { b.hidden = true; return true; } return false; },
  end() { flush(); Talk.stop(); gone.abort(); offs.forEach(f => f()); },
  leave() { flush(); see(); return { page: history.state?.page, place: where(), said: st.tq, st: { edit: st.edit, cal: st.cal, filter: st.filter, type: st.type, rules: { ...st.rules }, tab: st.tab }, local: Object.fromEntries(Object.entries(st.local).filter(([k]) => /^(tab|z)./.test(k))) }; }
});
function half() {
  if (phone) document.documentElement.classList.add('phone'); hub.toned(); addEventListener('blur', flush); st.cal = up.st.cal; draw(); hub.ready = true; up.duo.ready(me);
  for (const e of ['pointerdown', 'focusin']) addEventListener(e, () => up.duo.touch(me), true);
}
Duo.setup({ keep: x => { S.setKV('duo', x).catch(() => {}); }, nav: () => { if (D.on) { const r = D[Duo.target()].h; bars(Duo.tab(), r); naming(r); frame(); } } });
new ResizeObserver(() => document.documentElement.style.setProperty('--rec', $('#bar').offsetHeight + 'px')).observe($('#bar'));
boot();
