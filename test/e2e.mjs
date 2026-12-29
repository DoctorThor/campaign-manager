// Runs the app in Chromium: offline use, recording, crash recovery and two-device sync against a stand-in GitHub.
// Needs Playwright (PLAYWRIGHT=/path/to/playwright). SHOTS=dir also saves screenshots.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright'), root = path.resolve(import.meta.dirname, '..'), shots = process.env.SHOTS;
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { let f = new URL(q.url, 'http://x').pathname.replace(/^\/app\//, '/'); if (f.endsWith('/')) f += 'index.html'; f = path.join(root, f); if (!f.startsWith(root) || !fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': MIME[f.split('.').pop()] || 'text/plain' }).end(fs.readFileSync(f)); }).listen(0);
await new Promise(r => srv.on('listening', r)); const URL_ = `http://localhost:${srv.address().port}/app/`;

// A small in-memory GitHub git database
const G = { blobs: new Map(), trees: new Map(), commits: new Map(), head: null, writes: 0 }, sha = b => crypto.createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex'), id = () => crypto.randomBytes(20).toString('hex');
{ const t = id(), c = id(); G.trees.set(t, new Map()); G.commits.set(c, t); G.head = c; }
async function github(route) {
  const q = route.request(), p = new URL(q.url()).pathname.replace('/repos/me/data', ''), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, send = (b, s = 200) => route.fulfill({ status: s, headers: cors, contentType: 'application/json', body: JSON.stringify(b) }); let m;
  if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors }); if (q.headers().authorization !== 'Bearer tok') return send({ message: 'Bad credentials' }, 401);
  if (p === '') return send({ private: true, default_branch: 'main' }); if (q.method() === 'GET' && p === '/git/ref/heads/main') return send({ object: { sha: G.head } });
  if (q.method() === 'GET' && (m = p.match(/^\/git\/commits\/(\w+)/))) return send({ tree: { sha: G.commits.get(m[1]) } });
  if (q.method() === 'GET' && (m = p.match(/^\/git\/trees\/(\w+)/))) return send({ truncated: false, tree: [...G.trees.get(m[1])].map(([path, s]) => ({ path, sha: s, type: 'blob' })) });
  if (q.method() === 'GET' && (m = p.match(/^\/git\/blobs\/(\w+)/))) return route.fulfill({ status: 200, headers: cors, body: G.blobs.get(m[1]) });
  const b = q.postDataJSON(), put = x => { const s = sha(x); G.blobs.set(s, x); return s; }; G.writes++;
  if (p === '/git/blobs') return send({ sha: put(Buffer.from(b.content, 'base64')) }, 201);
  if (p === '/git/trees') { const t = new Map(G.trees.get(b.base_tree)); for (const e of b.tree) { if (e.sha === null) { if (!t.has(e.path)) return send({ message: 'bad' }, 422); t.delete(e.path); } else t.set(e.path, e.sha || put(Buffer.from(e.content))); } const s = id(); G.trees.set(s, t); return send({ sha: s }, 201); }
  if (p === '/git/commits') { const s = id(); G.commits.set(s, b.tree); G.commits.set(s + 'p', b.parents[0]); return send({ sha: s }, 201); }
  if (p === '/git/refs/heads/main') { if (G.commits.get(b.sha + 'p') !== G.head) return send({ message: 'not a fast forward' }, 422); G.head = b.sha; return send({}); }
  return send({ message: 'no route ' + p }, 404);
}
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] }), errors = [];
async function device(o = {}) { const c = await browser.newContext({ permissions: ['microphone'], viewport: { width: 1280, height: 860 }, ...o }); if (o.gh !== false) await c.route('https://api.github.com/**', github); const p = await c.newPage(); p.on('pageerror', e => errors.push(e.stack)); p.on('console', m => m.type() === 'error' && !/ERR_INTERNET|Failed to load/.test(m.text()) && errors.push(m.text())); await p.goto(URL_ + (o.at || '')); return p; }
const act = (p, a, x) => p.locator(`[data-act="${a}"]${x ? `[data-x="${x}"]` : ''}:visible`).first(), step = async (n, f) => { await f(); console.log('ok', n); }, wait = ms => new Promise(r => setTimeout(r, ms));
const shot = async (p, n) => shots && p.screenshot({ path: `${shots}/${n}.png` }), wide = p => p.evaluate(() => document.documentElement.scrollWidth - innerWidth), hrefs = (p, t) => p.locator('main a', { hasText: t }).first();
const synced = p => p.evaluate(async () => { const s = await import('./js/sync.js'); await s.run(); await s.run(); return s.sync.state + s.sync.msg; }), docs = (p, k) => p.evaluate(async k => (await import('./js/store.js')).list(k), k);

