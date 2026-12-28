import test from 'node:test'; import assert from 'node:assert';
import { request, until, pause, wake } from '../src/net.js';
const reply = (fn, run) => async () => { const old = globalThis.fetch, warn = console.warn; globalThis.fetch = fn; console.warn = () => {}; try { await run(); } finally { globalThis.fetch = old; console.warn = warn; } };
const hang = (url, { signal }) => new Promise((ok, no) => signal.addEventListener('abort', () => no(signal.reason)));
test('jumiin jäänyt haku katkeaa aikarajaan', reply(hang, () => assert.rejects(request('https://a.fi/', { timeout: 30 }), { name: 'TimeoutError' })));
test('aikaraja koskee myös sisällön lukemista', reply(async (url, o) => ({ ok: true, json: () => hang(url, o) }), () => assert.rejects(request('https://a.fi/', { timeout: 30 }), { name: 'TimeoutError' })));
test('palvelimen virhe kerrotaan', reply(async () => ({ ok: false, status: 503 }), () => assert.rejects(request('https://a.fi/x'), { status: 503 })));
test('ulkopuolinen peruutus katkaisee haun', reply(hang, async () => { const c = new AbortController(), r = request('https://a.fi/', { signal: c.signal }); c.abort(); await assert.rejects(r, { name: 'AbortError' }); }));
test('until yrittää, kunnes onnistuu', async () => {
  const warn = console.warn; console.warn = () => {}; let n = 0, errors = 0;
  assert.equal(await until(async () => { if (++n < 3) throw new Error('ei vielä'); return 'ok'; }, { first: 5, onError: () => errors++ }), 'ok'); assert.equal(errors, 2); console.warn = warn;
});
test('herääminen lopettaa odotuksen heti', async () => { const t = Date.now(), p = pause(5000); wake(); await p; assert.ok(Date.now() - t < 100); });
