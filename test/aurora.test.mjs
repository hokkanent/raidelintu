import test from 'node:test'; import assert from 'node:assert';
import { auroraAt, parseAurora, strength } from '../src/aurora.js';
const T = Date.parse('2026-12-28T18:00:00Z');
/** Vastaus, jossa kenttä heiluu joka mittauksessa step nT. every: monesko arvo puuttuu. */
const xml = (step, every = 0, n = 60) => ['X', 'Y', 'Z'].flatMap(a => Array.from({ length: n }, (_, i) =>
  `<gml:pos>69.76 27.01 </gml:pos><BsWfs:Time>${new Date(T - (n - 1 - i) * 1e4).toISOString()}</BsWfs:Time><BsWfs:ParameterName>MAGN${a}_PT10S_AVG</BsWfs:ParameterName><BsWfs:ParameterValue>${every && i % every === 0 ? 'NaN' : 1000 + (i % 2) * step}</BsWfs:ParameterValue>`)).join('');
test('tyyni kenttä ei näytä revontulia, levoton näyttää', () => {
  const calm = parseAurora(xml(0)), wild = parseAurora(xml(5)); assert.equal(calm.length, 1); assert.equal(calm[0].unrest, 0);
  assert.equal(auroraAt(calm, 27, 69.7, T), 0); assert.ok(auroraAt(wild, 27, 69.7, T) > .8);
});
test('revontulet heikkenevät etäisyyden mukana eivätkä näy Helsingissä', () => {
  const s = parseAurora(xml(5)); assert.ok(auroraAt(s, 25.7, 66.5, T) < auroraAt(s, 27, 69, T)); assert.equal(auroraAt(s, 24.9, 60.2, T), 0);
});
test('vanhaa mittausta ei näytetä', () => assert.equal(auroraAt(parseAurora(xml(5)), 27, 69.7, T + 16 * 60e3), 0));
test('liian vajaa sarja hylätään, tyhjä vastaus ei kaada', () => { assert.equal(parseAurora(xml(5, 0, 20)).length, 0); assert.deepEqual(parseAurora(''), []); });
test('voimakkuus kasvaa rajojen välillä', () => { assert.equal(strength(60), 0); assert.ok(strength(200) > 0 && strength(200) < 1); assert.equal(strength(900), 1); });
