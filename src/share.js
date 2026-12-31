/** Junan tunnus osoitteessa, kuten ic27 tai r9612. Pelkkä numero, jos tyyppiä ei vielä tiedetä. */
export const trainSlug = t => (t.line || t.type || '').toLowerCase().replace(/[^a-z]/g, '') + t.num;
/** Junan linkki. Päivämäärä mukana, jotta vanha linkki ei avaa seuraavan päivän samaa junaa. */
export const trainHash = t => `#juna=${trainSlug(t)}/${t.date}`;
export function parseHash(hash) {
  const s = hash.match(/^#asema=(.+)$/); if (s) try { return { station: decodeURIComponent(s[1]) }; } catch { return null; }
  // Numero yksilöi junan päivän sisällä, joten kirjaimia ei tarvitse tarkistaa. Vanhat numerolinkit ja päivämäärättömät linkit toimivat.
  // Joku viestisovellus voi koodata kauttaviivan.
  const t = hash.match(/^#juna=[a-z]*(\d{1,6})(?:(?:\/|%2F)(\d{4}-\d{2}-\d{2}))?$/i); return t && { num: +t[1], date: t[2] || null };
}
export const isPassenger = t => t.cat === 'Long-distance' || t.cat === 'Commuter';
/** Jaettava osoite. Matkustajajunilla on oma sivu, jonka otsikko näkyy viestin esikatselussa (scripts/train-pages.mjs). */
export const shareUrl = (t, base) => base + (isPassenger(t) ? `juna/${trainSlug(t)}/#${t.date}` : trainHash(t));
export const shareName = t => [t.line || t.type, t.num].filter(Boolean).join(' ');
export function shareText(t, route) {
  const gap = route?.some(n => n.includes(' ')) ? ' – ' : '–';
  return `Seuraa junaa ${shareName(t)}${route ? ' ' + route.join(gap) : ''} livenä`;
}
/** Selitys, kun linkin junaa ei ole kartalla. d = junan tiedot tai puuttuu. */
export function notRunning(num, d, now) {
  const rows = d?.rows || [], n = shareName({ ...d, num }), last = rows[rows.length - 1];
  if (rows.length && rows.every(r => r.cancelled)) return `Juna ${n} on peruttu.`;
  if (last?.act) return `Juna ${n} on jo perillä.`;
  if (rows.length && !rows.some(r => r.act) && rows[0].sched > now) return `Juna ${n} ei ole vielä lähtenyt.`;
  return `Juna ${n} ei ole nyt liikkeellä.`;
}
