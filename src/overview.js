// Koko maan kuva omasta kevyestä tiedostosta (scripts/build-overview.mjs): vedet, rajat ja kaupungit.
// Tarkka pohjakartta haetaan vasta lähempää (OMT_ZOOM), joten lento Suomen yltä junan luo ei kasvata latausta.
export const WORLD = 65536, OMT_ZOOM = 7;
const lonLat = (x, y) => [x / WORLD * 360 - 180, Math.atan(Math.sinh((1 - 2 * y / WORLD) * Math.PI)) * 180 / Math.PI];
export function unpack(a) { let x = 0, y = 0; const out = []; for (let i = 0; i < a.length; i += 2) out.push(lonLat(x += a[i], y += a[i + 1])); return out; }
export function decodeOverview({ water, border, city }) {
  const f = (kind, geometry, properties = {}) => ({ type: 'Feature', properties: { kind, ...properties }, geometry }), ring = r => { const p = unpack(r); return [...p, p[0]]; };
  return { type: 'FeatureCollection', features: [
    ...water.map(r => f('vesi', { type: 'Polygon', coordinates: r.map(ring) })), ...border.map(l => f('raja', { type: 'LineString', coordinates: unpack(l) })),
    ...city.map(([name, lon, lat]) => f('kaupunki', { type: 'Point', coordinates: [lon, lat] }, { name })),
  ] };
}
