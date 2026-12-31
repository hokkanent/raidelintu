// Vie oman tilaston CSV-tiedostoon. Käyttö: node keruu/vie.mjs [tiedosto]. Vaatii wrangler-kirjautumisen.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { TAPAHTUMAT } from './sanasto.js';

const BASE = ['id', 'aika', 'paiva', 'tunti', 'nimi', 'laite', 'sanasto'];
const FIELDS = [...new Set([...Object.values(TAPAHTUMAT).flatMap(t => Object.keys(t.kentat)), 'tapahtuma', 'kentat'])];
// Kaavaksi tulkittava alku neutraloidaan, koska kuka tahansa voi lähettää tekstiä keruuseen.
const cell = v => { let s = String(v ?? ''); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
export const csv = rows => [[...BASE, ...FIELDS], ...rows.map(r => { const d = JSON.parse(r.tiedot); return [...BASE.map(k => r[k]), ...FIELDS.map(k => d[k])]; })].map(l => l.map(cell).join(',')).join('\n') + '\n';

if (process.argv[1]?.endsWith('vie.mjs')) {
  const all = [];
  for (let last = 0; ;) { // erissä, jottei yksi vastaus kasva liian suureksi
    const out = execFileSync('npx', ['wrangler', 'd1', 'execute', 'raidelintu-tilasto', '--remote', '--json', '--command', `SELECT * FROM tapahtumat WHERE id > ${last} ORDER BY id LIMIT 5000`], { encoding: 'utf8', maxBuffer: 1 << 28 });
    const rows = JSON.parse(out)[0].results; all.push(...rows); if (rows.length < 5000) break; last = rows.at(-1).id;
  }
  const file = process.argv[2] || 'tilasto.csv'; fs.writeFileSync(file, csv(all)); console.log(`${all.length} riviä -> ${file}`);
}
