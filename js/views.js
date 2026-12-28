// Every screen as a function that returns HTML. Actions are handled in app.js through data-act.
import * as S from './store.js';
import { esc, inline, render, links, plain } from './md.js';
import { signed } from './dice.js';
import { AB, ABN, SKILLS, CLASSES, R, TYPES, PLURAL, STATUS, XP, mod, pb, crText, budget } from './rules.js';
import { rec, now, audioEnd, player, position } from './rec.js';
import { job, script, lines, waiting as unheard } from './scribe.js';
import { sync, config, available } from './sync.js';

export const st = { camp: null, playerView: false, filter: '', type: '', edit: null, local: {}, rules: { tab: 'monsters', q: '', f: '' }, open: {}, tq: '', here: new Set(), usage: null, install: null, rolls: [], adv: 0, ddb: { busy: false, at: 0, bad: {}, mates: [] } };
export const live = kind => S.list(kind, st.camp);
export const titleOf = d => d?.title || d?.name || 'Untitled';
const byTitle = (a, b) => titleOf(a).localeCompare(titleOf(b));
export const visible = l => st.playerView ? l.filter(d => !d.gm) : l;

// ---- links between pages
let index = null; export const dirtyIndex = () => { index = null; };
const outCache = new WeakMap();
export function outLinks(d) {
  if (!outCache.has(d)) outCache.set(d, new Set([...links(d.body), ...links(d.notes), ...links(d.features), ...Object.values(d.fields || {}).flatMap(links)].map(t => t.toLowerCase())));
  return outCache.get(d);
}
export function find(title) {
  if (!index) { index = new Map(); for (const k of ['map', 'sess', 'pc', 'entry']) for (const d of live(k)) { index.set(titleOf(d).toLowerCase(), d); (d.alias || '').split(',').forEach(a => a.trim() && index.set(a.trim().toLowerCase(), d)); } }
  return index.get(String(title).toLowerCase());
}
const link = (t, a) => { const d = find(t); return d && !(st.playerView && d.gm) ? `<a class="wl" href="#d-${d.id}">${esc(a || t)}</a>` : st.playerView ? esc(a || t) : `<button class="wl new" data-act="createLinked" data-x="${esc(t)}" title="Not written yet. Create it">${esc(a || t)}</button>`; };
export const md = s => render(s, { link, player: st.playerView });
export const il = s => inline(s, { link });
export function backlinks(d) {
  const names = [titleOf(d), ...(d.alias || '').split(',')].map(x => x.trim().toLowerCase()).filter(Boolean);
  return ['entry', 'pc', 'sess', 'map'].flatMap(live).filter(x => x.id !== d.id && (names.some(n => outLinks(x).has(n)) || (x.pins || []).some(p => p.to === d.id)));
}

