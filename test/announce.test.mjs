import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { clips, forms } from '../src/announce-words.js';
import { atStation, onboard, platform } from '../src/announce-text.js';

const now = Date.parse('2027-01-01T10:00:00Z'), at = m => now + m * 6e4;
const row = (code, dep, m, o = {}) => ({ code, dep, stop: true, track: '3', cancelled: false, sched: at(m), est: null, act: null, diff: null, ...o });
const ic = { num: 149, date: '2027-01-01', type: 'IC', line: '' };

test('jokaiselle palalle on äänitiedosto', () => {
  for (const k of Object.keys(clips())) assert.ok(existsSync(new URL(`../public/aani/${k}.mp3`, import.meta.url)), k);
});
test('asemalla: mistä, minne ja milloin', () => {
  const a = platform(ic, 'HKI', 'JY', row('TPE', false, 5), now);
  assert.equal(a.text, 'InterCity 149 Helsingistä Jyväskylään saapuu Tampereelle 5 minuutin kuluttua raiteelle 3.');
});
test('lähtö omalta asemalta ja myöhästyminen', () => {
  const a = platform(ic, 'HKI', 'JY', row('HKI', true, 2, { est: at(7), diff: 5, track: '' }), now);
  assert.equal(a.text, 'InterCity 149 Jyväskylään lähtee Helsingistä 7 minuutin kuluttua. Juna on 5 minuuttia myöhässä.');
});
test('päättyvä juna ja lähijuna', () => {
  const a = platform({ num: 9612, type: 'HL', line: 'R' }, 'RI', 'HKI', row('HKI', false, 1, { track: '' }), now);
  assert.equal(a.text, 'R-juna Riihimäeltä saapuu Helsinkiin 1 minuutin kuluttua. Juna päättyy tänne.');
});
test('kehäradan juna ei tule Helsingistä Helsinkiin', () => {
  const a = platform({ num: 8000, type: 'HL', line: 'I' }, 'HKI', 'HKI', row('KAN', false, 1, { track: '' }), now);
  assert.equal(a.text, 'I-juna Helsinkiin saapuu Kannelmäkeen 1 minuutin kuluttua.');
});
test('kyydissä kuulutetaan kolme minuuttia ennen asemaa', () => {
  const t = { ...ic, rows: [row('HKI', true, -30, { act: at(-30) }), row('TPE', false, 10), row('TPE', true, 12), row('JY', false, 90)] };
  assert.equal(onboard(t, now), null);
  assert.match(onboard(t, now, true).text, /Tampereelle 10 minuutin/);
  assert.equal(onboard(t, at(8)).text, 'Hyvät matkustajat. Saavumme Tampereelle 2 minuutin kuluttua.');
});
test('asemalta valitaan seuraava, peruttu ja jo kuulutettu ohitetaan', () => {
  const list = [{ ...ic, num: 1, cancelled: true, from: 'HKI', to: 'JY', row: row('TPE', false, 1) }, { ...ic, from: 'HKI', to: 'JY', row: row('TPE', false, 2) }];
  const a = atStation(list, 'TPE', now, new Set());
  assert.match(a.text, /149/);
  assert.equal(atStation(list, 'TPE', now, new Set([a.id])), null);
});
test('asemien taivutukset', () => {
  assert.equal(forms.TKU.from, 'Turusta');
  assert.equal(forms.SGY.from, 'Skogbystä');
  assert.equal(Object.keys(forms).length, 209);
});
