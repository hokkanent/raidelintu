// Haut, jotka eivät jää jumiin: jokaisella on aikaraja, ja epäonnistunut haku yritetään itse uudelleen.
// Kun puhelin herää tai verkko palaa, kaikki yrittävät heti, joten sivua ei tarvitse ladata uudelleen.
const active = new Set(), waiting = new Set();
const SLOW = 3000; // ms; tätä vanhempi haku on todennäköisesti kuollut, kun puhelin herää

/** Hae ja lue vastaus. read(r) lukee sisällön, ja aikaraja koskee myös lukemista. signal peruu haun ulkopuolelta. */
export async function request(url, { read = r => r.json(), timeout = 15000, signal, ...opt } = {}) {
  const c = new AbortController(), job = { c, at: Date.now() }, stop = () => c.abort(signal.reason); active.add(job);
  const timer = setTimeout(() => c.abort(new DOMException('Palvelin ei vastannut ajoissa', 'TimeoutError')), timeout);
  if (signal?.aborted) stop(); else signal?.addEventListener('abort', stop, { once: true });
  try {
    const r = await fetch(url, { ...opt, signal: c.signal });
    if (!r.ok) throw Object.assign(new Error(`${new URL(url, globalThis.location?.href).host} ${r.status}`), { status: r.status });
    return await read(r);
  } finally { clearTimeout(timer); active.delete(job); signal?.removeEventListener('abort', stop); }
}
/** Odota ms tai kunnes puhelin herää tai verkko palaa. */
export const pause = ms => new Promise(ok => {
  const w = () => { clearTimeout(t); waiting.delete(w); ok(); }, t = setTimeout(w, ms); waiting.add(w);
});
/** Yritä, kunnes onnistuu. Väli kasvaa sekunnista viiteentoista. */
export async function until(fn, { onError, first = 1000, most = 15000 } = {}) {
  for (let wait = first; ; wait = Math.min(wait * 2, most)) {
    try { return await fn(); } catch (e) { console.warn(e); onError?.(e); await pause(wait); }
  }
}
/** Toista ms:n välein, kun sivu on näkyvissä. Virhe ei katkaise toistoa. */
export async function every(fn, ms, onError) {
  for (;;) { if (!globalThis.document?.hidden) try { await fn(); } catch (e) { console.warn(e); onError?.(e); } await pause(ms); }
}
/** Kaikki yrittävät heti uudelleen, ja uneen jääneet haut perutaan. */
export function wake() {
  const now = Date.now(); for (const j of active) if (now - j.at > SLOW) j.c.abort(new DOMException('Yhteys avataan uudelleen', 'TimeoutError'));
  for (const w of [...waiting]) w();
}
export function wakeOnReturn() {
  document.addEventListener('visibilitychange', () => document.hidden || wake());
  addEventListener('online', wake); addEventListener('pageshow', e => e.persisted && wake());
}
