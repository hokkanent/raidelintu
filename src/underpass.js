// Aukot radan päällä oleviin rakennuksiin. Kartta-aineisto ei kerro, että rata kulkee rakennuksen alta, joten se piirrettäisiin maahan asti.
// Rakennuksen pohja jaetaan osiin: raiteen kohdalta seinä alkaa vasta junan yläpuolelta, ja muu osa seisoo maassa ja kannattaa sitä.
// Ruudusta luetaan ja kirjoitetaan vain muuttuvat rakennukset, muu kopioidaan sellaisenaan.
import { edgesNear } from './railgraph.js';
import { M_LAT, mLon } from './geo.js';
export const CLEAR = 6.5; // m, aukon korkeus: juna ja ajolanka mahtuvat alta
const DECK = 2.7, HALF = 2.6, SIDE = 1.9, THIN = .9, ROOF = 1.2; // m: kannen paksuus vähintään, aukon puolikas, junan tila seinän vieressä, ohuin seinä, katon paksuus
const TUNNEL = 2;

// ---------- monikulmion jakaminen suoralla ----------
const area = r => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; };
const within = (rings, x, y) => { let c = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if (a[1] > y !== b[1] > y && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
/** Renkaiden osa suoran toisella puolella. Suora: a * x + b * y = c; keep valitsee puolen. null = muoto ei ole kelvollinen. */
export function half(rings, a, b, c, keep) {
  const out = [], chains = [], ends = [];
  for (const r of rings) {
    const n = r.length, d = r.map(p => a * p[0] + b * p[1] - c), is = d.map(v => v >= 0 === keep), first = is.findIndex((v, i) => v && !is[(i + n - 1) % n]);
    if (first < 0) { if (is[0]) out.push(r); continue; }
    const cross = (i, j) => { const t = d[i] / (d[i] - d[j]); return [r[i][0] + (r[j][0] - r[i][0]) * t, r[i][1] + (r[j][1] - r[i][1]) * t]; };
    for (let k = 0, open = null; k <= n; k++) {
      const i = (first + k) % n, j = (i + n - 1) % n;
      if (k < n && is[i] && !is[j]) open = [cross(j, i)];
      if (!is[i] && is[j]) { open.push(cross(j, i)); chains.push(open); open = null; }
      if (k === n && open) { open.push(cross(j, i)); chains.push(open); }
      if (is[i] && open) open.push(r[i]);
    }
  }
  chains.forEach((q, i) => { for (const enter of [true, false]) { const p = q[enter ? 0 : q.length - 1]; ends.push({ i, enter, t: p[1] * a - p[0] * b }); } });
  ends.sort((p, q) => p.t - q.t); const link = [];
  for (let k = 0; k < ends.length; k += 2) {
    if (ends[k].enter === ends[k + 1].enter) { const m = ends.findIndex((e, j) => j > k + 1 && e.enter !== ends[k].enter); if (m < 0 || ends[m].t - ends[k + 1].t > .01) return null; [ends[k + 1], ends[m]] = [ends[m], ends[k + 1]]; }
    const [p, q] = ends[k].enter ? [ends[k + 1], ends[k]] : [ends[k], ends[k + 1]]; link[p.i] = q.i;
  }
  const used = new Set();
  for (let i = 0; i < chains.length; i++) { const ring = []; for (let j = i; !used.has(j); j = link[j]) { used.add(j); ring.push(...chains[j]); } if (ring.length > 2) out.push(ring); }
  return out;
}
/** Renkaat monikulmioiksi: ulkoreuna ensin, sitten sen reiät. */
function polygons(rings) {
  const outer = [], holes = []; for (const r of rings) { const a = area(r); if (Math.abs(a) > .5) (a > 0 ? outer : holes).push(r); }
  const all = outer.map(r => [r]); for (const h of holes) (all.find(p => within([p[0]], (h[0][0] + h[1][0]) / 2, (h[0][1] + h[1][1]) / 2)) || [[]]).push(h); return all;
}
const box = r => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of r) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; } return [a, b, c, d]; };
const apart = (p, q, m = 0) => p[0] > q[2] + m || q[0] > p[2] + m || p[1] > q[3] + m || q[1] > p[3] + m;
/** Raiteen osan kohta monikulmiosta erilleen: [ulkopuoli, sisäpuoli] */
function carve(poly, s, w) {
  let rest = poly; const out = [], u = s.u, v = [-u[1], u[0]], du = u[0] * s.a[0] + u[1] * s.a[1], dv = v[0] * s.a[0] + v[1] * s.a[1], more = .2 * w;
  for (const [n, c, keep] of [[v, dv + w, false], [v, dv - w, true], [u, du - more, true], [u, du + s.len + more, false]]) {
    const off = half(rest, n[0], n[1], c, !keep); rest = half(rest, n[0], n[1], c, keep); if (!off || !rest) return null; out.push(...polygons(off)); if (!rest.length) break;
  }
  return [out, polygons(rest)];
}
/** Jaa rakennuksen pohja. segs = raiteen osat, m = yksikköä metrissä. Palauttaa { ground, deck } tai null, jos rata ei osu rakennukseen. */
export function open(poly, segs, m) {
  const b = box(poly[0]), near = segs.filter(s => !apart(b, s.box, HALF * m)); if (!near.length) return null;
  const under = s => { // kulkeeko raiteen keskilinja rakennuksen alta: kokeillaan metrin välein rakennuksen kohdalla
    let from = 0, to = s.len; for (const k of [0, 1]) if (Math.abs(s.u[k]) > 1e-9) { const p = (b[k] - s.a[k]) / s.u[k], q = (b[k + 2] - s.a[k]) / s.u[k]; from = Math.max(from, Math.min(p, q)); to = Math.min(to, Math.max(p, q)); }
    for (let t = from; t <= to; t += m) if (within(poly, s.a[0] + s.u[0] * t, s.a[1] + s.u[1] * t)) return true; return false;
  };
  const list = near.map(s => ({ s, on: under(s) })), through = list.some(o => o.on), thin = p => area(p[0]) / m / m < 1 || 2 * area(p[0]) / p[0].reduce((l, q, i, r) => { const o = r[(i || r.length) - 1]; return l + Math.hypot(q[0] - o[0], q[1] - o[1]); }, 0) / m < THIN;
  let last = null;
  for (const w of [HALF, SIDE]) {
    let ground = [poly], deck = [], cut = false;
    for (const { s, on } of list.sort((p, q) => q.on - p.on)) {
      const next = [], k = (on ? w : SIDE) * m;
      for (const p of ground) {
        const r = apart(box(p[0]), s.box, k * 1.5) ? null : carve(p, s, k); if (!r || !r[1].length) { next.push(p); continue; }
        next.push(...r[0]); cut = true; if (on) deck.push(...r[1]);
      }
      ground = next;
    }
    if (!cut) return null; const slim = ground.filter(thin); ground = ground.filter(p => !slim.includes(p)); if (through) deck.push(...slim);
    last = { ground, deck, through }; if (ground.length) break;
  }
  return last;
}

