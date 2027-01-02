// Pictures of book pages, read on the device itself. corners() looks for the page in a photo, cut() straightens it,
// even() takes out the shadows and words() turns it into text with Tesseract, which is packed in ocr/ and never goes online.

// The matrix that takes the unit square to four corners: top left, top right, bottom right, bottom left
function square([[a, b], [c, d], [e, f], [g, h]]) {
  const sx = a - c + e - g, sy = b - d + f - h, x1 = c - e, x2 = g - e, y1 = d - f, y2 = h - f, k = x1 * y2 - x2 * y1, u = (sx * y2 - x2 * sy) / k, v = (x1 * sy - sx * y1) / k;
  return [c - a + u * c, g - a + v * g, a, d - b + u * d, h - b + v * h, b, u, v];
}
const gap = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);

// { g, w, h }: the part of the picture inside the corners (0 to 1 across and down), in grey, upright. `most` is its longest side
export function cut({ data, width, height }, corners, most = 3200) {
  const q = corners.map(([x, y]) => [x * width, y * height]), W = Math.max(gap(q[0], q[1]), gap(q[3], q[2])), H = Math.max(gap(q[0], q[3]), gap(q[1], q[2])), k = Math.min(most / Math.max(W, H), Math.max(1, Math.min(2, 2000 / Math.max(W, H)))), w = Math.max(8, Math.round(W * k)), h = Math.max(8, Math.round(H * k)), g = new Uint8ClampedArray(w * h), m = square(q);
  for (let y = 0, n = 0; y < h; y++) for (let x = 0; x < w; x++, n++) {
    const s = (x + .5) / w, t = (y + .5) / h, z = m[6] * s + m[7] * t + 1, X = Math.min(width - 1.01, Math.max(0, (m[0] * s + m[1] * t + m[2]) / z - .5)), Y = Math.min(height - 1.01, Math.max(0, (m[3] * s + m[4] * t + m[5]) / z - .5)), i = X | 0, j = Y | 0, fx = X - i, fy = Y - j, o = (j * width + i) * 4, p = o + width * 4;
    const v = c => (data[o + c] * (1 - fx) + data[o + 4 + c] * fx) * (1 - fy) + (data[p + c] * (1 - fx) + data[p + 4 + c] * fx) * fy; g[n] = v(0) * .25 + v(1) * .6 + v(2) * .15; // red headings stay dark
  }
  return { g, w, h };
}
// Paper becomes white whatever light fell on it: every spot is compared with the brightest around it
export function even({ g, w, h }) {
  const S = Math.max(12, Math.round(Math.max(w, h) / 90)), cw = Math.ceil(w / S), ch = Math.ceil(h / S); let c = new Float32Array(cw * ch);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const bin = new Uint16Array(256); let n = 0; for (let j = y * S; j < Math.min(h, (y + 1) * S); j += 2) for (let i = x * S; i < Math.min(w, (x + 1) * S); i += 2) { bin[g[j * w + i]]++; n++; } let k = 255, left = n * .12; while (k > 0 && (left -= bin[k]) > 0) k--; c[y * cw + x] = k; }
  const spread = (f, r) => { const o = new Float32Array(cw * ch); for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { let a = 0, n = 0; for (let j = Math.max(0, y - r); j <= Math.min(ch - 1, y + r); j++) for (let i = Math.max(0, x - r); i <= Math.min(cw - 1, x + r); i++) { const v = c[j * cw + i]; if (f) a = Math.max(a, v); else { a += v; n++; } } o[y * cw + x] = f ? a : a / n; } c = o; }; spread(true, 1); spread(false, 2);
  const out = new Uint8ClampedArray(w * h); for (let y = 0, n = 0; y < h; y++) { const fy = Math.min(ch - 1, Math.max(0, (y + .5) / S - .5)), j = Math.min(Math.max(0, ch - 2), fy | 0), v = fy - j; for (let x = 0; x < w; x++, n++) { const fx = Math.min(cw - 1, Math.max(0, (x + .5) / S - .5)), i = Math.min(Math.max(0, cw - 2), fx | 0), u = fx - i, o = j * cw + i, r = cw > 1 ? 1 : 0, d = ch > 1 ? cw : 0, b = (c[o] * (1 - u) + c[o + r] * u) * (1 - v) + (c[o + d] * (1 - u) + c[o + d + r] * u) * v; out[n] = (g[n] / Math.max(24, b) - .25) * 340; } }
  return { g: out, w, h };
}
export function canvas({ g, w, h }) { const c = document.createElement('canvas'); c.width = w; c.height = h; const i = new ImageData(w, h); for (let n = 0, p = 0; n < g.length; n++, p += 4) { i.data[p] = i.data[p + 1] = i.data[p + 2] = g[n]; i.data[p + 3] = 255; } c.getContext('2d').putImageData(i, 0, 0); return c; }

