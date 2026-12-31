// Builds the players' website out of the pages marked for them. Everything here starts from nothing and adds only what
// is known to be shared, so a page, field or link that nobody marked cannot get in by being forgotten.
import { esc, render, inline, plain, strip, links } from './md.js';
import { TYPES, PLURAL } from './rules.js';
import { lexicon, mentions } from './mentions.js';
import * as Far from './measure.js';
import { ready, rank, place, dayText, yearly } from './calendar.js';
import { page as almanac } from './almanac.js';
import { clock, open } from './lines.js';

export const MARK = '.campaign-site'; // names the campaign a website repository belongs to
const NOTES = { // off until turned on: written for the GM, or added in 1.30, when a page shared before could already hold a fact of that name that players did not see
  npc: ['Wants', 'Voice and manner', 'Titles', 'Age', 'Alive or dead', 'Family', 'Deity', 'Languages'], place: ['Government', 'Peoples', 'Religion', 'Trade'], faction: ['Kind', 'Symbol', 'Founded', 'Members', 'Deity'],
  item: ['Attunement', 'Value', 'Creator'], creature: ['AC', 'HP', 'Initiative bonus', 'CR', 'Size', 'Creature type', 'Alignment', 'Languages'], event: ['Kind', 'Part of', 'Cause', 'Outcome'] };
export function address(repo) { const [o, n] = repo.toLowerCase().split('/'); return `https://${o}.github.io/${n === o + '.github.io' ? '' : repo.split('/')[1] + '/'}`; }
export const titleOf = d => (d.title || d.name || '').trim() || 'Untitled';
export const isShared = d => !!d && !d.deleted && !d.gm && d.share === true && ['entry', 'map'].includes(d.kind);
const OWN = /^\s*climate\s*$/i; // the climate and the weather made from it are the GM's. No setting lets them out
export const fieldsOf = d => { const own = (TYPES[d.type] || TYPES.note)[1]; return [...new Set([...own, ...Object.keys(d.fields || {})])].filter(k => !OWN.test(k) && String(d.fields?.[k] ?? '').trim()); };
export const shows = (d, k) => d.show?.[k] ?? ((TYPES[d.type] || TYPES.note)[1].includes(k) && !(NOTES[d.type] || []).includes(k));
const seen = d => d.kind === 'map' ? [] : fieldsOf(d).filter(k => shows(d, k)).map(k => [k, String(d.fields[k])]);
const textOf = d => ['map', 'script'].includes(d.kind) ? '' : strip(d.body), said = d => plain([titleOf(d), ...seen(d).map(x => x[1]), textOf(d), d.alt || ''].join('\n'), true);
const kindOf = d => d.kind === 'script' ? 'Session' : d.kind === 'map' ? 'Map' : (TYPES[d.type] || TYPES.note)[0], byTitle = (a, b) => titleOf(a).localeCompare(titleOf(b));
const pic = (d, up = '../', cls = '') => d.img?.blob ? `<img${cls} src="${up}media/${d.img.blob}.webp" alt="${esc(d.alt || (d.kind === 'map' ? 'Map: ' : 'Picture of ') + titleOf(d))}">` : '';

// Lists in the side bar that come from facts on other pages. `value` gives a page's fact as the reader may see it. With `strict`, a name written
// without a link counts only when it is the page's title, so a list never tells players whose other name it is
const ROLLS = { place: [['Lives here', 'npc', 'Home'], ['Places here', 'place', 'Region'], ['Factions here', 'faction', 'Headquarters']], faction: [['Known members', 'npc', 'Faction']] };
export function rolls(d, pages, value, find, strict) {
  const names = v => { const l = links(v), t = v.trim(); return l.length ? l.some(x => find(x) === d) : !!t && find(t) === d && (!strict || titleOf(d).toLowerCase() === t.toLowerCase()); };
  return d.kind !== 'entry' ? [] : (ROLLS[d.type] || []).map(([n, t, k]) => [n, pages.filter(x => x !== d && x.kind === 'entry' && x.type === t && names(value(x, k))).sort(byTitle)]).filter(x => x[1].length);
}

