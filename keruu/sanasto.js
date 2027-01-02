// Oman käyttötilaston tapahtumasanasto. Selain ja keruupalvelin käyttävät samaa tiedostoa, ja test/stats.test.mjs vahtii sitä.
// Säännöt: nimet ja arvot pienellä ilman ääkkösiä (asemakoodit ja junatyypit kuten lähteessä), yksi merkitys nimeä kohti.
// Nimeä tai arvon merkitystä ei muuteta jälkikäteen: lisää uusi ja nosta VERSIO.
export const VERSIO = 4;

const lista = (selite, ...arvot) => ({ selite, arvot, ok: v => arvot.includes(v) });
const muoto = (selite, re) => ({ selite, re, ok: v => typeof v === 'string' && re.test(v) });
const luku = (selite, min, max) => ({ selite, ok: v => Number.isInteger(v) && v >= min && v <= max });

const juna = muoto('Junan numero', /^\d{1,6}$/);
const asema = selite => muoto(selite, /^[\p{Lu}\d_]{1,8}$/u);

/** Painikkeet ja säädöt. Jokaisen käyttöliittymän painikkeen on oltava tässä. */
export const KOHTEET = [
  'logo', 'juna_paneeli', 'oma_asema', 'ohjaamo_vaihto', 'jaa', 'koko_ruutu', 'junan_tiedot', 'edellinen_juna', 'seuraava_juna',
  'kaikki_kartalla', 'junat_lahella', 'lahimmat_asemat', 'selaa_junia', 'asetukset', 'tietoja',
  'juna_listasta', 'asema_listasta', 'kyytiin', 'sulje', 'yrita_uudelleen', 'valitse_toinen', 'tietoja_linkki', 'ulkoinen_linkki',
  'pyyhkijat', 'torvi', 'kallistus',
  'valo', 'junat', 'vain_myohassa', 'taivas', 'saa', 'ilmakuvat', 'maasto', 'puut', 'rakennukset', 'kuvakulma', 'ilotulitus',
];
/** Säätöjen arvot. */
export const ARVOT = [
  'paalle', 'pois', 'nyt', 'aamu', 'paiva', 'ilta', 'yo', 'kaikki', 'kauko', 'lahi',
  'edesta', 'sivulta', 'takaa', 'ylhaalta', 'lahella', 'keski', 'kaukana', 'suomi', 'vasen', 'eteen', 'oikea', 'ylhaalta2', 'vinosti', 'pohjoinen',
];