// Where the page is in a photo: a bright part with the shape of a page. A shadow over it makes any one level of brightness
// wrong, so many are tried and the part that fills its four corners best is taken. [top left, top right, bottom right, bottom left]
export const WHOLE = [[0, 0], [1, 0], [1, 1], [0, 1]];
export function corners({ data, width: w, height: h }) { // a small copy of the photo is enough, some 240 across
  const n = w * h, g = new Uint8Array(n), wide = new Uint8Array(n); let best = null; for (let i = 0; i < n; i++) g[i] = data[i * 4] * .25 + data[i * 4 + 1] * .6 + data[i * 4 + 2] * .15;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let j = Math.max(0, y - 2); j <= Math.min(h - 1, y + 2); j++) for (let i = Math.max(0, x - 2); i <= Math.min(w - 1, x + 2); i++) if (g[j * w + i] > m) m = g[j * w + i]; wide[y * w + x] = m; } // the letters are gone from this one
  for (let at = 24; at < 220; at += 6) {
    const seen = new Uint8Array(n); let big = []; for (let i = 0; i < n; i++) if (!seen[i] && wide[i] > at) { const l = [i]; seen[i] = 1; for (let k = 0; k < l.length; k++) { const p = l[k], x = p % w; for (const q of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < n && !seen[q] && wide[q] > at) { seen[q] = 1; l.push(q); } } if (l.length > big.length) big = l; }
    if (big.length < n * .15 || big.length > n * .97) continue; const end = f => { let b = big[0], v = -Infinity; for (const p of big) { const s = f(p % w, p / w | 0); if (s > v) { v = s; b = p; } } return [b % w, b / w | 0]; };
    const c = [end((x, y) => -x - y), end((x, y) => x - y), end((x, y) => x + y), end((x, y) => y - x)], area = Math.abs(c.reduce((s, [x, y], i) => { const [a, b] = c[(i + 1) % 4]; return s + x * b - a * y; }, 0)) / 2, off = Math.abs(big.length / area - 1.015); if (area < n * .15 || off > .12) continue;
    const mx = c.reduce((t, p) => t + p[0], 0) / 4, my = c.reduce((t, p) => t + p[1], 0) / 4, brim = (x, y) => x < 4 || y < 4 || x > w - 5 || y > h - 5, side = c.map(([x, y], i) => { // at the edge of a page the light changes at once, at the edge of a shadow it does not
      const [a, b] = c[(i + 1) % 4], far = Math.hypot(a - x, b - y) || 1; let u = (b - y) / far, v = (x - a) / far; if (u * (mx - x) + v * (my - y) < 0) { u = -u; v = -v; } const l = []; for (let k = 2; k < 15; k++) { const X = x + (a - x) * k / 16, Y = y + (b - y) * k / 16, val = d => wide[Math.round(Y + v * d) * w + Math.round(X + u * d)]; l.push(brim(X, Y) || brim(X - u * 5, Y - v * 5) ? .3 : Math.log((val(3) + 8) / (val(-5) + 8))); } return l.sort((p, q) => p - q)[6];
    }), edge = Math.min(.6, ...side), score = off - edge; if (edge > .12 && (!best || score < best.score)) best = { c, score };
  }
  const mid = [(best?.c ?? []).reduce((s, p) => s + p[0], 0) / 4, (best?.c ?? []).reduce((s, p) => s + p[1], 0) / 4], back = (v, m) => v + Math.sign(m - v) * 2; // the letters went by making all that is bright two dots wider
  return best ? best.c.map(([x, y]) => [x < 3 || x > w - 4 ? Math.round(x / (w - 1)) : back(x, mid[0]) / (w - 1), y < 3 || y > h - 4 ? Math.round(y / (h - 1)) : back(y, mid[1]) / (h - 1)]) : WHOLE;
}

