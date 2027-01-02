// Oma asema: milloin seurattava juna on asemalla, jolla käyttäjä odottaa tai jää pois. Pelkkää laskentaa, ei näkymää.

/** Junan pysähdykset järjestyksessä: saman aseman saapuminen ja lähtö yhdessä. */
function visits(rows) {
  const out = [];
  for (const r of rows) {
    if (!r.stop) continue; const last = out.at(-1);
    if (last?.code === r.code && r.dep && !last.d) last.d = r; else out.push({ code: r.code, [r.dep ? 'd' : 'a']: r });
  }
  return out;
}
// Lähtöasemalla ei ole saapumista, joten siellä odotetaan lähtöä.
const rowOf = v => v.a || v.d;
const passed = v => !!rowOf(v).act;

function view(v, now) {
  const r = rowOf(v), when = r.act || r.est || r.sched, minutes = Math.max(0, Math.round((when - now) / 6e4));
  return {
    code: v.code, when, minutes, track: r.track, late: r.diff || 0, origin: !v.a,
    state: r.cancelled ? 'cancelled' : r.act ? 'done' : minutes < 1 ? 'now' : 'coming',
  };
}

/** Valitun aseman tilanne: ensimmäinen vielä edessä oleva käynti, muuten viimeisin. null, jos juna ei pysähdy siellä. */
export function stationView(rows, code, now) {
  const all = visits(rows).filter(v => v.code === code), v = all.find(v => !passed(v) && !rowOf(v).cancelled) || all.at(-1);
  return v ? view(v, now) : null;
}

/** Asemat, joilla juna vielä pysähtyy: kukin kerran. */
export function upcoming(rows, now) {
  const seen = new Set();
  return visits(rows).filter(v => !passed(v) && !rowOf(v).cancelled && !seen.has(v.code) && seen.add(v.code)).map(v => view(v, now));
}

export const duration = m => (m < 90 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);
