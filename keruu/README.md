# Oma käyttötilasto

Selain lähettää tapahtumat osoitteeseen `https://data.raidelintu.com/t`. Worker tarkistaa ne sanastoa vasten ja tallentaa D1-tietokantaan `raidelintu-tilasto` (EU). IP-osoitetta, evästettä, kävijätunnusta tai käyttäjän sijaintia ei tallenneta, eikä lukurajapintaa ole.

| Tiedosto | Sisältö |
| --- | --- |
| `sanasto.js` | Tapahtumien, kenttien ja arvojen ainoa määrittely |
| `worker.js` | Vastaanotto |
| `schema.sql` | Taulu `tapahtumat` ja näkymät `seurannat` ja `kaynnit` |

## Julkaisu

```sh
npx wrangler d1 execute raidelintu-tilasto --remote --file keruu/schema.sql
npx wrangler deploy -c keruu/wrangler.jsonc
```

## Sanaston muuttaminen

Nimeä tai arvon merkitystä ei muuteta jälkikäteen. Lisää uusi, nosta `VERSIO`, aja `npm test` ja julkaise keruupalvelin ennen sivua. Sanastosta poikkeava tapahtuma näkyy tietokannassa nimellä `hylatty`.

## Omat linkit

Lisää somepäivityksen linkkiin tunnisteet, esimerkiksi `https://raidelintu.com/?utm_source=linkedin&utm_medium=some&utm_campaign=julkaisu`. `utm_medium` on `some`, `sahkoposti`, `mainos` tai `qr`. Jaa-painikkeen linkeissä on valmiina `utm_source=jako`.

## Esimerkkikyselyt

```sql
SELECT linja, mista, minne, count(*) AS seurantoja, round(avg(sekunnit) / 60.0, 1) AS minuutteja FROM seurannat GROUP BY 1, 2, 3 ORDER BY 4 DESC;
SELECT kanava, lahde, count(*) AS kaynteja FROM kaynnit GROUP BY 1, 2 ORDER BY 3 DESC;
SELECT tiedot, count(*) FROM tapahtumat WHERE nimi = 'hylatty' GROUP BY 1;
```
