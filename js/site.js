// The players' website works without this file. It adds the light and dark switch, the search, the map tools, and finding words in a transcript.
(() => {
  const flat = s => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/’/g, "'").toLowerCase();
  const root = document.documentElement, KEY = 'encyclopedia-theme'; let t = null;
  try { t = localStorage.getItem(KEY); } catch {}
  root.dataset.theme = t === 'light' ? 'light' : 'dark';
  addEventListener('DOMContentLoaded', () => {
    const b = document.createElement('button'), name = () => { b.textContent = root.dataset.theme === 'dark' ? 'Light mode' : 'Dark mode'; };
    b.type = 'button'; b.className = 'theme'; name(); document.querySelector('header').append(b);
    b.onclick = () => { root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'; name(); try { localStorage.setItem(KEY, root.dataset.theme); } catch {} };
    const m = document.querySelector('.map'); if (m) mapTools(m); const cal = document.querySelector('#almanac'); if (cal) import('./almanac.js').then(m => m.start(cal), () => {}); const keep = document.querySelector('#keep'); if (keep) import('./keep.js').then(m => m.start(keep), () => {}); const talk = document.querySelector('.talk'); if (talk) sift(talk);
    const form = document.querySelector('#find'); if (!form) return;
    const q = form.querySelector('#q'), hits = document.querySelector('#hits'), all = document.querySelector('#all'), count = document.querySelector('#count'), more = document.querySelector('#more'), sess = [...document.querySelectorAll('#sessions a')], ask = document.createElement('button'); let list = null, talks = null, timer, turn = 0;
    ask.type = 'button'; ask.textContent = `Also search what was said in ${sess.length === 1 ? 'the session' : `all ${sess.length} sessions`}`; ask.onclick = hear; more?.append(ask);
    // Transcripts are long, so they are only fetched when asked for. Then each one adds its first matching line
    async function hear() {
      ask.disabled = true; try { talks = await Promise.all(sess.map(async a => { const r = await fetch(a.getAttribute('href')); if (!r.ok) throw new Error(r.status); return { a, l: [...new DOMParser().parseFromString(await r.text(), 'text/html').querySelectorAll('.talk p')].map(p => ({ x: p.textContent, b: flat(p.textContent) })) }; })); show(); }
      catch { count.textContent = 'The sessions could not load. Check your connection and try again.'; } ask.disabled = false;
    }
    async function show() {
      const words = flat(q.value).split(/\s+/).filter(Boolean); const now = ++turn; hits.hidden = !words.length; if (more) more.hidden = !words.length || !!talks; all.hidden = !!words.length; if (!words.length) { count.textContent = ''; return; }
      try { list ??= (await (await fetch('search.json')).json()).map(p => ({ ...p, a: flat(p.t), b: flat(p.x) })); } catch { hits.hidden = true; all.hidden = false; count.textContent = 'Search needs a connection. Every page is listed below.'; return; }
      const found = list.map(p => [p, words.every(w => p.a.includes(w)) ? (p.a.startsWith(words[0]) ? 0 : 1) : words.every(w => p.a.includes(w) || p.b.includes(w)) ? 2 : 9]).filter(x => x[1] < 9).sort((x, y) => x[1] - y[1]);
      hits.replaceChildren(...found.map(([p]) => {
        const li = document.createElement('li'), a = document.createElement('a'), k = document.createElement('span'), d = document.createElement('p'), i = Math.max(0, p.b.indexOf(words[0]) - 50);
        a.href = p.u; a.textContent = p.t; k.className = 'mut'; k.textContent = ' ' + p.k; d.textContent = p.x ? (i ? '…' : '') + p.x.slice(i, i + 150).trim() + (p.x.length > i + 150 ? '…' : '') : ''; li.append(a, k, d); return li;
      }));
      if (now !== turn) return; const heard = [];
      for (const { a: s, l } of talks || []) { const f = l.filter(x => words.every(w => x.b.includes(w))); if (!f.length) continue; const li = document.createElement('li'), a = document.createElement('a'), k = document.createElement('span'), d = document.createElement('p'); a.href = s.getAttribute('href') + '?find=' + encodeURIComponent(q.value.trim()); a.textContent = s.textContent; k.className = 'mut'; k.textContent = ` Said in ${f.length} ${f.length === 1 ? 'line' : 'lines'}`; d.textContent = f[0].x; li.append(a, k, d); heard.push(li); } hits.append(...heard);
      const n = found.length + heard.length; if (talks) { count.textContent = n ? `${n} ${n === 1 ? 'result' : 'results'} found` : 'Nothing matches that.'; return; }
      count.textContent = found.length ? `${found.length} ${found.length === 1 ? 'page' : 'pages'} found` : 'No page matches that.';
    }
    q.oninput = () => { clearTimeout(timer); timer = setTimeout(show, 150); }; form.onsubmit = e => { e.preventDefault(); show(); };
    q.value = new URLSearchParams(location.search).get('q') || ''; if (q.value) show();
  });

  // Finds words in a transcript. Choosing a time shows everything around that line again
  function sift(talk) {
    const box = document.createElement('div'), l = document.createElement('label'), q = document.createElement('input'), n = document.createElement('p'), rows = [...talk.children].map(li => ({ li, b: flat(li.querySelector('p').textContent) })); let timer;
    q.type = 'search'; q.id = 'find-said'; q.autocomplete = 'off'; l.htmlFor = q.id; l.textContent = 'Find what was said'; n.setAttribute('role', 'status'); box.className = 'sift'; box.append(l, q, n); talk.before(box);
    const run = () => { const w = flat(q.value).split(/\s+/).filter(Boolean); let k = 0; for (const r of rows) { r.li.hidden = !w.every(x => r.b.includes(x)); if (!r.li.hidden) k++; } n.textContent = w.length ? k ? `${k} ${k === 1 ? 'line' : 'lines'}. Choose a time to see what was said around it.` : 'Nobody said that.' : ''; };
    q.oninput = () => { clearTimeout(timer); timer = setTimeout(run, 150); }; talk.addEventListener('click', e => { if (e.target.closest('.at') && q.value) { q.value = ''; run(); } });
    q.value = new URLSearchParams(location.search).get('find') || ''; if (q.value) run();
  }

  // Zoom for every map, and measuring for those with a scale. Nothing a player draws is kept or sent anywhere
  function mapTools(map) {
    const sheet = map.querySelector('.sheet'), img = sheet.querySelector('img'), bar = document.createElement('div'), touch = matchMedia('(pointer:coarse)').matches; let z = 1, far = null, g = null, press = null, drag = null, pinch = null, held = null;
    const button = (t, f, name) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; if (name) b.setAttribute('aria-label', name); b.onclick = f; return b; }, group = (name, ...l) => { const d = document.createElement('div'); d.setAttribute('role', 'group'); d.setAttribute('aria-label', name); d.append(...l); return d; };
    // ---- zoom, which keeps the spot at x, y on the screen where it is
    const least = () => map.clientWidth / Math.max(map.clientWidth, 640);
    function zoom(to, x, y) {
      const a = sheet.getBoundingClientRect(); z = Math.max(least(), Math.min(6, to)); sheet.style.setProperty('--z', z);
      const n = sheet.getBoundingClientRect(); map.scrollLeft += n.left + (x - a.left) / a.width * n.width - x; map.scrollTop += n.top + (y - a.top) / a.height * n.height - y; out.disabled = z <= least(); into.disabled = z >= 6; paint();
    }
    const step = k => { const r = map.getBoundingClientRect(); zoom(z * k, r.left + r.width / 2, r.top + r.height / 2); }, out = button('−', () => step(1 / 1.5), 'Zoom out'), into = button('+', () => step(1.5), 'Zoom in');
    map.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); const d = e.deltaMode ? e.deltaY * 20 : e.deltaY; zoom(z * Math.exp(-Math.max(-20, Math.min(20, d)) * .01), e.clientX, e.clientY); }, { passive: false });
    const two = t => ({ d: Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1, x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });
    map.addEventListener('touchstart', e => { 
      if (e.touches.length === 2) { e.preventDefault(); held = null; pinch = two(e.touches); return; } if (!g || e.touches.length > 1 || !tall()) return;
      const t = e.touches[0], r = sheet.getBoundingClientRect(), off = p => Math.hypot(r.left + p.x * r.width / 100 - t.clientX, r.top + p.y * r.height / 100 - t.clientY), i = g.pts.reduce((b, p, n) => off(p) < Math.min(26, b < 0 ? 99 : off(g.pts[b])) ? n : b, -1); if (i < 0) return;
      e.preventDefault(); const p = g.pts[i]; held = { i, dx: r.left + p.x * r.width / 100 - t.clientX, dy: r.top + p.y * r.height / 100 - t.clientY }; // a finger covers the spot it touches, so a point already set can be dragged into place
    }, { passive: false });
    map.addEventListener('touchmove', e => { if (held && g) { e.preventDefault(); g.pts[held.i] = spot(e.touches[0].clientX + held.dx, e.touches[0].clientY + held.dy); return paint(); } if (!pinch || e.touches.length !== 2) return; e.preventDefault(); const n = two(e.touches); map.scrollLeft += pinch.x - n.x; map.scrollTop += pinch.y - n.y; zoom(z * n.d / pinch.d, n.x, n.y); pinch = n; }, { passive: false });
    for (const t of ['touchend', 'touchcancel']) map.addEventListener(t, e => { if (e.touches.length < 2) pinch = null; if (!e.touches.length) held = null; });
    // ---- a mouse drags the map, with the middle button while measuring
    map.addEventListener('pointerdown', e => {
      press = null; if (e.pointerType !== 'mouse' || e.target.closest('.pin') || e.target === map) return;
      if (e.button === 1 || (e.button === 0 && !g)) { e.preventDefault(); map.focus({ preventScroll: true }); drag = [e.clientX, e.clientY]; map.setPointerCapture(e.pointerId); map.classList.add('moving'); } else if (e.button === 0) press = { x: e.clientX, y: e.clientY };
    });
    map.addEventListener('mousedown', e => { if (e.button === 1 && !e.target.closest('.pin')) e.preventDefault(); }); map.addEventListener('dragstart', e => { if (!e.target.closest('.pin')) e.preventDefault(); });
    map.addEventListener('lostpointercapture', () => { drag = null; map.classList.remove('moving'); });
    map.addEventListener('pointermove', e => {
      if (drag) { map.scrollLeft += drag[0] - e.clientX; map.scrollTop += drag[1] - e.clientY; drag = [e.clientX, e.clientY]; return; }
      if (!g || e.pointerType !== 'mouse' || !tall()) return;
      if (press && !press.on && e.buttons & 1 && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6) { press.on = true; if (g.done || !g.pts.length) add(spot(press.x, press.y)); }
      g.at = spot(e.clientX, e.clientY); if (g.pts.length && !g.done) paint();
    });
    map.addEventListener('pointerleave', () => { if (g?.at) { g.at = null; paint(); } });
    // ---- measuring: g is { mode, pts, done, at }, where at follows the mouse
    const scale = [+map.dataset.wide, map.dataset.unit, +map.dataset.tall], svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), labels = document.createElement('div'), say = document.createElement('p'), show = pts => far.say(far.length(pts, scale), scale[1], 'en');
    const tall = () => img.naturalWidth ? img.naturalHeight / img.naturalWidth : 0, spot = (x, y) => { const r = sheet.getBoundingClientRect(), p = (v, a, n) => Math.max(0, Math.min(100, 100 * (v - a) / n)); return { x: p(x, r.left, r.width), y: p(y, r.top, r.height) }; };
    function add(p) { if (g.done) { g.pts = []; g.done = false; } g.pts.push(p); if (g.mode === 'line' && g.pts.length === 2) g.done = true; }
    function start(mode) { g = { mode, pts: [], done: false, at: null }; for (const [b, m] of [[line, 'line'], [path, 'path']]) b.setAttribute('aria-pressed', m === mode); paint(); }
    function stop() { g = null; paint(); }
    const end = () => { if (g.pts.length > 1) g.done = true; paint(); }, undo = () => { g.pts.pop(); g.done = false; g.at = null; paint(); }, clear = () => { g.pts = []; g.done = false; paint(); };
    const measure = button('Measure', async () => { if (g) return stop(); try { far ??= await import('./measure.js'); } catch { say.hidden = false; say.textContent = 'Measuring could not load. Check your connection and try again.'; return; } start('line'); });
    const line = button('Line', () => start('line')), path = button('Path', () => start('path')), finish = button('Finish path', end), back = button('Undo', undo, 'Undo last point'), wipe = button('Clear', clear), kinds = group('What to measure', line, path), edit = group('Change the measurement', finish, back, wipe);
    function paint() {
      sheet.classList.toggle('measuring', !!g); measure.setAttribute('aria-pressed', !!g); svg.toggleAttribute('hidden', !g); for (const x of [labels, say, kinds, edit]) x.hidden = !g; if (!g) return;
      const pts = g.at && g.pts.length && !g.done ? [...g.pts, g.at] : g.pts, w = sheet.clientWidth, h = w * tall(), d = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(''), dots = pts.map(p => `M${p.x} ${p.y}h.001`).join(''), last = pts.at(-1);
      svg.innerHTML = ['edge', 'ink'].map(c => `<path class="${c}" d="${d}"/><path class="${c} dot" d="${dots}"/>`).join('');
      const tag = (x, y, up, t, c) => { const s = document.createElement('span'); s.className = c; s.textContent = t; s.style.cssText = `left:${x}%;top:${y}%;transform:translate(${-x}%,${up})`; return s; }, l = [];
      if (pts.length > 2) pts.slice(1).forEach((b, i) => { const a = pts[i]; if (Math.hypot((b.x - a.x) * w, (b.y - a.y) * h) >= 9000) l.push(tag((a.x + b.x) / 2, (a.y + b.y) / 2, '-50%', show([a, b]), 'leg')); });
      if (pts.length > 1) l.push(tag(last.x, last.y, h - last.y / 100 * h > 48 ? '14px' : 'calc(-100% - 14px)', show(pts), 'sum')); labels.replaceChildren(...l);
      const n = g.pts.length, tap = touch ? 'Tap' : 'Click', t = n > 1 ? show(g.pts) + (g.mode === 'path' ? ` in ${n - 1} ${n === 2 ? 'leg' : 'legs'}` : '') : n ? `${tap} the ${g.mode === 'path' ? 'next' : 'other'} point.` : `${tap} where to start.`; if (say.textContent !== t) say.textContent = t; // read aloud, so only when it changes
      finish.hidden = back.hidden = g.mode !== 'path'; finish.disabled = n < 2 || g.done; back.disabled = wipe.disabled = !n; // greyed out, not removed, so that the map never moves under a finger
    }
    sheet.addEventListener('click', e => {
      if (!g) return; e.preventDefault(); const dragged = press?.on; press = null; if (!tall()) return; if (e.detail > 1 && !dragged) { if (g.mode === 'path') end(); return; } // the first click of the two already added the point
      add(spot(e.clientX, e.clientY)); g.at = null; paint();
    });
    addEventListener('keydown', e => {
      if (!g && e.key === 'Escape' && isFull()) return history.back(); if (!g || e.ctrlKey || e.altKey || e.metaKey || e.target.closest('input')) return;
      if (e.key === 'Escape') g.pts.length && !g.done ? clear() : stop(); else if (e.key === 'Backspace' && g.pts.length) undo(); else if (e.key === 'Enter' && g.mode === 'path' && !e.target.closest('button,a')) end(); else return; e.preventDefault();
    });
    // ---- the map on the whole screen. It counts as a step in the browser, so the phone's back button closes it
    const box = document.createElement('div'), isFull = () => box.classList.contains('full'), others = () => [...document.querySelectorAll('.skip,header,.title,.back,.info'), ...[...box.parentElement.children].filter(x => x !== box)], full = button('Full screen', () => { if (isFull()) return history.back(); history.pushState({ map: 1 }, ''); fill(true); });
    function fill(on) { if (on === isFull()) return; const r = map.getBoundingClientRect(), a = sheet.getBoundingClientRect(), x = (r.left + r.width / 2 - a.left) / a.width, y = (r.top + r.height / 2 - a.top) / a.height; box.classList.toggle('full', on); document.documentElement.classList.toggle('still', on); full.textContent = on ? 'Exit full screen' : 'Full screen'; for (const o of others()) o.inert = on; step(1); map.scrollLeft = x * sheet.offsetWidth - map.clientWidth / 2; map.scrollTop = y * sheet.offsetHeight - map.clientHeight / 2; if (!on) box.scrollIntoView({ block: 'nearest' }); }
    addEventListener('popstate', e => fill(!!e.state?.map)); if (history.state?.map) history.replaceState(null, '');
    addEventListener('resize', () => step(1)); img.addEventListener('load', paint); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true'); labels.className = 'labels'; labels.setAttribute('aria-hidden', 'true'); say.setAttribute('role', 'status');
    bar.className = 'tools'; bar.append(group('Zoom', out, into), full); box.className = 'viewer'; map.before(box); box.append(bar, map); if (scale[0] > 0 && scale[2] > 0) { bar.append(measure, kinds, say, edit); sheet.append(svg, labels); } paint(); step(1);
  }
})();
