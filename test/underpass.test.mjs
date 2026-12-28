import test from 'node:test'; import assert from 'node:assert/strict';
import { VectorTile } from '@mapbox/vector-tile'; import { PbfReader } from 'pbf'; import { fromGeojsonVt } from '@maplibre/vt-pbf';
import { CLEAR, half, open, openBuildings, pillars } from '../src/underpass.js'; import { RailGraph } from '../src/railgraph.js';
const area = r => Math.abs(r.reduce((s, p, i) => { const q = r[(i || r.length) - 1]; return s + q[0] * p[1] - p[0] * q[1]; }, 0) / 2), sum = list => list.reduce((s, p) => s + area(p[0]) - p.slice(1).reduce((a, h) => a + area(h), 0), 0);
const seg = (a, b) => { const len = Math.hypot(b[0] - a[0], b[1] - a[1]); return { a, len, u: [(b[0] - a[0]) / len, (b[1] - a[1]) / len], box: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])] }; };
const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

test('kovera muoto jakautuu erillisiin osiin ilman ylimääräisiä seiniä', () => {
  const u = [[0, 0], [30, 0], [30, 20], [20, 20], [20, 5], [10, 5], [10, 20], [0, 20]];
  const top = half([u], 0, 1, 10, true), low = half([u], 0, 1, 10, false);
  assert.equal(top.length, 2); assert.equal(low.length, 1); assert.equal(top.reduce((s, r) => s + area(r), 0) + area(low[0]), area(u));
});
test('radan ylittävä rakennus saa aukon ja seisoo sen molemmin puolin', () => {
  const p = [rect(0, 0, 40, 10)], r = open(p, [seg([20, -50], [20, 60])], 1);
  assert.ok(r.through); assert.equal(r.ground.length, 2); assert.ok(Math.abs(sum(r.deck) - 52) < .1); assert.ok(Math.abs(sum(r.deck) + sum(r.ground) - 400) < .1);
});
test('vinot vierekkäiset raiteet ja sisäpiha: ala säilyy', () => {
  const p = [rect(0, 0, 80, 60), rect(30, 20, 20, 20).reverse()], r = open(p, [seg([-20, -30], [90, 80]), seg([-14, -30], [96, 80]), seg([10, -10], [10, 90])], 1);
  assert.ok(r.through); assert.ok(Math.abs(sum(r.deck) + sum(r.ground) - 4400) < 1);
});
test('radan vieressä oleva rakennus ei saa kantta, kaukana oleva ei muutu', () => {
  const s = [seg([0, -50], [0, 50])]; assert.equal(open([rect(5, 0, 10, 10)], s, 1), null);
  const r = open([rect(1, 0, 10, 10)], s, 1); assert.equal(r.through, false); assert.equal(r.deck.length, 0); assert.ok(Math.abs(sum(r.ground) - 91) < .1);
});
test('ruudussa muuttuu vain radan päällä oleva rakennus', () => {
  const Z = 14, x = 9327, y = 4737, E = 4096, ll = (u, v) => [(x + u / E) / 2 ** Z * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + v / E) / 2 ** Z))) * 180 / Math.PI];
  const f = (rings, tags) => ({ type: 3, geometry: rings, tags }), far = rect(3000, 3000, 60, 60), over = rect(1000, 1000, 200, 40);
  const tile = fromGeojsonVt({ building: { features: [f([far, over], { render_height: 5, colour: 'red' }), f([rect(100, 100, 50, 50)], { render_height: 12 })] }, water: { features: [f([rect(0, 0, 500, 500)], { class: 'lake' })] } }, { version: 2, extent: E });
  const buf = tile.buffer.slice(tile.byteOffset, tile.byteOffset + tile.byteLength), read = b => new VectorTile(new PbfReader(new Uint8Array(b))).layers, list = b => { const l = read(b).building; return Array.from({ length: l.length }, (_, i) => ({ ...l.feature(i).properties, rings: l.feature(i).loadGeometry().length })); };
  const graph = flags => new RailGraph([{ flags, pts: [ll(1100, 200), ll(1100, 2000)] }]), out = openBuildings(graph(1), Z, x, y, buf);
  const got = list(out), deck = got.find(q => q.render_min_height === CLEAR), legs = got.find(q => q.render_min_height === 0);
  assert.equal(got.length, 4); assert.ok(deck.render_height > CLEAR + 2); assert.equal(legs.render_height, deck.render_height); assert.equal(legs.rings, 2); assert.equal(legs.colour, 'red');
  assert.deepEqual(got.find(q => q.render_height === 5), { render_height: 5, colour: 'red', rings: 1 }); assert.ok(got.some(q => q.render_height === 12)); assert.equal(read(out).water.feature(0).properties.class, 'lake');
  assert.equal(openBuildings(graph(2), Z, x, y, buf), buf, 'tunneli ei avaa mitään');
});
test('laiturihallin katto pysyy junan yläpuolella ja pylväät seisovat laitureilla', () => {
  const p = [rect(0, 0, 40, 100)], rails = [5, 10, 22, 27], at = pillars(p, rails.map(x => seg([x, -20], [x, 80])), 1);
  assert.ok(at.length >= 14); for (const [x, y] of at) if (y < 80) assert.ok(rails.every(r => Math.abs(x - r) >= 3)); assert.ok(at.some(([x]) => x > 15 && x < 17));
  const E = 4096, ll = (u, v) => [(9327 + u / E) / 2 ** 14 * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * (4742 + v / E) / 2 ** 14))) * 180 / Math.PI];
  const tile = fromGeojsonVt({ building: { features: [{ type: 3, geometry: [rect(1000, 1000, 200, 400)], tags: { render_height: 5, render_min_height: 10 } }] } }, { version: 2, extent: E });
  const l = new VectorTile(new PbfReader(new Uint8Array(openBuildings(new RailGraph([{ flags: 1, pts: [ll(1100, 200), ll(1100, 2000)] }]), 14, 9327, 4742, tile.buffer.slice(tile.byteOffset, tile.byteOffset + tile.byteLength))))).layers.building;
  const [roof, posts] = [0, 1].map(i => l.feature(i).properties); assert.equal(roof.render_min_height, 10); assert.ok(roof.render_height > 10); assert.deepEqual({ ...posts }, { render_height: 10, render_min_height: 0 });
});
