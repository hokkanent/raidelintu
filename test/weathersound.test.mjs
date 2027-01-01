import test from 'node:test';
import assert from 'node:assert/strict';
import { claps, parseLightning, SPAN, GAP } from '../src/lightning.js';

test('salamahavainnot luetaan, ja tyhjä vastaus on tyhjä luettelo', () => {
  assert.deepEqual(parseLightning('<a></a>'), []);
  assert.deepEqual(parseLightning('<gmlcov:positions>\n 62.5 25.1 1000\n 60.2 24.9 1001\n</gmlcov:positions>'), [{ lat: 62.5, lon: 25.1, t: 1e6 }, { lat: 60.2, lon: 24.9, t: 1001000 }]);
});
test('vain lähellä lyöneet salamat jyrähtävät, ja harvakseltaan', () => {
  const now = 1e9, at = s => now - SPAN + s * 1000, near = s => ({ lat: 61, lon: 25, t: at(s) });
  const out = claps([near(10), near(11), near(40), { lat: 63, lon: 25, t: at(100) }], 25, 61, now);
  assert.deepEqual(out.map(c => c.in), [1e4, 4e4]); assert.ok(out[1].in - out[0].in >= GAP);
});