// A session's transcript as players get it: its title, number, date and the lines left open. Nothing else of the session is read here
export function tale(d, s, all = false) {
  const [y, m, n] = String(s.date || '').split('-').map(Number), day = n ? `${n} ${'January February March April May June July August September October November December'.split(' ')[m - 1]} ${y}` : '';
  return { id: d.id, kind: 'script', sess: s.id, title: titleOf(s), date: s.date || '', num: +s.num || 0, when: [s.num ? `Session ${s.num}` : '', day].filter(Boolean).join(', ') || 'Session', rows: open(d, s, all) };
}
export function tales(docs) { // newest first
  const by = new Map(docs.map(d => [d.id, d])), ok = s => s?.kind === 'sess' && !s.deleted;
  return docs.filter(d => d.kind === 'script' && !d.deleted && d.share === true && ok(by.get(d.sess))).map(d => tale(d, by.get(d.sess))).filter(t => t.rows.length).sort((a, b) => b.date.localeCompare(a.date) || b.num - a.num || a.id.localeCompare(b.id));
}

// The shared calendar holds how the year is made up, the moons and today. An event is on it only if its own page is shared, and only with the
// parts of its date that players can see. What is sent is worked out anew from those, so words nobody marked cannot ride along
export const calShared = camp => camp?.site?.cal === true && !!ready(camp.cal);
export function onCal(c, d) { // an event as { id, title, fields }, or null when players cannot tell its day
  if (d.type !== 'event' || d.kind !== 'entry') return null; const p = place(c, { fields: Object.fromEntries(seen(d).map(([k, v]) => [k, plain(v, true)])) }); if (!p) return null;
  return { id: d.id, title: titleOf(d), fields: { Date: dayText(c, [0, p.m, p.d]), Year: p.y === null ? '' : String(p.y), Lasts: String(p.len), Repeats: p.rep ? 'Every year' : '' } };
}
const bare = c => ({ era: c.era, months: c.months, week: c.week, restart: c.restart, first: c.first, seasons: c.seasons.map(({ id, n, m, d, tone }) => ({ id, n, m, d, tone })), moons: c.moons, now: c.now }); // without the weather each season is like

// What one page says to players, without links: shown in the app before a page is shared
export const preview = d => { const o = { player: true, dice: false, link: (t, a) => `<b>${esc(a || t)}</b>` }; return { fields: seen(d).map(([k, v]) => [k, inline(v, o)]), body: render(textOf(d), o) }; };

// How far a page is from the shared places pinned beside it, map by map. `pages` holds shared pages only, so nothing else is ever counted
export function apart(d, pages) {
  const place = id => pages.some(x => x.id === id && (x.kind === 'map' || x.type === 'place'));
  return pages.filter(m => m.kind === 'map' && m.img).map(m => [m, Far.from(d.id, m, place)]).filter(x => x[1].length);
}

// Things worth a second look: [{ name, why, id }], with an id where the name belongs to a page players do not have. `docs` is everything in the campaign
export function notice(d, docs) {
  const on = docs.filter(x => isShared(x) || x.id === d.id), have = new Set(on.map(x => titleOf(x).toLowerCase()));
  const off = docs.filter(x => ['entry', 'map'].includes(x.kind) && !x.deleted && !on.includes(x) && !have.has(titleOf(x).toLowerCase())), out = new Map();
  const look = [...off.map(x => ({ id: x.id, title: x.title || x.name || '', alias: x.alias || '', person: x.type === 'npc', common: ['creature', 'item'].includes(x.type), hid: true })), ...on.flatMap(x => (x.alias || '').split(',').map(a => a.trim()).filter(Boolean).map((a, i) => ({ id: x.id + ' ' + i, title: a, alias: '', of: titleOf(x) })))].filter(x => x.title.trim());
  const by = new Map(look.map(x => [x.id, x])), text = said(d);
  for (const [a, b, id] of mentions(text, lexicon(look))) { const p = by.get(id), name = text.slice(a, b); if (!out.has(name.toLowerCase())) out.set(name.toLowerCase(), { name, ...(p.hid && { id }), why: p.hid ? (p.title.trim().toLowerCase() === name.toLowerCase() ? 'is not shared' : `is “${p.title.trim()}”, which is not shared`) : `is another name for “${p.of}”` }); }
  return [...out.values()];
}
export const broken = d => [titleOf(d), ...seen(d).map(x => x[1]), textOf(d), d.alt || ''].some(s => s.includes(':::')); // a GM only marker that was not understood

