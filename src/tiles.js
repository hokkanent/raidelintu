// Pohjakartta OpenFreeMapista omien hakujen kautta, jotta aikaraja ja uudelleenyritys koskevat myös sitä.
// Muidenkin lähteiden epäonnistuneet ruudut haetaan uudelleen täältä.
import { request, until, pause } from './net.js';
const HOST = 'https://tiles.openfreemap.org/';
export const TILES = 'pohja://';
let showCountry; const country = new Promise(ok => { showCountry = ok; });
/** Avatessa näkyvät vain rataverkko ja junat: koko maan pohjakartta (noin 0,5 Mt) haetaan vasta, kun sitä katsotaan. */
export { showCountry };
/** MapLibren protokolla pohja://polku */
export async function baseProtocol({ url, type }, abort) {
  const path = url.slice(TILES.length), signal = abort?.signal;
  if (type === 'json') { // kartan tiedot: ilman niitä pohjakarttaa ei ole, joten niitä yritetään, kunnes ne saadaan
    const data = await until(() => { signal?.throwIfAborted(); return request(HOST + path, { timeout: 10000 }); });
    return { data: { ...data, tiles: data.tiles.map(t => t.replace(HOST, TILES)) } };
  }
  if (+path.match(/\/(\d+)\/\d+\/\d+\.pbf/)?.[1] < 9) { await Promise.race([country, new Promise(ok => signal?.addEventListener('abort', ok, { once: true }))]); signal?.throwIfAborted(); }
  return request(HOST + path, { signal, read: async r => ({ data: await r.arrayBuffer(), cacheControl: r.headers.get('cache-control'), expires: r.headers.get('expires') }) });
}
/** Epäonnistunut ruutu haetaan uudelleen, kunnes se onnistuu tai poistuu näkymästä. */
export function retryTiles(map) {
  const bad = new Map(); let running = false; // lähde -> ruudut
  const run = async () => {
    running = true;
    for (let wait = 3000; bad.size; wait = Math.min(wait * 2, 30000)) {
      await pause(wait); const now = [...bad]; bad.clear();
      for (const [id, t] of now) if (map.getSource(id)) map.refreshTiles(id, [...t.values()]);
      await pause(1500);
    }
    running = false;
  };
  map.on('error', e => {
    console.warn(e.error || e); const c = e.tile?.tileID?.canonical; if (!c || !e.sourceId) return;
    if (!bad.has(e.sourceId)) bad.set(e.sourceId, new Map()); bad.get(e.sourceId).set(`${c.z}/${c.x}/${c.y}`, { z: c.z, x: c.x, y: c.y }); if (!running) run();
  });
}
