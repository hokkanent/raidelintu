import '@fontsource/barlow/500.css'; import '@fontsource/barlow/600.css'; import '@fontsource/barlow/700.css'; import '@fontsource/barlow-semi-condensed/500.css';
import 'maplibre-gl/dist/maplibre-gl.css'; import './style.css';
import { Map as MapGL, LngLat, setWorkerUrl, addProtocol } from 'maplibre-gl';
import { photoProtocol, follow } from './photo.js';
import { followTilt, requestTilt, tiltSupported } from './tilt.js';
import { heightProtocol, levelAlong, prefetchHeights } from './heights.js';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { mapStyle, applyEnvironment, LABELS, OVERVIEW } from './mapstyle.js';
import { environment, sunMoment, weathered, snowy } from './env.js';
import { moonAt } from './sky.js';
import { fetchWeather, weatherAt, describe, snowCover, CLEAR } from './weather.js';
import { mix, setLevels, setSound, setStorm, thunder } from './weathersound.js';
import { claps, fetchLightning, SPAN } from './lightning.js';
import { fetchAurora, auroraAt } from './aurora.js';
import { Scene3D, WIDEST } from './scene.js';
import { RailGraph } from './railgraph.js'; import { decodeRails } from './railcodec.js'; import { Motion } from './motion.js';
import { consist, carLength } from './models.js';
import { fetchLocations, fetchStations, fetchTrains, fetchTrainsById, currentUnits, cleanName } from './data.js';
import { createUI, LOW } from './ui.js';
import { trainSlug, trainHash, parseHash, arrived, linkNotice, isPassenger, shareName } from './share.js';
import { note, track, trackOnce } from './stats.js'; import { watchFollows } from './follows.js';
import { every, until, request, wake, wakeOnReturn } from './net.js'; import { baseProtocol, openAlong, prefetchBase, retryTiles, setGate } from './tiles.js'; import { decodeOverview } from './overview.js';
import { clamp, angleDiff, dist, lerp } from './geo.js'; import { dimForMeetings } from './meeting.js'; import { hideGhosts, hidden } from './ghosts.js'; import { pickTrain, placeTag } from './pick.js';
import { createFireworks } from './fireworks.js';
import { FAR, clampPan, farView, flight, merc, ramp, reachBy, swing, unmerc, unwrap, wholeCountry, zoomOf } from './zoomout.js';

setWorkerUrl(workerUrl); addProtocol('photo', photoProtocol); addProtocol('maasto', heightProtocol); addProtocol('pohja', baseProtocol); wakeOnReturn();
const $ = q => document.querySelector(q);
let saved = {}; try { saved = JSON.parse(localStorage.getItem('raidelintu') || '{}'); } catch { /* tallennus estetty tai rikki */ }
export const state = {
  trains: new Map(), stations: new Map(), selected: null, ride: null, browse: false, linked: false, station: null, view: 'chase', graph: null, offset: 0, tilt: false, wipers: false,
  opt: { light: 'nyt', trees: true, terrain: true, buildings: true, photo: true, sky: true, weather: true, fireworks: true, sounds: false, cat: 'kaikki', late: false, ...saved },
};
const opt = state.opt, save = () => { try { localStorage.setItem('raidelintu', JSON.stringify(opt)); } catch { /* tallennus estetty */ } };

// Ilman WebGL 2:ta karttaa ei voi piirtää: kerrotaan se, eikä jäädä odottamaan.
if (!document.createElement('canvas').getContext('webgl2')) {
  document.body.classList.add('no3d'); $('#about').showModal(); $('#aboutX').hidden = true;
  throw new Error('WebGL 2 puuttuu');
}
const MAX_PITCH = 85, FOV = 36.87; // kartan omat oletukset
const HOME = { center: [25.2, 62.6], zoom: innerWidth < 700 ? 5.2 : 5.9 };
const BOUNDS = [[5, 55], [46, 73]], MIN_ZOOM = 4;
let env = environment(new Date(), 61.5, 24.5);
const map = new MapGL({
  container: 'map', style: mapStyle(env), ...HOME, minZoom: MIN_ZOOM, maxZoom: 21, maxPitch: MAX_PITCH, attributionControl: false,
  pixelRatio: Math.min(devicePixelRatio, 2), canvasContextAttributes: { antialias: true }, fadeDuration: 150, maxBounds: BOUNDS, hash: false,
});
map.getCanvas().setAttribute('aria-label', 'Suomen junat 3D-kartalla'); retryTiles(map);
const scene = new Scene3D(map);
export const app = { map, scene, state };
const query = new URLSearchParams(location.search);
if (import.meta.env.DEV || query.has('debug')) window.raidelintu = app;

