// The GM's side of the stronghold game: World > Strongholds. js/hold.js has the rules, js/keep.js the players' page, js/moves.js the way there and back.
import * as S from './store.js';
import { esc } from './md.js';
import { st, live, btn, inp, cal, views } from './views.js';
import { config } from './sync.js';
import { address } from './public.js';
import * as H from './hold.js';
import * as M from './moves.js';
import * as Keep from './keep.js';
import { own } from './publish.js';

export const game = () => live('game')[0];
const ui = { busy: '', err: '', anyway: '', test: '' }, num = n => n.toLocaleString(), clear = () => { ui.err = ui.anyway = ui.test = ''; };
const on = g => !!(g.repo && g.helper), siteOf = () => S.docs.get(st.camp).site?.repo, linkOf = p => siteOf() && p.key ? `${address(siteOf())}stronghold.html#k=${p.key}` : '';
const stale = g => g.repo && g.out !== M.stamp(g); // players do not have the newest state yet
const no = (g, id) => btn('hdRm', '×', id, 'x').replace('<button', `<button aria-label="Remove"`);

export function strongholds() {
  const top = `<div class="head"><h1>World</h1></div>${views('strongholds')}`; if (st.playerView) return `${top}<p class="empty">The stronghold game is run from GM view. Players see their part on the website.</p>`;
  const raw = game(); if (!raw) return `${top}<div class="opts"><section><h2>A stronghold for your players</h2><p>Each season your players give one order at the stronghold they own, on their phone. You look over what comes of it, change what you like, and send them the story.</p><form data-form="hdNew" class="inline"><input id="hdn" name="n" required maxlength="80" placeholder="Name of the stronghold" aria-label="Name of the stronghold" autocomplete="off"><button class="go">Start</button></form></section></div>`;
  const g = H.ready(raw), c = cal(); return `${top}<div class="hd">${turnBox(raw, g, c)}${g.holds.map(h => holdBox(raw, h)).join('')}<div class="acts">${btn('hdAdd', 'Add a stronghold')}${btn('history', 'History', raw.id)}</div>${playerBox(raw, g)}${costBox(raw)}${setup(raw, g)}</div>`;
}

