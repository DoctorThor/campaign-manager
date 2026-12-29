// The lines of a transcript, and which of them players may read. A script document holds parts[audio part].lines = [[ms, text]].
// Lines are never moved, so a line is known by its part and place. cut[part][place] says what became of it, apart from the text,
// so that two devices working on one transcript cannot bring back a line that either of them took out.
export const HID = 1, GONE = 2; // kept from players, deleted
export const clock = ms => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return `${h ? h + ':' + String(m).padStart(2, '0') : m}:${String(s % 60).padStart(2, '0')}`; };

export function listed(d, sess) { // [session ms, text, still playable, part, place, hidden], in the order it was said
  const audio = new Map((sess?.audio || []).map(p => [p.id, p]));
  return Object.entries(d.parts || {}).map(([id, p]) => ({ id, on: audio.has(id), t0: audio.get(id)?.t0 ?? p.t0, lines: p.lines })).sort((a, b) => a.on - b.on || a.t0 - b.t0)
    .flatMap(p => p.lines.map(([t, x], i) => [p.t0 + t, x, p.on, p.id, i, d.cut?.[p.id]?.[i] === HID]).filter(l => l[1].trim() && d.cut?.[p.id]?.[l[4]] !== GONE));
}
// What players read: lines not hidden, from the parts there were when it was shared. A part transcribed later waits for another yes
export const open = (d, sess, all) => listed(d, sess).filter(l => !l[5] && (all || d.told?.[l[3]])).map(l => [l[0], l[1]]);
export const waits = d => d.share === true && Object.keys(d.parts || {}).some(p => !d.told?.[p]);

// keys: ["part place"]. how: HID, GONE or 0 for neither. Returns the fields to store and how to put these same lines back
export function mark(d, keys, how) {
  const cut = structuredClone(d.cut || {}), parts = { ...d.parts }, was = [];
  for (const k of keys) { const [p, n] = k.split(' '), i = +n, l = parts[p]?.lines[i]; if (!l) continue; was.push([p, i, cut[p]?.[i] || 0, l[1]]); (cut[p] ??= {})[i] = how; if (how === GONE) { if (parts[p] === d.parts[p]) parts[p] = { ...parts[p], lines: [...parts[p].lines] }; parts[p].lines[i] = [l[0], '']; } } // the words go too, not only the sight of them
  return { fields: { cut, parts }, was };
}
export function unmark(d, was) {
  const cut = structuredClone(d.cut || {}), parts = { ...d.parts }; for (const [p, i, how, text] of was) { if (!parts[p]) continue; (cut[p] ??= {})[i] = how; if (parts[p] === d.parts[p]) parts[p] = { ...parts[p], lines: [...parts[p].lines] }; parts[p].lines[i] = [parts[p].lines[i][0], text]; } return { cut, parts };
}
