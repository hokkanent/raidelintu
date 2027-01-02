// Raidelinnun oma käyttötilasto (keruu/). Mitään ei mitata eikä lähetetä ennen kävijän lupaa. Ei evästeitä eikä kävijätunnusta.
// Nimet ja arvot ovat sanastossa keruu/sanasto.js.
import { VERSIO, tarkista } from '../keruu/sanasto.js';
const w = globalThis.window, KEY = 'raidelintu-tilasto';
// Tilasto kertyy vain julkaistulta sivulta, ei kehityksestä eikä testiosoitteista.
const COLLECT = 'https://data.raidelintu.com/t', queue = [];
export const live = /^(www\.)?raidelintu\.com$/.test(w?.location.hostname || '');
let on = false, visited = false, since = null, failed = false, sampled = false, asked = false, fps;
/** Kävijän valinta omasta selaimesta: '1' sallittu, '0' kielletty, null ei vielä vastattu. */
export const choice = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const allowed = () => on;
/** Lupa annettiin tällä käynnillä: silloin ei vielä kysytä muuta. */
export const fresh = () => asked;
/** Käynnin sujuvuusluokka, kun otos on valmis. */
export const smooth = () => fps;
export function setStats(yes) {
  try { localStorage.setItem(KEY, yes ? '1' : '0'); } catch { /* tallennus estetty: kysytään ensi kerralla uudelleen */ }
  on = yes; if (yes) { asked = true; visit(); start(); } else { queue.length = 0; since = null; }
}
// Sivulla vietetty aika mitataan jaksoina: jakso päättyy, kun sivu siirtyy pois näkyvistä.
function start() { if (on && !document.hidden) { since ??= Date.now(); if (!sampled) { sampled = true; setTimeout(sample, 10e3); } } }
// Sujuvuus: yksi viiden sekunnin otos käyntiä kohti, ettei mittaus itse kuluta akkua.
export const smoothness = fps => (fps >= 45 ? 'hyva' : fps >= 25 ? 'kohtalainen' : 'huono');
function sample() {
  const began = since; if (began === null) { sampled = false; return; }
  let n = 0, t0;
  const frame = t => {
    if (since !== began) { sampled = false; return; } // sivu kävi välillä piilossa
    t0 ??= t; if (t - t0 < 5000) { n++; requestAnimationFrame(frame); } else { fps = smoothness(n / ((t - t0) / 1000)); note('sujuvuus', { luokka: fps }); }
  };
  requestAnimationFrame(frame);
}
function stop() {
  if (since === null) return; const s = Math.round((Date.now() - since) / 1000); since = null;
  if (s >= 5) note('jakso', { sekunnit: Math.min(s, 86400) }); flush();
}
export function fail(laji) { if (!on || failed) return; failed = true; note('virhe', { laji }); flush(); }
export function loaded() { if (!document.hidden && performance.now() < 120e3) note('lataus', { kymmenykset: Math.round(performance.now() / 100) }); }
export function flush() {
  if (!queue.length) return;
  const laite = w.matchMedia('(pointer: coarse)').matches ? 'puhelin' : 'tietokone';
  const now = Date.now(); // ika = sekunteja tapahtumasta lähetykseen, jotta palvelin saa tapahtuman ajan omasta kellostaan
  while (queue.length) navigator.sendBeacon?.(COLLECT, JSON.stringify({ v: VERSIO, laite, ev: queue.splice(0, 20).map(({ t, ...x }) => ({ ...x, ika: Math.round((now - t) / 1000) })) }));
}
export function note(e, fields) {
  if (!live || !on) return;
  const { data, hylatyt } = tarkista(e, fields); if (hylatyt.length) console.warn('Sanastosta poikkeava tapahtuma', e, hylatyt);
  queue.push({ e, t: Date.now(), ...(data && !hylatyt.length ? data : fields) }); if (queue.length >= 20) flush(); // palvelin kirjaa poikkeaman
}

const APPS = [['instagram', /Instagram/], ['facebook', /FBAN|FBAV/], ['linkedin', /LinkedInApp/], ['tiktok', /musical_ly|TikTok|BytedanceWebview/], ['snapchat', /Snapchat/], ['twitter', /Twitter/]];
const HOSTS = [['facebook', /(^|\.)(facebook\.com|fb\.me)$/], ['instagram', /(^|\.)instagram\.com$/], ['linkedin', /(^|\.)(linkedin\.com|lnkd\.in)$/], ['twitter', /(^|\.)(twitter\.com|x\.com|t\.co)$/], ['reddit', /(^|\.)reddit\.com$/], ['youtube', /(^|\.)(youtube\.com|youtu\.be)$/], ['whatsapp', /(^|\.)(whatsapp\.com|wa\.me)$/], ['google', /(^|\.)google(\.[a-z]{2,3}){1,2}$/], ['bing', /(^|\.)bing\.com$/], ['duckduckgo', /(^|\.)duckduckgo\.com$/]];
const SOME = new Set(['facebook', 'instagram', 'linkedin', 'twitter', 'reddit', 'youtube', 'whatsapp', 'tiktok', 'snapchat']), HAKU = new Set(['google', 'bing', 'duckduckgo']);
const slug = s => s?.toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 40) || undefined;

