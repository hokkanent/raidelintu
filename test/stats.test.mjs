import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { source, control, CONTROLS } from '../src/stats.js';
import { weatherFields } from '../src/follows.js';
import { QUESTIONS, paused } from '../src/ask.js';
import { ARVOT, KOHTEET, TAPAHTUMAT, tarkista } from '../keruu/sanasto.js';
import worker, { rows, when } from '../keruu/worker.js';
import { csv } from '../keruu/vie.mjs';

const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const el = (dataset = {}, extra = {}) => ({ dataset, classList: { contains: () => false }, closest: () => null, ...extra });
const all = (text, re) => [...text.matchAll(re)].map(m => m[1]);

test('nimet ovat yhtenäisiä', () => {
  for (const [name, t] of Object.entries(TAPAHTUMAT)) {
    for (const k of [name, ...Object.keys(t.kentat)]) assert.match(k, /^[a-z]+(_[a-z]+)*$/);
    for (const k of t.pakolliset) assert.ok(k in t.kentat, `${name}.${k}`);
    for (const f of Object.values(t.kentat)) for (const v of f.arvot || []) assert.match(v, /^[a-z0-9_]+$/);
  }
  assert.equal(new Set(KOHTEET).size, KOHTEET.length); assert.equal(new Set(ARVOT).size, ARVOT.length);
});
test('jokainen painike on sanastossa', () => {
  const ui = read('src/ui.js'), html = read('index.html');
  const ids = [...all(ui, /data-[bc]="([\w-]+)"/g), ...all(ui, /data-b=(\w+)\]/g), ...all(ui, /row\('(\w+)'/g), ...all(ui, /chk\('(\w+)'/g), ...all(ui, /seg\('(\w+)'/g), ...all(html, /<button[^>]*\bid="(\w+)"/g)];
  assert.ok(ids.length > 20);
  for (const id of ids) assert.ok(KOHTEET.includes(CONTROLS[id]), `painike ${id} puuttuu sanastosta`);
  for (const k of Object.values(CONTROLS)) assert.ok(KOHTEET.includes(k), k);
});
test('jokainen säädön arvo on sanastossa', () => {
  const ui = read('src/ui.js'), values = all(ui, /\['([a-zäö0-9]+)', '[A-ZÄÖ]/g).map(v => v.replace(/ä/g, 'a').replace(/ö/g, 'o'));
  assert.ok(values.length > 15);
  for (const v of values) assert.ok(ARVOT.includes(v), `arvo ${v} puuttuu sanastosta`);
});
test('jokainen koodin kirjaama tapahtuma on sanastossa', () => {
  for (const f of fs.readdirSync(new URL('../src', import.meta.url)).filter(f => f.endsWith('.js'))) for (const n of all(read('src/' + f), /\bnote\('(\w+)'/g)) assert.ok(n in TAPAHTUMAT, `${f}: ${n}`);
});
test('sanastosta poikkeava hylätään tai merkitään', () => {
  assert.deepEqual(tarkista('juna', {}), { data: null, hylatyt: ['tapahtuma'] });
  assert.equal(tarkista('__proto__', {}).data, null);
  assert.equal(tarkista('seuranta', { juna: '27', tapa: 'valinta' }).data, null); // kesto puuttuu
  assert.deepEqual(tarkista('painallus', { kohde: 'torvi', arvo: 'ehkä', ip: '1.2.3.4' }), { data: { kohde: 'torvi' }, hylatyt: ['arvo', 'ip'] });
  const out = rows({ v: 1, ev: [{ e: 'painallus', kohde: 'torvi', ip: '1.2.3.4' }, { e: 'muu' }] });
  assert.deepEqual(out.map(r => [r.name, r.data]), [['painallus', { kohde: 'torvi' }], ['hylatty', { tapahtuma: 'painallus', kentat: 'ip' }], ['hylatty', { tapahtuma: 'tuntematon', kentat: 'tapahtuma' }]]);
});
test('sää vastaa sanastoa', () => {
  for (const cloud of [0, .5, 1]) for (const [rain, snow] of [[0, 0], [1, 0], [0, 1], [1, 1]]) assert.deepEqual(tarkista('seuranta', { juna: '1', sekunnit: 5, tapa: 'selaus', ...weatherFields({ known: true, cloud, rain, snow, temp: -3.4 }) }).hylatyt, []);
});
test('käynnin lähde', () => {
  const s = (a, b, c) => { const x = source(a, b, c); return [x.lahde, x.kanava]; };
  assert.deepEqual(s('?utm_source=Jako', 'https://google.com/', ''), ['jako', 'jako']);
  assert.deepEqual(s('', 'https://www.google.fi/search', ''), ['google', 'haku']);
  assert.deepEqual(s('', 'https://l.facebook.com/', ''), ['facebook', 'some']);
  assert.deepEqual(s('', '', 'Mozilla/5.0 Instagram 300'), ['instagram', 'some']);
  assert.deepEqual(s('?utm_source=uutiskirje&utm_medium=sahkoposti', '', ''), ['uutiskirje', 'sahkoposti']);
  assert.deepEqual(s('', 'https://raidelintu.com/juna/ic27/', ''), ['suora', 'suora']);
});
test('painikkeen kohteessa ei ole junaa eikä asemaa', () => {
  assert.deepEqual(control(el({ t: '2026-12-31/27' })), { kohde: 'juna_listasta' });
  assert.deepEqual(control(el({ s: 'TPE' })), { kohde: 'asema_listasta' });
  assert.deepEqual(control(el({ v: 'yo' }, { parentElement: { dataset: { k: 'light' } } })), { kohde: 'valo', arvo: 'yo' });
});
test('Suomen päivä ja tunti', () => assert.deepEqual(when(Date.parse('2026-12-31T22:30:00Z')), ['2027-01-01', 0]));
test('vain oma sivu saa kirjoittaa', async () => {
  const saved = [], env = { DB: { prepare: () => ({ bind: (...v) => v }), batch: async r => saved.push(...r) } };
  const post = (origin, body) => worker.fetch(new Request('https://data.raidelintu.com/t', { method: 'POST', headers: { origin }, body }), env);
  assert.equal((await post('https://muu.example', '{"ev":[]}')).status, 404);
  assert.equal((await post('https://raidelintu.com', 'x')).status, 400);
  assert.equal((await post('https://raidelintu.com', '{"ev":[{"e":"asema_avattu"}]}')).status, 204);
  assert.equal(saved.length, 1);
});
test('tapahtuman aika tulee iästä, ja vienti säilyttää sen', async () => {
  const saved = [], env = { DB: { prepare: () => ({ bind: (...v) => v }), batch: async r => saved.push(...r) } };
  await worker.fetch(new Request('https://data.raidelintu.com/t', { method: 'POST', headers: { origin: 'https://raidelintu.com' }, body: '{"ev":[{"e":"asema_avattu","ika":60},{"e":"asema_avattu"}]}' }), env);
  assert.ok(Math.abs(Date.parse(saved[1][0]) - Date.parse(saved[0][0]) - 60e3) <= 1000); assert.match(saved[0][0], /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  const out = csv([{ id: 1, aika: saved[0][0], paiva: 'p', tunti: 1, nimi: 'kaynti', laite: 'puhelin', sanasto: 1, tiedot: '{"lahde":"-1+1","lampo":-3}' }]).split('\n')[1];
  assert.ok(out.includes(saved[0][0]) && out.includes("'-1+1") && out.includes(',-3'));
});
test('peukkukysymykset vastaavat sanastoa ja tauko päättyy', () => {
  for (const kysymys of Object.keys(QUESTIONS)) assert.deepEqual(tarkista('peukku', { kysymys, vastaus: 'ei', sekunnit: 45, ohjaamo_sekunnit: 0, katko_sekunnit: 0, sujuvuus: undefined }).hylatyt, []);
  assert.equal(tarkista('peukku', { kysymys: 'loytyi' }).data, null);
  assert.equal(paused(null, 1000), false); assert.equal(paused('2000', 1000), true); assert.equal(paused('500', 1000), false);
});