/** Tapahtuma -> kentät. pakolliset = ilman näitä tapahtumaa ei tallenneta. */
export const TAPAHTUMAT = {
  kaynti: {
    selite: 'Sivu avattiin', pakolliset: ['lahde', 'kanava'],
    kentat: {
      lahde: muoto('Mistä tultiin, esim. jako, linkedin, google, suora', /^[a-z0-9._-]{1,40}$/),
      kanava: lista('Lähteen laji', 'suora', 'jako', 'some', 'haku', 'viittaus', 'sahkoposti', 'mainos', 'qr'),
      kampanja: muoto('utm_campaign', /^[a-z0-9_-]{1,40}$/),
      kieli: muoto('Selaimen kieli', /^[a-z]{2,3}$/),
      naytto: lista('Näytön asento avattaessa', 'pysty', 'vaaka'),
      asennettu: luku('1 = avattu aloitusnäytön kuvakkeesta', 0, 1),
    },
  },
  seuranta: {
    selite: 'Junan seuraaminen päättyi', pakolliset: ['juna', 'sekunnit', 'tapa'],
    kentat: {
      juna, linja: muoto('Linjatunnus tai junatyyppi', /^[A-Z0-9]{1,6}$/),
      mista: asema('Junan lähtöasema'), minne: asema('Junan pääteasema'),
      alku: asema('Junaa lähin asema, kun seuranta alkoi'), loppu: asema('Junaa lähin asema, kun seuranta päättyi'),
      sekunnit: luku('Seurannan kesto, sivu näkyvissä', 5, 86400),
      tapa: lista('Miten junaan päädyttiin', 'valinta', 'selaus', 'linkki', 'asema'),
      ohjaamo: luku('1 = ohjaamoa käytettiin', 0, 1),
      ohjaamo_sekunnit: luku('Aika ohjaamossa; loput seurannasta ulkoa', 0, 86400),
      loppui: lista('Miksi seuranta päättyi', 'perilla', 'vaihto', 'poistui', 'katosi', 'lopetti'),
      katko_sekunnit: luku('Aika, jolloin junan sijainti oli yli 30 s vanha', 0, 86400),
      oma: luku('0 = omaa asemaa ei valittu, 1 = valittu, 2 = juna seurattiin sinne asti', 0, 2),
      taivas: lista('Sää junan kohdalla', 'selkea', 'puolipilvinen', 'pilvinen'),
      sade: lista('Sade junan kohdalla', 'ei', 'vesi', 'lumi', 'ranta'),
      lampo: luku('Lämpötila, °C', -60, 50),
    },
  },
  painallus: {
    selite: 'Painiketta tai säätöä käytettiin', pakolliset: ['kohde'],
    kentat: { kohde: lista('Painike tai säätö', ...KOHTEET), arvo: lista('Säädön uusi arvo', ...ARVOT) },
  },
  jakso: {
    selite: 'Sivu siirtyi pois näkyvistä', pakolliset: ['sekunnit'],
    kentat: { sekunnit: luku('Kuinka kauan sivu oli yhtäjaksoisesti näkyvissä', 5, 86400) },
  },
  lataus: {
    selite: 'Ensimmäinen näkymä valmistui', pakolliset: ['kymmenykset'],
    kentat: { kymmenykset: luku('Aika sivun avaamisesta, sekunnin kymmenyksinä', 0, 1200) },
  },
  valinta_aika: {
    selite: 'Kävijä valitsi käynnin ensimmäisen junan itse', pakolliset: ['sekunnit'],
    kentat: { sekunnit: luku('Aika sivun avaamisesta', 0, 86400) },
  },
  sujuvuus: {
    selite: 'Ruudunpäivitys viiden sekunnin otoksessa', pakolliset: ['luokka'],
    kentat: { luokka: lista('hyva = vähintään 45, kohtalainen = vähintään 25, huono = alle 25 ruutua sekunnissa', 'hyva', 'kohtalainen', 'huono') },
  },
  virhe: {
    selite: 'Sivulla tapahtui virhe (viestiä ei tallenneta)', pakolliset: ['laji'],
    kentat: { laji: lista('Virheen laji', 'skripti', 'webgl') },
  },
  peukku: {
    selite: 'Vastaus peukkukysymykseen', pakolliset: ['kysymys', 'vastaus'],
    kentat: {
      kysymys: lista('loytyi = juna löytyi, perilla = juna tuli perille, jako = jakaminen', 'loytyi', 'perilla', 'jako'),
      vastaus: lista('Peukku', 'kylla', 'ei'),
      sekunnit: luku('Seurannan kesto vastaushetkellä', 0, 86400),
      ohjaamo_sekunnit: luku('Aika ohjaamossa', 0, 86400),
      katko_sekunnit: luku('Aika, jolloin junan sijainti oli yli 30 s vanha', 0, 86400),
      sujuvuus: lista('Käynnin sujuvuusluokka', 'hyva', 'kohtalainen', 'huono'),
    },
  },
  asema_avattu: { selite: 'Aseman junataulu avattiin (asemaa ei kirjata)', pakolliset: [], kentat: {} },
  jako: {
    selite: 'Jaa-painiketta käytettiin', pakolliset: ['sisalto', 'tulos'],
    kentat: { sisalto: lista('Mitä jaettiin', 'juna', 'sovellus'), tulos: lista('Miten kävi', 'jaettu', 'kopioitu', 'peruttu', 'virhe'), juna },
  },
  linkki_ei_seurattavissa: { selite: 'Jaetun linkin junaa ei voitu seurata', pakolliset: ['juna'], kentat: { juna } },
};

/** Palauttaa tallennettavat kentät (tai null, jos tapahtumaa ei hyväksytä) ja hylätyt kenttien nimet. */
export function tarkista(nimi, kentat = {}) {
  const t = Object.hasOwn(TAPAHTUMAT, nimi) ? TAPAHTUMAT[nimi] : null;
  if (!t) return { data: null, hylatyt: ['tapahtuma'] };
  const data = {}, hylatyt = [];
  for (const [k, v] of Object.entries(kentat)) {
    if (v === undefined) continue;
    if (Object.hasOwn(t.kentat, k) && t.kentat[k].ok(v)) data[k] = v; else hylatyt.push(k);
  }
  return { data: t.pakolliset.every(k => k in data) ? data : null, hylatyt };
}
