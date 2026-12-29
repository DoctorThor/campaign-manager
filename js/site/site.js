// The players' website works without this file. It adds the light and dark switch and the search.
(() => {
  const root = document.documentElement, KEY = 'encyclopedia-theme'; let t = null;
  try { t = localStorage.getItem(KEY); } catch {}
  root.dataset.theme = t === 'light' ? 'light' : 'dark';
  addEventListener('DOMContentLoaded', () => {
    const b = document.createElement('button'), name = () => { b.textContent = root.dataset.theme === 'dark' ? 'Light mode' : 'Dark mode'; };
    b.type = 'button'; b.className = 'theme'; name(); document.querySelector('header').append(b);
    b.onclick = () => { root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'; name(); try { localStorage.setItem(KEY, root.dataset.theme); } catch {} };
    const form = document.querySelector('#find'); if (!form) return;
    const q = form.querySelector('#q'), hits = document.querySelector('#hits'), all = document.querySelector('#all'), count = document.querySelector('#count'); let list = null, timer;
    const flat = s => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/’/g, "'").toLowerCase();
    async function show() {
      const words = flat(q.value).split(/\s+/).filter(Boolean); hits.hidden = !words.length; all.hidden = !!words.length; if (!words.length) { count.textContent = ''; return; }
      try { list ??= (await (await fetch('search.json')).json()).map(p => ({ ...p, a: flat(p.t), b: flat(p.x) })); } catch { hits.hidden = true; all.hidden = false; count.textContent = 'Search needs a connection. Every page is listed below.'; return; }
      const found = list.map(p => [p, words.every(w => p.a.includes(w)) ? (p.a.startsWith(words[0]) ? 0 : 1) : words.every(w => p.a.includes(w) || p.b.includes(w)) ? 2 : 9]).filter(x => x[1] < 9).sort((x, y) => x[1] - y[1]);
      hits.replaceChildren(...found.map(([p]) => {
        const li = document.createElement('li'), a = document.createElement('a'), k = document.createElement('span'), d = document.createElement('p'), i = Math.max(0, p.b.indexOf(words[0]) - 50);
        a.href = p.u; a.textContent = p.t; k.className = 'mut'; k.textContent = ' ' + p.k; d.textContent = p.x ? (i ? '…' : '') + p.x.slice(i, i + 150).trim() + (p.x.length > i + 150 ? '…' : '') : ''; li.append(a, k, d); return li;
      }));
      count.textContent = found.length ? `${found.length} ${found.length === 1 ? 'page' : 'pages'} found` : 'No page matches that.';
    }
    q.oninput = () => { clearTimeout(timer); timer = setTimeout(show, 150); }; form.onsubmit = e => { e.preventDefault(); show(); };
    q.value = new URLSearchParams(location.search).get('q') || ''; if (q.value) show();
  });
})();
