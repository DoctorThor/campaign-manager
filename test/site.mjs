// Shares pages in the app, publishes to a stand-in GitHub, then opens the website that arrived there.
// PLAYWRIGHT=/path/to/playwright. SHOTS=dir saves screenshots. AXE=/path/to/axe.min.js also runs an accessibility check.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright'), root = path.resolve(import.meta.dirname, '..'), shots = process.env.SHOTS, AXE = process.env.AXE;
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', woff2: 'font/woff2' };
const newRepo = (priv, empty) => { const r = { priv, blobs: new Map(), trees: new Map(), commits: new Map(), head: null, writes: 0, pages: false }; if (!empty) { r.trees.set('t0', new Map()); r.commits.set('c0', { tree: 't0', parents: [] }); r.head = 'c0'; } return r; };
const repos = { data: newRepo(true), site: newRepo(false, true), used: newRepo(false) };
const sha = b => crypto.createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex'), id = () => crypto.randomBytes(20).toString('hex'), store = (g, b) => { const s = sha(b); g.blobs.set(s, b); return s; };
repos.used.trees.get('t0').set('thesis.docx', store(repos.used, Buffer.from('x')));
async function github(route) {
  const q = route.request(), [, , , name, ...rest] = new URL(q.url()).pathname.split('/'), p = '/' + rest.join('/'), g = repos[name], cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, send = (b, s = 200) => route.fulfill({ status: s, headers: cors, contentType: 'application/json', body: JSON.stringify(b) }), get = q.method() === 'GET'; let m;
  if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors }); if (!g) return send({ message: 'Not Found' }, 404);
  if (p === '/') return send({ private: g.priv, default_branch: 'main', has_pages: g.pages });
  if (get && p === '/git/ref/heads/main') return g.head ? send({ object: { sha: g.head } }) : send({ message: 'Git Repository is empty.' }, 409);
  if (get && (m = p.match(/^\/git\/commits\/(\w+)/))) return send({ tree: { sha: g.commits.get(m[1]).tree } });
  if (get && (m = p.match(/^\/git\/trees\/(\w+)/))) return send({ truncated: false, tree: [...g.trees.get(m[1])].map(([path, s]) => ({ path, sha: s, type: 'blob' })) });
  if (get && (m = p.match(/^\/git\/blobs\/(\w+)/))) return route.fulfill({ status: 200, headers: cors, body: g.blobs.get(m[1]) });
  const b = q.postDataJSON(); g.writes++;
  if (p.startsWith('/contents/')) { const t = id(), c = id(); g.trees.set(t, new Map([[p.slice(10), store(g, Buffer.from(b.content, 'base64'))]])); g.commits.set(c, { tree: t, parents: [] }); g.head = c; return send({}, 201); }
  if (!g.head) return send({ message: 'Git Repository is empty.' }, 409);
  if (p === '/git/blobs') return send({ sha: store(g, Buffer.from(b.content, 'base64')) }, 201);
  if (p === '/git/trees') { const t = new Map(g.trees.get(b.base_tree)); for (const e of b.tree) { if (e.sha && !g.blobs.has(e.sha)) return send({ message: 'no blob' }, 422); t.set(e.path, e.sha || store(g, Buffer.from(e.content))); } const s = id(); g.trees.set(s, t); return send({ sha: s }, 201); }
  if (p === '/git/commits') { const s = id(); g.commits.set(s, b); return send({ sha: s }, 201); }
  if (p === '/git/refs/heads/main') { if (!b.force && !g.commits.get(b.sha).parents.includes(g.head)) return send({ message: 'not a fast forward' }, 422); g.head = b.sha; return send({}); }
  return send({ message: 'no route ' + p }, 404);
}
const live = () => repos.site.trees.get(repos.site.commits.get(repos.site.head).tree), file = f => repos.site.blobs.get(live().get(f)), everything = () => [...live()].map(([f, s]) => f + '\n' + (/webp|woff2/.test(f) ? '' : repos.site.blobs.get(s))).join('\n');
const srv = http.createServer((q, r) => { let u = decodeURIComponent(new URL(q.url, 'http://x').pathname), b; if (u.endsWith('/')) u += 'index.html'; if (u.startsWith('/site/')) b = repos.site.head && file(u.slice(6)); else { const f = path.join(root, u.replace(/^\/app\//, '/')); b = f.startsWith(root) && fs.existsSync(f) && fs.readFileSync(f); } if (!b) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': MIME[u.split('.').pop()] || 'text/plain' }).end(b); }).listen(0);
await new Promise(r => srv.on('listening', r)); const HOST = `http://localhost:${srv.address().port}`, APP = HOST + '/app/', SITE = HOST + '/site/';
const browser = await chromium.launch(), errors = [], watch = p => { p.on('pageerror', e => errors.push(e.stack)); p.on('console', m => m.type() === 'error' && !/Failed to load/.test(m.text()) && errors.push(m.text())); return p; };
const step = async (n, f) => { await f(); console.log('ok', n); }, shot = async (p, n) => { if (shots) { await p.waitForTimeout(200); await p.screenshot({ path: `${shots}/${n}.png` }); } };
try {
  const c = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: shots ? 2 : 1, colorScheme: 'dark', permissions: ['clipboard-read', 'clipboard-write'], serviceWorkers: 'block' }); await c.route('https://api.github.com/**', github);
  const a = watch(await c.newPage()), act = (n, x) => a.locator(`[data-act="${n}"]${x ? `[data-x="${x}"]` : ''}:visible`).first(), go = async h => { await a.evaluate(h => { location.hash = h; }, h); await a.waitForTimeout(120); }, docs = k => a.evaluate(async k => (await import('./js/store.js')).list(k), k), named = async t => (await docs('entry')).find(d => d.title === t), check = async () => { await go('players'); await act('pubCheck').click(); await a.waitForSelector('#dlg[open] [data-act=pubGo], #dlg[open] .conf, .err:not(:empty)'); }, publish = async () => { await act('pubGo').click(); await a.waitForFunction(() => /Published/.test(document.querySelector('#toast').textContent)); };
  await a.goto(APP); await act('sample').click(); await a.waitForSelector('.r-world li');
  await step('nothing is shared until it is marked', async () => { await go('players'); assert.match(await a.locator('main').innerText(), /connect sync first/); assert.match(await a.locator('main').innerText(), /None yet/); });
  await step('connect, and refuse repositories that would lose something', async () => {
    await go('options'); await a.locator('#srepo').fill('me/data'); await a.locator('#stok').fill('tok'); await a.locator('[data-form=connect] .go').click(); await a.waitForSelector('[data-act=unsync]'); await go('players'); await shot(a, 'app-setup');
    for (const [r, why] of [['me/data', /private campaign data/], ['me/used', /other files/], ['me/nope', /not found/]]) { await a.locator('#wrepo').fill(r); await a.locator('[data-form=site] .go').click(); await a.waitForFunction(() => document.querySelector('#werr').textContent); assert.match(await a.locator('#werr').innerText(), why); }
    assert.equal(repos.used.writes, 0); await a.locator('#wrepo').fill('https://github.com/me/site'); await a.locator('[data-form=site] .go').click(); await a.waitForSelector('[data-act=pubCheck]');
  });
  const png = fs.readFileSync(process.env.PIC || path.join(root, 'icons/icon-512.png'));
  await step('sharing shows first what players will see', async () => {
    const o = await named('Oda Venn'); await go('d-' + o.id); await act('share').click(); const seen = () => a.locator('.seen').innerText(); assert.ok(!/one more season|paying the/.test(await seen())); assert.match(await a.locator('.share').innerText(), /Saltmere is not shared/); await shot(a, 'app-share');
    await a.locator('[data-k=Wants]').check(); assert.match(await seen(), /one more season/); await a.locator('[data-k=Wants]').uncheck(); assert.ok(!/one more season/.test(await seen())); await act('shareYes').click();
    for (const t of ['Saltmere', 'The Lantern Eel', 'Silence the bell', 'The Night of the Bell', 'Saltmere is founded']) { await go('d-' + (await named(t)).id); await act('share').click(); await act('shareYes').click(); }
    await go('maps'); const [fc] = await Promise.all([a.waitForEvent('filechooser'), act('newMap').click()]); await fc.setFiles({ name: 'The north shore.png', mimeType: 'image/png', buffer: png }); await a.waitForSelector('.msheet img[src]');
    await a.evaluate(async () => { const S = await import('./js/store.js'), m = S.list('map')[0], at = t => S.list('entry').find(d => d.title === t).id; S.patch(m.id, { pins: [{ id: 'aaaa', x: 40, y: 45, to: at('Saltmere') }, { id: 'bbbb', x: 70, y: 70, to: at('Bram Tolley') }] }); }); await act('share').click(); assert.match(await a.locator('.seen').innerText(), /Pins: Saltmere\./); await act('shareYes').click();
  });
  await step('publish, with a last look', async () => {
    await check(); assert.equal(repos.site.writes, 0); const t = await a.locator('#dlg').innerText(); assert.match(t, /New for players 7/); assert.match(t, /Bram Tolley/); assert.match(t, /One step left on GitHub/); await shot(a, 'app-check'); await publish(); await shot(a, 'app-published');
    const all = everything(); for (const w of ['one more season', 'Counts things', 'paying the', 'rings once', 'Mother Silt', 'berth on any', 'example"', 'secret', 'Ilsabet']) assert.ok(!all.includes(w), w + ' got out'); assert.deepEqual(repos.site.commits.get(repos.site.head).parents, []); repos.site.pages = true;
  });
  const v = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: shots ? 2 : 1 }), s = watch(await v.newPage()), axe = async (p, n) => { if (!AXE) return; await p.evaluate(fs.readFileSync(AXE, 'utf8')); const r = await p.evaluate(() => axe.run({ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] })); assert.deepEqual(r.violations.map(x => x.id + ' ' + x.nodes.map(y => y.html.slice(0, 120))), [], n); };
  const towns = async () => `${SITE}p/${(await named('Saltmere')).id}.html`, oda = (await named('Oda Venn')).id, map = (await docs('map'))[0].id;
  await step('the website reads well on a laptop', async () => {
    await s.goto(SITE); await shot(s, 'site-home'); await axe(s, 'home'); await s.locator('#q').fill('harbour'); await s.waitForSelector('#hits li'); assert.ok(await s.locator('#hits li').count() >= 2); await shot(s, 'site-search'); await axe(s, 'search'); await s.locator('#q').fill('tidebound wear knotted'); await s.waitForFunction(() => /No page/.test(document.querySelector('#count').textContent));
    await s.goto(await towns()); await shot(s, 'site-page'); await axe(s, 'page'); await s.locator('#q').fill('bell'); await s.keyboard.press('Enter'); await s.waitForSelector('#hits li'); await s.goto(`${SITE}p/${map}.html`); assert.equal(await s.locator('.pin').count(), 1); assert.ok(await s.evaluate(() => document.querySelector('.sheet img').naturalWidth > 0)); await shot(s, 'site-map'); await axe(s, 'map'); await s.goto(SITE + 'timeline.html'); assert.equal(await s.locator('.time li').count(), 2); await shot(s, 'site-timeline'); await axe(s, 'timeline');
    await s.goto(await towns()); await s.locator('.theme').click(); await shot(s, 'site-light'); await axe(s, 'light page'); await s.goto(SITE); assert.equal(await s.evaluate(() => document.documentElement.dataset.theme), 'light'); await axe(s, 'light home'); await s.keyboard.press('Tab'); assert.equal(await s.evaluate(() => document.activeElement.className), 'skip');
  });
  await step('on a phone, and with scripts off', async () => {
    const m = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: shots ? 3 : 1 }), p = watch(await m.newPage()); for (const [n, u] of [['home', SITE], ['page', await towns()], ['oda', `${SITE}p/${oda}.html`], ['map', `${SITE}p/${map}.html`], ['timeline', SITE + 'timeline.html']]) { await p.goto(u); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), n + ' too wide'); await shot(p, 'phone-' + n); }
    const off = await browser.newContext({ javaScriptEnabled: false }), o = await off.newPage(); await o.goto(SITE); await o.locator('#all a', { hasText: 'Oda Venn' }).click(); assert.equal(await o.locator('h1').innerText(), 'Oda Venn');
  });
  await step('taking a page back removes every trace of it', async () => {
    await go('d-' + oda); await act('toggleGm').count(); await act('share').click(); await act('unshare').click(); await check(); const t = await a.locator('#dlg').innerText(); assert.match(t, /Taken out 1\s+Oda Venn/); assert.match(t, /Oda Venn is not shared/); await shot(a, 'app-taken-out'); const n = repos.site.blobs.size; await publish(); assert.ok(!live().has(`p/${oda}.html`)); assert.ok(!everything().includes(oda)); assert.deepEqual(repos.site.commits.get(repos.site.head).parents, []);
    await check(); assert.match(await a.locator('#dlg').innerText(), /No page has changed/); await a.keyboard.press('Escape');
  });
  await step('a marker that was not understood stops publishing', async () => { const e = await named('The Lantern Eel'); await a.evaluate(async i => (await import('./js/store.js')).patch(i, { body: ':::gm\nTrapdoor\n:::' }), e.id); const w = repos.site.writes; await check(); assert.match(await a.locator('#dlg').innerText(), /Nothing can be published yet/); assert.equal(await a.locator('[data-act=pubGo]').count(), 0); assert.equal(repos.site.writes, w); });
  assert.deepEqual(errors, []); console.log('no page errors');
} finally { await browser.close(); srv.close(); }
