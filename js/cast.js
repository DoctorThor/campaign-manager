// What goes on the player screen (js/screen.js, a window of its own). Everything sent is built here from
// nothing, and adds only what the players may see. `veil` on a combatant keeps it off the screen.
export const cast = { on: false, w: 16, h: 9, spec: null, foes: false, hurt: true }; // spec is { id, name, pins, part }: what is shown, and how
export const kindOf = d => d?.deleted ? '' : d?.kind === 'enc' ? 'fight' : !d?.img ? '' : d.kind === 'map' ? 'map' : ['entry', 'image'].includes(d.kind) ? 'picture' : '';
export function fight(e, turns, o) { // turns: who acts when, each a list of { n, pc, ally, veil, hp, max, conds, id, band }
  const here = l => l.some(c => c.id === e.turn), list = []; let at = -1;
  if (!(e.round > 0)) return { kind: 'fight', round: 0, list };
  for (const all of turns) {
    const l = all.filter(c => !c.veil), on = here(all); if (!l.length) { if (on) at = list.length - 1; continue; } // while someone unseen acts, the mark stays on the one before
    const c = l[0], foe = !c.pc && !c.ally, up = l.filter(x => x.hp > 0), many = l.length > 1; if (on) at = list.length;
    list.push({ n: foe && !o.foes ? many ? 'Foes' : 'Foe' : many ? c.band || c.n : c.n, foe, down: !up.length, blood: o.hurt && !many && c.hp > 0 && c.hp <= c.max / 2, count: many && up.length ? `${up.length} standing` : '', conds: many ? [] : [...(c.conds || [])] });
  }
  if (list.length) { if (at < 0) at = list.length - 1; list[at].cur = true; for (let i = 1; i < list.length; i++) { const t = list[(at + i) % list.length]; if (!t.down || !t.foe) { t.next = true; break; } } }
  return { kind: 'fight', round: e.round, list };
}
export function pins(m, get) { // the same pins that player view shows
  return (m.pins || []).flatMap(p => { const d = get(p.to); return d && !d.deleted && !d.gm ? [{ x: +p.x, y: +p.y, n: (d.title || d.name || '').trim() || 'Untitled' }] : []; });
}
export function part(box, sheet) { // the piece of a map in sight, as shares of the whole. Null when that is all of it
  const cut = (a, b, from, size) => [Math.max(0, (a - from) / size), Math.min(1, (b - from) / size)], [x, r] = cut(box.left, box.right, sheet.left, sheet.width), [y, b] = cut(box.top, box.bottom, sheet.top, sheet.height), p = { x, y, w: r - x, h: b - y };
  return p.w <= 0 || p.h <= 0 || (p.w > .999 && p.h > .999) ? null : p;
}
