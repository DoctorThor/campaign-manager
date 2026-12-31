// A player's own stronghold page, drawn from js/hold.js view(). The players' website runs start(); the app draws the same thing to show what players see.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), num = n => Number(n).toLocaleString('en');
const PART = { keep: 'Keep', tower: 'Tower', temple: 'Temple', house: 'Establishment' }, GRADE = ['Green', 'Regular', 'Seasoned', 'Veteran', 'Elite'];

// The stronghold as an elevation on drafting paper. It grows with its levels, and the wall in front crumbles with its walls
export function drawing(h) {
  const out = [], W = 400, base = 150, l = h.parts.length ? h.parts : [{ t: 'keep', lv: 1 }], room = (W - 40) / l.length, r = n => +n.toFixed(1); let line = '';
  const teeth = (x, y, w, n, s = 6) => { const k = w / (2 * n - 1); let d = `M${r(x)} ${y}`; for (let i = 0; i < 2 * n - 1; i++) d += `v${i % 2 ? s : i ? -s : -s}h${r(k)}`; return d + `v${s}`; };
  l.forEach((p, i) => {
    const c = 20 + room * (i + .5), lv = p.lv;
    if (p.t === 'tower') { const w = 26 + lv * 2, y = base - 40 - lv * 11, x = c - w / 2; line += `M${r(x)} ${base}V${y}h${w}V${base}M${r(x - 5)} ${y}h${w + 10}L${r(c)} ${y - 26}z`; for (let k = 0; k < lv; k++) out.push(`<path class="lit" d="M${r(c - 3)} ${y + 12 + k * 15}h6v8h-6z"/>`); }
    else if (p.t === 'temple') { const w = Math.min(room - 14, 60 + lv * 9), y = base - 32 - lv * 6, x = c - w / 2, n = lv + 2; line += `M${r(x)} ${y}h${r(w)}L${r(c)} ${y - 18 - lv * 2}zM${r(x + 3)} ${y}v5h${r(w - 6)}v-5`; for (let k = 0; k < n; k++) line += `M${r(x + 8 + k * (w - 16) / (n - 1))} ${y + 5}V${base}`; out.push(`<circle class="lit" cx="${r(c)}" cy="${y - 7}" r="4"/>`); }
    else if (p.t === 'house') { const w = 50 + lv * 6, y = base - 26 - lv * 7, x = c - w / 2; line += `M${r(x)} ${base}V${y}h${w}V${base}M${r(x - 5)} ${y}l12 -20h${w - 14}l12 20z`; for (let k = 0; k < lv; k++) out.push(`<path class="lit" d="M${r(x + 8 + (k % 3) * (w - 16) / 3)} ${y + 8 + Math.floor(k / 3) * 16}h9v9h-9z"/>`); }
    else { const w = Math.min(room - 12, 62 + lv * 9), y = base - 34 - lv * 9, x = c - w / 2; line += `M${r(x)} ${base}V${y}M${r(x + w)} ${base}V${y}` + teeth(x, y, w, lv + 3); line += `M${r(c)} ${y - 6}v-22l16 6l-16 6`; for (let k = 0; k < lv; k++) out.push(`<path class="lit" d="M${r(x + w / 2 + (k - (lv - 1) / 2) * 15 - 2.5)} ${y + 14}h5v11h-5z"/>`); }
  });
  let wall = `M8 178H392`; for (let i = 0; i < 20; i++) { const gone = ((i * 7) % 20) / 2 >= h.walls, x = 10 + i * 19; wall += gone ? `M${x} 178v-${3 + (i * 5) % 6}l6 -3l7 4v${2 + (i * 5) % 6}` : `M${x} 178v-24h5v5h7v-5h5v24`; }
  return `<svg class="kp-draw${h.locked ? ' lost' : ''}" viewBox="0 0 400 184" role="img" aria-label="${esc(`Drawing of ${h.n}`)}"><path d="${line}"/>${h.locked ? '' : out.join('')}<path class="wall" d="${wall}"/></svg>`;
}
const signs = d => [['gold', 'gp'], ['supplies', 'supplies'], ['walls', 'walls']].filter(([k]) => d[k]).map(([k, n]) => `<li>${d[k] > 0 ? '+' : '−'}${num(Math.abs(d[k]))} ${n}</li>`).join('');
const tale = s => `${s.text.split(/\n+/).filter(Boolean).map(t => `<p>${esc(t)}</p>`).join('')}${signs(s.delta) ? `<ul class="kp-delta" aria-label="Changes">${signs(s.delta)}</ul>` : ''}`;
const nameOf = (v, m) => { const h = v.holds.find(x => x.id === m?.hold), o = h?.orders.find(x => x.id === m.order); return o ? o.n + (m.pick ? `: ${(o.picks?.find(p => p.id === m.pick)?.n || '').replace(/,.*/, '')}` : '') + (v.holds.length > 1 ? ` at ${h.n}` : '') : ''; };

