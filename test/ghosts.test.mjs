import test from 'node:test'; import assert from 'node:assert';
import { hideGhosts, hidden, overlap } from '../src/ghosts.js';
const la = m => 62 + m / 111195, lo = m => 25 + m / (111195 * Math.cos(62 * Math.PI / 180));
const T = 1e9, juna = (x, y, age, more = {}) => ({ seen: T - age * 1000, length: 80, speed: 0, p: [lo(x), la(y), 0], motion: { disp: y, fixes: [{ d: 0 }], at: s => [lo(x), la(s), 0] }, ...more });
test('vanha sijainti väistää saman raiteen tuoretta junaa ja palaa uudella sijainnilla', () => {
  const old = juna(0, 1000, 120), fresh = juna(0, 1010, 3); hideGhosts([old, fresh], T); assert.ok(hidden(old) && !hidden(fresh));
  old.seen = T; assert.ok(!hidden(old));
});
test('viereinen raide ja peräkkäin seisova juna eivät väisty', () => {
  const old = juna(0, 1000, 120), side = juna(4.5, 1000, 3), next = juna(0, 1081, 3); hideGhosts([old, side, next], T); assert.ok(![old, side, next].some(hidden));
});
test('kaksi tuoretta junaa jää näkyviin, ellei toisen paikka ole epävarma', () => {
  const a = juna(0, 1000, 3), b = juna(0, 1010, 3); hideGhosts([a, b], T); assert.ok(!hidden(a) && !hidden(b));
  b.motion.fixes[0].d = 1; hideGhosts([a, b], T); assert.ok(!hidden(a) && hidden(b));
});
test('katsottava juna ei koskaan katoa', () => {
  const old = juna(0, 1000, 120), fresh = juna(0, 1010, 3); hideGhosts([old, fresh], T, old); assert.ok(!hidden(old) && hidden(fresh));
  hideGhosts([old, fresh], T); assert.ok(hidden(old)); hideGhosts([old, fresh], T, old); assert.ok(!hidden(old));
});
test('sisäkkäisyys mitataan metreinä', () => { assert.ok(Math.abs(overlap(juna(0, 1000, 0), juna(0, 1040, 0)) - 40) <= 12); });
