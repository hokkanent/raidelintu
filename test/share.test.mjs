import test from 'node:test';
import assert from 'node:assert/strict';
import { ownHash, trainHash, shareUrl, parseHash, shareText, linkNotice, arrived } from '../src/share.js';

test('linkki säilyttää junan ja päivän', () => {
  assert.deepEqual(parseHash(trainHash({ num: 967, date: '2026-12-25' })), { num: 967, date: '2026-12-25' });
  assert.equal(trainHash({ num: 27, date: '2026-12-31', type: 'IC', line: '' }), '#juna=ic27/2026-12-31');
  assert.equal(trainHash({ num: 9612, date: '2026-12-31', type: 'HL', line: 'R' }), '#juna=r9612/2026-12-31');
  assert.deepEqual(parseHash('#juna=ic27/2026-12-31'), { num: 27, date: '2026-12-31' });
  assert.deepEqual(parseHash('#juna=IC27'), { num: 27, date: null });
  assert.deepEqual(parseHash('#juna=967%2F2026-12-25'), { num: 967, date: '2026-12-25' });
  assert.deepEqual(parseHash('#juna=967'), { num: 967, date: null });
  assert.deepEqual(parseHash('#juna=ic967/2026-12-25'), { num: 967, date: '2026-12-25' });
  assert.deepEqual(parseHash('#asema=H%C3%84'), { station: 'HÄ' });
  for (const h of ['', '#juna=x', '#juna=967/"}', '#asema=%']) assert.equal(parseHash(h), null);
});
test('oma asema säilyy omassa osoitteessa mutta ei jaetussa', () => {
  const t = { num: 27, date: '2026-12-31', type: 'IC', line: '', cat: 'Long-distance' };
  assert.equal(ownHash(t, null), trainHash(t));
  assert.deepEqual(parseHash(ownHash(t, 'HÄ')), { num: 27, date: '2026-12-31', at: 'HÄ' });
  assert.deepEqual(parseHash('#juna=27&asema=%'), { num: 27, date: null });
  assert.doesNotMatch(shareUrl(t, 'https://raidelintu.com/'), /asema/);
});
test('jaettava osoite', () => {
  const t = { num: 149, date: '2026-12-25', cat: 'Long-distance' }, base = 'https://raidelintu.com/';
  assert.equal(shareUrl(t, base), base + 'juna/149/?utm_source=jako#2026-12-25');
  assert.equal(shareUrl({ ...t, type: 'IC' }, base), base + 'juna/ic149/?utm_source=jako#2026-12-25');
  assert.equal(shareUrl({ ...t, cat: 'Cargo' }, base), base + '?utm_source=jako#juna=149/2026-12-25');
});
test('jaetun linkin otsikko', () => {
  assert.equal(shareText({ type: 'IC', line: '', num: 967 }, ['Helsinki', 'Turku']), 'Seuraa junaa IC 967 Helsinki–Turku livenä');
  assert.equal(shareText({ type: 'HL', line: 'R', num: 9612 }, ['Helsinki', 'Turku satama']), 'Seuraa junaa R 9612 Helsinki – Turku satama livenä');
  assert.equal(shareText({ type: '', line: '', num: 5 }, null), 'Seuraa junaa 5 livenä');
});
test('ilmoitus, kun linkin juna ei ole seurattavissa', () => {
  const now = Date.parse('2026-12-31T10:00:00Z'), name = c => ({ HKI: 'Helsinki', ROI: 'Rovaniemi' })[c];
  const r = (code, h, act, cancelled = false) => ({ code, sched: Date.parse(`2026-12-31T${h}:00Z`), est: null, act: act ? Date.parse(`2026-12-31T${h}:00Z`) : null, cancelled });
  const n = rows => linkNotice(27, '2026-12-31', rows && { type: 'IC', line: '', rows }, now, name);
  assert.deepEqual(n([r('HKI', '05:00', true), r('ROI', '09:40', true)]), { train: 'IC 27', h: 'IC 27 ei ole enää seurattavissa', p: 'Juna on perillä: Rovaniemi 31.12. klo 11.40.', wait: false });
  const later = n([r('HKI', '12:19'), r('ROI', '20:40')]);
  assert.equal(later.h, 'IC 27 ei ole vielä lähtenyt'); assert.match(later.p, /^Lähtö: Helsinki 31\.12\. klo 14\.19\./); assert.equal(later.wait, true);
  assert.equal(n([r('HKI', '09:00', true), r('ROI', '20:40')]).wait, true);
  assert.equal(n([r('HKI', '12:00', false, true), r('ROI', '20:00', false, true)]).h, 'IC 27 on peruttu');
  assert.equal(n([r('HKI', '01:00'), r('ROI', '05:00')]).wait, false);
  assert.equal(n(null).h, 'Juna 27 ei ole seurattavissa');
  assert.equal(arrived([r('HKI', '05:00', true), r('ROI', '09:40', true), r('ROI', '12:00', false, true)]), true);
  assert.equal(arrived([]), false);
});
