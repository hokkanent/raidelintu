// Radan tasoitettu pituusprofiili. Korkeusmalli on radan kohdalla kohinainen, joten se korvataan lennossa tasaisella ratapohjalla.
// Koska muutos tehdään korkeusruutuun, juna, rata, puut, kamera ja valot ovat aina samassa maastossa.
import { edgesNear } from './railgraph.js';
export const STEP = 100; // m, korkeuksien väli enintään

/** heights: reunoittain korkeudet tasavälein reunan alusta loppuun, päät mukana. Desimetreinä, kaltevuuden muutos kerrallaan. */
export function encodeProfile(heights) {
  const out = [], varint = n => { while (n > 127) { out.push((n % 128) | 128); n = Math.floor(n / 128); } out.push(n); }, zig = n => varint(n < 0 ? -n * 2 - 1 : n * 2); let last = 0;
  for (const h of heights) { varint(h.length); let slope = 0; h.forEach((v, i) => { const d = Math.round(v * 10) - last; zig(d - slope); last += d; slope = i ? d : 0; }); }
  return Uint8Array.from(out);
}
export function decodeProfile(buf) {
  let i = 0, last = 0; const varint = () => { let r = 0, m = 1, b; do { b = buf[i++]; r += (b & 127) * m; m *= 128; } while (b & 128); return r; }, zig = () => { const n = varint(); return n % 2 ? -(n + 1) / 2 : n / 2; }, all = [];
  while (i < buf.length) { const h = new Float32Array(varint()); let slope = 0; for (let j = 0; j < h.length; j++) { const d = zig() + slope; last += d; h[j] = last / 10; slope = j ? d : 0; } all.push(h); }
  return all;
}

const EDGE = 150; // m, matka jolla ratapohja sulautuu ympäröivään maastoon
const LAT = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI;
/** Pehmennä maaston terävät muodot: korkeusmallissa näkyvät latvustot ja mittauskohina jyrkkinä harjanteina. data = RGBA, terrarium. */
export function softenTile(data, size = 256, sigma = 1.6) {
  const r = Math.ceil(sigma * 2.5), k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma))), all = k.reduce((a, b) => a + b); let a = new Float32Array(size * size), b = new Float32Array(size * size);
  for (let o = 0; o < a.length; o++) a[o] = data[o * 4] * 256 + data[o * 4 + 1] + data[o * 4 + 2] / 256;
  for (let turn = 0; turn < 2; turn++) { // vaaka ja pysty: tulos kirjoitetaan käännettynä
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { let s = 0; for (let j = -r; j <= r; j++) s += k[j + r] * a[y * size + Math.max(0, Math.min(size - 1, x + j))]; b[x * size + y] = s / all; }
    [a, b] = [b, a];
  }
  for (let o = 0; o < a.length; o++) { const v = Math.round(a[o] * 256); data[o * 4] = v >> 16; data[o * 4 + 1] = v >> 8 & 255; data[o * 4 + 2] = v & 255; }
}
/** Tasoita ratapohja korkeusruutuun (data = RGBA, terrarium). Palauttaa, muuttuiko mitään. */
export function levelTile(graph, profile, z, x, y, data, size = 256) {
  const n = 2 ** z * size, lon = (x + .5) / 2 ** z * 360 - 180, lat = LAT((y + .5) / 2 ** z), px = 40075016.7 * Math.cos(lat * Math.PI / 180) / n;
  // Kiskojen kohdalla kaikkien neljän ympäröivän kuvapisteen pitää olla ratapohjaa.
  const flat = px * Math.SQRT2 + 4, reach = (flat + EDGE) / px, near = new Float32Array(size * size).fill(Infinity), sum = new Float64Array(size * size), weight = new Float64Array(size * size);
  const X = p => (p[0] + 180) / 360 * n - x * size - .5, Y = p => (1 - Math.asinh(Math.tan(p[1] * Math.PI / 180)) / Math.PI) / 2 * n - y * size - .5;
  const far = reach * reach, soft = (3 / px) ** 2; let any = false;
  for (const id of edgesNear(graph, lon, lat, (size / 2 + reach) * px * 1.02)) {
    const e = graph.edges[id], h = profile[id], k = (h.length - 1) / e.len, height = s => { const t = s * k, i = Math.min(h.length - 2, Math.floor(t)); return h[i] + (h[i + 1] - h[i]) * (t - i); };
    const m = Math.ceil(e.len / (4 * px)); let p = e.pts[0], ax = X(p), ay = Y(p), ah = h[0]; // noin 70 m:n paloina: kaarre oikenee vain noin metrin
    for (let j = 1; j <= m; j++) {
      const s = e.len * j / m; p = graph.at(e, s); const bx = X(p), by = Y(p), bh = height(s), dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1;
      const x0 = Math.max(0, Math.ceil(Math.min(ax, bx) - reach)), x1 = Math.min(size - 1, Math.floor(Math.max(ax, bx) + reach)), y0 = Math.max(0, Math.ceil(Math.min(ay, by) - reach)), y1 = Math.min(size - 1, Math.floor(Math.max(ay, by) + reach));
      for (let v = y0; v <= y1; v++) for (let u = x0; u <= x1; u++) {
        let t = ((u - ax) * dx + (v - ay) * dy) / L; t = t < 0 ? 0 : t > 1 ? 1 : t; const qx = u - ax - dx * t, qy = v - ay - dy * t, d = qx * qx + qy * qy; if (d > far) continue;
        const o = v * size + u, w = 1 / ((d + soft) * (d + soft)); sum[o] += w * (ah + (bh - ah) * t); weight[o] += w; if (d < near[o]) near[o] = d; any = true;
      }
      ax = bx; ay = by; ah = bh;
    }
  }
  if (any) for (let o = 0; o < near.length; o++) if (weight[o]) {
    const q = Math.max(0, (Math.sqrt(near[o]) * px - flat) / EDGE), mix = 1 - q * q * (3 - 2 * q), i = o * 4, was = data[i] * 256 + data[i + 1] + data[i + 2] / 256 - 32768;
    const now = Math.round((was + (sum[o] / weight[o] - was) * mix + 32768) * 256); data[i] = now >> 16; data[i + 1] = now >> 8 & 255; data[i + 2] = now & 255;
  }
  return any;
}
