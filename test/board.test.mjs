import test from 'node:test'; import assert from 'node:assert';
import { board } from '../src/data.js';
const T = Date.parse('2026-12-28T18:00:00Z'), at = m => new Date(T + m * 6e4).toISOString();
const row = (code, type, m, o = {}) => ({ stationShortCode: code, type, trainStopping: true, commercialStop: true, scheduledTime: at(m), ...o });
const train = (n, rows, cat = 'Long-distance') => ({ trainNumber: n, departureDate: '2026-12-28', trainType: 'IC', trainCategory: cat, cancelled: false, timeTableRows: rows });
const list = [
  train(1, [row('HKI', 'DEPARTURE', -90), row('TPE', 'ARRIVAL', 10), row('TPE', 'DEPARTURE', 13), row('OL', 'ARRIVAL', 200)]),
  train(2, [row('OL', 'DEPARTURE', -200), row('TPE', 'ARRIVAL', 5)]),
  train(3, [row('TPE', 'DEPARTURE', 20), row('PRI', 'ARRIVAL', 100)]),
  train(4, [row('HKI', 'DEPARTURE', -90), row('TPE', 'ARRIVAL', 8, { trainStopping: false }), row('TPE', 'DEPARTURE', 8, { trainStopping: false }), row('OL', 'ARRIVAL', 200)]),
  train(5, [row('HKI', 'DEPARTURE', -90), row('TPE', 'ARRIVAL', 7)], 'Cargo'),
  train(6, [row('HKI', 'DEPARTURE', -90), row('TPE', 'DEPARTURE', -4, { actualTime: at(-4) }), row('OL', 'ARRIVAL', 200)]),
];
test('asemalla näkyvät ohi jatkavat, lähtevät ja päättyvät junat aikajärjestyksessä', () => {
  const b = board(list, 'TPE', T); assert.deepEqual(b.map(t => t.num), [2, 1, 3]); assert.deepEqual(b.map(t => t.ends), [true, false, false]);
  assert.deepEqual([b[1].from, b[1].to, b[1].row.dep], ['HKI', 'OL', true]);
});