const who = p => esc(p.char ? `${p.char} (${p.n})` : p.n);
function turnBox(raw, g, c) {
  const say = p => { const m = g.orders[p.id], h = m && g.holds.find(x => x.id === m.hold); return m ? `<b>${esc(H.orderName(m.order, m.pick, h))}</b><small>${[g.holds.length > 1 && h ? `at ${h.n}` : '', m.gm ? 'chosen by you' : ''].filter(Boolean).map(esc).join(', ')}</small>${m.note ? `<p class="hd-q">“${esc(m.note)}”</p>` : ''}` : '<span class="mut">No orders yet</span>'; };
  const err = ui.err ? `<p class="err" role="alert">${esc(ui.err)}</p>${ui.anyway ? btn(...ui.anyway) : ''}` : '', off = ui.busy ? ' disabled' : '', go = (a, t, cls = '') => btn(a, t, '', cls).replace('<button', `<button${off}`);
  const rows = `<ul class="rows hd-in">${g.players.map(p => `<li class="cr"><div><span class="hd-w">${who(p)}</span>${say(p)}</div>${btn('hdPick', g.orders[p.id] ? 'Change' : 'Choose for them', p.id)}</li>`).join('')}</ul>`;
  if (!g.draft) return `<section class="hd-turn"><h2>${esc(g.when.label)}</h2><p class="mut">Turn ${g.turn}${on(g) && !stale(g) ? '. Players can send their orders.' : ''}</p>${g.players.length ? rows : '<p>Add your players below first.</p>'}
    ${H.early(c, g) ? '<p class="mut">The calendar has not reached the next season yet. You can play the turn whenever you like.</p>' : ''}
    <div class="acts">${on(g) ? go('hdPull', ui.busy || 'Get players’ moves', 'go') : ''}${g.players.length ? go('hdRun', 'Play the turn', on(g) ? '' : 'go') : ''}${stale(raw) ? go('hdSend', 'Send the latest to players') : ''}</div>${stale(raw) && !ui.err ? '<p class="mut">Something has changed since players last got their page.</p>' : ''}${err}</section>`;
  const out = H.play(raw), ev = H.eventsFor(g);
  return `<section class="hd-turn"><h2>${esc(g.when.label)}, before you send it</h2><p>Nothing has changed yet. Read it over, change any words or events, then finish the turn.</p>${rows}
    ${out.map(({ h, event, text, delta }) => `<div class="hd-out"><h3>${esc(h.n)}</h3><p class="hd-d">${[['gold', 'Gold'], ['supplies', 'Supplies'], ['walls', 'Walls']].map(([k, t]) => `<span>${t} <b>${num(h[k])}</b>${delta[k] ? ` <small>${delta[k] > 0 ? '+' : '−'}${num(Math.abs(delta[k]))}</small>` : ''}</span>`).join('')}</p>
      ${h.locked ? '' : `<label class="fld"><span>Event</span><select id="ev-${h.id}" data-hev="${h.id}"><option value="">Nothing happens</option>${[...ev, ...(ev.some(e => e.id === event) || !event ? [] : [H.eventsFor({}).find(e => e.id === event)])].map(e => `<option value="${e.id}"${e.id === event ? ' selected' : ''}>${esc(e.n)} (${esc(H.does(e))})</option>`).join('')}</select></label>`}
      <label class="fld"><span>What players read</span><textarea id="tx-${h.id}" rows="6" data-doc="${raw.id}" data-f="draft.words.${h.id}">${esc(text)}</textarea></label></div>`).join('')}
    <div class="acts">${go('hdDone', ui.busy || (g.repo ? 'Finish and send to players' : 'Finish the turn'), 'go')}${btn('hdRoll', 'Roll it all again')}${btn('hdDrop', 'Not yet')}</div>${err}</section>`;
}
function holdBox(raw, h) {
  const p = `holds.${h.id}`, n = (k, t) => inp(raw, `${p}.${k}`, t, { num: true }), ed = st.open['hd' + h.id];
  if (!ed) return `<section class="hd-hold">${Keep.drawing(h)}<div><h2>${esc(h.n)}</h2><p>${h.parts.map(x => `${H.PARTS[x.t]} ${x.lv}`).join(', ')}</p>${h.locked ? '<p><b>Monsters still hold it.</b> Its owner can only spy on it.</p>' : `<p class="hd-d"><span>Gold <b>${num(h.gold)}</b></span><span>Supplies <b>${h.supplies}</b></span><span>Walls <b>${h.walls}</b></span></p>`}${h.units.length ? `<p>${h.units.map(u => `${esc(u.n)}, ${H.GRADES[u.xp].toLowerCase()}`).join('; ')}</p>` : ''}
    ${h.boons.length ? `<h3>To use at the table</h3><ul class="rows">${h.boons.map(b => `<li class="cr"><span>${esc(b.t)}</span>${btn('hdRm', 'Used', `${h.id} boons ${b.id}`)}</li>`).join('')}</ul>` : ''}<div class="acts">${h.locked ? btn('hdFree', 'It has been retaken', h.id, 'go') : ''}${btn('hdEdit', 'Edit', h.id)}</div></div></section>`;
  return `<section class="hd-ed"><h2>${esc(h.n)}</h2><div class="grid">${inp(raw, `${p}.n`, 'Name')}${n('gold', 'Gold')}${n('supplies', 'Supplies, up to 20')}${n('walls', 'Walls, up to 10')}</div>
    <h3>Parts</h3>${h.parts.map(x => `<div class="hd-ln">${inp(raw, `${p}.parts.${x.id}.t`, null, { aria: 'Part', opts: Object.entries(H.PARTS) })}${inp(raw, `${p}.parts.${x.id}.lv`, null, { aria: 'Level', opts: [1, 2, 3, 4, 5].map(l => [l, 'Level ' + l]) })}${no(raw, `${h.id} parts ${x.id}`)}</div>`).join('')}${btn('hdMore', 'Add a part', `${h.id} parts`)}
    <h3>Units</h3>${h.units.map(x => `<div class="hd-ln">${inp(raw, `${p}.units.${x.id}.n`, null, { aria: 'Unit' })}${inp(raw, `${p}.units.${x.id}.xp`, null, { aria: 'Experience', opts: H.GRADES.map((t, i) => [i, t]) })}${no(raw, `${h.id} units ${x.id}`)}</div>`).join('')}${btn('hdMore', 'Add a unit', `${h.id} units`)}
    <h3>To use at the table</h3>${h.boons.map(x => `<div class="hd-ln">${inp(raw, `${p}.boons.${x.id}.t`, null, { aria: 'Something to use at the table' })}${no(raw, `${h.id} boons ${x.id}`)}</div>`).join('')}${btn('hdMore', 'Add something', `${h.id} boons`)}
    <div class="acts">${btn('hdEdit', 'Done', h.id, 'go')}${h.locked ? '' : btn('hdLock', 'Monsters hold it', h.id)}${btn('hdRm', 'Remove this stronghold', `holds ${h.id}`, 'bad')}</div></section>`;
}
function playerBox(raw, g) {
  return `<section><h2>Players</h2>${g.players.map(p => `<div class="hd-pl"><div class="grid">${inp(raw, `players.${p.id}.n`, 'Player')}${inp(raw, `players.${p.id}.char`, 'Character')}${g.holds.map(h => inp(raw, `players.${p.id}.at.${h.id}`, h.n, { opts: [['', 'No part in it'], ['owner', 'Owner'], ['guest', 'Guest, spends no gold']] })).join('')}</div>
    <div class="acts">${btn('hdSee', `See ${esc(p.char || p.n)}’s page`, p.id)}${on(g) && g.site && linkOf(p) ? btn('hdLink', 'Copy their link', p.id) + btn('hdKey', 'Make a new link', p.id) : ''}${btn('hdRm', 'Remove', `players ${p.id}`, 'bad')}</div></div>`).join('')}${btn('hdPlayer', 'Add a player')}</section>`;
}
const costBox = raw => `<section><details${st.open.hdCosts ? ' open' : ''} data-open="hdCosts"><summary><h2>Costs and income</h2></summary><p>The grey numbers are placeholders, not the ones from your book. Type the ones your table uses, in gp. They stay in your private notes, and players only see the prices of their own orders.</p><div class="grid">${Object.entries(H.COSTS).map(([k, [t, n]]) => inp(raw, `costs.${k}`, t, { num: true, ph: n })).join('')}</div></details></section>`;

