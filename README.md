# Raidelintu – Suomen junat reaaliajassa 3D-kartalla

[![Raidelintu: Suomen junat reaaliajassa 3D-kartalla](public/og.jpg)](https://raidelintu.com/)

**Kokeile: https://raidelintu.com/**

Raidelintu on selaimessa toimiva 3D-junakartta, joka näyttää Suomen rautateillä liikkuvat junat reaaliajassa. Kartalta näet, missä juna kulkee ja kuinka paljon se on myöhässä, ja voit seurata sitä ulkoa tai ohjaamosta. Käyttö on ilmaista, eikä se vaadi asennusta tai kirjautumista.

Teknisesti Raidelintu on staattinen verkkosivu ilman omaa palvelinta. Se sovittaa junien GPS-sijainnit raiteille ja piirtää junat MapLibre GL JS- ja three.js-kirjastoilla avoimesta datasta.

*In English: Raidelintu is a free, live 3D map of trains in Finland. It is a static web app with no backend: GPS positions are matched to the rail network and rendered with MapLibre GL JS and three.js, using open data. The interface is in Finnish.*

> **Tämä on kokeellinen projekti.** Kartta voi muuttua, toimia väärin tai olla poissa käytöstä ilman ennakkoilmoitusta. Tarkista matkasi aikataulut aina junayhtiöltä.

Nimi tulee siitä, että raiteita katsotaan lintuperspektiivistä. Sovelluksen innoittajana on ollut Matt Timmermansin tekemä [OVNL](https://ovnl.matttimmermans.com).

**Sisältö:** [Käyttö](#käyttö) · [Arkkitehtuuri](#arkkitehtuuri) · [Liikkeen laskenta](#liikkeen-laskenta) · [Piirto ja suorituskyky](#piirto-ja-suorituskyky) · [Käytetyt rajapinnat](#käytetyt-rajapinnat) · [Mikä on totta ja mikä kuvitusta](#mikä-on-totta-ja-mikä-kuvitusta) · [Yksityisyys](#yksityisyys) · [Rajoitukset](#tunnetut-rajoitukset) · [Kehittäminen](#kehittäminen) · [Lisenssi](#lisenssi) · [Lähteet](#lähteet) · [Tekijä](#tekijä)

## Käyttö

Avaa [raidelintu.com](https://raidelintu.com/) puhelimella tai tietokoneella. Selaimen on tuettava WebGL 2 -rajapintaa.

Kamera laskeutuu aluksi satunnaisen junan luo, ja napautus ohittaa kamera-ajon. Nuolilla siirryt seuraavaan ja edelliseen junaan.

| Toiminto | Näin se tehdään |
| --- | --- |
| Junan tai aseman haku | **Juna**-painike tai näppäin `/` |
| Lähimmät asemat ja koko maan kartta | **Juna**-painike |
| Näkymän vaihto | **Ohjaamo** ja **Ulkoa** |
| Junan tiedot: reitti, pysähdykset, raiteet ja kokoonpano | Junan tietojen napautus |
| Aseman junat | Aseman napautus tai haku |
| Toiseen junaan vaihtaminen | Kosketa junaa ja valitse **Hyppää kyytiin**, tai **Juna** > **Junat lähellä** |
| Kameran ohjaus näppäimistöllä | Nuolinäppäimet, `+` ja `-`. `Esc` sulkee paneelin. |
| Junan jakaminen | **Jaa**-painike |

Kaukojunat ovat vihreitä, lähijunat violetteja ja muut junat harmaita. Keltainen reunus kertoo vähintään viiden minuutin myöhästymisestä. Ohjaamossa toimivat tuulilasin pyyhkijät ja äänitorvi, ja puhelimella katseen voi kytkeä seuraamaan laitteen kallistusta. Sateen, tuulen ja ukkosen äänet voi kytkeä päälle **Äänet**-painikkeesta, joka näkyy, kun säässä on jotain kuultavaa, tai asetuksista. Osoitteen lisä `?saa=sade`, `?saa=tuuli` tai `?saa=ukkonen` näyttää ja soittaa kokeilusään.

Suora linkki avaa halutun junan tai aseman, esimerkiksi [`#juna=ic27`](https://raidelintu.com/#juna=ic27) tai [`#asema=TPE`](https://raidelintu.com/#asema=TPE). Jaettuun linkkiin lisätään päivämäärä, joten vanha linkki ei avaa seuraavan päivän junaa. Jos juna on perillä, peruttu tai lähtemättä, sovellus kertoo sen.

Asetuksista voi valita kuvakulman, etäisyyden ja valon, piilottaa ilmakuvat, maaston muodot, puut, rakennukset, taivaan tai sään sekä rajata näkyviä junia. Vaakatilan koko ruudun painike pitää myös näytön päällä. iPhonessa selaimen palkit saa piiloon lisäämällä sivun Koti-valikkoon.

![Raidelintu puhelimella: juna ulkoa, ohjaamo ja Juna-paneeli](docs/puhelin.jpg)

## Arkkitehtuuri

Sovellus on tavallista JavaScriptiä ilman käyttöliittymäkehystä, ja se käännetään Vitellä. Selain hakee tiedot suoraan avoimista rajapinnoista. Tietokantaa, API-avaimia tai palvelinpuolen koodia ei ole.

```mermaid
flowchart LR
  DT["Digitraffic<br>sijainnit ja aikataulut"] --> M["Liikkeen laskenta<br>motion.js"]
  R["rails.bin<br>Väyläviraston rataverkko"] --> M
  M --> T["three.js<br>junat, rata ja puut"]
  FMI["Ilmatieteen laitos<br>sää ja magneettikenttä"] --> T
  K["OpenFreeMap, Kapsi<br>ja Terrain Tiles"] --> ML["MapLibre GL JS<br>kartta, maasto ja talot"]
  ML --> V["Yhteinen WebGL 2 -näkymä"]
  T --> V
```

three.js piirtää MapLibren omaan 3D-tasoon, joten junat, maasto ja rakennukset ovat samassa näkymässä.

## Liikkeen laskenta

Juna lähettää sijaintinsa yleensä noin kuuden sekunnin välein, ja sovellus hakee sijainnit viiden sekunnin välein. Tasainen liike syntyy näin:

1. **Sovitus raiteille.** Havainto kiinnitetään lähimpään raiteeseen enintään 90 metrin etäisyydeltä, ja havaintojen väliin etsitään reitti rataverkkoa pitkin. Jos lähellä ei ole raidetta, juna liikkuu suoraan havainnosta toiseen.
2. **Virheiden korjaus.** Paikallaan seisovan junan GPS-kohina ja vanhana toistuvat sijainnit ohitetaan. Jos juna osoittautuu olevan toisella raiteella, reitin vaihteet valitaan uudelleen aiemmasta havainnosta alkaen.
3. **Interpolointi.** Havaintojen väli lasketaan monotonisella Hermiten käyrällä junan ilmoittamista nopeuksista, joten juna ei liiku taaksepäin.
4. **Ennakointi.** Näyttöviive säätyy havaintojen saapumisviiveen mukaan välillä 0–15 sekuntia. Puuttuva matka arvioidaan nopeudesta ja jarrutuksesta. Jos uutta sijaintia ei tule, juna jatkaa viimeisellä nopeudellaan enintään 45 sekuntia ja hidastuu sen jälkeen.

Aikataulut ja kokoonpanot päivittyvät valitulle junalle 30 sekunnin ja lähellä kulkeville 90 sekunnin välein. Kartalla kaikkien junien tiedot haetaan 90 sekunnin ja kyydissä viiden minuutin välein.

## Piirto ja suorituskyky

- Junamallit, kiskot, ajolangat ja puut luodaan koodilla, joten 3D-mallitiedostoja ei ladata. Puut ja ajolankapylväät piirretään instansseina.
- Kyydissä tarkat ilmakuvat haetaan vain radan vierestä, noin 15 sekunnin ajomatkalta eteenpäin. Kuvat säilyvät selaimen välimuistissa enintään noin kuukauden ja vievät enintään noin 45 Mt. Jos kuvia ei saada, alta näkyy piirretty kartta.
- Koko maan kartta piirretään omasta, noin 33 kt:n tiedostosta, eikä kamera-ajon aikana haeta karttaa matkan varrelta.
- Äänitorven ääni (26 kt) ladataan vasta ohjaamossa, ja maaston korkeudet vasta lähennettäessä.
- Jokaisella haulla on aikaraja. Epäonnistunut haku yritetään uudelleen, ja puhelimen herätessä tai verkon palatessa tiedot haetaan heti.
- Hitaalla laitteella kartta piirretään epätarkempana, jotta liike pysyy sujuvana. Jos laitteessa on valittu liikkeen vähentäminen tai datan säästö, kamera-ajoja ei ole.

Avaus junan kyytiin kuluttaa dataa noin 2–3 Mt ensimmäisen puolen minuutin aikana. Kyydissä ilmakuvat kuluttavat noin 0,3 Mt kilometriä kohti, jos samaa rataa ei ole katsottu aiemmin, ja junatiedot noin 0,1 Mt minuutissa. Nopea loitonnus koko Suomen karttaan vie noin 2 Mt, ja matkan varrelle pysähtyminen enemmän. Sivua on testattu automaattisesti Chromella, myös puhelimen ruutukoossa. Sujuvuutta oikeilla puhelimilla ei ole vielä mitattu.

## Mikä on totta ja mikä kuvitusta

| Totta | Kuvitusta |
| --- | --- |
| Junien sijainnit ja nopeudet | Junamallien muodot ja väritykset |
| Aikataulut, myöhästymiset ja raiteet | Puiden paikat ja lajit metsäalueiden sisällä |
| Kokoonpanot, kun ne on ilmoitettu | Ajolankapylväiden paikat |
| Rataverkko, sähköistys ja maaston muodot | Talojen julkisivut (yksiväriset laatikot) |
| Ilmakuvat | Valaistujen talojen valinta yöllä |
| Auringon, kuun ja tähtien paikat, kuun vaihe | Kuun koko (noin nelinkertainen) |
| Pilvisyys, sade, sumu ja lumen syvyys lähimmiltä sääasemilta | Pilvien muodot ja tuulilasin pisarat |
| Magneettikentän häiriöt, joiden mukaan revontulet näytetään | Revontulien muoto ja väri. Mittaus ei takaa, että niitä näkyy paikan päällä |
| Äänitorven äänitys oikeasta junasta | Torvi on saksalainen ja sama kaikissa junissa |
| Sään äänet Suomessa tehdyistä äänityksistä, lähimpien sääasemien ja salamahavaintojen mukaan | Äänet eivät ole suoraan paikalta, ja jyrähdykset kuuluvat muutaman minuutin viiveellä |
| Kaupunkien sijainnit | Uudenvuodenyön ilotulitus (31.12. klo 18 – 1.1. klo 2), jonka saa pois asetuksista. Osoitteen lisä `?ilotulitus` näyttää sen muulloinkin |

Jos kokoonpanoa ei ole ilmoitettu, se arvioidaan junatyypin perusteella, ja arviosta kerrotaan junan tiedoissa. Junat näkyvät lähes reaaliajassa, ks. [Liikkeen laskenta](#liikkeen-laskenta).

## Yksityisyys

Sivulla ei ole evästeitä. Käyttötilastointi on toistaiseksi keskeytetty, kunnes kävijältä kysytään suostumus: sivu ei lähetä mittaustietoja Simple Analyticsille eikä omaan tilastoon ([`keruu/`](keruu/)). Asetukset ja katsotut ilmakuvat tallentuvat vain omaan selaimeen.

Selain hakee tiedot suoraan palveluista, joten ne näkevät IP-osoitteesi. Karttapalvelut näkevät myös, mitä aluetta katsot. Oma sijainti haetaan vain, kun valitset Lähimmät asemat ja annat luvan, eikä sitä tallenneta. Palvelut on lueteltu sovelluksen Tietoja-ikkunassa kohdassa "Mitä tietoja kävijästä välittyy?".

## Tunnetut rajoitukset

- Ilmakuvat tulevat Kapsin karttapalvelusta, jota ylläpitävät vapaaehtoiset. Ne voivat olla välillä poissa.
- Pitkissä tunneleissa sijainti voi puuttua. Silloin juna pysähtyy kartalla ja hyppää myöhemmin eteenpäin.
- Talot ovat laatikoita. Jos talon korkeutta ei ole kartta-aineistossa, se piirretään viiden metrin korkuisena. Radan päällä olevien rakennusten aukot ja laiturihallien pylväät on päätelty raiteiden paikoista. Sillat ja tunnelit seuraavat maanpintaa.
- Busseja, raitiovaunuja ja metroa ei ole.

## Viat ja ideat

Viat, ideat ja kysymykset voi kirjoittaa [GitHubin issue-sivulle](https://github.com/hokkanent/raidelintu/issues). Kerro viasta junan numero tai asema, kellonaika, laite ja selain. Kerro myös, jos kartta ei toimi kunnolla näppäimistöllä, ruudunlukijalla tai suurennetulla tekstillä. Myös aloittelijan kysymykset ovat tervetulleita. Keskustelussa ollaan ystävällisiä kaikille.

## Käytetyt rajapinnat

Selain käyttää seuraavia julkisia rajapintoja. Mikään niistä ei vaadi API-avainta. Kun sivu on taustalla, junatietojen haku on tauolla.

| Palvelu | Osoite | Mitä haetaan | Milloin |
| --- | --- | --- | --- |
| Digitraffic, REST | `rata.digitraffic.fi/api/v1/train-locations/latest/` | Junien sijainnit ja nopeudet | 5 sekunnin välein |
| Digitraffic, GraphQL | `rata.digitraffic.fi/api/v2/graphql/graphql` | Aikataulut, myöhästymiset ja kokoonpanot | Valittu juna 30 sekunnin, lähellä kulkevat 90 sekunnin ja muut kyydissä 5 minuutin välein |
| Digitraffic, REST | `rata.digitraffic.fi/api/v1/metadata/stations` | Asemien nimet ja sijainnit | Sivun avautuessa |
| Digitraffic, REST | `rata.digitraffic.fi/api/v1/live-trains/station/<asema>` | Asemalla pysähtyvät junat | Kun asema avataan |
| Ilmatieteen laitos, WFS | `opendata.fmi.fi/wfs` | Säähavainnot | 10 minuutin välein lähennettynä tai kyydissä |
| Ilmatieteen laitos, WFS | `opendata.fmi.fi/wfs` | Magneettikentän mittaukset (revontulet) | 5 minuutin välein pimeällä ja kirkkaalla säällä |
| Kapsi, WMS | `tiles.kartat.kapsi.fi/ortokuva` | Maanmittauslaitoksen ilmakuvat | Lähennettäessä ja kyydissä |
| OpenFreeMap, vektoriruudut | `tiles.openfreemap.org/planet` | Pohjakartta ja kartan fontit | Karttaa liikutettaessa |
| Terrain Tiles, kuvaruudut | `s3.amazonaws.com/elevation-tiles-prod/terrarium/` | Maaston korkeudet | Lähennettäessä |

Digitraffic-kutsuissa on otsake `Digitraffic-User: Raidelintu/1.0`, jolla sovellus kertoo nimensä palvelulle. Rajapintojen osoitteet ovat tiedostoissa `src/data.js`, `src/weather.js`, `src/aurora.js`, `src/photo.js`, `src/mapstyle.js` ja `src/heights.js`. Uusi palvelin on lisättävä myös `index.html`-tiedoston Content-Security-Policy-määritykseen, muuten selain estää haun.

## Kehittäminen

Tarvitset Node.js:n. Sovellus on kehitetty versiolla 22.

```sh
git clone https://github.com/hokkanent/raidelintu
cd raidelintu
npm install
npm run dev      # kehityspalvelin
npm test         # liikkeen, taivaan, sään, revontulien, uudelleenyhdistämisen, jakamisen, kallistuksen ja pyyhkijöiden testit
npm run build    # valmis sivu kansioon dist/
```

Käännös tekee myös jaettavien junien sivut, joten se tarvitsee verkkoyhteyden.

Osoitteen loppuun lisätty `?debug` tuo kartan tilan selaimen konsoliin nimellä `raidelintu`, ja `?revontulet` näyttää revontulet yötaivaalla mittauksista riippumatta.

### Tiedostot

| Tiedosto | Tehtävä |
| --- | --- |
| `src/main.js` | Käynnistys, junien tila, kamera ja nimilaput |
| `src/data.js` | Digitrafficin rajapinnat |
| `src/net.js`, `src/tiles.js` | Hakujen aikarajat ja uudelleenyhdistäminen, kartan ruudut |
| `src/zoomout.js` | Loitonnus koko Suomeen ja kamera-ajot |
| `src/overview.js` | Koko maan kevyt kartta |
| `src/motion.js` | Sijaintien sovitus raiteille ja liikkeen laskenta |
| `src/railgraph.js`, `src/railcodec.js` | Rataverkko, reitinhaku ja tiivis tiedostomuoto |
| `src/models.js` | Junamallit, kokoonpanot ja puiden muodot |
| `src/scene.js` | 3D-kerros: junat, kiskot, ajolangat, puut ja valot |
| `src/tilt.js` | Puhelimen kallistus katseen kääntönä |
| `src/interior.js` | Ohjaamon reunat |
| `src/wipers.js` | Ohjaamon pyyhkijät ja tuulilasin pisarat |
| `src/horn.js`, `src/horn.mp3` | Äänitorvi ja sen äänitys |
| `src/weathersound.js`, `src/lightning.js`, `src/sounds/` | Sään äänet ja salamahavainnot |
| `src/full.js` | Koko ruudun tila |
| `src/spill.js` | Matkustamon ikkunoista maastoon lankeava valo |
| `src/headlight.js` | Veturin etuvalojen keila radalla, maastossa ja puissa |
| `src/meeting.js` | Lyhyet valot, kun juna tulee vastaan |
| `src/mapstyle.js` | Pohjakartan ulkoasu |
| `src/env.js` | Värit ja valo auringon korkeuden, sään ja lumen mukaan |
| `src/sky.js` | Aurinko, kuu, tähdet ja pilvet |
| `src/aurora.js` | Revontulet mittausten mukaan |
| `src/weather.js` | Ilmatieteen laitoksen säähavainnot |
| `src/precip.js` | Sade, lumi ja sumu |
| `src/photo.js` | Ilmakuvat ja niiden välimuisti |
| `src/heights.js`, `src/png.js` | Maaston korkeudet, niiden purku ja ennakkolataus |
| `src/profile.js` | Maaston pehmennys ja tasainen ratapohja |
| `src/share.js` | Jaettavat linkit |
| `src/geo.js` | Etäisyyksien ja suuntien laskenta |
| `index.html` | Sivun runko, jakotiedot, rakenteinen data ja Tietoja-ikkuna |
| `public/llms.txt`, `public/sitemap.xml` | Tiivistelmä kielimalleille ja sivukartta |
| `src/ui.js`, `src/style.css` | Paneelit, haku ja asetukset |
| `public/data/stars.bin` | Tähdet, noin 1 200 kirkkainta (`scripts/build-stars.mjs`) |
| `public/data/suomi.json` | Koko maan kartta: vedet, rajat ja kaupungit (`scripts/build-overview.mjs`) |
| `public/data/rails.bin` | Rataverkko, noin 8 400 raidekilometriä |
| `public/data/profile.bin` | Radan tasoitettu korkeus (`scripts/build-profile.mjs`) |

### Rataverkon päivittäminen

```sh
node scripts/build-rails.mjs
node scripts/build-profile.mjs
```

Ensimmäinen skripti hakee raiteet, ajolangat ja tunnelit Väyläviraston rajapinnasta, liittää vaihteet toisiinsa ja kirjoittaa `public/data/rails.bin`-tiedoston. Latauksia säilytetään `.cache`-kansiossa. Tyhjennä se, kun haluat uudet tiedot.

Toinen skripti laskee radalle tasaisen korkeuden Terrain Tiles -aineistosta. Se on ajettava aina, kun `rails.bin` muuttuu.

### Julkaisu

Sivu julkaistaan Cloudflare Workersissa staattisina tiedostoina (`wrangler.jsonc`, otsakkeet `public/_headers`). Kun `main` muuttuu, Cloudflare suorittaa komennot `npm run build` ja `npx wrangler deploy`.

Käännös tekee myös sivut `juna/<tunnus>/` (esimerkiksi `juna/ic27/`), joista jaetun junan linkki saa esikatselunsa otsikon. GitHub Actions päivittää ne joka yö (`.github/workflows/junasivut.yml`), koska sama numero voi eri päivinä kulkea eri reittiä. Yöajo pyytää lopuksi Cloudflarea rakentamaan sivun uudelleen (salaisuus `CLOUDFLARE_DEPLOY_HOOK`). Se päivittää myös haaran `gh-pages`, joka on GitHub Pagesissa oleva varakopio.

Sama yöajo piirtää junien jakokuvat (`scripts/share-images.mjs`): junan numero, reitti raiteita pitkin ja junan malli. Kuvat ovat omassa haarassaan `jakokuvat`, jossa on aina vain yksi commit, jotta vanhat kuvat eivät kasvata repositoriota. Vain muuttuneet kuvat piirretään uudelleen. Pohjakartat ja junamallit ovat kansiossa `scripts/jakokuva`, ja ne tehdään uudelleen skriptillä `scripts/share-assets.mjs`.

## Lisenssi

Koodi on [MIT-lisenssillä](LICENSE): sitä saa käyttää, muokata ja jakaa, kun tekijänoikeusilmoitus säilyy mukana.

MIT-lisenssi ei koske tietoaineistoja, vaan niillä on omat, alla luetellut lisenssinsä, ja lähde on mainittava. Äänitorven äänitys `src/horn.mp3` on CC BY 4.0 -lisenssillä. Lähteen mainitseminen koskee myös tiedostoa `public/data/rails.bin`. Se on tehty Väyläviraston aineistosta ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fi)) katkaisemalla raiteet vaihteista, yksinkertaistamalla niiden muotoa ja lisäämällä tieto sähköistyksestä ja tunneleista. Tiedosto `public/data/suomi.json` on tehty OpenStreetMapin aineistosta yksinkertaistamalla, ja sitä koskee ODbL 1.0. Repositoriossa olevissa kuvakaappauksissa näkyy samoja aineistoja.

Teemu Hokkasen tekstejä ja kuvia tässä projektissa saa käyttää [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fi) -lisenssillä, kun hänet mainitaan. Tämä lisenssi ei koske nimeä Raidelintu, logoa eikä kuvissa näkyviä muiden aineistoja.

Kirjastojen ja fonttien lisenssit kootaan tiedostoon [licenses.txt](https://raidelintu.com/licenses.txt), kun sivu rakennetaan.

Raidelintu on kokeellinen harrasteprojekti, joka ei liity Fintrafficiin, Väylävirastoon eikä junayhtiöihin.

## Lähteet

Samat lähteet luetellaan sovelluksen Tietoja-ikkunassa kohdassa "Millä Raidelintu on tehty?".

### Aineistot

| Aineisto | Mihin sitä käytetään | Tekijä tai ylläpitäjä | Lisenssi |
| --- | --- | --- | --- |
| [Digitraffic, rautatieliikenne](https://www.digitraffic.fi/rautatieliikenne/) | Junien sijainnit, aikataulut, kokoonpanot ja asemat | Fintraffic | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fi) |
| [Väyläviraston avoin data](https://vayla.fi/vaylista/aineistot/avoindata) | Raiteet, ajolangat ja tunnelit (`public/data/rails.bin`), muokattu | Väylävirasto | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fi) |
| [Ortokuvat](https://www.maanmittauslaitos.fi/) 9/2024 (ajankohta Kapsin rajapinnan mukaan) | Ilmakuvat | Maanmittauslaitos, jakelu [Kapsi Internet-käyttäjät ry:n karttapalvelu](https://kartat.kapsi.fi/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fi) |
| [Säähavainnot](https://www.ilmatieteenlaitos.fi/avoin-data) | Pilvet, sade, sumu, tuuli, lämpötila ja lumen syvyys, muokattu | Ilmatieteen laitos | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fi) |
| [Magneettikentän mittaukset](https://www.ilmatieteenlaitos.fi/avoin-data) | Revontulien paikka ja voimakkuus, muokattu | Ilmatieteen laitos | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fi) |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | Pohjakartan tiedot: maasto, metsät, vedet, tiet, paikannimet ja talot, sekä koko maan kartta (`public/data/suomi.json`) ja kaupunkien sijainnit (`src/cities.js`), muokattu | © OpenStreetMapin tekijät | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) |
| [OpenMapTiles](https://openmaptiles.org/) | Pohjakartan ruutujen rakenne | © OpenMapTiles | [Koodi BSD-3-Clause, ulkoasu CC BY 4.0](https://github.com/openmaptiles/openmaptiles/blob/master/LICENSE.md) |
| [OpenFreeMap](https://openfreemap.org/) | Pohjakartan ruutujen ja kartan fonttien jakelu | OpenFreeMap | [Koodi MIT](https://github.com/hyperknot/openfreemap/blob/main/LICENSE.md) |
| [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) | Maaston korkeudet, muokattu: muotoja on pehmennetty ja radan kohta tasoitettu (`public/data/profile.bin`) | Tilezen Joerd, jakelu Amazon Web Services | Useita avoimia lähteitä, [luettelo ja ehdot](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) |
| [d3-celestial](https://github.com/ofrohn/d3-celestial) | Tähdet (`public/data/stars.bin`), muokattu | Olaf Frohn | BSD-3-Clause |
| [Train horn signal and drive by passing by](https://freesound.org/people/Garuda1982/sounds/543432/) | Äänitorven ääni (`src/horn.mp3`): Leipzigissa äänitetystä 63 sekunnista leikattu yksi töräys, äänenvoimakkuus tasattu, matala humina poistettu ja pakattu | Garuda1982, Freesound | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fi) |
| [Salamahavainnot](https://www.ilmatieteenlaitos.fi/avoin-data) | Ukkosen jyrähdysten ajoitus ja etäisyys, muokattu | Ilmatieteen laitos | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fi) |
| [Rain & Thunder](https://freesound.org/people/mikahiironniemi/sounds/426045/) | Sateen ja ukkosen äänet (`src/sounds/sade.mp3`, `ukkonen1–3.mp3`): Tampereella äänitetystä yhdeksästä minuutista leikattuja pätkiä, äänenvoimakkuus säädetty ja pakattu | mikahiironniemi, Freesound | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.fi) |
| [Tuuli lehdettömissä puissa](https://freesound.org/people/YleArkisto/sounds/262211/) | Tuulen ääni (`src/sounds/tuuli.mp3`): Lohjalla äänitetystä leikattu 23 sekuntia, äänenvoimakkuus säädetty ja pakattu | Yle Arkisto, Freesound | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fi) |

Terrain Tiles -aineiston pyytämä maininta Euroopan ja koko maailman korkeuksista: *Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers. ArcticDEM terrain data DEM(s) were created from DigitalGlobe, Inc., imagery and funded under National Science Foundation awards 1043681, 1559691, and 1542736. Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration. Global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey.*

### Kirjastot, fontit ja työkalut

| Tekniikka | Mihin sitä käytetään | Lisenssi |
| --- | --- | --- |
| [MapLibre GL JS](https://maplibre.org/) | Kartan, maaston ja talojen piirto | BSD-3-Clause |
| [three.js](https://threejs.org/) | Junat, rata, puut, taivas, sää ja ohjaamo | MIT |
| [SunCalc](https://github.com/mourner/suncalc) | Auringon ja kuun paikat | BSD-2-Clause |
| [Barlow](https://github.com/jpt/barlow) ja Barlow Semi Condensed, paketit [Fontsource](https://fontsource.org/) | Käyttöliittymän ja jakokuvien fontit | OFL-1.1 |
| [Noto Sans](https://notofonts.github.io/) | Kartan nimet, haetaan OpenFreeMapista | OFL-1.1 |
| [Vite](https://vite.dev/) | Sivun rakentaminen | MIT |
| [Playwright](https://playwright.dev/) | Jakokuvien piirto ja selaintestit | Apache-2.0 |
| [sharp](https://sharp.pixelplumbing.com/) | Jakokuvien pakkaus | Apache-2.0 |
| [Cloudflare Workers](https://developers.cloudflare.com/workers/static-assets/) ja GitHub Actions | Julkaisu ja junasivujen yöajo | Palvelu |
| [Simple Analytics](https://www.simpleanalytics.com/) | Kävijätilasto, skripti ladataan palvelusta | [Skripti ISC](https://github.com/simpleanalytics/scripts) |
| [Cloudflare D1](https://developers.cloudflare.com/d1/) | Oman käyttötilaston tietokanta | Cloudflaren palvelu |

Lisäksi käytetään selaimen omia rajapintoja, kuten WebGL 2 ja Web Audio. Kirjastojen omat riippuvuudet ja täydet lisenssitekstit ovat tiedostossa [licenses.txt](https://raidelintu.com/licenses.txt).

## Tekijä

**Teemu Hokkanen**, Raidelinnun suunnittelija ja tekijä.

[GitHub](https://github.com/hokkanent) · [LinkedIn](https://www.linkedin.com/in/teemuhokkanen) · [teemuhokkanen.com](https://teemuhokkanen.com)
