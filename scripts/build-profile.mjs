// Rakentaa public/data/profile.bin -tiedoston: radan tasoitettu korkeus koko verkolle.
// Korkeusmalli on radan kohdalla kohinainen, joten radalle lasketaan tasainen pituusprofiili, joka seuraa maastoa vain pitkällä matkalla.
// Aja uudelleen aina, kun rails.bin muuttuu. Käyttö: node scripts/build-profile.mjs [välimuistikansio]
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import sharp from 'sharp';
import { decodeRails } from '../src/railcodec.js'; import { RailGraph } from '../src/railgraph.js';
import { STEP, encodeProfile } from '../src/profile.js';
const dir = process.argv[2] || '.cache/dem', Z = 12, N = 2 ** Z * 256; fs.mkdirSync(dir, { recursive: true });
const SMOOTH = +process.env.SMOOTH || 600; // m; suurempi = tasaisempi rata, mutta syvemmät leikkaukset ja penkereet
const SIDE = 45, HOLD = 20;                // m, tätä lähempänä olevat raiteet pidetään samassa tasossa; sidoksen voima

const g = new RailGraph(decodeRails(fs.readFileSync('public/data/rails.bin')));

// ---------- maanpinta radan kohdalla ----------
const tiles = new Map();
async function load(k) {
  const f = path.join(dir, k.replace('/', '-') + '.png');
  if (!fs.existsSync(f)) { const r = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${k}.png`); if (!r.ok) throw new Error(k + ' ' + r.status); fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); }
  const d = await sharp(f).removeAlpha().raw().toBuffer(), h = new Float32Array(65536); for (let i = 0; i < 65536; i++) h[i] = d[i * 3] * 256 + d[i * 3 + 1] + d[i * 3 + 2] / 256 - 32768; tiles.set(k, h);
}
/** Neljä ympäröivää kuvapistettä painoineen, kuten kartta ne lukee. */
function corners(lon, lat) {
  const x = (lon + 180) / 360 * N - .5, y = (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * N - .5, a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b;
  return [[a, b, (1 - u) * (1 - v)], [a + 1, b, u * (1 - v)], [a, b + 1, (1 - u) * v], [a + 1, b + 1, u * v]];
}
const keyOf = (x, y) => `${x >> 8}/${y >> 8}`, ground = p => corners(...p).reduce((s, [x, y, w]) => s + w * tiles.get(keyOf(x, y))[(y & 255) * 256 + (x & 255)], 0);

// Näytepisteet: reunan päät ovat yhteisiä naapurireunojen kanssa.
let count = g.nodes.length; const at = []; // reuna -> näytteiden numerot
for (const e of g.edges) { const n = Math.max(1, Math.ceil(e.len / STEP)); at.push([e.a, ...Array.from({ length: n - 1 }, () => count++), e.b]); }
const probes = Array.from({ length: count }, () => []), pos = [];
g.edges.forEach((e, i) => { const n = at[i].length - 1; at[i].forEach((id, j) => { pos[id] ??= [g.at(e, e.len * j / n), i]; for (const d of [-.4, -.2, 0, .2, .4]) { const s = (j + d) / n; if (s >= 0 && s <= 1) probes[id].push(g.at(e, e.len * s)); } }); });
const need = new Set(probes.flat().flatMap(p => corners(...p).map(c => keyOf(c[0], c[1])))); console.log('ruutuja', need.size);
const queue = [...need]; await Promise.all(Array.from({ length: 16 }, async () => { while (queue.length) await load(queue.pop()); }));
const raw = Float64Array.from(probes, l => l.reduce((s, p) => s + ground(p), 0) / l.length);

// ---------- tasoitus ----------
// Pienin neliösumma: lähellä maanpintaa, kaltevuus muuttuu hitaasti ja rinnakkaiset raiteet ovat samassa tasossa.
const rows = [], w = new Float64Array(count), row = (weight, ...t) => rows.push([Math.sqrt(weight), t]);
const bend = (a, b, c, l, r) => { const L = Math.max(l, 10), R = Math.max(r, 10); row(SMOOTH ** 4 / ((L + R) / 2), [a, 1 / L], [b, -1 / L - 1 / R], [c, 1 / R]); };
g.edges.forEach((e, i) => { const a = at[i], d = e.len / (a.length - 1); for (let j = 1; j < a.length; j++) { w[a[j - 1]] += d / 2; w[a[j]] += d / 2; } for (let j = 2; j < a.length; j++) bend(a[j - 2], a[j - 1], a[j], d, d); });
for (let h = 0; h < g.edges.length * 2; h++) for (const k of g.next(h)) if (h < (k ^ 1)) { // jatko vaihteen tai solmun yli
  const A = at[h >> 1], B = at[k >> 1], a = h & 1 ? A[1] : A.at(-2), b = h & 1 ? A[0] : A.at(-1), c = k & 1 ? B.at(-2) : B[1];
  bend(a, b, c, g.len(h) / (A.length - 1), g.len(k) / (B.length - 1));
}
let pairs = 0; pos.forEach(([p, own], id) => { for (const o of g.nearest(p[0], p[1], SIDE)) { const A = at[o.e]; if (o.e === own || A.includes(id)) continue; const t = o.s / g.edges[o.e].len * (A.length - 1), j = Math.min(A.length - 2, Math.floor(t)); row(HOLD * Math.max(10, w[id]), [id, -1], [A[j], 1 - t + j], [A[j + 1], t - j]); pairs++; } });
const I = Int32Array.from(rows.flatMap(([, t]) => t.map(q => q[0]))), C = Float64Array.from(rows.flatMap(([s, t]) => t.map(q => q[1] * s))); // jokaisella rivillä kolme lukua
const mul = x => { const y = x.map((v, i) => v * w[i]); for (let k = 0; k < I.length; k += 3) { const a = I[k], b = I[k + 1], c = I[k + 2], v = C[k] * x[a] + C[k + 1] * x[b] + C[k + 2] * x[c]; y[a] += C[k] * v; y[b] += C[k + 1] * v; y[c] += C[k + 2] * v; } return y; };
const diag = w.slice(); for (let k = 0; k < I.length; k++) diag[I[k]] += C[k] ** 2;
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const x = raw.slice(), r = mul(x).map((v, i) => raw[i] * w[i] - v); let z = r.map((v, i) => v / diag[i]), p = z.slice(), rz = dot(r, z), it = 0;
for (; it < 20000; it++) { const q = mul(p), a = rz / dot(p, q); let step = 0; for (let i = 0; i < count; i++) { x[i] += a * p[i]; r[i] -= a * q[i]; step = Math.max(step, Math.abs(a * p[i])); } if (step < 1e-5) break; z = r.map((v, i) => v / diag[i]); const n = dot(r, z), b = n / rz; rz = n; p = p.map((v, i) => z[i] + b * v); }

const heights = at.map(a => a.map(i => x[i])), bin = zlib.deflateRawSync(encodeProfile(heights), { level: 9 }); fs.writeFileSync(process.env.OUT || 'public/data/profile.bin', bin);
// ---------- yhteenveto ----------
const stat = v => { const G = [], D = []; g.edges.forEach((e, i) => { const a = at[i], d = e.len / (a.length - 1); if (d < 30) return; for (let j = 1; j < a.length; j++) { G.push(Math.abs(v[a[j]] - v[a[j - 1]]) / d * 1000); D.push(Math.abs(v[a[j]] - raw[a[j]])); } }); const f = a => { a.sort((p, q) => p - q); return [.5, .95, .99, .999].map(q => +a[a.length * q | 0].toFixed(1)).concat(+a.at(-1).toFixed(1)); }; return { kaltevuusPromille: f(G), eroMaastoonMetria: f(D) }; };
console.log({ naytteita: count, rinnakkaisia: pairs, kierroksia: it, tavuja: bin.length, maasto: stat(raw).kaltevuusPromille, tasoitettu: stat(x) });
if (process.env.DEBUG) { const o = [...x.keys()].filter(i => w[i] > 20).sort((a, b) => Math.abs(x[b] - raw[b]) - Math.abs(x[a] - raw[a])), far = []; for (const i of o) { if (far.length > 14) break; const q = pos[i][0]; if (far.every(f => Math.hypot(f[0] - q[0], f[1] - q[1]) > .03)) { far.push(q); console.log(q.map(v => v.toFixed(4)).join(), raw[i].toFixed(0), x[i].toFixed(0), 'tunneli', g.edges[pos[i][1]].flags & 2); } } }
