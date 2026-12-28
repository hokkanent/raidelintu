// Piirtää jokaiselle matkustajajunalle jakokuvan <numero>.jpg: numero, reitti kartalla ja junan malli.
// Vain muuttuneet piirretään. index.json muistaa, millä tiedoilla kuva on tehty ja milloin juna viimeksi oli aikataulussa.
// Käyttö: node scripts/share-images.mjs <kansio>
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { RailGraph } from '../src/railgraph.js';
import { decodeRails } from '../src/railcodec.js';
import { get, day, timetable } from './timetable.mjs';
import { mercY, mercLat } from './mercator.mjs';

const VERSION = 2, KEEP_DAYS = 30; // VERSION kasvaa, kun kuvan ulkoasu muuttuu: silloin kaikki piirretään uudelleen
const out = process.argv[2]; if (!out) throw new Error('Anna kansio');
const root = new URL('..', import.meta.url).pathname, A = root + 'scripts/jakokuva/';
process.env.FONTCONFIG_FILE = A + 'fonts.conf'; // asetettava ennen sharpin latausta
const sharp = (await import('sharp')).default;

// ---------- reitti rataverkkoa pitkin ----------
const graph = new RailGraph(decodeRails(new Uint8Array(fs.readFileSync(root + 'public/data/rails.bin'))));
class Heap {
  a = [];
  push(c, v) { const a = this.a; let i = a.push([c, v]) - 1; while (i) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() { const a = this.a, t = a[0], l = a.pop(); if (a.length) { a[0] = l; for (let i = 0; ;) { let m = i, x = 2 * i + 1; if (x < a.length && a[x][0] < a[m][0]) m = x; if (++x < a.length && a[x][0] < a[m][0]) m = x; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return t; }
}
function snap(s) { const n = graph.nearest(s.lon, s.lat, 900)[0]; if (!n) return null; const e = graph.edges[n.e]; return n.s < e.len / 2 ? e.a : e.b; }
function path(a, b) {
  const D = new Map([[a, 0]]), P = new Map(), h = new Heap(), done = new Set(); h.push(0, a);
  while (h.a.length) {
    const [c, n] = h.pop(); if (done.has(n)) continue; done.add(n); if (n === b) break; if (c > 150e3) return null;
    for (const k of graph.nodes[n]) { const e = graph.edges[k >> 1], m = k & 1 ? e.a : e.b, d = c + e.len; if (d < (D.get(m) ?? Infinity)) { D.set(m, d); P.set(m, k); h.push(d, m); } }
  }
  if (!D.has(b)) return null; const r = [];
  for (let n = b; n !== a;) { const k = P.get(n), e = graph.edges[k >> 1]; r.unshift(k & 1 ? [...e.pts].reverse() : e.pts); n = k & 1 ? e.b : e.a; }
  return r.flat();
}
const legs = new Map();
function route(stops) {
  return stops.slice(1).flatMap((q, i) => {
    const p = stops[i], k = [p.lon, p.lat, q.lon, q.lat].join(); if (!legs.has(k)) { const a = snap(p), b = snap(q); legs.set(k, (a !== null && b !== null && a !== b && path(a, b)) || [[p.lon, p.lat], [q.lon, q.lat]]); }
    return legs.get(k);
  });
}

// ---------- junan malli ----------
const EMU = ['Sm2', 'Sm3', 'Sm4', 'Sm5', 'Sm6', 'Sm7', 'Dm12'];
function spriteOf(t, comp) {
  const s = comp?.journeySections[0]; if (!s?.locomotives.length) return null;
  const locos = s.locomotives.map(l => l.locomotiveType === 'Sm1' ? 'Sm2' : l.locomotiveType), emu = locos.find(l => EMU.includes(l)); if (emu) return emu.toLowerCase();
  const wagons = [...s.wagons].sort((a, b) => a.location - b.location), types = wagons.map(w => w.wagonType || ''), k = /^Sr[123]$/.test(locos[0]) ? locos[0].toLowerCase() : 'diesel';
  if (t.type === 'PYO') return 'yo-' + k;
  if (/^Edo/.test(types[0]) && wagons[0].location < Math.min(...s.locomotives.map(l => l.location))) return 'ohjausvaunu';
  return (types.some(x => /^(Ed|ERd|CEd)/.test(x)) ? 'ic2-' : 'ic1-') + k;
}
const guess = t => ({ S: 'sm3', HDM: 'dm12', PYO: 'yo-sr2', IC: 'ic2-sr2', H: 'ic1-sr1', MV: 'sm3' }[t.type] || ('DRTZGOH'.includes(t.line || '-') ? 'sm4' : 'sm5'));

// ---------- kuva ----------
const W = 1200, H = 630, meta = JSON.parse(fs.readFileSync(A + 'kartat.json')), bases = {}, sprites = {};
for (const n in meta) bases[n] = await sharp(A + n + '.webp', { limitInputPixels: false }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const sprite = async n => (sprites[n] ||= await sharp(A + n + '.webp').png().toBuffer());
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Ilman fonttia tekstit piirtyisivät tyhjinä laatikkoina, joten se tarkistetaan ennen kuin mitään kirjoitetaan.
{
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="120"><text x="10" y="90" font-family="Barlow" font-size="92" font-weight="700">Jyväskylä</text></svg>`, { info } = await sharp(Buffer.from(svg)).trim().toBuffer({ resolveWithObject: true });
  if (Math.abs(info.width - 402) > 12) throw new Error(`Barlow-fontti ei lataudu (leveys ${info.width})`);
}
/** Karttarajaus, jossa reitti täyttää kuvan oikean puolen. */
function view(line) {
  const xs = line.map(p => p[0] / 360), ys = line.map(p => mercY(p[1])), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const fit = Math.min(320 / (x1 - x0 || 1e-9), 470 / (y1 - y0 || 1e-9));
  for (const n of ['metro', 'etela', 'suomi']) {
    const m = meta[n], S = 512 * 2 ** m.z, s = Math.min(fit, S * 1.7), k = S / s, w = W * k, h = H * k;
    const left = (x0 + x1) / 2 * S - 860 * k - m.x, top = (y0 + y1) / 2 * S - 310 * k - m.y;
    // Vasen laita jää tekstin taustan alle, joten kartta saa loppua siellä kesken.
    if (n === 'suomi' || (left + 480 * k >= 0 && top >= 0 && left + w <= m.w && top + h <= m.h && k < 3)) return { n, s, k, left, top, w, h, at: ([lon, lat]) => [(lon / 360 * S - m.x - left) / k, (mercY(lat) * S - m.y - top) / k] };
  }
}
/** Pohjakartat ovat vihreän sävyisiä, joten ne sävytetään ilmeen tummansiniseen. */
const tint = async b => sharp(b.data, { raw: b.info }).recomb([[.45,.2,.2],[.3,.45,.25],[.3,.3,1.05]]).linear(1.05, 0).raw().toBuffer({ resolveWithObject: true });
async function background(v) {
  const { data, info } = bases[v.n], x = Math.round(v.left), y = Math.round(v.top), w = Math.round(v.w), h = Math.round(v.h);
  const l = Math.max(0, x), t = Math.max(0, y), r = Math.min(info.width, x + w), b = Math.min(info.height, y + h);
  const cut = await sharp(data, { raw: info }).extract({ left: l, top: t, width: r - l, height: b - t }).extend({ left: l - x, top: t - y, right: x + w - r, bottom: y + h - b, background: '#0E1A33' }).raw().toBuffer({ resolveWithObject: true });
  return tint(await sharp(cut.data, { raw: cut.info }).resize(W, H, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true }));
}
/** Päätepisteen nimi: poispäin reitistä, ei junan eikä otsikon päälle. */
function dot(p, text, other) {
  const w = text.length * 15.5 + 34, west = p[0] < other[0], right = p[0] + w <= W - 12, left = p[0] - w > (p[1] > 400 ? 685 : 565);
  const side = west ? (left ? -1 : p[1] > 400 && right ? 1 : 0) : right ? 1 : left ? -1 : 0;
  const x = side * 26, y = side ? 11 : p[1] > other[1] && p[1] < H - 70 ? 50 : -28, a = ['end', 'middle', 'start'][side + 1];
  return `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="12" fill="#F4F7FC" stroke="#0E1A33" stroke-width="5"/><text x="${(p[0] + x).toFixed(1)}" y="${(p[1] + y).toFixed(1)}" text-anchor="${a}" font-size="32" font-weight="600" fill="#F4F7FC" stroke="#0E1A33" stroke-width="7" paint-order="stroke">${esc(text)}</text>`;
}
async function draw(t, stops, sp, file) {
  const line = route(stops), v = view(line), pts = []; for (const p of line.map(v.at)) { const l = pts[pts.length - 1]; if (!l || Math.hypot(p[0] - l[0], p[1] - l[1]) > 1.2) pts.push(p); }
  const a = v.at([stops[0].lon, stops[0].lat]), b = v.at([stops[stops.length - 1].lon, stops[stops.length - 1].lat]), d = 'M' + pts.map(p => p.map(x => x.toFixed(1)).join(' ')).join('L');
  const bw = t.label.length * 33 + 52, fs1 = Math.min(92, 874 / Math.max(t.from.length + 1, t.to.length)), [bg, fg] = t.cat === 'Commuter' ? ['#a566c4', '#fff'] : ['#00a651', '#04150c'];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="Barlow"><defs><linearGradient id="g"><stop offset="0" stop-color="#0E1A33"/><stop offset=".42" stop-color="#0E1A33" stop-opacity=".96"/><stop offset=".64" stop-color="#0E1A33" stop-opacity="0"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/>
<path d="${d}" fill="none" stroke="#0E1A33" stroke-width="18" stroke-linejoin="round" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#4fd48b" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"/>${dot(a, t.from, b)}${dot(b, t.to, a)}
<rect x="60" y="56" width="${bw}" height="88" rx="16" fill="${bg}"/><text x="${60 + bw / 2}" y="122" text-anchor="middle" font-size="64" font-weight="700" fill="${fg}">${esc(t.label)}</text><g transform="translate(${84 + bw} 66) scale(0.08158) translate(-40 0)"><path d="M60 740H204L255.4 498H337.4L428 740H590L469.6 450C527 434 572.3 400 604.2 344C675.9 336 723.3 348 746.1 410C786.1 288 750.5 220 702.5 192C676 100 600.8 40 478.8 40H208.8ZM2014.8 40Q2009.8 40 2006 43.5Q2002.2 47 2000.8 52L1955.6 266Q1954.3 269 1952.2 270Q1951.4 270.4 1950.8 270.2Q1949.8 269.9 1949.4 268Q1919.9 218 1850.9 218Q1780.9 218 1724.5 255.5Q1668.1 293 1632.4 357Q1604.7 409 1588.3 481Q1580.7 521 1579 539Q1576.1 572 1579.4 602Q1586.3 670 1626.8 709Q1667.3 748 1735.3 748Q1806.3 748 1858.2 693Q1861.7 690.3 1863.1 691.1Q1864.3 691.8 1864 695L1857.1 728Q1855.6 733 1858.3 736.5Q1861 740 1866 740H1980Q1985 740 1988.8 736.5Q1992.6 733 1994.1 728L2137.8 52Q2139.2 47 2136.5 43.5Q2133.8 40 2128.8 40ZM1181.1 226Q1176.1 226 1172.3 229.5Q1168.5 233 1167.1 238L1159.7 275Q1158.4 279 1156.9 279Q1155.4 279 1153.7 276Q1129.9 218 1049.9 218Q982.9 218 925.9 256Q869 294 836.7 354Q810.2 404 793.2 482Q784.3 525 781.6 555Q779.6 577 780.7 598Q784.6 667 825.9 707.5Q867.3 748 931.3 748Q1013.3 748 1067.1 683Q1069.4 680 1071.3 680.5Q1071.7 680.6 1072 680.8Q1073 681.8 1071.9 685L1063.1 728Q1061.6 733 1064.3 736.5Q1067 740 1072 740H1186Q1191 740 1194.8 736.5Q1198.6 733 1200.1 728L1304.1 238Q1305.5 233 1302.8 229.5Q1300.1 226 1295.1 226ZM2587.2 515Q2599 461 2600.8 430Q2608.5 333 2562.7 275Q2517 217 2420 217Q2344 217 2278.7 259Q2213.4 301 2176 372Q2148.5 422 2139.5 478Q2134.1 505 2131.9 529Q2128.1 572 2133.6 600Q2144.3 670 2193.8 709Q2243.3 748 2326.3 748Q2386.3 748 2441.8 725.5Q2497.3 703 2538 662Q2542.4 658 2542.8 653Q2543.2 649 2540.5 645L2484.9 574Q2482.4 570.4 2479.5 570Q2475.1 569.4 2469.7 576Q2421.1 627 2360.1 628Q2284.1 628 2269.1 572Q2265.7 554 2266.7 532Q2267.1 527 2272.1 527H2572.1Q2583.1 527 2587.2 515ZM3617.3 369Q3623.7 298 3586.3 258Q3548.9 218 3478.9 218Q3398.9 218 3348.7 276Q3346.5 278 3345.1 277Q3343.7 276 3343.9 273L3351.1 238Q3352.5 233 3349.8 229.5Q3347.1 226 3342.1 226H3229.1Q3224.1 226 3220.3 229.5Q3216.5 233 3215.1 238L3111.1 728Q3109.6 733 3112.3 736.5Q3115 740 3120 740H3233Q3238 740 3241.8 736.5Q3245.6 733 3247.1 728L3310.9 429Q3319.6 388 3346.8 363.5Q3374 339 3410 339Q3441 339 3458.2 359.5Q3475.3 380 3472.4 413Q3471.4 424 3469.9 429L3406.1 728Q3405.5 734.5 3408.5 737.5Q3411 740 3416 740H3529Q3534 740 3537.8 736.5Q3541.6 733 3543.1 728L3612.5 400Q3616.5 378 3617.3 369ZM4419.1 226Q4414.1 226 4410.3 229.5Q4406.5 233 4405.1 238L4337.8 553Q4326.8 586 4300.5 606.5Q4274.1 627 4241.1 627Q4209.1 627 4192.9 607.5Q4176.6 588 4179.7 554Q4180.7 543 4182.2 537L4246.1 238Q4246.6 231.5 4243.7 228.5Q4241.2 226 4236.1 226H4124.1Q4119.1 226 4115.3 229.5Q4111.5 233 4110.1 238L4039.1 572Q4035.3 592 4034.5 601Q4028.2 671 4065.8 709Q4103.4 747 4170.4 747Q4251.4 747 4302.2 693Q4304.5 690 4306.4 690.5Q4308.4 691 4308.1 694L4301.1 728Q4299.6 733 4302.3 736.5Q4305 740 4310 740H4423Q4428 740 4431.8 736.5Q4435.6 733 4437.1 728L4541.1 238Q4542.5 233 4539.8 229.5Q4537.1 226 4532.1 226ZM3998 339Q4003 339 4006.8 335.5Q4010.6 332 4012.1 327L4031.1 238Q4032.5 233 4029.8 229.5Q4027.1 226 4022.1 226H3929.1Q3926.7 226 3925.5 224.8Q3924.4 223.5 3924.6 221L3950.3 102Q3951.7 97 3949 93.5Q3946.4 90 3941.4 90H3832.4Q3827.4 90 3823.5 93.5Q3819.7 97 3818.3 102L3792.6 221Q3792.1 226 3787.1 226H3732.1Q3727.1 226 3722.8 229.5Q3718.5 233 3718.1 238L3699.1 327Q3697.6 332 3700.3 335.5Q3703 339 3708 339H3763Q3766.2 339 3767 340.4Q3767.7 341.6 3766.5 344L3709.5 612Q3705.9 630 3705.2 638Q3699.8 698 3734.3 720.5Q3768.7 743 3842.7 743Q3861.7 743 3901.9 741Q3913 740 3916.1 728L3936.6 633Q3938.1 628 3934.9 624.5Q3931.7 621 3926.7 621H3894.7Q3871.2 621 3860.3 609.3Q3848.8 597.1 3851.1 572Q3852 562 3853.5 556L3898.5 344Q3901 339 3905 339ZM2627.1 728Q2625.6 733 2628.3 736.5Q2631 740 2636 740H2749Q2754 740 2757.8 736.5Q2761.6 733 2763.1 728L2906.8 52Q2908.2 47 2905.5 43.5Q2902.8 40 2897.8 40H2784.8Q2779.8 40 2775.5 43.5Q2771.2 47 2770.8 52ZM2867.1 728Q2866.5 734.5 2869.5 737.5Q2872 740 2877 740H2990Q2995 740 2998.8 736.5Q3002.6 733 3004.1 728L3108.2 237Q3109.6 232 3106.9 228.5Q3104.2 225 3099.2 225H2986.2Q2981.2 225 2977.4 228.5Q2973.6 232 2972.2 237ZM1304.1 728Q1303.5 734.5 1306.5 737.5Q1309 740 1314 740H1427Q1432 740 1435.8 736.5Q1439.6 733 1441.1 728L1545.2 237Q1546.6 232 1543.9 228.5Q1541.2 225 1536.2 225H1423.2Q1418.2 225 1414.4 228.5Q1410.6 232 1409.2 237ZM1115 484Q1108 517 1101.4 535Q1094.8 553 1085.4 568Q1071 595 1048.1 611Q1025.1 627 996.1 627Q967.1 627 949.6 611Q932 595 929.4 568Q926 551 927.7 532Q929.6 511 936.1 483Q947.1 427 965.8 397Q980.1 371 1004.1 355Q1028 339 1057 339Q1085 339 1101.6 354.5Q1118.2 370 1120.9 396Q1124.7 420 1123.2 437Q1121.4 457 1115 484ZM1908.1 483Q1894.2 548 1867 584Q1833.1 627 1790.1 627Q1743.1 627 1728 584Q1719.5 556 1723 517Q1724 506 1728 484Q1743.1 416 1775.5 378Q1806 339 1852 339Q1894 339 1909.5 378Q1918.1 405 1914.8 441Q1913.1 460 1908.1 483ZM324.3 174H458.3C520.3 174 548.2 212 550.9 256C491 312 415.9 336 289.9 336ZM1431.5 100Q1428.8 130 1446.1 149Q1463.3 168 1493.3 168Q1529.3 168 1557.2 141.5Q1585.1 115 1588.5 77Q1591.3 46 1574.4 28Q1557.5 10 1526.5 10Q1490.5 10 1462.7 35.5Q1435 61 1431.5 100ZM2994.5 100Q2991.8 130 3009.1 149Q3026.3 168 3056.3 168Q3092.3 168 3120.2 141.5Q3148.1 115 3151.5 77Q3154.3 46 3137.4 28Q3120.5 10 3089.5 10Q3053.5 10 3025.7 35.5Q2998 61 2994.5 100ZM2301.7 398Q2333 339 2395 339Q2427 339 2445 355.5Q2463 372 2465.3 402Q2465.9 418 2464.8 430Q2464.4 435 2459.4 435H2291.4Q2289.8 435 2288.9 434.2Q2287.6 433 2287.8 430Q2291.9 418 2301.7 398Z" fill="#F4F7FC"/></g>
<text x="58" y="250" font-size="${fs1}" font-weight="700" fill="#F4F7FC">${esc(t.from)}–</text><text x="58" y="${250 + fs1}" font-size="${fs1}" font-weight="700" fill="#F4F7FC">${esc(t.to)}</text>
<text x="1184" y="616" text-anchor="end" font-size="17" font-weight="500" fill="#B4C2DA">© OpenStreetMap, OpenMapTiles</text></svg>`;
  const { data, info } = await background(v);
  await sharp(data, { raw: info }).composite([{ input: Buffer.from(svg) }, { input: await sprite(sp), left: 0, top: 436 }]).jpeg({ quality: 82, mozjpeg: true }).toFile(file);
}

// ---------- vain muuttuneet ----------
const { stations, trains } = await timetable(), today = day(0), index = out + '/index.json';
const old = fs.existsSync(index) ? JSON.parse(fs.readFileSync(index)) : {}, next = {}, todo = [];
let comps = new Map(); try { comps = new Map((await get('/compositions/' + today)).map(c => [c.trainNumber, c])); } catch (e) { console.warn('Kokoonpanoja ei saatu:', e.message); }
fs.mkdirSync(out, { recursive: true });
for (const [num, t] of trains) {
  const stops = t.codes.map(c => stations.get(c)).filter(Boolean); if (stops.length < 2) continue;
  const sp = spriteOf(t, comps.get(num)) || old[num]?.malli || guess(t), key = createHash('sha256').update(JSON.stringify([VERSION, t.label, t.cat, t.from, t.to, t.codes, sp])).digest('hex').slice(0, 16);
  next[num] = { key, malli: sp, nahty: today }; if (old[num]?.key !== key || !fs.existsSync(`${out}/${num}.jpg`)) todo.push([num, t, stops, sp]);
}
const total = todo.length; let failed = 0;
await Promise.all([0, 1, 2, 3].map(async () => { for (let x; (x = todo.pop());) try { await draw(x[1], x[2], x[3], `${out}/${x[0]}.jpg`); } catch (e) { failed++; delete next[x[0]]; console.warn(x[0], e.message); } }));
// Aikataulusta poistuneen junan kuva säilyy kuukauden, koska vanhoja linkkejä voi vielä olla viesteissä.
const limit = day(-KEEP_DAYS); for (const n in old) if (!next[n] && !trains.has(+n) && old[n].nahty >= limit) next[n] = old[n];
let removed = 0; for (const f of fs.readdirSync(out)) if (/^\d+\.jpg$/.test(f) && !next[f.slice(0, -4)]) { fs.unlinkSync(`${out}/${f}`); removed++; }
fs.writeFileSync(index, JSON.stringify(next) + '\n');
console.log(`${Object.keys(next).length} kuvaa, piirretty ${total - failed}, epäonnistui ${failed}, poistettu ${removed}`);
if (failed > total / 10 && failed > 5) process.exit(1);