/** Mistä käynti tuli: linkin utm-tunniste, sovelluksen sisäinen selain, viittaava sivusto tai suora. */
export function source(search, referrer, agent) {
  const q = new URLSearchParams(search), utm = slug(q.get('utm_source'));
  let host = ''; try { host = new URL(referrer).hostname.replace(/^www\./, ''); } catch { /* ei viittaajaa */ }
  const own = host === 'raidelintu.com';
  const lahde = utm || APPS.find(([, re]) => re.test(agent))?.[0] || (host && !own ? HOSTS.find(([, re]) => re.test(host))?.[0] || slug(host) : 'suora');
  const medium = q.get('utm_medium')?.toLowerCase();
  const kanava = lahde === 'jako' ? 'jako' : ['some', 'sahkoposti', 'mainos', 'qr'].includes(medium) ? medium : lahde === 'suora' ? 'suora' : SOME.has(lahde) ? 'some' : HAKU.has(lahde) ? 'haku' : 'viittaus';
  return { lahde, kanava, kampanja: q.get('utm_campaign')?.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40) || undefined };
}

// Painikkeen tunniste sivulla -> sanaston kohde. Uusi painike lisätään tähän ja sanastoon (testi vahtii).
export const CONTROLS = {
  home: 'logo', findBtn: 'juna_paneeli', myBtn: 'oma_asema', viewBtn: 'ohjaamo_vaihto', linkBtn: 'jaa', fullBtn: 'koko_ruutu', info: 'junan_tiedot', prev: 'edellinen_juna', next: 'seuraava_juna',
  map: 'kaikki_kartalla', by: 'junat_lahella', near: 'lahimmat_asemat', dice: 'selaa_junia', set: 'asetukset', about: 'tietoja', aboutX: 'sulje', goneNow: 'kyytiin', gonePick: 'valitse_toinen', goneX: 'sulje',
  wipe: 'pyyhkijat', horn: 'torvi', tilt: 'kallistus',
  light: 'valo', cat: 'junat', late: 'vain_myohassa', sky: 'taivas', weather: 'saa', photo: 'ilmakuvat', terrain: 'maasto', trees: 'puut', buildings: 'rakennukset', fireworks: 'ilotulitus',
};
const ascii = s => s?.replace(/ä/g, 'a').replace(/ö/g, 'o');
/** Painikkeen tai linkin kohde tilastoon. Ei koskaan junaa, asemaa eikä kirjoitettua tekstiä. */
export function control(el) {
  const d = el.dataset, has = c => el.classList.contains(c);
  if (d.v !== undefined) return { kohde: CONTROLS[el.parentElement.dataset.k], arvo: ascii(d.v) };
  if (d.a !== undefined) return { kohde: 'kuvakulma', arvo: d.a };
  if (d.c !== undefined) return { kohde: CONTROLS[d.c], arvo: el.type === 'checkbox' ? (el.checked ? 'paalle' : 'pois') : undefined };
  if (d.t !== undefined) return { kohde: 'juna_listasta' };
  if (d.s !== undefined) return { kohde: 'asema_listasta' };
  const key = CONTROLS[d.b || d.r || el.id];
  if (key) return { kohde: key };
  if (has('x')) return { kohde: 'sulje' };
  if (has('go')) return { kohde: 'kyytiin' };
  if (has('all')) return { kohde: 'tietoja_linkki' };
  if (el.host) return { kohde: 'ulkoinen_linkki' };
  return el.closest('#load') ? { kohde: 'yrita_uudelleen' } : null;
}

function visit() {
  if (visited) return; visited = true;
  note('kaynti', { ...source(w.location.search, document.referrer, navigator.userAgent), kieli: navigator.language.split('-')[0].toLowerCase(),
    naytto: w.innerWidth > w.innerHeight ? 'vaaka' : 'pysty', asennettu: w.matchMedia('(display-mode: standalone)').matches || navigator.standalone ? 1 : 0 });
  setTimeout(flush, 3000); // lyhytkin käynti ehtii mukaan
}
if (live) {
  document.addEventListener('click', e => { const el = e.target.closest?.('button, a, input[type=checkbox]'), c = el && control(el); if (c) note('painallus', c); }, true);
  w.addEventListener('pagehide', () => { stop(); flush(); }); w.addEventListener('pageshow', start); setInterval(flush, 30e3);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  w.addEventListener('error', () => fail('skripti')); w.addEventListener('unhandledrejection', () => fail('skripti'));
  if (choice() === '1') { on = true; visit(); start(); }
}
