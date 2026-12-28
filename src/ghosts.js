// Haamujunat: perille tullut juna lakkaa lähettämästä sijaintia, mutta sen viimeinen paikka jää kartalle. Kun tuoreen sijainnin juna on samassa kohdassa rataa, vanha on jo poistunut tai vaihtanut numeroa.
import { M_LAT, mLon } from './geo.js';

export const STALE = 25e3; // ms, tätä vanhempi sijainti väistää
const VAGUE = .5, FRESHER = 20e3, STEP = 12, SIDE = 1.8; // m, raiteesta sivussa olevan paikan epävarmuus; ms; m, junan mittaus; m, saman raiteen raja (raideväli on vähintään noin 4 m)

const body = t => { const r = []; for (let d = STEP / 2; d < t.length; d += STEP) { const p = t.motion.at(t.motion.disp - d); if (p) r.push(p); } return r; };
/** Montako metriä junat a ja b ovat sisäkkäin samalla raiteella? */
export function overlap(a, b, A = body(a), B = body(b)) {
  let n = 0;
  for (const p of A) {
    const k = mLon(p[1]), r = p[2] * Math.PI / 180, sin = Math.sin(r), cos = Math.cos(r);
    if (B.some(q => { const x = (q[0] - p[0]) * k, y = (q[1] - p[1]) * M_LAT; return Math.abs(x * sin + y * cos) <= STEP / 2 && Math.abs(x * cos - y * sin) < SIDE; })) n++;
  }
  return n * STEP;
}
/**
 * Merkitse piilotettavat junat: t.gone = sijainti, jonka jälkeen juna on väistynyt (palaa uudella sijainnilla), t.under = piilossa toistaiseksi:
 * katsottavan junan kohdalla, tai lähtöä odottava juna, jonka paikka on niin epätarkka, että se osuu toisen junan raiteelle.
 * @param trains [{ seen, length, motion, p }]  @param keep juna, jota käyttäjä katsoo ja jota ei piiloteta
 */
export function hideGhosts(trains, now, keep = null) {
  if (keep) keep.gone = null;
  for (const t of trains) t.under = false;
  const list = trains.filter(t => t.length && t.p && t.motion.disp !== null && t.gone !== t.seen), bodies = new Map(), of = t => { let b = bodies.get(t); if (!b) bodies.set(t, b = body(t)); return b; };
  for (const old of list) {
    const stale = now - old.seen >= STALE, vague = !stale && old.speed < 4 && old.motion.fixes.at(-1)?.d > VAGUE; if (!stale && !vague) continue;
    for (const t of list) {
      if (t === old || t.gone === t.seen || (stale ? t.seen - old.seen < FRESHER : t.motion.fixes.at(-1)?.d > old.motion.fixes.at(-1).d)) continue;
      const reach = t.length + old.length; if (Math.abs(t.p[1] - old.p[1]) * M_LAT > reach || Math.abs(t.p[0] - old.p[0]) * mLon(t.p[1]) > reach) continue;
      if (overlap(old, t, of(old), of(t)) < STEP * 2) continue;
      if (old === keep) t.under = true; else if (stale) { old.gone = old.seen; break; } else { old.under = true; break; }
    }
  }
}
export const hidden = t => t.under === true || t.gone === t.seen;