// ---------- valo ----------
const simDate = () => { if (opt.light === 'nyt') return new Date(); const c = map.getCenter(); return sunMoment(opt.light, c.lat, c.lng); };
const demo = query.has('revontulet'); // kokeilu: revontulet yötaivaalle mittauksista välittämättä
if (demo || query.has('ilotulitus')) opt.light = 'yo'; // ?ilotulitus näyttää raketit muulloinkin kuin uutenavuotena
let envKey = '', skyAt = 0, stations = null, weatherOk = 0, weather = CLEAR;
// ?saa=sade, ?saa=ukkonen tai ?saa=tuuli näyttää ja soittaa kokeilusään.
const TRIAL = { sade: { rain: .6 }, ukkonen: { rain: 1, wind: [6, 2] }, tuuli: { wind: [11, 3] } }[query.get('saa')];
const trial = TRIAL && { ...CLEAR, cloud: .95, temp: 12, known: true, ...TRIAL };
/** Taivas ja sää kuuluvat maisemaan: koko maan kuvassa niitä ei näy eikä haeta. */
const close = () => (state.ride ? veil() < 1 : map.getZoom() > 11);
/** Junan paikan sää häipyy loitonnettaessa, koska se ei koske koko maata. */
const veil = () => (state.ride && state.view === 'chase' ? ramp(orbit.d, 15e3, 90e3) : 0);
const thin = (w, k) => (k ? { ...w, ...Object.fromEntries(['cloud', 'rain', 'snow', 'fog', 'depth'].map(q => [q, w[q] * (1 - k)])) } : w);
function updateLight(force) {
  const now = performance.now(); if (!force && now - skyAt < (moving() ? 250 : 1000)) return; skyAt = now; // kyydissä kamera liikkuu joka kuvassa
  const c = map.getCenter(), date = simDate(), fresh = stations && Date.now() - weatherOk < 60 * 60e3; weather = opt.weather && (fresh || trial) && close() ? thin(trial || weatherAt(stations, c.lng, c.lat), veil()) : CLEAR;
  setLevels(mix({ rain: weather.rain, wind: weather.wind.map(v => v * (1 - veil())) }, state.view === 'cab'));
  env = snowy(weathered(environment(date, c.lat, c.lng), weather), snowCover(weather.depth)); env.moon = opt.sky ? { ...moonAt(date, c.lat, c.lng), clear: 1 - .9 * weather.cloud } : null;
  const cloud = demo ? 0 : Math.max(weather.cloud, weather.fog); dark = env.lamp > .5;
  scene.sky.update(date, c.lat, c.lng, env, cloud, opt.sky, demo ? .9 : opt.light === 'nyt' && close() ? auroraAt(auroras, c.lng, c.lat) * (1 - veil()) : 0); ink(); scene.precip.set(weather, env); scene.interior.wipers.setWeather(weather, env);
  const m = env.moon, k = [env.alt.toFixed(0), env.az / 6 | 0, m && env.lamp > .9 ? `${m.alt / 3 | 0} ${m.az / 6 | 0}` : '', weather.cloud.toFixed(1), weather.fog.toFixed(1), env.snow.toFixed(1)].join('|'); if (!map.getSource('dem') || (!force && k === envKey)) return; envKey = k; // ennen tyylin latausta applyOptions tekee tämän
  applyEnvironment(map, env, opt.photo); map.setLayoutProperty('roof', 'visibility', opt.buildings && env.snow > .25 ? 'visible' : 'none'); scene.setEnvironment(env); map.triggerRepaint();
}
scene.sky.onload = () => map.triggerRepaint();
/** Havainnot päivittyvät 10 minuutin välein. Vanhaa säätä näytetään enintään tunti, jos palvelu ei vastaa. */
let weatherAsk = 0;
async function updateWeather() {
  if (!opt.weather || !close() || Date.now() - weatherAsk < (Date.now() - weatherOk < 11 * 60e3 ? 10 * 60e3 : 60e3)) return; weatherAsk = Date.now();
  stations = await fetchWeather(); weatherOk = Date.now(); updateLight(true); ui.weather();
}
/** Salamat haetaan vain, kun äänet ovat päällä ja sää sallii ukkosen. Jyrähdykset ajastetaan seuraaville minuuteille. */
let lightningAsk = 0, clapping = [];
const hush = () => { clapping.forEach(clearTimeout); clapping = []; setStorm(false); };
async function updateLightning() {
  if (!opt.sounds || !opt.weather || !close()) return hush();
  if (!trial && (weather.temp < 8 || weather.cloud < .5 || Date.now() - lightningAsk < SPAN)) return;
  if (trial && (query.get('saa') !== 'ukkonen' || Date.now() - lightningAsk < 40e3)) return; lightningAsk = Date.now();
  const c = map.getCenter(), now = Date.now(), list = trial ? [{ in: 2000, km: 2 }, { in: 18e3, km: 9 }, { in: 33e3, km: 18 }] : claps(await fetchLightning(now), c.lng, c.lat, now);
  hush(); if (!list.length) return; setStorm(true); clapping = list.map(x => setTimeout(() => thunder(x.km).catch(console.warn), x.in));
  clapping.push(setTimeout(() => setStorm(false), list.at(-1).in + 15e3));
}
/** Revontulimittaus haetaan vain, kun niitä voisi näkyä: pimeällä, maiseman äärellä ja kun taivas ei ole pilvessä. */
let auroras = [], auroraAsk = 0, auroraOk = 0, dark = false;
async function updateAurora() {
  if (!opt.sky || opt.light !== 'nyt' || !close() || env.alt > -8 || weather.cloud > .9) return;
  if (Date.now() - auroraAsk < (Date.now() - auroraOk < 6 * 60e3 ? 5 * 60e3 : 60e3)) return; auroraAsk = Date.now();
  auroras = await fetchAurora(); auroraOk = Date.now(); updateLight(true);
}
/** Logon ja lähteiden väri: tumma vaalealla kartalla ja lumella, muuten valkoinen. */
function ink() { document.body.dataset.ink = !state.ride || far() ? (dark ? 'light' : 'dark') : env.snow > .3 && !dark ? 'snow' : 'light'; }
const weatherText = () => (opt.weather ? describe(weather) : '');
export function applyOptions() {
  save(); setSound(opt.sounds && opt.weather); fireworks.check(); if (!map.getSource('dem')) return;
  updateTerrain(); map.setLayoutProperty('hill', 'visibility', opt.terrain ? 'visible' : 'none');
  map.setLayoutProperty('building', 'visibility', opt.buildings ? 'visible' : 'none');
  for (const id of ['photo-base', 'photo']) map.setLayoutProperty(id, 'visibility', opt.photo ? 'visible' : 'none');
  scene.showTrees = opt.trees; updateLight(true); updateWeather().catch(console.warn); refreshScenery(true);
}

/** Korkeudet ladataan vasta, kun maaston muodot erottuvat: koko Suomen kuvassa ne vain hidastaisivat avausta. */
function updateTerrain() {
  const on = opt.terrain && map.getZoom() > (map.getTerrain() ? 12 : 12.3); if (on !== !!map.getTerrain()) map.setTerrain(on ? { source: 'dem', exaggeration: 1 } : null);
}