// Books print in columns, and each is read by itself. [{ x, y, w, h }] in reading order: what runs across the whole page
// (a chapter's title) parts the columns above it from those below
export function columns({ g, w, h }) {
  const S = Math.max(1, Math.round(w / 800)), cw = Math.floor(w / S), ch = Math.floor(h / S), ink = new Uint8Array(cw * ch); // a small copy is enough for this
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { let d = 0; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) if (g[(y * S + j) * w + x * S + i] < 130) d++; ink[y * cw + x] = d > S * S * .3 ? 1 : 0; }
  const edge = Math.round(cw * .012); for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (x < edge || x >= cw - edge || y < edge || y >= ch - edge) ink[y * cw + x] = 0;
  const sum = new Int32Array((cw + 1) * ch); for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) sum[y * (cw + 1) + x + 1] = sum[y * (cw + 1) + x] + ink[y * cw + x]; const row = (y, a, b) => sum[y * (cw + 1) + b] - sum[y * (cw + 1) + a];
  const split = (x0, x1, y0, y1, deep) => {
    const width = x1 - x0, half = Math.max(2, Math.round(cw * .007)), whole = [{ x: x0, y: y0, w: width, h: y1 - y0 }]; let best = null; if (deep > 2 || width < cw * .3 || y1 - y0 < ch * .06) return whole;
    let full = 0; const used = []; for (let y = y0; y < y1; y++) { used[y] = row(y, x0, x1) > 1; if (used[y]) full++; } if (full < ch * .03) return whole;
    for (let x = x0 + Math.round(width * .22); x < x1 - width * .22; x++) { let over = 0, l = 0, r = 0; for (let y = y0; y < y1; y++) if (used[y]) { if (row(y, x - half, x + half)) over++; if (row(y, x0, x - half) > 2) l++; if (row(y, x + half, x1) > 2) r++; } const part = over / full, mid = Math.abs((x - x0) / width - .5); if (part < .16 && Math.min(l, r) > full * .12 && (!best || part + mid * .1 < best.part + best.mid * .1)) best = { x, part, mid }; }
    if (!best) return whole; const out = [], over = y => row(y, best.x - half, best.x + half) > 0, room = Math.round(ch * .006); let y = y0; // bands that the gap runs through, and bands across it
    const across = []; for (let n = y0; n < y1; n++) if (over(n)) { const z = across.at(-1); if (z && n - z[1] <= room * 2) z[1] = n + 1; else across.push([n, n + 1]); }
    const solid = across.filter(([a, b]) => { let c = 0; for (let n = a; n < b; n++) if (row(n, x0, best.x - half) && row(n, best.x + half, x1)) c++; return b - a > room && c > (b - a) * .4; }).map(([a, b]) => { while (a > y0 && row(a - 1, x0, x1)) a--; while (b < y1 && row(b, x0, x1)) b++; return [a, b]; });
    for (const [a, b] of [...solid, [y1, y1]]) { if (a - y > room) out.push(...split(x0, best.x, y, a, deep + 1), ...split(best.x, x1, y, a, deep + 1)); if (b > a) out.push({ x: x0, y: a, w: width, h: b - a }); y = Math.max(y, b); } return out;
  };
  return split(0, cw, 0, ch, 0).map(c => { // without the empty paper around it
    let { x, y } = c, X = x + c.w, Y = y + c.h; const col = k => { let n = 0; for (let j = y; j < Y; j++) n += ink[j * cw + k]; return n; }; while (y < Y && !row(y, x, X)) y++; while (Y > y && !row(Y - 1, x, X)) Y--; while (x < X && !col(x)) x++; while (X > x && !col(X - 1)) X--; const m = 6; if (X - x < cw * .02 || Y - y < 5) return null;
    x = Math.max(c.x, x - m); y = Math.max(0, y - m); X = Math.min(c.x + c.w, X + m); Y = Math.min(ch, Y + m); return { x: x * S, y: y * S, w: (X - x) * S, h: (Y - y) * S };
  }).filter(Boolean);
}
// One column as a picture of its own, with sloping lines made level: paper near the spine bends each column its own way
export function level({ g, w, h }, r) {
  const S = 3, cw = Math.floor(r.w / S), ch = Math.floor(r.h / S), dots = []; for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (g[(r.y + y * S) * w + r.x + x * S] < 120) dots.push(x, y);
  let slope = 0, top = 0; const sharp = k => { const n = new Int32Array(ch + 400); for (let i = 0; i < dots.length; i += 2) { const y = Math.round(dots[i + 1] - k * dots[i]) + 200; if (y >= 0 && y < n.length) n[y]++; } let s = 0; for (let i = 1; i < n.length; i++) s += (n[i] - n[i - 1]) ** 2; return s; };
  for (let k = -.09; k <= .0901; k += .006) { const s = sharp(k) * (1 - Math.abs(k) * .5); if (s > top) { top = s; slope = k; } } const c = slope; for (let k = c - .005; k <= c + .005; k += .001) { const s = sharp(k); if (s > top) { top = s; slope = k; } }
  const M = 24, lift = Math.ceil(Math.abs(slope) * r.w), W = r.w + M * 2, H = r.h + M * 2 + lift, o = new Uint8ClampedArray(W * H).fill(255), low = slope < 0 ? lift : 0;
  for (let x = 0; x < r.w; x++) { const d = slope * x, i = Math.floor(d), f = d - i; for (let y = -lift; y < r.h; y++) { const to = y + M + low; if (to < 0 || to >= H) continue; const a = r.y + y + i, b = a + 1; if (a < r.y || b >= r.y + r.h) continue; o[to * W + x + M] = g[a * w + r.x + x] * (1 - f) + g[b * w + r.x + x] * f; } }
  return { g: o, w: W, h: H, slope };
}

