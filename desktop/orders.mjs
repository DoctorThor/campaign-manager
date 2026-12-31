// What voice typing takes as an instruction instead of as words, when it is said on its own between two pauses.
const ORDERS = [['line', /^(new|next) ?line$/], ['paragraph', /^(new|next) ?paragraph$/], ['bullet', /^(new|next) ?bullet( point)?$/], ['scratch', /^(scratch|undo|delete) that$/]];
export const order = text => { const t = text.toLowerCase().replace(/[^a-z ]+/g, '').replace(/\s+/g, ' ').trim(); return ORDERS.find(([, r]) => r.test(t))?.[0]; };