// ---------- junat ----------
const idOf = (num, date) => date + '/' + num;
export const visible = t => !(opt.cat === 'kauko' && t.cat !== 'Long-distance') && !(opt.cat === 'lahi' && t.cat !== 'Commuter') && !(opt.late && !(delay(t) >= 5));
export function delay(t) { let d = null; for (const r of t.rows) { if (r.act && r.diff !== null) d = r.diff; } const n = nextStop(t); return n?.est && n.diff !== null ? n.diff : d; }
export function nextStop(t) { const i = lastPassed(t); return t.rows.find((r, j) => j > i && r.stop && !r.cancelled && !r.act); }
const lastPassed = t => { let i = -1; t.rows.forEach((r, j) => { if (r.act) i = j; }); return i; };
/** Seuraava asema, jota kohti juna kulkee. Lähtöasema ei kelpaa: sinne päin kääntynyt juna olisi väärin päin. */
function toward(t) { const i = lastPassed(t), here = t.rows[Math.max(i, 0)]?.code; for (const r of t.rows.slice(i + 1)) { const s = state.stations.get(r.code); if (s && !(r.dep && r.code === here)) return [s.lon, s.lat]; } return null; }
/** Seuraava pysähdys, jonka ohi junaa ei ajeta arvaamalla. */
function halt(t) { const i = lastPassed(t), r = t.rows.find((r, j) => j > i && !r.dep && r.stop && !r.cancelled), s = r && state.stations.get(r.code); return s ? [s.lon, s.lat] : null; }
/** Viimeinen havainto { t, v }, kun kulkevan junan uutta sijaintia odotetaan; muuten null. */
const waiting = t => t.motion.waiting(Date.now() - lag);
function train(num, date) {
  const id = idOf(num, date); let t = state.trains.get(id);
  if (!t) state.trains.set(id, t = { id, num, date, line: '', type: '', cat: '', rows: [], sections: [], motion: new Motion(state.graph), speed: 0, seen: 0, cars: null, z: 0 });
  return t;
}
function setCars(t) {
  const u = currentUnits(t.sections, Date.now()), k = JSON.stringify([u, t.type, t.line]); if (t.carKey === k) return;
  t.carKey = k; t.comp = u; t.cars = consist(t); t.length = t.cars.reduce((a, c) => a + carLength(c[0]) + .6, 0);
}
const AHEAD = 10000; // ms, näin paljon junia edistetään tasaisen liikkeen vaatimasta viiveestä; puuttuva matka ennakoidaan nopeudesta
let lag = 9000, goal = 9000, okAt = 0, newest = 0;
function ingest(list) {
  const now = Date.now(); let worst = [];
  for (const l of list) {
    const ts = Date.parse(l.timestamp); if (now - ts > 12 * 60e3) continue;
    const t = train(l.trainNumber, l.departureDate); if (ts <= t.seen) continue;
    if (now - ts < 60e3) worst.push(now - ts);
    newest = Math.max(newest, ts); t.seen = ts; t.speed = l.speed; t.motion.stop = halt(t); t.motion.addFix({ lon: l.location.coordinates[0], lat: l.location.coordinates[1], t: ts, speed: l.speed }, toward(t));
  }
  // Näytetään hetki AHEAD verran sen jälkeen, josta lähes kaikilla junilla on jo havainto.
  if (worst.length > 5) { worst.sort((a, b) => a - b); const want = worst[worst.length * .8 | 0] + 5000; goal = clamp(okAt ? goal + (want - AHEAD - goal) * .15 : want - AHEAD, 0, 15000); if (!okAt) lag = goal; state.offset = goal; }
  for (const [id, t] of state.trains) if (now - t.seen > 12 * 60e3) { state.trains.delete(id); if (state.ride === t) lost(t); }
  okAt = now; fails = 0; ui.count();
  const back = awaited && state.trains.get(idOf(awaited.num, awaited.date)); if (back && !arrived(back.rows)) { dismiss(); startRide(back, { linked: true }); }
}
const put = list => { for (const d of list) { const t = state.trains.get(idOf(d.num, d.date)); if (t) { Object.assign(t, d); t.running = Date.now(); setCars(t); retitle(t); if (t === state.ride && state.linked) finished(t); } } };
/** Junan tyyppi saadaan vasta aikataulun mukana, joten osoitteen tunnus täydennetään silloin. */
const retitle = t => { if (t === (state.ride || state.selected) && location.hash.startsWith('#juna=') && location.hash !== trainHash(t)) history.replaceState(null, '', trainHash(t)); };
async function details() {
  put(await fetchTrains());
  // Asemalla odottavat ja juuri perille tulleet haetaan erikseen, harvemmin.
  const rest = {}; for (const t of state.trains.values()) if (Date.now() - (t.running || 0) > 200e3) (rest[t.date] ||= []).push(t.num);
  await Promise.all(Object.entries(rest).map(async ([d, n]) => put(await fetchTrainsById(d, n.slice(0, 80)))));
  ui.refresh();
}
/** Katsottavan junan tiedot tuoreena ja uusien junien tiedot heti, jotta koko lista voidaan hakea harvemmin. */
/** Kyydissä muiden junien tiedot haetaan harvemmin, koska niistä näkyvät vain lähellä olevat. Kartalla näkyvät kaikki. */
const ALL = 9e4, ALL_RIDING = 3e5, CLOSE_BY = 9e4; let allAt = 0, nearAt = 0; // ms
async function refresh() {
  const now = Date.now(), riding = state.ride && !aloft();
  if (now - allAt >= (riding ? ALL_RIDING : ALL)) { await details(); allAt = nearAt = Date.now(); return; }
  if (!riding || now - nearAt < CLOSE_BY) return;
  const by = {}; for (const { train: t } of around.slice(0, 40)) if (t !== state.ride) (by[t.date] ||= []).push(t.num);
  await Promise.all(Object.entries(by).map(async ([d, n]) => put(await fetchTrainsById(d, n)))); nearAt = Date.now();
}
async function watch() {
  const now = Date.now(), ask = new Set([state.ride, state.selected].filter(Boolean));
  for (const t of state.trains.values()) if (!t.type && now - (t.asked || 0) > 9e4 && ask.size < 40) { t.asked = now; ask.add(t); }
  const by = {}; for (const t of ask) (by[t.date] ||= []).push(t.num);
  await Promise.all(Object.entries(by).map(async ([d, n]) => put(await fetchTrainsById(d, n)))); if (ask.size) ui.refresh();
}

