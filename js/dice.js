export const d = n => { const max = Math.floor(4294967296 / n) * n, a = new Uint32Array(1); do crypto.getRandomValues(a); while (a[0] >= max); return a[0] % n + 1; };
export const signed = n => (n < 0 ? '−' : '+') + Math.abs(n);
// "2d6+3", "4d6kh3", "1d20+5" with adv = 1 or -1 for the first d20
export function roll(expr, adv = 0) {
  const src = String(expr).toLowerCase().replace(/\s/g, '').replace(/[−–]/g, '-'), re = /([+-]?)(?:(\d*)d(\d+)(?:k([hl])(\d+))?|(\d+))/g;
  if (!src || src.replace(re, '') !== '') return null;
  let total = 0, nat = null; const parts = [];
  for (const m of src.matchAll(re)) {
    const sign = m[1] === '-' ? -1 : 1;
    if (m[6]) { total += sign * +m[6]; parts.push(`${sign < 0 ? '−' : parts.length ? '+' : ''}${m[6]}`); continue; }
    let n = m[2] ? +m[2] : 1, keep = m[5] ? +m[5] : null, hl = m[4]; const sides = +m[3];
    if (n < 1 || n > 200 || sides < 2 || sides > 1000) return null;
    const isAdv = adv && sides === 20 && n === 1 && nat === null; if (isAdv) { n = 2; keep = 1; hl = adv > 0 ? 'h' : 'l'; }
    const r = Array.from({ length: n }, () => d(sides)); let used = r.map((_, i) => i);
    if (keep) used = used.sort((a, b) => hl === 'l' ? r[a] - r[b] : r[b] - r[a]).slice(0, keep);
    const sum = used.reduce((a, i) => a + r[i], 0); total += sign * sum; if (sides === 20 && used.length === 1 && nat === null) nat = r[used[0]];
    parts.push(`${sign < 0 ? '−' : parts.length ? '+' : ''}[${r.map((v, i) => used.includes(i) ? v : `(${v})`).join(', ')}]`);
  }
  return { total, detail: parts.join(' '), nat };
}
