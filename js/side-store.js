// For one of two pages side by side: the campaign itself, as the window around it holds it. side.html puts this in place of store.js.
// What is saved is copied first, so nothing kept belongs to a side that may be closed.
const M = parent.cm.parts.store, own = parent.cm.own;
export const { KEEP, addChunk, applySynced, blobKeys, blobRefs, blobUrl, docs, dropBlob, dropChunks, forget, getBlob, getChunks, getKV, history, idbAll, idbDel, idbGet, idbKeys, idbPut, keep, list, markAllDirty, markPushed, meta, onChange, onFail, open, prune, remove, saveBlob, setKV, setShelf, settled, sweep, trash, uid, version } = M;
export const put = (d, ...a) => M.put(own(d), ...a), patch = (id, f, why) => M.patch(id, own(f), why);
