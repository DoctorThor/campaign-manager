// Plans that move with the calendar, in the real desktop program and then at phone size. SHOTS=dir saves screenshots.
import { _electron } from 'playwright'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http'; import assert from 'node:assert/strict';
const root = path.resolve(import.meta.dirname, '..'), shots = process.env.SHOTS, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cm-')), errors = [], wait = ms => new Promise(r => setTimeout(r, ms)), step = async (n, f) => { await f(); console.log('ok', n); };
const watch = p => { p.setDefaultTimeout(6000); p.on('pageerror', e => errors.push(e.stack)); p.on('console', m => m.type() === 'error' && errors.push(m.text())); };
const on = p => ({ act: (a, x) => p.locator(`[data-act="${a}"]${x ? `[data-x="${x}"]` : ''}:visible`).first(), shot: async n => { if (shots) { await wait(300); await p.screenshot({ path: `${shots}/${n}.png` }); } }, goto: async h => { await p.evaluate(h => { location.hash = h; }, h); await wait(150); }, main: () => p.locator('#main').innerText() });
const seed = p => p.evaluate(async () => { // three made-up plans at different points
  const S = await import('./js/store.js'), C = await import('./js/calendar.js'), c = C.ready(S.list('camp')[0].cal), n = C.number(c, c.now), by = t => S.list('entry').find(d => d.title === t), plan = (ago, l, hold) => ({ from: C.date(c, n - ago), hold: hold ? c.now : null, steps: l.map(([t, days, sign = '']) => ({ id: S.uid(), t, days, sign })) });
  S.patch(by('Tidebound').id, { plan: plan(16, [['They bribe the night watch', 5, 'The seawall lamps go out an hour early'], ['They cut the chapel bell from its rope', 8, 'The chapel no longer rings the hours'], ['Divers reach [[The Lantern Eel]] through its cellar', 6, 'Wet footprints in the inn, all of them bare'], ['They raise the bell under [[Saltmere]]', 10, 'Every dog in town howls at once']]) });
  S.patch(by('Oda Venn').id, { plan: plan(2, [['She sells her brother’s boat to pay the [[Tidebound]]', 4, 'A boat with a fresh coat of paint and a new name'], ['She confesses, or runs', 20]]) }); S.patch(by('Bram Tolley').id, { plan: plan(3, [['He finds a berth on a ship going south', 9]], true) });
  return { bell: by('Tidebound').id, oda: by('Oda Venn').id, bram: by('Bram Tolley').id, place: by('The Lantern Eel').id, sess: S.list('sess')[0].id };
});
const app = await _electron.launch({ colorScheme: null, cwd: root, args: [...(process.platform === 'linux' ? ['--no-sandbox'] : []), ...(process.env.SCALE ? ['--force-device-scale-factor=' + process.env.SCALE] : []), '.'], env: { ...process.env, CM_TEST: dir } }), p = await app.firstWindow(); watch(p);
const { act, shot, goto, main } = on(p); let server;
try {
  await p.waitForSelector('.map'); await act('sample').click(); await p.waitForSelector('.camp'); const ids = await seed(p), get = id => p.evaluate(async id => (await import('./js/store.js')).docs.get(id), id);
  await step('a plan is written one step after another', async () => {
    await goto('plans'); await p.locator('#pnw').fill('The Lantern Eel'); await p.locator('.planadd button').click(); await p.locator('#pst').fill('The eels in the tank stop glowing'); await p.locator('#psd').fill('3'); await shot('3-writing'); await p.locator('button[value=more]').click();
    await p.waitForFunction(() => document.querySelector('#dlg h2')?.textContent === 'The next step'); await p.locator('#pst').fill('The tank is empty'); await p.locator('#psd').fill('2'); await p.locator('#dlg .go').click(); await p.waitForSelector('.plan li:nth-child(2)'); assert.match(await main(), /20 Fogturn, in 3 days[^]*22 Fogturn, in 5 days/);
    await act('planRm').click(); await p.waitForFunction(() => !document.querySelector('.plan')); await p.locator('#toast button').click(); await p.waitForSelector('.plan'); assert.equal((await get(ids.place)).plan.steps.length, 2);
  });
  await step('the page shows what has happened and what is next, and links follow a new name', async () => {
    await goto('d-' + ids.bell); const t = await main(); assert.match(t, /2 of 4 done\. Next in 3 days/); assert.match(t, /Happened 6 Fogturn/); await p.locator('.plan').scrollIntoViewIfNeeded(); await shot('1-page');
    await goto('d-' + ids.place); await act('edit').click(); await p.locator(`#f-${ids.place}-title`).fill('The Blind Eel'); await p.locator(`#f-${ids.place}-title`).press('Tab'); await wait(300); assert.match((await get(ids.bell)).plan.steps[2].t, /\[\[The Blind Eel\]\]/); await act('doneEdit').click();
  });
  await step('player view never shows a plan', async () => { await goto('d-' + ids.bell); await act('playerView').click(); assert.doesNotMatch(await p.locator('#main').innerHTML(), /night watch|class="[^"]*plan/); await goto('calendar'); assert.doesNotMatch(await main(), /Plans in motion|Tidebound/); await goto('plans'); assert.match(await main(), /hidden in player view/); await act('playerView').click(); });
  await step('moving the calendar on tells what happened, and a step can wait', async () => {
    await goto('calendar'); assert.match(await main(), /Plans in motion/); await shot('2-calendar'); await p.locator('.day', { hasText: /^24/ }).first().click(); await act('calSet').click(); await p.waitForSelector('#news li'); const t = await p.locator('#dlg').innerText(); assert.match(t, /While 7 days passed/); assert.match(t, /Oda Venn[^]*Tidebound/); assert.doesNotMatch(t, /night watch|howls|berth/); await shot('4-news');
    await p.locator('#news li', { hasText: 'Oda Venn' }).locator('[data-act=planWait]').click(); await p.waitForFunction(() => !document.querySelector('#news').innerText.includes('Oda Venn')); await act('planClue').click(); await p.waitForSelector('#news a[href^="#d-"] >> text=The bell at Saltmere'); assert.ok((await get(ids.sess)).clues.some(c => /Wet footprints/.test(c.t))); await p.keyboard.press('Escape');
    await goto('d-' + ids.oda); assert.match(await main(), /Next in 7 days/);
  });
  await step('a plan can be set back, stopped and set going again', async () => {
    await act('planLate').click(); await p.locator('#pld').fill('3'); await p.locator('#dlg .go').click(); await p.waitForFunction(() => /Next in 10 days/.test(document.querySelector('#main').innerText));
    await act('planStop').dispatchEvent('click'); // the note about setting it back may still lie over it
    await p.waitForFunction(() => /Stopped/.test(document.querySelector('.plan').innerText)); await goto('calendar'); await act('calNow').click(); await act('calPass').click(); await wait(200); await p.keyboard.press('Escape'); await goto('d-' + ids.oda); await act('planGo').dispatchEvent('click'); await p.waitForFunction(() => /Next in 10 days/.test(document.querySelector('#main').innerText)); await goto('plans'); await shot('5-plans'); await goto('home'); assert.match(await main(), /Next move/);
  });
  await step('at phone size nothing runs past the edge', async () => {
    const type = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.svg': 'image/svg+xml' };
    server = http.createServer((q, r) => { const f = path.join(root, q.url === '/' ? 'index.html' : path.normalize(q.url.split('?')[0])); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': type[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); }); await new Promise(r => server.listen(0, '127.0.0.1', r));
    // the web version in a narrow window without the bridge, so this needs no other browser
    const [q] = await Promise.all([app.waitForEvent('window'), app.evaluate(({ BrowserWindow }, u) => { new BrowserWindow({ width: 400, height: 860, useContentSize: true }).loadURL(u); }, `http://127.0.0.1:${server.address().port}/`)]); watch(q); const P = on(q); await q.waitForSelector('.map'); assert.equal(await q.evaluate(() => typeof desktop), 'undefined'); assert.ok(await q.evaluate(() => innerWidth) < 500); await P.act('sample').click(); await q.waitForSelector('.camp'); const ids = await seed(q), fit = async () => assert.ok(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await P.goto('plans'); await fit(); await P.goto('d-' + ids.bell); await q.locator('.plan').scrollIntoViewIfNeeded(); await fit(); await q.evaluate(() => document.querySelector('.plan').scrollIntoView({ block: 'center' })); await P.shot('6-phone');
  });
  assert.deepEqual(errors, []); console.log('plans passed');
} catch (e) { console.error(e, errors); if (shots) await p.screenshot({ path: `${shots}/fail.png` }).catch(() => {}); process.exitCode = 1; }
server?.close(); await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach(w => w.destroy())).catch(() => {}); await app.close().catch(() => {}); fs.rmSync(dir, { recursive: true, force: true });
