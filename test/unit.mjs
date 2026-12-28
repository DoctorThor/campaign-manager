import assert from 'node:assert/strict'; import test from 'node:test';
import { merge } from '../js/merge.js'; import { render, links, inline } from '../js/md.js'; import { roll } from '../js/dice.js'; import { zip, unzip } from '../js/zip.js';
const b = { id: 'a', kind: 'entry', title: 'T', body: 'base', updated: 1, l: [{ id: 'x', v: 1 }, { id: 'y', v: 1 }], o: { p: 1, q: 1 } };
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
