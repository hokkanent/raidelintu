# Raidelintu – Suomen junat reaaliajassa 3D-kartalla

[![Raidelintu: Suomen junat reaaliajassa 3D-kartalla](public/og.jpg)](https://raidelintu.com/)

**Kokeile: https://raidelintu.com/**

Raidelintu on kevyt junakartta, joka näyttää Suomen junat reaaliajassa 3D-kartalla. Kartalta näkee, missä juna on ja kuinka paljon se on myöhässä. Junaa voi seurata ulkoa tai ohjaamosta.

Kartta toimii puhelimen ja tietokoneen selaimessa. Se on ilmainen, eikä se vaadi asennusta tai kirjautumista.

*In English: Raidelintu is a free, live 3D map of trains in Finland that runs in the browser. Pick a train and ride along from outside or in the cab, under the real sky and weather. It is open source and built with MapLibre GL JS, three.js and open data. The interface is in Finnish.*

> **Tämä on kokeellinen projekti.** Kartta voi muuttua, toimia väärin tai olla poissa käytöstä ilman ennakkoilmoitusta. Tarkista matkasi aikataulut aina junayhtiöltä.

Nimi tulee siitä, että raiteita katsotaan lintuperspektiivistä. Sovelluksen innoittajana on ollut Matt Timmermansin tekemä [OVNL](https://ovnl.matttimmermans.com).

**Sisältö:** [Mihin sitä voi käyttää](#mihin-sitä-voi-käyttää) · [Käyttö](#käyttö) · [Mikä on totta ja mikä kuvitusta](#mikä-on-totta-ja-mikä-kuvitusta) · [Datankulutus](#datankulutus) · [Yksityisyys](#yksityisyys) · [Tunnetut rajoitukset](#tunnetut-rajoitukset) · [Viat ja ideat](#viat-ja-ideat) · [Miten se toimii](#miten-se-toimii) · [Kehittäminen](#kehittäminen) · [Lisenssi](#lisenssi) · [Lähteet](#lähteet)

## Mihin sitä voi käyttää

- Voit katsoa, missä oma tai ystävän juna on ja kuinka paljon se on myöhässä.
- Voit jakaa linkin junasta, jolla matkustat. Muut voivat silloin seurata sitä kartalta.
- Näet myös tavarajunat ja vaihtotyöt sekä junien nopeudet ja kokoonpanot.
- Voit katsoa ohjaamosta, miltä radan varrella näyttää. Sää on lähimmiltä sääasemilta ja valo auringon oikean paikan mukaan.
- Voit käyttää koodia pohjana omalle kartalle. Se on julkaistu MIT-lisenssillä, ja [käytetyt rajapinnat](#käytetyt-rajapinnat) on lueteltu alempana.

## Käyttö

1. Avaa [Raidelintu](https://raidelintu.com/).
2. Sivu avautuu koko Suomen kartalta, ja kamera laskeutuu satunnaisen junan luo. Napautus ohittaa kamera-ajon. Nuolilla pääsee seuraavaan ja edelliseen junaan.
3. Paina **Juna**, kun etsit tiettyä junaa tai asemaa, lähimpiä asemia tai koko maan karttaa.
4. Painikkeella **Ohjaamo** siirryt ohjaamoon ja painikkeella **Ulkoa** takaisin.
5. Kosketa toista junaa, niin näet hetken sen tunnuksen ja reitin. Painikkeella **Hyppää kyytiin** vaihdat siihen. Samat junat ovat luettelona kohdassa **Juna** > **Junat lähellä**.

Yksittäiseen junaan tai asemaan voi myös viitata suoralla linkillä, esimerkiksi [`#juna=ic27`](https://raidelintu.com/#juna=ic27) tai [`#asema=TPE`](https://raidelintu.com/#asema=TPE). Näppäin `/` avaa haun, ja `Esc` sulkee paneelin. Kyydissä kameraa voi kääntää nuolinäppäimillä ja etäisyyttä muuttaa näppäimillä `+` ja `-`.

### Junat ja asemat

Kaukojunat ovat vihreitä, lähijunat violetteja ja muut junat harmaita. Keltainen reunus tarkoittaa, että juna on vähintään viisi minuuttia myöhässä. Juna näkyy kartalla, kun siitä saadaan sijainti.

Kyydissä alapalkissa näkyvät koko ajan junan numero, nopeus, seuraava asema ja myöhästyminen. Tietoja napauttamalla näkee reitin, pysähdykset, raiteet ja kokoonpanon. Asemaa napauttamalla näkee kaikki siellä pysähtyvät junat, kulkusuunnasta riippumatta.

Kyydissä on jaa-painike. Linkki vie juuri tämän päivän junaan, ja matkustajajunan linkin esikatselussa näkyvät junan numero, reitti ja kuva. Jos juna on jo perillä, peruttu tai ei ole vielä lähtenyt, linkki kertoo sen eikä vie satunnaiseen junaan.

![Tampereen asema ilmakuvan ja 3D-talojen kanssa](docs/tampere.jpg)

### Kyydissä

- Ulkoa kameraa kierretään junan ympäri vetämällä. Etäisyyttä muutetaan nipistämällä tai hiiren rullalla, junan vierestä koko Suomen karttaan asti. Kaukana vetäminen siirtää karttaa, ja painike **Kyytiin** palauttaa junan luo. Kuvakulman ja etäisyyden voi valita myös asetusten painikkeilla.
- Kun juna vaihtuu, kamera laskeutuu uuden junan luo koko Suomen yltä, jotta näkee, missä juna kulkee. Alle 40 kilometrin päässä olevaan junaan siirrytään suoraan. Jos laitteessa on valittu liikkeen vähentäminen tai datan säästö, kamera-ajoja ei ole.
- Ohjaamosta näkee radan kuljettajan paikalta. Siellä on painikkeet pyyhkijöille ja äänitorvelle. Torvi soi niin kauan kuin painiketta pitää pohjassa, mutta puhelimen äänetön tila voi mykistää sen. Vesi- ja lumisateella tuulilasiin tulee pisaroita.

Ohjaamossa katsetta käännetään vetämällä. Puhelimella katseen voi kytkeä seuraamaan myös laitteen kallistusta.

![Raidelintu puhelimella: juna ulkoa, ohjaamo ja Juna -paneeli](docs/puhelin.jpg)

### Kun yhteys katkeaa

Alapalkissa lukee koko ajan, ovatko tiedot ajan tasalla. Jos yhteys katkeaa tai jokin palvelu ei vastaa, Raidelintu yhdistää itse uudelleen. Sivua ei tarvitse ladata uudelleen.

### Sää, valo ja asetukset

Aurinko, kuu ja tähdet ovat kartalla oikeilla paikoillaan. Pilvet, sade, lumisade, sumu ja lumipeite tulevat lähimmiltä sääasemilta. Revontulet näkyvät pimeällä taivaalla siellä, missä Ilmatieteen laitos mittaa maan magneettikentässä häiriöitä. Pimeällä junilla on etuvalot, jotka vaihtuvat lyhyiksi toisen junan tullessa vastaan, ja matkustamon ikkunoista tulee valoa radan varteen.

Asetuksissa voi

- valita kuvakulman ja etäisyyden
- valita valoksi aamun, päivän, illan tai yön
- poistaa näkyvistä taivaan, sään, ilmakuvat, maaston muodot, puut ja rakennukset
- näyttää vain kaukojunat, lähijunat tai yli viisi minuuttia myöhässä olevat junat.

![Helsingin asema yöllä](docs/helsinki-yo.jpg)

### Puhelin vaaka-asennossa

Vaakatilassa tiedot ja painikkeet ovat yhdellä rivillä ruudun alareunassa. Koko ruudun painike piilottaa muut painikkeet ja junan tiedot ja pitää näytön päällä. Sama painike tuo ne takaisin. iPhonessa selaimen palkit saa piiloon lisäämällä sivun Safarin jakovalikosta Koti-valikkoon.

![Ohjaamo puhelimen vaakatilassa](docs/vaaka.jpg)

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

Jos kokoonpanoa ei ole ilmoitettu, se arvioidaan junatyypin perusteella, ja arviosta kerrotaan junan tiedoissa. Junat näkyvät lähes reaaliajassa: viimeisen sijainnin jälkeinen liike arvioidaan junan nopeudesta.

## Datankulutus

Avaus junan kyytiin vie noin 2–3 Mt ensimmäisen puolen minuutin aikana. Kyydissä ilmakuvat kuluttavat dataa noin 0,3 Mt kilometriä kohti, jos samaa rataa ei ole katsottu aiemmin. Junatiedot kuluttavat noin 0,1 Mt minuutissa. Nopea loitonnus junasta koko Suomen karttaan vie noin 2 Mt, ja pysähtyminen matkan varrella enemmän. Koko maan kuva piirretään omasta 33 kt:n tiedostosta, eikä kamera-ajon aikana haeta karttaa matkan varrelta. Maaston korkeudet ladataan vasta lähennettäessä.

Hitaalla laitteella kartta piirretään epätarkempana, jotta liike pysyy sujuvana. Sivua on testattu Chromella automaattisesti, myös puhelimen kokoisena. Sujuvuutta oikeilla puhelimilla ei ole vielä mitattu.

## Yksityisyys

Sivulla ei ole evästeitä. Käyntejä ja sovelluksen käyttöä (esimerkiksi seurattu juna, ohjaamo ja jakaminen) mitataan [Simple Analytics](https://www.simpleanalytics.com/) -palvelulla, joka ei tunnista kävijää eikä tallenna IP-osoitetta. Myös Do Not Track -asetusta käyttävien käynnit lasketaan. Asetukset ja katsotut ilmakuvat tallentuvat vain omaan selaimeen.

Selain hakee tiedot suoraan palveluista, joten ne näkevät IP-osoitteesi. Karttapalvelut näkevät myös, mitä aluetta katsot. Oma sijainti haetaan vain, kun valitset Lähimmät asemat ja annat luvan, eikä sitä tallenneta. Palvelut on lueteltu sovelluksen Tietoja-ikkunassa kohdassa "Mitä tietoja kävijästä välittyy?".

## Tunnetut rajoitukset

- Ilmakuvat tulevat Kapsin karttapalvelusta, jota ylläpitävät vapaaehtoiset. Ne voivat olla välillä poissa.
- Pitkissä tunneleissa sijainti voi puuttua. Silloin juna pysähtyy kartalla ja hyppää myöhemmin eteenpäin.
- Talot ovat laatikoita. Jos talon korkeutta ei ole kartta-aineistossa, se piirretään viiden metrin korkuisena. Radan päällä olevien rakennusten aukot ja laiturihallien pylväät on päätelty raiteiden paikoista. Sillat ja tunnelit seuraavat maanpintaa.
- Busseja, raitiovaunuja ja metroa ei ole.

## Viat ja ideat

Viat, ideat ja kysymykset voi kirjoittaa [GitHubin issue-sivulle](https://github.com/hokkanent/raidelintu/issues). Kerro viasta junan numero tai asema, kellonaika, laite ja selain. Kerro myös, jos kartta ei toimi kunnolla näppäimistöllä, ruudunlukijalla tai suurennetulla tekstillä. Myös aloittelijan kysymykset ovat tervetulleita. Keskustelussa ollaan ystävällisiä kaikille.

## Miten se toimii

Sivu on pelkkiä staattisia tiedostoja. Omaa palvelinta, tietokantaa tai API-avaimia ei ole, vaan selain hakee tiedot suoraan avoimista rajapinnoista.

1. Sijainnit haetaan viiden sekunnin välein. Yksi juna lähettää uuden sijainnin yleensä noin kuuden sekunnin välein.
2. Jokainen sijainti kiinnitetään lähimpään raiteeseen, ja sijaintien väliin etsitään reitti rataverkkoa pitkin. Vaihteessa poikkeamisella on pieni hinta, jotta juna ei siirtyile raiteelta toiselle.
3. Liike sijaintien välillä lasketaan junan ilmoittamista nopeuksista niin, ettei juna peruuta. Junat näytetään enintään muutaman sekunnin viiveellä, ja viimeisimmän sijainnin jälkeinen matka ennakoidaan nopeudesta ja jarrutuksesta.
4. Valitun junan aikataulu ja kokoonpano päivittyvät 30 sekunnin välein, lähellä kulkevien junien 90 sekunnin välein. Kyydissä kaikkien muiden junien tiedot haetaan viiden minuutin välein, kartalla 90 sekunnin välein.
5. MapLibre GL JS piirtää kartan, maaston ja talot. three.js piirtää samaan kuvaan junat, kiskot, ajolangat ja puut. Junamallit luodaan koodilla, joten mallitiedostoja ei ladata.
6. Ilmakuvat tulevat näkyviin lähennettäessä, ja tarkan kuvan alla on aina karkeampi kuva. Kyydissä tarkat kuvat haetaan vain radan vierestä, noin 15 sekunnin ajomatkalta eteenpäin. Kuvat säilyvät laitteella noin kuukauden ja vievät enintään noin 45 Mt. Jos kuvia ei saada, alta näkyy piirretty kartta.
7. Auringon, kuun ja tähtien paikat lasketaan selaimessa. Säähavainnot haetaan 10 minuutin välein ja vain lähennettynä tai kyydissä. Haku koskee aina koko Suomea, joten se ei kerro, mitä aluetta katsot. Yhden haun koko on noin 28 kt.
8. Revontulia varten haetaan Ilmatieteen laitoksen magneettikenttämittaukset viiden minuutin välein, noin 24 kt kerralla, ja vain pimeällä, kun taivas ei ole pilvessä. Mitä enemmän kenttä vaihtelee kymmenen minuutin aikana, sitä kirkkaampina revontulet piirretään. Raja-arvot ovat oma arvio 180 mittaushetken perusteella.
9. Jokaisella haulla on aikaraja, ja epäonnistunut haku yritetään itse uudelleen. Kun puhelin herää tai verkko palaa, tiedot haetaan heti.
10. Äänitorven ääni (26 kt) ladataan vasta, kun ohjaamo avataan.

### Käytetyt rajapinnat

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

Kehittämiseen tarvitaan Node.js. Sovellus on kehitetty versiolla 22.

```sh
git clone https://github.com/hokkanent/raidelintu
cd raidelintu
npm install
npm run dev      # kehityspalvelin
npm test         # liikkeen, taivaan, sään, revontulien, uudelleenyhdistämisen, jakamisen, kallistuksen ja pyyhkijöiden testit
npm run build    # valmis sivu kansioon dist/
```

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

Sivu julkaistaan Cloudflare Workersissa staattisina tiedostoina (`wrangler.jsonc`). Kun `main` muuttuu, Cloudflare ajaa `npm run build` ja `npx wrangler deploy`.

Käännös tekee myös sivut `juna/<tunnus>/` (esimerkiksi `juna/ic27/`), joista jaetun junan linkki saa esikatselunsa otsikon. GitHub Actions päivittää ne joka yö (`.github/workflows/junasivut.yml`), koska sama numero voi eri päivinä kulkea eri reittiä. Yöajo pyytää lopuksi Cloudflarea rakentamaan sivun uudelleen (salaisuus `CLOUDFLARE_DEPLOY_HOOK`). Se päivittää myös haaran `gh-pages`, joka on GitHub Pagesissa oleva varakopio.

Sama yöajo piirtää junien jakokuvat (`scripts/share-images.mjs`): junan numero, reitti raiteita pitkin ja junan malli. Kuvat ovat omassa haarassaan `jakokuvat`, jossa on aina vain yksi commit, jotta vanhat kuvat eivät kasvata repositoriota. Vain muuttuneet kuvat piirretään uudelleen. Pohjakartat ja junamallit ovat kansiossa `scripts/jakokuva`, ja ne tehdään uudelleen skriptillä `scripts/share-assets.mjs`.

## Lisenssi

Koodi on [MIT-lisenssillä](LICENSE): sitä saa käyttää, muokata ja jakaa, kun tekijänoikeusilmoitus säilyy mukana.

MIT-lisenssi ei koske tietoaineistoja, vaan niillä on omat, alla luetellut lisenssinsä, ja lähde on mainittava. Äänitorven äänitys `src/horn.mp3` on CC BY 4.0 -lisenssillä. Lähteen mainitseminen koskee myös tiedostoa `public/data/rails.bin`. Se on tehty Väyläviraston aineistosta ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fi)) katkaisemalla raiteet vaihteista, yksinkertaistamalla niiden muotoa ja lisäämällä tieto sähköistyksestä ja tunneleista. Tiedosto `public/data/suomi.json` on tehty OpenStreetMapin aineistosta yksinkertaistamalla, ja sitä koskee ODbL 1.0. Repositoriossa olevissa kuvakaappauksissa näkyy samoja aineistoja.

Teemu Hokkasen tekstit ja kuvat tässä projektissa saa käyttää [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fi) -lisenssillä, kun Teemu Hokkanen mainitaan. Tämä lisenssi ei koske nimeä Raidelintu, logoa eikä kuvissa näkyviä muiden aineistoja.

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
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | Pohjakartan tiedot: maasto, metsät, vedet, tiet, paikannimet ja talot, sekä koko maan kartta (`public/data/suomi.json`), muokattu | © OpenStreetMapin tekijät | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) |
| [OpenMapTiles](https://openmaptiles.org/) | Pohjakartan ruutujen rakenne | © OpenMapTiles | [Koodi BSD-3-Clause, ulkoasu CC BY 4.0](https://github.com/openmaptiles/openmaptiles/blob/master/LICENSE.md) |
| [OpenFreeMap](https://openfreemap.org/) | Pohjakartan ruutujen ja kartan fonttien jakelu | OpenFreeMap | [Koodi MIT](https://github.com/hyperknot/openfreemap/blob/main/LICENSE.md) |
| [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) | Maaston korkeudet, muokattu: muotoja on pehmennetty ja radan kohta tasoitettu (`public/data/profile.bin`) | Tilezen Joerd, jakelu Amazon Web Services | Useita avoimia lähteitä, [luettelo ja ehdot](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) |
| [d3-celestial](https://github.com/ofrohn/d3-celestial) | Tähdet (`public/data/stars.bin`), muokattu | Olaf Frohn | BSD-3-Clause |
| [Train horn signal and drive by passing by](https://freesound.org/people/Garuda1982/sounds/543432/) | Äänitorven ääni (`src/horn.mp3`): Leipzigissa äänitetystä 63 sekunnista leikattu yksi töräys, äänenvoimakkuus tasattu, matala humina poistettu ja pakattu | Garuda1982, Freesound | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fi) |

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

Lisäksi käytetään selaimen omia rajapintoja, kuten WebGL 2 ja Web Audio. Kirjastojen omat riippuvuudet ja täydet lisenssitekstit ovat tiedostossa [licenses.txt](https://raidelintu.com/licenses.txt).
