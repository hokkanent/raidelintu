// Korkeusruudun (PNG) purku lukuina. Piirtopinnan kautta luettuna osa selaimista, kuten Brave, muuttaa lukuja seurannan estämiseksi.
export const canInflate = typeof DecompressionStream === 'function';
export const inflate = (data, format) => new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream(format))).arrayBuffer().then(b => new Uint8Array(b));
/** 8-bittinen lomittamaton RGB- tai RGBA-kuva -> { size, data: RGBA }. Muista muodoista tulee virhe. */
export async function decodePng(buffer) {
  const b = new Uint8Array(buffer), v = new DataView(buffer), w = v.getUint32(16), h = v.getUint32(20), n = { 2: 3, 6: 4 }[b[25]], parts = [];
  if (b[24] !== 8 || !n || b[28] || w !== h) throw new Error('Tuntematon korkeusruutu');
  for (let i = 8; i < b.length;) { const len = v.getUint32(i); if (v.getUint32(i + 4) === 0x49444154) parts.push(b.subarray(i + 8, i + 8 + len)); i += len + 12; }
  const raw = await inflate(new Blob(parts), 'deflate'), line = w * n, out = new Uint8ClampedArray(w * h * 4); let up = new Uint8Array(line), cur = new Uint8Array(line);
  for (let y = 0; y < h; y++) {
    const p = y * (line + 1), type = raw[p];
    for (let i = 0; i < line; i++) {
      const a = i < n ? 0 : cur[i - n], c = i < n ? 0 : up[i - n], q = up[i]; let e = 0;
      if (type === 1) e = a; else if (type === 2) e = q; else if (type === 3) e = (a + q) >> 1;
      else if (type === 4) { const pa = Math.abs(q - c), pb = Math.abs(a - c), pc = Math.abs(a + q - 2 * c); e = pa <= pb && pa <= pc ? a : pb <= pc ? q : c; }
      cur[i] = raw[p + 1 + i] + e;
    }
    for (let x = 0, o = y * w * 4; x < w; x++, o += 4) { out[o] = cur[x * n]; out[o + 1] = cur[x * n + 1]; out[o + 2] = cur[x * n + 2]; out[o + 3] = 255; }
    [up, cur] = [cur, up];
  }
  return { size: w, data: out };
}
