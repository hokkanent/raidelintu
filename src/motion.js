import { dist, bearing, clamp, mLon, M_LAT } from './geo.js';

const SNAP = 90;        // m, GPS-pisteen suurin etäisyys raiteesta
const TAIL = 1500;      // m, junan taakse säilytettävä reitti
const AHEAD = 700;      // m, ennakointi viimeisen havainnon ohi
const HOLD = 45;        // s, näin kauan juna jatkaa viimeisellä nopeudellaan, kun uutta sijaintia ei tule
const FROZEN = 5;       // m, tätä lähempänä edellistä oleva sijainti on vanhan toisto, jos juna ilmoittaa kulkevansa
const BERTH = 120;      // m, näin kauas aseman keskikohdan ohi pysähtyvän junan keula voi ennakoiden kulkea
const SURE = 1.5;       // m, näin lähellä raidetta oleva havainto kertoo raiteen varmasti
const ASIDE = 2.5;      // m, näin paljon kauempana oleva reitti on väärällä raiteella (raideväli on vähintään noin 4 m)

/** Yhden junan liike: GPS-havainnot sovitetaan raiteille ja paikka lasketaan niiden väliin. */
export class Motion {
  constructor(graph) { this.g = graph; this.pos = null; this.fixes = []; this.path = []; this.disp = null; this.offRail = false; this.aimed = false; this.stop = null; }

  reset() { this.pos = null; this.fixes = []; this.path = []; this.disp = null; }

  /** @param f {lon, lat, t (ms), speed (km/h)}  @param toward [lon, lat] seuraava asema */
  addFix(f, toward) {
    const last = this.fixes[this.fixes.length - 1];
    if (last && f.t <= last.t) return;
    if (last && f.speed > 30 && last.v > 8 && dist(last.lon, last.lat, f.lon, f.lat) < FROZEN) return; // aikaleima vaihtuu, mutta paikka on vanha
    const near = this.g.nearest(f.lon, f.lat, SNAP);
    if (!near.length) return this.free(f, last);
    f.d = near[0].d;
    if (this.offRail) { this.reset(); this.offRail = false; }
    if (!this.pos || !last) return this.start(f, near, toward);

    if (!this.aimed && toward && f.speed < 4) return this.start(f, near, toward); // määränpää selvisi vasta nyt: käännä seisova juna oikein päin
    const straight = dist(last.lon, last.lat, f.lon, f.lat);
    const astray = near[0].d < SURE && this.off(f, last.s, straight + 60) > near[0].d + ASIDE;
    if (f.speed < 4 && straight < 35 && !astray) return this.push(f, last.s); // seisova juna: ohita GPS-kohina
    const targets = [];
    for (const c of near) for (const dir of [0, 1]) {
      const L = this.g.edges[c.e].len;
      targets.push({ h: c.e * 2 + dir, s: dir ? L - c.s : c.s, cost: c.d ** 2 * 8, d: c.d });
    }
    const r = this.g.route(this.pos, targets, straight * 1.6 + 400);
    if (near[0].d < SURE && (astray || r) && !(r?.target.d <= near[0].d + ASIDE) && this.reroute(f, targets, near[0].d + ASIDE)) return;
    this.lost = astray ? (this.lost || 0) + 1 : 0;
    if (this.lost > 2 && straight >= 35) { this.lost = 0; return this.start(f, near, null, bearing(last.lon, last.lat, f.lon, f.lat)); } // väärällä raiteella eikä reittiä oikealle: aloita alusta
    if (astray && f.speed < 4 && straight < 35) return this.start(f, near, null, this.at(last.s)[2]);
    if (!r || r.len > straight * 1.6 + 250) {
      if (straight < 60) return this.push(f, last.s);
      // Ei jatku eteenpäin: juna on kääntynyt tai havaintojen väli on pitkä.
      return this.start(f, near, null, bearing(last.lon, last.lat, f.lon, f.lat));
    }
    this.follow(f, r, last.s);
  }

  /** Jatka reittiä r matkasta s eteenpäin havaintoon f. */
  follow(f, r, s) {
    this.cut(s);
    for (const [h, a, b] of r.steps) if (b > a) for (const p of this.g.slice(h, a, b).slice(1)) s = this.append(p);
    this.pos = { h: r.target.h, s: r.target.s };
    this.push(f, s);
    this.extend();
    this.trim();
  }

