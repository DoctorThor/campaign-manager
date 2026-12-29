// Distances on a map. Spots are { x, y } in percent of the picture, as pins are. A scale is
// [how wide the whole picture is, the unit, height divided by width], kept as one list so that two devices never mix halves of it.
export const UNITS = ['miles', 'feet', 'km', 'm', 'yards', 'leagues', 'hexes', 'squares', 'days'];
const ONE = { miles: 'mile', feet: 'foot', yards: 'yard', leagues: 'league', hexes: 'hex', squares: 'square', days: 'day' };
export const ok = s => Array.isArray(s) && s[0] > 0 && s[2] > 0;
const leg = (a, b, tall) => Math.hypot(b.x - a.x, (b.y - a.y) * tall) / 100; // as a share of the picture's width
export const length = (pts, s) => pts.slice(1).reduce((n, p, i) => n + leg(pts[i], p, s[2]), 0) * s[0];
export const scaleFrom = ([a, b], n, unit, tall) => [n / leg(a, b, tall), unit, tall];
export function say(n, unit, lang) {
  const t = n.toLocaleString(lang, { maximumFractionDigits: n >= 100 ? 0 : n >= 10 ? 1 : 2 });
  return `${t} ${(t === '1' && ONE[unit]) || unit}`;
}
// How far one page's pin is from the pins of others, nearest first. A page pinned twice counts from its nearest pin.
export function from(id, map, others) {
  if (!ok(map.scale)) return []; const pins = map.pins || [], here = pins.filter(p => p.to === id), best = new Map(); if (!here.length) return [];
  for (const p of pins) if (p.to !== id && others(p.to)) best.set(p.to, Math.min(best.get(p.to) ?? Infinity, ...here.map(h => length([h, p], map.scale))));
  return [...best].map(([to, n]) => ({ to, n })).sort((a, b) => a.n - b.n);
}