// ---------- kamera ----------
const orbit = { yaw: 205, pitch: 78, d: 95, pan: [0, 0] }; let camBrg = null;
// Loitonnus koko Suomeen asti (zoomout.js). trip = käynnissä oleva kamera-ajo, stir = hetki, johon asti ele tarvitsee sulavan liikkeen.
let trip = null, stir = 0, yawAt = null, drawnAt = null;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const far = () => !!state.ride && state.view === 'chase' && orbit.d > FAR;
const moving = () => !!trip || performance.now() < stir;
/** Katsotaanko karttaa, eli ollaanko kaukana muutenkin kuin matkalla junan luo. */
const aloft = () => far() && !(trip && trip.to < FAR);
const lensPx = () => innerHeight / 2 / Math.tan(FOV * Math.PI / 360);
let fullKey = '', fullView = null;
function full() {
  const e = document.querySelector('#dock'), low = innerHeight - (e.offsetHeight ? e.getBoundingClientRect().top : innerHeight), k = [innerWidth, innerHeight, low].join(); if (k === fullKey) return fullView; fullKey = k;
  return (fullView = wholeCountry(innerWidth, innerHeight, { top: 34, bottom: low + 8, left: 10, right: 10 }, lensPx()));
}
/** Tarkkuus kartan zoomina: kyydissä etäisyydestä, jotta puut ja junat näkyvät samalta matkalta kaikilla ruuduilla. */
const detail = () => (!state.ride ? map.getZoom() : state.view === 'chase' ? 25.35 - Math.log2(orbit.d) : 19);
/** Kamera-ajo etäisyydelle d. */
function travel(to, ms = 1700) {
  if (calm.matches) { trip = null; orbit.d = to; stir = performance.now() + 300; return; }
  trip = { to, at: null, go: true, end: ms, run: flight(orbit.d, to, ms) };
}
const HOLD = 400, FALL = 1900, SWING = 3000; // ms: koko maa näkyvissä, laskeutuminen, kaarroksen loppu
/** Laskeutuminen junan luo ja lyhyt kaarros sen ympäri oletusnäkymään. Lähtee, kun go on tosi. */
function dive(from, go) {
  const high = from > FAR, hold = high ? HOLD : 0, fall = high ? FALL : 1500, end = high ? SWING : 2100, { yaw, pitch } = orbit, to = orbit.d; orbit.d = from;
  trip = { to, at: null, go, end, run: flight(from, to, fall, hold), turn: t => { const k = swing(t, hold + fall * .45, end); orbit.yaw = yaw - 110 * k; orbit.pitch = pitch - 14 * k; } }; trip.turn(0); return end;
}
/** Napautus vie kamera-ajon suoraan perille. */
function skip() { if (!trip?.go) return; trip.turn?.(trip.end); orbit.d = trip.to; trip = null; stir = performance.now() + 300; }
/** Vapaan kartan rajat. Kyydissä niitä ei ole, jotta koko Suomi mahtuu ruudulle myös vaakatilassa. */
const fence = on => { map.setMinZoom(on ? MIN_ZOOM : 1); map.setMaxBounds(on ? BOUNDS : null); };
const flies = () => !calm.matches && !navigator.connection?.saveData;
const zoomBy = f => { trip = null; stir = performance.now() + 300; orbit.d = reachBy(orbit.d, f, Math.max(full().d, orbit.d)); };
const closer = () => travel(reachOf());
// Ohjaamosta katsotaan paikaltaan: katseen lepoasento (junan kulkusuunnasta, pystysuora = 90), kuvakulma pysty- ja vaakaruudulla, kääntövara.
const SEAT = { cab: { yaw: 0, pitch: 84, fov: [50, 42], turn: 75 } }, TILT = 9;
// Vetäminen kääntää katsetta heti, puhelimen kallistus tavoitetta (aim), jota katse seuraa tasaisesti ilman käden tärinää.
const look = { yaw: 0, pitch: 0 }, aim = { yaw: 0, pitch: 0 }, TILT_GAIN = 1.3; let lens = null;
const aimBy = (yaw, pitch, turn) => { aim.yaw = clamp(aim.yaw + yaw, -turn, turn); aim.pitch = clamp(aim.pitch + pitch, -TILT, TILT); };
const watchTilt = () => { const seat = state.ride && SEAT[state.view]; followTilt(state.tilt && seat ? (yaw, pitch) => aimBy(yaw * TILT_GAIN, pitch, seat.turn) : null); };
/** Kallistelu päälle tai pois. Kutsutaan painalluksesta, koska iOS kysyy luvan vain silloin. */
async function toggleTilt() {
  const answer = state.tilt ? 'off' : await requestTilt(); state.tilt = opt.tilt = answer === 'granted'; save(); watchTilt(); return answer;
}
const toggleWipers = () => (scene.interior.wipers.on = state.wipers = !state.wipers);
// Aiempi valinta palautetaan vain, jos lupa on yhä voimassa: ilman painallusta selain ei kysy mitään.
if (opt.tilt && tiltSupported()) requestTilt().then(a => { if (a === 'granted') { state.tilt = true; watchTilt(); ui.ride(); } });
function setLens(view) {
  if (lens === view) return; lens = view; look.yaw = look.pitch = aim.yaw = aim.pitch = 0; watchTilt();
  if (!SEAT[view]) { map.setVerticalFieldOfView(FOV); scene.interior.set(null); }
}
/** Kuvakulmat myös painikkeista, koska kaikki eivät voi vetää tai nipistää. */
const ANGLES = { takaa: [24, 78], sivulta: [100, 80], edesta: [205, 78], ylhaalta: [24, 35] }, SEATS = { vasen: -60, eteen: 0, oikea: 60 }, NEAR = { lahella: .5, keski: 1, kaukana: 2.4 };
const reachOf = () => (innerWidth < 700 ? 190 : 170);
function setAngle(k) {
  if (k === 'suomi') travel(full().d); else if (k in NEAR) travel(reachOf() * NEAR[k], far() ? 1700 : 500); else if (k in SEATS) { aim.yaw = SEATS[k]; aim.pitch = 0; } else if (k in ANGLES) { [orbit.yaw, orbit.pitch] = ANGLES[k]; stir = performance.now() + 300; if (far()) closer(); }
  else if (k === 'pohjoinen') map.easeTo({ bearing: 0 }); else map.easeTo({ pitch: k === 'vinosti' ? 60 : 0 });
}
const HANDS = ['dragPan', 'dragRotate', 'scrollZoom', 'touchZoomRotate', 'touchPitch', 'doubleClickZoom', 'keyboard'];
/** Kyytiin. browse = selataan satunnaisia, linked = tultu linkistä, station = asema, jolla käyttäjä odottaa. */
export function startRide(t, { browse = false, linked = false, station = null } = {}) {
  // Juna vaihtuu tai sivu avautuu: kamera laskeutuu koko Suomen yltä, jotta näkee, missä juna kulkee. Lähellä olevaan junaan siirrytään suoraan.
  const old = state.ride, at = q => q?.p || q?.motion.at(q.motion.disp ?? 0), a = at(old), b = at(t), close = old && !far() && a && b && dist(a[0], a[1], b[0], b[1]) < 40e3;
  const from = old === t || !flies() ? 0 : close ? 1200 : aloft() ? orbit.d : Infinity, first = document.body.classList.contains('booting');
  dismiss(); Object.assign(state, { ride: t, selected: t, view: 'chase', browse, linked, station }); Object.assign(orbit, { yaw: ANGLES.edesta[0], pitch: ANGLES.edesta[1], d: reachOf(), pan: [0, 0] }); camBrg = yawAt = drawnAt = trip = null; setCars(t);
  // Junakortin jättämä reunus nostaisi horisontin ruudun yläreunaan.
  map.stop(); map.setPadding({ top: 0, right: 0, bottom: 0, left: 0 }); map.setMaxPitch(110); fence(false);
  map.setCenterClampedToGround(false); document.body.classList.add('riding'); for (const h of HANDS) map[h].disable();
  // Selatessa osoite pysyy tyhjänä, jotta sivun avaaminen uudelleen antaa taas uuden junan.
  if (browse) { if (old) trackOnce('selaus'); } else track('juna', { juna: trainSlug(t), tapa: linked ? 'linkki' : station ? 'asema' : 'valinta' });
  ui.untag(); history.replaceState(null, '', browse ? location.pathname + location.search : trainHash(t));
  ui.ride(); if (from) dive(Math.min(from, full().d), !first); updateLight(true); settle(t, from && !first);
}
/** Latausnäkymä pysyy, kunnes juna on paikallaan ja maisema sen ympärillä. */
let settling = 0, shown = false; // shown = koko maan kartta on ladattu
async function settle(t, flying) {
  const my = ++settling, from = performance.now(), ready = () => t.motion.disp !== null && map.isSourceLoaded('omt') && (!opt.photo || map.isSourceLoaded('photoBase')) && (!map.getTerrain() || map.isSourceLoaded('dem'));
  const first = ui.loading(), sleep = ms => new Promise(ok => setTimeout(ok, ms)); if (first) ui.load(`Ladataan junaa ${shareName(t)}`, 'Hetki vain');
  await new Promise(ok => setTimeout(ok, first ? 900 : 400));
  if (trip && !trip.go) { // avaus: lähdetään, kun koko maan kartta on näkyvissä, ja loput haetaan matkalla
    while (my === settling && trip && (t.motion.disp === null || !shown) && performance.now() - from < 4000) await sleep(100);
    if (my !== settling) return; ui.loaded(); if (trip) trip.go = true; flying = true;
  }
  while (flying && my === settling && trip) await sleep(100);
  if (flying) await sleep(500); // laskeutumisen viimeiset ruudut ehtivät yleensä perille ilman latausnäkymää
  while (my === settling && state.ride === t && !ready() && performance.now() - from < 12000) { ui.load(`Ladataan junaa ${shareName(t)}`, 'Hetki vain'); await new Promise(ok => setTimeout(ok, 200)); }
  if (my === settling) ui.loaded();
}
/** Pois kyydistä: koko Suomen kartalle tai annettuun paikkaan. */
export function stopRide() {
  if (!state.ride) return; settling++; ui.loaded(); ui.untag(); Object.assign(state, { ride: null, selected: null, browse: false, linked: false, station: null, view: 'chase' }); sharpen(follow(null)); trip = null; setLens('chase'); watchTilt(); map.setMaxPitch(MAX_PITCH); fence(true); document.body.classList.remove('riding'); for (const h of HANDS) map[h].enable();
  history.replaceState(null, '', location.pathname + location.search); map.setCenterClampedToGround(true); ui.ride();
}
function showMap() { stopRide(); setGate(true, false); fence(true); map.stop(); map.jumpTo({ ...HOME, pitch: 0, bearing: 0, padding: { top: 0, right: 0, bottom: 0, left: 0 } }); updateLight(true); }

