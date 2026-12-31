// Uudenvuoden ilotulitus kaupunkien yllä, joka vuosi 31.12. klo 18 – 1.1. klo 2 Suomen aikaa.
// Raketit ovat oikeissa paikoissa ja oikeilla korkeuksilla, mutta ne piirretään omalle kankaalleen:
// karttaa ei tarvitse piirtää uudelleen niiden takia, joten junien liike ei hidastu.
import { dist, clamp } from './geo.js';
import { CITIES } from './cities.js';

const HOUR = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Helsinki', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
/** Onko Suomessa uudenvuodenyö. Laitteen aikavyöhykkeellä ei ole väliä. */
const parts = date => Object.fromEntries(HOUR.formatToParts(date).map(q => [q.type, +q.value]));
export function newYear(date = new Date()) {
  const p = parts(date);
  return (p.month === 12 && p.day === 31 && p.hour >= 18) || (p.month === 1 && p.day === 1 && p.hour < 2);
}
/** Kuinka vilkasta on: 1 alkuillasta, kiihtyy viimeisen puolen tunnin aikana ja rauhoittuu keskiyön jälkeen. */
export function fever(date = new Date()) {
  const p = parts(date), m = p.hour >= 18 ? p.hour * 60 + p.minute - 1440 : p.hour * 60 + p.minute; // minuutteja keskiyöstä
  return 1 + 3 * clamp(m < 0 ? (m + 30) / 30 : (20 - m) / 20, 0, 1);
}
const COLORS = ['#ff5a4a', '#ffc14d', '#6dff8a', '#6fb8ff', '#d58cff', '#fff3d6'];
const G = 9.81, RISE = 1.9, BURN = 2.2; // s: nousu ja kukinnon kesto
const MAX = 14; // näin monta rakettia on yhtä aikaa ilmassa enintään
const rnd = (a, b) => a + Math.random() * (b - a), any = a => a[Math.random() * a.length | 0];

/** Laukaisupaikka kaupungissa 100–200 metrin päässä radasta. Jos kaupungissa ei ole rataa, lähellä keskustaa. */
export function site([lon, lat], graph) {
  const k = 111195 * Math.cos(lat * Math.PI / 180), around = (x, y, r) => { const a = rnd(0, 7); return [x + Math.cos(a) * r / k, y + Math.sin(a) * r / 111195]; };
  for (let i = 0; graph && i < 24; i++) { // satunnainen rataosuus keskustan läheltä ja siitä sivuun
    const near = graph.nearest(...around(lon, lat, rnd(0, 1200)), 400); if (!near.length) continue;
    const e = graph.edges[any(near).e], p = graph.at(e, rnd(0, e.len)); if (dist(p[0], p[1], lon, lat) > 2500) continue;
    const q = around(p[0], p[1], rnd(110, 200)); if (!graph.nearest(q[0], q[1], 100).length) return q;
  }
  return around(lon, lat, rnd(250, 900));
}
/** Yksi raketti. big = keskiyön iso pyrske. */
export function rocket([lon, lat], now, big = false) {
  const kind = any(['pallo', 'pallo', 'pallo', 'rengas', 'paju']), color = any(COLORS);
  const n = kind === 'rengas' ? 48 : 64, size = big ? rnd(50, 70) : rnd(22, 40), turn = rnd(0, 7), stars = [];
  for (let i = 0; i < n; i++) { // suunnat tasaisesti pallon pinnalle tai renkaalle
    const t = i * 2.399963, z = kind === 'rengas' ? 0 : 1 - (i + .5) * 2 / n, q = Math.sqrt(1 - z * z), v = size * (kind === 'rengas' ? 1 : rnd(.75, 1.05));
    const c = Math.cos(i / n * 2 * Math.PI) * v, s = Math.sin(i / n * 2 * Math.PI) * v; // rengas on kallellaan, jotta se näkyy sekä sivulta että ylhäältä
    stars.push(kind === 'rengas' ? [c * Math.cos(turn) - s * .65 * Math.sin(turn), c * Math.sin(turn) + s * .65 * Math.cos(turn), s * .76] : [Math.cos(t) * q * v, Math.sin(t) * q * v, z * v]);
  }
  return { lon, lat, top: big ? rnd(100, 150) : rnd(55, 120), born: now, color, kind, stars };
}

/**
 * @param app      { map, scene, state }
 * @param trains   palauttaa junien keskiviivat ruudulla [[x, y, leveys], …], joiden päälle ei piirretä
 */