function order(h, o, move) {
  const on = move?.hold === h.id && move.order === o.id && !o.off, id = `${h.id}-${o.id}`;
  return `<li class="kp-o${o.off ? ' off' : ''}"><label><input type="radio" name="order" value="${esc(h.id)} ${esc(o.id)}"${on ? ' checked' : ''}${o.off ? ' disabled' : ''}><span><b>${esc(o.n)}</b><small class="kp-cost">${o.off ? '' : esc(o.cost)}</small><span>${esc(o.off || o.say)}</span></span></label>${o.picks && !o.off ? `<fieldset class="kp-picks"><legend>Which one?</legend>${o.picks.map(p => `<label><input type="radio" name="pick-${esc(id)}" value="${esc(p.id)}"${on && move.pick === p.id ? ' checked' : ''}><span>${esc(p.n)}</span></label>`).join('')}</fieldset>` : ''}</li>`;
}
function hold(v, h, move, sent, hidden) {
  const story = h.story[0]?.now ? h.story[0] : null, past = h.story.filter(s => s !== story), crew = h.crew.filter(c => c.id !== v.me.id), has = crew.filter(c => sent.includes(c.id)), not = crew.filter(c => !sent.includes(c.id)), names = l => l.map(c => esc(c.n)).join(', ');
  return `<section class="kp-hold" id="hold-${esc(h.id)}"${hidden ? ' hidden' : ''}><div class="kp-top"><h2>${esc(h.n)}</h2><p>${h.parts.map(p => `${PART[p.t]} ${p.lv}`).join(', ')}</p>${drawing(h)}</div>
  ${h.locked ? '<p class="kp-lost"><b>Monsters still hold this place.</b> Take it back at the table, and it is yours to run.</p>' : `<dl class="kp-nums"><div><dt>Gold</dt><dd>${num(h.gold)}<small> gp</small></dd></div><div><dt>Supplies</dt><dd>${h.supplies}<small> of 20</small></dd></div><div><dt>Walls</dt><dd>${h.walls}<small> of 10</small></dd></div></dl>`}
  ${story ? `<div class="kp-story"><h3>${esc(story.label)}</h3>${tale(story)}</div>` : ''}
  ${h.boons.length ? `<div><h3>To use at the table</h3><ul class="kp-list">${h.boons.map(b => `<li>${esc(b)}</li>`).join('')}</ul></div>` : ''}
  ${h.units.length ? `<div><h3>Units</h3><ul class="kp-list">${h.units.map(u => `<li>${esc(u.n)} <small>${GRADE[u.xp]}</small></li>`).join('')}</ul></div>` : ''}
  <div><h3>${h.as === 'guest' ? 'How will you help?' : 'What will you do?'}</h3><ul class="kp-orders">${h.orders.map(o => order(h, o, move)).join('')}</ul>${crew.length ? `<p class="kp-crew">${[has.length ? `Orders are in from ${names(has)}.` : '', not.length ? `Still to choose: ${names(not)}.` : ''].join(' ')}</p>` : ''}</div>
  ${past.length ? `<details><summary>Earlier turns</summary>${past.map(s => `<h3>${esc(s.label)}</h3>${tale(s)}`).join('')}</details>` : ''}</section>`;
}
// s: { move: what was sent before, sent: ids of players whose orders are in, at: the stronghold shown }
export function draw(v, s = {}) {
  const { move = null, sent = [] } = s, at = v.holds.some(h => h.id === s.at) ? s.at : (move?.hold || v.holds[0]?.id);
  if (!v.holds.length) return '<p>You have no stronghold yet.</p>';
  return `<form class="kp"><p class="kp-when">${esc(v.label)}</p><h1>${esc(v.me.char || v.me.n)}’s orders</h1><p class="kp-now"${move ? '' : ' hidden'}>${move ? `<b>Sent: ${esc(nameOf(v, move))}.</b> You can change it until the turn is played.` : ''}</p>
  ${v.holds.length > 1 ? `<div class="kp-tabs" role="group" aria-label="Strongholds">${v.holds.map(h => `<button type="button" data-hold="${esc(h.id)}" aria-pressed="${h.id === at}">${esc(h.n)}</button>`).join('')}</div><p class="kp-one">You give one order each turn, at one of your strongholds.</p>` : ''}
  ${v.holds.map(h => hold(v, h, move, sent, h.id !== at)).join('')}
  <label class="kp-note"><span>A note for your GM, if you like</span><textarea name="note" rows="2" maxlength="300">${esc(move?.note || '')}</textarea></label>
  <div class="kp-send"><p role="status">Choose one order.</p><button disabled>Send orders</button></div></form>`;
}

