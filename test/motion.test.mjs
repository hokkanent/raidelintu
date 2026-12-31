import test from 'node:test'; import assert from 'node:assert';
import { encodeRails, decodeRails } from '../src/railcodec.js';
import { RailGraph } from '../src/railgraph.js'; import { Motion } from '../src/motion.js';
import { dist } from '../src/geo.js';
const la = m => 62 + m / 111195, lo = m => 25 + m / (111195 * Math.cos(62 * Math.PI / 180));
const P = (x, y) => [+lo(x).toFixed(6), +la(y).toFixed(6)];
// Kaksoisraide pohjoiseen, vaihdeyhteys ja haara itään
const edges = decodeRails(encodeRails([
  { pts: [P(0, 0), P(0, 2000)] }, { pts: [P(0, 2000), P(0, 2100), P(0, 6000)] },
  { pts: [P(4.5, 0), P(4.5, 2100)] }, { pts: [P(4.5, 2100), P(4.5, 6000)] },
  { pts: [P(0, 2000), P(4.5, 2100)] }, { pts: [P(0, 6000), P(100, 6600), P(900, 9000)] }, { pts: [P(0, 6000), P(0, 9000)] },
]));
const g = new RailGraph(edges);
const run = (fn, n, m = new Motion(g), v = 25) => { for (let i = 0; i < n; i++) { const [x, y] = fn(i); const [lon, lat] = P(x, y); m.addFix({ lon, lat, t: i * 6000, speed: v * 3.6 }, P(0, 9000)); } return m; };
test('koodaus säilyttää pisteet', () => { assert.equal(edges.length, 7); assert.ok(dist(...edges[0].pts[1], ...P(0, 2000)) < 0.2); });
test('juna pysyy raiteellaan kohinasta huolimatta ja liikkuu tasaisesti', () => {
  const m = run(i => [((i * 7) % 11) - 5, 500 + i * 150], 30);
  let prev = 0, maxJump = 0; m.fixes[0].t;
  for (let t = m.fixes[0].t; t < m.fixes.at(-1).t; t += 100) { const s = m.step(t, .1); if (prev) { assert.ok(s >= prev); maxJump = Math.max(maxJump, s - prev); } prev = s; }
  assert.ok(maxJump < 5, 'hyppy ' + maxJump);
  for (const p of m.path) assert.ok(Math.abs((p[0] - 25) * 111195 * Math.cos(62 * Math.PI / 180)) < 0.6, 'vaihtoi raidetta');
});
test('haara valitaan havaintojen mukaan', () => { const m = run(i => { const y = 5400 + i * 150; return [y < 6000 ? 0 : y < 6600 ? (y - 6000) / 6 : 100 + (y - 6600) / 3, y]; }, 14); const [x] = m.at(m.fixes.at(-1).s); assert.ok(x > lo(150)); });
test('kääntyminen takaisin', () => { const m = run(i => [0, i < 8 ? 1000 + i * 150 : 2050 - (i - 7) * 150], 14); const a = m.at(m.fixes.at(-1).s); assert.ok(Math.abs(a[2] - 180) < 5, a[2]); });
test('seisova juna ei vaella', () => { const m = run(i => [i % 3 * 5, 1000 + (i % 4) * 8], 10, new Motion(g), 0); assert.equal(m.fixes[0].s, m.fixes.at(-1).s); });
test('radan ulkopuolella', () => { const m = run(i => [3000, 1000 + i * 150], 5); assert.ok(m.offRail && m.step(20000, .1) > 0); });
test('juna liikkuu heti ensimmäisestä havainnosta alkaen', () => {
  const m = run(i => [0, 1000 + i * 150], 1); const at = [-9000, -6000, -3000, 0, 3000].map(t => m.target(t));
  for (let i = 1; i < at.length; i++) assert.ok(Math.abs(at[i] - at[i - 1] - 75) < 1, at.join());
  const s = run(() => [0, 1000], 1, new Motion(g), 0); assert.equal(s.target(-9000), s.target(0));
});
test('väärälle raiteelle osunut juna siirtyy oikealle, kun havainnot kertovat raiteen', () => {
  // Vaihteen kohdalla havainto on raiteiden välissä, sen jälkeen selvästi viereisellä raiteella.
  const m = run(i => [i < 11 ? 0 : 4.5, 500 + i * 150], 20); const [x] = m.at(m.fixes.at(-1).s);
  assert.ok(Math.abs(x - lo(4.5)) * 52000 < .6, 'jäi väärälle raiteelle');
  for (let i = 1; i < m.fixes.length; i++) assert.ok(m.fixes[i].s >= m.fixes[i - 1].s);
});
test('seisova juna korjataan viereiselle raiteelle ja kääntyy, kun määränpää selviää', () => {
  const m = new Motion(g), add = (x, i, to) => { const [lon, lat] = P(x, 3000); m.addFix({ lon, lat, t: i * 6000, speed: 0 }, to); };
  add(0, 0); add(4.5, 1); assert.ok(Math.abs(m.at(m.fixes.at(-1).s)[0] - lo(4.5)) * 52000 < .6);
  const n = new Motion(g); for (const [i, to] of [[0, null], [1, P(0, 0)]]) { const [lon, lat] = P(0, 3000); n.addFix({ lon, lat, t: i * 6000, speed: 0 }, to); }
  assert.ok(Math.abs(n.at(n.fixes.at(-1).s - 1)[2] - 180) < 5);
});
// ---------- sijainnin katko ----------
const fast = (m = new Motion(g)) => run(i => [0, 500 + i * 270], 6, m, 45), LAST = 5 * 6000; // 162 km/h, viimeinen havainto 1850 m kohdalla
const play = (m, from, to) => { const v = []; let p = m.step(from, .1); for (let t = from + 100; t <= to; t += 100) { const s = m.step(t, .1); v.push((s - p) * 10); p = s; } return v; };
test('juna jatkaa matkaa katkon yli eikä odota ennen kuin se pysähtyy', () => {
  const m = fast(); const v = play(m, LAST - 5000, LAST + 44000); assert.ok(Math.min(...v.slice(20)) > 40, 'seisoi: ' + Math.min(...v)); assert.equal(m.waiting(LAST + 44000), null);
  play(m, LAST + 44000, LAST + 120000); const w = m.waiting(LAST + 120000); assert.equal(w.t, LAST); assert.equal(Math.round(w.v * 3.6), 162);
});
test('paikallaan toistuva sijainti ei pysäytä kulkevaa junaa', () => {
  const m = fast(), [lon, lat] = P(0, 1850); m.addFix({ lon, lat, t: LAST + 20000, speed: 162 }); assert.equal(m.fixes.at(-1).t, LAST);
  m.addFix({ lon, lat, t: LAST + 26000, speed: 0 }); assert.equal(m.fixes.at(-1).t, LAST + 26000); assert.equal(m.waiting(LAST + 300000), null, 'seisova juna ei odota');
});
test('katkossa ei ajeta seuraavan pysähdyksen ohi', () => {
  const m = fast(); m.stop = P(0, 2600); play(m, LAST - 5000, LAST + 40000); assert.ok(Math.abs(m.at(m.disp)[1] - la(2720)) * 111195 < 5); assert.ok(m.waiting(LAST + 40000));
});
test('liian pitkälle ennakoitu juna hidastaa mutta ei seiso, kun sijainti palaa', () => {
  const m = fast(); play(m, LAST - 5000, LAST + 30000); const [lon, lat] = P(0, 1850 + 900); m.addFix({ lon, lat, t: LAST + 30000, speed: 108 });
  for (let i = 1; i < 6; i++) { const [a, b] = P(0, 2750 + i * 180); m.addFix({ lon: a, lat: b, t: LAST + 30000 + i * 6000, speed: 108 }); }
  const v = play(m, LAST + 30100, LAST + 55000); assert.ok(Math.min(...v) > 5, 'seisoi: ' + Math.min(...v)); assert.equal(m.waiting(LAST + 55000), null);
});
test('jarruttavaa junaa ei ennakoida tasaisella nopeudella', () => {
  const m = run(i => [0, 500 + i * 150], 2), [lon, lat] = P(0, 740); m.addFix({ lon, lat, t: 12000, speed: 18 * 3.6 }, P(0, 9000));
  const s = m.fixes.at(-1).s; assert.ok(m.target(22000) - s < 18 * 10 - 30); assert.ok(m.target(60000) >= m.target(30000));
});