// Headings follow the page title in order, whatever size was chosen, so screen readers can use them as an outline
function outline(html) {
  const used = [...new Set([...html.matchAll(/<h([2-6])>/g)].map(m => m[1]))].sort(); let was = 1;
  return html.replace(/<h([2-6])>(.*?)<\/h\1>/g, (_, n, t) => { was = Math.min(used.indexOf(n) + 2, was + 1); return `<h${was}>${t}</h${was}>`; });
}

const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'";
function shell(site, title, body, up, here = '') {
  const nav = [['index.html', 'Encyclopedia'], ...(site.time ? [['timeline.html', 'Timeline']] : []), ...(site.cal ? [['calendar.html', 'Calendar']] : [])].map(([u, t]) => `<a href="${up}${u}"${here === u ? ' aria-current="page"' : ''}>${t}</a>`).join('');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title === site.title ? title : `${title} – ${site.title}`)}</title>
<meta name="robots" content="noindex,nofollow,noarchive">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<link rel="icon" href="${up}icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${up}site.css">
<script src="${up}site.js"></script>
</head>
<body>
<a class="skip" href="#main">Skip to the page</a>
<header><a class="name" href="${up}index.html">${esc(site.title)}</a><nav aria-label="Website">${nav}</nav>${here === 'index.html' ? '' : `<form role="search" action="${up}index.html"><label class="sr" for="q">Search the encyclopedia</label><input id="q" name="q" type="search" placeholder="Search" autocomplete="off"><button>Search</button></form>`}</header>
<main id="main" tabindex="-1">
${body}
</main>
</body>
</html>
`;
}

// docs: every document of one campaign. Returns the site's text files, the pictures it needs and anything stopping it.
export function build(docs, camp) {
  const pages = docs.filter(isShared).sort(byTitle), talk = tales(docs), stop = pages.filter(broken), at = new Map(), files = new Map(), media = new Map();
  for (const d of [...pages].reverse()) for (const a of (d.alias || '').split(',')) if (a.trim()) at.set(a.trim().toLowerCase(), d); for (const d of [...pages].reverse()) at.set(titleOf(d).toLowerCase(), d);
  const link = (t, a) => { const d = at.get(t.toLowerCase()); return d ? `<a href="${d.id}.html">${esc(a || t)}</a>` : esc(a || t); }, o = { player: true, dice: false, link };
  const events = pages.filter(d => d.type === 'event' && d.kind === 'entry'), site = { title: (camp.site?.title || camp.name || '').trim() || 'Encyclopedia', time: events.length > 0, cal: calShared(camp) };
  const cal = ready(camp.cal), dated = site.cal ? events.map(d => onCal(cal, d)).filter(Boolean) : [];
  const out = new Map(pages.map(d => [d, new Set([textOf(d), ...seen(d).map(x => x[1])].flatMap(links).map(t => at.get(t.toLowerCase())).filter(Boolean))]));
  const pins = d => (d.kind === 'map' ? d.pins || [] : []).map(p => ({ x: +p.x || 0, y: +p.y || 0, d: pages.find(x => x.id === p.to) })).filter(p => p.d);
  // Names said at the table link to shared pages by title or first name. Every page takes part, so a name that belongs to an unshared one stays plain, and other names never count, so a link cannot give away who somebody really is
  const off = new Set((camp.unlinked || []).map(x => x.id)), lex = talk.length ? lexicon(docs.filter(d => ['entry', 'pc', 'map'].includes(d.kind) && !d.deleted && !off.has(d.id) && (d.title || d.name || '').trim()).map(d => ({ id: d.id, title: titleOf(d), alias: '', person: d.kind === 'pc' || d.type === 'npc', common: ['creature', 'item'].includes(d.type) }))) : null, open = new Map(pages.map(d => [d.id, d]));
  for (const t of talk) {
    const met = new Set(), seen = new Set(), rows = t.rows.map(([ms, x]) => { let h = '', i = 0; for (const [a, b, p] of mentions(x, lex)) if (open.has(p)) { met.add(open.get(p)); h += `${esc(x.slice(i, a))}<a href="${p}.html">${esc(x.slice(a, b))}</a>`; i = b; } const id = `t${Math.round(ms)}`, first = !seen.has(id); seen.add(id); return `<li${first ? ` id="${id}"` : ''}><a class="at" href="#${id}">${clock(ms)}</a><p>${h + esc(x.slice(i))}</p></li>`; });
    out.set(t, met); files.set(`p/${t.id}.html`, shell(site, t.title, `<article><div class="title"><p class="kind">${esc(t.when)}</p><h1>${esc(t.title)}</h1></div>