// ---------- satunnaisten junien selaus ----------
let trail = [], spot = -1;
function pick() {
  const now = Date.now(), ok = [...state.trains.values()].filter(t => t !== state.ride && isPassenger(t) && visible(t) && now - t.seen < 90e3 && !t.motion.offRail && !hidden(t) && !waiting(t));
  const moving = ok.filter(t => t.speed > 30 && now - t.seen < 25e3), fresh = moving.filter(t => !trail.slice(-12).includes(t.id)), from = [fresh, moving, ok].find(x => x.length); return from && from[Math.random() * from.length | 0];
}
function browse(step = 1) {
  let t = null;
  if (step < 0) { while (spot > 0 && !t) t = state.trains.get(trail[--spot]); } else while (spot < trail.length - 1 && !t) t = state.trains.get(trail[++spot]);
  if (!t) { t = pick(); if (t) { if (step < 0) { trail.unshift(t.id); spot = 0; } else { trail.push(t.id); spot = trail.length - 1; } } }
  if (t) return startRide(t, { browse: true }); ui.loaded(); if (!state.ride) { showMap(); ui.ride(); } ui.toast('Yhtään matkustajajunaa ei ole juuri nyt liikkeellä.');
}
function lost(t) { if (state.linked) return void gone(t.num, t.date).catch(console.warn); ui.toast(`Juna ${shareName(t)} ei enää lähetä sijaintiaan.`); state.ride = t; browse(); }
const offset = (lon, lat, brg, d) => { const a = brg * Math.PI / 180, q = scene.local(lon, lat); return scene.unlocal(q[0] + Math.sin(a) * d, q[1] + Math.cos(a) * d); };
function rideCamera(t, dt) {
  const m = t.motion, s = m.disp; if (s === null || s === undefined) return;
  const p = m.at(s), a = m.at(s + 25), b = m.at(s - 45), brg = m.path.length > 1 ? Math.atan2((a[0] - b[0]) * Math.cos(p[1] * Math.PI / 180), a[1] - b[1]) * 180 / Math.PI : p[2];
  camBrg = camBrg === null ? brg : camBrg + angleDiff(camBrg, brg) * (1 - Math.exp(-dt * 2.2));
  const gz = scene.ground(p[0], p[1]); t.z = t.z ? t.z + (gz - t.z) * Math.min(1, dt * 2) : gz; let c, reach = 60;
  setLens(state.view); const seat = SEAT[state.view];
  if (seat) {
    map.setVerticalFieldOfView(seat.fov[innerWidth > innerHeight ? 1 : 0]); scene.interior.set(state.view, look);
    const ease = 1 - Math.exp(-dt * 10), rest = Math.exp(-dt / 40); // kallistuksen lähtökohta seuraa hitaasti käden uutta asentoa
    if (state.tilt) { aim.yaw *= rest; aim.pitch *= rest; }
    look.yaw += (aim.yaw - look.yaw) * ease; look.pitch += (aim.pitch - look.pitch) * ease;
    const pitch = seat.pitch + look.pitch;
    c = [m.at(s + 1.5), t.z + 3.1, camBrg + look.yaw, pitch];
  }
  else {
    if (trip?.go) { const now = performance.now(), k = now - (trip.at ??= now); orbit.d = trip.run(k).d; trip.turn?.(k); if (k >= trip.end) skip(); }
    if (orbit.d > LOOK) return farCamera(t);
    drawnAt = yawAt = null; orbit.pan = [0, 0]; reach = lerp(60, orbit.d, ramp(orbit.d, 150, LOOK));
    const mid = m.at(s - Math.min(t.length * .3, 22)), yaw = camBrg + orbit.yaw, r = orbit.pitch * Math.PI / 180, o = offset(mid[0], mid[1], yaw + 180, Math.sin(r) * orbit.d);
    c = [o, Math.max(t.z + 3 + Math.cos(r) * orbit.d, scene.ground(o[0], o[1]) + 2.5), yaw, orbit.pitch];
  }
  // Katsepiste 60 m päässä katseen suunnassa: toimii myös korkealla merenpinnasta. Loitonnettaessa se siirtyy junaan, jotta kartan tarkkuus vastaa etäisyyttä.
  const r = c[3] * Math.PI / 180, to = offset(c[0][0], c[0][1], c[2], reach * Math.sin(r));
  map.jumpTo(map.calculateCameraOptionsFromTo(new LngLat(c[0][0], c[0][1]), c[1], new LngLat(to[0], to[1]), c[1] - reach * Math.cos(r)));
}
const LOOK = 600; // m; tätä kauempaa kamera määritellään junan paikasta
function farCamera(t) {
  const m = t.motion, d = orbit.d, mid = m.at(m.disp - Math.min(t.length * .3, 22)), p = merc(mid[0], mid[1]); yawAt = unwrap(yawAt, camBrg + orbit.yaw); orbit.pan = clampPan(orbit.pan, p);
  const v = farView(d, p, full(), yawAt, orbit.pitch, orbit.pan), center = unmerc(v.at), z = t.z + 3;
  const r = v.pitch * Math.PI / 180, eye = offset(center[0], center[1], v.bearing + 180, Math.sin(r) * d), room = (scene.ground(eye[0], eye[1]) + 4 - z) / d; // kamera ei mene mäen sisään
  const cam = { center, zoom: zoomOf(d, center[1], lensPx()), bearing: v.bearing, pitch: Math.min(v.pitch, Math.acos(clamp(room, 0, 1)) * 180 / Math.PI), elevation: z };
  // Kaukaa junan liike on alle pikselin, joten karttaa ei piirretä turhaan uudelleen.
  const k = 512 * 2 ** cam.zoom, was = drawnAt; if (was && d > FAR && Math.hypot(v.at[0] - was.at[0], v.at[1] - was.at[1]) * k < .4 && Math.abs(cam.zoom - was.zoom) < 1e-4 && Math.abs(cam.bearing - was.bearing) < .05 && Math.abs(cam.pitch - was.pitch) < .05) return;
  drawnAt = { ...cam, at: v.at }; map.jumpTo(cam);
}
{ // kyydissä vetäminen kiertää junaa, nipistys muuttaa etäisyyttä
  const el = map.getCanvasContainer(), pts = new Map(); let pinch = 0;
  const gap = () => { const [a, b] = [...pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  el.addEventListener('pointerdown', e => { if (state.ride) pts.set(e.pointerId, [e.clientX, e.clientY]); pinch = pts.size === 2 ? gap() : 0; });
  addEventListener('pointerup', e => { pts.delete(e.pointerId); pinch = 0; }); addEventListener('pointercancel', e => { pts.delete(e.pointerId); pinch = 0; });
  addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p || !state.ride) return;
    const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]);
    const seat = SEAT[state.view];
    if (seat) { // maisema seuraa sormea
      if (pts.size > 1) return; const k = map.getVerticalFieldOfView() / innerHeight;
      aimBy(-dx * k * 1.3, dy * k, seat.turn); look.yaw = aim.yaw; look.pitch = aim.pitch; return;
    }
    if (pts.size === 1 && far()) { // kartta seuraa sormea
      if (trip) return; stir = performance.now() + 300; const b = map.getBearing() * Math.PI / 180, k = 1 / (512 * 2 ** map.getZoom()), y = dy / Math.max(.4, Math.cos(map.getPitch() * Math.PI / 180));
      orbit.pan = [orbit.pan[0] - (dx * Math.cos(b) - y * Math.sin(b)) * k, orbit.pan[1] - (dx * Math.sin(b) + y * Math.cos(b)) * k];
    } else if (pts.size === 1) { if (Math.abs(dx) + Math.abs(dy) > 2) trip = null; orbit.yaw = (orbit.yaw + dx * .35) % 360; orbit.pitch = clamp(orbit.pitch - dy * .2, 15, 84); }
    else { const d = gap(); if (pinch) zoomBy(pinch / d); pinch = d; }
  });
  addEventListener('keydown', e => { // samat näppäimet kuin kartalla
    if (!state.ride || e.target.closest?.('input, #sheet, dialog') || e.ctrlKey || e.metaKey || e.altKey) return; const cab = SEAT[state.view];
    const turn = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (turn) { e.preventDefault(); if (cab) aimBy(turn[0] * 8, turn[1] * 3, cab.turn); else if (far()) { const k = 60 / (512 * 2 ** map.getZoom()); trip = null; stir = performance.now() + 300; orbit.pan = [orbit.pan[0] + turn[0] * k, orbit.pan[1] - turn[1] * k]; } else { trip = null; orbit.yaw = (orbit.yaw - turn[0] * 8) % 360; orbit.pitch = clamp(orbit.pitch - turn[1] * 4, 15, 84); } }
    else if (!cab && (e.key === '+' || e.key === '-')) zoomBy(e.key === '+' ? .8 : 1.25);
  });
  el.addEventListener('wheel', e => { if (state.ride) { e.preventDefault(); if (state.view === 'chase') zoomBy(Math.exp(e.deltaY * .0012)); } }, { passive: false });
}

