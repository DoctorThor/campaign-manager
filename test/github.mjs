import crypto from 'node:crypto';
// A small in-memory GitHub git database
export const G = { blobs: new Map(), trees: new Map(), commits: new Map(), head: null, writes: 0 }, sha = b => crypto.createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex'), id = () => crypto.randomBytes(20).toString('hex');
{ const t = id(), c = id(); G.trees.set(t, new Map()); G.commits.set(c, t); G.head = c; }
export async function github(route) {
  const q = route.request(), p = new URL(q.url()).pathname.replace('/repos/me/data', ''), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, send = (b, s = 200) => route.fulfill({ status: s, headers: cors, contentType: 'application/json', body: JSON.stringify(b) }); let m;
  if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors }); if (q.headers().authorization !== 'Bearer tok') return send({ message: 'Bad credentials' }, 401);
  if (p === '') return send({ private: true, default_branch: 'main' }); if (q.method() === 'GET' && p === '/git/ref/heads/main') return send({ object: { sha: G.head } });
  if (q.method() === 'GET' && (m = p.match(/^\/git\/commits\/(\w+)/))) return send({ tree: { sha: G.commits.get(m[1]) } });
  if (q.method() === 'GET' && (m = p.match(/^\/git\/trees\/(\w+)/))) return send({ truncated: false, tree: [...G.trees.get(m[1])].map(([path, s]) => ({ path, sha: s, type: 'blob' })) });
  if (q.method() === 'GET' && (m = p.match(/^\/git\/blobs\/(\w+)/))) return route.fulfill({ status: 200, headers: cors, body: G.blobs.get(m[1]) });
  const b = q.postDataJSON(), put = x => { const s = sha(x); G.blobs.set(s, x); return s; }; G.writes++;
  if (p === '/git/blobs') return send({ sha: put(Buffer.from(b.content, 'base64')) }, 201);
  if (p === '/git/trees') { const t = new Map(G.trees.get(b.base_tree)); for (const e of b.tree) { if (e.sha === null) { if (!t.has(e.path)) return send({ message: 'bad' }, 422); t.delete(e.path); } else t.set(e.path, e.sha || put(Buffer.from(e.content))); } const s = id(); G.trees.set(s, t); return send({ sha: s }, 201); }
  if (p === '/git/commits') { const s = id(); G.commits.set(s, b.tree); G.commits.set(s + 'p', b.parents[0]); return send({ sha: s }, 201); }
  if (p === '/git/refs/heads/main') { if (G.commits.get(b.sha + 'p') !== G.head) return send({ message: 'not a fast forward' }, 422); G.head = b.sha; return send({}); }
  return send({ message: 'no route ' + p }, 404);
}
