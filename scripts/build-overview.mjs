// Tekee tiedoston public/data/suomi.json: meret, suurimmat järvet, valtakunnanrajat ja kaupungit koko maan kuvaan.
// Lähteenä OpenFreeMapin ruudut (OpenStreetMap, OpenMapTiles). Koko maan näkymä vie näin kymmeniä kilotavuja eikä puolta megatavua.
// Pisteet ovat kokonaislukuina ruudukossa, jossa maailma on 65536 yksikköä leveä, ja kukin on ero edelliseen. Lue src/overview.js.
import fs from 'node:fs';
import { VectorTile, classifyRings } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { WORLD } from '../src/overview.js';
const Z = 4, TILES = [7, 8, 9, 10].flatMap(x => [2, 3, 4, 5].map(y => [x, y]));
const INNER = [36000, 18000, 39700, 19950]; // Suomi ja lähiseutu: täältä otetaan myös pienemmät järvet
const url = (await (await fetch('https://tiles.openfreemap.org/planet')).json()).tiles[0];
const area = r => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a / 2); };
/** Douglas–Peucker: tol yksikköinä (4 = yksi pikseli zoomilla 5). */
function thin(p, tol) {
  if (p.length < 3) return p; let far = 0, at = 0; const [a, b] = [p[0], p.at(-1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
  for (let i = 1; i < p.length - 1; i++) { const d = l ? Math.abs((p[i][0] - a[0]) * dy - (p[i][1] - a[1]) * dx) / l : Math.hypot(p[i][0] - a[0], p[i][1] - a[1]); if (d > far) { far = d; at = i; } }
  return far <= tol ? [a, b] : [...thin(p.slice(0, at + 1), tol).slice(0, -1), ...thin(p.slice(at), tol)];
}
const pack = p => { let x = 0, y = 0; const out = []; for (const [a, b] of p.map(q => q.map(Math.round))) { if (out.length && a === x && b === y) continue; out.push(a - x, b - y); x = a; y = b; } return out; };
const water = [], border = [], city = [];
for (const [x, y] of TILES) {
  const r = await fetch(url.replace('{z}', Z).replace('{x}', x).replace('{y}', y)); if (!r.ok) throw new Error('Ruutu ' + r.status);
  const t = new VectorTile(new PbfReader(new Uint8Array(await r.arrayBuffer()))), size = WORLD / 2 ** Z;
  const each = (name, fn) => { const l = t.layers[name]; for (let i = 0; i < (l?.length || 0); i++) { const f = l.feature(i); fn(f.properties, () => f.loadGeometry().map(q => q.map(p => [(x + p.x / f.extent) * size, (y + p.y / f.extent) * size]))); } };
  const inside = q => q.some(p => p[0] > INNER[0] && p[0] < INNER[2] && p[1] > INNER[1] && p[1] < INNER[3]);
  const ring = q => { const tol = inside(q) ? 2.5 : 7, m = q.length >> 1; return pack([...thin(q.slice(0, m + 1), tol).slice(0, -1), ...thin(q.slice(m), tol).slice(0, -1)]); };
  const water1 = g => { for (const poly of classifyRings(g().map(q => q.map(([a, b]) => ({ x: a, y: b }))))) { const rings = poly.map(q => q.map(o => [o.x, o.y])).filter((q, i) => area(q) > (inside(q) ? (i ? 60 : 25) : 260)); if (!rings.length || area(poly[0].map(o => [o.x, o.y])) < 25) continue; const out = rings.map(ring).filter(q => q.length > 4); if (out.length) water.push(out); } };
  each('water', (p, g) => water1(g));
  each('boundary', (p, g) => { if (p.admin_level === 2 && !p.maritime) for (const l of g()) border.push(pack(thin(l, inside(l) ? 2.5 : 8))); });
}
for (const [n, lon, lat] of [['Helsinki', 24.94, 60.17], ['Turku', 22.27, 60.45], ['Tampere', 23.76, 61.5], ['Lahti', 25.66, 60.98], ['Kouvola', 26.7, 60.87], ['Jyväskylä', 25.75, 62.24], ['Kuopio', 27.68, 62.89], ['Joensuu', 29.76, 62.6], ['Seinäjoki', 22.84, 62.79], ['Vaasa', 21.62, 63.1], ['Oulu', 25.47, 65.01], ['Kajaani', 27.73, 64.23], ['Rovaniemi', 25.73, 66.5], ['Kemijärvi', 27.43, 66.71], ['Kolari', 23.79, 67.33]]) city.push([n, lon, lat]);
const out = JSON.stringify({ water, border, city }); fs.writeFileSync('public/data/suomi.json', out);
const { gzipSync } = await import('node:zlib'); console.log(water.length, 'vesialuetta,', border.length, 'rajaviivaa,', out.length, 'tavua, pakattuna', gzipSync(out).length);
