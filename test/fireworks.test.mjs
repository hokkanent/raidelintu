import test from 'node:test';
import assert from 'node:assert';
import { newYear } from '../src/fireworks.js';
import { CITIES } from '../src/cities.js';

test('ilotulitus näkyy vain uudenvuodenyönä Suomen aikaa, joka vuosi', () => {
  for (const y of [2026, 2030]) {
    assert.ok(!newYear(new Date(`${y}-12-31T15:59:00Z`))); // 17.59
    assert.ok(newYear(new Date(`${y}-12-31T16:00:00Z`))); // 18.00
    assert.ok(newYear(new Date(`${y}-12-31T22:00:00Z`))); // keskiyö
    assert.ok(newYear(new Date(`${y}-12-31T23:59:00Z`))); // 1.59
    assert.ok(!newYear(new Date(`${y + 1}-01-01T00:00:00Z`))); // 2.00
  }
  assert.ok(!newYear(new Date('2027-06-30T20:00:00Z')));
});
test('kaupungit ovat Suomessa', () => {
  assert.ok(CITIES.length > 100);
  for (const [lon, lat] of CITIES) assert.ok(lon > 19 && lon < 31.6 && lat > 59.7 && lat < 70.1);
});

test('laukaisupaikka on 100–200 m päässä radasta', async () => {
  const { RailGraph } = await import('../src/railgraph.js'), { decodeRails } = await import('../src/railcodec.js'), { site } = await import('../src/fireworks.js'), fs = await import('node:fs');
  const b = fs.readFileSync('public/data/rails.bin'), graph = new RailGraph(decodeRails(new Uint8Array(b)));
  let ok = 0; for (let i = 0; i < 50; i++) { const [lon, lat] = site([23.76, 61.498], graph); if (!graph.nearest(lon, lat, 100).length && graph.nearest(lon, lat, 210).length) ok++; }
  assert.ok(ok > 40, `${ok}/50`);
});