// ---------- piirto ----------
const cv = $('#labels'), cx = cv.getContext('2d'); let hits = [];
const colorOf = t => (t.cat === 'Commuter' ? '#a566c4' : t.cat === 'Long-distance' ? '#00a651' : '#7d8f92');
const label = t => t.line || (t.type === 'HL' ? 'L' : t.type ? `${t.type === 'PYO' ? 'Yö' : t.type}${t.num}` : String(t.num));
function drawLabels(list, zoom) {
  const W = innerWidth, H = innerHeight, r = Math.min(devicePixelRatio, 2);
  if (cv.width !== (W * r | 0) || cv.height !== (H * r | 0)) { cv.width = W * r; cv.height = H * r; }
  cx.setTransform(r, 0, 0, r, 0, 0); cx.clearRect(0, 0, W, H); hits = []; if (state.ride && !far()) return; // kyydissä maisema on pääosassa, joten muiden junien lappuja ei näytetä
  const text = zoom >= 7.6, fs = zoom > 10 ? 14 : 12, on = zoom > 13.8; cx.font = `600 ${fs}px Barlow`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  const deep = map.transform?.cameraToCenterDistance ? map.transform.cameraToCenterDistance * 7 : 1e9;
  const out = [];
  for (const t of list) {
    const z = zoom > 9 ? scene.ground(t.p[0], t.p[1]) + (on ? 7 * t.scale : 0) : 0, q = scene.project(t.p[0], t.p[1], z, W, H); if (!q || q[2] > deep || q[0] < -40 || q[0] > W + 40 || q[1] < -20 || q[1] > H + 40) continue;
    out.push([q, t]);
  }
  out.sort((a, b) => b[0][2] - a[0][2] || a[0][1] - b[0][1]);
  for (const [q, t] of out) {
    const sel = t === state.selected, c = colorOf(t), late = delay(t) >= 5; let [x, y] = q;
    const b = (t.p[2] - map.getBearing()) * Math.PI / 180;
    if (!text && !sel) { cx.beginPath(); cx.arc(x, y, 4.5, 0, 7); cx.fillStyle = c; cx.fill(); cx.lineWidth = 1.5; cx.strokeStyle = late ? '#ffb14a' : '#fff'; cx.stroke(); hits.push([x, y, 16, 16, t]); continue; }
    if (on) y -= 16;
    const s = label(t), w = Math.max(cx.measureText(s).width + 12, 22), h = fs + 9;
    if (!on && t.speed > 3) { cx.save(); cx.translate(x, y); cx.rotate(b); const o = Math.hypot(Math.sin(b) * w / 2, Math.cos(b) * h / 2) + 3; cx.beginPath(); cx.moveTo(-6, -o); cx.lineTo(0, -o - 8); cx.lineTo(6, -o); cx.closePath(); cx.fillStyle = c; cx.fill(); cx.restore(); }
    if (on) { cx.beginPath(); cx.moveTo(x - 5, y + h / 2 - 1); cx.lineTo(x, y + h / 2 + 7); cx.lineTo(x + 5, y + h / 2 - 1); cx.fillStyle = c; cx.fill(); }
    cx.beginPath(); cx.roundRect(x - w / 2, y - h / 2, w, h, 5); cx.fillStyle = c; cx.fill();
    if (late || sel) { cx.lineWidth = sel ? 3 : 2; cx.strokeStyle = sel ? '#fff' : '#ffb14a'; cx.stroke(); }
    cx.fillStyle = c === '#a566c4' ? '#fff' : '#04150c'; cx.fillText(s, x, y + .5); hits.push([x, y, Math.max(w / 2, 20), 20, t]);
  }
}
// ---------- junan tunnistus koskettamalla ----------
let around = []; // juuri piirretyt junat: [{ train, s, scale }]
const SIGHT = 1200; // m; tätä kauempana juna on taivaanrannassa eikä erotu, joten sitä ei tunnisteta vahingossa
/** Junan keskiviiva ruudulla keulasta perään; kameran takana ja liian kaukana olevat kohdat jäävät pois. */
function outline({ train: t, s, scale }) {
  const W = innerWidth, H = innerHeight, line = [], end = t.length, wide = Math.min(scale, WIDEST), step = Math.max(12, end / 40), px = H / 2 / Math.tan(map.getVerticalFieldOfView() * Math.PI / 360);
  const perM = 512 * 2 ** map.getZoom() / (40075016.7 * Math.cos(map.getCenter().lat * Math.PI / 180));
  for (let back = 0; ; back = Math.min(end, back + step)) {
    const p = t.motion.at(s - back), q = p && scene.project(p[0], p[1], scene.ground(p[0], p[1]) + 2.2 * wide, W, H);
    if (q && q[2] / perM < SIGHT * scale) line.push([q[0], q[1], 1.9 * wide * perM * px / q[2], back]); if (back >= end) return line;
  }
}
/** Kosketetun junan lappu. Oman junan sisältä ei omaa junaa voi koskea. */
function identify(x, y) {
  const hit = pickTrain(around.filter(o => o.train !== state.ride || state.view === 'chase').map(o => ({ train: o.train, line: outline(o) })), x, y);
  if (hit) ui.tag(hit.train, hit.back); else ui.untag();
}
/** Lappu ja junan korostus kulkevat junan mukana. */
function followTag() {
  const g = ui.tagged(); if (!g) return; const o = around.find(q => q.train === g.train); if (!o || far()) return ui.untag();
  const line = outline(o), i = line.findIndex(p => p[3] >= g.back), b = line[i] || line.at(-1), a = line[i - 1] || b, k = b && b[3] > a[3] ? clamp((g.back - a[3]) / (b[3] - a[3]), 0, 1) : 0;
  if (!b) return ui.untag(); // juna jäi kameran taakse tai liian kauas
  cx.lineCap = cx.lineJoin = 'round'; for (const [w, c] of [[6, 'rgb(14 26 51 / .8)'], [3, '#ffd27a']]) { cx.beginPath(); for (const p of line) cx.lineTo(p[0], p[1]); cx.lineWidth = w; cx.strokeStyle = c; cx.stroke(); }
  ui.moveTag((size, room) => placeTag([lerp(a[0], b[0], k), lerp(a[1], b[1], k)], size, room));
}
/** Junat tämän junan ympärillä, lähin ensin: sama tieto kuin koskettamalla, mutta luettelona. */
const nearby = () => { const p = state.ride?.p; return p && !far() ? around.filter(o => o.train !== state.ride).map(o => [dist(p[0], p[1], o.train.p[0], o.train.p[1]), o.train]).sort((a, b) => a[0] - b[0]).map(o => o[1]).slice(0, 30) : []; };
let aheadAt = 0;
let falling = false;
/** Kamera-ajon ja zoomauksen aikana karttaa ei haeta matkan varrelta, vaan näkyvissä on koko maan kevyt kartta. Kamera-ajossa määränpää haetaan ennakkoon. */
function gate() {
  const f = !!state.ride && orbit.d > 1500 && (!!trip || performance.now() < stir + 500); if (f !== falling) { falling = f; map.setLayerZoomRange('sea', 0, f ? 13 : OVERVIEW); } setGate(!state.ride || aloft(), f);
}
function loadAhead(t, now) {
  if (now - aheadAt < 1000) return; aheadAt = now;
  // Matka vastaa noin 15 sekunnin ajoa. Reitti tunnetaan yleensä 700 m viimeisen havainnon ohi, sijainnin katkossa pidemmälle.
  const m = t.motion, end = Math.min(m.path.at(-1)?.[2], (m.disp ?? 0) + 1500); if (Number.isNaN(end) || m.disp === null) return;
  if (trip) prefetchBase([0, 600].map(d => m.at(Math.min(m.disp + d, end))).filter(Boolean));
  if (opt.terrain) prefetchHeights([0, 700, 1500].map(d => m.at(Math.min(m.disp + d, end))).filter(Boolean));
  if (!opt.photo) return; const reach = clamp(t.speed / 3.6 * 15, 300, 900), known = [], soon = [];
  for (let d = -400; d < end - m.disp + 50; d += 50) {
    const p = m.at(Math.min(m.disp + d, end)); if (!p) continue;
    known.push(p); if (d >= 0 && d <= reach) soon.push(p);
  }
  sharpen(follow(known, trip || detail() > 15.4 ? soon : []));
}
const sharpen = tiles => { if (tiles.length) for (const id of ['photoBase', 'photo']) map.refreshTiles(id, tiles); };
/** Heikolla laitteella piirtotarkkuutta lasketaan, kunnes liike on sujuvaa. */
let ratio = Math.min(devicePixelRatio, 2), slow = 0;
function adapt(dt) {
  slow = slow * .98 + Math.min(dt, .1) * .02; if (slow < .036 || ratio <= 1) return;
  ratio = Math.max(1, ratio * .8); slow = 0; map.setPixelRatio(ratio);
}
let last = performance.now(), wokeAt = 0, drawn = 0, sceneryAt = 0, busy = false, wasNear = false, up = false, ghostsAt = 0;
function frame(now) {
  requestAnimationFrame(frame); if (document.hidden || !state.graph) { last = now; return; }
  const zoom = detail(), near = zoom > 13.6 || state.view === 'cab';
  // Jatkuvasti piirretään vain, kun jokin liikkuu lähellä; enintään noin 60 kuvaa sekunnissa.
  if (now - drawn < (busy || moving() || (map.isMoving() && !state.ride) ? 12 : 90)) return;
  const dt = Math.min(3, (now - last) / 1000); last = drawn = now; if (busy && dt < .5) adapt(dt);
  lag += clamp(goal - lag, -100 * dt, 100 * dt); // viive muuttuu niin hitaasti, etteivät junat pysähdy
  const T = Date.now() - lag, list = [], solid = [], c = map.getCenter(), scale = clamp(2 ** (15.9 - zoom), 1, 4), reach = Math.max(2500, 9e6 / 2 ** (zoom - 3));
  if (now - ghostsAt > 1000) { ghostsAt = now; hideGhosts([...state.trains.values()], Date.now(), state.ride || state.selected); }
  for (const t of state.trains.values()) {
    const s = t.motion.step(T, dt); if (s === null) continue; t.p = t.motion.at(s); t.scale = scale;
    if (t !== state.ride && t !== state.selected && (!visible(t) || hidden(t))) continue; list.push(t);
    if (near && dist(t.p[0], t.p[1], c.lng, c.lat) < reach) { setCars(t); solid.push({ id: t.id, path: t.motion, s, cars: t.cars, scale, low: 0, train: t, lit: t === state.ride, main: t === state.ride, d: dist(t.p[0], t.p[1], c.lng, c.lat) }); }
  }
  around = solid; dimForMeetings(solid.map(x => x.train), dt); for (const x of solid) x.low = x.train.low;
  // Kartalla tarkat etuvalot saa valittu juna tai muuten lähin.
  if (!state.ride && solid.length) (solid.find(x => x.id === state.selected?.id) || solid.reduce((a, b) => (b.d < a.d ? b : a))).main = true;
  const was = busy; scene.placeTrains(solid); busy = solid.length > 0 || (!!state.ride && near) || scene.precip.active; scene.sky.drift(dt, weather.wind);
  gate();
  if (state.ride) {
    rideCamera(state.ride, dt); if (!aloft()) loadAhead(state.ride, now); if (moving()) updateLight(); ui.hud();
    if (up !== aloft()) { up = aloft(); ui.ride(); updateLight(true); }
  }
  if (near || wasNear) { const q = map.getCenter(); if (now - sceneryAt > 250) { sceneryAt = now; const p = state.ride?.p || [q.lng, q.lat]; scene.updateScenery(p[0], p[1], detail()); wasNear = near; } scene.settle(); if (busy || was) map.triggerRepaint(); }
  drawLabels(list, map.getZoom()); if (state.ride) followTag();
}
let sT; const refreshScenery = f => { clearTimeout(sT); sT = setTimeout(() => { const c = state.ride?.p || map.getCenter().toArray(); scene.updateScenery(c[0], c[1], detail(), f); map.triggerRepaint(); }, 350); };

