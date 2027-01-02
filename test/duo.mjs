// Two pages side by side, in Chromium, at the sizes of a foldable phone, a tablet and a laptop. Needs Playwright like
// test/e2e.mjs (PLAYWRIGHT=/path/to/playwright). SHOTS=dir also saves screenshots.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright'), root = path.resolve(import.meta.dirname, '..'), shots = process.env.SHOTS, wait = ms => new Promise(r => setTimeout(r, ms));
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2', wasm: 'application/wasm' };
const srv = http.createServer((q, r) => { let f = new URL(q.url, 'http://x').pathname; if (f.endsWith('/')) f += 'index.html'; f = path.join(root, f); if (!f.startsWith(root) || !fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': MIME[f.split('.').pop()] || 'text/plain' }).end(fs.readFileSync(f)); }).listen(0);
await new Promise(r => srv.on('listening', r)); const URL_ = `http://localhost:${srv.address().port}/`, OPEN = { width: 852, height: 840 }, SHUT = { width: 360, height: 800 }, errors = [];
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
const c = await browser.newContext({ permissions: ['microphone'], viewport: OPEN, hasTouch: true, colorScheme: 'dark', deviceScaleFactor: shots ? 2 : 1 }), p = await c.newPage(); p.setDefaultTimeout(6000); p.on('pageerror', e => errors.push(e.stack)); p.on('console', m => m.type() === 'error' && !/Failed to load/.test(m.text()) && errors.push(m.text()));
const L = p.frameLocator('#side-a'), R = p.frameLocator('#side-b'), act = (w, a, x) => w.locator(`[data-act="${a}"]${x ? `[data-x="${x}"]` : ''}:visible`).first(), step = async (n, f) => { await f(); console.log('ok', n); }, shot = async n => { if (shots) { await wait(300); for (const f of p.frames()) await f.evaluate(() => { document.querySelector('#toast').className = ''; }); await wait(400); await p.screenshot({ path: `${shots}/${n}.png` }); } };
const heads = () => p.locator('.sdh h2').allTextContents(), until = async (f, want) => { let v; for (let i = 0; i < 40; i++) { v = await f(); if (JSON.stringify(v) === JSON.stringify(want)) return; await wait(50); } assert.deepEqual(v, want); }, fold = async s => { await p.setViewportSize(s); await wait(250); };
const ids = (k, t) => p.evaluate(async ([k, t]) => (await import('./js/store.js')).list(k).find(d => !t || (d.title || d.name) === t)?.id, [k, t]), get = id => p.evaluate(async id => (await import('./js/store.js')).docs.get(id), id), link = (w, t) => w.locator('main a:visible', { hasText: t }).first();
// how far the line at the top of a side has moved, by the words that stand there
const topmost = f => f.locator('main').evaluate(m => [...m.querySelectorAll('.md p')].find(e => e.getBoundingClientRect().bottom > 4)?.textContent.slice(0, 12));
try {
  await p.goto(URL_); await act(p, 'sample').click(); await p.waitForSelector('.r-world li'); const salt = await ids('entry', 'Saltmere'), enc = await ids('enc'), oda = await ids('entry', 'Oda Venn');
  await step('a list on the left, and what is tapped on it on the right', async () => {
    await p.goto(URL_ + '#world'); await p.waitForSelector('#plist'); await act(p, 'duo').click(); await R.locator('.blank').waitFor(); await until(heads, ['World', 'Empty']);
    await link(L, 'Saltmere').click(); await until(heads, ['World', 'Saltmere']); assert.equal(await p.locator('#nav .on').innerText(), 'World'); await shot('1-list-and-page');
    const [a, b] = [await p.locator('#side-a').boundingBox(), await p.locator('#side-b').boundingBox()]; assert.ok(a.x + a.width < OPEN.width / 2 - 5 && b.x > OPEN.width / 2 + 5, 'nothing on the fold');
  });
  await step('a link on the page that is not pinned opens in its own place, and Back takes one step at a time', async () => {
    await link(R, 'Tidebound').click(); await until(heads, ['World', 'Tidebound']); await p.goBack(); await until(heads, ['World', 'Saltmere']); await p.goForward(); await until(heads, ['World', 'Tidebound']);
  });
  await step('a pinned fight keeps its place while stat blocks and sheets open beside it', async () => {
    await p.locator('#nav .n-encs').click(); await link(R, 'Under the chapel').click(); await until(heads, ['World', 'Under the chapel']); await act(p, 'duoPin', 'b').click(); await act(R, 'startEnc').click(); await R.locator('.round').waitFor();
    await R.locator('.who', { hasText: 'Cultist Fanatic' }).click(); await until(heads, ['Cultist Fanatic', 'Under the chapel']); await L.locator('.stat').waitFor(); assert.equal(await R.locator('.stat').count(), 0); assert.ok(await R.locator('.chips').count()); await shot('2-fight-and-stat-block');
    await act(L, 'roll').click(); await L.locator('#toast.on').waitFor(); const hp = R.locator('.ispc'); await hp.locator('.who').first().click(); await L.locator('.vital').waitFor();
    const pc = await p.evaluate(() => cm.duo.D.a.h.slice(2)), was = (await get(pc)).hp; await R.locator(`.ispc form input`).first().fill('3'); await R.locator('.ispc form .bad').first().click(); await until(async () => (await get(pc)).hp, was - 3); await until(() => L.locator('.hp>b').innerText().then(t => +t.split('/')[0]), was - 3);
  });
  await step('the same page on both sides stays the same while it is written', async () => {
    await act(p, 'duoPin', 'b').click(); for (const w of [L, R]) { await w.locator('main').click({ position: { x: 5, y: 5 } }); await p.evaluate(id => cm.duo.nav(cm.duo.target(), 'd-' + id), salt); } await until(heads, ['Saltmere', 'Saltmere']);
    await act(L, 'edit').click(); const box = L.locator(`#f-${salt}-body`); await box.press('Control+End'); await box.pressSequentially('\n\nA lighthouse nobody lit.'); await R.locator('main', { hasText: 'A lighthouse nobody lit.' }).waitFor();
  });
  await step('typing goes on while the phone is folded and opened again', async () => {
    const box = L.locator(`#f-${salt}-body`); await box.pressSequentially(' Half a sen'); await fold(SHUT); assert.ok(await p.locator('#side-a').isVisible() && !await p.locator('#side-b').isVisible()); await shot('3-folded'); assert.ok(await box.evaluate(e => e.scrollTop > 0), 'the cursor is in sight'); await p.keyboard.type('tence'); await fold(OPEN); await p.keyboard.type(' more');
    assert.match(await box.inputValue(), /nobody lit\. Half a sentence more$/); await act(L, 'doneEdit').click(); await until(async () => /Half a sentence more$/.test((await get(salt)).body), true);
  });
  await step('folding keeps the line that was at the top', async () => {
    await p.evaluate(async id => { const S = await import('./js/store.js'); S.patch(id, { body: Array.from({ length: 60 }, (_, i) => `Para ${i}. ` + 'The tide takes what it is owed and gives back what it likes. '.repeat(3 + i % 4)).join('\n\n') }); }, oda);
    await p.evaluate(id => cm.duo.nav('b', 'd-' + id), oda); await R.locator('.md p').nth(50).waitFor(); await R.locator('.md p').nth(30).evaluate(e => e.scrollIntoView()); await wait(300); const at = await topmost(R); assert.match(at, /Para \d\d/);
    await fold(SHUT); assert.equal(await topmost(R), at); await fold(OPEN); assert.equal(await topmost(R), at);
    await act(p, 'duoClose', 'a').click(); await p.waitForSelector('#duo', { state: 'hidden' }); await wait(200); const here = () => p.evaluate(() => [...document.querySelectorAll('.md p')].find(e => e.getBoundingClientRect().bottom > 62)?.textContent.slice(0, 12)); assert.equal(await here(), at, 'closing one side keeps the place on the other');
    await wait(200); await fold(SHUT); assert.equal(await here(), at, 'one page alone'); await fold(OPEN); assert.equal(await here(), at); await act(p, 'duo').evaluate(e => e.click()); await L.locator('.md p').first().waitFor(); await wait(200); assert.equal(await topmost(L), at, 'so does opening a second page');
  });
  await step('folded: a tap on the pinned page shows the other one, and Back returns', async () => {
    await p.evaluate(() => cm.duo.nav('a', 'world')); await until(heads, ['World', 'Empty']); await fold(SHUT); await link(L, 'Saltmere').click(); await until(() => p.locator('#side-b').isVisible(), true); assert.equal(await p.locator('#side-a').isVisible(), false);
    await p.goBack(); await until(() => p.locator('#side-a').isVisible(), true); await act(p, 'duoFlip').click(); await until(() => p.locator('#side-b').isVisible(), true); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await act(p, 'duoFlip').click(); await fold(OPEN);
  });
  await step('a new page from a pinned list opens beside it, ready to write, and deleting it works', async () => {
    await act(L, 'newMenu').click(); await L.locator('#dlg input[name=how][value="0"]').check(); await act(L, 'createAs').or(act(L, 'newEntry')).first().click(); await R.locator('.edit').waitFor(); await wait(150); await p.keyboard.type('The Tin Gull'); await until(async () => !!await ids('entry', 'The Tin Gull'), true); await until(heads, ['World', 'The Tin Gull']); await L.locator('main a', { hasText: 'The Tin Gull' }).waitFor();
    await act(R, 'doneEdit').click(); await act(R, 'edit').click(); await act(R, 'del').click(); await until(heads, ['World', 'World']); await R.locator('#toast button').click(); await until(heads, ['World', 'The Tin Gull']);
  });
  await step('the top bar works on the side that is not pinned, and player view reaches both', async () => {
    await act(p, 'search').click(); await R.locator('#pal').fill('saltm'); await R.locator('#palr a').first().click(); await until(heads, ['World', 'Saltmere']); await act(p, 'playerView').click(); await until(() => R.locator('.head [data-act=edit]').count(), 0); await until(() => L.locator('.head [data-act=foldNew]').count(), 0); await act(p, 'playerView').click(); await act(L, 'foldNew').waitFor();
  });
  await step('recording runs in the window while both sides change', async () => {
    const s = await ids('sess'); await p.evaluate(id => cm.duo.nav('b', 'd-' + id), s); await R.locator('[role=tab]', { hasText: 'During' }).click(); await act(R, 'recStart').click(); await p.waitForSelector('#bar:not([hidden])'); await R.locator('.onair').waitFor(); const [f, b] = [await p.locator('#side-b').boundingBox(), await p.locator('#bar').boundingBox()]; assert.ok(f.y + f.height <= b.y + 1, 'the bar covers nothing'); await shot('4-recording');
    await p.evaluate(() => cm.duo.nav('b', 'maps')); await wait(1200); await act(p, 'mark').click(); await R.locator('#mkn').fill('The bell'); await R.locator('#dlg .go').click(); await act(p, 'recStop').click(); await p.waitForSelector('#bar', { state: 'hidden' }); await until(async () => (await get(s)).audio.length, 1); assert.equal((await get(s)).marks.at(-1).n, 'The bell'); await act(R, 'play').click(); await until(() => p.evaluate(() => cm.parts.rec.player.sess), s);
  });
  await step('another campaign opens on both sides', async () => {
    await p.evaluate(async () => { const S = await import('./js/store.js'); S.put({ kind: 'camp', id: 'campother0001', name: 'Other' }); }); await p.evaluate(id => cm.duo.nav('a', 'd-' + id), salt); await p.evaluate(() => cm.duo.nav('b', 'options')); await act(R, 'pickCamp', 'campother0001').click(); await until(heads, ['Home', 'Home']); assert.match(await p.locator('.camp').innerText(), /Other/);
    await p.evaluate(() => cm.duo.nav('b', 'options')); await R.locator('[data-act=pickCamp]:not([data-x=campother0001])').first().click(); await until(heads, ['Home', 'Home']); await link(L, /^Saltmere$/).click(); await until(heads, ['Home', 'Saltmere']);
  });
  await step('both pages are there after a restart, also with no connection', async () => {
    await p.evaluate(() => navigator.serviceWorker.ready); await wait(500); const q = await c.newPage(); await p.close(); await c.setOffline(true); await q.goto(URL_); q.setDefaultTimeout(6000); await q.frameLocator('#side-b').locator('h1', { hasText: 'Saltmere' }).waitFor(); assert.deepEqual(await q.locator('.sdh h2').allTextContents(), ['Home', 'Saltmere']); assert.equal(await q.locator('[data-x=a].stay').getAttribute('aria-pressed'), 'true');
    for (const [n, width, height] of [['5-tablet', 1280, 800], ['6-laptop', 1440, 860], ['7-fold-upright', 690, 829]]) { await q.setViewportSize({ width, height }); await wait(200); assert.ok(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), n); for (const s of 'ab') assert.ok(await q.evaluate(s => { const d = document.querySelector('#side-' + s).contentDocument.documentElement; return d.scrollWidth <= d.clientWidth; }, s), n + s); if (shots) { await wait(500); await q.screenshot({ path: `${shots}/${n}.png` }); } }
  });
  await step('each stand-in has everything of the part it stands in for', async () => {
    const q = c.pages()[0], side = q.frames().find(f => /side\.html/.test(f.url())), names = f => f.evaluate(async () => { const out = []; for (const k of ['store', 'rec', 'sync', 'scribe', 'folder', 'rules', 'host']) out.push(...Object.keys(await import(`./js/${k}.js`)).map(x => k + '.' + x)); return out.sort(); });
    await c.setOffline(false); assert.deepEqual(await names(side), await names(q.mainFrame()));
  });
  assert.deepEqual(errors, []); console.log('all well');
} catch (e) { console.log(e.stack.slice(0, 1500), errors.slice(0, 5)); await c.pages()[0]?.screenshot({ path: (shots || '/tmp') + '/failed.png' }); process.exitCode = 1; } finally { await browser.close(); srv.close(); }
