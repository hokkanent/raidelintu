// Revontulet sinne, missä niitä on juuri nyt. Lähde on Ilmatieteen laitoksen magneettikenttämittaus (CC BY 4.0):
// mitä levottomampi kenttä, sitä todennäköisemmin alueella on revontulia. Mittaus ei kerro, näkeekö joku ne.
import * as THREE from 'three';
import { request } from './net.js';
import { clamp, dist } from './geo.js';
const API = 'https://opendata.fmi.fi/wfs?service=WFS&version=2.0.0&request=getFeature&storedquery_id=fmi::observations::magnetometer::simple';
const PARAMS = ['MAGNX_PT10S_AVG', 'MAGNY_PT10S_AVG', 'MAGNZ_PT10S_AVG'], SPAN = 10 * 60e3;
export const STALE = 15 * 60e3; // ms; vanhempaa mittausta ei näytetä
const FAR = 220e3; // m; asteikko, jolla aseman tieto heikkenee etäisyyden mukana
const utc = t => new Date(t).toISOString().slice(0, 19) + 'Z';

export const fetchAurora = (now = Date.now()) =>
  request(`${API}&parameters=${PARAMS}&starttime=${utc(now - SPAN)}&endtime=${utc(now)}`, { timeout: 20000, read: async r => parseAurora(await r.text()) });

/** Asemat ja niiden levottomuus (nT): peräkkäisten arvojen erotusten summa 10 minuutilta, vanhempi puolikas puolella painolla.
 *  Sama periaate kuin Ilmatieteen laitoksen R-indeksissä. */
export function parseAurora(xml) {
  const series = new Map(), re = /<gml:pos>([^<]+)<\/gml:pos>[\s\S]*?<BsWfs:Time>([^<]+)<[\s\S]*?<BsWfs:ParameterName>([^<]+)<[\s\S]*?<BsWfs:ParameterValue>([^<]+)</g;
  for (const [, pos, time, name, value] of xml.matchAll(re)) {
    const v = parseFloat(value), k = pos.trim() + '|' + name; if (!Number.isFinite(v)) continue;
    if (!series.has(k)) series.set(k, []); series.get(k).push([Date.parse(time), v]);
  }
  const out = new Map();
  for (const [k, list] of series) {
    list.sort((a, b) => a[0] - b[0]); const [lat, lon] = k.split('|')[0].split(/\s+/).map(Number), id = lat + ',' + lon, mid = list.at(-1)[0] - SPAN / 2;
    if (!out.has(id)) out.set(id, { lat, lon, sum: 0, n: 0, at: 0 }); const s = out.get(id); s.at = Math.max(s.at, list.at(-1)[0]);
    for (let i = 1; i < list.length; i++) { s.sum += Math.abs(list[i][1] - list[i - 1][1]) * (list[i][0] > mid ? 1 : .5); s.n++; }
  }
  // Puuttuvat arvot eivät saa näyttää tyyneltä: summa suhteutetaan täyteen kymmeneen minuuttiin.
  return [...out.values()].filter(s => s.n > 90).map(({ lat, lon, sum, n, at }) => ({ lat, lon, at, unrest: sum * PARAMS.length * 60 / n }));
}
/** Revontulien voimakkuus paikassa 0–1. */
export function auroraAt(stations, lon, lat, now = Date.now()) {
  let k = 0; for (const s of stations) if (now - s.at < STALE) k = Math.max(k, strength(s.unrest) * Math.exp(-((dist(lon, lat, s.lon, s.lat) / FAR) ** 2)));
  return k < .08 ? 0 : k;
}
const QUIET = 80, STRONG = 500; // nT; oma arvio 180 mittaushetkestä marras–joulukuussa 2026: Lapissa raja ylittyi noin 40 %, etelässä alle 5 % illoista ja öistä
export const strength = u => clamp(Math.log(u / QUIET) / Math.log(STRONG / QUIET), 0, 1);

