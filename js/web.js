// Places the pages of the link map: every page pushes the others away, links pull, and all drift to the middle.
// N: [{ x, y, n }] where n counts a page's links; E: [[a, b]]. Moves the pages and gives nothing back.
export function settle(N, E) {
  const steps = N.length > 400 ? 160 : 260, FAST = 60, home = .008 * Math.min(1, 120 / N.length);
  N.forEach((n, i) => { n.x = Math.cos(i * 2.4) * 18 * Math.sqrt(i + 1); n.y = Math.sin(i * 2.4) * 18 * Math.sqrt(i + 1); n.vx = n.vy = 0; });
  // A page with many links is pulled by all of them at once. Unless each pull is weaker for it, the pages overshoot further every step and fly apart
  const pulls = E.map(([a, b]) => Math.min(.04, .25 / Math.min(a.n, b.n)) * 2 / (a.n + b.n));
  for (let s = 0; s < steps; s++) {
    const k = 1 - s / steps;
    for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) {
      const a = N[i], b = N[j], dx = a.x - b.x || .1, dy = a.y - b.y || .1, q = dx * dx + dy * dy; if (q > 90000) continue;
      const l = Math.sqrt(q), f = Math.min(8, 2600 / q) / l; a.vx += f * dx; a.vy += f * dy; b.vx -= f * dx; b.vy -= f * dy;
    }
    E.forEach(([a, b], i) => { const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, f = (l - 95) / l * pulls[i]; a.vx += f * dx * b.n; a.vy += f * dy * b.n; b.vx -= f * dx * a.n; b.vy -= f * dy * a.n; });
    for (const n of N) { n.vx -= n.x * home; n.vy -= n.y * home; const c = Math.min(1, FAST / (Math.hypot(n.vx, n.vy) || 1)); n.x += n.vx * c * k; n.y += n.vy * c * k; n.vx *= .6 * c; n.vy *= .6 * c; }
  }
}
// How far out and in the map goes, and an offset that keeps the middle of the view on the web, so it can never be lost
export const reach = fit => [Math.min(.15, fit * .7), 5];
export const within = (o, z, lo, hi, size) => Math.max(size / 2 - hi * z, Math.min(size / 2 - lo * z, o));
// About how far apart pages stand where most of them are, leaving out the few at the edges
export function spacing(xs, ys) { const mid = l => { const s = [...l].sort((a, b) => a - b), n = s.length - 1; return s[Math.ceil(n * .9)] - s[Math.floor(n * .1)]; }; return Math.max(40, Math.sqrt(mid(xs) * mid(ys) / (.64 * xs.length))); }
