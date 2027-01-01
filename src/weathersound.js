// Sään äänet: sade, tuuli ja ukkonen sen mukaan, millainen sää katsotussa paikassa on. Äänet ovat aluksi pois,
// ja tiedostot haetaan vasta, kun äänet on kytketty päälle ja jotain kuuluvaa on. Lumisade on äänetön.
// Sade ja ukkonen: mikahiironniemi, Tampere, https://freesound.org/people/mikahiironniemi/sounds/426045/, CC0.
// Tuuli: Yle Arkisto, Lohja, https://freesound.org/people/YleArkisto/sounds/262211/, CC BY 4.0. Leikattu, tasattu ja pakattu.
import rain from './sounds/sade.mp3?url';
import wind from './sounds/tuuli.mp3?url';
import thunder1 from './sounds/ukkonen1.mp3?url';
import thunder2 from './sounds/ukkonen2.mp3?url';
import thunder3 from './sounds/ukkonen3.mp3?url';
import { clamp } from './geo.js';
import { request } from './net.js';
const URLS = { rain, wind }, THUNDER = [thunder1, thunder2, thunder3];
const BLEND = 2, EDGE = .5, FADE = 1.2, CALM = 3, GALE = 12; // s, s, s (aikavakio), m/s

/** Äänten voimakkuudet 0–1 säästä. cab = ohjaamossa ääni kuuluu vaimeana lasin läpi. */
export function mix(w, cab = false) {
  const speed = Math.hypot(...(w?.wind || [0, 0])), two = v => Math.round(v * 50) / 50; // pyöristys: pieni muutos ei säädä mitään
  return { rain: w?.rain > 0 ? two(clamp(.25 + .75 * Math.sqrt(w.rain), 0, 1)) : 0, wind: speed > CALM ? two(clamp(.15 + .85 * (speed - CALM) / (GALE - CALM), 0, 1)) : 0, cutoff: cab ? 1400 : 18000 };
}
/** Häivyttää silmukan lopun sen alkua edeltävään ääneen, jotta sauma ei kuulu. Palauttaa silmukan rajat sekunteina. */
export function seamless(data, rate) {
  const n = Math.round(BLEND * rate), a = Math.round(EDGE * rate), b = data.length - Math.round(EDGE * rate);
  for (let i = 0; i < n; i++) { const t = (i + 1) / n * Math.PI / 2; data[b - n + i] = data[b - n + i] * Math.cos(t) + data[a + i] * Math.sin(t); }
  return [(a + n) / rate, b / rate];
}

let ctx = null, master = null, filter = null, on = false, ducked = false, levels = mix(), sleep = 0;
const loops = {}, buffers = new Map();
export const soundSupported = () => !!(window.AudioContext || window.webkitAudioContext);
/** Onko juuri nyt jotain kuultavaa: painike näytetään vain silloin. */
export const audible = () => levels.rain > 0 || levels.wind > 0 || storm;

const fetched = url => {
  if (!buffers.has(url)) buffers.set(url, request(url, { read: r => r.arrayBuffer() }).then(b => ctx.decodeAudioData(b)).catch(e => { console.warn(e); buffers.delete(url); return null; }));
  return buffers.get(url);
};
async function loop(name) {
  const l = loops[name] = { gain: ctx.createGain() }; l.gain.gain.value = 0; l.gain.connect(filter);
  const b = await fetched(URLS[name]); if (!b) { delete loops[name]; return; }
  const [start, end] = seamless(b.getChannelData(0), b.sampleRate), s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = start; s.loopEnd = end; s.connect(l.gain); s.start(0, start); apply();
}
const running = () => on && !document.hidden;
function apply() {
  if (!ctx) return; clearTimeout(sleep);
  if (running()) ctx.resume().catch(() => {});
  filter.frequency.setTargetAtTime(levels.cutoff, ctx.currentTime, .1); master.gain.setTargetAtTime(running() ? (ducked ? .25 : .8) : 0, ctx.currentTime, ducked ? .15 : .4);
  for (const name of Object.keys(URLS)) { if (running() && levels[name] > 0 && !loops[name]) loop(name); loops[name]?.gain.gain.setTargetAtTime(levels[name], ctx.currentTime, FADE); }
  if (!running() || !audible()) sleep = setTimeout(() => ctx.suspend().catch(() => {}), document.hidden ? 0 : 4000); // hiljaisuus ei saa kuluttaa akkua
}
/** Kutsutaan napautuksesta: selain sallii äänen vasta silloin. */
export function primeSound() {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC || !on) return;
  if (!ctx) {
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; ctx = new AC(); master = ctx.createGain(); master.gain.value = 0; filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = levels.cutoff; filter.connect(master); master.connect(ctx.destination); } catch (e) { console.warn(e); ctx = null; return; }
  }
  apply();
}
export function setSound(value) { on = value; if (on) primeSound(); else apply(); }
export function setLevels(next) { if (next.rain === levels.rain && next.wind === levels.wind && next.cutoff === levels.cutoff) return; levels = next; apply(); }
/** Muu tärkeämpi ääni (esimerkiksi kuulutus) vaimentaa sään siksi aikaa. */
export function duck(value) { ducked = value; apply(); }

let storm = false;
export function setStorm(value) { if (storm !== value) { storm = value; apply(); } }
/** Yksi jyrähdys etäisyydeltä km: kaukainen on hiljaisempi ja tummempi. */
export async function thunder(km) {
  if (!ctx || !running()) return;
  const b = await fetched(THUNDER[Math.random() * THUNDER.length | 0]); if (!b || !running()) return;
  ctx.resume().catch(() => {});
  const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter(); s.buffer = b; g.gain.value = clamp(1.1 - km / 30, .15, 1); f.type = 'lowpass'; f.frequency.value = clamp(9000 - km * 320, 500, 9000);
  s.connect(f); f.connect(g); g.connect(filter); s.start(); s.onended = () => g.disconnect();
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', apply);
  // Aiemmin päälle jätetyt äänet alkavat ensimmäisestä kosketuksesta.
  for (const type of ['pointerup', 'keydown']) document.addEventListener(type, () => { if (on && (!ctx || (ctx.state !== 'running' && audible()))) primeSound(); });
}