/** Pylväät laiturihallin katon alle: poikkisuunnassa sinne, mistä on pisin matka raiteisiin, eli laiturien keskelle. Palauttaa pylväiden paikat. */
export function pillars(poly, segs, m, step = 14, free = 3) {
  const r = poly[0], b = box(r), near = segs.filter(s => !apart(b, s.box)), out = []; let u = [1, 0], best = 0; if (!near.length) return out;
  for (const s of near) { const l = Math.min(s.len, Math.hypot(b[2] - b[0], b[3] - b[1])); if (l > best) { best = l; u = s.u; } }
  const v = [-u[1], u[0]], along = r.map(p => p[0] * u[0] + p[1] * u[1]), over = r.map(p => p[0] * v[0] + p[1] * v[1]), [a0, a1, o0, o1] = [Math.min(...along), Math.max(...along), Math.min(...over), Math.max(...over)];
  const gap = (x, y) => { let d = Infinity; for (const s of near) { const px = x - s.a[0], py = y - s.a[1], t = Math.max(0, Math.min(s.len, px * s.u[0] + py * s.u[1])); d = Math.min(d, Math.hypot(px - s.u[0] * t, py - s.u[1] * t)); } return d / m; };
  const n = Math.max(1, Math.round((a1 - a0) / m / step));
  for (let i = 0; i < n; i++) {
    const a = a0 + (a1 - a0) * (i + .5) / n, row = [];
    for (let o = o0 + m; o < o1; o += m) { const x = a * u[0] + o * v[0], y = a * u[1] + o * v[1]; row.push(within(poly, x, y) ? [gap(x, y), x, y] : [-1]); }
    row.forEach((q, j) => { if (q[0] >= free && q[0] > (row[j - 1]?.[0] ?? -1) && q[0] >= (row[j + 1]?.[0] ?? -1)) out.push([q[1], q[2]]); });
  }
  return out;
}