export function createFireworks({ map, scene, state }, trains, force = false) {
  const canvas = document.querySelector('#fireworks'), cx = canvas.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)');
  let on = false, live = [], next = 0, raf = 0, drawn = 0;
  const M = 111195;

  const view = () => [innerWidth, innerHeight];
  function onScreen(lon, lat, z) { const q = scene.project(lon, lat, z, ...view()); return q && q[0] > 0 && q[0] < innerWidth && q[1] > 30 && q[1] < innerHeight * .8; }
  /**
   * Uusi raketti johonkin, missä se näkyy. Koko maan kuvassa mikä tahansa ruudulla näkyvä kaupunki.
   * Läheltä katsottaessa kaupunkialueella (enintään 7 km keskustasta) raketit nousevat radan vierestä katsottavan paikan läheltä.
   */
  function launch(now, far) {
    const c = state.ride?.p || map.getCenter().toArray(), close = far ? CITIES : CITIES.filter(q => dist(q[0], q[1], c[0], c[1]) < 25e3); if (!close.length) return;
    const urban = !far && close.some(q => dist(q[0], q[1], c[0], c[1]) < 7e3), cities = far ? close.filter(q => onScreen(q[0], q[1], 80)) : close;
    if (!cities.length) return; const big = fever() > 3 && Math.random() < .3;
    for (let i = 0; i < 10; i++) {
      const r = rocket(site(urban && i < 8 ? c : any(cities), state.graph), still.matches ? now - RISE * 1000 : now, big); r.ground = far ? 0 : scene.ground(r.lon, r.lat);
      if (onScreen(r.lon, r.lat, r.ground + r.top)) return void live.push(r);
    }
  }
  /** Piste r:n paikasta: itään x, pohjoiseen y, ylös z metreinä, suurennos k. */
  const at = (r, x, y, z, k) => scene.project(r.lon + x * k / (M * Math.cos(r.lat * Math.PI / 180)), r.lat + y * k / M, r.ground + r.top + z * k, innerWidth, innerHeight);
  function dot(q, size, alpha) { if (!q) return; cx.globalAlpha = alpha; cx.beginPath(); cx.arc(q[0], q[1], size, 0, 7); cx.fill(); }
  function draw(r, t) {
    // Koko maan kuvassa raketti olisi alle pikselin, joten se suurennetaan pieneksi kipinäksi.
    const a = scene.project(r.lon, r.lat, r.ground + r.top, innerWidth, innerHeight), b = at(r, 30, 0, 0, 1), c = at(r, 0, 30, 0, 1); if (!a || !b || !c) return;
    const px = Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - a[0], c[1] - a[1])), k = Math.max(1, (map.getZoom() < 11 ? 9 : 2) / px);
    const thick = clamp(px * k / 18, 1.2, 3.4);
    if (t < RISE) { // nousu: kipinävana
      const u = t / RISE, h = q => -r.top * (1 - q) ** 2; cx.fillStyle = '#ffd9a0';
      for (let i = 0; i < 6; i++) dot(at(r, 0, 0, h(Math.max(0, u - i * .035)), 1), thick * (1 - i / 8), .9 - i * .14);
      return;
    }
    const s = still.matches ? .55 : t - RISE, willow = r.kind === 'paju';
    const out = (1 - Math.exp(-2.2 * s)) / (willow ? 1.3 : 1), fall = (willow ? .9 : .35) * G * s * s;
    const age = (t - RISE) / BURN, alpha = still.matches ? Math.sin(Math.PI * clamp(age, 0, 1)) * .8 : clamp(1.4 * (1 - age), 0, 1);
    cx.fillStyle = cx.strokeStyle = willow ? '#ffc877' : r.color;
    for (const [x, y, z] of r.stars) {
      const q = at(r, x * out, y * out, z * out - fall, k); if (!q) continue;
      if (!still.matches) { // häntä näyttää, mistä tähti tuli
        const s0 = Math.max(0, s - (willow ? .45 : .16)), o0 = (1 - Math.exp(-2.2 * s0)) / (willow ? 1.3 : 1), p = at(r, x * o0, y * o0, z * o0 - (willow ? .9 : .35) * G * s0 * s0, k);
        if (p) { cx.globalAlpha = alpha * .45; cx.lineWidth = thick; cx.beginPath(); cx.moveTo(p[0], p[1]); cx.lineTo(q[0], q[1]); cx.stroke(); }
      }
      dot(q, thick, alpha);
    }
  }
  function frame(now) {
    if (!on) return; raf = requestAnimationFrame(frame); if (now - drawn < 33) return; drawn = now;
    const W = innerWidth, H = innerHeight, dpr = Math.min(devicePixelRatio, 1.5);
    if (canvas.width !== (W * dpr | 0) || canvas.height !== (H * dpr | 0)) { canvas.width = W * dpr; canvas.height = H * dpr; }
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H); if (!scene.matrix || document.body.classList.contains('booting')) return;
    const far = map.getZoom() < 11 && state.view !== 'cab';
    if (now >= next && live.length < (fever() > 2 ? 2 * MAX : MAX)) { // epäsäännöllisesti: joskus tauko, joskus monta peräkkäin
      launch(now, far); const gap = far ? rnd(120, 500) : Math.random() < .25 ? rnd(150, 450) : rnd(700, 3200); next = now + gap * (still.matches ? 3 : 1 / fever());
    }
    live = live.filter(r => now - r.born < (RISE + BURN) * 1000);
    cx.globalCompositeOperation = 'source-over';
    for (const r of live) draw(r, (now - r.born) / 1000);
    cx.globalAlpha = 1;
    // Junat jäävät aina näkyviin: raketit pyyhitään niiden kohdalta.
    cx.globalCompositeOperation = 'destination-out'; cx.lineCap = cx.lineJoin = 'round';
    for (const line of trains()) for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i]; cx.lineWidth = b[2] * 2 + 10; cx.beginPath(); cx.moveTo(a[0], a[1]); cx.lineTo(b[0], b[1]); cx.stroke(); }
    cx.globalCompositeOperation = 'source-over';
  }
  /** Käynnistää tai sammuttaa ilotulituksen kellon ja asetuksen mukaan. */
  function check() {
    const want = (force || newYear()) && state.opt.fireworks && !document.hidden; if (want === on) return; on = want;
    if (on) raf = requestAnimationFrame(frame); else { cancelAnimationFrame(raf); live = []; cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, canvas.width, canvas.height); }
  }
  setInterval(check, 20e3); document.addEventListener('visibilitychange', check); check();
  return { check, season: () => force || newYear() };
}
