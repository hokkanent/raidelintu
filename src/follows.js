// Junan seuraaminen omaan tilastoon: mitä junaa, millä välillä ja kuinka kauan. Paikat ovat junan, eivät käyttäjän.
import { allowed, flush, note } from './stats.js';
import { destination } from './data.js';
import { arrived } from './share.js';
import { stationView } from './mystation.js';
import { dist } from './geo.js';

export function weatherFields(w) {
  if (!w?.known) return {};
  return { taivas: w.cloud > .85 ? 'pilvinen' : w.cloud > .4 ? 'puolipilvinen' : 'selkea', sade: w.rain && w.snow ? 'ranta' : w.snow ? 'lumi' : w.rain ? 'vesi' : 'ei', lampo: w.temp === null ? undefined : Math.round(w.temp) };
}

export function watchFollows(state, weather) {
  let cur = null, chosen = false;
  const nearest = t => {
    const p = t.p || t.motion.at(t.motion.disp ?? 0); if (!p) return undefined;
    let best, d = Infinity; for (const s of state.stations.values()) { if (!s.passenger) continue; const m = dist(p[0], p[1], s.lon, s.lat); if (m < d) { d = m; best = s.code; } }
    return best;
  };
  // Miksi seuranta päättyi: juna perillä, sivu piiloon, juna katosi, toinen juna tai paluu kartalle.
  const why = (t, left) => (arrived(t.rows) ? 'perilla' : left ? 'poistui' : !state.trains.has(t.id) ? 'katosi' : state.ride ? 'vaihto' : 'lopetti');
  const end = (left = false) => {
    const c = cur; cur = null; if (!c || c.s < 5) return; const t = c.t;
    note('seuranta', {
      juna: String(t.num), linja: (t.line || t.type || '').toUpperCase() || undefined, mista: t.rows[0]?.code, minne: t.rows.length ? destination(t.rows) : undefined, alku: c.from, loppu: c.to,
      sekunnit: c.s, tapa: c.way, ohjaamo: c.cab ? 1 : 0, ohjaamo_sekunnit: c.cab, loppui: why(t, left), katko_sekunnit: c.gap, oma: c.own, ...weatherFields(c.w),
    });
  };
  setInterval(() => {
    if (document.hidden) return; const t = state.ride; if (!allowed()) { cur = null; return; } if (cur && t?.id !== cur.t.id) end(); if (!t) return;
    if (!cur) {
      cur = { t, s: 0, cab: 0, gap: 0, own: 0, from: nearest(t), way: state.browse ? 'selaus' : state.linked ? 'linkki' : state.station ? 'asema' : 'valinta' };
      if (!chosen && (cur.way === 'valinta' || cur.way === 'asema')) { chosen = true; note('valinta_aika', { sekunnit: Math.min(Math.round(performance.now() / 1000), 86400) }); }
    }
    cur.t = t; cur.s++; if (state.view === 'cab') cur.cab++; if (t.seen && Date.now() - t.seen > 30e3) cur.gap++;
    if (state.station) { const v = stationView(t.rows, state.station, Date.now()); cur.own = Math.max(cur.own, v?.state === 'done' || v?.state === 'now' ? 2 : 1); } if (cur.s % 5 === 1) { cur.to = nearest(t); cur.w = weather(); }
  }, 1000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { end(true); flush(); } });
  addEventListener('pagehide', () => { end(true); flush(); });
}