  /** Juna onkin toisella raiteella: valitse vaihteet uudelleen aiemmasta havainnosta alkaen. Palauttaa, löytyikö reitti. */
  reroute(f, targets, limit) {
    const sure = targets.filter(t => t.d <= limit);
    for (let k = this.fixes.length - 1; k >= 0; k--) {
      const a = this.fixes[k], d = dist(a.lon, a.lat, f.lon, f.lat); if (!a.pos) continue;
      const r = this.g.route(a.pos, sure, d * 1.6 + 250); if (!r) continue;
      const between = this.fixes.splice(k + 1); this.follow(f, r, a.s);
      const end = this.fixes.pop(); let s = a.s;
      for (const b of between) { s = Math.min(end.s, Math.max(s, this.nearestS(b, a.s, end.s).s)); this.fixes.push({ ...b, s, pos: null }); }
      this.fixes.push(end); return true;
    }
    return false;
  }

  /** Reitin lähin kohta matkojen a ja b välillä: { s, d }. */
  nearestS(f, a, b) {
    const k = mLon(f.lat), p = this.path; let best = { s: a, d: Infinity };
    for (let i = 1; i < p.length; i++) {
      const u = p[i - 1], v = p[i]; if (v[2] < a || u[2] > b) continue;
      const ax = (u[0] - f.lon) * k, ay = (u[1] - f.lat) * M_LAT, dx = (v[0] - u[0]) * k, dy = (v[1] - u[1]) * M_LAT;
      const t = clamp(-(ax * dx + ay * dy) / (dx * dx + dy * dy || 1), 0, 1), d = Math.hypot(ax + dx * t, ay + dy * t);
      if (d < best.d) best = { s: u[2] + (v[2] - u[2]) * t, d };
    }
    return best;
  }
  /** Havainnon etäisyys nykyisestä reitistä matkan s lähellä. */
  off(f, s, reach) { return this.nearestS(f, s - reach, s + reach).d; }

  start(f, near, toward, brg) {
    const c = near[0], e = this.g.edges[c.e]; this.aimed = !!toward || brg !== undefined;
    let h = c.e * 2;
    if (brg === undefined && toward && dist(f.lon, f.lat, ...toward) > 40) {
      // Kumpi suunta vie lähemmäs seuraavaa asemaa?
      const end = k => { const w = this.g.walk(k, k & 1 ? e.len - c.s : c.s, 1500); return dist(...w[w.length - 1], ...toward); };
      if (end(h ^ 1) < end(h)) h ^= 1;
    } else if (brg !== undefined) {
      const w = this.g.walk(h, c.s, 60), b = bearing(...w[0], ...w[w.length - 1]);
      if (Math.cos((b - brg) * Math.PI / 180) < 0) h ^= 1;
    }
    const s = h & 1 ? e.len - c.s : c.s;
    const back = this.g.walk(h ^ 1, e.len - s, TAIL).reverse();
    this.path = []; this.fixes = []; this.disp = null;
    for (const p of back) this.append(p);
    this.pos = { h, s };
    const S = this.path[this.path.length - 1][2];
    this.push(f, S);
    this.extend(S);
  }

  /** Ei rataa lähellä: kuljetaan suoraan havaintojen välillä. */
  free(f, last) {
    if (!this.offRail) { this.reset(); this.offRail = true; last = null; }
    if (last && dist(last.lon, last.lat, f.lon, f.lat) < 25) return this.push(f, last.s);
    this.push(f, this.append([f.lon, f.lat]));
    this.trim();
  }

  push(f, s) { this.fixes.push({ lon: f.lon, lat: f.lat, t: f.t, d: f.d, v: f.speed / 3.6, s, pos: this.offRail ? null : this.pos }); if (this.fixes.length > 12) this.fixes.shift(); }
  append(p) {
    const q = this.path[this.path.length - 1];
    if (!q) { this.path.push([p[0], p[1], 0]); return 0; }
    const d = dist(q[0], q[1], p[0], p[1]);
    if (d > 0.05) this.path.push([p[0], p[1], q[2] + d]);
    return this.path[this.path.length - 1][2];
  }
  cut(s) { // poista ennakoitu osa
    const p = this.path; if (p[p.length - 1][2] <= s) return;
    const at = this.at(s); while (p.length && p[p.length - 1][2] >= s - 0.01) p.pop();
    p.push([at[0], at[1], s]);
  }
  extend(_, m = AHEAD) { this.known = m; const w = this.g.walk(this.pos.h, this.pos.s, m); for (let i = 1; i < w.length; i++) this.append(w[i]); }
  trim() {
    const min = (this.fixes[0]?.s ?? 0) - TAIL; let i = 0;
    while (i < this.path.length - 2 && this.path[i + 1][2] < min) i++;
    if (i) this.path.splice(0, i);
  }

  /** Paikka radalla matkalla s: [lon, lat, suunta]. */
  at(s) {
    const p = this.path, n = p.length;
    if (n < 2) return n ? [p[0][0], p[0][1], 0] : null;
    let a = 1, b = n - 1;
    while (a < b) { const m = (a + b) >> 1; if (p[m][2] < s) a = m + 1; else b = m; }
    const u = p[a - 1], v = p[a], t = (s - u[2]) / (v[2] - u[2]);
    return [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t, bearing(u[0], u[1], v[0], v[1])];
  }

