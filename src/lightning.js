// Ukkonen Ilmatieteen laitoksen salamahavainnoista (CC BY 4.0). Koko Suomi haetaan kerralla, joten palvelu ei näe,
// mitä aluetta katsotaan. Lähellä lyöneet salamat jyrähtävät samassa rytmissä kuin ne lyövät, noin viiden minuutin viiveellä.
import { dist } from './geo.js';
import { request } from './net.js';
const API = 'https://opendata.fmi.fi/wfs?service=WFS&version=2.0.0&request=getFeature&storedquery_id=fmi::observations::lightning::multipointcoverage&parameters=peak_current&bbox=19,59,32,71';
export const SPAN = 3e5, REACH = 25e3, GAP = 12e3; // ms, m, ms

const utc = t => new Date(t).toISOString().slice(0, 19) + 'Z';
/** Salamat [{ lat, lon, t }]. Kun yhtään ei ole, vastauksessa ei ole paikkaluetteloa. */
export function parseLightning(xml) {
  const pos = (xml.match(/<(?:\w+:)?positions[^>]*>([^<]*)</) || [])[1]?.trim().split(/\s+/).map(Number) || [], out = [];
  for (let i = 0; i + 2 < pos.length; i += 3) out.push({ lat: pos[i], lon: pos[i + 1], t: pos[i + 2] * 1000 });
  return out;
}
export const fetchLightning = async (now = Date.now()) => parseLightning(await request(`${API}&starttime=${utc(now - SPAN)}&endtime=${utc(now)}`, { timeout: 20000, read: r => r.text() }));
/** Milloin ja kuinka kaukaa jyrähtää: [{ in: ms, km }]. Enintään yksi jyrähdys 12 sekunnissa. */
export function claps(strikes, lon, lat, now) {
  const out = [];
  for (const s of [...strikes].sort((a, b) => a.t - b.t)) {
    const d = dist(lon, lat, s.lon, s.lat), at = s.t - (now - SPAN) + d / .34; if (d > REACH || at < 0 || (out.length && at - out.at(-1).in < GAP)) continue;
    out.push({ in: at, km: d / 1000 });
  }
  return out;
}
