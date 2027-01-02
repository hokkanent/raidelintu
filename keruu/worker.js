// Raidelinnun oma käyttötilasto: ottaa selaimen tapahtumat vastaan, tarkistaa ne sanastoa vasten ja tallentaa D1-tietokantaan.
// IP-osoitetta, selaimen tunnistetta, evästettä tai kävijätunnusta ei tallenneta. Lukurajapintaa ei ole.
import { TAPAHTUMAT, VERSIO, tarkista } from './sanasto.js';
const ORIGINS = new Set(['https://raidelintu.com', 'https://www.raidelintu.com']);
const MAX_BYTES = 8000, MAX_EVENTS = 40;

/** Suomen aika: päivä (vvvv-kk-pp) ja tunti. */
export function when(now) {
  const [day, time] = new Date(now).toLocaleString('sv-SE', { timeZone: 'Europe/Helsinki' }).split(' ');
  return [day, +time.slice(0, 2)];
}
/** Rivit tietokantaan. Sanastosta poikkeava jää näkyviin riveinä nimeltä hylatty, ilman poikkeavaa arvoa. */
export function rows(body) {
  if (!body || !Array.isArray(body.ev)) return [];
  const device = body.laite === 'puhelin' ? 'puhelin' : 'tietokone', version = Number.isInteger(body.v) ? body.v : VERSIO;
  return body.ev.slice(0, MAX_EVENTS).flatMap(e => {
    if (!e || typeof e !== 'object') return [];
    const { e: name, ika, ...fields } = e, { data, hylatyt } = tarkista(name, fields), out = [], age = Number.isInteger(ika) && ika > 0 && ika <= 3600 ? ika : 0;
    if (data) out.push({ name, device, version, age, data });
    if (hylatyt.length) out.push({ name: 'hylatty', device, version, age, data: { tapahtuma: Object.hasOwn(TAPAHTUMAT, name) ? name : 'tuntematon', kentat: hylatyt.filter(k => /^\w{1,30}$/.test(k)).slice(0, 10).join(',') } });
    return out;
  });
}

export default {
  // Kerran vuorokaudessa: yli 25 kuukautta vanhat tapahtumat poistetaan.
  async scheduled(_, env) {
    await env.DB.prepare("DELETE FROM tapahtumat WHERE paiva < date('now', '-25 months')").run();
  },
  async fetch(request, env) {
    if (request.method !== 'POST' || new URL(request.url).pathname !== '/t' || !ORIGINS.has(request.headers.get('origin'))) return new Response(null, { status: 404 });
    const text = await request.text();
    if (text.length > MAX_BYTES) return new Response(null, { status: 413 });
    let list; try { list = rows(JSON.parse(text)); } catch { return new Response(null, { status: 400 }); }
    if (list.length) {
      const now = Date.now(), add = env.DB.prepare('INSERT INTO tapahtumat (aika, paiva, tunti, nimi, laite, sanasto, tiedot) VALUES (?, ?, ?, ?, ?, ?, ?)');
      await env.DB.batch(list.map(r => { const t = now - r.age * 1000, [day, hour] = when(t); return add.bind(new Date(t).toISOString().slice(0, 19) + 'Z', day, hour, r.name, r.device, r.version, JSON.stringify(r.data)); }));
    }
    return new Response(null, { status: 204 });
  },
};
