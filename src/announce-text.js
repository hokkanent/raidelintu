// Mitä kuulutetaan ja milloin. Puhdasta logiikkaa: ääni on tiedostossa announce.js.
import { clips, forms, MAX_MIN, MAX_TRACK, TYPES } from './announce-words.js';
import { destination } from './data.js';
const ALL = clips(), SOON = 3 * 6e4; // ms; näin paljon ennen saapumista tai lähtöä kuulutetaan itsestään
const LATE = 3; // min

/** Junan nimi paloina: "InterCity 149" tai "R-juna". */
function name(t) {
  if (t.line && ALL['linja-' + t.line]) return ['linja-' + t.line];
  const type = TYPES[t.type] ? 'tyyppi-' + t.type : 'juna', n = t.num;
  if (n < 1 || n > 999) return [type];
  return [type, n > 99 && 's' + (n / 100 | 0), n % 100 > 0 && 'n' + n % 100].filter(Boolean);
}
const until = (row, now) => { const m = Math.round(((row.est || row.sched) - now) / 6e4); return m < 1 ? 'pian' : m > MAX_MIN ? 'yli' : 'min' + m; };
const track = (row, key) => (/^\d+$/.test(row.track) && +row.track >= 1 && +row.track <= MAX_TRACK ? key + +row.track : null);
const late = row => (row.diff >= LATE && row.est ? (row.diff > MAX_MIN ? 'ylimyoha' : 'myoha' + row.diff) : null);

/** Palat tekstiksi. Virke alkaa isolla kirjaimella ja päättyy pisteeseen. Junan numero, joka luetaan paloina, kirjoitetaan numeroin. */
export function text(parts) {
  let out = '', open = true, num = 0;
  parts.forEach((k, i) => {
    if (k === '.') { out += '.'; open = true; return; }
    const digits = /^([sn])(\d+)$/.exec(k); let s;
    if (digits) { num += digits[1] === 's' ? digits[2] * 100 : +digits[2]; if (/^n\d+$/.test(parts[i + 1])) return; s = String(num); num = 0; } else s = ALL[k][0];
    out += (out ? ' ' : '') + (open ? s[0].toUpperCase() + s.slice(1) : s); open = s.endsWith('.');
  });
  return out;
}
const done = parts => { const p = parts.filter(Boolean); return { parts: p, text: text(p) }; };
const known = codes => codes.every(c => forms[c]);

/**
 * Asemakuulutus junasta: mistä se tulee, minne se menee ja milloin.
 * @param t { num, type, line }  @param from lähtöaseman tunnus  @param to määränpää  @param row aikataulurivi asemalla (row.dep = lähtö)
 */
export function platform(t, from, to, row, now) {
  const here = row.code, ends = !row.dep && here === to, starts = row.dep && here === from;
  if (!known([from, to, here])) return null;
  return done([...name(t), !starts && from !== to && 'mista-' + from, !ends && here !== to && 'mihin-' + to,
    row.dep ? 'lahtee' : 'saapuu', (row.dep ? 'mista-' : 'mihin-') + here, until(row, now), track(row, row.dep ? 'raiteelta' : 'raiteelle'), '.', late(row), ends && 'paattyy']);
}
/** Kyydissä ennen asemaa. */
export function arriving(row, to, now) {
  if (!known([row.code])) return null;
  return done(['hyvat', 'saavumme', 'mihin-' + row.code, until(row, now), '.', late(row), row.code === to && 'paate']);
}

/** Kyydissä olevan junan seuraava asia: { row, departing } tai null. Väliaikaisia pysähdyksiä ilman matkustajia ei kuuluteta. */
export function upcoming(rows) {
  let last = -1; rows.forEach((r, i) => { if (r.act) last = i; });
  const row = rows.find((r, i) => i > last && r.stop && !r.cancelled && !r.act);
  return row ? { row, departing: row.dep } : null;
}
/** Kuulutus kyydissä olevalle junalle. force = kuuluta nykytilanne, vaikka asemalle olisi vielä matkaa. */
export function onboard(t, now, force = false) {
  const u = t.rows.length && upcoming(t.rows); if (!u) return null;
  const { row, departing } = u, when = (row.est || row.sched) - now; if (!force && (when > SOON || when < -6e4)) return null;
  const from = t.rows[0].code, to = destination(t.rows), a = departing || force ? platform(t, from, to, row, now) : arriving(row, to, now);
  return a && { ...a, id: [t.date, t.num, row.code, departing ? 'l' : 's'].join('/') };
}
/** Aseman junista seuraava (force) tai kohta saapuva tai lähtevä, jota ei ole vielä kuulutettu. list = fetchBoard. */
export function atStation(list, code, now, said, force = false) {
  for (const t of list) {
    const when = (t.row.est || t.row.sched) - now; if (t.cancelled || when < -6e4 || (!force && when > SOON)) continue;
    const id = [t.date, t.num, code, t.row.dep ? 'l' : 's'].join('/'); if (!force && said.has(id)) continue;
    const a = platform(t, t.from, t.to, t.row, now); if (a) return { ...a, id };
  }
  return null;
}
