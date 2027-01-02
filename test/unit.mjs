import assert from 'node:assert/strict'; import test from 'node:test';
import { merge, lines, spot as place } from '../js/merge.js'; import { render, links, inline, plain, strip } from '../js/md.js'; import { address, build, notice } from '../js/public.js'; import { GONE, HID, listed, mark, open, unmark, waits } from '../js/lines.js'; import { roll } from '../js/dice.js'; import { scaleFrom, length, say, from } from '../js/measure.js'; import * as Cal from '../js/calendar.js'; import { CLIMATES, climateOf, weather } from '../js/weather.js'; import { zip, unzip } from '../js/zip.js';
import { months } from '../js/glance.js'; import * as Mix from '../js/combine.js'; import { tree } from '../js/tree.js'; import { settle, within } from '../js/web.js';
const b = { id: 'a', kind: 'entry', title: 'T', body: 'base', updated: 1, l: [{ id: 'x', v: 1 }, { id: 'y', v: 1 }], o: { p: 1, q: 1 } };
import { steps, question, linked, textOf } from '../js/ask.js';
import * as Up from '../js/rollup.js';
import { TYPES } from '../js/rules.js';
import * as Tab from '../js/tables.js';
test('merge keeps edits to different fields and items', () => {
  const r = merge(b, { ...b, title: 'M', updated: 2, l: [{ id: 'x', v: 2 }, { id: 'y', v: 1 }, { id: 'm' }], o: { p: 2, q: 1 } }, { ...b, body: 'theirs', updated: 3, l: [{ id: 'x', v: 1 }, { id: 't' }], o: { p: 1, q: 3 } });
  assert.equal(r.title, 'M'); assert.equal(r.body, 'theirs'); assert.deepEqual(r.o, { p: 2, q: 3 });
  assert.deepEqual(new Set(r.l.map(x => x.id)), new Set(['x', 'm', 't'])); assert.equal(r.l.find(x => x.id === 'x').v, 2); assert.equal(r.conflicts, undefined);
});
test('merge: same text edited twice keeps the loser', () => {
  const long = 'x'.repeat(50), r = merge(b, { ...b, body: long, updated: 2 }, { ...b, body: 'new', updated: 3 });
  assert.equal(r.body, 'new'); assert.equal(r.conflicts[0].text, long);
});
test('merge: an edit beats a delete, an untouched copy does not', () => {
  const gone = { id: 'a', kind: 'entry', deleted: true, updated: 5 };
  assert.equal(merge(b, { ...b, title: 'E', updated: 2 }, gone).title, 'E'); assert.equal(merge(b, b, gone).deleted, true); assert.equal(merge(b, gone, b).deleted, true);
});
test('merge with no shared history keeps both recordings', () => {
  const r = merge(null, { id: 's', audio: [{ id: 'p' }], updated: 1 }, { id: 's', audio: [{ id: 'q' }], updated: 2 }); assert.equal(r.audio.length, 2);
});
test('GM only blocks stay hidden however they are written', () => {
  for (const s of [':::secret\nHID\n:::', ' :::secret\nHID\n :::', '- a\n  :::secret\n  HID\n  :::\n- b', '- :::secret\nHID\n:::', '> ::: Secret\n> HID\n> :::', ':::secret\nHID', ':::secret\na\n:::secret\nb\n:::\nHID\n:::', 'x\r\n:::secret\r\nHID\r\n:::\r\ny']) for (const f of [render(s, { player: true }), plain(s, true), strip(s)]) assert.ok(!/HID|:::/.test(f), s);
  assert.match(render(':::secret\nHID\n:::\nafter', { player: true }), /after/); assert.match(render('- a\n  :::secret\n  HID\n  :::'), /class="secret".*HID/);
});
test('the website holds only what is shared', () => {
  const camp = { id: 'camp', kind: 'camp', name: 'The Bell' }, e = (id, type, title, x) => ({ id, kind: 'entry', type, title, camp: 'camp', fields: {}, body: '', ...x }), docs = [camp,
    e('town', 'place', 'Saltmere', { share: true, tags: ['TAGGED'], alias: 'Old Port, Drowned Town', img: { blob: 'pictown', type: 'image/png' }, conflicts: [{ id: 'c', text: 'CONFLICT' }], fields: { Ruler: '[[Mother Silt|the stranger]]', Odd: 'ODDFIELD', Region: '[[The Reach]]' }, body: 'Fog. See [[Oda Venn|her]] and [[Mother Silt|someone]].\n\n - x\n  :::secret\n  [[The Eel]] HIDDEN\n  :::\n' }),
    e('oda', 'npc', 'Oda Venn', { share: true, fields: { Role: 'Harbourmaster', Wants: 'WANTSIT', 'Voice and manner': 'VOICED' }, body: 'Fears the Drowned Town and Bram.' }),
    e('bram', 'npc', 'Bram Tolley', { body: 'BRAMBODY about [[Saltmere]]' }), e('silt', 'npc', 'Mother Silt', { share: true, gm: true, body: 'SILTBODY' }), e('eel', 'place', 'The Eel', { share: true, body: 'An inn.' }), e('del', 'note', 'DELETED', { share: true, deleted: true }), e('yes', 'note', 'TRUTHY', { share: 'yes' }),
    e('ev', 'event', 'The Night', { share: true, fields: { Year: '412' }, body: 'Eleven boats.' }), e('ev2', 'event', 'HIDDENEVENT', { fields: { Year: '1' } }), { id: 'pc', kind: 'pc', camp: 'camp', name: 'PCNAME', share: true, notes: '[[Saltmere]]' }, { id: 'ses', kind: 'sess', camp: 'camp', title: 'SESSION', share: true, recap: 'SESSRECAP [[Saltmere]]', opening: 'SESSOPEN', prep: 'SESSPREP', use: [{ id: 'u', to: 'town' }], clues: [{ id: 'c1', t: 'SESSCLUE [[Saltmere]]', done: true }], notes: 'SESSNOTE', summary: 'SESSSUM', loose: [{ id: 'l1', t: 'SESSLOOSE', done: 'ses' }] },
    { id: 'map', kind: 'map', camp: 'camp', title: 'Coast', share: true, img: { blob: 'picmap', type: 'image/png' }, pins: [{ id: 'a', to: 'town', x: 5, y: 6 }, { id: 'b', to: 'bram', x: 1, y: 1 }, { id: 'c', to: null, n: 'PINNOTE', x: 2, y: 2 }] }, { id: 'map2', kind: 'map', camp: 'camp', title: 'LAIR', img: { blob: 'piclair' } }];
  const b = build(docs, camp), all = [...b.files.entries()].flat().join('\n');
  for (const w of ['TAGGED', 'CONFLICT', 'ODDFIELD', 'HIDDEN', 'WANTSIT', 'VOICED', 'BRAMBODY', 'Tolley', 'Silt', 'SILTBODY', 'DELETED', 'TRUTHY', 'PCNAME', 'SESSION', 'SESSRECAP', 'SESSOPEN', 'SESSPREP', 'SESSCLUE', 'SESSNOTE', 'SESSSUM', 'SESSLOOSE', 'PINNOTE', 'LAIR', 'Old Port', 'bram', 'silt', 'secret', ':::']) assert.ok(!all.includes(w), w + ' got out');
  assert.deepEqual([...b.media.keys()].sort(), ['picmap', 'pictown']); assert.deepEqual(b.pages.map(d => d.id).sort(), ['eel', 'ev', 'map', 'oda', 'town']); assert.equal(b.stop.length, 0);
  assert.match(b.files.get('p/town.html'), /<a href="oda.html">her<\/a> and someone/); assert.ok(!b.files.get('p/eel.html').includes('Mentioned in'), 'a mention inside a GM only block gives no backlink'); assert.match(b.files.get('p/oda.html'), /Mentioned in.*town\.html/s);
  for (const f of ['index.html', 'p/town.html', 'timeline.html', '404.html']) assert.match(b.files.get(f), /name="robots" content="noindex/);
  assert.deepEqual(notice(docs[2], docs).map(n => n.name).sort(), ['Bram', 'Drowned Town']); assert.deepEqual(notice(docs[1], docs), []);
  const on = structuredClone(docs); on[2].show = { Wants: true, Role: false }; const c = build(on, camp).files.get('p/oda.html'); assert.ok(c.includes('WANTSIT') && !c.includes('Harbourmaster'));
  assert.equal(build([camp, e('x', 'note', 'X', { share: true, body: ':::gm\nhm\n:::' })], camp).stop.length, 1); assert.ok(!build([camp, e('x', 'note', '<img src=x>', { share: true, body: '<script>1</script>' })], camp).files.get('p/x.html').match(/<img|<script>1/));
  assert.equal(address('DoctorThor/Our-Game'), 'https://doctorthor.github.io/Our-Game/'); assert.equal(address('Me/me.github.io'), 'https://me.github.io/');
});
test('the new page questions cover every fact, link names and keep the hidden part hidden', () => {
  for (const [t, [, f]] of Object.entries(TYPES)) for (const k of steps(f)) { const x = question(t, k, 'A $& B'); assert.ok(x.q && !/undefined|\{n\}/.test(x.q), t + k); if (k && k !== 'body' && k !== 'secret') assert.notEqual(x.q, k + '?', `${t}: ${k} has no question`); }
  const by = { oda: 'Oda', 'old port': 'Saltmere', 'a|b': 'A|B', 'salt, sand': 'Salt, Sand' }, find = t => by[t.toLowerCase()] && { title: by[t.toLowerCase()] };
  for (const [a, b] of [['oda', '[[Oda]]'], ['Oda, a stranger, Old Port', '[[Oda]], a stranger, [[Saltmere|Old Port]]'], ['Salt, Sand', '[[Salt, Sand]]'], ['nobody', 'nobody'], ['a|b', 'a|b'], ['near [[Oda]]', 'near [[Oda]]']]) assert.equal(linked(a, find), b);
  assert.equal(textOf('', ''), ''); const b = textOf('Open', 'HID1\n:::\nHID2\n:::secret'); assert.match(strip(b), /^Open/); assert.ok(!/HID/.test(strip(b)));
});
test('side bar lists on the website come only from facts players can see', () => {
  const camp = { id: 'camp', kind: 'camp', name: 'The Bell' }, e = (id, type, title, fields, x) => ({ id, kind: 'entry', type, title, camp: 'camp', fields, body: '', share: true, ...x }), docs = [camp,
    e('town', 'place', 'Saltmere', { Government: 'NEWFACT', Kind: 'Town' }, { alias: 'Old Port' }), e('oda', 'npc', 'Oda', { Home: '[[Saltmere]]', Faction: 'The Grey Hand' }), e('bram', 'npc', 'Bram', { Home: 'saltmere' }), e('eel', 'place', 'The Eel', { Region: 'Near [[Saltmere|town]]' }),
    e('hid', 'npc', 'HIDPERSON', { Home: '[[Saltmere]]' }, { share: false }), e('gm', 'npc', 'GMPERSON', { Home: '[[Saltmere]]' }, { gm: true }), e('sly', 'npc', 'Sly', { Home: '[[Saltmere]]' }, { show: { Home: false } }), e('ann', 'npc', 'Ann', { Home: 'Old Port' }), e('guild', 'faction', 'Merchants', { Headquarters: 'Saltmere', Members: '40' }, { alias: 'The Grey Hand', show: { Members: true } })];
  const b = build(docs, camp), t = b.files.get('p/town.html'), all = [...b.files.values()].join('\n'), dd = (h, n) => h.match(new RegExp(`<dt>${n}</dt><dd>(.*?)</dd>`))?.[1].replace(/<[^>]+>/g, ' ').trim().split(/\s{2,}/) || [];
  assert.deepEqual(dd(t, 'Lives here'), ['Bram', 'Oda']); assert.deepEqual(dd(t, 'Places here'), ['The Eel']); assert.deepEqual(dd(t, 'Factions here'), ['Merchants']); assert.ok(!/HIDPERSON|GMPERSON|NEWFACT/.test(all));
  assert.deepEqual(dd(b.files.get('p/guild.html'), 'Known members'), [], 'a name in plain words that is an other name gives nothing away'); assert.deepEqual(dd(b.files.get('p/guild.html'), 'Members'), ['40']);
});
test('the website gives distances between shared places on shared maps only', () => {
  const camp = { id: 'camp', kind: 'camp', name: 'C' }, e = (id, x) => ({ id, kind: 'entry', type: 'place', title: 'T' + id, camp: 'camp', body: '', share: true, ...x }), m = (id, x) => ({ id, kind: 'map', camp: 'camp', title: 'M' + id, share: true, img: { blob: 'pic' + id }, scale: [100, 'miles', 1], ...x });
  const pins = [['a', 0, 0], ['b', 30, 40], ['hid', 1, 0], ['gone', 2, 0], ['gmonly', 3, 0], ['npc', 4, 0]].map(([to, x, y]) => ({ id: 'p' + to, to, x, y }));
  const docs = [camp, e('a'), e('b'), e('hid', { share: false }), e('gone', { deleted: true }), e('gmonly', { gm: true }), e('npc', { type: 'npc' }), m('one', { pins }), m('two', { pins, share: false, scale: [777, 'SECRETUNIT', 1] }), m('three', { pins, scale: null }), m('four', { pins: [], scale: [9, '"><b>x', .5] })];
  const f = build(docs, camp).files, all = [...f.values()].join('\n'), a = f.get('p/a.html'), far = a.slice(a.indexOf('class="far"'), a.indexOf('</section>', a.indexOf('class="far"')));
  assert.equal(far.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), 'class="far"> Distances In a straight line on Mone Tb 50 miles'); assert.match(f.get('p/npc.html'), /<span>4 miles/); // from a person's pin too, but never to one
  assert.match(f.get('p/one.html'), /data-wide="100" data-unit="miles" data-tall="1"/); assert.ok(!f.get('p/three.html').includes('data-wide')); assert.ok(!f.get('p/four.html').includes('<b>x'));
  for (const w of ['SECRETUNIT', '777', 'Thid', 'Tgone', 'Tgmonly', '"hid', 'Mtwo', 'two.html', '1 mile<', '2 miles', '3 miles']) assert.ok(!all.includes(w), w + ' got out');
  const many = [camp, ...Array.from({ length: 13 }, (_, i) => e('n' + i)), m('big', { pins: Array.from({ length: 13 }, (_, i) => ({ id: 'q' + i, to: 'n' + i, x: i, y: 0 })) })], n0 = build(many, camp).files.get('p/n0.html'); assert.match(n0, /Show 4 more/); assert.equal(n0.match(/<span>\d+ miles?</g).length, 12);
});
test('a shared place keeps its climate, and the calendar holds only events shared one by one', () => {
  const cal = Cal.start('harptos', (i => () => 'c' + i++)(0)), camp = { id: 'camp', kind: 'camp', name: 'C', cal: { ...cal, now: [1489, cal.months[0].id, 14], seasons: cal.seasons.map(s => ({ ...s, like: 'wet' })) }, site: { cal: true } }, e = (id, type, title, fields, x) => ({ id, kind: 'entry', type, title, camp: 'camp', fields, body: '', share: true, ...x });
  const docs = [camp, e('inn', 'place', 'Inn', { Kind: 'Tavern', Climate: 'Rainy coast', climate: 'DAMPCOAST' }, { show: { Climate: true, climate: true }, wx: { 'ROLLED': 2 } }),
    e('fair', 'event', 'The Fair', { Date: '14 Hammer', Year: '1489 DR', Lasts: '3 days', Who: '[[HIDDENNAME|a friend]]' }), e('plot', 'event', 'PLOTTED', { Date: '15 Hammer', Year: '1489' }, { share: false }), e('gm', 'event', 'GMEVENT', { Date: '16 Hammer', Year: '1489' }, { gm: true }), e('old', 'event', 'DELETED', { Date: '16 Hammer', Year: '1489' }, { deleted: true }),
    e('when', 'event', 'Someday', { Date: '17 Hammer', Year: '1489' }, { show: { Date: false } }), e('feast', 'event', 'The Feast', { Date: '[[SECRETGOD|Midwinter]]', Repeats: 'Every year' }), { id: 'ses', kind: 'sess', camp: 'camp', title: 'SESSION', day: '14 Hammer 1489' }];
  const f = build(docs, camp).files, all = [...f.entries()].flat().join('\n'), c = f.get('calendar.html'); for (const w of ['Climate', 'climate', 'Rainy', 'DAMPCOAST', 'ROLLED', '&quot;like&quot;', '&quot;wet&quot;', 'PLOTTED', 'GMEVENT', 'DELETED', 'HIDDENNAME', 'SECRETGOD', 'SESSION']) assert.ok(!all.includes(w), w + ' got out');
  assert.ok(f.get('p/inn.html').includes('Tavern')); assert.match(c, /Hammer <span>1489 DR/); assert.equal(c.match(/class="ev/g).length - c.match(/class="evs/g).length, 4, 'three days of fair and the feast'); assert.ok(!c.includes('Someday')); assert.match(f.get('p/fair.html'), /calendar\.html#1489\/c0\/14"/); assert.ok(!f.get('p/when.html').includes('17 Hammer') && !f.get('p/when.html').includes('calendar.html#'));
  const sent = JSON.parse(c.match(/data-cal="([^"]*)"/)[1].replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')), r = Cal.ready(sent.cal), full = Cal.ready(camp.cal); assert.deepEqual(sent.events.map(x => x.id).sort(), ['fair', 'feast']);
  for (let n = Cal.number(full, [1487, 'c0', 1]), i = 0; i < 1500; i += 7) { assert.deepEqual(Cal.date(r, n + i), Cal.date(full, n + i)); assert.equal(Cal.season(r, n + i).s.id, Cal.season(full, n + i).s.id); assert.deepEqual(Cal.phase(r, r.moons[0], n + i), Cal.phase(full, full.moons[0], n + i)); }
  for (const x of [{ ...camp, site: {} }, { ...camp, site: { cal: 'yes' } }, { ...camp, cal: null }]) { const g = build(docs, x).files; assert.ok(!g.has('calendar.html')); assert.ok(![...g.values()].join().includes('calendar.html')); }
});
const talkDoc = x => ({ id: 'sses', kind: 'script', camp: 'camp', sess: 'ses', updated: 1, parts: { a: { at: 1, t0: 0, lines: [[1000, 'We ask Oda about Bram and Mother Silt.'], [5000, 'PIZZA is here'], [9000, 'The GMASIDE line'], [9500, '<b>Eel</b> & Saltmere']] }, b: { at: 2, t0: 60000, lines: [[2000, 'LATERPART']] } }, ...x });
test('deleted lines lose their words and can be put back, and two devices never undo each other', () => {
  const d = talkDoc(), s = { id: 'ses', audio: [] }, del = mark(d, ['a 1'], GONE), hid = mark(d, ['a 2', 'x 9'], HID), a = { ...d, ...del.fields, updated: 2 }, b = { ...d, ...hid.fields, parts: { ...d.parts, a: { ...d.parts.a, lines: d.parts.a.lines.map(([t, x]) => [t, x.replace('Oda', 'Odo')]) } }, updated: 3 };
  assert.ok(!JSON.stringify(a).includes('PIZZA')); assert.ok(JSON.stringify(d).includes('PIZZA')); assert.equal(hid.was.length, 1); assert.equal(listed(a, s).length, 4);
  for (const m of [merge(d, a, b), merge(d, b, a), merge(d, { ...a, updated: 9 }, b)]) { const t = open(m, s, true).map(l => l[1]).join(); assert.ok(!/PIZZA|GMASIDE/.test(t), t); assert.equal(listed(m, s).length, 4); }
  assert.deepEqual(listed({ ...a, ...unmark(a, del.was) }, s).map(l => l[1]), listed(d, s).map(l => l[1])); assert.equal(open({ ...b, ...mark(b, ['a 2'], 0).fields }, s, true).length, 5);
});
test('the website holds only the open lines of a shared transcript', () => {
  const camp = { id: 'camp', kind: 'camp', name: 'C' }, e = (id, type, title, x) => ({ id, kind: 'entry', type, title, camp: 'camp', fields: {}, body: '', ...x }), s = { id: 'ses', kind: 'sess', camp: 'camp', title: 'The bell', num: 4, date: '2026-12-23', notes: 'NOTES', marks: [{ id: 'm', t: 1, n: 'MARKED' }], audio: [{ id: 'a', blob: 'AUDIOBLOB', t0: 0 }] };
  const base = [camp, s, e('oda', 'npc', 'Oda Venn', { share: true, alias: 'Mother Silt' }), e('bram', 'npc', 'Bram Tolley')], d = talkDoc({ share: true, told: { a: 1 } }), shown = { ...d, ...mark({ ...d, ...mark(d, ['a 1'], GONE).fields }, ['a 2'], HID).fields }, b = build([...base, shown], camp), all = [...b.files.entries()].flat().join('\n'), f = b.files.get('p/sses.html');
  for (const w of ['PIZZA', 'GMASIDE', 'LATERPART', 'NOTES', 'MARKED', 'AUDIOBLOB', 'bram.html', '<b>Eel']) assert.ok(!all.includes(w), w + ' got out');
  assert.ok(waits(d)); assert.match(f, /Session 4, 23 December 2026/); assert.match(f, /<a href="oda.html">Oda<\/a> about Bram and Mother Silt\./); assert.match(b.files.get('p/oda.html'), /Mentioned in.*sses\.html/s); assert.match(b.files.get('index.html'), /id="sessions".*The bell/s);
  for (const x of [{ ...d, share: false }, { ...d, share: undefined }, { ...d, told: {} }, { ...d, deleted: true }]) assert.ok(!build([...base, x], camp).files.has('p/sses.html')); assert.ok(!build([camp, { ...s, deleted: true }, d], camp).files.has('p/sses.html'));
  assert.ok(!build(base, camp).files.get('index.html').includes('id="sessions"'));
});
test('markdown escapes, links and hides secrets', () => {
  assert.ok(!render('<img src=x onerror=1> [x](javascript:1)').match(/<img|<a/));
  assert.deepEqual(links('[[A|b]] and [[C]]'), ['A', 'C']);
  assert.ok(!render('a\n\n:::secret\nhidden\n:::\n\nb', { player: true }).includes('hidden')); assert.ok(render(':::secret\nhidden\n:::').includes('hidden'));
  assert.match(inline('**[[A]]** 2d6 + 3'), /<b>A<\/b>.*data-x="2d6\+3"/); assert.match(render('- a\n  - b\n- c'), /<ul><li>a<ul><li>b<\/li><\/ul><\/li><li>c/);
  assert.match(render('| a | b |\n|---|---|\n| 1 | 2 |'), /<td>2/);
});
test('dice', () => {
  for (let i = 0; i < 300; i++) { const r = roll('4d6kh3+2'); assert.ok(r.total >= 5 && r.total <= 20); const a = roll('1d20-1', 1); assert.ok(a.total >= 0 && a.total <= 19 && a.nat); }
  assert.equal(roll('hello'), null); assert.equal(roll('9999d6'), null);
});
test('zip round trip', async () => {
  const z = await zip([{ name: 'é.md', data: 'hello' }, { name: 'm/x', data: new Blob([new Uint8Array([1, 2, 3])]) }]), m = await unzip(z);
  assert.equal(await (await m.get('é.md')()).text(), 'hello'); assert.equal((await m.get('m/x')()).size, 3);
});
import { ddbId, fromDdb, updates } from '../js/ddb.js'; import { hero, oath } from './ddb-sample.mjs';
test('D&D Beyond: links', () => {
  assert.deepEqual(['https://www.dndbeyond.com/characters/12345678/AbCdEf', 'dndbeyond.com/profile/Bob/characters/99999', ' 1234567 ', 'https://evil.test/characters/12345', 'hello', ''].map(ddbId), ['12345678', '99999', '1234567', null, null, null]);
});
test('D&D Beyond: a character becomes a sheet', () => {
  const x = fromDdb(hero()), s = x.sheet;
  assert.deepEqual(s.ab, { str: 8, dex: 20, con: 16, int: 10, wis: 14, cha: 13 }); assert.equal(s.max, 43); assert.equal(s.ac, 18); // 12 + 5 Dex (capped at 20) + 1 cloak, not the unattuned relic
  assert.equal(s.initB, 3); assert.equal(s.speed, 35); assert.deepEqual(s.saves, { str: 1, dex: 1 }); assert.equal(s.saveB.wis, 1); assert.deepEqual(s.skills, { Perception: 1, Stealth: 2, Survival: 1 });
  assert.deepEqual(x.slots, { 1: { max: 4, used: 3 }, 2: { max: 2, used: 0 } }); assert.deepEqual(x.lists.attacks[0], { id: 'ddb-w2', n: 'Longbow, +1', b: '+11', d: '1d8+6' });
  assert.equal(x.lists.spells[0].i, 'hunters-mark'); assert.deepEqual([x.lists.res[0].max, x.lists.res[0].used], [3, 1]); assert.equal(s.gold, '1 pp, 52 gp, 4 sp'); assert.ok(!s.features.includes('Roving')); assert.deepEqual(x.mates, [{ id: '4100002', n: 'Pell' }, { id: '4100009', n: 'Hidden One' }]);
});
test('D&D Beyond: the aura is left to the switch on the sheet, other save bonuses are kept', () => { assert.deepEqual(fromDdb(oath()).sheet.saveB, {}); assert.equal(fromDdb(hero()).sheet.saveB.str, 1); });
test('D&D Beyond: missing parts do not break a character', () => { const x = fromDdb({ id: 1, classes: [] }); assert.equal(x.sheet.name, 'Unnamed'); assert.ok(Number.isFinite(x.sheet.max) && Number.isFinite(x.sheet.ac)); });
test('D&D Beyond: an update follows the player and keeps what was added here', () => {
  const x = fromDdb(hero()); let d = { id: 'p', notes: 'mine', conds: ['Prone'], inv: [{ id: 'a', n: 'Secret map', q: 1 }] }; d = { ...d, ...updates(d, x) };
  assert.equal(d.hp, 34); assert.equal(d.notes, 'mine'); assert.deepEqual(d.conds, ['Prone']); assert.ok(d.inv.some(i => i.n === 'Secret map')); assert.deepEqual(updates(d, x), {});
  d = { ...d, ac: 19, hp: 5 }; assert.deepEqual(updates(d, x, true), {}); assert.deepEqual(updates(d, x), { hp: 34 }); // a corrected AC stays; hit points follow, except mid-fight
  const y = fromDdb(hero(4100001, { inventory: [], modifiers: {}, removedHitPoints: 0 })), u = updates(d, y); assert.equal(u.ac, 13); assert.equal(u.hp, 38); assert.deepEqual(u.inv.map(i => i.n), ['Brass key', 'Secret map']); assert.deepEqual(u.attacks, []);
});
test('homebrew becomes the same shape as the built-in rules', async () => {
  const { toRule, fromRule, blank, average } = await import('../js/brew.js'), fs = await import('node:fs'), book = k => JSON.parse(fs.readFileSync(new URL(`../data/${k}.json`, import.meta.url)));
  assert.equal(average('6d8 + 12'), 39); assert.equal(average('3d6'), 10); assert.equal(average('2d4 − 1'), 4); assert.equal(average('lots'), null); assert.equal(average(''), null);
  let n = 0; const id = () => 'x' + n++;
  for (const tab of ['monsters', 'spells', 'items', 'conditions']) for (const r of book(tab)) { // a copy reads the same as what it was copied from
    const c = toRule({ id: 'q', tab, ...fromRule(tab, r, id) }); for (const k of Object.keys(r)) if (!['i', 'n', 'xp'].includes(k)) tab === 'items' && k === 'd' ? assert.equal(c.d.replace(/[*\s]/g, ''), r.d.replace(/[*\s]/g, '')) : assert.deepEqual(c[k], r[k], `${r.n} ${k}`);
  }
  const m = toRule({ id: 'q', tab: 'monsters', ...blank('monsters'), title: 'Bog Wyrm', cr: '0.5', hd: '4d10', sv: { dex: null, con: 5 }, a: [{ id: 'a', n: '', d: '' }, { id: 'b', n: 'Bite', d: 'x' }] });
  assert.equal(m.hp, 22); assert.equal(m.xp, 100); assert.deepEqual(m.sv, { con: 5 }); assert.deepEqual(m.a, [['Bite', 'x']]); assert.equal(m.tr, undefined);
  const bad = toRule({ id: 'q', tab: 'monsters', ac: '<b>', ab: 'zz', a: 'no' }); assert.equal(bad.ac, 10); assert.equal(bad.hp, 1); // a damaged file cannot break the screens
  for (const tab of ['monsters', 'spells', 'items', 'conditions']) assert.match(toRule({ id: 'q', tab, ...blank(tab) }).n, /^Unnamed/);
});

test('names said in a session are found', async () => {
  const { lexicon, mentions, misheard } = await import('../js/mentions.js');
  const lex = lexicon([{ id: 'sm', title: 'Saltmere' }, { id: 'eel', title: 'The Lantern Eel', alias: 'Eel House' }, { id: 'oda', title: 'Oda Venn', person: true }, { id: 'h', title: 'Hope' }, { id: 'm1', title: 'Mara Fen', person: true }, { id: 'm2', title: 'Mara Tolley', person: true }, { id: 'cap', title: 'Captain Bryn', person: true }, { id: 'x', title: '' }, { id: 'gob', title: 'Goblin', common: true }]);
  const at = s => mentions(s, lex).map(([a, b, id]) => [s.slice(a, b), id]);
  assert.deepEqual(at("Saltmere's harbor, then the lantern eel. Oda waits, and Oda Venn’s boat."), [['Saltmere', 'sm'], ['the lantern eel', 'eel'], ['Oda', 'oda'], ['Oda Venn', 'oda']]);
  assert.deepEqual(at('I hope the captain meets Hope at a Lantern Eel or eel house'), [['Hope', 'h'], ['Lantern Eel', 'eel'], ['eel house', 'eel']]);
  assert.deepEqual(at('two goblins and a goblin, all goblinoid'), [['goblins', 'gob'], ['goblin', 'gob']]);
  assert.deepEqual(at('Mara said hello to Mara Tolley'), [['Mara Tolley', 'm2']]); // a shared first name is left alone
  const l = misheard(['We sail to salt mirror tonight.', 'Salt mirror is quiet, and Saltmere is not.', 'I hope so. Better go.'], lex); assert.deepEqual(l, [{ said: 'salt mirror', name: 'Saltmere', id: 'sm', n: 2 }]);
});
test('distances on a map follow its scale and shape', () => {
  const p = (x, y, to) => ({ x, y, to }), s = scaleFrom([p(10, 90), p(35, 90)], 50, 'miles', .5); assert.deepEqual(s, [200, 'miles', .5]);
  assert.equal(length([p(0, 0), p(30, 0)], s), 60); assert.equal(length([p(0, 0), p(0, 100)], s), 100); assert.equal(length([p(0, 0), p(30, 80), p(30, 0)], s), 180); // half as tall as wide
  assert.deepEqual([say(1, 'miles'), say(1.004, 'feet'), say(12.345, 'miles'), say(1234.5, 'feet'), say(1, 'parsecs')], ['1 mile', '1 foot', '12.3 miles', '1,235 feet', '1 parsecs']);
  const m = { scale: s, pins: [p(0, 0, 'a'), p(50, 0, 'b'), p(10, 0, 'c'), p(60, 0, 'a'), p(20, 0, 'npc'), p(1, 1, null)] }, only = t => ['b', 'c'].includes(t);
  assert.deepEqual(from('a', m, only), [{ to: 'b', n: 20 }, { to: 'c', n: 20 }]); assert.deepEqual(from('z', m, only), []); assert.deepEqual(from('a', { ...m, scale: null }, only), []);
});

import { before, carried, lastSummary, markdown, relinked, writing } from '../js/plan.js';
test('loose ends carry forward until a session settles them', () => {
  const s = (id, num, date, x) => ({ id, kind: 'sess', num, date, ...x }), l = (id, done = '') => ({ id, t: 'T' + id, done });
  const all = [s('two', 2, '2026-01-08', { loose: [l('c')], summary: ' ' }), s('one', 1, '2026-01-01', { loose: [l('a'), l('b', 'two'), l('d', 'one'), { id: 'e', t: ' ', done: '' }], summary: 'First.' }), s('three', 3, '2026-01-08', {}), s('four', 4, '2026-02-01', { loose: [l('z')] })], of = i => carried(all.find(x => x.id === i), all).map(([f, x]) => f.id + x.id);
  assert.deepEqual(before(all[2], all).map(x => x.id), ['two', 'one']); assert.deepEqual(of('one'), []); assert.deepEqual(of('two'), ['onea', 'oneb'], 'what this session settled stays in view'); assert.deepEqual(of('three'), ['twoc', 'onea']); assert.deepEqual(of('four'), ['twoc', 'onea']);
  assert.equal(lastSummary(all[0], all), 'First.'); assert.equal(lastSummary(all[2], all), ''); assert.equal(lastSummary(all[1], all), '');
});
test('the parts of a session follow renamed pages and reach the backup', () => {
  const s = { id: 's', recap: 'See [[Old]]', notes: 'plain', use: [{ id: 'u', to: 'p' }, { id: 'v', to: 'gone' }], clues: [{ id: 'c', t: '[[Old]] lies', done: true }], loose: [{ id: 'l', t: 'Pay', done: '' }] }, o = relinked(s, t => t.replace('[[Old]]', '[[New]]'));
  assert.deepEqual(o, { recap: 'See [[New]]', clues: [{ id: 'c', t: '[[New]] lies', done: true }] }); assert.equal(writing(s).length, 4);
  assert.equal(markdown(s, i => i === 'p' && 'Inn'), '## Recap\n\nSee [[Old]]\n\n## Prep\n\n- [[Inn]]\n\n## Secrets and clues\n\n- [x] [[Old]] lies\n\n## Live notes\n\nplain\n\n## Loose ends\n\n- [ ] Pay'); assert.equal(markdown({}, () => 0), '');
});

const calOf = k => { let i = 0; return Cal.start(k, () => 'c' + i++); }, idOf = (c, n) => c.months.find(m => m.n === n).id;
test('every day of a calendar has one number, one weekday and a way back', () => {
  for (const k of ['harptos', 'earth', 'plain']) { const c = Cal.ready(calOf(k)); let was = null; for (let n = -4000; n < 4000; n++) { const at = Cal.date(c, n), w = Cal.weekday(c, at); assert.equal(Cal.number(c, at), n); if (w !== null) { if (was !== null && !c.restart) assert.equal(w, (was + 1) % c.week.length); was = w; } } }
  const c = Cal.ready(calOf('harptos')); assert.deepEqual([Cal.yearDays(c, 1488), Cal.yearDays(c, 1489)], [366, 365]); assert.equal(Cal.number(c, [1489, idOf(c, 'Shieldmeet'), 1]), null); assert.equal(Cal.weekday(c, [1488, idOf(c, 'Shieldmeet'), 1]), null);
});
test('dates are read the ways people write them', () => {
  const c = Cal.ready(calOf('harptos')), r = s => { const x = Cal.read(c, s); return x && [c.by.get(x.m).n, x.d, x.y]; };
  assert.deepEqual(r('14 Hammer 1489 DR'), ['Hammer', 14, 1489]); assert.deepEqual(r('Hammer 14, 1489'), ['Hammer', 14, 1489]); assert.deepEqual(r('the 3rd of eleint'), ['Eleint', 3, null]); assert.deepEqual(r('Midwinter 1490'), ['Midwinter', 1, 1490]); assert.equal(r('31 Hammer'), null); assert.equal(r('First frost'), null); assert.equal(r('14 Warhammer'), null);
  const p = Cal.ready(calOf('plain')); assert.deepEqual([Cal.read(p, '4 Month 12 7')].map(x => [p.by.get(x.m).n, x.d, x.y]), [['Month 12', 4, 7]]); assert.equal(Cal.renamed(p, idOf(p, 'Month 1'), 'Frost', '4 Month 12'), '4 Month 12'); assert.equal(Cal.renamed(p, idOf(p, 'Month 1'), 'Frost', '4 Month 1, year 7'), '4 Frost, year 7');
});
test('events land on their days, year after year when they repeat', () => {
  const c = Cal.ready(calOf('harptos')), e = (id, Date, Year, x = {}) => ({ id, fields: { Date, Year, ...x } }), l = [e('a', '29 Nightal', '1488 DR', { Lasts: '4 days' }), e('b', 'Shieldmeet', '', { Repeats: 'Every year' }), e('c', '1 Hammer', '1490', { Repeats: 'Every year' }), e('d', '1 Hammer', '')], n = (y, m, d) => Cal.number(c, [y, idOf(c, m), d]), on = (a, b) => Cal.between(c, l, a, b).map(x => x.d.id).join('');
  assert.equal(on(n(1489, 'Hammer', 2), n(1489, 'Hammer', 3)), 'a'); assert.equal(on(n(1489, 'Hammer', 3), n(1490, 'Hammer', 1)), ''); assert.equal(on(n(1491, 'Hammer', 1), n(1493, 'Hammer', 1)), 'ccb'); assert.equal(Cal.place(c, l[3]), null);
});
test('seasons run into the next year, and moons keep to their cycle', () => {
  const c = Cal.ready(calOf('harptos')), n = (y, m, d) => Cal.number(c, [y, idOf(c, m), d]), s = Cal.season(c, n(1489, 'Hammer', 1)), moon = c.moons[0]; assert.equal(s.s.n, 'Winter'); assert.equal(s.from, n(1488, 'Nightal', 20)); assert.equal(s.to, n(1489, 'Ches', 19));
  for (const y of [1372, 1488, 1492]) assert.equal(Cal.phase(c, moon, n(y, 'Hammer', 1)).turn, 0, 'full on the first day of a leap year'); let full = 0; for (let i = 0; i < 1461; i++) { const p = Cal.phase(c, moon, n(1488, 'Hammer', 1) + i); if (p.turn === 0) { full++; assert.equal(p.full, 0); } else assert.ok(p.full > 0 && p.full <= 31); } assert.equal(full, 48);
});
test('the calendar widget is given whole months, one after the other', () => {
  for (const k of ['harptos', 'earth', 'plain']) { const c = Cal.ready(calOf(k)), g = months(c, [], []); assert.equal(g.list.length, 37); assert.ok(g.today >= g.list[12].a && g.today < g.list[12].z); g.list.forEach((m, i) => { if (i) assert.equal(m.a, g.list[i - 1].z, 'no day is missing'); assert.equal(m.first.length + m.n + m.last.length, m.z - m.a); assert.equal(m.tone.length, m.z - m.a); assert.ok(m.pad < g.week.length); }); }
  const c = Cal.ready(calOf('harptos')), n = Cal.number(c, [1489, idOf(c, 'Hammer'), 30]), g = months(c, [{ id: 'e', title: 'Fair', fields: { Date: '30 Hammer', Year: '1489', Lasts: '3 days' } }], [{ id: 's', title: 'Played', n }]), [a, b] = g.list.slice(12);
  assert.deepEqual([a.t, a.y, a.last], ['Hammer', '1489 DR', ['Midwinter']]); assert.deepEqual(a.ev, [['Fair', 'e', n, 3, 0], ['Played', 's', n, 1, 1]]); assert.deepEqual(b.ev, [['Fair', 'e', n, 3, 0]]); for (const x of [a, b]) assert.equal(x.tone, 'b'.repeat(x.z - x.a)); assert.equal(g.list[14].tone, 'b'.repeat(18) + 'g'.repeat(12)); assert.equal(a.moon[0][2], 0);
  for (const raw of [{}, { months: [{ id: 'f', fest: true }], now: [2, 'gone', 900] }]) assert.equal(months(Cal.ready(raw), [], []).list.length, 37);
});
test('a calendar with damage still opens', () => {
  for (const raw of [{}, { months: [{ id: 'f', fest: true, len: 'x' }], week: 3, moons: [{ id: 'm', cycle: 0, m: 'gone', d: 99 }], seasons: [{ id: 's', m: 'gone', d: -4 }], now: [2, 'gone', 900] }]) { const c = Cal.ready(raw), n = Cal.number(c, c.now); assert.ok(Number.isFinite(n)); Cal.season(c, n); c.moons.forEach(m => Cal.phase(c, m, n)); assert.deepEqual(Cal.date(c, n), c.now); }
});
test('weather is the same every time, fits its climate and season, and lasts', () => {
  const c = Cal.ready(calOf('earth')), day = (m, d) => Cal.number(c, [1, idOf(c, m), d]), of = (k, from, len = 60) => Array.from({ length: len * 6 }, (_, i) => weather(c, climateOf(k), 'p' + i % 6, from + Math.floor(i / 6))), mean = l => l.reduce((a, w) => a + w.hi, 0) / l.length, some = (l, re) => l.filter(w => re.test(w.n)).length / l.length;
  assert.deepEqual(weather(c, climateOf('temperate'), 'p', 99), weather(c, climateOf(' Temperate '), 'p', 99)); assert.notDeepEqual(weather(c, climateOf('Temperate'), 'p', 99), weather(c, climateOf('Temperate'), 'p', 99, 1)); assert.equal(climateOf('Damp'), null);
  const cold = of('Continental', day('December', 28)), hot = of('Continental', day('July', 1)); assert.ok(mean(hot) - mean(cold) > 35, `${mean(hot)} ${mean(cold)}`); assert.ok(some(cold, /snow|Blizzard/i) > .1); assert.equal(some(hot, /snow|Blizzard|Sleet/i), 0);
  assert.ok(some(of('Rainforest', 0), /rain|Drizzle|Thunder/i) > .5); assert.ok(some(of('Desert', 0), /rain|Drizzle|Thunder/i) < .12);
  for (const k of CLIMATES) for (const w of of(k.n, day('November', 1), 80)) { assert.ok(w.hi >= w.lo && w.hi < 130 && w.lo > -80, `${k.n} ${w.hi} ${w.lo}`); assert.equal(w.notes.some(x => x[0] === 'Extreme cold'), w.lo <= 0); assert.equal(w.notes.some(x => x[0] === 'Extreme heat'), w.hi >= 100); }
  const run = Array.from({ length: 200 }, (_, i) => weather(c, climateOf('Temperate'), 'p', i).hi); assert.ok(run.slice(1).reduce((a, h, i) => a + Math.abs(h - run[i]), 0) / 199 < 8, 'one day is like the next');
});
test('a season says which weather it has', () => {
  const raw = calOf('earth'), like = x => Cal.ready({ ...raw, seasons: [{ ...raw.seasons[0], ...x }] }).seasons[0].like; assert.deepEqual(Cal.ready(raw).seasons.map(s => s.like), ['spring', 'summer', 'autumn', 'winter']);
  assert.equal(like({ n: 'Deepwinter' }), 'winter'); assert.equal(like({ n: 'The Fogs', tone: 'rust' }), 'autumn'); assert.equal(like({ n: 'Winter', like: 'dry' }), 'dry'); assert.equal(like({ n: 'Odd', tone: 'violet', like: 'x' }), 'spring');
  for (const seasons of [[], [raw.seasons[0]]]) assert.ok(Number.isFinite(weather(Cal.ready({ ...raw, seasons }), CLIMATES[3], 'p', 5).hi));
});

test('boxes and cards in notes', async () => {
  const { render, strip, plain } = await import('../js/md.js'), o = { link: (t, a) => `<u>${a || t}</u>`, embed: (n, k) => n === 'Nobody' ? null : `<i>${n}/${k || ''}</i>` };
  assert.equal(render('> [!item-rare] Gull [[feather]]\n> *Rare*', o), '<aside class="call t-blue"><p class="ct">Gull <u>feather</u></p><p><i>Rare</i></p></aside>');
  assert.match(render('> [!hint]- Key\n> Under the mat', o), /^<details class="call t-green"><summary>Key<\/summary>/); assert.match(render('> [!hint]+ Key\n> x', o), /^<details[^>]* open>/); assert.match(render('> [!infobox]\n> ### Facts', o), /^<aside class="call facts"><h4>/);
  assert.match(render('> [!made-up" onclick=x]\n> a', o), /^<blockquote>/); assert.match(render('> [!madeup]\n> a', o), /class="call t-blue"><p class="ct">Madeup/); assert.match(render('> said aloud', o), /^<blockquote>/);
  assert.equal(render('```ad-warning\ntitle: Deep\ncolor: 1, 2, 3\n- a\n```', o), '<aside class="call t-gold"><p class="ct">Deep</p><ul><li>a</li></ul></aside>');
  assert.equal(render('a\n![[Ogre]]\nb\n- ![[Shield|spell]]\n\n![[Nobody]]\n\nwow![[Ogre]]', o), '<p>a</p><i>Ogre/</i><p>b</p><ul><li><i>Shield/spell</i></li></ul><p><u>Nobody</u></p><p>wow!<u>Ogre</u></p>');
  for (const s of ['![[Ambush]]', '> ![[Ambush]]', '> [!hint] a\n> - ![[Ambush|fight]]', '- [ ] ![[Ambush]]']) for (const f of [strip(s), plain(s, true), render(s, { ...o, player: true }), render(s, { player: true })]) assert.ok(!/Ambush/.test(f), 'players never see a card: ' + s);
  assert.equal(plain('> [!hint] Key\n> x').trim().split('\n')[0].trim(), 'Key');
});

test('names that are not links yet', async () => {
  const { gaps, linked } = await import('../js/gaps.js'), { lexicon } = await import('../js/mentions.js');
  const pages = [{ id: 'o', title: 'Oda Venn', alias: 'The Counter', person: true }, { id: 's', title: 'Saltmere' }, { id: 'e', title: 'The Lantern Eel' }, { id: 'g', title: 'Goblin', common: true }, { id: 'b', title: 'Bram Tolley', person: true }];
  const find = t => pages.find(p => [p.title, p.alias].some(x => x?.toLowerCase() === t.toLowerCase())), name = id => { const p = pages.find(x => x.id === id); return { title: p.title, all: [p.title, p.alias || ''] }; }, lex = lexicon(pages), run = d => { const l = gaps(d, lex, find, name); return [l.map(g => g.id).join(''), linked(d, l)]; };
  assert.deepEqual(run({ id: 'x', kind: 'entry', body: 'Oda Venn left Saltmere. Oda Venn met two goblins at the Lantern Eel.', fields: { Home: 'saltmere, near Bram', Year: 'Saltmere' } }), ['osgeb', { body: '[[Oda Venn]] left [[Saltmere]]. Oda Venn met two [[Goblin|goblins]] at [[The Lantern Eel|the Lantern Eel]].'.replace('at [[The Lantern Eel|the Lantern Eel]]', 'at [[the Lantern Eel]]'), fields: { Home: 'saltmere, near [[Bram Tolley|Bram]]', Year: 'Saltmere' } }]);
  assert.deepEqual(run({ id: 's', kind: 'entry', body: 'Saltmere. See [[Oda Venn|her]] and Oda.' }), ['', {}], 'not itself, nor what is linked already');
  assert.deepEqual(run({ id: 'x', kind: 'entry', body: '## Saltmere\n`Saltmere` https://a.b/Saltmere [Saltmere](https://a.b)\nWe asked Oda. Venn was out.\nLantern\nEel\n| Bram | x |' })[0], '', 'headings, code, addresses, two sentences and table cells');
  assert.deepEqual(run({ id: 'x', kind: 'sess', notes: 'The Counter waits', clues: [{ id: '1', t: 'Bram did it', done: '' }] }), ['ob', { notes: '[[The Counter]] waits', clues: [{ id: '1', t: '[[Bram Tolley|Bram]] did it', done: '' }] }]);
});

test('stat blocks: every built-in monster survives being written out and read back', async () => {
  const { read, toText } = await import('../js/stat.js'), { toRule, fromStat } = await import('../js/brew.js'), fs = await import('node:fs'), book = JSON.parse(fs.readFileSync(new URL('../data/monsters.json', import.meta.url)));
  for (const write of [toText, m => toText(m).replace(/\*\*(.+?)\.\*\*/g, '$1.')]) { // names in bold, and names typed plainly
    const l = read(book.map(write).join('\n')); assert.equal(l.length, book.length);
    l.forEach((d, i) => { const r = book[i], c = toRule({ id: 'q', tab: 'monsters', ...fromStat(d, () => 'x') }); assert.deepEqual(d.notes, [], r.n); for (const k of Object.keys(r)) if (!['i', 'xp'].includes(k)) assert.deepEqual(c[k], r[k], `${r.n} ${k}`); });
  }
});
test('stat blocks: the source is read, kept and written out', async () => {
  const { read, toText, EXAMPLE } = await import('../js/stat.js'), { toRule, fromStat } = await import('../js/brew.js'), { srcOf, srcKey, SRD } = await import('../js/rules.js'), rule = d => toRule({ id: 'q', tab: 'monsters', ...fromStat(d, () => 'x') });
  const put = s => EXAMPLE.replace('CR 2', `CR 2\n${s}`), src = t => { const l = read(t); assert.equal(l.length, 1); assert.deepEqual(l[0].notes, []); return rule(l[0]); };
  for (const s of ['Source: Tome of Tides, Vol. 2', '**Source** Tome of Tides, Vol. 2', 'Source Tome of Tides, Vol. 2'.replace('. 2', ' 2')]) assert.match(src(put(s)).source, /^Tome of Tides, Vol\.? 2$/, s);
  const r = src(put('Source: Tome of Tides, Vol. 2')); for (const t of [toText(r), toText(r).replace(/\n+/g, ' ')]) assert.equal(rule(read(t)[0]).source, r.source); assert.deepEqual(rule(read(toText(r))[0]), r);
  const end = src(EXAMPLE + '\nSource: My own'); assert.equal(end.source, 'My own'); assert.deepEqual(end.r, src(EXAMPLE).r); assert.ok(!('source' in src(EXAMPLE)));
  assert.equal(rule(read('```statblock\nname: Eel\nac: 12\nhp: 9\nstats: [1, 2, 3, 4, 5, 6]\nsource: [Tome of Tides]\n```')[0]).source, 'Tome of Tides');
  assert.equal(srcOf({ n: 'Ogre' }), SRD); assert.equal(srcOf({ hb: 'x' }), ''); assert.equal(srcKey({ hb: 'x', source: 'TOME' }), srcKey({ hb: 'y', source: 'Tome' }));
});
test('stat blocks: pages copied from books and Markdown', async () => {
  const { read, EXAMPLE } = await import('../js/stat.js'), { OLD, BREW } = await import('./stat-samples.mjs');
  const [a, b] = read(OLD); assert.equal(read(OLD).length, 2); assert.deepEqual([a.title, a.ac, a.an, a.hp, a.hd, a.cr, a.la], ['Mire Drake', 15, 'natural armor', 60, '8d10 + 16', '0.5', undefined]);
  assert.deepEqual(a.ab, { str: 18, dex: 14, con: 15, int: 6, wis: 12, cha: 8 }); assert.deepEqual(a.sv, { con: 5, wis: -1 }); assert.match(a.dr, /slashing from nonmagical attacks$/); assert.deepEqual(a.tr.map(x => x[0]), ['Amphibious', 'Speed Burst']); assert.equal(a.tr[0][1], 'The drake can breathe air and water.');
  assert.match(a.a[1][1], /Hit: 15 \(2d10 \+ 4\) piercing damage\.$/); assert.deepEqual(a.l.map(x => x[0]), ['Legendary action uses', 'Tail (Costs 2 Actions)']); assert.deepEqual([a.notes, b.notes], [[], []]);
  assert.deepEqual([b.title, b.hp, b.di, b.ci, b.cr], ['Bog Witch', 22, 'Cold, Poison', 'Charmed, Poisoned', '1']); assert.deepEqual(b.ab, { str: 8, dex: 13, con: 12, int: 10, wis: 14, cha: 15 }); assert.deepEqual(b.sv, { dex: 3, wis: 4 }); assert.match(b.tr[1][1], /\nAt Will: Mage Hand, Minor Illusion\n1\/Day Each: Fog Cloud$/); assert.match(b.a[1][1], /\nFailure: /);
  const [g] = read(BREW); assert.deepEqual([g.title, g.sz, g.al, g.ac, g.hp, g.di, g.cr], ['Rust Golem', 'Large', 'unaligned', 17, 93, 'poison, psychic', '5']); assert.equal(g.ab.str, 19); assert.match(g.a[0][1], /\n\nThe target rusts:\n- its armor\n- its weapon$/); assert.deepEqual(g.notes, []);
  const [e] = read(EXAMPLE); assert.deepEqual([e.di, e.ci, e.notes.length, e.a.length], ['fire', 'Poisoned', 0, 3]);
  const [s] = read('Ooze Pal\nAC 9\nHP 2d8\n\nActions\nPlop. It plops.\n\n## Habitat notes\nCaves.'); assert.deepEqual([s.title, s.hp, s.a[0]], ['Ooze Pal', 9, ['Plop', 'It plops.']]); assert.match(s.notes.join(' '), /ability scores.*No CR.*Left out as other text: “Habitat notes” and 1 more line\./);
  for (const t of ['', 'Just some words.\n\nThe Medium creature falls.', '# A page\n\nHello.', null]) assert.deepEqual(read(t), []);
});
test('stat blocks: Fantasy Statblocks notes', async () => {
  const { read } = await import('../js/stat.js'), { NOTE } = await import('./stat-samples.mjs'), ogre = { i: 'ogre', n: 'Ogre', sz: 'Large', t: 'giant', al: 'chaotic evil', ac: 11, hp: 68, ab: [19, 8, 16, 5, 7, 7], cr: 2, a: [['Club', 'Thump.']] }, find = n => n === 'Ogre' && ogre;
  const [c, o, ...rest] = read(NOTE.replace(/\n/g, '\r\n'), find); assert.equal(rest.length, 0); assert.deepEqual([c.title, c.t, c.al, c.ac, c.an, c.hp, c.hd, c.sp, c.cr], ['Sun Cat', 'Celestial', 'Lawful Good', 17, 'Bright Hide', 155, '15d10 + 75', '60 ft', '0.5']);
  assert.deepEqual(c.sv, { str: 9, con: 7 }); assert.deepEqual(c.tr, [['Spellcasting', '**At Will:** light'], ['Sun Powered', 'It heals 10 "or so" in sunlight.']]); assert.deepEqual(c.a, [['Bite', '_Melee Weapon Attack:_ +10 to hit. Hit: 15 (3d8 + 6) piercing damage.']]); assert.deepEqual([c.lr, c.vl], [[['Solstice', 'The floor glows.']], [['Round 1: Pounce', 'It moves.']]]); assert.deepEqual(c.notes, ['Stealth +66 looks like a slip.']);
  assert.equal(o.only, 'here'); assert.equal(read('```statblock\ncreature: Stolvor\n```', find)[0].only, 'gone');
  const [x] = read('```statblock\nmonster: Ogre\nname: Ogre King\nhp: 120\n```', find); assert.deepEqual([x.title, x.hp, x.ab.str, x.a[0][0], x.notes.length], ['Ogre King', 120, 19, 'Club', 0]);
  assert.deepEqual(read('```statblock\nname: \nstats: \nactions:\n  - name: \n    desc: \n```'), []); // an empty template
});
test('import: every built-in spell, item and condition survives being written out and read back', async () => {
  const { read, toText } = await import('../js/paste.js'), fs = await import('node:fs'), flat = s => String(s).replace(/\s+/g, ' ').trim();
  for (const [tab, keys] of [['spells', ['lv', 'sc', 'ct', 'rg', 'du']], ['items', ['r']], ['conditions', []]]) {
    const book = JSON.parse(fs.readFileSync(new URL(`../data/${tab}.json`, import.meta.url))), l = read(book.map(r => toText(tab, r)).join('\n')); assert.equal(l.length, book.length);
    l.forEach((d, i) => { const r = book[i]; assert.deepEqual([d.tab, d.title], [tab, r.n]); if (/^Concentration/.test(r.du)) return; for (const k of keys) assert.equal(flat(d[k]).toLowerCase(), flat(r[k]).toLowerCase(), `${r.n} ${k}`); if (tab === 'spells') assert.deepEqual([!!d.ri, !!d.cn, d.cl], [r.ri, r.cn, r.cl], r.n); if (tab === 'items') assert.equal(!!d.at, r.at, r.n); assert.ok(d.d.length > 20, r.n); });
  }
});
test('import: text with only monsters gives the same monsters as before', async () => {
  const { read } = await import('../js/paste.js'), stat = await import('../js/stat.js'), fs = await import('node:fs'), S = await import('./stat-samples.mjs');
  for (const t of [...Object.values(S).filter(x => typeof x === 'string'), ...JSON.parse(fs.readFileSync(new URL('../data/monsters.json', import.meta.url))).map(stat.toText)]) assert.deepEqual(read(t), stat.read(t).map(d => ({ tab: 'monsters', ...d })), t.slice(0, 60));
});
test('import: spells, items, conditions and tables as websites and books write them', async () => {
  const { read, EXAMPLES } = await import('../js/paste.js'), S = await import('./paste-samples.mjs'), ST = await import('./stat-samples.mjs'), names = (t, o) => read(t, o).map(d => `${d.tab} ${d.title}`);
  for (const [k, t] of Object.entries(EXAMPLES)) { const l = read(t); assert.equal(l.length, 1, k); assert.equal(l[0].tab, k); assert.deepEqual(l[0].notes, [], k); }
  const [g] = read(S.DDB_SPELL); assert.deepEqual([g.title, g.lv, g.sc, g.cl, g.ct, g.ri, g.cn, g.rg, g.co, g.du, g.source], ['Gull Storm', '3', 'Conjuration', ['Druid', 'Sorcerer'], 'Action', '1', '1', '120 ft. (20 ft.)', 'V, S, M (a white feather and a crust of bread)', '1 minute', 'Tome of Tides']); assert.match(g.h, /^When you cast/); assert.ok(!/Comments|Tags|Higher/.test(g.d)); assert.match(g.notes[0], /Left out/);
  const [w, t] = read(S.OLD_SPELLS); assert.deepEqual([w.title, w.lv, w.ri, w.ct, w.co, t.title, t.lv], ['Salt Ward', '1', '1', 'Reaction, which you take when a creature you can see moves', 'V, S, M (a pinch of salt that was left to dry on a grave)', 'Tide Spark', '0']); assert.equal(w.d.split('\n\n').length, 2); assert.match(t.d, /\| 2–3 \| The target takes 1d6 cold damage and its clothes are soaked\. \|[^]*This spell's damage/);
  const f = read(S.FLAT); assert.deepEqual(f.map(d => [d.title, d.lv, d.du, d.d, d.notes.length]), [['Gull Storm', '3', 'up to 1 minute', 'A flock of gulls fills the air.', 0], ['Voice of the Deep', '2', 'Instantaneous', 'One creature hears the sea.', 0]]);
  const [e, b] = read(S.ITEMS); assert.deepEqual([e.title, e.ty, e.r, e.at, b.title, b.r, b.at, b.source], ['Eelskin Gloves', 'Wondrous item, requires attunement by a sorcerer or warlock', 'Uncommon', '1', 'Bell of the Deep', 'Very Rare', '', 'Tome of Tides']); assert.match(e.d, /\n\n\*\*Curse\.\*\* Dogs bark/); assert.match(b.d, /\| d6 \| Effect \|/);
  const c = read(S.CONDS); assert.deepEqual(c.map(d => d.title), ['Brined', 'Seasick']); assert.equal(c[0].d.split('\n- ').length, 2);
  const l = read(S.TABLES); assert.deepEqual(l.map(d => [d.title, d.dice, d.rows.split('\n').length]), [['Harbor Encounters', undefined, 3], ['Night Sounds', '2d4', 4], ['Ship Names', undefined, 4]]); assert.match(l[0].rows, /91-100\. The Reeve$/); assert.match(l[1].rows, /and somebody counting/); assert.equal(l[2].rows.split('\n')[3], '4. Blind, Gull');
  assert.deepEqual(Tab.parse(read(S.TWINS)[0].rows).rows.map(r => r.t), ['Rat', 'Owl', 'Dog', 'Cat', 'Goat', 'Boar', 'Lion', 'Bear']);
  assert.deepEqual(names([S.ITEMS, ST.OLD, S.TABLES, S.OLD_SPELLS].join('\n\n')), ['items Eelskin Gloves', 'items Bell of the Deep', 'monsters Mire Drake', 'monsters Bog Witch', 'tables Harbor Encounters', 'tables Night Sounds', 'tables Ship Names', 'spells Salt Ward', 'spells Tide Spark']);
  assert.deepEqual(names(S.ITEMS, { kind: 'tables' }), ['tables ']);
});
test('photos: what a reader of pictures mistakes is put right, and noise is left out', async () => {
  const { mend, written, columns, level } = await import('../js/photo.js'), line = (text, sure = 90) => ({ text, sure });
  for (const [was, is] of [['| GULL STORM', 'Gull Storm'], ['EeLsKIN GLOVES', 'Eelskin Gloves'], ['CHAPTER 3: THE DROWNED COAST', 'Chapter 3: the Drowned Coast'], ['Speed 30 ft.. swim 40 ft', 'Speed 30 ft., swim 40 ft.'], ['Hit: l5 (2dlO + 4) damage', 'Hit: l5 (2d10 + 4) damage'], ['make a DC l2 save', 'make a DC 12 save'], ['Ild be there', 'Ild be there'], ['STR DEX CON', 'STR DEX CON'], ['The DM and the NPC talk.', 'The DM and the NPC talk.'], ['Bell of the Deep', 'Bell of the Deep'], ['01-25 2d4 gulls', '01-25 2d4 gulls']]) assert.equal(mend(was), is);
  const r = written([line('MIRE DRAKE', 30), line('STR DEX CON INT wis CHA'), line('18(+4) 14(+2) 15(32) 6(-2) 12(+1) B(-1)', 50), line('~~ — ii', 20), line('CMONS', 50), line('Multiattack. Two bites.'), line('FRACTIONS ne', 18), line('Tail Lash. It hits.')]);
  assert.equal(r.text, 'Mire Drake\nSTR DEX CON INT WIS CHA\n18 (+4) 14 (+2) 15 (+2) 6 (-2) 12 (+1) 8 (-1)\n\nActions\nMultiattack. Two bites.\nReactions\nTail Lash. It hits.'); assert.deepEqual(r.doubt, ['Mire Drake']);
  assert.equal(written([line('18(+1) 14(+2) 15(+2) 6(-2) 12(+1) 8(-1)')]).doubt.length, 1, 'a modifier that does not fit its score is pointed out');
  // a title across the page, two columns under it, sloping a little
  const w = 1600, h = 2000, g = new Uint8ClampedArray(w * h).fill(255), bar = (x0, x1, y, k = 0) => { for (let x = x0; x < x1; x++) if (x % 24 < 15) for (let j = 0; j < 16; j++) g[Math.round(y + j + k * (x - x0)) * w + x] = 0; }; bar(150, 1450, 100); for (let y = 250; y < 1800; y += 40) { bar(120, 740, y, .03); bar(860, 1480, y); }
  const c = columns({ g, w, h }); assert.equal(c.length, 3, JSON.stringify(c)); assert.ok(c[0].w > 1200 && c[1].x < 200 && c[1].x + c[1].w < 860 && c[2].x > 740); assert.ok(Math.abs(level({ g, w, h }, c[1]).slope - .03) < .004); assert.ok(Math.abs(level({ g, w, h }, c[2]).slope) < .003);
});
test('photos: every part of the app knows the files of the reader', async () => {
  const fs = await import('node:fs'), at = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), l = fs.readdirSync(new URL('../ocr/', import.meta.url)).filter(f => !f.endsWith('.md')); assert.equal(l.length, 5);
  for (const f of l) assert.ok(at('sw.js').includes(`'ocr/${f}'`), f); assert.match(at('package.json'), /"ocr\/\*\*"/); assert.match(at('android/app/build.gradle'), /'ocr\/\*\*'/); assert.match(at('desktop/main.mjs'), /icons\|ocr\)/); assert.match(at('android/app/src/main/java/io/github/doctorthor/campaign/MainActivity.java'), /icons\|ocr\)/);
});
test('import: boxes from Obsidian, and plain text that is told what it is', async () => {
  const { read } = await import('../js/paste.js');
  const [o, n] = read('---\ntags: item\n---\n> [!item-rare] Tide Lamp\n> *Wondrous item, rare (requires attunement)*\n>\n> ---\n>\n> It glows at high tide.\n>\n> **Tags:** #Light\n\nThis is about something else.\n\n> [!spell-2nd] Foam Step\n> *2nd Transmutation*\n>\n> **Casting Time:** 1 Action\n> **Range:** Touch\n> **Components:** V,S\n> **Duration:** Concentration up to 1 Hour\n>\n> You walk on foam.\n>\n> **Available For:** Wizard, Cleric (Tide Domain)');
  assert.deepEqual([o.title, o.r, o.at, o.d], ['Tide Lamp', 'Rare', '1', 'It glows at high tide.']); assert.deepEqual([n.title, n.lv, n.co, n.du, n.cn, n.cl, n.d], ['Foam Step', '2', 'V, S', 'up to 1 hour', '1', ['Wizard'], 'You walk on foam.']);
  assert.equal(read('Dock names\nd4 Name\n1 Oda\n2 Bram\n3 Nell\n4 Sef')[0].title, 'Dock names'); assert.equal(read('Foam step\n2nd-level evocation\nCasting Time: 1 action\n\nYou walk.')[0].title, 'Foam step');
  assert.deepEqual(read('Dock names\n\nOda\nBram\nNell', { hint: 'tables' }).map(d => [d.title, d.rows]), [['Dock names', 'Oda\nBram\nNell']]); assert.equal(read('Oda\nBram', { kind: 'tables', file: 'People' })[0].title, 'People'); assert.deepEqual(read('Rumors\n1. A ship sank in the\nharbor\n2. The mayor lies', { hint: 'tables' })[0].rows, '1. A ship sank in the harbor\n2. The mayor lies');
  assert.deepEqual(read('Silver Hook\nA sharp hook.\n\nRope of Hair\nFifty feet of rope.', { kind: 'items' }).map(d => [d.title, d.d, d.notes.length]), [['Silver Hook', 'A sharp hook.', 1], ['Rope of Hair', 'Fifty feet of rope.', 1]]); assert.equal(read('Dazed\nYou can only move.', { hint: 'conditions' })[0].title, 'Dazed');
  assert.equal(read('| d4 | Rumor |\n|---|---|\n| 1 | A [[Ship|ship]] sank |\n|2–4|2d4 bears|\n\nMore.')[0].rows, '1. A [[Ship|ship]] sank\n2-4. 2d4 bears');
  for (const t of ['', null, 'Oda\nBram\nNell', 'The party rolls.\n2d6 wolves attack\n2 of them flee', 'A rare thing, rare and odd.\n\nIt lasts.', '# A page\n\nHello.']) assert.deepEqual(read(t), []);
  const big = Date.now(); read('A line of a story about the sea, which goes on.\n'.repeat(20000)); assert.ok(Date.now() - big < 4000, 'a whole book is read in time');
});
test('every color scheme is complete and readable, light and dark', async () => {
  const { LOOKS, lookOf } = await import('../js/looks.js'), css = (await import('node:fs')).readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  const lum = h => { const [r, g, b] = (h.length === 4 ? h.slice(1).replace(/./g, '$&$&') : h.slice(1)).match(/../g).map(x => parseInt(x, 16) / 255).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); }, read = t => Object.fromEntries([...t.matchAll(/--(\w+):light-dark\((#\w+),(#\w+)\)/g)].map(m => [m[1], [m[2], m[3]]]));
  const base = read(css.match(/:root\{([^}]*)/)[1]), names = [];
  for (const [k] of LOOKS) {
    const c = read(css.match(new RegExp(`\\[data-look=${k}\\]\\{([^}]*)`))[1]); names.push(Object.keys(c).join());
    for (const i of [0, 1]) { for (const f of ['ink', 'mut', 'blue']) for (const b of ['bg', 'wash']) assert.ok(ratio(c[f][i], c[b][i]) >= 4.5, `${k} ${f} on ${b}`); for (const b of ['rock', 'deep', 'frame']) assert.ok(ratio('#ffffff', c[b][i]) >= 4.5, `${k} white on ${b}`); assert.ok(ratio(base.red[i], c.bg[i]) >= 4.5, k + ' red'); }
  }
  assert.equal(new Set(names).size, 1); assert.equal(names[0].split(',').length, 10); assert.equal(lookOf({ look: 'made up' }), 'blueprint'); assert.equal(lookOf(), 'blueprint');
});

test('voice typing: words fit into what is written, and orders are told apart from words', async () => {
  const { order } = await import('../desktop/orders.mjs'), { fit } = await import('../js/fit.js');
  assert.deepEqual(['New paragraph.', 'Newline', 'new bullet point', 'Scratch that.', 'We cross a new line.', 'The new paragraph', ''].map(order), ['paragraph', 'line', 'bullet', 'scratch', undefined, undefined, undefined]);
  assert.equal(fit('The door opens.', '', ''), 'The door opens.'); assert.equal(fit('The door opens.', 'It is late.', ''), ' The door opens.'); assert.equal(fit('The door opens.', 'It is late.\n- ', ''), 'The door opens.');
  assert.equal(fit('And the door opens.', 'They knock', ''), ' and the door opens.'); assert.equal(fit('Oda opens it.', 'They knock,', ''), ' Oda opens it.'); assert.equal(fit("It's late.", 'They knock,', ''), " It's late.");
  assert.equal(fit('Old.', 'the ', ' harbor'), 'Old'); assert.equal(fit('Old.', 'the ', 'harbor'), 'Old '); assert.equal(fit('Saltmere.', '', '', true), 'Saltmere'); assert.equal(fit('It rains. Oda waits.', '', '', true), 'It rains. Oda waits.');
});

// ---- two campaigns into one
const mixed = () => {
  const e = (id, camp, title, x) => ({ id, kind: 'entry', type: 'place', camp, title, fields: {}, tags: [], alias: '', body: '', created: 1, updated: 5, ...x }), pic = b => ({ blob: b, type: 'image/png' });
  return [{ id: 'aa', kind: 'camp', name: 'Mine', updated: 5, fixes: [{ id: 'f1', a: 'Zolto', b: 'Zalto' }] }, { id: 'bb', kind: 'camp', name: 'Vault', updated: 5, fixes: [{ id: 'f2', a: 'zolto', b: 'X' }, { id: 'f3', a: 'Try', b: 'Triboar' }], unlinked: [{ id: 'btri' }], cal: { months: [] } },
    e('atri', 'aa', 'Triboar', { body: 'Short.', fields: { Region: 'Valley' }, share: true }), e('btri', 'bb', 'triboar', { gm: true, body: 'LONGTEXT\n:::secret\nDEEP\n:::\nTAIL', fields: { region: 'North', Ruler: 'RULED', Climate: 'Polar' }, tags: ['ch2'], img: pic('bpic') }),
    e('aord', 'aa', 'Ordning', { type: 'faction', body: 'One.' }), e('bord', 'bb', 'The Ordning', { type: 'faction', body: 'Two.', fields: { Kind: 'Rank' }, img: pic('opic') }), e('axan', 'aa', "Xantharl's Keep"), e('bxan', 'bb', 'Xantharl’s Keep', { body: 'Inn.' }),
    e('ared', 'aa', 'Red Larch', { type: 'npc' }), e('bred', 'bb', 'Red Larch'), e('bnew', 'bb', 'New Place', { body: 'See [[triboar]], [[Red Larch]] and [[Red Larch|the town]].\n\n![[Ambush]]\n\n| [[Red Larch]] | x |' }),
    { id: 'amap', kind: 'map', camp: 'aa', title: 'Faerun', img: pic('big'), pins: [{ id: 'p1', to: 'atri', x: 1 }], share: true, updated: 5 }, { id: 'bmap', kind: 'map', camp: 'bb', title: 'Sword Coast', img: pic('big'), pins: [{ id: 'p2', to: 'btri', x: 1 }, { id: 'p3', to: 'bnew', x: 2 }], updated: 5 },
    { id: 'apc', kind: 'pc', camp: 'aa', name: 'Jasmina', level: 12, hp: 113, player: '', updated: 5 }, { id: 'bpc', kind: 'pc', camp: 'bb', name: 'Jasmina', level: 6, hp: 10, player: 'Aubrey', notes: 'N', updated: 5 },
    { id: 'aenc', kind: 'enc', camp: 'aa', name: 'Ambush', list: [], updated: 5 }, { id: 'benc', kind: 'enc', camp: 'bb', name: 'Ambush', list: [{ id: 'x', pc: 'bpc', n: 'Jasmina' }], updated: 5 }, { id: 'bses', kind: 'sess', camp: 'bb', title: 'One', use: [{ id: 'u', to: 'btri' }], audio: [{ id: 'q', blob: 'snd' }], updated: 5 }, { id: 'sbses', kind: 'script', camp: 'bb', sess: 'bses', parts: {}, updated: 5 }];
};
const mixIt = (docs, o = {}) => { let n = 0; const p = Mix.plan(docs, 'bb', 'aa'), r = Mix.combine(docs, 'bb', 'aa', { on: new Set(p.pairs.filter(x => x.sure).map(x => x.b.id)), uid: () => 'new' + n++, now: 9, ...o }), by = new Map(docs.map(d => [d.id, d])); for (const [d, at] of r.put) by.set(d.id, { ...d, updated: at }); return { p, r, by }; };
test('combining: what is in both is found by name, other name or picture', () => {
  assert.deepEqual(Mix.plan(mixed(), 'bb', 'aa').pairs.map(p => [p.a.id, p.b.id, p.sure]).sort(), [['amap', 'bmap', true], ['aord', 'bord', true], ['apc', 'bpc', true], ['ared', 'bred', false], ['atri', 'btri', true], ['axan', 'bxan', true]]);
});
test('combining: everything moves, and every reference follows', () => {
  const docs = mixed(), was = JSON.stringify(docs), { by } = mixIt(docs), g = id => by.get(id); assert.equal(JSON.stringify(docs), was, 'nothing given is changed');
  for (const d of by.values()) assert.ok(d.deleted || d.kind === 'camp' || d.camp === 'aa', d.id); assert.equal(g('bb').into, 'aa'); assert.equal(g('btri').into, 'atri');
  assert.deepEqual(g('amap').pins.map(p => p.to), ['atri', 'bnew']); assert.equal(g('amap').alias, 'Sword Coast'); assert.equal(g('benc').list[0].pc, 'apc'); assert.equal(g('bses').use[0].to, 'atri'); assert.equal(g('bses').updated, 5); assert.equal(g('sbses').sess, 'bses');
  assert.deepEqual([g('apc').level, g('apc').hp, g('apc').player, g('apc').notes], [12, 113, 'Aubrey', 'N']); assert.deepEqual(g('aa').fixes.map(f => f.id), ['f1', 'f3']); assert.deepEqual(g('aa').unlinked, [{ id: 'atri' }]); assert.ok(g('aa').cal); assert.equal(g('aa').name, 'Mine');
  assert.equal(g('aord').body, 'One.\n\n## From Vault\n\nTwo.\n'); assert.deepEqual([g('aord').alias, g('aord').fields.Kind, g('aord').img.blob], ['The Ordning', 'Rank', 'opic']); assert.match(g('axan').body, /Inn/); assert.equal(g('axan').alias || '', '');
});
test('combining: a name taken by something else gets a number, and links follow it', () => {
  const { by } = mixIt(mixed()), b = by.get('bnew').body; assert.equal(by.get('bred').title, 'Red Larch 2'); assert.equal(by.get('benc').name, 'Ambush 2');
  assert.equal(b, 'See [[triboar]], [[Red Larch 2|Red Larch]] and [[Red Larch 2|the town]].\n\n![[Ambush 2]]\n\n| [[Red Larch 2]] | x |');
});
test('combining: nothing hidden reaches players through the page it joins', () => {
  for (const both of [true, false]) {
    const docs = mixed(), { by, r } = mixIt(docs, { both }), all = [...by.values()], a = by.get('atri'), site = JSON.stringify([...build(all.filter(d => d.camp === 'aa'), by.get('aa')).files]);
    assert.ok(a.share && site.includes('Short.')); assert.ok(!/LONGTEXT|DEEP|TAIL|RULED|North|Polar|bpic|Sword Coast/.test(site)); assert.equal(a.img, undefined); assert.equal(a.fields.Climate, 'Polar'); assert.equal(a.fields.Region, 'Valley'); assert.deepEqual([by.get(r.made[0]).gm, by.get(r.made[0]).on[0].id], [true, 'atri']);
    if (both) { for (const t of ['LONGTEXT', 'DEEP', 'TAIL', 'RULED', 'North']) assert.ok(a.body.includes(t)); assert.ok(!strip(a.body + 'after').includes('TAIL')); } else assert.equal(a.body, 'Short.');
  }
});
test('combining again adds nothing twice', () => {
  const { by } = mixIt(mixed()), once = by.get('aord').body, docs = [...by.values()].filter(d => d.id !== 'bb' && d.id !== 'bord'), again = mixIt([...docs, ...mixed().filter(d => ['bb', 'bord'].includes(d.id))]); assert.equal(again.by.get('aord').body, once);
});
test('combining can be taken apart, and keeps what was written since', () => {
  const docs = mixed(), { by, r } = mixIt(docs), was = r.put.filter(([d]) => !r.made.includes(d.id)).map(([d, at]) => [docs.find(x => x.id === d.id), at]), undo = () => { const m = new Map(by), o = Mix.apart([...by.values()], { from: 'bb', into: 'aa', was, made: r.made.map(id => [id, 9]) }); for (const [d] of o.put) m.set(d.id, d); for (const id of o.gone) m.delete(id); return m; };
  assert.deepEqual([...undo().values()], docs); by.set('bnew', { ...by.get('bnew'), body: 'LATER', updated: 20 }); by.set('atri', { ...by.get('atri'), body: 'LATER TOO', updated: 20 });
  const m = undo(); assert.deepEqual([m.get('bnew').camp, m.get('bnew').body, m.get('atri').body, m.get('btri').deleted], ['bb', 'LATER', 'LATER TOO', undefined]);
});
test('combining: what another device sends late follows', () => {
  const { by } = mixIt(mixed()); by.set('late', { id: 'late', kind: 'map', camp: 'bb', pins: [{ id: 'z', to: 'btri' }] }); by.set('btri', { ...mixed().find(d => d.id === 'btri'), body: 'EDITED' });
  const { list, home } = Mix.strays([...by.values()]); assert.equal(home('bb'), 'aa'); assert.deepEqual(list.map(d => [d.id, d.camp]).sort(), [['btri', 'aa'], ['late', 'aa']]); by.set('bb', mixed()[1]); assert.equal(Mix.strays([...by.values()]).list.length, 0);
});
test('folders: a tree that holds whatever two devices did to it', () => {
  const T = tree([{ id: 'c', n: 'Inns', up: 'b' }, { id: 'a', n: 'Places 10' }, { id: 'b', n: 'Places 2' }, { id: 'x', n: 'X', up: 'y' }, { id: 'y', n: 'Y', up: 'x' }, { id: 'd', n: 'Deep', up: 'y' }, { id: 'o', n: 'Orphan', up: 'gone' }]);
  assert.deepEqual(T.top.map(f => f.n), ['Orphan', 'Places 2', 'Places 10', 'X']); assert.deepEqual(T.path('d').map(f => f.id), ['x', 'y', 'd']); assert.deepEqual(T.under('x'), ['x', 'y', 'd']); assert.equal(T.all().length, 7); assert.deepEqual(T.path('gone'), []);
  assert.equal(T.twin(' inns ', 'b').id, 'c'); assert.equal(T.twin('inns', 'b', 'c'), undefined); assert.equal(T.twin('inns', null), undefined); assert.deepEqual(tree().top, []);
});
test('folders: made on two devices, both stay', () => {
  const base = { id: 'c', folders: [{ id: 'a', n: 'A', up: null }], updated: 1 }, m = merge(base, { ...base, folders: [{ id: 'a', n: 'Renamed', up: null }], updated: 2 }, { ...base, folders: [...base.folders, { id: 'b', n: 'B', up: 'a' }], updated: 3 });
  assert.deepEqual(m.folders.map(f => f.n).sort(), ['B', 'Renamed']);
});
test('combining joins folders of the same name, and taking it apart puts them back', () => {
  const docs = mixed().map(d => d.id === 'aa' ? { ...d, folders: [{ id: 'f1', n: 'North', up: null }] } : d.id === 'bb' ? { ...d, folders: [{ id: 'f2', n: 'north', up: null }, { id: 'f3', n: 'Inns', up: 'f2' }] } : d.id === 'bnew' ? { ...d, folder: 'f3' } : ['bred', 'btri'].includes(d.id) ? { ...d, folder: 'f2' } : d);
  const { by, r } = mixIt(docs); assert.deepEqual(by.get('aa').folders, [{ id: 'f1', n: 'North', up: null }, { id: 'f3', n: 'Inns', up: 'f1' }]); assert.deepEqual(['bnew', 'bred', 'atri'].map(i => by.get(i).folder), ['f3', 'f1', 'f1']);
  const late = Mix.strays([...by.values(), { id: 'late', kind: 'entry', camp: 'bb', folder: 'f2' }]); assert.equal(late.list[0].folder, 'f1');
  by.set('bred', { ...by.get('bred'), body: 'LATER', updated: 20 }); const was = r.put.filter(([d]) => !r.made.includes(d.id)).map(([d, at]) => [docs.find(x => x.id === d.id), at]), back = new Map(Mix.apart([...by.values()], { from: 'bb', into: 'aa', was, made: [] }).put.map(([d]) => [d.id, d]));
  assert.deepEqual([back.get('bred').folder, back.get('bred').body, back.get('bnew').folder, back.get('aa').folders.length], ['f2', 'LATER', 'f3', 1]);
});
test('the link map stays together however many links there are', () => {
  for (const [count, hubs] of [[60, 2], [500, 6], [500, 60]]) {
    const N = Array.from({ length: count }, () => ({ n: 0 })), E = []; for (let h = 0; h < hubs; h++) for (let i = h + 1; i < count; i++) if (i < hubs || (i + h) % 3) { E.push([N[h], N[i]]); N[h].n++; N[i].n++; }
    settle(N, E); assert.ok(N.every(n => Math.hypot(n.x, n.y) < 1500), `${count} pages, ${E.length} links: ${Math.max(...N.map(n => Math.hypot(n.x, n.y)))}`); assert.ok(new Set(N.map(n => Math.round(n.x / 4) + ',' + Math.round(n.y / 4))).size > count * .8, 'pages stand apart');
  }
  assert.equal(within(9999, 1, -100, 100, 400), 300); assert.equal(within(-9999, 1, -100, 100, 400), 100); assert.equal(within(180, 1, -100, 100, 400), 180);
});
test('random tables: lists read the way people write them', () => {
  const p = (r, d) => { const x = Tab.parse(r, d); return [x.rows.map(y => `${Tab.numbers(y)}=${y.t}`).join('/'), Tab.diceOf(x), x.notes.length]; };
  assert.deepEqual(p('a\n\n- b\n3 wolves'), ['1=a/2=b/3=3 wolves', 'd3', 0]); assert.deepEqual(p('1-3. a\n4) b\nc'), ['1–3=a/4=b/5=c', 'd5', 0]); assert.deepEqual(p('01–50 a\n51–99 b\n00 c'), ['1–50=a/51–99=b/100=c', 'd100', 0]);
  assert.deepEqual(p('| d4 | Rumor |\n|---|---|\n| 1 | A [[Ship|boat]] |\n| 2-4 | B |'), ['1=A [[Ship|boat]]/2–4=B', 'd4', 0]); assert.deepEqual(p('d6 Rumor\n1 a\n2 b\n3-6 c'), ['1=a/2=b/3–6=c', 'd6', 0]); assert.deepEqual(p('| a |\n| b |'), ['1=a/2=b', 'd2', 0]);
  assert.deepEqual(p('2. a\n3-11. b\n12. c'), ['2=a/3–11=b/12=c', '2d6', 0]); assert.deepEqual(p('a\nb\nc', '2d2'), ['2=a/3=b/4=c', '2d2', 0]); assert.deepEqual(p('2d6 wolves\n1.5 miles of fog\n10:30 bell'), ['1=2d6 wolves/2=1.5 miles of fog/3=10:30 bell', 'd3', 0]);
  assert.deepEqual(p('1-3 goblins\n2-5 wolves')[0], '1=1-3 goblins/2=2-5 wolves'); assert.match(Tab.parse('1. a\n1. b\n5. c').notes.join(), /2 to 4.*has 1\./); assert.match(Tab.parse('a\nb\nc', 'd2').notes.join(), /One line can never/); assert.match(Tab.parse('a', 'soup').notes.join(), /cannot be rolled/); assert.equal(Tab.draw({ rows: ' ' }), null);
  for (const [x, r] of [['2d6+3', [5, 15]], ['4d6kh3', [3, 18]], ['d4-1', [0, 3]], ['5', null], ['d1', null]]) assert.deepEqual(Tab.reach(x), r); for (const [, , rows, dice] of Tab.STARTERS) assert.deepEqual(Tab.parse(rows, dice).notes, []);
});
test('random tables: dice and other tables inside a result are rolled, and nothing runs forever', () => {
  const by = { names: { title: 'Names', rows: 'Oda' }, loop: { title: 'Loop', rows: Array(9).fill('[[Loop]]').join(' ') } }, look = n => by[n.toLowerCase()], t = (rows, dice) => Tab.draw({ title: 'T', rows, dice }, look);
  let r = t('3d2 x 1,000 gp for [[Names]] of [[Saltmere|the town]], `1d4`'); assert.match(r.text, /^[3-6],000 gp for Oda of \[\[Saltmere\|the town\]\], `1d4`$/); assert.equal(r.how.length, 3); assert.match(r.how[2], /^Names, d1: 1/);
  assert.equal(t('[[Loop]]').text.includes('[[Loop]]'), true); const seen = new Set(), c = {}; for (let i = 0; i < 3000; i++) { const x = t('1-8. a\n9. b\n10. c'); c[x.text] = (c[x.text] || 0) + 1; seen.add(x.n); } assert.equal(seen.size, 10); assert.ok(c.a > 2200 && c.a < 2600 && c.b > 200); assert.equal(t('5. a', 'd4').text, '');
});
test('combining joins tables that are the same and keeps the others apart', () => {
  const x = (id, camp, rows, o) => ({ id, kind: 'table', camp, title: 'Loot', rows, gm: true, updated: 1, ...o }), docs = [...mixed(), x('at', 'aa', 'a\nb'), x('bt', 'bb', 'a\nc'), x('an', 'aa', 'Oda', { title: 'Names' }), x('bn', 'bb', 'Oda', { title: 'Names' }), { id: 'bnote', kind: 'entry', type: 'note', camp: 'bb', title: 'Odd', body: '![[Loot]]\n\n![[Names]]', updated: 1 }], { by } = mixIt(docs);
  assert.equal(by.get('bt').title, 'Loot 2'); assert.equal(by.get('bnote').body, '![[Loot 2]]\n\n![[Names]]'); assert.ok(by.get('bn').deleted); assert.equal(by.get('at').rows, 'a\nb');
});

test('stat blocks: found in pasted text, with story around them and lines broken or lost', async () => {
  const { read, toText } = await import('../js/stat.js'), { toRule, fromStat } = await import('../js/brew.js'), { OLD } = await import('./stat-samples.mjs'), fs = await import('node:fs');
  const at = OLD.indexOf('Bog Witch'), drake = OLD.slice(0, at).trim(), witch = OLD.slice(at), bare = d => ({ ...d, notes: [] }), [want] = read(drake), one = t => { const l = read(t); assert.equal(l.length, 1); return l[0]; };
  const story = one(`Chapter 3: The Fen\n\nA Large shape moves in the reeds.\n\nTactics. It strikes from below.\n\n${drake}\n\nTreasure\n\nThe drake guards a chest.\n\nArea 4. The old mill\nIt creaks.`); assert.deepEqual(bare(story), want); assert.match(story.notes[0], /^Left out as other text: “Treasure”/);
  assert.deepEqual(one(drake.replace(/\n/g, '\n\n')), want); assert.deepEqual(one(drake.replace('two attacks', 'two at-\ntacks').replace('MIRE', '')), want); assert.deepEqual(one(drake.replace('Mire Drake', 'MIRE DRAKE').replace('\nActions', '\n87\nACTIONS')), want);
  const flat = one('The party wades in. ' + drake.replace(/\n/g, ' ')); assert.deepEqual(bare(flat), want); assert.match(flat.notes[0], /line breaks were lost/); const w = one(witch.replace(/\s+/g, ' ')); assert.deepEqual([w.title, w.ab.cha, w.sv, w.sp, w.ci, w.a.length], ['Bog Witch', 15, { dex: 3, wis: 4 }, '30 ft.', 'Charmed, Poisoned', 2]);
  const n = one(drake.slice(drake.indexOf('Large'))); assert.equal(n.title, ''); assert.equal(n.hp, 60); assert.deepEqual(read(OLD.replace(/\n/g, ' ')).map(d => d.title), ['Mire Drake', 'Bog Witch']);
  assert.deepEqual(read('The Medium creature, neutral evil, falls. Hit Points are restored. Armor Class matters.'), []);
  // every built-in monster in a narrow column with text around it, and as one unbroken line
  const book = JSON.parse(fs.readFileSync(new URL('../data/monsters.json', import.meta.url))), page = m => toText(m).replace(/\*\*(.+?)\.\*\*/g, '$1.').replace(/^#+ /gm, ''), flow = x => JSON.stringify(x)?.replace(/\\n|\s+/g, ' ').replace(/ +/g, ' ');
  const same = m => d => { const c = toRule({ id: 'q', tab: 'monsters', ...fromStat(d, () => 'x') }); return Object.keys(m).every(k => ['i', 'xp'].includes(k) || flow(c[k]) === flow(m[k])); }, good = f => book.filter(m => { const l = read(f(m)); return l.length === 1 && same(m)(l[0]); }).length;
  assert.ok(good(m => `The Camp\nThe party rests.\n\n${page(m).replace(/(?=[^\n]{49})([^\n]{1,48}) /g, '$1\n')}\n\nTreasure\nA chest.`) >= 338); assert.ok(good(m => 'The party rests. ' + page(m).replace(/\s+/g, ' ')) >= 320);
});

test('stat blocks: MCDM pages, with roles, villain actions and mythic actions', async () => {
  const { read, toText } = await import('../js/stat.js'), { toRule, fromRule, fromStat } = await import('../js/brew.js'), { LEAD, MINION } = await import('./stat-samples.mjs'), flat = t => t.replace(/\s+/g, ' '), bare = d => ({ ...d, notes: [] }), [a] = read(LEAD), [m] = read(MINION);
  assert.deepEqual([a.title, a.t, a.cr, a.ro, a.xp, a.notes], ['Ash Regent', 'Humanoid (Human)', '10', 'Leader', undefined, []]); assert.deepEqual(a.vl.map(x => x[0]), ['Villain actions', 'Action 1: Kneel!', 'Action 2: Rain of Ash', 'Action 3: Burn It All']); assert.deepEqual(a.my.map(x => x[0]), ['Mythic actions', 'Blaze']); assert.deepEqual(a.l, []);
  assert.deepEqual(a.tr[1], ['Pact Magic', 'At will: detect magic, light\n3/rest: fireball, fly']); assert.deepEqual([m.title, m.cr, m.ro, m.xp, m.hp, m.notes], ['Ash Duplicate', '8', 'Minion', 485, 15, []]);
  const rest = MINION.split('\n').slice(2).join('\n'); for (const t of [`| ## Ash Duplicate | CR 8 Minion |\n| --- | --- |\n| *Medium Construct, Any Alignment* | 485 XP |\n${rest}`, `CR 8 Minion\nAsh Duplicate\nMedium Construct, Any Alignment\n485 XP\n${rest}`]) assert.deepEqual(read(t), [m]);
  assert.deepEqual(read(`${LEAD}\n${MINION}`), [a, m]); assert.deepEqual(read(`The story ends. ${flat(LEAD)} ${flat(MINION)}`).map(bare), [a, m]);
  // a minion is worth less than its rating says, and that survives a copy and a round trip
  const r = d => toRule({ id: 'q', tab: 'monsters', ...fromStat(d, () => 'x') }); assert.deepEqual([r(m).xp, r(a).xp], [485, 5900]); for (const d of [a, m]) assert.deepEqual(r(read(toText(r(d)))[0]), r(d)); assert.equal(toRule({ id: 'z', tab: 'monsters', ...fromRule('monsters', r(m), () => 'x') }).xp, 485);
  assert.equal(read('Ash Knight\nLevel 3 Elite Brute\nEV 20\nStamina 80\nFree Strike 5\nMight +3 Agility +1 Reason 0 Intuition 0 Presence +1')[0].only, 'steel'); // their own game, not 5e
});
test('stat blocks: a book as Google Drive writes it, companions that grow with a level', async () => {
  const { read } = await import('../js/stat.js'), { DRIVE } = await import('./stat-samples.mjs'), l = read(DRIVE), [w, p] = l, text = Object.fromEntries([...w.tr, ...w.a]);
  assert.deepEqual(l.map(d => [d.title, d.cr, d.ro, d.xp, d.notes]), [['Cinder Warden', '5', 'Brute', 1750, []], ['Cinder Pup Companion', '0', 'Companion', 0, []]]);
  assert.deepEqual([w.sz, w.t, w.al, w.sk, w.dr, w.se], ['Large', 'Fiend (Demon, Category 3)', 'Typically Chaotic Evil', 'Athletics +7, Perception +4, Survival +4', 'cold; bludgeoning, piercing, and slashing from mundane attacks', 'darkvision 60 ft., passive Perception 14']);
  assert.deepEqual(text, { Souls: '2 (1d4)', 'Heat Shimmer': 'Attacks against the warden from farther than 30 feet away have disadvantage.', Brand: '*Melee Weapon Attack:* +7 to hit, reach 5 ft., one target. *Hit:* 13 (2d8 + 4) fire damage. The target is marked until it finishes a rest.', 'Spit Coals (Recharges after a Short Rest)': 'Each creature nearby takes 7 (2d6) fire damage!', 'Utility Spells': 'The warden can cast the following spells (spell save DC 13):\nAt will: *light* (A), *message* (A)' });
  assert.deepEqual([p.ac, p.an, p.hp, p.sv, p.a.map(x => x[0]), p.tr.length], [14, 'natural armor', 10, { dex: 4 }, ['Signature Attack (Bite)', '1st Level: Flare Up! (2 Ferocity)'], 1]); assert.match(p.tr[0][1], /level 1.*12 plus PB.*five times caregiver’s level.*Dex \+2 plus PB/);
  const q = read(DRIVE.replace(/\*+/g, '').replace(/\n\n/g, '\n')); assert.deepEqual(q.map(d => [d.title, d.cr, d.hp, d.tr.length, d.a.map(x => x[0])]), l.map(d => [d.title, d.cr, d.hp, d.tr.length, d.a.map(x => x[0])]), 'the same without the stars');
  const [c] = read('Cinder Pup Companion\n\nCompanion\n\nSmall Beast, Unaligned\n\nArmor Class 12\nHit Points 9\nSpeed 30 ft.\nSTR 9 DEX 15 CON 13 INT 4 WIS 12 CHA 11\nACTIONS\n***Howl.*** The pup calls and 1d4 **cinder**\n**pups** appear, each of which gains:\n• A bark.\n• A bite.'); assert.deepEqual([c.title, c.ro, c.xp, c.a], ['Cinder Pup Companion', 'Companion', 0, [['Howl', 'The pup calls and 1d4 **cinder pups** appear, each of which gains:\n• A bark.\n• A bite.']]]);
});

test('minions: what fells them, attacks together, turns', async () => {
  const F = await import('../js/foes.js');
  assert.deepEqual([F.roleOf('Minion Brute'), F.roleOf('solo'), F.roleOf(''), F.roleOf('Boss')], ['Minion', 'Solo', '', '']);
  assert.ok(F.isMinion({ tr: [['Minion', 'Falls fast.']] }) && !F.isMinion({ ro: 'Brute', tr: [['Minion Lord', '']] }) && !F.isMinion(null));
  assert.deepEqual([F.falls(6, 0, false), F.falls(6, 5, true), F.falls(6, 6, true)], [true, false, true]);
  assert.deepEqual([F.more(13, 6), F.more(8, 6), F.more(13, 5), F.more(6, 6), F.more(0, 6)], [3, 2, 3, 1, 0]);
  const m = (n, d) => ({ a: [[n, d], ['Nap', 'It sleeps.']] }), one = (d, k) => F.together(m('Jab (Group Attack)', d), k)[0];
  assert.deepEqual(one('*Melee Weapon Attack:* +3 to hit, reach 5 ft., one target. *Hit:* 1 piercing damage.', 4), { n: 'Jab', bonus: 7, dmg: '4 piercing damage', rest: '' });
  assert.equal(one('−1 to hit. Hit: 1 piercing damage.', 1).bonus, 0);
  assert.equal(one('+5 to hit. Hit: 2 slashing damage plus 2 acid, cold, or fire damage (its choice), and it slows. The DC equals 10 plus the number of imps who joined the attack. Another takes 2 fire damage.', 3).dmg, '6 slashing damage plus 6 acid, cold, or fire damage (its choice)');
  assert.equal(one('+5 to hit. Hit: 4 fire damage, and it slows. The DC equals 10 plus the number of imps who joined the attack. Another takes 2 fire damage.', 3).rest, 'It slows. The DC equals 13. Another takes 2 fire damage.');
  assert.equal(one('+5 to hit. Hit: 4 fire damage, or 5 fire damage if the target is prone.', 2).dmg, '8 fire damage, or 10 fire damage if the target is prone');
  assert.deepEqual(F.together(m('Jab', '+3 to hit. Hit: 1 piercing damage.'), 2), []);
  const c = (id, k, init) => ({ id, k, init }); assert.deepEqual(F.turns([c(1, 'x', 9), c(2, 'x', 9), c(3, '', 9), c(4, '', 9), c(5, 'x', 4)], x => x.k).map(t => t.l.map(x => x.id)), [[1, 2], [3], [4], [5]]);
});

test('balance by roles and CR', async () => {
  const { balance, HARD } = await import('../js/foes.js'), f = (n, role, cr, k = 1) => Array.from({ length: k }, () => ({ n, role, cr })), four = [5, 5, 5, 5], on = (l, lv = four, k) => { const b = balance(l.flat(), lv, k); return { ...b, word: HARD[b.hard], no: b.tips.filter(t => t.ok === false).map(t => t.t).join(' ') }; };
  let b = on([f('Chief', 'Leader', 5), f('Grunt', 'Minion', .5, 10), f('Wall', 'Soldier', 2, 2)]); assert.deepEqual([b.cr, b.budget, b.cap, b.word, b.points, b.no], [10, [4, 6, 10], 8, 'Hard', 4, '']); assert.deepEqual(b.mix, [['Leader', 1], ['Soldier', 2], ['Minion', 10]]);
  assert.deepEqual([3.9, 4, 6, 8.5, 10.1].map(cr => on([f('A', 'Brute', cr)]).word), ['Trivial', 'Easy', 'Standard', 'Hard', 'Extreme']);
  assert.match(on([f('A', 'Soldier', 1, 4)]).no, /Every foe is a soldier/); assert.match(on([f('A', 'Artillery', 1, 2), f('B', 'Skirmisher', 1)]).no, /stand behind/);
  assert.match(on([f('A', 'Controller', 1, 3), f('B', 'Brute', 1)]).no, /3 controllers/); assert.match(on([f('A', 'Leader', 3), f('C', 'Support', 1), f('B', 'Brute', 1)]).no, /1 leader and 1 support creature/);
  assert.match(on([f('A', 'Brute', 9), f('B', 'Soldier', 1)]).no, /A is above CR 8/); assert.match(on([f('A', 'Brute', .5, 13)]).no, /13 creatures/);
  assert.match(on([f('A', 'Brute', 2), f('B', 'Minion', 1, 4)]).no, /too few/); assert.match(on([f('A', 'Brute', 2), f('B', 'Minion', 4, 21)]).no, /more than five for each/); assert.ok(on([f('A', 'Brute', 2), f('B', 'Minion', 1, 5)]).tips.some(t => t.ok === null && /within 2 CR/.test(t.t)));
  assert.deepEqual([1, 2, 3, 4, 5, 6, 8, 9].map(cr => on([f('S', 'Solo', cr)]).word), ['Trivial', 'Easy', 'Easy', 'Standard', 'Standard', 'Hard', 'Hard', 'Extreme']); assert.equal(on([f('S', 'Solo', 2)], [1, 1, 1, 1]).no, '', 'a low solo may face a lower party');
  assert.equal(on([f('S', 'Solo', 2)], [5, 5, 5, 5, 5, 5]).word, 'Trivial'); assert.match(on([f('S', 'Solo', 6), f('B', 'Brute', 1)]).no, /by itself/);
  b = on([f('Dog', 'Companion', 0), f('B', 'Brute', 2), f('C', 'Soldier', 2)]); assert.deepEqual([b.size, b.level, b.side], [5, 4, 1]); assert.equal(on([f('Dog', 'Companion', 0), f('B', 'Brute', 2)], four, 1).size, 4, 'a beastheart and their companion are one');
  b = on([f('Wolf', '', .25, 3)]); assert.deepEqual([b.plain, b.no], [3, '']); assert.equal(on([f('A', 'Brute', 1)], []).hard, undefined); assert.equal(on([]).hard, undefined);
});
test('rolled details: every culture fills in every kind of page, and facts fit each other', () => {
  assert.equal(new Set(Up.CULTURES.map(c => c.n)).size, Up.CULTURES.length); assert.ok(Up.CULTURES.filter(c => c.real).length >= 15 && Up.CULTURES.filter(c => !c.real).length >= 8);
  const climates = new Set(CLIMATES.map(c => c.n)), set = (type, c, o = {}) => { const r = { type, c, g: 1, folk: '', v: {}, year: 1492, pool: () => [], ...o }; for (const k of Up.facts(type)) r.v[k] = Up.roll(r, k); r.name = Up.roll(r, ''); return r; };
  for (const c of Up.CULTURES) for (const type of Object.keys(TYPES).filter(t => t !== 'note')) for (let i = 0; i < 6; i++) {
    const r = set(type, c); for (const [k, v] of [...Object.entries(r.v), ['name', r.name]]) assert.ok(typeof v === 'string' && v.trim() && !/undefined|NaN|[{}|>=@/\[\]]/.test(k === 'CR' ? v.replace('/', '') : v), `${c.n} ${type} ${k}: ${v}`);
    for (const k of Up.facts(type)) assert.ok(TYPES[type][1].includes(k), `${type} has no fact ${k}`);
    if (type === 'place') { assert.ok(climates.has(r.v.Climate), r.v.Climate); const g = c.gov.find(x => x.startsWith(r.v.Government + '>')); if (g) assert.ok(g.split('>')[1].split('/').some(t => r.v.Ruler.toLowerCase().includes(t.toLowerCase())), `${r.v.Government}: ${r.v.Ruler}`); }
    if (type === 'creature') assert.ok(+r.v.HP > 0 && +r.v.AC > 9);
  }
  const jp = Up.culture('Japanese'), de = Up.culture('German'); assert.ok(jp.s.includes(Up.person(jp).split(' ')[0]), 'the family name comes first'); assert.ok(de.f.includes(set('npc', de).name.split(' ')[0]));
  assert.equal(set('npc', jp, { folk: 'elf' }).v.Ancestry, 'Elf'); assert.match(set('npc', jp, { folk: 'elf' }).v.Languages, /Japanese, Elvish/); assert.match(Up.roll({ type: 'place', c: de, g: null, folk: 'dwarf', v: { Kind: 'Village' }, pool: () => [], year: null }, 'Peoples'), /dwarves/i);
  for (let i = 0; i < 20; i++) { const r = { type: 'npc', c: Up.culture('Polish'), g: null, folk: '', v: {}, pool: k => k === 'Home' ? Array(99).fill('Saltmere') : [], year: null }; assert.ok(!Up.roll(r, 'Role').includes('/')); assert.equal(Up.text(Up.roll({ ...r, pool: () => Array(1e6).fill('Saltmere') }, 'Home')), 'Saltmere'); }
  // two cultures blended
  const both = Up.culture('Japanese + German'), many = (n, f) => Array.from({ length: n }, f), sur = both.parts.map(p => p.s); assert.equal(both.n, 'Japanese + German'); assert.equal(Up.culture('German + German').n, 'German'); assert.equal(Up.culture('German + Nowhere').n, 'German'); assert.equal(Up.culture('Nowhere'), undefined);
  const names = many(300, () => Up.person(both, 1)), jg = names.filter(n => sur[0].includes(n.split(' ')[0]) && de.f.includes(n.split(' ')[1])), gj = names.filter(n => jp.f.includes(n.split(' ')[0]) && sur[1].includes(n.split(' ').slice(1).join(' '))); assert.ok(jg.length > 20 && gj.length > 20, 'names cross over');
  assert.ok(many(200, () => Up.land(both)).some(x => jp.lands[0].some(a => x.startsWith(a)) && de.lands[1].some(b => x.endsWith(b))), 'so do places'); for (const [a, b] of [['Aztec', 'Norse'], ['Drow', 'Arabic'], ['Mulan human', 'Fey court'], ['Shield dwarf', 'Uthgardt human']]) for (const type of Object.keys(TYPES).filter(t => t !== 'note')) for (const [k, v] of Object.entries(set(type, Up.choose(a, b)).v)) assert.ok(v.trim() && !/undefined|NaN|[{}|>=@]/.test(v), `${a} + ${b} ${type} ${k}: ${v}`);
  for (let i = 0; i < 20; i++) { const v = set('place', Up.culture('Shield dwarf + Uthgardt human'), { v: {} }).v; if (!/passing through/.test(v.Peoples)) assert.ok(/shield dwarves/i.test(v.Peoples) && /Uthgardt humans/.test(v.Peoples), v.Peoples); assert.ok(Up.choose('*faerun').faerun); assert.notEqual(Up.choose('', 'German').parts[0].n, 'German'); }
  assert.deepEqual(Up.halves(Up.joined('German', '*faerun')), ['German', '*faerun']); assert.deepEqual(Up.halves('Nowhere'), ['', '']); assert.ok(Up.akin('German', 'Japanese + German') && !Up.akin('German', 'French + Norse') && !Up.akin('', '')); assert.match(set('npc', Up.culture('Sun elf'), { folk: 'elf' }).v.Ancestry, /^Sun elf$/);
  assert.equal(Up.roll({ type: 'event', c: de, v: {}, pool: () => [], year: null }, 'Year'), '', 'no year without a calendar'); assert.equal(Up.can('note', ''), false);
});

test('plans follow the calendar', async () => {
  const M = await import('../js/motion.js'), C = await import('../js/calendar.js'); let i = 0; const raw = C.start('harptos', () => 'x' + ++i), at = n => C.ready({ ...raw, now: C.date(C.ready(raw), n) }), t0 = C.number(C.ready(raw), C.ready(raw).now), d = { id: 'd', title: 'Cult', plan: { ...M.begin(at(t0)), steps: [{ id: 'a', t: 'A', days: 5 }, { id: 'b', t: 'B', days: 10 }, { id: 'c', t: 'C', days: 3 }] } };
  const s = (n, p = d) => M.state(at(t0 + n), p), ats = (n, p) => s(n, p).l.map(x => x.at - t0);
  assert.deepEqual(ats(0), [5, 15, 18]); assert.equal(s(4).cur.id, 'a'); assert.equal(s(4).left, 1); assert.equal(s(5).cur.id, 'b'); assert.equal(s(10).part, .5); assert.equal(s(18).cur, null); assert.equal(s(4).done, 0);
  assert.deepEqual(M.between(at(t0 + 20), [d], t0 + 1, t0 + 16).map(x => x.id), ['a', 'b']);
  const held = { ...d, plan: M.stop(at(t0 + 7), d.plan) }; assert.equal(s(40, held).cur.id, 'b'); assert.ok(s(40, held).held); assert.deepEqual(M.between(at(t0 + 40), [held], t0 + 1, t0 + 41).map(x => x.id), ['a']); assert.equal(M.moving(at(t0 + 40), [held]).length, 0);
  const on = { ...d, plan: M.go(at(t0 + 40), held) }; assert.deepEqual(ats(40, on), [5, 48, 51]); assert.equal(s(40, on).left, 8); // 8 days were left when it stopped
  assert.deepEqual(ats(0, { ...d, plan: M.later(d.plan, 'b', 7) }), [5, 22, 25]); assert.deepEqual(ats(6, { ...d, plan: M.drop(at(t0 + 6), d, 'a') }), [15, 18]); assert.deepEqual(ats(0, { ...d, plan: M.drop(at(t0), d, 'a') }), [10, 13]);
  assert.deepEqual(ats(30, { ...d, plan: M.add(at(t0 + 30), d, { id: 'e', t: 'E', days: 4 }) }), [5, 15, 18, 34]); assert.equal(s(0, { plan: { from: ['?', 'gone', 99], steps: [{ id: 'z', days: 'x' }, null] } }).l.length, 1);
  const { build } = await import('../js/public.js'), camp = { id: 'w', kind: 'camp', name: 'W' }, out = build([camp, { ...d, kind: 'entry', camp: 'w', type: 'faction', share: true, body: 'Hello', fields: {}, plan: { ...d.plan, steps: [{ id: 'a', t: 'Secretplot', sign: 'Secretsign', days: 1 }] } }], camp); assert.doesNotMatch(JSON.stringify([...out.files]), /Secret/);
});

test('merge: two edits to different lines of one text both stay', () => {
  assert.equal(lines('a\nb\nc', 'a\nB\nc', 'a\nb\nc\nd'), 'a\nB\nc\nd'); assert.equal(lines('a\n\nb\n\nc', 'a2\n\nb\n\nc', 'a\n\nb\n\nc2'), 'a2\n\nb\n\nc2'); assert.equal(lines('a\nb\nc', 'b\nc', 'a\nb'), 'b');
  for (const [b, m, t] of [['a\nb\nc', 'a\nB\nc', 'a\nX\nc'], ['', 'x', 'y'], ['a\nb', 'a\nnew1\nb', 'a\nnew2\nb']]) assert.equal(lines(b, m, t), null, 'the same place changed twice is still a clash');
  const long = s => s + ' ' + 'x'.repeat(50), base = { id: 'a', kind: 'entry', body: 'one\ntwo\nthree', fields: { Wants: 'gold' }, l: [{ id: 'i1', body: 'q' }], updated: 1 };
  const r = merge(base, { ...base, body: 'ONE\ntwo\nthree', fields: { Wants: long('mine') }, l: [{ id: 'i1', body: long('m') }], updated: 3 }, { ...base, body: 'one\ntwo\nTHREE', fields: { Wants: long('theirs') }, l: [{ id: 'i1', body: long('t') }], updated: 2 });
  assert.equal(r.body, 'ONE\ntwo\nTHREE'); assert.equal(r.conflicts.length, 2); assert.deepEqual(r.conflicts.map(c => c.text), [long('theirs'), long('t')]);
});
test('merge: a clash remembers where its text belongs', () => {
  const long = s => s + ' ' + 'x'.repeat(50), base = { id: 'a', kind: 'entry', fields: { Wants: 'gold' }, l: [{ id: 'i0', body: 'first' }, { id: 'i1', body: 'q' }], updated: 1 };
  const r = merge(base, { ...base, fields: { Wants: long('mine') }, l: [base.l[0], { id: 'i1', body: long('m') }], updated: 3 }, { ...base, fields: { Wants: long('theirs') }, l: [base.l[0], { id: 'i1', body: long('t') }], updated: 2 }), [f, i] = r.conflicts.map(c => place(r, c));
  assert.equal(f.at, r.fields); assert.equal(f.key, 'Wants'); assert.equal(i.at, r.l[1]); assert.equal(i.key, 'body');
  assert.equal(place({ ...r, l: [r.l[0]] }, r.conflicts[1]), null, 'the item was removed since'); assert.equal(place(r, { key: 'Wants', text: 'x' }), null, 'an older notice only knows the name'); assert.ok(place({ body: 'x' }, { key: 'body', text: 'y' }));
});
test('zip: a backup past 4 GB keeps its list of files', async () => {
  const files = [{ name: 'a.txt', data: 'hello' }, { name: 'dir/b é.txt', data: 'x'.repeat(5000) }, { name: 'c.bin', data: new Blob([new Uint8Array(3000).fill(7)]) }, { name: 'd.txt', data: 'last' }];
  for (const big of [4000, 0]) { const m = await unzip(await zip(files, big)); assert.deepEqual([...m.keys()], files.map(x => x.name)); assert.equal(await (await m.get('d.txt')()).text(), 'last'); assert.equal((await m.get('c.bin')()).size, 3000); assert.equal(await (await m.get('a.txt')()).text(), 'hello'); } // `big` stands in for 4 GB
});
test('random tables: several rolls at once', () => {
  const t = { title: 'T', rows: '1. a\n2. ' }, r = Tab.drawMany(t, 20); assert.equal(r.all.length, 20); assert.equal(r.text.split('\n').filter(l => l === '- a').length, r.all.filter(x => x.n === 1).length); assert.ok(new Set(r.all.map(x => x.n)).size === 2); assert.equal(Tab.drawMany({ rows: 'a' }, 1).text, 'a'); assert.ok(!Tab.drawMany({ rows: '' }, 3));
});
