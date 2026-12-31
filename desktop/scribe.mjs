// The speech model: fetched once, checked, and run on this computer. Audio is never sent anywhere.
import { net, utilityProcess } from 'electron'; import { createHash } from 'node:crypto'; import { createReadStream, createWriteStream } from 'node:fs'; import fs from 'node:fs/promises'; import os from 'node:os'; import path from 'node:path'; import { once } from 'node:events'; import { pipeline } from 'node:stream/promises';
import { MODEL } from './model.mjs';

export function scribe({ dir, tell, url = MODEL.url }) {
  const at = f => path.join(dir, MODEL.name, f), size = f => fs.stat(f).then(s => s.size, () => 0), total = MODEL.files.reduce((n, f) => n + f.size, 0);
  let getting = null, child = null, opening = null, n = 0; const waiting = new Map();
  const ready = async () => { for (const f of MODEL.files) if (await size(at(f.name)) !== f.size) return false; return true; }; // a file only gets its real name after its checksum matched
  const status = async () => ({ ready: await ready(), getting: !!getting, total });

  async function get() {
    if (getting) return { why: 'busy' }; const stop = getting = new AbortController(); let before = 0, told = 0;
    try {
      await fs.mkdir(path.join(dir, MODEL.name), { recursive: true });
      for (const f of MODEL.files) {
        if (await size(at(f.name)) !== f.size) {
          const part = at(f.name + '.part'); let have = await size(part); if (have > f.size) { await fs.rm(part); have = 0; }
          if (have < f.size) { // carries on from where a dropped download stopped
            const r = await net.fetch(url + f.name, { credentials: 'omit', signal: stop.signal, headers: have ? { range: `bytes=${have}-` } : {} }); if (!r.ok) return { why: 'server' }; if (r.status !== 206) have = 0;
            await pipeline(r.body, async function* (src) { for await (const c of src) { have += c.length; if (Date.now() - told > 300) { told = Date.now(); tell({ got: before + have, total }); } yield c; } }, createWriteStream(part, { flags: r.status === 206 ? 'a' : 'w' }), { signal: stop.signal });
          }
          const h = createHash('sha256'); await pipeline(createReadStream(part), h); if (h.digest('hex') !== f.sha256) { await fs.rm(part); return { why: 'damaged' }; }
          await fs.rename(part, at(f.name));
        }
        before += f.size; tell({ got: before, total });
      }
      return { ready: true };
    } catch (e) { return { why: stop.signal.aborted ? 'stopped' : e.code === 'ENOSPC' ? 'space' : 'offline' }; } finally { getting = null; }
  }

  const ask = (op, arg) => new Promise((ok, no) => { const id = ++n; waiting.set(id, [ok, no]); child.postMessage({ id, op, arg }); });
  async function start() {
    const c = child = utilityProcess.fork(path.join(import.meta.dirname, 'scribe-worker.mjs'), [], { serviceName: 'Transcription' });
    c.on('message', ({ id, out, err }) => { const w = waiting.get(id); waiting.delete(id); if (w) err ? w[1](new Error(err)) : w[0](out); });
    c.on('exit', () => { if (child === c) close(); });
    await once(c, 'spawn'); try { os.setPriority(c.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* runs at normal priority instead */ }
    await ask('open', { dir: path.join(dir, MODEL.name), vadFile: path.join(import.meta.dirname, 'vad.onnx').replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep), threads: Math.max(1, Math.min(8, os.cpus().length >> 1)) });
  }
  const use = op => async arg => { if (!child) opening = start(); await opening; return ask(op, arg); };
  function close() { const c = child; child = opening = null; for (const [, no] of waiting.values()) no(new Error('stopped')); waiting.clear(); c?.kill(); } // gives back about a gigabyte of memory
  const remove = async () => { getting?.abort(); close(); await fs.rm(path.join(dir, MODEL.name), { recursive: true, force: true }); };
  return { status, get, stop: () => getting?.abort(), hear: use('hear'), say: use('say'), close, remove };
}
