// Small zip writer and reader for backups. Files are stored uncompressed.
const T = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = b => { let c = -1; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
export async function zip(files) { // [{name, data: string|Blob}]
  const out = [], dir = []; let off = 0; const enc = new TextEncoder();
  for (const f of files) {
    const data = f.data instanceof Blob ? f.data : new Blob([f.data]), name = enc.encode(f.name), sum = crc(new Uint8Array(await data.arrayBuffer()));
    const head = v => { const h = new DataView(new ArrayBuffer(v ? 46 : 30)); let p = 0; const u16 = x => { h.setUint16(p, x, true); p += 2; }, u32 = x => { h.setUint32(p, x, true); p += 4; };
      u32(v ? 0x02014b50 : 0x04034b50); if (v) u16(20); u16(20); u16(0x800); u16(0); u16(0); u16(0x21); u32(sum); u32(data.size); u32(data.size); u16(name.length); u16(0); if (v) { u16(0); u16(0); u16(0); u32(0); u32(off); } return h.buffer; };
    dir.push(head(1), name); out.push(head(0), name, data); off += 30 + name.length + data.size;
  }
  const size = dir.reduce((a, x) => a + x.byteLength, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
  return new Blob([...out, ...dir, e.buffer], { type: 'application/zip' });
}
export async function unzip(file) { // -> Map(name -> () => Promise<Blob>)
  const tail = new DataView(await file.slice(Math.max(0, file.size - 66000)).arrayBuffer()); let p = tail.byteLength - 22; while (p >= 0 && tail.getUint32(p, true) !== 0x06054b50) p--;
  if (p < 0) throw new Error('That is not a zip file.');
  const n = tail.getUint16(p + 10, true), start = tail.getUint32(p + 16, true), d = new DataView(await file.slice(start, start + tail.getUint32(p + 12, true)).arrayBuffer()), m = new Map(); p = 0;
  for (let i = 0; i < n; i++) {
    const how = d.getUint16(p + 10, true), size = d.getUint32(p + 20, true), nl = d.getUint16(p + 28, true), at = d.getUint32(p + 42, true), name = new TextDecoder().decode(new Uint8Array(d.buffer, p + 46, nl));
    m.set(name, async () => { const h = new DataView(await file.slice(at, at + 30).arrayBuffer()), s = at + 30 + h.getUint16(26, true) + h.getUint16(28, true), b = file.slice(s, s + size); return how === 0 ? b : new Response(b.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob(); });
    p += 46 + nl + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
  }
  return m;
}
