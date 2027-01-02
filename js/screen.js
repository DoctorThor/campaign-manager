// The window the players look at. It knows nothing of the campaign: it draws what js/app.js hands it over the
// channel, which holds only what was chosen for them. The app shows the same page, in a frame, as the preview.
const line = new BroadcastChannel('players'), stage = document.getElementById('stage'), fill = document.getElementById('fill'), preview = self !== top;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
let url = '', pic = '', now = null;
function draw(o) {
  now = o; document.documentElement.dataset.look = o.look;
  if (o.img !== pic) { if (url) URL.revokeObjectURL(url); url = o.blob ? URL.createObjectURL(o.blob) : ''; pic = o.img; }
  const out = o.kind === 'fight' ? fight(o) : o.kind === 'map' ? map(o) : o.kind === 'picture' ? [picture(o)] : [idle(o.camp)];
  if (o.name) out.push(el('p', 'name', o.name)); stage.replaceChildren(...out); place();
}
function idle(text) { const e = el('div', 'idle'); if (text) e.append(el('h1', '', text)); return e; }
function picture(o) { const e = el('img', 'pic'); e.src = url; e.alt = o.name || ''; return e; }
function map(o) {
  const v = el('div', 'view'), s = el('div', 'sheet'), i = el('img'); i.onload = place; i.src = url; i.alt = ''; s.append(i);
  for (const p of o.pins) { const d = el('div', 'dotp'); d.style.left = p.x + '%'; d.style.top = p.y + '%'; d.append(el('b', '', p.n)); s.append(d); }
  v.append(s); return [v];
}
function place() { // the chosen part as large as it fits, and nothing around it
  const s = stage.querySelector('.sheet'), i = s?.firstChild; if (!i?.naturalWidth) return; const v = s.parentNode, p = now.part || { x: 0, y: 0, w: 1, h: 1 }, tall = i.naturalHeight / i.naturalWidth;
  const w = Math.min(v.clientWidth / p.w, v.clientHeight / (p.h * tall)), h = w * tall; s.style.width = w + 'px'; s.style.left = (v.clientWidth - p.w * w) / 2 - p.x * w + 'px'; s.style.top = (v.clientHeight - p.h * h) / 2 - p.y * h + 'px';
  s.style.clipPath = now.part ? `inset(${p.y * 100}% ${(1 - p.x - p.w) * 100}% ${(1 - p.y - p.h) * 100}% ${p.x * 100}%)` : '';
}
function fight(o) {
  if (!o.round) return [idle('Roll for initiative')]; const e = el('div', 'turns'), l = el('ol'); e.style.setProperty('--n', Math.max(6, o.list.length)); e.append(el('h1', '', `Round ${o.round}`), l);
  for (const t of o.list) { const li = el('li', [t.foe && 'foe', t.cur && 'cur', t.down && 'down', t.next && 'next'].filter(Boolean).join(' ')); if (t.cur) li.setAttribute('aria-current', 'true'); li.append(el('b', '', t.n), el('span', t.blood ? 'blood' : '', [t.count, t.down ? 'Down' : t.blood ? 'Bloodied' : '', ...t.conds].filter(Boolean).join(', ')), ...(t.next ? [el('span')] : [])); l.append(li); }
  return [e];
}
const hello = () => line.postMessage({ say: preview ? 'peek' : 'hello', w: innerWidth, h: innerHeight });
line.onmessage = ({ data: m }) => { if (m.say === 'show') draw(m.what); else if (preview) return; else if (m.say === 'who') hello(); else if (m.say === 'close') close(); };
addEventListener('resize', () => { place(); if (!preview) line.postMessage({ say: 'size', w: innerWidth, h: innerHeight }); });
if (!preview) {
  addEventListener('pagehide', () => line.postMessage({ say: 'bye' })); let t;
  addEventListener('pointermove', () => { fill.hidden = !!document.fullscreenElement || innerHeight >= screen.height; document.body.style.cursor = ''; clearTimeout(t); t = setTimeout(() => { fill.hidden = true; document.body.style.cursor = 'none'; }, 2500); });
  const full = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {});
  fill.onclick = () => { full(); fill.hidden = true; }; addEventListener('dblclick', full);
}
draw({ kind: 'none', look: 'blueprint' }); hello();
