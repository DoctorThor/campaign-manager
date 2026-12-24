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