<p class="mut">Written down by a computer from the recording, so some words will be wrong.</p>
<ol class="talk">
${rows.join('\n')}
</ol></article>`, '../'));
  }
  for (const d of pages) {
    if (d.img?.blob) media.set(d.img.blob, { ref: d.img, max: d.kind === 'map' ? 3200 : 1400, page: d });
    const back = [...pages, ...talk].filter(x => x !== d && (out.get(x).has(d) || pins(x).some(p => p.d === d))), ps = pins(d), f = seen(d), body = d.kind === 'map' ? '' : outline(render(textOf(d), o));
    const lists = rolls(d, pages, (x, k) => seen(x).find(y => y[0] === k)?.[1] || '', t => at.get(t.toLowerCase()), true).map(([n, l]) => { const r = l.map(x => `<li><a href="${x.id}.html">${esc(titleOf(x))}</a></li>`), c = r.length > 6 ? 5 : 6; return `<div><dt>${n}</dt><dd><ul>${r.slice(0, c).join('')}</ul>${r.length > c ? `<details><summary>Show ${r.length - c} more</summary><ul>${r.slice(c).join('')}</ul></details>` : ''}</dd></div>`; }).join('');
    const side = f.length || lists || (d.img && d.kind === 'entry') ? `<aside class="info" aria-label="At a glance">${pic(d)}${f.length || lists ? `<dl>${f.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${inline(v, o)}</dd></div>`).join('')}${lists}</dl>` : ''}</aside>` : '';
    const row = x => `<li><a href="${x.to}.html">${esc(titleOf(pages.find(p => p.id === x.to)))}</a> <span>${esc(Far.say(x.n, x.unit, 'en'))}</span></li>`; // always 'en', so that every device writes the same page
    const near = apart(d, pages).map(([m, l]) => { const r = l.map(x => row({ ...x, unit: m.scale[1] })), n = r.length > 9 ? 8 : 9; return `<p class="mut">In a straight line on <a href="${m.id}.html">${esc(titleOf(m))}</a></p><ul class="list">${r.slice(0, n).join('')}</ul>${r.length > n ? `<details><summary>Show ${r.length - n} more</summary><ul class="list">${r.slice(n).join('')}</ul></details>` : ''}`; }).join('');
    const map = d.kind === 'map' && d.img ? `<div class="map"${Far.ok(d.scale) ? ` data-wide="${+d.scale[0]}" data-unit="${esc(d.scale[1])}" data-tall="${+d.scale[2]}"` : ''} tabindex="0" role="region" aria-label="${esc(titleOf(d))}, scrolls"><div class="sheet">${pic(d)}${ps.map(p => `<a class="pin" style="left:${p.x}%;top:${p.y}%" href="${p.d.id}.html">${esc(titleOf(p.d))}</a>`).join('')}</div></div><p><a href="../media/${d.img.blob}.webp">Open the map picture on its own</a></p>` : '';
    const on = dated.find(x => x.id === d.id), p = on && place(cal, on), when = p ? `<p><a href="../calendar.html#${[p.rep ? Math.max(cal.now[0], p.y ?? cal.now[0]) : p.y, encodeURIComponent(p.m), p.d].join('/')}">Show on the calendar</a></p>` : '';
    files.set(`p/${d.id}.html`, shell(site, titleOf(d), `<article class="${side ? 'with' : ''}">
<div class="title"><p class="kind">${kindOf(d)}</p><h1>${esc(titleOf(d))}</h1></div>
${side}<div class="text">${when}${map}${body || (d.kind === 'map' || side ? '' : '<p class="mut">Nothing more is known yet.</p>')}${ps.length ? `<h2>On this map</h2><ul class="list">${[...new Set(ps.map(p => p.d))].sort(byTitle).map(x => `<li><a href="${x.id}.html">${esc(titleOf(x))}</a></li>`).join('')}</ul>` : ''}${near ? `<section class="far"><h2>Distances</h2>${near}</section>` : ''}</div>
${back.length ? `<details class="back"><summary>Mentioned in <small>${back.length}</small></summary><ul class="list">${back.map(x => `<li><a href="${x.id}.html">${esc(titleOf(x))}</a> <span class="mut">${kindOf(x)}</span></li>`).join('')}</ul></details>` : ''}
</article>`, '../'));
  }
  const groups = [...Object.keys(TYPES).map(t => [PLURAL[t], pages.filter(d => d.kind === 'entry' && (TYPES[d.type] ? d.type : 'note') === t)]), ['Maps', pages.filter(d => d.kind === 'map')]].filter(g => g[1].length), intro = strip(camp.site?.intro || '');
  const told = l => `<ul class="list">${l.map(t => `<li><a href="p/${t.id}.html">${esc(t.title)}</a> <span class="mut">${esc(t.when)}</span></li>`).join('')}</ul>`;
  files.set('index.html', shell(site, site.title, `<div class="hero"><div class="room"><h1>${esc(site.title)}</h1>${intro ? render(intro, { ...o, link: (t, a) => { const d = at.get(t.toLowerCase()); return d ? `<a href="p/${d.id}.html">${esc(a || t)}</a>` : esc(a || t); } }) : ''}<form role="search" id="find"><label for="q">Search the encyclopedia</label><div><input id="q" name="q" type="search" autocomplete="off"><button>Search</button></div></form></div></div>
<p id="count" role="status"></p><ul id="hits" class="list" hidden></ul>
<p id="more" hidden></p>
<div id="all">${talk.length ? `<section id="sessions"><h2>Sessions <small>${talk.length}</small></h2>${told(talk.slice(0, 5))}${talk.length > 5 ? `<details><summary>Show ${talk.length - 5} more</summary>${told(talk.slice(5))}</details>` : ''}</section>\n` : ''}${groups.map(([t, l]) => `<section><h2>${t} <small>${l.length}</small></h2><ul class="list">${l.map(d => `<li><a href="p/${d.id}.html">${esc(titleOf(d))}</a></li>`).join('')}</ul></section>`).join('\n') || (talk.length ? '' : '<p>There is nothing here yet. Come back after the next session.</p>')}</div>`, '', 'index.html'));
  const year = d => { const m = seen(d).find(x => x[0] === 'Year')?.[1].match(/-?\d+(\.\d+)?/); return m ? +m[0] : Infinity; }, val = (d, k) => plain(seen(d).find(x => x[0] === k)?.[1] || '', true);
  const nth = d => shows(d, 'Date') ? rank(cal, d) : 1e9; // the calendar only puts dates within a year in order
  if (events.length) files.set('timeline.html', shell(site, 'Timeline', `<h1>Timeline</h1><ol class="time">${events.sort((a, b) => (year(a) === year(b) ? nth(a) - nth(b) : year(a) - year(b)) || byTitle(a, b)).map(d => { const t = plain(textOf(d), true).trim(); return `<li><b>${esc(val(d, 'Year') || 'Undated')}</b><div><a href="p/${d.id}.html">${esc(titleOf(d))}</a>${val(d, 'Date') ? ` <span class="mut">${esc(val(d, 'Date'))}</span>` : ''}${t ? `<p>${esc(t.length > 200 ? t.slice(0, 200).replace(/\s+\S*$/, '') + '…' : t)}</p>` : ''}</div></li>`; }).join('')}</ol>`, '', 'timeline.html'));
  if (site.cal) files.set('calendar.html', shell(site, 'Calendar', `<div id="almanac" data-cal="${esc(JSON.stringify({ cal: bare(cal), events: dated }))}">${almanac(cal, dated, cal.now, false)}</div>`, '', 'calendar.html'));
  files.set('404.html', `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Page not found</title><style>body{background:#0b2029;color:#e6f1f5;font:20px/1.5 system-ui,sans-serif;padding:12vh 24px;max-width:36em;margin:auto}</style></head><body><h1>Page not found</h1><p>This page is not in the encyclopedia, or it has been taken out.</p></body></html>\n`);
  files.set('search.json', JSON.stringify([...pages.map(d => ({ u: `p/${d.id}.html`, t: titleOf(d), k: kindOf(d), x: plain([...seen(d).map(x => x[1] + '.'), textOf(d)].join('\n'), true).replace(/\s+/g, ' ').trim() })), ...talk.map(t => ({ u: `p/${t.id}.html`, t: t.title, k: 'Session', x: t.when }))]));
  files.set('.nojekyll', ''); files.set(MARK, camp.id + '\n');
  return { pages: [...pages, ...talk], files, media, stop, title: site.title };
}
