// Recordings between devices on the same Wi-Fi. The computer that keeps them listens; phones, tablets and other computers
// send. Both sides hold a key that reached them through the private data repository, and everything is sealed with it
// (AES-128-GCM), so nobody else on the network can read a recording, add one or pretend to be this computer.
// js/folder.js seals and opens; this file only carries bytes, and never says more than yes, later or no.
// A sender first shows a short sealed greeting in a header. Until that has been opened nothing of the recording is read,
// so a stranger on the network cannot make this computer hold hundreds of megabytes.
import http from 'node:http'; import os from 'node:os'; import net from 'node:net';
export const PORT = 47615, MOST = 300e6;
export const local = a => net.isIPv4(a) && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a);
export const HELLO = /^[A-Za-z0-9+/]{40,200}={0,2}$/;
export function post(take, greet) { // greet(id, hello, size) says whether the sender holds the key; take(id, bytes) answers with sealed bytes, or null to refuse
  let srv, port = 0, busy = 0;
  const hear = p => new Promise((ok, no) => {
    const s = http.createServer(async (q, r) => {
      const m = q.url.match(/^\/rec\/([a-z0-9]{4,40})$/), size = +q.headers['content-length'], bye = c => { r.writeHead(c, { connection: 'close' }).end(); q.destroy(); };
      const hello = q.headers['x-hello']; if (q.method !== 'POST' || !m || q.headers.origin || !(size > 28 && size < MOST) || typeof hello !== 'string' || !HELLO.test(hello)) return bye(400); if (busy > 1) return bye(503); busy++;
      try { q.pause(); if (await greet(m[1], hello, size) !== true) return bye(403); const l = []; let n = 0; for await (const c of q) { n += c.length; if (n > size) return bye(400); l.push(c); } const a = n === size && await take(m[1], Buffer.concat(l)); if (!a) return bye(403); r.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': a.length, connection: 'close' }).end(Buffer.from(a)); }
      catch { r.destroy(); } finally { busy--; }
    }); s.requestTimeout = 10 * 60e3; s.headersTimeout = 10e3; s.once('error', no); s.listen(p, '0.0.0.0', () => { s.removeListener('error', no); s.on('error', () => {}); ok(s); });
  });
  return {
    async open() { srv ??= await hear(PORT).catch(() => hear(0)); port = srv.address().port; return Object.values(os.networkInterfaces()).flat().filter(a => !a.internal && local(a.address)).map(a => `${a.address}:${port}`).slice(0, 6); },
    close() { srv?.close(); srv?.closeAllConnections(); srv = null; }
  };
}
export const deliver = (to, id, bytes, hello) => new Promise((ok, no) => { // from another computer; Android does the same in MainActivity.java
  const [host, port] = String(to).split(':'); if (!(local(host) || (process.env.CM_TEST && host === '127.0.0.1')) || !/^[a-z0-9]{4,40}$/.test(id) || !HELLO.test(String(hello))) return no(new Error('refused'));
  const q = http.request({ host, port: +port, path: '/rec/' + id, method: 'POST', headers: { 'content-length': bytes.byteLength, 'x-hello': hello } }, async r => { const l = []; try { for await (const c of r) l.push(c); } catch (e) { return no(e); } r.statusCode === 200 ? ok(Buffer.concat(l)) : no(new Error('status ' + r.statusCode)); });
  const t = setTimeout(() => q.destroy(new Error('unreachable')), 4000); q.on('socket', s => s.once('connect', () => { clearTimeout(t); s.setTimeout(60e3, () => q.destroy(new Error('stalled'))); })); q.on('error', e => { clearTimeout(t); no(e); }); q.end(Buffer.from(bytes));
});