  /** Pitkässä katkossa rataa tarvitaan pidemmälle. Sitä jatketaan vasta silloin, jotta kuvia ei haeta turhaan. */
  grow(t) {
    const l = this.fixes[this.fixes.length - 1]; if (!l || this.offRail || t <= l.t) return;
    const need = l.v * Math.min((t - l.t) / 1000 + 5, HOLD + 10) + 50; if (need <= this.known) return;
    this.cut(l.s); this.extend(0, need + 500);
  }
  /** Kauimmainen paikka, johon ilman uutta sijaintia ajetaan: tunnetun radan pää tai seuraava pysähdys. */
  limit(l) {
    const end = this.path[this.path.length - 1][2], c = this.lim; if (c && c.l === l && c.end === end && c.stop === this.stop) return c.s;
    let s = Math.max(l.s, end - 5);
    if (this.stop) { const n = this.nearestS({ lon: this.stop[0], lat: this.stop[1] }, l.s, end); if (n.d < 400 && n.s > l.s + 30) s = Math.min(s, n.s + BERTH); }
    this.lim = { l, end, stop: this.stop, s }; return s;
  }
  /** Odotetaanko kulkevan junan uutta sijaintia? Palauttaa viimeisen havainnon { t, v } tai null. Seisova juna ei odota. */
  waiting(t) {
    const l = this.fixes[this.fixes.length - 1], dt = l ? (t - l.t) / 1000 : 0;
    return l && l.v > 1 && (dt > HOLD || (dt > 15 && this.target(t) >= this.limit(l) - 1)) ? l : null;
  }

  /** Tavoitepaikka hetkellä t (ms). */
  target(t) {
    const f = this.fixes, n = f.length;
    if (!n) return null;
    // Ennen ensimmäistä havaintoa juna tulee paikalle ilmoittamaansa vauhtia, jottei se seiso, kun kyytiin juuri noustiin.
    if (t <= f[0].t) return Math.max(f[0].s - f[0].v * Math.min((f[0].t - t) / 1000, 30), Math.min(f[0].s, this.path[0][2] + 5));
    for (let i = n - 1; i > 0; i--) if (t >= f[i - 1].t && t < f[i].t) {
      const a = f[i - 1], b = f[i], T = (b.t - a.t) / 1000, u = (t - a.t) / 1000 / T, ds = b.s - a.s;
      // Monotoninen Hermite: nopeudet rajataan, ettei juna peruuta.
      const m0 = clamp(a.v * T, 0, 3 * ds), m1 = clamp(b.v * T, 0, 3 * ds), u2 = u * u, u3 = u2 * u;
      return a.s + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * ds + (u3 - u2) * m1;
    }
    const l = f[n - 1], dt = (t - l.t) / 1000;
    const run = Math.min(dt, HOLD) + (dt > HOLD ? 10 * (1 - Math.exp(-(dt - HOLD) / 10)) : 0);
    // Jarruttavan junan hidastuminen ennakoidaan, jottei se valu pysähdyspaikan ohi.
    const k = f[n - 2], a = k && l.t > k.t && l.t - k.t < 20000 ? clamp((l.v - k.v) / ((l.t - k.t) / 1000), -1, 0) : 0;
    const T = a < 0 ? Math.min(run, l.v / -a) : run;
    return Math.min(l.s + l.v * T + a * T * T / 2, this.limit(l));
  }

  /** Junan ilmoittama nopeus (m/s) hetkellä t, havaintojen väliin laskettuna. */
  speedAt(t) {
    const f = this.fixes; if (!f.length) return 0;
    for (let i = f.length - 1; i > 0; i--) if (t >= f[i - 1].t && t < f[i].t) return f[i - 1].v + (f[i].v - f[i - 1].v) * (t - f[i - 1].t) / (f[i].t - f[i - 1].t);
    return t < f[0].t ? f[0].v : f[f.length - 1].v;
  }

  /** Edistä näytettävää paikkaa pehmeästi. dt sekunteina. */
  step(t, dt) {
    this.grow(t); const s = this.target(t);
    if (s === null) return null;
    const prev = this.disp;
    if (prev === null || Math.abs(s - prev) > 1500) this.disp = s;
    else {
      // Jos ennakoitiin liian pitkälle, hidastetaan, kunnes oikea paikka saavuttaa. Kulkeva juna ei seiso.
      const v = this.speedAt(t), creep = v > 8 && !this.waiting(t) ? Math.min(prev + v * .3 * dt, this.path[this.path.length - 1][2] - 5) : prev;
      this.disp = Math.max(prev, creep, prev + (s - prev) * (1 - Math.exp(-dt * 1.5)));
    }
    return this.disp;
  }
}
