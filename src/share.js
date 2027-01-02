/** Junan tunnus osoitteessa, kuten ic27 tai r9612. Pelkkä numero, jos tyyppiä ei vielä tiedetä. */
export const trainSlug = t => (t.line || t.type || '').toLowerCase().replace(/[^a-z]/g, '') + t.num;
/** Junan linkki. Päivämäärä mukana, jotta vanha linkki ei avaa seuraavan päivän samaa junaa. */
export const trainHash = t => `#juna=${trainSlug(t)}/${t.date}`;
/** Oma osoite, jossa valittu asema säilyy uudelleenlatauksessa. Jaettavaan linkkiin sitä ei lisätä. */
export const ownHash = (t, station) => trainHash(t) + (station ? '&asema=' + encodeURIComponent(station) : '');
export function parseHash(hash) {
  const s = hash.match(/^#asema=(.+)$/); if (s) try { return { station: decodeURIComponent(s[1]) }; } catch { return null; }
  // Numero yksilöi junan päivän sisällä, joten kirjaimia ei tarvitse tarkistaa. Vanhat numerolinkit ja päivämäärättömät linkit toimivat.
  // Joku viestisovellus voi koodata kauttaviivan.
  const t = hash.match(/^#juna=[a-z]*(\d{1,6})(?:(?:\/|%2F)(\d{4}-\d{2}-\d{2}))?(?:&asema=([^&]+))?$/i); if (!t) return null;
  const out = { num: +t[1], date: t[2] || null }; if (t[3]) try { out.at = decodeURIComponent(t[3]); } catch { /* rikkinäinen asema jätetään pois */ }
  return out;
}
export const isPassenger = t => t.cat === 'Long-distance' || t.cat === 'Commuter';
/** Jaettava osoite. Matkustajajunilla on oma sivu, jonka otsikko näkyy viestin esikatselussa (scripts/train-pages.mjs). */
export const SHARED = '?utm_source=jako'; // omaan tilastoon: kävijä tuli jaetusta linkistä
export const shareUrl = (t, base) => base + (isPassenger(t) ? `juna/${trainSlug(t)}/${SHARED}#${t.date}` : SHARED + trainHash(t));
export const shareName = t => [t.line || t.type, t.num].filter(Boolean).join(' ');
export function shareText(t, route) {
  const gap = route?.some(n => n.includes(' ')) ? ' – ' : '–';
  return `Seuraa junaa ${shareName(t)}${route ? ' ' + route.join(gap) : ''} livenä`;
}
const FI = { timeZone: 'Europe/Helsinki' };
const clock = t => new Date(t).toLocaleTimeString('fi-FI', { ...FI, hour: '2-digit', minute: '2-digit' });
const day = t => new Date(t).toLocaleDateString('fi-FI', { ...FI, day: 'numeric', month: 'numeric' });
/** Päivän junan viimeinen pysähdys, jota ei ole peruttu, on toteutunut. */
export const arrived = rows => !!rows?.filter(r => !r.cancelled).at(-1)?.act;
/** Ilmoitus, kun linkin junaa ei voi seurata. d = junan tiedot tai puuttuu, date = linkin päivä, name(code) = aseman nimi.
    wait = juna voi vielä ilmestyä kartalle, joten seuranta aloitetaan silloin itsestään. */
export function linkNotice(num, date, d, now, name) {
  const all = d?.rows || [], rows = all.filter(r => !r.cancelled), n = d ? shareName({ ...d, num }) : `Juna ${num}`, on = day(date + 'T12:00:00Z'), train = d ? n : String(num);
  const at = (r, t) => `${name(r.code)} ${day(t)} klo ${clock(t)}`, soon = 'Seuranta alkaa itsestään, kun junasta saadaan sijainti.';
  if (all.length && !rows.length) return { train, h: `${n} on peruttu`, p: `Junaa ei ajeta ${on}`, wait: false };
  const first = rows[0], last = rows.at(-1);
  if (last?.act) return { train, h: `${n} ei ole enää seurattavissa`, p: `Juna on perillä: ${at(last, last.act)}.`, wait: false };
  if (rows.some(r => r.act)) return { train, h: `${n}: sijaintia ei nyt saada`, p: soon, wait: true };
  if (first && (first.est || first.sched) > now - 36e5) return { train, h: `${n} ei ole vielä lähtenyt`, p: `Lähtö: ${at(first, first.est || first.sched)}. ${soon}`, wait: true };
  return { train, h: `${n} ei ole seurattavissa`, p: d ? `Juna ei ole liikkeellä. Linkin päivä on ${on}` : `Junaa ei löytynyt päivälle ${on}`, wait: false };
}
