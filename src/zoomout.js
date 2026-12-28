// Ulkoa-näkymän loitonnus junan vierestä koko Suomen karttaan. Kamera nousee portaatta: ensin maisema avartuu,
// sitten katse kääntyy alaspäin ja pohjoinen ylös, ja lopuksi junan alta paljastuu koko maa.
// Vain laskentaa: d = kameran etäisyys junasta metreinä, paikat Mercatorin yksikköinä (0–1).
import { angleDiff, clamp, lerp } from './geo.js';

const C = 40075016.7, D = Math.PI / 180, TILE = 512;
export const NEAR_MIN = 18;
/** Tätä kauempana juna ei enää erotu: tilalle tulevat kartan nimilaput, ja vetäminen siirtää karttaa. */
export const FAR = 3500;
const FINLAND = [19.4, 59.65, 31.7, 70.15];

export const merc = (lon, lat) => [(lon + 180) / 360, (1 - Math.asinh(Math.tan(lat * D)) / Math.PI) / 2];
export const unmerc = ([x, y]) => [x * 360 - 180, Math.atan(Math.sinh((1 - 2 * y) * Math.PI)) / D];
/** 0–1 etäisyyksien a ja b välillä; portaaton, kun etäisyys muuttuu suhteessa itseensä. */
export function ramp(d, a, b) { const t = clamp(Math.log(d / a) / Math.log(b / a), 0, 1); return t * t * (3 - 2 * t); }

/** px = kameran etäisyys kartan keskipisteestä pikseleinä (cameraToCenterDistance). */
export const zoomOf = (d, lat, px) => Math.log2(px * C * Math.cos(lat * D) / (TILE * d));
export const distOf = (zoom, lat, px) => px * C * Math.cos(lat * D) / (TILE * 2 ** zoom);

/** Koko Suomi ruudulla: keskipiste ja etäisyys. pad = käyttöliittymän peittämät reunat pikseleinä. */
export function wholeCountry(w, h, pad, px) {
  const [x0, y1] = merc(FINLAND[0], FINLAND[1]), [x1, y0] = merc(FINLAND[2], FINLAND[3]);
  const world = Math.min((w - pad.left - pad.right) / (x1 - x0), (h - pad.top - pad.bottom) / (y1 - y0));
  const at = [(x0 + x1) / 2 + (pad.right - pad.left) / 2 / world, (y0 + y1) / 2 + (pad.bottom - pad.top) / 2 / world];
  return { at, d: distOf(Math.log2(world / TILE), unmerc(at)[1], px) };
}

/** Kamera kaukaa: keskipiste, suunta ja kallistus. yaw = suunta junan vieressä, jatkuva yli 360 asteen; pan = käyttäjän siirtämä matka. */
export function farView(d, train, full, yaw, pitch, pan) {
  const k = ramp(d, 2000, 60e3), near = ramp(d, FAR / 2, FAR), u = ramp(d, full.d / 40, full.d) * d / full.d; // u ≤ d/full.d, joten juna pysyy aina ruudulla
  return { at: [0, 1].map(i => lerp(train[i], full.at[i], u) + pan[i] * near), bearing: yaw * (1 - k), pitch: pitch * (1 - k) };
}
/** Siirron rajat: keskipiste pysyy Suomessa. */
export function clampPan(pan, train) {
  const [x0, y1] = merc(FINLAND[0], FINLAND[1]), [x1, y0] = merc(FINLAND[2], FINLAND[3]);
  return [clamp(pan[0], x0 - train[0], x1 - train[0]), clamp(pan[1], y0 - train[1], y1 - train[1])];
}
/** Suunta lähimpänä edellistä, jottei kamera pyörähdä ympäri, kun kulma ylittää 180 astetta. */
export const unwrap = (last, yaw) => (last === null ? angleDiff(0, yaw) : last + angleDiff(((last % 360) + 360) % 360, yaw));
/** Kaukana sama ele vie pidemmälle, jotta koko maahan pääsee muutamalla nipistyksellä. */
export const reachBy = (d, f, max) => clamp(d * f ** (1 + ramp(d, 300, 5000)), NEAR_MIN, max);

/** Kamera-ajo etäisyydestä toiseen. hold = ms, jonka kuva viipyy alussa. */
export function flight(from, to, ms, hold = 0) {
  return t => { const k = clamp((t - hold) / ms, 0, 1), e = k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2; return { d: Math.exp(lerp(Math.log(from), Math.log(to), e)), done: k === 1 }; };
}
/** Kaarros junan ympäri kamera-ajon lopuksi: 1 = kaarros alussa, 0 = perillä. */
export const swing = (t, from, to) => (1 - clamp((t - from) / (to - from), 0, 1)) ** 3;