const WHY = { key: 'This link does not work any more. Ask your GM for a new one.', turn: 'The turn was just played. Here is what happened.', order: 'That order is no longer possible. Choose another.', fast: 'That was quick. Wait a moment and send again.' };
export function start(el) {
  const url = el.dataset.helper, KEY = 'stronghold-key'; let key = '', s = null, dirty = false, busy = false;
  const stop = (t, again) => { s = null; el.innerHTML = `<h1>Stronghold</h1><p role="status">${esc(t)}</p>${again ? '<p><button type="button">Try again</button></p>' : ''}`; const b = el.querySelector('button'); if (b) b.onclick = load; };
  const ask = async o => { const r = await fetch(url, { ...o, headers: { authorization: 'Bearer ' + key, ...(o?.body ? { 'content-type': 'application/json' } : {}) }, cache: 'no-store', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(20000) }), j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.why || 'helper'), { why: j.why }); return j; };
  const chosen = () => { const f = el.querySelector('form'), c = f?.querySelector('[name=order]:checked'); if (!c) return null; const [hold, order] = c.value.split(' '), pick = f.querySelector(`[name="pick-${hold}-${order}"]:checked`)?.value || '', o = s.view.holds.find(h => h.id === hold).orders.find(x => x.id === order); return { turn: s.view.turn, hold, order, pick, note: f.note.value.trim(), short: !!o.picks && !pick }; };
  function paint() {
    const m = chosen(), p = el.querySelector('.kp-send p'), b = el.querySelector('.kp-send button'), was = s.move, same = m && was && ['hold', 'order', 'pick', 'note'].every(k => (m[k] || '') === (was[k] || '')); if (!p) return;
    dirty = !!m && !same || !m && !!el.querySelector('form').note.value.trim(); b.disabled = busy || !m || m.short || same; b.textContent = busy ? 'Sending…' : was ? 'Change orders' : 'Send orders';
    p.textContent = !m ? 'Choose one order.' : m.short ? `${nameOf(s.view, { ...m, pick: '' })}. Choose which one.` : same ? 'Your orders are in.' : nameOf(s.view, m);
  }
  function show(at) { el.innerHTML = draw(s.view, { ...s, at }); paint(); }
  async function load() {
    if (!key) return stop('Open the personal link your GM sent you. It is yours alone, so keep it to yourself.'); if (!s) el.innerHTML = '<h1>Stronghold</h1><p role="status">Opening the gate…</p>';
    try { const n = await ask(); if (dirty && s?.view.turn === n.view.turn) return; const at = el.querySelector('.kp-tabs [aria-pressed=true]')?.dataset.hold; s = n; dirty = false; show(at); }
    catch (e) { if (s && !e.why) return; if (e.why === 'key') try { localStorage.removeItem(KEY); } catch {} stop(WHY[e.why] || (navigator.onLine ? 'Your stronghold could not be reached. Try again in a minute, or tell your GM.' : 'You need to be online to see your stronghold.'), e.why !== 'key'); }
  }
  el.addEventListener('change', e => {
    if (e.target.name?.startsWith('pick-')) { const o = e.target.closest('li').querySelector('[name=order]'); o.checked = true; } if (s) paint();
  });
  el.addEventListener('input', () => s && paint());
  el.addEventListener('click', e => { const b = e.target.closest('[data-hold]'); if (!b) return; for (const x of el.querySelectorAll('[data-hold]')) x.setAttribute('aria-pressed', x === b); for (const h of el.querySelectorAll('.kp-hold')) h.hidden = h.id !== 'hold-' + b.dataset.hold; });
  el.addEventListener('submit', async e => {
    e.preventDefault(); const m = chosen(); if (!m || m.short || busy) return; busy = true; paint(); const { short, ...body } = m, bar = t => { const p = el.querySelector('.kp-send p'); if (p) p.textContent = t; };
    try { const r = await ask({ method: 'POST', body: JSON.stringify(body) }); s.move = r.move; if (!s.sent.includes(s.view.me.id)) s.sent.push(s.view.me.id); busy = false; const at = m.hold; show(at); bar('Sent. Your GM has your orders.'); }
    catch (x) { busy = false; paint(); if (['turn', 'order'].includes(x.why)) { dirty = false; await load(); } if (x.why === 'key') return stop(WHY.key); bar(WHY[x.why] || 'Not sent. Check your connection and try again.'); }
  });
  function open() { const k = location.hash.match(/k=([a-z0-9]{20,64})/)?.[1]; try { if (k) localStorage.setItem(KEY, k); key = k || localStorage.getItem(KEY) || ''; } catch { key = k || ''; } s = null; dirty = false; load(); }
  addEventListener('hashchange', open); document.addEventListener('visibilitychange', () => { if (!document.hidden && s && !busy) load(); }); open();
}