// ---------- ilotulitus ----------
// Raketit eivät saa peittää junia: oma juna ja lähimmät näkyvät junat rajataan pois.
const fireworks = createFireworks(app, () => {
  if (!state.ride) return [];
  if (state.view === 'cab' || far()) return [];
  const own = around.find(o => o.train === state.ride), near = around.filter(o => o !== own).slice(0, 8);
  return [own, ...near].filter(Boolean).map(outline);
}, query.has('ilotulitus'));

// ---------- käyttöliittymä ----------
const ui = createUI(app, { startRide, showMap, browse, setAngle, wake, applyOptions, updateLight, delay, nextStop, colorOf, label, flyToTrain, flyToStation, visible, setCars, toggleTilt, tiltSupported, weatherText, toggleWipers, aloft, closer, nearby, waiting, fireworks: fireworks.season });
function pad() { const s = $('#sheet'); if (LOW.matches) return { left: s.offsetWidth, bottom: 0 }; return { left: 0, bottom: innerWidth < 760 && !s.hidden ? Math.min(s.offsetHeight, innerHeight * .62) : 0 }; }
function flyToTrain(t) { const p = t.p || t.motion.at(t.motion.disp || 0); if (p) map.flyTo({ center: [p[0], p[1]], zoom: Math.max(14.8, map.getZoom()), pitch: 55, padding: pad(), duration: 1800 }); }
function flyToStation(s) { map.flyTo({ center: [s.lon, s.lat], zoom: Math.max(14.6, Math.min(16.5, map.getZoom())), pitch: 55, padding: pad(), duration: 1800 }); }
map.on('click', e => {
  if (state.ride && trip) return skip();
  const { x, y } = e.point; if (state.ride && !aloft()) return identify(x, y);
  const h = [...hits].reverse().find(([a, b, w, k]) => Math.abs(a - x) <= w && Math.abs(b - y) <= k);
  if (h) return ui.train(h[4]);
  const f = map.queryRenderedFeatures([[x - 14, y - 14], [x + 14, y + 14]], { layers: ['station', 'station-dot'] })[0];
  if (f) return ui.station(f.properties.code);
  ui.close();
});
map.on('moveend', () => { updateLight(); if (!state.ride) sharpen(follow(null)); }); map.on('zoom', () => map.getSource('dem') && updateTerrain()); setInterval(updateLight, 30e3); every(updateWeather, 5000); every(updateLightning, 5000); every(updateAurora, 10000);
map.on('sourcedata', e => { if (e.isSourceLoaded && e.sourceId === 'omt' && e.tile) { scene.areasUntil = performance.now() + 2000; if (map.getZoom() > 15) map.triggerRepaint(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden) last = wokeAt = performance.now(); });

const styleReady = new Promise(r => map.once('style.load', r));
// Mikään haku ei jää tekemättä: ne yrittävät itse uudelleen, ja ruudussa lukee, mitä odotetaan.
let fails = 0; const failed = () => { fails++; }, opened = performance.now(), asked = parseHash(location.hash);
const STUCK = 12e3, OLD = 20e3; // ms; milloin latauksesta kerrotaan, ettei palvelu vastaa, ja milloin yhteys on poikki
const railsReady = until(() => request(import.meta.env.BASE_URL + 'data/rails.bin', { timeout: 20000, read: r => r.arrayBuffer() }), { onError: failed }).then(b => { state.graph = scene.graph = new RailGraph(decodeRails(new Uint8Array(b))); levelAlong(state.graph); openAlong(state.graph); });
const stationsReady = until(fetchStations).then(m => { state.stations = m; ui.refresh(); });
styleReady.then(() => { map.addLayer(scene, LABELS); applyOptions(); });
// Avaus alkaa koko Suomen kartalta. Säästötilassa ja ilman liikettä mennään suoraan junaan.
if (flies() && !asked?.station) { fence(false); const f = full(); map.jumpTo({ center: unmerc(f.at), zoom: zoomOf(f.d, unmerc(f.at)[1], lensPx()) }); }
Promise.all([styleReady, railsReady]).then(() => map.getSource('rails').setData({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: state.graph.edges.filter(e => e.len > 250).map(e => e.pts) } }] }));
const overviewReady = until(() => request(import.meta.env.BASE_URL + 'data/suomi.json')).then(o => styleReady.then(() => { map.getSource('suomi').setData(decodeOverview(o)); shown = true; }));
Promise.all([styleReady, stationsReady]).then(() => map.getSource('stations').setData({ type: 'FeatureCollection', features: [...state.stations.values()].filter(s => s.passenger).map(s => ({ type: 'Feature', properties: { name: s.name, code: s.code }, geometry: { type: 'Point', coordinates: [s.lon, s.lat] } })) }));

