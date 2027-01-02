// Junan seuraaminen omaan tilastoon: mitä junaa, millä välillä ja kuinka kauan. Paikat ovat junan, eivät käyttäjän.
import { allowed, flush, note } from './stats.js';
import { destination } from './data.js';
import { dist } from './geo.js';

export function weatherFields(w) {
  if (!w?.known) return {};
  return { taivas: w.cloud > .85 ? 'pilvinen' : w.cloud > .4 ? 'puolipilvinen' : 'selkea', sade: w.rain && w.snow ? 'ranta' : w.snow ? 'lumi' : w.rain ? 'vesi' : 'ei', lampo: w.temp === null ? undefined : Math.round(w.temp) };
}

export function watchFollows(state, weather) {
  let cur = null;
  const nearest = t => {
    const p = t.p || t.motion.at(t.motion.disp ?? 0); if (!p) return undefined;
    let best, d = Infinity; for (const s of state.stations.values()) { if (!s.passenger) continue; const m = dist(p[0], p[1], s.lon, s.lat); if (m < d) { d = m; best = s.code; } }
    return best;
  };
  const end = () => {
    const c = cur; cur = null; if (!c || c.s < 5) return; const t = c.t;
    note('seuranta', {
      juna: String(t.num), linja: (t.line || t.type || '').toUpperCase() || undefined, mista: t.rows[0]?.code, minne: t.rows.length ? destination(t.rows) : undefined, alku: c.from, loppu: c.to,
      sekunnit: c.s, tapa: c.way, ohjaamo: c.cab ? 1 : 0, ...weatherFields(c.w),
    });
  };
  setInterval(() => {
    if (document.hidden) return; const t = state.ride; if (!allowed()) { cur = null; return; } if (cur && t?.id !== cur.t.id) end(); if (!t) return;
    cur ||= { t, s: 0, cab: false, from: nearest(t), way: state.browse ? 'selaus' : state.linked ? 'linkki' : state.station ? 'asema' : 'valinta' };
    cur.t = t; cur.s++; cur.cab ||= state.view === 'cab'; if (cur.s % 5 === 1) { cur.to = nearest(t); cur.w = weather(); }
  }, 1000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { end(); flush(); } });
  addEventListener('pagehide', () => { end(); flush(); });
}
