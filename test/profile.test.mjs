import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import zlib from 'node:zlib';
import { decodeRails } from '../src/railcodec.js'; import { RailGraph } from '../src/railgraph.js';
import { STEP, encodeProfile, decodeProfile, levelTile, softenTile } from '../src/profile.js'; import { decodePng } from '../src/png.js';
const graph = new RailGraph(decodeRails(fs.readFileSync('public/data/rails.bin'))), profile = decodeProfile(zlib.inflateRawSync(fs.readFileSync('public/data/profile.bin')));

test('profiili säilyy pakkauksessa desimetrin tarkkuudella', () => {
  const h = [[100, 101.2, 99.9], [-3, 40]], r = decodeProfile(encodeProfile(h));
  h.forEach((a, i) => a.forEach((v, j) => assert.ok(Math.abs(v - r[i][j]) < .06)));
});
test('profiili vastaa rataverkkoa ja on tasainen', () => {
  assert.equal(profile.length, graph.edges.length); const node = new Map(), grades = [];
  graph.edges.forEach((e, i) => {
    const h = profile[i]; assert.equal(h.length, Math.max(1, Math.ceil(e.len / STEP)) + 1);
    for (const [n, v] of [[e.a, h[0]], [e.b, h.at(-1)]]) { if (node.has(n)) assert.ok(Math.abs(node.get(n) - v) < .01); node.set(n, v); }
    const d = e.len / (h.length - 1); if (d > 30) for (let j = 1; j < h.length; j++) grades.push(Math.abs(h[j] - h[j - 1]) / d);
  });
  grades.sort((a, b) => a - b); assert.ok(grades[grades.length * .99 | 0] < .02);
});
test('jyrkkä maasto tasoittuu radan kohdalla ja säilyy kaukana', () => {
  const e = graph.edges.findIndex(q => q.len > 3000), p = graph.at(graph.edges[e], 1500), n = 4096, x = Math.floor((p[0] + 180) / 360 * n), y = Math.floor((1 - Math.asinh(Math.tan(p[1] * Math.PI / 180)) / Math.PI) / 2 * n);
  const data = new Uint8ClampedArray(65536 * 4); for (let i = 0; i < 65536; i++) { const v = (32768 + 100 + (i * 7919 % 41)) * 256; data.set([v >> 16, v >> 8 & 255, v & 255, 255], i * 4); }
  const before = data.slice(); levelTile(graph, profile, 12, x, y, data);
  const h = (u, v) => { const i = (v * 256 + u) * 4; return data[i] * 256 + data[i + 1] + data[i + 2] / 256 - 32768; };
  const X = (p[0] + 180) / 360 * n * 256 - x * 256 - .5, Y = (1 - Math.asinh(Math.tan(p[1] * Math.PI / 180)) / Math.PI) / 2 * n * 256 - y * 256 - .5;
  const near = [0, 1].flatMap(a => [0, 1].map(b => [Math.floor(X) + a, Math.floor(Y) + b])).filter(q => q.every(c => c >= 0 && c < 256)).map(q => h(...q));
  assert.ok(Math.max(...near) - Math.min(...near) < 1.5, 'poikittain tasainen');
  let same = 0; for (let i = 0; i < data.length; i += 4) same += data[i + 1] === before[i + 1] && data[i + 2] === before[i + 2]; assert.ok(same > 30000);
});
test('pehmennys säilyttää tasaisen maan', () => {
  const d = new Uint8ClampedArray(64 * 4); for (let i = 0; i < 64; i++) d.set([128, 90, 64, 255], i * 4); const c = d.slice(); softenTile(d, 8); assert.deepEqual(d, c);
});
test('PNG puretaan samoiksi luvuiksi kuin sharp', async () => {
  const sharp = (await import('sharp')).default, raw = Buffer.from(Array.from({ length: 32 * 32 * 3 }, (_, i) => i * i % 251));
  const png = await sharp(raw, { raw: { width: 32, height: 32, channels: 3 } }).png({ adaptiveFiltering: true, palette: false }).toBuffer();
  const { size, data } = await decodePng(new Uint8Array(png).buffer); assert.equal(size, 32); for (let i = 0; i < 1024; i++) for (const c of [0, 1, 2]) assert.equal(data[i * 4 + c], raw[i * 3 + c]);
});
