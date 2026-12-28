// Junan tunnistus koskettamalla: mikä ruudulle piirretyistä junista on sormen alla. Vain laskentaa.
import { clamp } from './geo.js';

export const REACH = 26; // px; näin läheltä kosketus osuu junaan, joten kapeakin juna on yli 44 pikselin kohde
const MIN_SIZE = 12; // px; tätä pienempi juna on niin kaukana, ettei sitä voi tarkoittaa

/** Lähin kohta murtoviivalla. line = [[x, y, puolileveys px, matka keulasta m]…]; palauttaa etäisyyden junan kyljestä ja matkan keulasta. */
export function nearestOn(line, x, y) {
  let best = null;
  for (let i = 0; i < line.length; i++) {
    const a = line[i], b = line[i + 1] || a, dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, k = l ? clamp(((x - a[0]) * dx + (y - a[1]) * dy) / l, 0, 1) : 0;
    const half = a[2] + (b[2] - a[2]) * k, d = Math.max(0, Math.hypot(a[0] + dx * k - x, a[1] + dy * k - y) - half);
    if (!best || d < best.d || (d === best.d && half > best.half)) best = { d, half, back: a[3] + (b[3] - a[3]) * k };
  }
  return best;
}
/** Kosketettu juna tai null. trains = [{ line, … }]. Lähin voittaa; jos sormen alla on kaksi, se, joka on lähempänä kameraa eli isompi. */
export function pickTrain(trains, x, y, reach = REACH) {
  let best = null;
  for (const t of trains) {
    if (t.line.length < 2) continue; const xs = t.line.map(p => p[0]), ys = t.line.map(p => p[1]);
    if (Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) + 2 * Math.max(...t.line.map(p => p[2])) < MIN_SIZE) continue;
    const n = nearestOn(t.line, x, y); if (n.d > reach) continue;
    if (!best || n.d < best.d || (n.d === best.d && n.half > best.half)) best = { ...t, ...n };
  }
  return best;
}
/** Lapun paikka: kohteen yläpuolella, tai alla, jos ylhäällä ei ole tilaa. Pysyy ruudulla. tip = kärjen paikka lapun reunalla, null = kohde ei ole lapun vieressä. */
export function placeTag([x, y], [w, h], { left, right, top, bottom }, gap = 16) {
  const under = y - gap - h < top && y + gap + h <= bottom, wantY = under ? y + gap : y - gap - h;
  const px = clamp(x - w / 2, left, Math.max(left, right - w)), py = clamp(wantY, top, Math.max(top, bottom - h)), t = x - px;
  return { x: px, y: py, under, tip: Math.abs(py - wantY) < 1 && t > 16 && t < w - 16 ? t : null };
}