// ---- small parts
const I = { home: 'M3 3h7v8H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 15h7v6H3z', world: 'M4 4h11a3 3 0 0 1 3 3v13H7a3 3 0 0 1-3-3zM18 17H7M8 8h6M8 11h6', pcs: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z', encs: 'M4 4l10 10M20 4L10 14M7 17l-3 3M17 17l3 3M6 13l5 5M18 13l-5 5', sessions: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4', maps: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14', rules: 'M5 3h12l2 2v16H5zM9 8h6M9 12h6M9 16h4', search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L21 21', dice: 'M12 2l9 5v10l-9 5-9-5V7zM12 2v6M3 7l5 9h8l5-9M12 8l-4 8M12 8l4 8M8 16l4 6 4-6', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', more: 'M4 7h16M4 12h16M4 17h16', back: 'M15 5l-7 7 7 7', fwd: 'M9 5l7 7-7 7' };
export const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n]}"/></svg>`;
export const NAV = [['home', 'Home'], ['world', 'World'], ['sessions', 'Sessions'], ['pcs', 'Party'], ['encs', 'Encounters'], ['maps', 'Maps'], ['rules', 'Rules']];
export const clock = ms => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return `${h ? h + ':' + String(m).padStart(2, '0') : m}:${String(s % 60).padStart(2, '0')}`; };
export const bytes = n => n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : n < 1e9 ? `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB` : `${(n / 1e9).toFixed(1)} GB`;
export const dateText = s => { if (!s) return ''; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); };
const get = (d, p) => p.split('.').reduce((o, k) => o?.[k], d);
// a field bound to a document: changes are saved as they are made
export function inp(d, path, label, o = {}) {
  const v = get(d, path) ?? '', a = `id="f-${d.id}-${path.replace(/[. ]/g, '_')}" data-doc="${d.id}" data-f="${esc(path)}"${o.num ? ' data-t="n" inputmode="numeric"' : ''}`;
  const c = o.area ? `<textarea ${a} rows="${o.area}" placeholder="${esc(o.ph || '')}">${esc(v)}</textarea>` : o.opts ? `<select ${a}>${o.opts.map(x => { const [val, t] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(val)}"${String(v) === String(val) ? ' selected' : ''}>${esc(t || '–')}</option>`; }).join('')}</select>`
    : `<input ${a} type="${o.type || (o.num ? 'number' : 'text')}" value="${esc(v)}" placeholder="${esc(o.ph || '')}" autocomplete="off">`;
  return label === null ? c.replace(/^<(\w+)/, `<$1 aria-label="${esc(o.aria || path)}"`) : `<label class="fld${o.cls ? ' ' + o.cls : ''}"><span>${esc(label)}</span>${c}</label>`;
}
const btn = (act, text, x = '', cls = '') => `<button class="${cls}" data-act="${act}" data-x="${esc(x)}">${text}</button>`;
const rollBtn = (x, label, text, cls = 'roll') => `<button class="${cls}" data-act="roll" data-x="${esc(x)}" data-l="${esc(label)}">${text}</button>`;
const sgn = n => signed(n), rx = n => (n < 0 ? '-' : '+') + Math.abs(n);
export const picture = (ref, cls, alt = '') => ref ? `<img class="${cls}" data-blob="${ref.blob}" alt="${esc(alt)}">` : '';

// ---- shell
export const desk = self.desktop;
export function nav(cur) {
  if (desk) { const l = visible(live('entry')).sort((a, b) => b.updated - a.updated).slice(0, 7), id = location.hash.slice(3); return NAV.map(([k, t]) => `<a href="#${k}" class="n-${k}${cur === k ? ' on' : ''}"${cur === k ? ' aria-current="page"' : ''}>${icon(k)}<span>${t}</span></a>`).join('') + (l.length ? `<div class="recent"><h2>Recent pages</h2>${l.map(d => `<a href="#d-${d.id}"${d.id === id ? ' class="here"' : ''}>${esc(titleOf(d))}</a>`).join('')}</div>` : '<div class="recent"></div>') + (rec.on ? '' : `<button class="rec" data-act="quickRec"><span>Record session</span></button>`); }
  return `<div class="brand">${icon('dice')}</div>` + NAV.map(([k, t]) => `<a href="#${k}" class="n-${k}${cur === k ? ' on' : ''}"${cur === k ? ' aria-current="page"' : ''}>${icon(k)}<span>${t}</span></a>`).join('');
}
export function top() {
  const c = S.docs.get(st.camp), s = { off: 'On this device', ok: 'Synced', syncing: sync.left ? `Sending ${sync.left}` : 'Syncing', offline: 'Offline', error: 'Sync problem' }[sync.state];
  const status = `<a class="sync ${sync.state}" href="#options" title="Sync, backup and campaigns"><i></i><span>${s}</span></a>`, b = (a, i, t, x = '') => `<button class="ic${x}" data-act="${a}" title="${t}" aria-label="${t}">${icon(i)}</button>`;
  if (desk) return `${b('appMenu', 'more', 'Menu')}${b('back', 'back', 'Back (Alt Left)')}${b('forward', 'fwd', 'Forward (Alt Right)')}<a class="camp" href="#home">${esc(c?.name || 'Campaign Manager')}</a>${c ? `<button class="find" data-act="search">${icon('search')}<span>Search pages, monsters, spells</span><kbd>Ctrl K</kbd></button>` : ''}<span class="gap"></span>${c ? b('diceBox', 'dice', 'Dice (Ctrl D)') + b('playerView', 'eye', 'Player view hides secrets (Ctrl P)', st.playerView ? ' on' : '') : ''}${status}`;
  return `<a class="camp" href="#home">${esc(c?.name || 'Campaign Manager')}</a>${c ? `<button class="ic" data-act="search" title="Search (Ctrl K)" aria-label="Search">${icon('search')}</button><button class="ic" data-act="diceBox" aria-label="Dice">${icon('dice')}</button><button class="ic${st.playerView ? ' on' : ''}" data-act="playerView" aria-pressed="${st.playerView}" aria-label="Player view" title="Player view hides secrets">${icon('eye')}</button>` : ''}<a class="sync ${sync.state}" href="#options" title="Sync, backup and campaigns"><i></i><span>${s}</span></a>`;
}
export function recBar() {
  const s = S.docs.get(rec.sess); if (!rec.on) return '';
  return `<button class="stop" data-act="recStop">Stop</button><button data-act="recPause">${rec.paused ? 'Resume' : 'Pause'}</button><a href="#d-${rec.sess}"><b id="rtime">${clock(now())}</b> <span>${rec.paused ? 'Paused' : 'Recording'} ${esc(titleOf(s))}</span></a><i class="lv"><i id="rlv"></i></i><button class="mark" data-act="mark">Mark moment</button>${rec.warn ? `<p>${esc(rec.warn)}</p>` : ''}`;
}

// ---- home: the campaign as a dungeon map
export function welcome() {
  return `<div class="map hello"><section class="room big"><h1>Name your campaign</h1><p>Your world, your party and your session recordings live on this device and work with no connection.</p><form data-form="newCamp"><input id="cname" name="name" required maxlength="80" placeholder="Campaign name" aria-label="Campaign name" autocomplete="off"><button class="go">Start</button></form><p class="or">Already use it on another device? <a href="#options">Connect sync or open a backup</a>. Want to look around first? ${btn('sample', 'Open the example', '', 'lk')}</p></section></div>`;
}
export function home() {
  const e = visible(live('entry')).sort((a, b) => b.updated - a.updated), p = live('pc').sort(byTitle), s = sessions(), en = live('enc').sort((a, b) => b.updated - a.updated), m = visible(live('map')), q = e.filter(x => x.type === 'quest' && x.fields?.Status === 'Active');
  const row = d => `<li><a href="#d-${d.id}">${esc(titleOf(d))}</a></li>`, room = (k, t, n, body) => `<section class="room r-${k}"><h2><a href="#${k}">${t}</a>${n ? `<small>${n}</small>` : ''}</h2>${body}</section>`;
  const none = t => `<p class="mut">${t}</p>`, c = S.docs.get(st.camp);
  return `<div class="map"><h1 class="sr">${esc(c.name)}</h1>
  ${room('sessions', 'Sessions', s.length, (s[0] ? `<p><a class="lead" href="#d-${s[0].id}">${s[0].num ? s[0].num + '. ' : ''}${esc(titleOf(s[0]))}</a><br><span class="mut">${dateText(s[0].date)}${s[0].audio?.length ? `, ${clock(audioEnd(s[0]))} recorded` : ''}</span></p>` : none('Start a session to take notes and record the table.')) + `<div class="acts">${btn('newSess', 'Start a session', '', 'go')}</div>`)}
  ${room('world', 'World', e.length, e.length ? `<ul>${e.slice(0, 6).map(row).join('')}</ul>` : none('Write a place, a person or a rumour. Put [[double brackets]] around a name to link it.') + btn('newEntry', 'Write the first page', 'place', 'go'))}
  ${room('pcs', 'Party', p.length, p.length ? `<ul class="hps">${p.map(x => `<li><a href="#d-${x.id}">${esc(x.name || 'Unnamed')}</a><span>${x.hp ?? '–'}/${x.max ?? '–'}</span><i class="hpb"><i style="width:${pct(x)}%"></i></i></li>`).join('')}</ul>` : none('Add the characters at your table.') + btn('newPc', 'Add a character', '', 'go'))}
  ${room('encs', 'Encounters', en.length, en.length ? `<ul>${en.slice(0, 3).map(row).join('')}</ul>` : none('Pick monsters, check the difficulty, run the fight.') + btn('newEnc', 'Build one', '', 'go'))}
  ${room('maps', 'Maps', m.length, m.length ? `<ul>${m.slice(0, 3).map(row).join('')}</ul>` : none('Add a map image and pin your pages to it.') + btn('newMap', 'Add a map', '', 'go'))}
  ${room('rules', 'Rules', 0, `<p class="mut">${R.monsters.length} monsters, ${R.spells.length} spells and ${R.items.length} magic items.</p>`)}
  ${q.length ? `<section class="room r-quest"><h2>Active quests</h2><ul>${q.slice(0, 5).map(row).join('')}</ul></section>` : ''}</div>`;
}
const pct = x => Math.max(0, Math.min(100, 100 * (x.hp || 0) / (x.max || 1)));

// ---- world
const views = cur => `<div class="tabs">${[['world', 'Pages'], ['graph', 'Links'], ['timeline', 'Timeline']].map(([k, t]) => `<a href="#${k}" class="${cur === k ? 'on' : ''}">${t}</a>`).join('')}</div>`;
export function pageList(cur) {
  const q = st.filter.toLowerCase(), l = visible(live('entry')).filter(d => (!st.type || d.type === st.type) && (!q || (titleOf(d) + ' ' + (d.tags || []).map(t => '#' + t).join(' ')).toLowerCase().includes(q))).sort(byTitle);
  const g = Object.keys(TYPES).map(t => [t, l.filter(d => d.type === t)]).filter(x => x[1].length);
  return g.map(([t, x]) => `<h3>${PLURAL[t]} <small>${x.length}</small></h3><ul class="pl">${x.map(d => `<li><a href="#d-${d.id}" class="${d.id === cur ? 'on' : ''}">${esc(titleOf(d))}${d.gm ? ' <em>GM</em>' : ''}${t === 'quest' && d.fields?.Status ? ` <small>${esc(d.fields.Status)}</small>` : ''}</a></li>`).join('')}</ul>`).join('') || `<p class="mut">${live('entry').length ? 'Nothing matches.' : 'No pages yet.'}</p>`;
}
const listTools = () => `<div class="tools"><input id="flt" data-live="filter" type="search" placeholder="Filter by name or #tag" aria-label="Filter pages" value="${esc(st.filter)}"><select id="ftype" data-live="type" aria-label="Type"><option value="">All types</option>${Object.keys(TYPES).map(t => `<option value="${t}"${st.type === t ? ' selected' : ''}>${PLURAL[t]}</option>`).join('')}</select></div>`;
export const world = () => `<div class="head"><h1>World</h1>${btn('newMenu', 'New page', '', 'go')}</div>${views('world')}${listTools()}<div id="plist" class="cols">${pageList()}</div>`;
export const graph = () => `<div class="head"><h1>World</h1></div>${views('graph')}<div id="gbox"><canvas id="graph" aria-label="Map of links between pages"></canvas><p class="mut">${desk ? 'Drag to move, scroll to zoom, click a page to open it.' : 'Drag to move, pinch or scroll to zoom, tap a page to open it.'}</p></div>`;
export function timeline() {
  const num = d => { const m = String(d.fields?.Year ?? '').match(/-?\d+(\.\d+)?/); return m ? +m[0] : Infinity; }, l = visible(live('entry')).filter(d => d.type === 'event').sort((a, b) => num(a) - num(b) || byTitle(a, b));
  return `<div class="head"><h1>World</h1>${btn('newEntry', 'New event', 'event', 'go')}</div>${views('timeline')}${l.length ? `<ol class="tl">${l.map(d => `<li><b>${esc(d.fields?.Year || 'Undated')}</b><div><a href="#d-${d.id}">${esc(titleOf(d))}</a> <span class="mut">${esc(d.fields?.Date || '')}</span><p>${esc(plain(d.body, st.playerView).slice(0, 180))}</p></div></li>`).join('')}</ol>` : '<p class="empty">Events appear here in order of their year.</p>'}`;
}
export function entry(d) {
  const T = TYPES[d.type] || TYPES.note, ed = st.edit === d.id && !st.playerView, back = visible(backlinks(d));
  const keys = [...new Set([...T[1], ...Object.keys(d.fields || {}).filter(k => d.fields[k])])];
  const side = `<aside class="side">${listTools()}<div id="plist">${pageList(d.id)}</div></aside>`;
  if (d.gm && st.playerView) return '<p class="empty">This page is hidden in player view.</p>';
  if (ed) return `<div class="two">${side}<article class="page edit">
    <div class="head">${inp(d, 'title', null, { ph: 'Page name', aria: 'Page name' })}${btn('doneEdit', 'Done', d.id, 'go')}</div>
    <div class="grid">${inp(d, 'type', 'Type', { opts: Object.keys(TYPES).map(t => [t, TYPES[t][0]]) })}${keys.map(k => inp(d, 'fields.' + k, k, k === 'Status' ? { opts: ['', ...STATUS] } : { ph: '' })).join('')}</div>
    <div class="mdt">${[['bold', '<b>B</b>', 'Bold'], ['italic', '<i>I</i>', 'Italic'], ['head', 'H', 'Heading'], ['list', '•', 'List'], ['task', '☑', 'Checklist'], ['link', '[[ ]]', 'Link to a page'], ['secret', 'GM only', 'Secret block']].map(([k, t, a]) => `<button data-act="fmt" data-x="${k}" title="${a}" aria-label="${a}">${t}</button>`).join('')}</div>
    <div class="ta">${inp(d, 'body', null, { area: 16, aria: 'Page text', ph: 'Write here. Type [[ to link to another page.' })}<div id="ac" hidden></div></div>
    <div class="grid">${inp(d, 'tagText', 'Tags, separated by commas').replace('value=""', `value="${esc((d.tags || []).join(', '))}"`)}${inp(d, 'alias', 'Other names, separated by commas')}</div>
    <div class="acts">${btn('setImg', d.img ? 'Change picture' : 'Add a picture', d.id)}${d.img ? btn('rmImg', 'Remove picture', d.id) : ''}${btn('toggleGm', d.gm ? 'Hidden from players' : 'Hide from players', d.id, d.gm ? 'on' : '')}${btn('del', 'Delete page', d.id, 'bad')}</div></article></div>`;
  return `<div class="two">${side}<article class="page">
    <div class="head"><div><p class="kind">${T[0]}${d.gm ? ', hidden from players' : ''}</p><h1>${esc(titleOf(d))}</h1></div>${st.playerView ? '' : btn('edit', 'Edit', d.id, 'go')}</div>
    ${conflicts(d)}<div class="body">${keys.some(k => d.fields?.[k]) || d.img ? `<div class="info">${picture(d.img, 'pic', titleOf(d))}<dl>${keys.filter(k => d.fields?.[k]).map(k => `<div><dt>${esc(k)}</dt><dd>${il(d.fields[k])}</dd></div>`).join('')}</dl></div>` : ''}
    <div class="md">${md(d.body) || (st.playerView ? '' : `<p class="mut">Nothing written yet.</p>`)}</div></div>
    ${d.tags?.length ? `<p class="tags">${d.tags.map(t => `<button data-act="tag" data-x="${esc(t)}">#${esc(t)}</button>`).join('')}</p>` : ''}
    ${back.length ? `<section class="back"><h2>Mentioned in</h2><ul>${back.map(b => `<li><a href="#d-${b.id}">${esc(titleOf(b))}</a> <span class="mut">${snippet(b, d)}</span></li>`).join('')}</ul></section>` : ''}</article></div>`;
}
function snippet(b, d) {
  const t = titleOf(d).toLowerCase(), l = plain([b.body, b.notes].join('\n'), st.playerView).split('\n').find(x => x.toLowerCase().includes(t)); if (l) return esc(l.trim().slice(0, 130));
  const f = Object.entries(b.fields || {}).find(([, v]) => String(v).toLowerCase().includes(t)); return f ? esc(f[0]) : (b.pins || []).length ? 'Pinned on this map' : '';
}
const conflicts = d => (d.conflicts || []).map(c => `<div class="conf"><p><b>Two devices changed this at once.</b> The newer text is shown. This is the other version:</p><pre>${esc(c.text)}</pre>${btn('useConf', 'Use this version', d.id + ' ' + c.id)}${btn('dropConf', 'Discard it', d.id + ' ' + c.id)}</div>`).join('');

// ---- party
const calc = d => { const p = +d.pbO || pb(d.level), m = Object.fromEntries(AB.map(a => [a, mod(d.ab?.[a])])); return { p, m, save: a => m[a] + (d.saves?.[a] ? p : 0) + (d.saveB?.[a] || 0), skill: k => m[SKILLS[k]] + Math.floor(p * (d.skills?.[k] || 0)) + (d.skillB?.[k] || 0) }; };
export const initOf = d => mod(d.ab?.dex) + (+d.initB || 0);
const passive = (d, c) => 10 + c.skill('Perception') + (d.passB || 0);
export const DDB_WHY = { private: 'This character is private on D&D Beyond. Ask the player to set Character Privacy to Public.', missing: 'D&D Beyond has no character at this link.', busy: 'D&D Beyond asked the app to slow down. Try again in a few minutes.', changed: 'D&D Beyond sent something this app cannot read. Your last copy is kept.', offline: 'D&D Beyond could not be reached. Your last copy is kept.' };
function ddbBar(l) { // what the last update did
  const on = l.filter(d => d.ddb), x = st.ddb, bad = on.filter(d => x.bad[d.id]), have = new Set(on.map(d => d.ddb)), mates = x.mates.filter(m => m.camp === st.camp && !have.has(m.id)); if (!desk || !on.length) return '';
  return `<div class="ddb"><p>${x.busy ? 'Updating from D&amp;D Beyond…' : x.at ? `${on.length - bad.length} of ${on.length} linked character${on.length > 1 ? 's' : ''} updated from D&amp;D Beyond at ${new Date(x.at).toLocaleTimeString(undefined, { timeStyle: 'short' })}.` : 'Linked to D&amp;D Beyond.'} ${btn('ddbAll', 'Update now', '', 'lk')}</p>${bad.map(d => `<p class="err">${esc(d.name || 'Unnamed')}: ${esc(DDB_WHY[x.bad[d.id]])}</p>`).join('')}${mates.length ? `<p>Also in this D&amp;D Beyond campaign: ${mates.map(m => btn('ddbMate', 'Add ' + esc(m.n || 'character'), m.id)).join(' ')}${mates.length > 1 ? ' ' + btn('ddbMate', 'Add all', mates.map(m => m.id).join(' '), 'go') : ''}</p>` : ''}</div>`;
}
export function pcs() {
  const l = live('pc').sort(byTitle);
  return `<div class="head"><h1>Party</h1><div class="acts">${desk ? btn('ddbAdd', 'Add from D&amp;D Beyond') : ''}${btn('newPc', 'Add a character', '', 'go')}</div></div>${ddbBar(l)}${l.length ? `<div class="party">${l.map(d => { const c = calc(d); return `<a class="pcard${d.active === false ? ' off' : ''}" href="#d-${d.id}"><h2>${esc(d.name || 'Unnamed')}</h2><p>${esc([d.species, d.cls, d.level && 'level ' + d.level].filter(Boolean).join(' '))}${d.player ? `<br>Played by ${esc(d.player)}` : ''}</p><i class="hpb"><i style="width:${pct(d)}%"></i></i><dl><div><dt>HP</dt><dd>${d.hp ?? '–'}/${d.max ?? '–'}</dd></div><div><dt>AC</dt><dd>${d.ac ?? '–'}</dd></div><div><dt>Passive Perception</dt><dd>${passive(d, c)}</dd></div></dl>${d.conds?.length ? `<p class="cds">${d.conds.map(esc).join(', ')}</p>` : ''}</a>`; }).join('')}</div>` : '<p class="empty">Add the characters at your table, and they join every encounter with their hit points kept in step.</p>'}`;
}
export function pc(d) {
  const c = calc(d), open = k => st.open[d.id + k], ca = CLASSES[d.cls], sp = d.spAb || ca?.[1].split(' ')[1], nm = d.name || 'Unnamed';
  const sec = (k, t, body, tool = '') => `<section class="sec s-${k}"><h2>${t}${tool}</h2>${body}</section>`, X = (list, id) => `<button class="x" data-act="rmItem" data-x="${d.id} ${list} ${id}" aria-label="Remove">×</button>`;
  const slots = Object.entries(d.slots || {}).filter(([, s]) => s.max > 0);
  return `<article class="sheet"><div class="head"><div>${conflicts(d)}<h1>${esc(nm)}</h1><p class="kind">${esc([d.species, d.cls, d.level && 'level ' + d.level].filter(Boolean).join(' '))}</p>${d.ddb && desk ? `<p class="mut">Follows <a href="https://www.dndbeyond.com/characters/${esc(d.ddb)}" target="_blank" rel="noopener">D&amp;D Beyond</a>. ${st.ddb.busy ? 'Updating…' : btn('ddbAll', 'Update now', '', 'lk')}</p>${st.ddb.bad[d.id] ? `<p class="err">${esc(DDB_WHY[st.ddb.bad[d.id]])}</p>` : ''}` : ''}</div>${btn('togglePc', open('ed') ? 'Done' : 'Edit', d.id, 'go')}</div>
  ${open('ed') ? `<div class="grid">${inp(d, 'name', 'Name')}${inp(d, 'player', 'Player')}${inp(d, 'species', 'Species')}${inp(d, 'cls', 'Class', { opts: ['', ...Object.keys(CLASSES), ...(d.cls && !ca ? [d.cls] : [])] })}${inp(d, 'level', 'Level', { num: 1 })}${AB.map(a => inp(d, 'ab.' + a, ABN[a], { num: 1 })).join('')}${inp(d, 'max', 'Maximum HP', { num: 1 })}${inp(d, 'ac', 'Armor Class', { num: 1 })}${inp(d, 'speed', 'Speed', { num: 1 })}${inp(d, 'initB', 'Extra initiative', { num: 1 })}${inp(d, 'spAb', 'Spellcasting ability', { opts: [['', 'From class'], ...AB.map(a => [a, ABN[a]])] })}${inp(d, 'active', 'In the party', { opts: [['true', 'Yes'], ['false', 'No, retired or away']] })}</div><div class="acts">${btn('classSetup', 'Set saves and spell slots from class', d.id)}${desk ? btn(d.ddb ? 'ddbUnlink' : 'ddbAdd', d.ddb ? 'Stop following D&amp;D Beyond' : 'Follow a D&amp;D Beyond character', d.id) : ''}${btn('del', 'Delete character', d.id, 'bad')}</div>` : ''}
  <div class="vital"><div class="hp"><b>${d.hp ?? 0}<small>/${d.max ?? 0}${d.temp ? ` +${d.temp}` : ''}</small></b><span>Hit points</span><i class="hpb"><i style="width:${pct(d)}%"></i></i><form data-form="hp" data-x="${d.id}"><input id="hpamt" name="n" type="number" min="1" inputmode="numeric" aria-label="Amount" placeholder="0"><button name="k" value="dmg" class="bad">Damage</button><button name="k" value="heal">Heal</button><button name="k" value="temp">Temp</button></form></div>
  <div class="nums"><div><b>${d.ac ?? 10}</b><span>Armor Class</span></div><div>${rollBtn('1d20' + rx(initOf(d)), nm + ' initiative', sgn(initOf(d)))}<span>Initiative</span></div><div><b>${d.speed ?? 30}</b><span>Speed</span></div><div><b>${sgn(c.p)}</b><span>Proficiency</span></div><div><b>${passive(d, c)}</b><span>Passive Perception</span></div><div><button class="roll${d.insp ? ' on' : ''}" data-act="insp" data-x="${d.id}" aria-pressed="${!!d.insp}">${d.insp ? 'Yes' : 'No'}</button><span>Inspiration</span></div></div></div>
  ${(d.hp || 0) <= 0 && d.max ? `<div class="death"><b>Death saves</b>${['s', 'f'].map(k => `<span>${k === 's' ? 'Successes' : 'Failures'} ${[1, 2, 3].map(n => `<button class="pip ${k}${(d.ds?.[k] || 0) >= n ? ' on' : ''}" data-act="ds" data-x="${d.id} ${k} ${n}" aria-label="${k === 's' ? 'Success' : 'Failure'} ${n}"></button>`).join('')}</span>`).join('')}${rollBtn('1d20', nm + ' death save', 'Roll')}</div>` : ''}
  <div class="abs">${AB.map(a => `<div><span>${ABN[a]}</span>${rollBtn('1d20' + rx(c.m[a]), `${nm} ${ABN[a]} check`, sgn(c.m[a]))}<small>${d.ab?.[a] ?? 10}</small><div>${dot(d, 'saves', a, d.saves?.[a] ? 1 : 0)}${rollBtn('1d20' + rx(c.save(a)), `${nm} ${ABN[a]} save`, 'Save ' + sgn(c.save(a)), 'rl')}</div></div>`).join('')}</div>
  <div class="cards">${sec('skills', 'Skills', `<ul class="sk">${Object.keys(SKILLS).map(k => `<li>${dot(d, 'skills', k, d.skills?.[k] || 0)}${rollBtn('1d20' + rx(c.skill(k)), `${nm} ${k}`, `${k} <b>${sgn(c.skill(k))}</b>`, 'rl')}</li>`).join('')}</ul>`)}
  ${sec('att', 'Attacks', `${(d.attacks || []).map((a, i) => `<div class="ln">${open('att') ? `${inp(d, `attacks.${i}.n`, null, { aria: 'Attack name', ph: 'Name' })}${inp(d, `attacks.${i}.b`, null, { aria: 'Attack bonus', ph: '+5' })}${inp(d, `attacks.${i}.d`, null, { aria: 'Damage dice', ph: '1d8+3' })}${X('attacks', a.id)}` : `<span>${esc(a.n || 'Attack')}</span>${a.b ? rollBtn('1d20' + (/^[+-]/.test(a.b) ? a.b : '+' + a.b), `${nm} ${a.n}`, esc(a.b)) : ''}${a.d ? rollBtn(a.d, `${nm} ${a.n} damage`, esc(a.d)) : ''}`}</div>`).join('') || '<p class="mut">None yet.</p>'}`, btn('openSec', open('att') ? 'Done' : 'Edit', d.id + 'att', 'lk') + btn('addItem', 'Add', d.id + ' attacks', 'lk'))}
  ${sec('spells', 'Spells', `${sp ? `<p>Save DC <b>${8 + c.p + c.m[sp]}</b>, attack ${rollBtn('1d20' + rx(c.p + c.m[sp]), nm + ' spell attack', sgn(c.p + c.m[sp]), 'rl')}</p>` : ''}${slots.map(([l, s]) => `<p class="slot"><span>Level ${l}</span>${Array.from({ length: Math.min(9, s.max) }, (_, i) => `<button class="pip${i < s.max - (s.used || 0) ? ' on' : ''}" data-act="slot" data-x="${d.id} ${l} ${i}" aria-label="Level ${l} slot ${i + 1}, ${i < s.max - (s.used || 0) ? 'available' : 'used'}"></button>`).join('')}</p>`).join('')}<ul class="spl">${[...(d.spells || [])].sort((a, b) => a.lv - b.lv || a.n.localeCompare(b.n)).map(s => `<li>${R.spells.some(y => y.i === s.i) ? `<button class="rl" data-act="rule" data-x="spells ${esc(s.i)}">${esc(s.n)}</button>` : `<span>${esc(s.n)}</span>`}<small>${s.lv ? 'Level ' + s.lv : 'Cantrip'}</small>${X('spells', s.id)}</li>`).join('')}</ul>`, btn('pickSpell', 'Add', d.id, 'lk'))}
  ${sec('conds', 'Conditions', chips(d.conds, 'pcCond', d.id) + `<label class="fld in"><span>Exhaustion</span>${inp(d, 'exh', null, { num: 1, aria: 'Exhaustion level', ph: '0' })}</label>`)}
  ${sec('res', 'Limited uses', (d.res || []).map((r, i) => `<div class="ln">${inp(d, `res.${i}.n`, null, { aria: 'Name', ph: 'Channel Divinity' })}<button data-act="resUse" data-x="${d.id} ${r.id} -1" aria-label="Use one">−</button><b>${(+r.max || 0) - (r.used || 0)}</b>/${inp(d, `res.${i}.max`, null, { num: 1, aria: 'Maximum', ph: '1' })}${X('res', r.id)}</div>`).join('') + `<p>Hit Dice <b>${(+d.level || 1) - (d.hd || 0)}/${+d.level || 1}</b> ${btn('hitDie', `Spend 1d${ca?.[0] || 8}`, d.id)}</p><div class="acts">${btn('rest', 'Short rest', d.id + ' short')}${btn('rest', 'Long rest', d.id + ' long')}</div>`, btn('addItem', 'Add', d.id + ' res', 'lk'))}
  ${sec('inv', 'Inventory', (d.inv || []).map((r, i) => `<div class="ln">${inp(d, `inv.${i}.n`, null, { aria: 'Item', ph: 'Item' })}${inp(d, `inv.${i}.q`, null, { num: 1, aria: 'Quantity', ph: '1' })}${X('inv', r.id)}</div>`).join('') + inp(d, 'gold', 'Coins', { ph: '12 gp, 4 sp', cls: 'in' }), btn('addItem', 'Add', d.id + ' inv', 'lk'))}
  ${sec('features', 'Features', open('features') ? inp(d, 'features', null, { area: 8, aria: 'Features' }) : `<div class="md">${md(d.features) || '<p class="mut">None yet.</p>'}</div>`, btn('openSec', open('features') ? 'Done' : 'Edit', d.id + 'features', 'lk'))}
  ${sec('notes', 'Notes', open('notes') ? inp(d, 'notes', null, { area: 8, aria: 'Notes' }) : `<div class="md">${md(d.notes) || '<p class="mut">None yet. Put [[double brackets]] around a page name to link it.</p>'}</div>`, btn('openSec', open('notes') ? 'Done' : 'Edit', d.id + 'notes', 'lk'))}</div></article>`;
}
const dot = (d, k, n, v) => `<button class="dot v${v}" data-act="prof" data-x="${d.id} ${k} ${esc(n)}" aria-label="${esc(n)} proficiency: ${['none', 'proficient', 'expertise'][v]}"></button>`;
export const chips = (on = [], act, id) => `<div class="chips">${R.conditions.filter(c => c.i !== 'exhaustion').map(c => `<button class="${on.includes(c.n) ? 'on' : ''}" aria-pressed="${on.includes(c.n)}" data-act="${act}" data-x="${id} ${esc(c.n)}">${esc(c.n)}</button>`).join('')}</div>`;

// ---- encounters
export function resolve(c) { // a combatant with its source
  if (c.pc) { const d = S.docs.get(c.pc); return d && !d.deleted ? { ...c, n: d.name || 'Unnamed', hp: d.hp ?? 0, max: d.max ?? 0, ac: d.ac ?? 10, conds: d.conds || [], src: d } : { ...c, n: c.n || 'Gone', src: null }; }
  return c;
}
export const order = e => [...(e.list || [])].sort((a, b) => (b.init ?? -99) - (a.init ?? -99) || (b.im || 0) - (a.im || 0) || a.id.localeCompare(b.id));
export function difficulty(e) {
  const lv = (e.list || []).filter(c => c.pc).map(c => S.docs.get(c.pc)?.level || 1), use = lv.length ? lv : live('pc').filter(p => p.active !== false).map(p => p.level || 1);
  const xp = (e.list || []).filter(c => !c.pc && !c.ally).reduce((a, c) => a + (c.xp || 0), 0), b = budget(use); return { xp, b, n: use.length, word: !use.length ? '' : !xp ? 'No foes yet' : xp > b[2] * 1.05 ? 'Beyond high' : xp > b[1] ? 'High' : xp > b[0] ? 'Moderate' : 'Low' };
}
export function encs() {
  const l = live('enc').sort((a, b) => b.updated - a.updated);
  return `<div class="head"><h1>Encounters</h1>${btn('newEnc', 'New encounter', '', 'go')}</div>${l.length ? `<ul class="rows">${l.map(e => { const f = difficulty(e); return `<li><a href="#d-${e.id}"><b>${esc(titleOf(e))}</b><span>${(e.list || []).filter(c => !c.pc).length} foes${f.xp ? `, ${f.word.toLowerCase()}` : ''}${e.round ? `, round ${e.round}` : ''}</span></a></li>`; }).join('')}</ul>` : '<p class="empty">Pick monsters, see how hard the fight is for your party, then run it from here.</p>'}`;
}
export function enc(e) {
  const f = difficulty(e), l = order(e).map(resolve), run = e.round > 0, scale = Math.max(f.b[2] * 1.3, f.xp, 1);
  return `<article class="enc"><div class="head">${inp(e, 'name', null, { ph: 'Encounter name', aria: 'Encounter name' })}${run ? `<b class="round">Round ${e.round}</b>` : ''}</div>
  ${!st.playerView && f.n && (e.list || []).some(c => !c.pc) ? `<div class="diff"><p><b>${f.word}</b> for ${f.n} characters, ${f.xp.toLocaleString()} XP</p><div class="meter"><i style="width:${100 * f.xp / scale}%"></i>${f.b.map(v => `<span style="left:${100 * v / scale}%"></span>`).join('')}</div><p class="mut">Up to ${f.b[0].toLocaleString()} is low, ${f.b[1].toLocaleString()} moderate, ${f.b[2].toLocaleString()} high.</p></div>` : ''}
  <div class="acts sticky">${run ? btn('turn', 'Next turn', e.id + ' 1', 'go') + btn('turn', 'Back', e.id + ' -1') + btn('endEnc', 'End fight', e.id) : btn('startEnc', 'Roll initiative and start', e.id, 'go')}${btn('pickMon', 'Add monster', e.id)}${btn('addParty', 'Add party', e.id)}${btn('addCustom', 'Add other', e.id)}</div>
  <ol class="fight">${l.map(c => { const dead = c.hp <= 0, cur = run && e.turn === c.id, o = st.open[e.id + c.id], hide = st.playerView && !c.pc; return `<li class="${cur ? 'cur' : ''}${dead ? ' dead' : ''}${c.pc ? ' ispc' : ''}"${cur ? ' aria-current="true"' : ''}><input class="ini" id="i-${c.id}" type="number" inputmode="numeric" data-ini="${e.id} ${c.id}" value="${c.init ?? ''}" placeholder="–" aria-label="Initiative for ${esc(c.n)}"><button class="who" data-act="openC" data-x="${e.id}${c.id}" aria-expanded="${!!o}"><b>${esc(c.n)}</b><small>${hide ? '' : `AC ${c.ac ?? '–'} `}${(c.conds || []).map(esc).join(', ')}</small></button>
    ${hide ? `<span class="hpt">${dead ? 'Down' : c.hp <= c.max / 2 ? 'Bloodied' : 'Unhurt or lightly hurt'}</span>` : `<span class="hpt">${c.hp}/${c.max}<i class="hpb"><i style="width:${pct(c)}%"></i></i></span><form data-form="chp" data-x="${e.id} ${c.id}"><input id="d-${c.id}" name="n" type="number" min="1" inputmode="numeric" aria-label="Amount for ${esc(c.n)}" placeholder="0"><button name="k" value="dmg" class="bad" aria-label="Damage">−</button><button name="k" value="heal" aria-label="Heal">+</button></form>`}
    ${o && !hide ? `<div class="more">${chips(c.conds, 'cCond', e.id + ' ' + c.id)}${c.i ? mon(R.monsters.find(m => m.i === c.i)) : c.src ? `<a href="#d-${c.src.id}">Open ${c.pc ? 'character sheet' : 'page'}</a>` : c.from ? `<a href="#d-${c.from}">Open page</a>` : ''}<div class="acts">${c.pc ? '' : btn('dupC', 'Duplicate', e.id + ' ' + c.id)}${btn('rmC', 'Remove', e.id + ' ' + c.id, 'bad')}</div></div>` : ''}</li>`; }).join('')}</ol>
  ${l.length ? '' : '<p class="empty">Add monsters and your party to begin.</p>'}<div class="acts">${inp(e, 'notes', 'Notes', { area: 3, cls: 'wide' })}${btn('del', 'Delete encounter', e.id, 'bad')}</div></article>`;
}

// ---- rules
export function mon(m) {
  if (!m) return ''; const ln = (t, v) => v ? `<p><b>${t}</b> ${esc(v)}</p>` : '', blk = (t, l) => l ? `<h3>${t}</h3>${l.map(([n, d]) => `<div class="tr"><b>${esc(n)}.</b> ${md(d).replace(/^<p>/, '').replace(/<\/p>$/, '')}</div>`).join('')}` : '';
  return `<div class="stat"><h2>${esc(m.n)}</h2><p class="mut">${esc(`${m.sz} ${m.t}, ${m.al || 'unaligned'}`)}</p><p><b>AC</b> ${m.ac} <b>HP</b> ${m.hp} (${il((m.hd || '').replace(/ /g, ''))}) <b>Speed</b> ${esc(m.sp)}</p>
  <div class="sab">${AB.map((a, i) => { const x = mod(m.ab[i]), s = m.sv?.[a] ?? x; return `<div><span>${ABN[a].slice(0, 3)} ${m.ab[i]}</span>${rollBtn('1d20' + rx(x), `${m.n} ${ABN[a]} check`, sgn(x), 'rl')}${rollBtn('1d20' + rx(s), `${m.n} ${ABN[a]} save`, 'Save ' + sgn(s), 'rl')}</div>`; }).join('')}</div>
  ${ln('Skills', m.sk)}${ln('Vulnerable to', m.dv)}${ln('Resists', m.dr)}${ln('Immune to', [m.di, m.ci].filter(Boolean).join('; '))}${ln('Senses', m.se)}${ln('Languages', m.la)}<p><b>CR</b> ${crText(m.cr)} (${(m.xp || 0).toLocaleString()} XP)</p>${blk('Traits', m.tr)}${blk('Actions', m.a)}${blk('Bonus actions', m.b)}${blk('Reactions', m.r)}${blk('Legendary actions', m.l)}</div>`.replace(/Attack Roll:(<\/i>)? ([+−-]\d+)/g, (_, i, b) => `Attack Roll:${i || ''} ${rollBtn('1d20' + b.replace('−', '-'), m.n + ' attack', b, 'dice')}`);
}
export const spell = s => s ? `<div class="stat"><h2>${esc(s.n)}</h2><p class="mut">${s.lv ? `Level ${s.lv} ${esc(s.sc)}` : esc(s.sc) + ' cantrip'}, ${esc(s.cl.join(', '))}</p><p><b>Casting time</b> ${esc(s.ct)}${s.ri ? ' or ritual' : ''}<br><b>Range</b> ${esc(s.rg)}<br><b>Components</b> ${esc(s.co)}<br><b>Duration</b> ${s.cn ? 'Concentration, ' : ''}${esc(s.du)}</p>${md(s.d)}${s.h ? `<p><b>At higher levels.</b> ${il(s.h)}</p>` : ''}</div>` : '';
export const rule = (tab, x) => !x ? '' : tab === 'monsters' ? mon(x) : tab === 'spells' ? spell(x) : `<div class="stat"><h2>${esc(x.n)}</h2>${x.at ? '<p class="mut">Requires attunement</p>' : ''}${md(x.d)}</div>`;
const TABS = [['monsters', 'Monsters'], ['spells', 'Spells'], ['items', 'Magic items'], ['conditions', 'Conditions']];
export function ruleRows(tab, q, f, act, x = '') {
  q = q.toLowerCase(); let l = R[tab].filter(r => (!q || r.n.toLowerCase().includes(q) || (tab === 'monsters' && r.t.toLowerCase().includes(q)) || (tab === 'spells' && r.cl.some(c => c.toLowerCase() === q))) && (f === '' || String(tab === 'monsters' ? r.cr : tab === 'spells' ? r.lv : r.r) === f));
  const n = l.length; l = l.slice(0, 120); return l.map(r => `<li><button data-act="${act}" data-x="${esc((x ? x + ' ' : tab + ' ') + r.i)}"><b>${esc(r.n)}</b><small>${esc(tab === 'monsters' ? `CR ${crText(r.cr)}, ${r.t}` : tab === 'spells' ? `${r.lv ? 'Level ' + r.lv : 'Cantrip'}, ${r.sc}` : r.r || '')}</small></button></li>`).join('') + (n > 120 ? `<li class="mut">${n - 120} more. Search to narrow the list.</li>` : n ? '' : '<li class="mut">Nothing matches.</li>');
}
export const ruleFilter = (tab, f) => tab === 'conditions' ? '' : `<select id="rf" data-live="rf" aria-label="Filter"><option value="">${tab === 'monsters' ? 'Any CR' : tab === 'spells' ? 'Any level' : 'Any rarity'}</option>${[...new Set(R[tab].map(r => tab === 'monsters' ? r.cr : tab === 'spells' ? r.lv : r.r))].sort((a, b) => a - b || String(a).localeCompare(b)).map(v => `<option value="${esc(v)}"${f === String(v) ? ' selected' : ''}>${esc(tab === 'monsters' ? 'CR ' + crText(v) : tab === 'spells' ? (v ? 'Level ' + v : 'Cantrips') : v)}</option>`).join('')}</select>`;
export function rules() {
  const r = st.rules, cur = R[r.tab].find(x => x.i === r.open);
  return `<div class="head"><h1>Rules</h1></div><div class="tabs">${TABS.map(([k, t]) => `<button data-act="rtab" data-x="${k}" class="${r.tab === k ? 'on' : ''}">${t}</button>`).join('')}</div><div class="tools"><input id="rq" data-live="rq" type="search" placeholder="Search ${TABS.find(t => t[0] === r.tab)[1].toLowerCase()}" aria-label="Search rules" value="${esc(r.q)}">${ruleFilter(r.tab, r.f)}</div><div class="rl2${cur ? ' has' : ''}"><ul id="rrows" class="pick">${ruleRows(r.tab, r.q, r.f, 'openRule')}</ul><div class="pane">${cur ? btn('closeRule', 'Back to list', '', 'only') + rule(r.tab, cur) + (r.tab === 'monsters' ? `<div class="acts">${btn('monToWorld', 'Copy to my world', cur.i)}</div>` : '') : '<p class="mut">Choose one to read it here.</p>'}</div></div><p class="srd">Rules text from the System Reference Document 5.2.1. <a href="#options">Credits</a></p>`;
}

// ---- sessions
export const sessions = () => live('sess').sort((a, b) => String(b.date).localeCompare(String(a.date)) || (b.num || 0) - (a.num || 0));
export function sessList() {
  const l = sessions();
  return `<div class="head"><h1>Sessions</h1>${btn('newSess', 'Start a session', '', 'go')}</div>${l.length ? `<ul class="rows">${l.map(s => `<li><a href="#d-${s.id}"><b>${s.num ? s.num + '. ' : ''}${esc(titleOf(s))}</b><span>${dateText(s.date)}${s.audio?.length ? `, ${clock(audioEnd(s))} recorded` : ''}${s.marks?.length ? `, ${s.marks.length} marked moment${s.marks.length > 1 ? 's' : ''}` : ''}</span></a></li>`).join('')}</ul>` : '<p class="empty">Start a session to take notes, record the table and mark the moments you want to find again.</p>'}`;
}
export function sess(s) {
  const mine = rec.on && rec.sess === s.id, end = audioEnd(s), a = s.audio || [], miss = a.filter(p => !st.here.has(p.blob)), size = a.reduce((n, p) => n + (p.size || 0), 0), ed = st.edit === s.id, marks = [...(s.marks || [])].sort((x, y) => x.t - y.t);
  return `<article class="sess"><div class="head">${ed ? inp(s, 'title', null, { aria: 'Session title', ph: 'Session title' }) : `<div><p class="kind">${s.num ? `Session ${s.num}, ` : ''}${dateText(s.date)}</p><h1>${esc(titleOf(s))}</h1></div>`}${btn(ed ? 'doneEdit' : 'edit', ed ? 'Done' : 'Edit', s.id, 'go')}</div>${conflicts(s)}
  ${ed ? `<div class="grid">${inp(s, 'num', 'Number', { num: 1 })}${inp(s, 'date', 'Date', { type: 'date' })}</div>` : ''}
  <section class="tape"><h2>Recording</h2>${mine ? `<p class="onair"><b>Recording now.</b> ${desk ? 'You can minimize the window or use other programs. Press <kbd>Ctrl Shift M</kbd> from anywhere to mark a moment. The audio is saved every few seconds.' : 'Keep the app open and the screen on for the safest recording. Everything is saved to this device every few seconds.'}</p>` : ''}
  ${end ? `<div class="play">${btn('play', player.sess === s.id && !player.el.paused ? 'Pause' : 'Play', s.id, 'go')}${btn('skip', '−15 s', s.id + ' -15000')}${btn('skip', '+30 s', s.id + ' 30000')}<button data-act="rate" data-x="${s.id}" aria-label="Playback speed">${player.rate}×</button><span><b id="ptime">${clock(player.sess === s.id ? position() : 0)}</b> of ${clock(end)}</span></div><div class="line"><input id="scrub" type="range" min="0" max="${Math.round(end)}" step="1000" value="${player.sess === s.id ? Math.round(position()) : 0}" data-x="${s.id}" aria-label="Position in recording">${marks.map(m => `<i style="left:${100 * m.t / end}%"></i>`).join('')}</div><p class="mut">${bytes(size)}${config() ? config().audio === false ? ', kept on this device only' : '' : ', on this device'}</p>` : mine ? '' : '<p class="mut">Nothing recorded yet.</p>'}
  ${miss.length ? `<p>${miss.length === a.length ? 'This recording is' : `${miss.length} of ${a.length} parts are`} on another device. ${miss.some(p => available(p.blob)) ? btn('fetchAudio', `Download ${bytes(miss.reduce((n, p) => n + p.size, 0))}`, s.id) : 'It will be available to download once that device has synced.'}</p>` : ''}
  <div class="acts">${rec.on ? '' : btn('recStart', end ? 'Record more' : 'Record', s.id, 'rec')}${rec.on ? '' : btn('recOpts', 'Microphone', s.id)}${btn('attach', 'Add an audio file', s.id)}${end && !mine ? btn('saveAudio', 'Save audio to files', s.id) + btn('delAudio', st.open['da' + s.id] ? 'Delete the recording for good' : 'Delete recording', s.id, 'bad') : ''}</div>
  ${marks.length || mine ? `<h3>Marked moments</h3><ul class="marks">${marks.map(m => `<li><button class="rl" data-act="goMark" data-x="${s.id} ${m.id}">${clock(m.t)}</button><input id="m-${m.id}" data-mark="${s.id} ${m.id}" value="${esc(m.n || '')}" placeholder="What happened?" aria-label="Moment at ${clock(m.t)}"><button class="x" data-act="rmMark" data-x="${s.id} ${m.id}" aria-label="Remove">×</button></li>`).join('') || '<li class="mut">Tap Mark moment when something worth finding again happens.</li>'}</ul>` : ''}</section>
  ${transcript(s)}<section><h2>Notes</h2>${ed || mine ? `<div class="ta">${inp(s, 'notes', null, { area: 12, aria: 'Session notes', ph: 'Type [[ to link to a page.' })}<div id="ac" hidden></div></div>` : `<div class="md">${md(s.notes) || '<p class="mut">No notes yet.</p>'}</div>`}</section>${ed ? `<div class="acts">${btn('del', 'Delete session', s.id, 'bad')}</div>` : ''}</article>`;
}

export const heard = () => job.getting ? `Downloading the speech model, ${bytes(job.getting.got || 1000)} of ${bytes(job.total)}` : job.paused ? 'Transcription waits until recording stops' : `Transcribing, ${Math.floor(job.done * 100)}% done`;
export const heardBar = () => 100 * (job.getting ? job.getting.got / job.total : job.done);
export function scriptRows(id, q = st.tq) {
  const f = q.trim().toLowerCase(), all = lines(id), l = f ? all.filter(x => x[1].toLowerCase().includes(f)) : all, marks = f ? [] : [...(S.docs.get(id).marks || [])].sort((a, b) => a.t - b.t); let m = 0;
  const hit = t => { if (!f) return esc(t); let o = '', i = 0; const k = t.toLowerCase(); for (let j; (j = k.indexOf(f, i)) >= 0; i = j + f.length) o += esc(t.slice(i, j)) + `<mark>${esc(t.slice(j, j + f.length))}</mark>`; return o + esc(t.slice(i)); };
  return l.map(([t, x, on]) => { let pre = ''; while (on && marks[m] && marks[m].t <= t) { pre += `<li class="mk">${esc(marks[m].n || 'Marked moment')}</li>`; m++; } return `${pre}<li data-t="${on ? t : ''}">${on ? `<button class="rl" data-act="hearAt" data-x="${id} ${t}">${clock(t)}</button>` : `<span class="rl">${clock(t)}</span>`}<p>${hit(x)}</p></li>`; }).join('') || `<li class="mut">${f ? 'Nothing said matches that.' : 'No speech was found in this recording.'}</li>`;
}
function transcript(s) {
  const d = script(s.id), a = s.audio || [], left = unheard(s), here = left.filter(p => st.here.has(p.blob)), on = job.sess === s.id || (job.getting && st.local.hearNext === s.id), other = !on && (job.sess || job.getting), live = rec.on && rec.sess === s.id;
  if (!d && (!a.length || live)) return '';
  const go = on ? `<div class="hear"><p id="heard" role="status">${heard()}</p><div class="meter"><i id="heardb" style="width:${heardBar()}%"></i></div>${btn('hearStop', 'Stop')}</div>`
    : !left.length || live ? '' : !desk ? `<p class="mut">${d ? 'Part of this recording has no transcript yet. ' : ''}Transcripts are made in the Windows app and appear here after syncing.</p>` : !here.length ? '<p class="mut">Download the recording to this computer to transcribe it.</p>'
    : `<p>${d ? 'Part of this recording has no transcript yet.' : 'Turn this recording into text you can read, search and play from any line. It runs on this computer, so the audio stays private.'}${job.ready ? '' : ` The first time, it downloads an English speech model (${bytes(job.total)}). After that it works offline.`}</p>${other ? '<p class="mut">Another recording is being transcribed.</p>' : btn('hear', job.ready ? 'Transcribe' : 'Download and transcribe', s.id, 'go')}`;
  return `<section class="script"><h2>Transcript</h2>${go}${d ? `<div class="tools"><input id="tq" type="search" data-live="tq" data-x="${s.id}" value="${esc(st.tq)}" placeholder="Search what was said" aria-label="Search the transcript" autocomplete="off"></div><ol id="script" tabindex="0" aria-label="Transcript">${scriptRows(s.id)}</ol><div class="acts">${btn('fixName', 'Correct a name', s.id)}${btn('copyScript', 'Copy', s.id)}${btn('saveScript', 'Save as text', s.id)}${btn('delScript', 'Delete transcript', s.id, 'bad')}</div>` : ''}</section>`;
}

// ---- maps
export const maps = () => { const l = visible(live('map')).sort(byTitle); return `<div class="head"><h1>Maps</h1>${btn('newMap', 'Add a map', '', 'go')}</div>${l.length ? `<div class="mgrid">${l.map(m => `<a href="#d-${m.id}">${picture(m.img, '', '')}<b>${esc(titleOf(m))}</b><small>${(m.pins || []).length} pins</small></a>`).join('')}</div>` : '<p class="empty">Add a map image, then pin your places, people and even other maps to it.</p>'}`; };
export function map(m) {
  const z = st.local['z' + m.id] || 100, add = st.local.pin === m.id;
  return `<article class="mapv"><div class="head">${inp(m, 'title', null, { aria: 'Map name', ph: 'Map name' })}<div class="acts">${btn('zoom', '−', m.id + ' -50')}${btn('zoom', '+', m.id + ' 50')}${st.playerView ? '' : btn('pinMode', add ? 'Tap the map' : 'Add a pin', m.id, add ? 'on' : 'go')}${btn('toggleGm', m.gm ? 'Hidden from players' : 'Hide from players', m.id, m.gm ? 'on' : '')}${btn('del', 'Delete map', m.id, 'bad')}</div></div>
  <div class="mscroll" id="mscroll"><div class="msheet${add ? ' adding' : ''}" data-map="${m.id}" style="width:${z}%">${picture(m.img, '', titleOf(m)) }${(m.pins || []).map(p => { const d = S.docs.get(p.to); if (st.playerView && (!d || d.gm)) return ''; return `<button class="pin t-${esc(d?.type || d?.kind || 'x')}" style="left:${+p.x}%;top:${+p.y}%" data-act="pin" data-x="${m.id} ${p.id}"><span>${esc(d && !d.deleted ? titleOf(d) : p.n || 'Pin')}</span></button>`; }).join('')}</div></div></article>`;
}

// ---- options
export function options() {
  const c = config(), l = S.list('camp').sort(byTitle), u = st.usage;
  return `<div class="opts"><div class="head"><h1>Sync, backup and campaigns</h1></div>
  ${st.install ? `<section class="inst"><h2>Install the app</h2><p>It gets its own icon and window, and opens with no connection.</p>${btn('install', 'Install', '', 'go')}</section>` : ''}
  <section><h2>Sync between devices</h2>${c ? `<p><b>${esc(c.repo)}</b>. ${{ ok: sync.at ? 'Last synced ' + new Date(sync.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) + '.' : 'Connected.', syncing: 'Syncing now.', offline: 'Offline. Changes are kept here and sent when you are back online.', error: esc(sync.msg) }[sync.state] || ''}</p><label class="chk"><input type="checkbox" id="saud" data-opt="audio"${c.audio !== false ? ' checked' : ''}> Send recordings too, about ${bytes(14.4e6)} an hour</label><div class="acts">${btn('syncNow', 'Sync now', '', 'go')}${btn('unsync', 'Disconnect this device')}</div>`
    : `<p>Your devices share one private GitHub repository. Do this once on each device:</p><ol><li><a href="https://github.com/settings/personal-access-tokens/new?name=Campaign+Manager&description=Lets+Campaign+Manager+sync+your+campaign&contents=write" target="_blank" rel="noopener">Create a GitHub token</a>. Under Repository access, pick <b>Only select repositories</b> and choose your data repository. Contents should say <b>Read and write</b>.</li><li>Copy the token and paste it here. It stays on this device.</li></ol><form data-form="connect" class="grid"><label class="fld"><span>Data repository</span><input id="srepo" name="repo" required value="${/^([\w-]+)\.github\.io$/.test(location.hostname) ? esc(location.hostname.split('.')[0]) + '/campaign-data' : ''}" placeholder="yourname/campaign-data" autocapitalize="none" autocomplete="off"></label><label class="fld"><span>Token</span><input id="stok" name="token" type="password" required autocomplete="off" placeholder="github_pat_…"></label><label class="fld"><span>This device’s name</span><input id="sdev" name="device" placeholder="Tablet"></label><button class="go">Connect</button></form><p id="cerr" class="err" role="alert"></p>`}</section>
  <section><h2>Campaigns</h2><ul class="rows">${l.map(x => `<li class="cr"><a href="#home" data-act="pickCamp" data-x="${x.id}"><b>${esc(x.name)}</b><span>${x.id === st.camp ? 'Open now' : S.list('entry', x.id).length + ' pages'}</span></a>${btn('del', st.open['dc' + x.id] ? 'Delete everything in it' : 'Delete', x.id, 'bad')}</li>`).join('')}</ul>${S.docs.get(st.camp) ? inp(S.docs.get(st.camp), 'name', 'Name of the open campaign') : ''}<form data-form="newCamp" class="inline"><input id="ncamp" name="name" required maxlength="80" placeholder="New campaign name" aria-label="New campaign name" autocomplete="off"><button>Add</button></form></section>
  <section><h2>Backup</h2><p>A backup is a zip with your pages as Markdown files that Obsidian can open, plus pictures, recordings and everything needed to restore it here.${desk ? ' A backup without recordings is also saved each day to Documents, Campaign Manager, Backups, and the last 14 are kept.' : ''}</p><div class="acts">${btn('backup', 'Save a backup', 'all', 'go')}${btn('backup', 'Without recordings', 'small')}${btn('restore', 'Open a backup')}${desk ? btn('showBackups', 'Show automatic backups') : ''}${st.camp ? btn('importMd', 'Import Markdown notes') : ''}</div></section>
  <section><h2>Storage on this device</h2><p>${u ? `${bytes(u.usage || 1000)} used${u.quota && !desk ? ` of about ${bytes(u.quota)} the browser allows` : ''}. ${desk ? '' : u.kept ? 'The browser has agreed to keep it.' : 'The browser may clear it if space runs very low. Installing the app or connecting sync protects against that.'}` : ''}</p></section>
  ${desk && job.ready ? `<section><h2>Transcription</h2><p>The speech model is on this computer and takes ${bytes(job.total)}. Without it your transcripts stay, but new recordings cannot be transcribed until it is downloaded again.</p><div class="acts">${btn('dropModel', 'Remove the speech model', '', 'bad')}</div></section>` : ''}
  <section><h2>Credits</h2><p>Transcription uses NVIDIA’s <a href="https://huggingface.co/nvidia/parakeet-tdt-0.6b-v2" target="_blank" rel="noopener">Parakeet TDT 0.6B v2</a> model (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, converted for sherpa-onnx), <a href="https://github.com/k2-fsa/sherpa-onnx" target="_blank" rel="noopener">sherpa-onnx</a> (Apache 2.0) and <a href="https://github.com/snakers4/silero-vad" target="_blank" rel="noopener">Silero VAD</a> (MIT).</p><p>This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at <a href="https://www.dndbeyond.com/srd" target="_blank" rel="noopener">dndbeyond.com/srd</a>. The SRD 5.2.1 is licensed under the <a href="https://creativecommons.org/licenses/by/4.0/legalcode" target="_blank" rel="noopener">Creative Commons Attribution 4.0 International License</a>. The text was reformatted for this app from the <a href="https://github.com/5e-bits/5e-database" target="_blank" rel="noopener">5e-database</a> project (MIT License). Not affiliated with or endorsed by Wizards of the Coast.</p></section></div>`;
}
