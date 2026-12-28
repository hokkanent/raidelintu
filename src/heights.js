// Maaston korkeusruudut. Muisti on yhteinen maastolle ja rinnevarjoille, ja kyydissä seuraavat ruudut haetaan ennakkoon,
// jottei maa hypähdä karkeasta korkeudesta tarkkaan junan edessä. Maasto pehmennetään ja ratapohja tasoitetaan ruutuihin ennen käyttöä (profile.js).
import { request, until } from './net.js';
import { allowed } from './tiles.js';
import { canInflate, decodePng, inflate } from './png.js';
import { decodeProfile, levelTile, softenTile } from './profile.js';
const URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/', MAX = 40; // ruutua muistissa
export const DEM_ZOOM = 12;
const LEVEL_ZOOM = 10; // tätä kauempaa ratapohja ei erotu
const tiles = new Map(); // z/x/y -> lupaus
let setGraph; const graph = new Promise(ok => { setGraph = ok; });
/** Rataverkko on ladattu: ruudut voidaan tasoittaa. */
export { setGraph as levelAlong };
let track = null;
/** Profiili haetaan vasta, kun maastoa tarvitaan. Ruudut odottavat sitä, jottei rata hypähdä paikalleen jälkikäteen. */
const profile = () => (track ||= Promise.all([graph, until(() => request(import.meta.env.BASE_URL + 'data/profile.bin', { timeout: 20000, read: r => r.arrayBuffer() })).then(b => inflate(b, 'deflate-raw')).then(decodeProfile)]));
async function load(k) {
  const [z, x, y] = k.split('/').map(Number), level = canInflate && z >= LEVEL_ZOOM, line = level ? profile() : null;
  const file = await request(`${URL}${k}.png`, { timeout: 20000, read: r => r.arrayBuffer() }); if (!level) return file;
  const [g, p] = await line, { size, data } = await decodePng(file); softenTile(data, size); levelTile(g, p, z, x, y, data, size); return new ImageData(data, size, size);
}
function tile(k) {
  let p = tiles.get(k); if (p) { tiles.delete(k); tiles.set(k, p); return p; }
  p = load(k);
  p.catch(() => tiles.delete(k)); tiles.set(k, p);
  if (tiles.size > MAX) tiles.delete(tiles.keys().next().value);
  return p;
}
/** MapLibren protokolla maasto://z/x/y. Kartta ottaa tuloksen omakseen, joten se saa aina kopion. */
export const heightProtocol = async ({ url }, abort) => { const k = url.slice(9); if (!tiles.has(k)) await allowed(abort?.signal); const t = await tile(k); return { data: t instanceof ArrayBuffer ? t.slice(0) : await createImageBitmap(t, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }) }; };
/** Hae pisteiden korkeusruudut valmiiksi. */
export function prefetchHeights(points) {
  const n = 2 ** DEM_ZOOM;
  for (const [lon, lat] of points) tile(`${DEM_ZOOM}/${Math.floor((lon + 180) / 360 * n)}/${Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n)}`).catch(() => {});
}