const task = asked?.num ? `Ladataan junaa ${asked.num}` : 'Ladataan junia'; let ready = false;
/** Palvelun tila: lataus keskelle ruutua, muuten pienenä junan tietoihin. */
function status() {
  if (!ready) {
    const stuck = navigator.onLine === false || fails > 1 || performance.now() - Math.max(opened, wokeAt) > STUCK;
    return stuck ? ui.load(navigator.onLine === false ? 'Ei verkkoyhteyttä' : 'Junatietoja ei saada', 'Yritämme itse uudelleen, kunnes yhteys toimii.', { stuck: true }) : ui.load(task, 'Hetki vain');
  }
  const now = Date.now(); if (now - okAt > OLD) { if (performance.now() - wokeAt > 6000) ui.status('poikki', okAt); } else if (now - newest > 3 * 60e3) ui.status('vanha', newest); else ui.status('live');
}
setInterval(() => document.hidden || status(), 1000); status();
watchFollows(state, () => weather);
(async () => {
  // Asemien paikat auttavat arvaamaan junan suunnan, mutta niitä ei jäädä odottamaan.
  await Promise.all([railsReady, Promise.race([stationsReady, new Promise(ok => setTimeout(ok, 4000))])]); requestAnimationFrame(frame);
  await until(async () => ingest(await fetchLocations()), { onError: failed, most: 5000 });
  setTimeout(() => every(async () => ingest(await fetchLocations()), 5000, failed), 5000);
  await until(details, { onError: failed, most: 5000 }); allAt = nearAt = Date.now(); every(refresh, 15e3); setTimeout(() => every(watch, 30e3), 15e3);
  ready = true; status(); await openHash(asked); addEventListener('hashchange', () => openHash(parseHash(location.hash)));
})();
async function openHash(h) {
  dismiss();
  if (!h) return state.ride || browse();
  if (h.station) { stopRide(); setGate(true, false); fence(true); await stationsReady; ui.loaded(); const s = state.stations.get(h.station); if (s) { ui.station(s.code); flyToStation(s); } return; }
  const t = [...state.trains.values()].find(x => x.num === h.num && (!h.date || x.date === h.date));
  if (t && !arrived(t.rows)) return startRide(t, { linked: true });
  return gone(h.num, h.date || t?.date || today());
}

// ---------- linkin juna ei ole seurattavissa ----------
// Satunnaisen junan sijaan kerrotaan tilanne. asking mitätöi haun, jos käyttäjä ehti jo muualle.
let awaited = null, asking = 0; // awaited = juna, jonka sijaintia ilmoitus odottaa
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Helsinki' });
function dismiss() { asking++; awaited = null; ui.gone(null); }
/** over = juna näkyy yhä taustalla, koska se saapui perille kesken katselun. */
async function gone(num, date, { over = false, data = null } = {}) {
  dismiss(); const my = asking;
  const d = data || (await until(() => fetchTrainsById(date, [num]), { most: 5000 }))[0]; await stationsReady; if (my !== asking) return;
  if (!over) { ui.close(); showMap(); ui.ride(); ui.loaded(); history.replaceState(null, '', trainHash({ ...d, num, date })); }
  if (!over) { track('linkki_ei_seurattavissa', { juna: String(num) }); note('linkki_ei_seurattavissa', { juna: String(num) }); }
  const note = linkNotice(num, date, d, Date.now(), c => state.stations.get(c)?.name || cleanName(c));
  const other = [...state.trains.values()].find(x => x.num === num && x.date !== date && !arrived(x.rows));
  if (note.wait) awaited = { num, date };
  ui.gone(note, { other: other && (() => startRide(other, { linked: true })), closed: () => { awaited = null; if (!state.ride) history.replaceState(null, '', location.pathname + location.search); } });
}
/** Linkistä seurattu juna tuli perille: ilmoitetaan kerran, ja näkymä jää perille tulleeseen junaan. */
function finished(t) { if (!t.told && arrived(t.rows)) { t.told = true; gone(t.num, t.date, { over: true, data: t }).catch(console.warn); } }
