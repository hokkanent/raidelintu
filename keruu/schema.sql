CREATE TABLE IF NOT EXISTS tapahtumat (
  id INTEGER PRIMARY KEY,
  aika TEXT NOT NULL, -- UTC, ISO 8601
  paiva TEXT NOT NULL, -- Suomen aikaa
  tunti INTEGER NOT NULL,
  nimi TEXT NOT NULL,
  laite TEXT NOT NULL,
  sanasto INTEGER NOT NULL,
  tiedot TEXT NOT NULL
);
CREATE VIEW IF NOT EXISTS seurannat AS SELECT aika, paiva, tunti, laite,
  tiedot->>'juna' AS juna, tiedot->>'linja' AS linja, tiedot->>'mista' AS mista, tiedot->>'minne' AS minne,
  tiedot->>'alku' AS alku, tiedot->>'loppu' AS loppu, tiedot->>'sekunnit' AS sekunnit, tiedot->>'tapa' AS tapa,
  tiedot->>'ohjaamo' AS ohjaamo, tiedot->>'taivas' AS taivas, tiedot->>'sade' AS sade, tiedot->>'lampo' AS lampo
  FROM tapahtumat WHERE nimi = 'seuranta';
CREATE VIEW IF NOT EXISTS kaynnit AS SELECT aika, paiva, tunti, laite,
  tiedot->>'lahde' AS lahde, tiedot->>'kanava' AS kanava, tiedot->>'kampanja' AS kampanja, tiedot->>'kieli' AS kieli
  FROM tapahtumat WHERE nimi = 'kaynti';
