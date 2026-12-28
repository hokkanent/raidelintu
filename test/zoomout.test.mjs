import test from 'node:test'; import assert from 'node:assert/strict';
import { FAR, clampPan, distOf, farView, flight, merc, reachBy, swing, unmerc, unwrap, wholeCountry, zoomOf } from '../src/zoomout.js';
const px = 1170, pad = { top: 50, bottom: 180, left: 8, right: 8 }, full = wholeCountry(390, 780, pad, px);
const screen = (p, v, d) => { const w = 512 * 2 ** zoomOf(d, unmerc(v.at)[1], px); return [195 + (p[0] - v.at[0]) * w, 390 + (p[1] - v.at[1]) * w]; };

test('koko Suomi mahtuu ruudulle palkkien väliin', () => {
  const v = farView(full.d, merc(24.94, 60.17), full, 200, 78, [0, 0]); assert.ok(Math.abs(v.bearing) < 1e-6 && Math.abs(v.pitch) < 1e-6);
  for (const p of [[24.9, 59.8], [27.9, 70.09], [31.58, 62.9], [20.6, 69.05]]) { const [x, y] = screen(merc(...p), v, full.d); assert.ok(x >= 0 && x <= 390 && y >= 40 && y <= 610, `${p} -> ${x},${y}`); }
});
test('juna pysyy ruudulla koko loitonnuksen ajan myös maan reunoilla', () => {
  for (const p of [[22.97, 59.82], [27.42, 66.71], [23.67, 67.33], [30.9, 62.6]]) for (let d = 60e3; d <= full.d; d *= 1.1) {
    const t = merc(...p), [x, y] = screen(t, farView(d, t, full, 0, 78, [0, 0]), d); assert.ok(x > 0 && x < 390 && y > 40 && y < 615, `${p} ${d | 0}: ${x},${y}`);
  }
});
test('siirto purkautuu, kun palataan junan luo', () => {
  const t = merc(25, 61), v = farView(FAR / 2, t, full, 0, 78, [.01, .01]); assert.ok(Math.hypot(v.at[0] - t[0], v.at[1] - t[1]) < 1e-5);
  const [lon, lat] = unmerc(clampPan([1, 1], t).map((q, i) => q + t[i])); assert.ok(lon < 32 && lat > 59);
});
test('suunta on jatkuva 180 asteen yli', () => { let a = null; for (let y = 0; y <= 720; y += 7) { const b = unwrap(a, y % 360); if (a !== null) assert.ok(Math.abs(b - a - 7) < 1e-9); a = b; } });
test('zoom ja etäisyys ovat toistensa käänteislukuja', () => assert.ok(Math.abs(zoomOf(distOf(7.3, 62, px), 62, px) - 7.3) < 1e-9));
test('koko maahan pääsee muutamalla nipistyksellä, eikä rajan yli', () => { let d = 95, n = 0; while (d < full.d && n < 50) { d = reachBy(d, 4, full.d); n++; } assert.ok(n <= 6, `${n}`); assert.equal(d, full.d); });
test('kamera-ajo alkaa ja päättyy tarkasti', () => { const f = flight(1e6, 95, 2000, 500); assert.ok(Math.abs(f(400).d - 1e6) < 1); assert.ok(f(2500).done && Math.abs(f(2500).d - 95) < 1e-6); assert.ok(!f(2400).done); });
test('kaarros hidastuu ja päättyy täsmälleen oletuskulmaan', () => { assert.equal(swing(0, 900, 3200), 1); assert.equal(swing(3200, 900, 3200), 0); assert.ok(swing(2000, 900, 3200) < .5); });
