export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const LINK = /\[\[([^\[\]|\n]+)(?:\|([^\[\]\n]+))?\]\]/g;
const DICE = /\b\d{0,3}d(?:4|6|8|10|12|20|100)\b(?:\s?[+\-−–]\s?\d+\b)?/g;

// GM only blocks are cut out before anything is drawn for players. Wherever the marker sits (indented, in a list, in a
// quote) it counts, one block may hold another, and a block that is never closed hides the rest of the page.
const OPEN = /^[\s>*+\-\d.)#]*:::\s*secret/i, SHUT = /^[\s>]*:::\s*$/;
export function strip(src) {
  let n = 0; return String(src ?? '').replace(/\r/g, '').split('\n').filter(l => { if (OPEN.test(l)) { n++; return false; } if (n) { if (SHUT.test(l)) n--; return false; } return true; }).join('\n');
}

// All text is escaped; only the tags written here can appear.
export function inline(src, o = {}) {
  const keep = [], hold = h => `\u0001${keep.push(h) - 1}\u0002`;
  let s = String(src ?? '').replace(/[\u0001\u0002]/g, '')
    .replace(/`([^`]+)`/g, (_, c) => hold(`<code>${esc(c)}</code>`))
    .replace(LINK, (_, t, a) => hold(o.link ? o.link(t.trim(), a) : esc(a || t)))
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, t, u) => hold(`<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`));
  if (o.dice !== false) s = s.replace(DICE, d => hold(`<button class="dice" data-act="roll" data-x="${esc(d.replace(/\s/g, '').replace(/[−–]/g, '-'))}">${esc(d)}</button>`));
  s = esc(s).replace(/\*\*\*(.+?)\*\*\*/g, '<b><i>$1</i></b>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*([^*\s][^*]*?)\*/g, '<i>$1</i>').replace(/(^|\W)_([^_\s][^_]*?)_(?=\W|$)/g, '$1<i>$2</i>').replace(/~~(.+?)~~/g, '<s>$1</s>');
  const back = t => t.replace(/\u0001(\d+)\u0002/g, (_, n) => back(keep[n]));
  return back(s);
}

export function render(src, o = {}) {
  const L = (o.player ? strip(src) : String(src ?? '').replace(/\r/g, '')).split('\n'), out = []; let i = 0;
  const li = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/, starts = /^(#{1,6}\s|>|```|\s*:::|\s*([-*+]|\d+[.)])\s|(-{3,}|\*{3,})\s*$)/;
  const row = l => l.trim().replace(/^\||\|$/g, '').split('|').map(c => inline(c.trim(), o));
  while (i < L.length) {
    const l = L[i]; let m;
    if (!l.trim()) { i++; continue; }
    if (/^\s*:::\s*secret/i.test(l)) {
      const b = []; let n = 1; i++; while (i < L.length) { if (/^\s*:::\s*secret/i.test(L[i])) n++; else if (/^\s*:::\s*$/.test(L[i]) && !--n) break; b.push(L[i++]); } i++;
      out.push(`<aside class="secret"><b>GM only</b>${render(b.join('\n'), o)}</aside>`); continue;
    }
    if (/^```/.test(l)) { const b = []; i++; while (i < L.length && !/^```/.test(L[i])) b.push(L[i++]); i++; out.push(`<pre>${esc(b.join('\n'))}</pre>`); continue; }
    if (m = l.match(/^(#{1,6})\s+(.*)$/)) { const n = Math.min(6, m[1].length + 1); out.push(`<h${n}>${inline(m[2], o)}</h${n}>`); i++; continue; }
    if (/^(-{3,}|\*{3,})\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
    if (/^>/.test(l)) { const b = []; while (i < L.length && /^>/.test(L[i])) b.push(L[i++].replace(/^>\s?/, '')); out.push(`<blockquote>${render(b.join('\n'), o)}</blockquote>`); continue; }
    if (/^\s*\|/.test(l) && /^\s*\|?[\s:|-]+$/.test(L[i + 1] || '')) {
      const h = row(l), b = []; i += 2; while (i < L.length && /^\s*\|/.test(L[i])) b.push(row(L[i++]));
      out.push(`<div class="scroll"><table><tr>${h.map(c => `<th>${c}</th>`).join('')}</tr>${b.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table></div>`); continue;
    }
    if (li.test(l)) {
      const items = []; while (i < L.length && (m = L[i].match(li))) { items.push({ d: m[1].replace(/\t/g, '  ').length, ord: /\d/.test(m[2]), t: m[3] }); i++; }
      const build = () => {
        const d = items[0].d, tag = items[0].ord ? 'ol' : 'ul'; let h = `<${tag}>`;
        while (items.length && items[0].d >= d) {
          const it = items.shift(), c = it.t.match(/^\[([ xX])\]\s+(.*)$/);
          h += `<li${c ? ' class="task"' : ''}>${c ? `<span class="box${c[1] === ' ' ? '' : ' on'}" role="img" aria-label="${c[1] === ' ' ? 'Not done' : 'Done'}"></span>` : ''}${inline(c ? c[2] : it.t, o)}`;
          if (items.length && items[0].d > d) h += build(); h += '</li>';
        }
        return h + `</${tag}>`;
      };
      while (items.length) out.push(build()); continue;
    }
    const b = [l]; i++; while (i < L.length && L[i].trim() && !starts.test(L[i])) b.push(L[i++]);
    out.push(`<p>${b.map(x => inline(x, o)).join('<br>')}</p>`);
  }
  return out.join('');
}
export const links = src => Array.from(String(src ?? '').matchAll(LINK), m => m[1].trim());
export const plain = (s, player) => (player ? strip(s) : String(s ?? '')).replace(/:::\s*secret|:::/gi, '').replace(LINK, (_, t, a) => a || t).replace(/[#>*_`]/g, '');