function setup(raw, g) {
  const a = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`, ok = b => b ? ' <small class="hd-ok">Done</small>' : '', site = siteOf(), me = config()?.repo.split('/')[0] || 'yourname', all = on(g) && g.tested && g.site;
  if (!config()) return '<section><h2>Let players send orders</h2><p><a href="#options">Connect sync first</a>. Until then you can choose orders for them here and play turns on your own.</p></section>';
  return `<section><details${st.open.hdSetup ?? !all ? ' open' : ''} data-open="hdSetup"><summary><h2>Let players send orders${ok(all)}</h2></summary><p>You do this once, and it is easiest on a computer. Everything here is free.</p><ol class="hd-set">
  <li><h3>A private place for orders${ok(g.repo)}</h3>${g.repo ? `<p>${esc(g.repo)}</p>${btn('hdRepo', 'Use a different one')}` : `<p>${a('https://github.com/new?name=campaign-orders&visibility=private', 'Make a new GitHub repository')}. Set it to <b>Private</b> and leave it empty. Then ${a('https://github.com/settings/personal-access-tokens', 'open your Campaign Manager token')}, choose Edit, and add it under <b>Repository access</b>.</p><form data-form="hdRepo" class="inline"><input id="hdr" name="repo" required placeholder="${esc(me)}/campaign-orders" aria-label="Orders repository" autocapitalize="none" autocomplete="off"><button class="go">Connect</button></form><p class="err" id="hdrerr" role="alert"></p>`}</li>
  <li><h3>A key for the helper</h3><p>${a('https://github.com/settings/personal-access-tokens/new?name=Stronghold+helper&contents=write', 'Make a second GitHub token')}. Under <b>Repository access</b> choose <b>Only select repositories</b> and pick only <b>${esc(g.repo || 'the new repository')}</b>. Under permissions, <b>Contents</b> must be <b>Read and write</b>. Copy the token and keep the page open. Players cannot send orders once it expires, so choose a date far off.</p></li>
  <li><h3>The helper</h3><ol type="a"><li>${a('https://dash.cloudflare.com/sign-up', 'Make a free Cloudflare account')}, or sign in.</li><li>Open <b>Workers &amp; Pages</b>, choose <b>Create application</b>, then <b>Create Worker</b>. Name it <b>stronghold</b> and press <b>Deploy</b>.</li><li>${btn('hdCode', 'Copy the helper’s code', '', 'go')}</li><li>On the Worker, open <b>Edit code</b>. Replace everything there with what you copied, and press <b>Deploy</b>.</li><li>Go back to the Worker, then <b>Settings</b>, <b>Variables and Secrets</b>, <b>Add</b>. Make one called <b>REPO</b> with the value <b>${esc(g.repo || 'yourname/campaign-orders')}</b>. Make another of type <b>Secret</b> called <b>GITHUB_KEY</b>, and paste the token from step 2. Press <b>Deploy</b>.</li></ol></li>
  <li><h3>Join them up${ok(g.helper && g.tested)}</h3><p>Paste the Worker’s address. It ends in workers.dev.</p><form data-form="hdHelper" class="inline"><input id="hdh" name="url" required value="${esc(g.helper || '')}" placeholder="stronghold.${esc(me.toLowerCase())}.workers.dev" aria-label="Helper address" autocapitalize="none" autocomplete="off"${g.repo ? '' : ' disabled'}><button class="go"${g.repo && !ui.busy ? '' : ' disabled'}>${esc(ui.busy || 'Check it')}</button></form>${ui.test ? `<p class="err" role="alert">${esc(ui.test)}</p>` : g.tested ? '<p>A test order went all the way round and arrived.</p>' : ''}</li>
  <li><h3>The page for players${ok(g.site)}</h3>${!site ? '<p><a href="#players">Set up the player website first</a>.</p>' : `<p>This adds a Stronghold page to your player website. The page itself is empty. What a player sees comes only through their own link, so give each player only their own. ${g.site ? 'It appears once you <a href="#players">publish the website</a>.' : ''}</p>${btn('hdSite', g.site ? 'Take it off the website' : 'Add the page', '', g.site ? '' : 'go')}`}</li></ol></details></section>`;
}

export function acts({ modal, toast, draw, flush, dlg }) {
  const set = (x, why) => S.patch(game().id, x, why), part = (h, x) => set({ holds: game().holds.map(y => y.id === h ? { ...y, ...(typeof x === 'function' ? x(y) : x) } : y) }), show = () => { if (location.hash === '#strongholds') draw(); };
  const work = async (t, f) => { if (ui.busy) return; flush(); clear(); ui.busy = t; show(); try { return await f(); } catch (e) { ui.err = e.message; if (e.ahead) ui.anyway = ['hdForce', 'Replace what players have']; } finally { ui.busy = ''; show(); } };
  const fetchMoves = async () => { const id = game().id, sent = await M.pull(game()), { orders, n } = M.take(S.docs.get(id), sent); if (n) S.patch(id, { orders }); return n; };
  const push = async force => { const g = game(); await M.send(g, { force }); S.patch(g.id, { out: M.stamp(g) }); };
  const start = () => set({ draft: H.begin(game()) }), wipe = h => { const g = game(), words = { ...g.draft.words }; delete words[h]; return words; };
  const done = () => { const g = game(); set(H.finish(g, H.after(cal(), H.ready(g)))); };
  document.addEventListener('change', e => { const h = e.target.dataset?.hev; if (h) set({ draft: { ...game().draft, events: { ...game().draft.events, [h]: e.target.value }, words: wipe(h) } }); });
  document.addEventListener('toggle', e => { if (e.target.dataset?.open) st.open[e.target.dataset.open] = e.target.open; }, true);
  const A = {
    hdPull: () => work('Looking…', async () => { const n = await fetchMoves(); toast(n ? `${n} new ${n === 1 ? 'order' : 'orders'}` : 'Nothing new yet'); }),
    async hdRun() { if (!on(game())) return start(); if (await work('Looking…', async () => { await fetchMoves(); return true; })) return start(); ui.anyway = ['hdStart', 'Play it with the orders shown']; show(); },
    hdStart() { clear(); start(); }, hdRoll: () => start(), hdDrop() { clear(); set({ draft: null }); },
    async hdDone() { // one last look, so an order that came in meanwhile is not lost
      flush(); if (on(game())) { const n = await work('Finishing…', fetchMoves); if (n === undefined) { ui.anyway = ['hdForceDone', 'Finish without the newest orders']; return show(); } if (n) { const g = game(); set({ draft: { ...g.draft, words: {} } }); ui.err = 'New orders came in just now. They are in the story below, so read it once more.'; return show(); } } A.hdForceDone();
    },
    async hdForceDone() { flush(); clear(); done(); if (!game().repo) return toast('The turn is over'); await work('Sending…', () => push()); toast(ui.err ? 'The turn is over, but players do not have it yet' : 'Sent. Players can read it now'); },
    hdSend: () => work('Sending…', async () => { await push(); toast('Sent to players'); }), hdForce: () => work('Sending…', async () => { await push(true); toast('Sent to players'); }),
    hdPick(id) {
      flush(); const v = H.view(game(), id); modal(`Orders for ${v.me.char || v.me.n}`, v.holds.map(h => `<h3>${esc(h.n)}</h3><ul class="pick">${h.orders.flatMap(o => o.off ? [] : (o.picks || [{ id: '', n: '' }]).map(p => `<li><button data-act="hdSet" data-x="${id} ${h.id} ${o.id} ${p.id}"><b>${esc(o.n)}${p.n ? `: ${esc(p.n)}` : ''}</b><small>${esc(o.cost)}</small></button></li>`)).join('')}</ul>`).join('') + (game().orders?.[id] ? `<div class="acts">${btn('hdSet', 'No orders', id)}</div>` : '') || '<p>Give this player a part in a stronghold first.</p>');
    },
    hdSet(x) { const [id, hold, order, pick] = x.split(' '), g = game(), orders = { ...H.ready(g).orders }, was = orders[id]; if (order) orders[id] = { turn: H.ready(g).turn, hold, order, pick: pick || '', note: was?.note || '', at: was?.at || 0, gm: true }; else delete orders[id]; dlg.close(); set({ orders, ...(g.draft ? { draft: { ...g.draft, words: {} } } : {}) }); },
    hdSee(id) { flush(); const g = game(), v = H.view(g, id), o = H.ready(g).orders; modal('What this player sees', Keep.draw(v, { move: o[id] && !o[id].gm ? o[id] : null, sent: Object.keys(o) })); dlg.querySelector('form.kp').addEventListener('submit', e => e.preventDefault()); dlg.querySelector('.kp').addEventListener('click', e => { const b = e.target.closest('[data-hold]'); if (!b) return; for (const y of dlg.querySelectorAll('[data-hold]')) y.setAttribute('aria-pressed', y === b); for (const y of dlg.querySelectorAll('.kp-hold')) y.hidden = y.id !== 'hold-' + b.dataset.hold; }); },
    async hdLink(id) { const p = game().players.find(x => x.id === id); await navigator.clipboard.writeText(linkOf(p)); toast(`Link copied. It is only for ${p.n}`); },
    hdKey(id) { const was = game().players; set({ players: was.map(p => p.id === id ? { ...p, key: M.newKey() } : p) }); toast('New link made. Press Send the latest to players, and the old one stops working', 'Undo', () => set({ players: was })); },
    hdEdit(id) { flush(); st.open['hd' + id] = !st.open['hd' + id]; draw(); },
    hdAdd() { const id = S.uid(); st.open['hd' + id] = true; set({ holds: [...game().holds, { id, n: 'New stronghold', gold: 500, supplies: 5, walls: 10, parts: [{ id: S.uid(), t: 'keep', lv: 1 }], units: [], boons: [] }] }); },
    hdFree(id) { part(id, { locked: false }); toast('Its owner can run it from the next time you send to players', 'Undo', () => part(id, { locked: true })); }, hdLock: id => part(id, { locked: true }),
    hdMore(x) { const [h, k] = x.split(' '), n = { parts: { t: 'tower', lv: 1 }, units: { n: 'Infantry', xp: 0 }, boons: { t: 'Something to use at the table' } }[k]; part(h, y => ({ [k]: [...(y[k] || []), { id: S.uid(), ...n }] })); },
    hdRm(x) { const [h, k, id] = x.split(' '), { holds, players } = game(); if (id) part(h, y => ({ [k]: y[k].filter(z => z.id !== id) })); else set({ [h]: game()[h].filter(z => z.id !== k) }); toast('Removed', 'Undo', () => set({ holds, players })); },
    hdPlayer: () => set({ players: [...(game().players || []), { id: S.uid(), n: `Player ${(game().players || []).length + 1}`, char: '', key: M.newKey(), at: game().holds[0] ? { [game().holds[0].id]: 'owner' } : {} }] }),
    hdRepo() { set({ repo: '', out: '', tested: 0 }); }, async hdCode() { await navigator.clipboard.writeText(await (await own('js/helper.js')).text()); toast('Copied. Paste it into the Worker'); },
    hdSite() { set({ site: !game().site }); toast(game().site ? 'Added. Players see it once you publish' : 'Taken off once you publish'); }
  };
  const F = {
    hdNew(f) { S.put({ kind: 'game', camp: st.camp, name: 'Stronghold game', turn: 1, when: H.first(cal()), holds: [{ id: S.uid(), n: f.n.value.trim(), gold: 1000, supplies: 6, walls: 10, parts: [{ id: S.uid(), t: 'keep', lv: 1 }], units: [], boons: [] }], players: [], orders: {}, log: [] }); },
    async hdRepo(f) { const b = f.querySelector('.go'), repo = f.repo.value.trim().replace(/^https:\/\/github\.com\//i, '').replace(/(\.git)?\/*$/, ''); b.disabled = true; try { await M.look(repo, st.camp); set({ repo }); toast('Connected'); } catch (e) { document.querySelector('#hdrerr').textContent = e.message; b.disabled = false; } },
    async hdHelper(f) { const helper = M.cleanUrl(f.url.value); clear(); if (!helper) { ui.test = 'That does not look like a Worker’s address. It ends in workers.dev.'; return show(); } set({ helper, tested: 0 }); await work('Checking…', async () => { try { await M.check(game()); const g = game(); set({ tested: Date.now(), out: M.stamp(g) }); toast('It works'); } catch (e) { ui.test = e.message; } }); }
  };
  return { A, F };
}
