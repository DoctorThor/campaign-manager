// Fits spoken words into what is already written: spaces, capitals and full stops, from what stands on either side.
const SMALL = new Set('a an and are as at because before but by for from had has have he her his if in into is it its my of on or our she so that the their then there they this to was we were when where which while who with you your'.split(' '));
export function fit(text, before, after, single) {
  let t = text.trim(); if (!t) return ''; const lead = before.replace(/[ \t]+$/, '');
  if (/[\p{L}\p{N},;]$/u.test(lead) && SMALL.has(t.match(/^\p{L}+(?!['’])/u)?.[0].toLowerCase())) t = t[0].toLowerCase() + t.slice(1); // carries on a sentence
  if (single && !/[.!?].*\s/.test(t) || /^[ \t]*[\p{Ll},.;:!?]/u.test(after)) t = t.replace(/\.$/, '');
  return (before && !/[\s([{"“‘/*_-]$/.test(before) && !/^[,.;:!?]/.test(t) ? ' ' : '') + t + (/^[\p{L}\p{N}[(]/u.test(after) ? ' ' : '');
}
