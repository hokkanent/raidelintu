import test from 'node:test';
import assert from 'node:assert/strict';
import { stationView, upcoming, duration } from '../src/mystation.js';

const at = h => Date.parse(`2027-01-02T${h}:00Z`);
const row = (code, dep, h, more = {}) => ({ code, dep, stop: true, track: '1', cancelled: false, sched: at(h), est: null, act: null, diff: null, ...more });
const rows = [
  row('HKI', true, '10:00', { act: at('10:00') }),
  row('TKL', false, '10:15', { act: at('10:16') }), row('TKL', true, '10:16', { act: at('10:17') }),
  row('RI', false, '10:40', { stop: false }), row('RI', true, '10:40', { stop: false }),
  row('TPE', false, '11:30', { est: at('11:33'), diff: 3 }), row('TPE', true, '11:35'),
  row('PKO', false, '12:00', { cancelled: true }), row('PKO', true, '12:01', { cancelled: true }),
  row('SK', false, '12:40'),
];

test('laskuri käyttää arviota ja kertoo myöhästymisen', () => {
  const v = stationView(rows, 'TPE', at('11:00'));
  assert.deepEqual([v.minutes, v.when, v.late, v.state, v.track], [33, at('11:33'), 3, 'coming', '1']);
  assert.equal(stationView(rows, 'TPE', at('11:33')).state, 'now');
  assert.equal(stationView(rows, 'TPE', at('11:40')).minutes, 0);
});
test('perillä, peruttu ja asema, jolla ei pysähdytä', () => {
  assert.equal(stationView(rows, 'TKL', at('11:00')).state, 'done');
  assert.equal(stationView(rows, 'PKO', at('11:00')).state, 'cancelled');
  assert.equal(stationView(rows, 'RI', at('11:00')), null);
  assert.equal(stationView(rows, 'XXX', at('11:00')), null);
});
test('valittavina vain edessä olevat asemat', () => {
  assert.deepEqual(upcoming(rows, at('11:00')).map(v => v.code), ['TPE', 'SK']);
});
test('ennen lähtöä myös lähtöasema, lähtöajalla', () => {
  const before = [row('HKI', true, '10:00'), row('TPE', false, '11:30'), row('TPE', true, '11:35')];
  const [first] = upcoming(before, at('09:50'));
  assert.deepEqual([first.code, first.minutes, first.origin], ['HKI', 10, true]);
});
test('kehäradalla sama asema alussa ja lopussa', () => {
  const ring = [row('HKI', true, '10:00'), row('LEN', false, '10:30'), row('LEN', true, '10:31'), row('HKI', false, '11:00')];
  assert.equal(stationView(ring, 'HKI', at('09:50')).when, at('10:00'));
  assert.deepEqual(upcoming(ring, at('09:50')).map(v => v.code), ['HKI', 'LEN']);
  ring[0].act = at('10:00');
  assert.equal(stationView(ring, 'HKI', at('10:10')).when, at('11:00'));
});
test('kesto', () => { assert.deepEqual([duration(5), duration(89), duration(90), duration(120), duration(432)], ['5 min', '89 min', '1 h 30 min', '2 h', '7 h 12 min']); });
