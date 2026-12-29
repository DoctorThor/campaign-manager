// The folder on this computer that keeps the recordings. Files are named for people, with the recording's id in
// brackets at the end, so they can be moved between subfolders and are found again by reading the folder.
import fs from 'node:fs/promises'; import path from 'node:path';
const ID = /\(([a-z0-9]{4,40})\)\.\w{1,5}$/, clean = s => String(s || '').replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).replace(/[. ]+$/, '').replace(/^(con|prn|aux|nul|com\d|lpt\d)$/i, '$1_');
export function shelf(file, bin) { // `file` remembers the folders: the one in use first, then earlier ones, which are still read
  let dirs = null, found = new Map();
  const load = async () => dirs ??= await fs.readFile(file, 'utf8').then(JSON.parse).then(l => l.filter(d => typeof d === 'string')).catch(() => []);
  const there = d => fs.stat(d).then(s => s.isDirectory()).catch(() => false);
  async function scan(d, deep = 2) {
    const out = []; for (const e of await fs.readdir(d, { withFileTypes: true }).catch(() => [])) { const f = path.join(d, e.name), m = e.name.match(ID); if (e.isDirectory() && deep) out.push(...await scan(f, deep - 1)); else if (e.isFile() && m) out.push([m[1], f, (await fs.stat(f).catch(() => null))?.size || 0]); } return out;
  }
  const self = {
    dir: async () => (await load())[0],
    async state() { // what is in the folders right now
      const [dir, ...old] = await load(), out = { dir: dir || null, ok: !!dir && await there(dir), files: [], old: [], name: '' }; found = new Map();
      for (const d of [dir, ...old]) { if (!d) continue; const l = await scan(d); let n = 0; for (const [id, f, size] of l) if (size && !found.has(id)) { found.set(id, f); out.files.push([id, size]); n++; } if (d !== dir && n) out.old.push(d); } return out;
    },
    async use(d) { // throws when nothing can be written there
      const t = path.join(d, `campaign-manager-${process.pid}.tmp`); await fs.writeFile(t, 'x'); await fs.rm(t, { force: true });
      dirs = [d, ...(await load()).filter(x => x !== d)].slice(0, 8); await fs.writeFile(file + '.part', JSON.stringify(dirs)); await fs.rename(file + '.part', file);
    },
    async put({ id, ext, camp, name, bytes }) { // answers only once the file is on the disk and reads back the same
      if (!/^[a-z0-9]{4,40}$/.test(id) || !/^\w{1,5}$/.test(ext)) throw new Error('refused'); const [dir] = await load(), data = Buffer.from(bytes); if (!dir || !data.length || !await there(dir)) throw new Error('folder');
      const was = found.get(id); if (was && await fs.readFile(was).then(b => b.equals(data)).catch(() => false)) return;
      const to = path.join(dir, clean(camp) || 'Campaign'), f = path.join(to, `${clean(name) || 'Recording'} (${id}).${ext}`); await fs.mkdir(to, { recursive: true });
      const h = await fs.open(f + '.part', 'w'); try { await h.writeFile(data); await h.sync(); } finally { await h.close(); }
      if (!(await fs.readFile(f + '.part')).equals(data)) { await fs.rm(f + '.part', { force: true }); throw new Error('damaged'); } await fs.rename(f + '.part', f); found.set(id, f);
    },
    async file(id) { const f = found.get(id); if (f && await fs.access(f).then(() => true, () => false)) return f; await self.state(); return found.get(id); },
    async drop(id) { const f = await self.file(id); if (!f) return; await bin(f).catch(() => fs.rm(f, { force: true })); found.delete(id); }
  }; return self;
}
