// Small zip writer and reader for backups. Files are stored uncompressed.
const T = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = b => { let c = -1; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
// Past 4 GB, or 65,535 files, the plain form has no room for the numbers, so the longer one (zip64) is written beside it.
// `big` is where that starts, and is only ever set by tests.
export async function zip(files, big = 0xffffffff) { // [{name, data: string|Blob}]
  const out = [], dir = [], enc = new TextEncoder(); let off = 0;
  for (const f of files) {
    const data = f.data instanceof Blob ? f.data : new Blob([f.data]), name = enc.encode(f.name), sum = crc(new Uint8Array(await data.arrayBuffer())), far = off >= big;
    if (data.size >= 0xffffffff) throw new Error(`${f.name} is too large to go into a backup.`);
    const head = v => { const h = new DataView(new ArrayBuffer(v ? 46 + (far ? 12 : 0) : 30)); let p = 0; const u16 = x => { h.setUint16(p, x, true); p += 2; }, u32 = x => { h.setUint32(p, x, true); p += 4; };
      u32(v ? 0x02014b50 : 0x04034b50); if (v) u16(far ? 45 : 20); u16(v && far ? 45 : 20); u16(0x800); u16(0); u16(0); u16(0x21); u32(sum); u32(data.size); u32(data.size); u16(name.length); u16(v && far ? 12 : 0); if (v) { u16(0); u16(0); u16(0); u32(0); u32(far ? 0xffffffff : off); } return h; };
    const c = head(1); if (far) { c.setUint16(46, 1, true); c.setUint16(48, 8, true); c.setBigUint64(50, BigInt(off), true); } // the extra field goes after the name, so it is cut off here
    dir.push(c.buffer.slice(0, 46), name, ...(far ? [c.buffer.slice(46)] : [])); out.push(head(0).buffer, name, data); off += 30 + name.length + data.size;
  }
  const size = dir.reduce((a, x) => a + x.byteLength, 0), n = files.length, long = off >= big || size >= big || n >= 0xffff, e = new DataView(new ArrayBuffer(22)), more = [];
  if (long) { const a = new DataView(new ArrayBuffer(56)), b = new DataView(new ArrayBuffer(20)); a.setUint32(0, 0x06064b50, true); a.setBigUint64(4, 44n, true); a.setUint16(12, 45, true); a.setUint16(14, 45, true); a.setBigUint64(24, BigInt(n), true); a.setBigUint64(32, BigInt(n), true); a.setBigUint64(40, BigInt(size), true); a.setBigUint64(48, BigInt(off), true);
    b.setUint32(0, 0x07064b50, true); b.setBigUint64(8, BigInt(off + size), true); b.setUint32(16, 1, true); more.push(a.buffer, b.buffer); }
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, Math.min(n, 0xffff), true); e.setUint16(10, Math.min(n, 0xffff), true); e.setUint32(12, long ? 0xffffffff : size, true); e.setUint32(16, long ? 0xffffffff : off, true);
  return new Blob([...out, ...dir, ...more, e.buffer], { type: 'application/zip' });
}
export async function unzip(file) { // -> Map(name -> () => Promise<Blob>)
  const tail = new DataView(await file.slice(Math.max(0, file.size - 66000)).arrayBuffer()); let p = tail.byteLength - 22; while (p >= 0 && tail.getUint32(p, true) !== 0x06054b50) p--;
  if (p < 0) throw new Error('That is not a zip file.');
  let n = tail.getUint16(p + 10, true), start = tail.getUint32(p + 16, true), len = tail.getUint32(p + 12, true); const num = (v, q) => Number(v.getBigUint64(q, true));
  if (p >= 20 && tail.getUint32(p - 20, true) === 0x07064b50) { const at = num(tail, p - 12), a = new DataView(await file.slice(at, at + 56).arrayBuffer()); if (a.byteLength === 56 && a.getUint32(0, true) === 0x06064b50) { n = num(a, 32); len = num(a, 40); start = num(a, 48); } }
  const d = new DataView(await file.slice(start, start + len).arrayBuffer()), m = new Map(); p = 0;
  for (let i = 0; i < n; i++) {
    const how = d.getUint16(p + 10, true), nl = d.getUint16(p + 28, true), xl = d.getUint16(p + 30, true), name = new TextDecoder().decode(new Uint8Array(d.buffer, p + 46, nl)); let size = d.getUint32(p + 20, true), full = d.getUint32(p + 24, true), at = d.getUint32(p + 42, true);
    for (let q = p + 46 + nl; q + 4 <= p + 46 + nl + xl; q += 4 + d.getUint16(q + 2, true)) if (d.getUint16(q, true) === 1) { let r = q + 4; if (full === 0xffffffff) { full = num(d, r); r += 8; } if (size === 0xffffffff) { size = num(d, r); r += 8; } if (at === 0xffffffff) at = num(d, r); } // the longer numbers, in this order
    m.set(name, async () => { const h = new DataView(await file.slice(at, at + 30).arrayBuffer()), s = at + 30 + h.getUint16(26, true) + h.getUint16(28, true), b = file.slice(s, s + size); return how === 0 ? b : new Response(b.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob(); });
    p += 46 + nl + xl + d.getUint16(p + 32, true);
  }
  return m;
}