// ---------- vektoriruutu (Mapbox Vector Tile) ----------
const utf = new TextDecoder(), bytes = new TextEncoder();
function* fields(b, i = 0, end = b.length) {
  const varint = () => { let r = 0, m = 1, c; do { c = b[i++]; r += (c & 127) * m; m *= 128; } while (c & 128); return r; };
  while (i < end) { const from = i, k = varint(), w = k & 7; let v; if (w === 0) v = varint(); else { const n = w === 2 ? varint() : w === 5 ? 4 : 8; v = [i, i + n]; i += n; } yield { f: k >> 3, v, from, to: i }; }
}
const packed = (b, [i, end]) => { const out = []; while (i < end) { let r = 0, m = 1, c; do { c = b[i++]; r += (c & 127) * m; m *= 128; } while (c & 128); out.push(r); } return out; };
const varints = list => { const o = []; for (let n of list) { while (n > 127) { o.push(n % 128 | 128); n = Math.floor(n / 128); } o.push(n); } return o; };
const chunk = (f, data) => [varints([f * 8 + 2, data.length]), data];
const join = all => { const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of all) { out.set(p, i); i += p.length; } return out; };
/** Osuuko jokin kohteen renkaista radan lähelle? Pelkkä laatikko luetaan suoraan tavuista, koska lähes kaikki talot ovat muualla. */
function touches(b, [i, end], hit) {
  let x = 0, y = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const next = () => { let r = 0, k = 0, c; do { c = b[i++]; r |= (c & 127) << k; k += 7; } while (c & 128); return r; };
  while (i < end) {
    const v = next(), cmd = v & 7; if (cmd === 7) { if (hit(x0, y0, x1, y1)) return true; x0 = y0 = 1e9; x1 = y1 = -1e9; continue; }
    for (let n = v >> 3; n; n--) { const p = next(), q = next(); x += p >> 1 ^ -(p & 1); y += q >> 1 ^ -(q & 1); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  return false;
}
/** Ruudun osat, joiden lähellä on rataa. */
function nearRail(segs, extent, m) {
  const N = 64, k = N / extent, at = v => Math.max(0, Math.min(N - 1, Math.floor(v * k))), on = new Uint8Array(N * N), r = HALF * m + 1;
  for (const s of segs) { const n = Math.ceil(s.len * k * 2) || 1, e = r + s.len / n / 2; for (let i = 0; i <= n; i++) { const x = s.a[0] + s.u[0] * s.len * i / n, y = s.a[1] + s.u[1] * s.len * i / n; for (let v = at(y - e); v <= at(y + e); v++) for (let u = at(x - e); u <= at(x + e); u++) on[v * N + u] = 1; } }
  return (x0, y0, x1, y1) => { for (let v = at(y0); v <= at(y1); v++) for (let u = at(x0); u <= at(x1); u++) if (on[v * N + u]) return true; return false; };
}
function readRings(g) {
  const rings = []; let x = 0, y = 0, r = null; const zig = n => (n % 2 ? -(n + 1) / 2 : n / 2);
  for (let i = 0; i < g.length;) { const cmd = g[i] & 7, n = g[i++] >> 3; if (cmd === 7) continue; for (let j = 0; j < n; j++) { x += zig(g[i++]); y += zig(g[i++]); if (cmd === 1) rings.push(r = []); r.push([x, y]); } }
  return rings;
}
function writeRings(rings) {
  const o = []; let x = 0, y = 0; const zig = n => (n < 0 ? -n * 2 - 1 : n * 2), go = p => { o.push(zig(p[0] - x), zig(p[1] - y)); [x, y] = p; };
  for (const r of rings) { o.push(9); go(r[0]); o.push((r.length - 1) * 8 + 2); for (let i = 1; i < r.length; i++) go(r[i]); o.push(15); }
  return varints(o);
}
/** Kohteen renkaat monikulmioiksi: ruudussa reiät seuraavat ulkoreunaansa. */
const shapes = rings => { const out = []; for (const r of rings) if (area(r) > 0 || !out.length) out.push([r]); else out.at(-1).push(r); return out; };
const whole = r => { const p = r.map(q => q.map(Math.round)).filter((q, i, a) => { const o = a[(i || a.length) - 1]; return q[0] !== o[0] || q[1] !== o[1]; }); return p.length > 2 && area(p) ? p : null; };

/** Raiteiden osat ruudun yksikköinä. */
function tracks(graph, z, x, y, extent) {
  const n = 2 ** z, lon = (x + .5) / n * 360 - 180, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + .5) / n))) * 180 / Math.PI, wide = 360 / n * mLon(lat), m = extent / wide, segs = [], pad = extent * .05, all = [-pad, -pad, extent + pad, extent + pad];
  const X = p => ((p[0] + 180) / 360 * n - x) * extent, Y = p => ((1 - Math.asinh(Math.tan(p[1] * Math.PI / 180)) / Math.PI) / 2 * n - y) * extent;
  for (const id of edgesNear(graph, lon, lat, wide * .56)) { const e = graph.edges[id]; if (e.flags & TUNNEL) continue;
    for (let i = 1, a = [X(e.pts[0]), Y(e.pts[0])]; i < e.pts.length; i++) { const b = [X(e.pts[i]), Y(e.pts[i])], len = Math.hypot(b[0] - a[0], b[1] - a[1]), s = { a, len, u: [(b[0] - a[0]) / len, (b[1] - a[1]) / len], box: box([a, b]) }; if (len > 0 && !apart(s.box, all)) segs.push(s); a = b; }
  }
  return { segs, m };
}
/** Avaa ruudun rakennukset radan kohdalta. buf = purettu .pbf; palauttaa saman puskurin, jos mikään ei muuttunut. seen saa tiedon jokaisesta muutoksesta. */
export function openBuildings(graph, z, x, y, buf, seen) {
  const b = new Uint8Array(buf); let layer = null; for (const t of fields(b)) if (t.f === 3) for (const q of fields(b, ...t.v)) if (q.f === 1 && utf.decode(b.subarray(...q.v)) === 'building') layer = t;
  if (!layer) return buf; const keys = [], values = [], features = [], rest = []; let extent = 4096;
  for (const q of fields(b, ...layer.v)) { if (q.f === 2) { features.push(q); continue; } if (q.f === 3) keys.push(utf.decode(b.subarray(...q.v))); else if (q.f === 4) values.push(q.v); else if (q.f === 5) extent = q.v; rest.push(b.subarray(q.from, q.to)); }
  const { segs, m } = tracks(graph, z, x, y, extent); if (!segs.length) return buf; const hit = nearRail(segs, extent, m);
  const number = i => { if (i === undefined) return undefined; for (const q of fields(b, ...values[i])) { const d = new DataView(b.buffer, b.byteOffset); if (q.f === 2) return d.getFloat32(q.v[0], true); if (q.f === 3) return d.getFloat64(q.v[0], true); if (q.f === 6) return q.v % 2 ? -(q.v + 1) / 2 : q.v / 2; if (q.f === 4 || q.f === 5) return q.v; if (q.f === 7) return !!q.v; } };
  const HEIGHT = 'render_height', BASE = 'render_min_height', extra = [], key = k => { let i = keys.indexOf(k); if (i < 0) { i = keys.push(k) - 1; extra.push(...chunk(3, bytes.encode(k))); } return i; };
  const value = v => { const d = new Uint8Array(9); d[0] = 25; new DataView(d.buffer).setFloat64(1, v, true); extra.push(...chunk(4, d)); return values.push(null) - 1; };
  const kept = []; let changed = false;
  for (const f of features) {
    let raw = null, geometry = null, type = 0; for (const q of fields(b, ...f.v)) { if (q.f === 2) raw = q.v; else if (q.f === 3) type = q.v; else if (q.f === 4) geometry = q.v; }
    const keep = () => kept.push([b.subarray(f.from, f.to)]); if (type !== 3 || !geometry || !touches(b, geometry, hit)) { keep(); continue; }
    const rings = readRings(packed(b, geometry)), tags = raw ? packed(b, raw) : [];
    const tag = k => { const i = tags.findIndex((t, j) => j % 2 === 0 && keys[t] === k); return i < 0 ? undefined : number(tags[i + 1]); }, base = tag(BASE) || 0, height = tag(HEIGHT) ?? 5;
    if (tag('hide_3d') || (base >= CLEAR - 1 && height > base)) { keep(); continue; }
    // Samannäköiset talot ovat ruudussa yhtenä kohteena, joten vain radan päällä oleva erotetaan omakseen.
    const same = tags.filter((_, i) => { const k = keys[tags[i - i % 2]]; return k !== HEIGHT && k !== BASE; }), stay = []; let cut = false;
    const put = (list, t) => { const g = list.flatMap(p => { const [o, ...h] = p.map(whole); return o ? [o, ...h.filter(Boolean)] : []; }); if (g.length) kept.push(chunk(2, join([...chunk(2, varints(t)), varints([24, 3]), ...chunk(4, writeRings(g))]))); };
    if (base >= CLEAR - 1) { // katon alareuna tunnetaan, mutta korkeus puuttuu: oletus 5 m painaisi katon junan läpi
      const all = shapes(rings), w = .4 * m, posts = all.flatMap(p => pillars(p, segs, m)).map(([x, y]) => [[[x - w, y - w], [x + w, y - w], [x + w, y + w], [x - w, y + w]]]); if (!posts.length) { keep(); continue; }
      put(all, [...same, key(HEIGHT), value(base + ROOF), key(BASE), value(base)]); put(posts, [...same, key(HEIGHT), value(base), key(BASE), value(0)]); changed = true; continue;
    }
    for (const p of shapes(rings)) {
      const r = open(p, segs, m); if (!r) { stay.push(p); continue; } cut = true; if (!r.through) stay.push(...r.ground);
      else if (!r.ground.length && box(p[0]).every(v => v > 0 && v < extent)) { /* kokonaan radan päällä ilman mitään, minkä varassa seistä: ei piirretä leijumaan */ }
      else { const top = Math.max(height, CLEAR + DECK), rest = [...same, key(HEIGHT), value(top)]; put(r.ground, [...rest, key(BASE), value(0)]); put(r.deck, [...rest, key(BASE), value(CLEAR)]); }
      seen?.({ height, base, m, ...r });
    }
    if (cut) { changed = true; put(stay, tags); } else keep();
  }
  if (!changed) return buf;
  return join([b.subarray(0, layer.from), ...chunk(3, join([...rest, ...extra, ...kept.flat()])), b.subarray(layer.to)]).buffer;
}