// ---------- piirto ----------
// Verhot lasketaan pieneen kuvaan (ilmansuunta × korkeus) muutaman kerran sekunnissa, ja taivas vain näyttää sen. Näin puhelin ei rasitu.
const W = 1024, H = 160, EVERY = 120; // ms
export class Aurora {
  /** @param far varjostinfunktio, joka vie suunnan äärettömän kauas  @param noise saumaton kohinakuva */
  constructor(far, noise) {
    this.noise = noise; this.k = 0; this.goal = 0; this.at = -1e9; this.still = matchMedia('(prefers-reduced-motion:reduce)');
    this.map = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false, wrapS: THREE.RepeatWrapping, generateMipmaps: false });
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { noise: { value: null }, t: { value: 0 }, off: { value: new THREE.Vector2(.32, .24) } },
      vertexShader: 'varying vec2 q; void main(){ q=uv; gl_Position=vec4(position.xy,0.,1.); }',
      // Verho on pystysuora: sama kohta kartalla valaisee kaikki korkeudet noin 100–270 kilometriin.
      fragmentShader: `varying vec2 q; uniform sampler2D noise; uniform float t; uniform vec2 off; float N(vec2 p){ return texture2D(noise,p).r; }
        void main(){ float az=q.x*6.2831853, el=q.y*q.y*1.5707963, ez=sin(el); vec2 e=vec2(sin(az),cos(az))*cos(el); vec3 sum=vec3(0.);
          for(int i=0;i<40;i++){ float f=(float(i)+.5)/40., h=1.+f*f*1.7; vec2 p=e/(ez+.13)*h*vec2(.030,.060)+off;
            vec2 w=vec2(N(p*1.3+t*.002),N(p*1.3+.37))-.5; float n=N(p+w*.10+vec2(t*.0004,0.));
            float c=pow(1.-min(1.,abs(n-.5)*4.2),4.), ray=.35+.9*N(vec2(p.x*9.+w.x*1.5,p.y*2.+t*.004));
            float v=smoothstep(0.,.05,f)*exp(-f*mix(5.2,2.6,ray)); vec3 a=mix(vec3(.10,1.,.42),vec3(.10,.75,.62),smoothstep(.12,.4,f)); a=mix(a,vec3(.55,.22,.85),smoothstep(.35,.9,f)); if(f<.03) a=mix(vec3(.9,.35,.65),a,f/.03);
            sum+=a*c*v*ray; }
          gl_FragColor=vec4(sum*.105*smoothstep(.02,.16,ez),1.); }` }));
    this.quad.frustumCulled = false;
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { glow: { value: this.map.texture }, k: { value: 0 } }, vertexShader: `varying vec3 d; ${far} void main(){ d=position; gl_Position=far(position); }`,
      // Kohina peittää värien portaat tummalla taivaalla. textureGrad estää sauman pohjoisessa, jossa ilmansuunta hyppää.
      fragmentShader: `varying vec3 d; uniform sampler2D glow; uniform float k; void main(){ vec3 e=normalize(d); if(e.z<.01) discard;
        vec2 q=vec2(atan(e.x,e.y)/6.2831853,sqrt(asin(e.z)/1.5707963)); vec3 c=textureLod(glow,q,0.).rgb*4.; float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
        gl_FragColor=vec4(1.-exp(-c*k)+(j-.5)/255.,1.); }` }));
    this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  /** Voimakkuus 0–1. Muutos häivytetään, jottei taivas välähdä. */
  set(k) { this.goal = k; if (k > 0) this.mesh.visible = true; }
  /** Kutsutaan ennen maiseman piirtoa. */
  render(renderer, now) {
    if (!this.mesh.visible) return; const dt = Math.min(1, (now - (this.last ?? now)) / 1000); this.last = now;
    this.k += clamp(this.goal - this.k, -dt * .3, dt * .3); this.mesh.material.uniforms.k.value = this.k * 1.1; if (this.k <= 0 && !this.goal) { this.mesh.visible = false; this.last = undefined; return; }
    if (now - this.at < EVERY || (this.still.matches && this.at > 0)) return; this.at = now;
    const u = this.quad.material.uniforms; u.noise.value ??= this.noise(); u.t.value = now / 1000 % 36000;
    const box = new THREE.Vector4(); renderer.getViewport(box); renderer.setRenderTarget(this.map); renderer.render(this.quad, this.cam); renderer.setRenderTarget(null); renderer.setViewport(box);
  }
}