try {
  const a = await device();
  await step('example campaign, home', async () => { await act(a, 'sample').click(); await a.waitForSelector('.r-world li'); await shot(a, 'home-laptop'); assert.equal(await wide(a), 0); });
  await step('links, backlinks, secrets', async () => {
    await a.goto(URL_ + '#world'); await hrefs(a, 'Saltmere').click(); await a.waitForSelector('.back'); assert.ok(await a.locator('.back li').count() >= 5); assert.equal(await a.locator('.secret').count(), 1); await shot(a, 'entry-laptop');
    await a.locator('#top [data-act=playerView]').click(); assert.equal(await a.locator('.secret').count(), 0); await a.locator('#top [data-act=playerView]').click();
  });
  await step('edit: autocomplete, autosave, rename updates links', async () => {
    await act(a, 'edit').click(); const t = a.locator('.ta textarea'); await t.press('Control+End'); await t.type('\n\nSee [[Bram'); await a.waitForSelector('#ac button'); await shot(a, 'edit-laptop'); await t.press('Enter'); assert.match(await t.inputValue(), /See \[\[Bram Tolley\]\]$/);
    await a.locator('.head input').fill('Saltmere Harbour'); await act(a, 'doneEdit').click(); await wait(100); assert.ok((await docs(a, 'entry')).find(d => d.title === 'Oda Venn').fields.Home === '[[Saltmere Harbour]]'); assert.equal(await a.locator('h1').innerText(), 'Saltmere Harbour');
  });
  await step('formatting guide keeps what is being written', async () => {
    await act(a, 'edit').click(); const t = a.locator('.ta textarea'), was = await t.inputValue(); await t.press('Control+End'); await t.type(' More'); await act(a, 'fmtHelp').click(); await a.waitForSelector('.fg .secret'); assert.equal(await a.locator('.fg .task').count(), 2); await shot(a, 'guide-laptop');
    await a.setViewportSize({ width: 390, height: 800 }); await shot(a, 'guide-phone'); assert.ok(await a.evaluate(() => { const d = document.querySelector('dialog'); return d.scrollWidth <= d.clientWidth; }), 'guide too wide'); await a.setViewportSize({ width: 1280, height: 800 });
    await a.keyboard.press('Escape'); assert.equal(await t.inputValue(), was + ' More'); await act(a, 'doneEdit').click();
  });
  await step('graph and timeline draw', async () => { await a.goto(URL_ + '#graph'); await wait(200); await shot(a, 'graph-laptop'); await a.goto(URL_ + '#timeline'); assert.equal(await a.locator('.tl li').count(), 2); });
  await step('works offline after a reload', async () => { await a.evaluate(() => navigator.serviceWorker.ready); await a.waitForFunction(() => navigator.serviceWorker.controller); await a.context().setOffline(true); await a.goto(URL_ + '#world'); await a.reload(); await a.waitForSelector('.pl'); await a.goto(URL_ + '#rules'); assert.ok(await a.locator('#rrows li').count() > 100); await a.locator('#rq').fill('owlbear'); await a.locator('#rrows button').first().click(); await a.waitForSelector('.stat'); await shot(a, 'rules-laptop'); });
  let sessUrl;
  await step('record offline, mark, stop, play', async () => {
    await a.goto(URL_ + '#sessions'); await act(a, 'newSess').click(); await act(a, 'recStart').click(); await a.waitForSelector('#bar:not([hidden])'); sessUrl = a.url(); await a.goto(URL_ + '#encs'); await wait(5200); await act(a, 'mark').click(); await a.locator('#mkn').fill('The bell rang'); await a.keyboard.press('Enter'); await shot(a, 'recording-laptop');
    await act(a, 'recPause').click(); await wait(1000); await act(a, 'recPause').click(); await wait(1200); await act(a, 'recStop').click(); await a.waitForSelector('.play'); const s = (await docs(a, 'sess')).find(d => d.audio?.length); assert.equal(s.audio.length, 1); assert.ok(s.audio[0].dur > 6000 && s.audio[0].dur < 8500, 'length ' + s.audio[0].dur); assert.ok(s.audio[0].size > 5000); assert.equal(s.marks[0].n, 'The bell rang');
    await act(a, 'goMark').click(); await wait(900); const at = await a.evaluate(async () => { const r = await import('./js/rec.js'); return [r.position(), r.player.el.paused]; }); assert.ok(at[0] > 300 && !at[1], 'playing ' + at); await act(a, 'play').click(); await shot(a, 'session-laptop');
  });
  await step('a crash mid-recording keeps the audio', async () => {
    await act(a, 'recStart').click(); await wait(9000); const c = a.context(), b = await c.newPage(); await a.close({ runBeforeUnload: false }); b.on('pageerror', e => errors.push(e.stack)); await b.goto(URL_); await b.waitForSelector('.map'); await wait(300);
    const s = (await docs(b, 'sess')).find(d => d.audio?.length); assert.equal(s.audio.length, 2); assert.ok(s.audio[1].dur >= 3500, 'kept ' + s.audio[1].dur); await b.goto(sessUrl); await b.evaluate(async i => { const r = await import('./js/rec.js'); await r.seek(i, 9000); }, s.id); a.next = b;
  });
  const A = a.next; let B;
  await step('party and encounter', async () => {
    await A.goto(URL_ + '#pcs'); await hrefs(A, 'Ilsabet').click(); await A.locator('#hpamt').fill('5'); await A.locator('.hp [value=dmg]').click(); await wait(80); assert.equal((await docs(A, 'pc')).find(p => /Ils/.test(p.name)).hp, 19); await shot(A, 'pc-laptop');
    await A.goto(URL_ + '#encs'); await hrefs(A, 'Under').click(); await shot(A, 'enc-build'); await act(A, 'startEnc').click(); await act(A, 'turn').click(); const li = A.locator('.fight li:not(.ispc)').first(); await li.locator('input[name=n]').fill('4'); await li.locator('[value=dmg]').click(); await wait(80); await li.locator('.who').click(); await A.waitForSelector('.more .stat'); await shot(A, 'enc-laptop'); await act(A, 'openC').click();
    await act(A, 'pickMon').click(); await A.locator('#pq').fill('goblin'); await A.locator('#pkr button').first().click(); await A.locator('#pkr button').first().click(); await A.keyboard.press('Escape'); const e = (await docs(A, 'enc'))[0]; assert.ok(e.list.some(c => / 1$/.test(c.n) && /oblin/.test(c.n)) && e.list.some(c => / 2$/.test(c.n) && /oblin/.test(c.n)), e.list.map(c => c.n).join());
  });
  await step('temporary hit points go first in a fight', async () => {
    const enc = async () => (await docs(A, 'enc'))[0], hit = async (li, k, n) => { await li.locator('input[name=n]').fill(String(n)); await li.locator(`[value=${k}]`).click(); await wait(80); };
    const foe = (await enc()).list.find(c => /oblin.* 1$/.test(c.n)), li = A.locator('.fight li', { has: A.locator(`#t-${foe.id}`) }), now = async () => { const c = (await enc()).list.find(c => c.id === foe.id); return [c.hp, c.temp]; };
    await li.locator('.tmp input').fill('5'); await hit(li, 'dmg', 3); assert.deepEqual(await now(), [foe.max, 2]); assert.equal(await li.locator('.tmp input').inputValue(), '2');
    await hit(li, 'dmg', 6); assert.deepEqual(await now(), [foe.max - 4, 0]); assert.equal(await li.locator('.tmp input').inputValue(), '');
    await li.locator('.tmp input').fill('7'); await hit(li, 'heal', 1); assert.deepEqual(await now(), [foe.max - 3, 7]); // healing leaves them alone
    const cid = (await enc()).list.find(c => c.pc).id, pl = A.locator('.fight li', { has: A.locator(`#t-${cid}`) }), pid = (await enc()).list.find(c => c.id === cid).pc, pc = async () => (await docs(A, 'pc')).find(p => p.id === pid), was = (await pc()).hp;
    await pl.locator('.tmp input').fill('4'); await pl.locator('.tmp input').press('Enter'); await wait(80); assert.equal((await pc()).temp, 4); await hit(pl, 'dmg', 5); assert.deepEqual([(await pc()).hp, (await pc()).temp], [was - 1, 0]); await hit(pl, 'heal', 1);
    await act(A, 'endEnc').click(); await wait(80); assert.deepEqual(await now(), [foe.max, 0]); await A.locator('#toast button').click(); await wait(80); assert.deepEqual(await now(), [foe.max - 3, 7]);
  });
  await step('sync: offline work reaches a second device', async () => {
    await A.evaluate(async () => (await import('./js/store.js')).put({ kind: 'brew', tab: 'monsters', title: 'Mire Drake', cr: '3', hd: '8d10 + 16', a: [{ id: 'bite', n: 'Bite', d: 'Melee Attack Roll: +6, reach 10 ft.' }] })); await A.context().setOffline(false); await A.goto(URL_ + '#options'); await A.locator('#srepo').fill('me/data'); await A.locator('#stok').fill('bad'); await act(A, 'x').count(); await A.locator('[data-form=connect] .go').click(); await A.waitForFunction(() => document.querySelector('#cerr').textContent); assert.match(await A.locator('#cerr').innerText(), /did not accept/); await A.locator('#stok').fill('tok'); await A.locator('[data-form=connect] .go').click(); await A.waitForSelector('[data-act=syncNow]'); assert.equal(await synced(A), 'ok'); await shot(A, 'options-laptop');
    B = await device({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true }); await shot(B, 'welcome-phone'); await B.goto(URL_ + '#options'); await B.locator('#srepo').fill('me/data'); await B.locator('#stok').fill('tok'); await B.locator('[data-form=connect] .go').click(); await B.waitForSelector('.cr'); assert.equal((await docs(B, 'entry')).length, (await docs(A, 'entry')).length); assert.ok(await B.evaluate(async () => (await import('./js/rules.js')).R.monsters.some(m => m.n === 'Mire Drake' && m.hp === 60)), 'homebrew arrives in the rules'); const w = G.writes; assert.equal(await synced(B), 'ok'); assert.equal(G.writes, w, 'an idle sync writes nothing');
  });
  await step('sync: both edit offline, nothing is lost', async () => {
    const edit = (p, t, f) => p.evaluate(async ([t, f]) => { const S = await import('./js/store.js'); const d = S.list('entry').find(x => x.title === t); S.patch(d.id, f); }, [t, f]);
    await edit(A, 'Bram Tolley', { body: 'A'.repeat(60) }); await edit(A, 'Oda Venn', { alias: 'The Harbourmaster' }); await wait(20); await edit(B, 'Bram Tolley', { body: 'B'.repeat(60) }); await edit(B, 'Oda Venn', { tags: ['ally'] });
    assert.equal(await synced(A), 'ok'); assert.equal(await synced(B), 'ok'); assert.equal(await synced(A), 'ok');
    for (const p of [A, B]) { const e = await docs(p, 'entry'), o = e.find(x => x.title === 'Oda Venn'), t = e.find(x => x.title === 'Bram Tolley'); assert.equal(o.alias, 'The Harbourmaster'); assert.deepEqual(o.tags, ['ally']); assert.match(t.body, /^B+$/); assert.match(t.conflicts[0].text, /^A+$/); }
  });
  await step('sync: recording downloads and plays on the second device', async () => { await B.goto(sessUrl); await act(B, 'fetchAudio').click(); await B.waitForFunction(() => !document.querySelector('[data-act=fetchAudio]')); await act(B, 'play').click(); await wait(700); assert.ok(await B.evaluate(async () => (await import('./js/rec.js')).position()) > 200); await act(B, 'play').click(); });
  await step('phone screens fit', async () => { for (const h of ['home', 'world', 'graph', 'players', 'pcs', 'encs', 'sessions', 'maps', 'rules', 'options']) { await B.goto(URL_ + '#' + h); await wait(120); assert.ok(await wide(B) <= 0, h + ' too wide'); await shot(B, h + '-phone'); } for (const k of ['pc', 'enc', 'sess', 'entry']) { const d = (await docs(B, k)).find(x => k !== 'sess' || x.audio?.length); await B.goto(URL_ + '#d-' + d.id); await wait(120); assert.ok(await wide(B) <= 0, k + ' too wide'); await shot(B, 'd-' + k + '-phone'); } await B.goto(URL_ + '#d-' + (await docs(B, 'brew'))[0].id); await act(B, 'edit').click(); await wait(120); assert.ok(await wide(B) <= 0, 'homebrew editor too wide'); await shot(B, 'd-brew-phone'); });
  await step('backup restores on a clean device', async () => { await A.goto(URL_ + '#options'); const [dl] = await Promise.all([A.waitForEvent('download'), act(A, 'backup').click()]), f = await dl.path(), C = await device({ gh: false, viewport: { width: 820, height: 1100 }, at: '#options' }); const [fc] = await Promise.all([C.waitForEvent('filechooser'), act(C, 'restore').click()]); await fc.setFiles({ name: 'b.zip', mimeType: 'application/zip', buffer: fs.readFileSync(f) }); await C.waitForSelector('.r-world li'); assert.equal((await docs(C, 'entry')).length, (await docs(A, 'entry')).length); assert.equal((await docs(C, 'brew')).length, 1); await shot(C, 'home-tablet'); await C.goto(sessUrl); assert.equal(await act(C, 'fetchAudio').count(), 0); await C.goto(URL_ + '#maps');
    const png = fs.readFileSync(path.join(root, 'icons/icon-512.png')); const [mc] = await Promise.all([C.waitForEvent('filechooser'), act(C, 'newMap').click()]); await mc.setFiles({ name: 'Undercroft.png', mimeType: 'image/png', buffer: png }); await C.waitForSelector('.msheet img[src]'); await act(C, 'pinMode').click(); await C.locator('.msheet').click({ position: { x: 300, y: 260 } }); await C.locator('#pn').fill('Oda Venn'); await C.keyboard.press('Enter'); await C.waitForSelector('.pin'); await shot(C, 'map-tablet'); const pc = (await docs(C, 'pc'))[0]; await C.goto(URL_ + '#d-' + pc.id); await shot(C, 'pc-tablet'); });
  assert.deepEqual(errors, []); console.log('no page errors');
} finally { await browser.close(); srv.close(); }
