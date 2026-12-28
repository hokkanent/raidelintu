import test from 'node:test'; import assert from 'node:assert/strict';
import { REACH, nearestOn, pickTrain, placeTag } from '../src/pick.js';
const track = (id, x, half = 3) => ({ id, line: [[x, 100, half, 0], [x, 300, half, 100]] });

test('vierekkäisistä junista valitaan se, jota lähempänä sormi on', () => {
  const yard = [track('a', 100), track('b', 112), track('c', 124)];
  assert.equal(pickTrain(yard, 104, 200).id, 'a'); assert.equal(pickTrain(yard, 110, 200).id, 'b'); assert.equal(pickTrain(yard, 140, 200).id, 'c');
});
test('kapeaan junaan osuu vierestäkin, mutta ei kaukaa', () => {
  assert.equal(pickTrain([track('a', 100, 1)], 100 + REACH, 200).id, 'a'); assert.equal(pickTrain([track('a', 100, 1)], 100 + REACH + 3, 200), null);
});
test('päällekkäin näkyvistä valitaan lähempänä kameraa oleva', () => assert.equal(pickTrain([track('taka', 100, 4), track('etu', 104, 20)], 101, 200).id, 'etu'));
test('horisontissa olevaa pistettä tai kameran takana olevaa junaa ei valita', () => {
  assert.equal(pickTrain([{ line: [[100, 100, 1, 0], [104, 100, 1, 200]] }, { line: [] }], 100, 100), null);
});
test('kosketuskohta säilyy metreinä keulasta', () => assert.equal(nearestOn(track('a', 100).line, 90, 250).back, 75));
test('lappu pysyy ruudulla ja kärki osoittaa junaan', () => {
  const room = { left: 12, right: 378, top: 56, bottom: 560 };
  assert.deepEqual(placeTag([200, 400], [240, 120], room), { x: 80, y: 264, under: false, tip: 120 });
  assert.equal(placeTag([200, 90], [240, 120], room).under, true);
  const edge = placeTag([-300, 900], [240, 120], room); assert.equal(edge.tip, null); assert.deepEqual([edge.x, edge.y], [12, 440]);
});