// ---- from what was seen to what was written
const SMALL = /^(?:a|an|and|as|at|by|for|from|in|into|of|on|or|the|to|vs|with)$/i, KEEP = /^(?:STR|DEX|CON|INT|WIS|CHA|AC|HP|CR|DC|XP|PB|GP|SP|CP|MOD|SAVE|[IVX]+|\(?[+\-−–\d(].*)$/;
const heads = s => { // small capitals are read as a mixture: "AcTIONS", "GULL STORM"
  const w = s.split(' '), odd = x => /[A-Z]/.test(x.slice(1)) && !KEEP.test(x), n = w.filter(x => /[a-z]/i.test(x)); if (s.length > 60 || /[.,;]$|\d\s*\(|:\s/.test(s.replace(/^chapter \d+: /i, '')) && !/^chapter/i.test(s) || !n.some(odd) || !n.every(x => odd(x) || /^[A-Z]/.test(x) || SMALL.test(x))) return s;
  return w.map((x, i) => i && SMALL.test(x) ? x.toLowerCase() : odd(x) ? x.toLowerCase().replace(/(^|[-(/“"])([a-z])/g, (_, a, b) => a + b.toUpperCase()) : x).join(' ');
};
export function mend(s) { // what a reader of pictures mistakes in game text
  s = s.replace(/^[\s|_~=\-—–.,'‘’"“”:;°*«»\\/]+(?=[A-Za-z(\d])/, m => /[“"]\s*$/.test(m) ? '“' : '').replace(/[\s|_~=—«»\\]+$/, '').replace(/\s[|¦]\s/g, ' ').replace(/^[¢©®»+]\s+(?=[A-Z])/, '• ').replace(/\s{2,}/g, ' ');
  const dig = x => x.replace(/[lI|!]/g, '1').replace(/[oO]/g, '0').replace(/[sS]/g, '5');
  s = s.replace(/\b([\dlIO]{0,2})d([\dlIOoS]{1,3})\b/g, (m, a, b) => /^(?:4|6|8|10|12|20|100)$/.test(dig(b)) && (/\d/.test(a + b) || a) && !/^(?:Id|ld)$/.test(m) ? dig(a) + 'd' + dig(b) : m).replace(/\b(DC|AC|CR|HP) ([\dlIOo]{1,3})\b/g, (_, a, b) => `${a} ${dig(b)}`).replace(/\bHi[tl]{1,2}:/g, 'Hit:').replace(/\bfi[.,]/g, 'ft.').replace(/(\d) ?(?:fr|fi|f1|tt)\.(?=[\s,)]|$)/g, '$1 ft.').replace(/(\d ft)\b(?!\.)/g, '$1.').replace(/\.\.(?=[\s,])/g, '.,').replace(/\( /g, '(').replace(/ \)/g, ')').replace(/([+−-]) ?(\d+) ta hit/g, '$1$2 to hit');
  return heads(s.trim());
}
// The line of six ability scores: each has its modifier beside it, so one can mend or doubt the other. Gives [text, sure] or null
const scores = s => {
  const n = [...s.replace(/[lI|!]/g, '1').replace(/[oO]/g, '0').replace(/[sS]/g, '5').replace(/B/g, '8').matchAll(/(\d{1,2})\s*[([{]\s*([^\s\d)]?)\s*(\d{0,2})\s*[)\]}]?/g)]; if (n.length !== 6) return null; let sure = true;
  const t = n.map(([, a, sign, b]) => { const m = Math.floor((a - 10) / 2); if (+a > 30 || +a < 1 || +b % 10 !== Math.abs(m) % 10 || sign && /[-−–—]/.test(sign) !== m < 0 && m) sure = false; return `${+a} (${m < 0 ? '' : '+'}${m})`; }); return [t.join(' '), sure];
};
// Headings inside a monster are set large, in colour and on a rule, which is hard on the reader: "FRACTIONS ne", "AcrioNs"
const far = (a, b) => { let p = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(p[j] + 1, n[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = n; } return p[b.length]; };
const part = s => { const t = s.toLowerCase().replace(/[^a-z ]/g, '').trim(); return ['Actions', 'Reactions', 'Bonus Actions', 'Legendary Actions', 'Lair Actions', 'Mythic Actions', 'Villain Actions'].map(h => [h, Math.min(far(t, h.toLowerCase()), /\s/.test(h) ? 99 : far(t.split(' ')[0], h.toLowerCase()) + (t.includes(' ') ? .5 : 0))]).sort((a, b) => a[1] - b[1]).find(([h, n]) => n <= (h.length > 8 ? 3 : 2))?.[0]; };
const name = s => /^(?:[A-Z][A-Za-z'’-]{3,}|of|the|and|[A-Z]{2,})(?: (?:[A-Z][A-Za-z'’-]{2,}|of|the|and)){0,4}$/.test(s) && /[A-Z]\S{3}/.test(s);
// lines: [{ text, sure, gap }], where sure is 0 to 100 and gap says that room was left above. Gives the text and the words to check
export function written(lines) {
  const out = [], doubt = []; let gap = false;
  for (const l of lines) {
    const raw = l.text.trim(), six = scores(raw); let t = six ? six[0] : mend(raw); if (/^(?:str|dex|con|int|wis|cha|\s)+$/i.test(t)) t = t.toUpperCase(); if (!six && t.length < 24 && l.sure < 90 && !/[.:,\d]/.test(t)) { const h = part(t); if (h && h.toLowerCase() !== t.toLowerCase()) { if (gap && out.length) out.push(''); gap = false; out.push(h); continue; } }
    const a = (t.match(/[a-z\d]/gi) || []).length; gap ||= l.gap; if (!t || !six && ( l.sure < 35 && !name(t) || a < 2 && !/^\d$/.test(t) || a < t.replace(/\s/g, '').length * .5 || l.sure < 60 && !/[a-z]{3}|\d/i.test(t))) { gap = true; continue; }
    if (/^Multiattack\./.test(t) && !/actions$/i.test(out.at(-1) ?? '')) { if (doubt.length && doubt.at(-1) === out.at(-1) && /^\S{1,12}$/.test(out.at(-1))) { doubt.pop(); out.pop(); } out.push('Actions'); gap = false; }
    if (gap && out.length) out.push(''); gap = false; out.push(t); if (six ? !six[1] : l.sure < 72) doubt.push(t);
  }
  return { text: out.join('\n'), doubt };
}

// ---- the reader itself, packed with the app, so nothing is sent anywhere. Started when first needed and let go when the pictures are done
let made = null, tell = null;
const start = () => made ??= (async () => {
  const at = new URL('../ocr/', import.meta.url).href, { default: T } = await import('../ocr/tesseract.js');
  const w = await T.createWorker('eng', 1, { workerPath: at + 'worker.js', corePath: at + 'tesseract-core-simd-lstm.js', langPath: at.replace(/\/$/, ''), workerBlobURL: false, cacheMethod: 'none', gzip: false, logger: m => { if (m.status === 'recognizing text') tell?.(m.progress); }, errorHandler: () => {} });
  await w.setParameters({ tessedit_pageseg_mode: '6' }); return w;
})().catch(e => { made = null; throw e; });
export const stop = async () => { const m = made; made = null; try { await (await m)?.terminate(); } catch {} };
// A line that was hard to read is read once more by itself, in other sizes, and the surest reading stays
async function again(w, pic, l, on) {
  const { x0, y0, x1, y1 } = l.box, h = y1 - y0, m = Math.round(h * .25); if (h < 8 || h > 400) return;
  for (const tall of [48, 72]) { on(); const k = tall / h, c = document.createElement('canvas'); c.width = (x1 - x0 + m * 2) * k; c.height = (h + m * 2) * k; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(pic, x0 - m, y0 - m, x1 - x0 + m * 2, h + m * 2, 0, 0, c.width, c.height); const { data } = await w.recognize(c, {}, { text: true }); if (data.confidence > l.sure && data.text.trim()) { l.text = data.text.trim().replace(/\n+/g, ' '); l.sure = data.confidence; } }
}
// a straightened page → { text, doubt }. onward(0 to 1) as it goes
export async function words(page, onward = () => {}) {
  const mine = start(), w = await mine, on = () => { if (made !== mine) throw new Error('Stopped'); }, cols = columns(page), all = cols.reduce((n, c) => n + c.w * c.h, 0), lines = []; let done = 0; on();
  for (const c of cols) {
    on(); const size = c.w * c.h; tell = p => onward((done + size * p) / all); const pic = canvas(level(page, c)), { data } = await w.recognize(pic, {}, { text: false, blocks: true }); tell = null; on(); done += size; onward(done / all);
    const own = (data.blocks ?? []).flatMap(b => b.paragraphs.flatMap(p => p.lines)).map(l => ({ text: l.text, sure: l.confidence, box: l.bbox })), weak = own.filter(l => l.sure < 82 && l.text.trim().length < 45 && /[a-z]{2}/i.test(l.text)).slice(0, 12); lines.push(...own);
    if (weak.length) { await w.setParameters({ tessedit_pageseg_mode: '7' }); for (const l of weak) { on(); await again(w, pic, l, on); } on(); await w.setParameters({ tessedit_pageseg_mode: '6' }); } // titles and headings, mostly
  }
  return written(lines);
}
