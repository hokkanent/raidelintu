// Kuulutusten ääni: valmiiksi puhutut palat (public/aani/) peräkkäin, oma merkkiääni ja aseman kaiku Web Audiolla.
// Puhe on tehty avoimella suomenkielisellä koneäänellä (Piper, fi_FI-harri). Selain ei lähetä tekstiä mihinkään.
import { request } from './net.js';
const GAP = { '.': .45 }, JOIN = .07; // s, tauko virkkeiden ja palojen välissä
let ctx = null, bus = null, playing = [], turn = 0;
const cache = new Map();

/** Aseman kaiku: lyhyt takaseinän toisto ja pehmeä, noin kahden sekunnin jälkikaiku. */
export function hall(c, dest = c.destination, { size = 2.2, fade = .42, mix = .2, echo = .17 } = {}) {
  const input = c.createGain(), dry = c.createGain(), wet = c.createGain(), room = c.createConvolver(), slap = c.createDelay(1), back = c.createGain(), soft = c.createBiquadFilter();
  const n = Math.round(c.sampleRate * size), ir = c.createBuffer(2, n, c.sampleRate);
  let seed = 1; const noise = () => (seed = seed * 16807 % 2147483647) / 1073741823.5 - 1; // sama kaiku joka kerta
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = Math.round(c.sampleRate * .03); i < n; i++) d[i] = noise() * Math.exp(-i / c.sampleRate / fade); }
  room.buffer = ir; dry.gain.value = .85; wet.gain.value = mix; slap.delayTime.value = echo; back.gain.value = .22; soft.type = 'lowpass'; soft.frequency.value = 2800;
  input.connect(dry); dry.connect(dest); input.connect(soft); soft.connect(room); room.connect(wet); wet.connect(dest); soft.connect(slap); slap.connect(back); back.connect(dest); back.connect(room);
  return input;
}
/** Oma merkkiääni: kolme nousevaa säveltä. Palauttaa hetken, jolloin puhe voi alkaa. */
export function chime(c, out, t0, keep = [], notes = [523.25, 659.25, 880]) {
  notes.forEach((f, i) => {
    const o = c.createOscillator(), g = c.createGain(), t = t0 + i * .22; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.22, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .7); o.connect(g); g.connect(out); o.start(t); o.stop(t + .75); keep.push(o);
  });
  return t0 + .71 + notes.length * .22 - .22;
}
export function schedule(c, out, parts, buffers, t0, keep = [], notes) {
  let at = chime(c, out, t0, keep, notes);
  for (const k of parts) {
    if (k === '.') { at += GAP['.']; continue; }
    const s = c.createBufferSource(); s.buffer = buffers.get(k); s.connect(out); s.start(at); keep.push(s); at += s.buffer.duration + JOIN;
  }
  return at;
}
/** Kutsutaan napautuksesta: puhelin sallii äänen vasta sitten. Äänetön tila mykistää, eikä käyttäjän musiikki katkea. */
export function primeVoice() {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
  if (!ctx) { try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; ctx = new AC(); bus = hall(ctx); } catch (e) { console.warn(e); ctx = null; return false; } }
  ctx.resume().catch(() => {}); return true;
}
const load = k => {
  if (!cache.has(k)) cache.set(k, request(`${import.meta.env.BASE_URL}aani/${encodeURIComponent(k)}.mp3`, { read: r => r.arrayBuffer() }).then(b => ctx.decodeAudioData(b)).catch(e => { cache.delete(k); throw e; }));
  return cache.get(k);
};
export function hush() { turn++; for (const s of playing) try { s.stop(); } catch { /* jo päättynyt */ } playing = []; }
/** Soittaa kuulutuksen. Uusi keskeyttää edellisen. Palauttaa keston sekunteina, tai 0, jos ääntä ei voitu soittaa. */
export async function speak(parts) {
  if (!ctx) return 0; hush(); const mine = turn;
  try {
    const keys = [...new Set(parts.filter(k => k !== '.'))], got = await Promise.all(keys.map(load)); await ctx.resume();
    if (mine !== turn || ctx.state !== 'running') return 0;
    const t0 = ctx.currentTime + .05; return schedule(ctx, bus, parts, new Map(keys.map((k, i) => [k, got[i]])), t0, playing) - t0;
  } catch (e) { console.warn(e); return 0; }
}
