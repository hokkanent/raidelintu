// Pohjakartta OpenFreeMapista omien hakujen kautta, jotta aikaraja ja uudelleenyritys koskevat myös sitä.
// Muidenkin lähteiden epäonnistuneet ruudut haetaan uudelleen täältä.
import { request, until, pause } from './net.js';
import { OMT_ZOOM } from './overview.js';
import { openBuildings } from './underpass.js';
const HOST = 'https://tiles.openfreemap.org/';
export const TILES = 'pohja://';
const gate = { low: false, hold: false }, queue = new Set(); let template = '';
/** Mitä ruutuja saa hakea. low = karkeat, laajat ruudut (raskaita; kyydissä niitä pyydettäisiin vain taivaanrantaan),
 *  hold = kamera-ajo menossa: matkan varrelta ei haeta mitään, koska ruudut ehtisivät poistua näkymästä ennen kuin ne saadaan. */
export function setGate(low, hold) { if (gate.low === low && gate.hold === hold) return; gate.low = low; gate.hold = hold; for (const f of [...queue]) f(); }
/** Odota, kunnes ruudun saa hakea. Näkymästä poistunut ruutu jää kokonaan hakematta. */
export function allowed(signal, low = false) {
  return new Promise((ok, no) => {
    const done = () => { queue.delete(test); signal?.removeEventListener('abort', test); };
    const test = () => { if (signal?.aborted) { done(); no(signal.reason); } else if (!gate.hold && (gate.low || !low)) { done(); ok(); } };
    queue.add(test); signal?.addEventListener('abort', test); test();
  });
}
let setGraph; const graph = new Promise(ok => { setGraph = ok; });
/** Rataverkko on ladattu: radan päällä oleviin rakennuksiin voidaan tehdä aukot (underpass.js). */
export { setGraph as openAlong };
async function opened(path, data) {
  const [, z, x, y] = path.match(/\/(\d+)\/(\d+)\/(\d+)\.pbf/)?.map(Number) || []; if (z !== 14) return data;
  const g = await graph; try { return openBuildings(g, z, x, y, data); } catch (e) { console.warn(e); return data; }
}
const warm = new Map(), read = async r => ({ data: await r.arrayBuffer(), cacheControl: r.headers.get('cache-control'), expires: r.headers.get('expires') });
const load = async (path, signal) => { const t = await request(HOST + path, { signal, read }); return { ...t, data: await opened(path, t.data) }; };
/** Määränpään ruudut haetaan jo lennon aikana. points = [lon, lat] */
export function prefetchBase(points) {
  if (!template) return; const n = 2 ** 14;
  for (const [lon, lat] of points) {
    const path = template.replace('{z}', 14).replace('{x}', Math.floor((lon + 180) / 360 * n)).replace('{y}', Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n)); if (warm.has(path)) continue;
    const p = load(path); p.catch(() => warm.delete(path)); warm.set(path, p); if (warm.size > 8) warm.delete(warm.keys().next().value);
  }
}
/** MapLibren protokolla pohja://polku */
export async function baseProtocol({ url, type }, abort) {
  const path = url.slice(TILES.length), signal = abort?.signal;
  if (type === 'json') { // kartan tiedot: ilman niitä pohjakarttaa ei ole, joten niitä yritetään, kunnes ne saadaan
    const data = await until(() => { signal?.throwIfAborted(); return request(HOST + path, { timeout: 10000 }); });
    template = data.tiles[0].replace(HOST, ''); return { data: { ...data, minzoom: OMT_ZOOM, tiles: data.tiles.map(t => t.replace(HOST, TILES)) } };
  }
  const z = path.match(/\/(\d+)\/\d+\/\d+\.pbf/)?.[1]; if (z) await allowed(signal, z < 9);
  const got = warm.get(path); if (got) { warm.delete(path); try { return await got; } catch { /* haetaan uudelleen */ } }
  return load(path, signal);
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
