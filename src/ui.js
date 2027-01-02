import { fetchBoard, destination, cleanName } from './data.js';
import { stationView, upcoming, duration } from './mystation.js';
import { isPassenger, trainSlug, trainHash, shareUrl, shareName, SHARED } from './share.js';
import { note, track, trackOnce } from './stats.js';
import { enterFull, isFull, leaveFull } from './full.js';
import { hornDown, hornSupported, hornUp, primeHorn } from './horn.js';
import { dist } from './geo.js';
const $ = q => document.querySelector(q), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hm = t => new Date(t).toLocaleTimeString('fi-FI', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Helsinki' });
const UNIT = { sm3end: 'Pendolino (Sm3)', sm6end: 'Sm6', sm5end: 'Flirt (Sm5)', sm7end: 'Flirt (Sm7)', sm4: 'Sm4', sm2: 'Sm1/Sm2', dm12: 'Kiskobussi (Dm12)', sr1: 'Sr1-veturi', sr2: 'Sr2-veturi', sr3: 'Sr3 Vectron', diesel: 'Dieselveturi' };


const svg = (d, c = '') => `<svg class="${c}" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const FIND = svg('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/>'), CAB = svg('<path d="M4 20V9a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v11z"/><path d="M7.5 13V9.5A1.5 1.5 0 0 1 9 8h6a1.5 1.5 0 0 1 1.5 1.5V13z"/><path d="M8 17h.01M16 17h.01"/>'), OUT = svg('<path d="M3 15.5V9.5A1.5 1.5 0 0 1 4.5 8H15c3.5 0 6 3.2 6 6v1.5z"/><path d="M7 11.5h2M12 11.5h2M2 19.5h20"/>');
const SHARE = svg('<path d="M12 14.5V3M7.8 7 12 2.8 16.2 7M8 10.5H6.5A1.5 1.5 0 0 0 5 12v7.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V12a1.5 1.5 0 0 0-1.5-1.5H16"/>'), CHECK = svg('<path d="M5 12.5 10 17.5 19.5 7"/>', 'ok');
const WIPERS = svg('<path class="fill" d="M2.5 11.5a13.4 13.4 0 0 1 19 0L17 16.5a7 7 0 0 0-10 0z"/><path d="M12 20l1.6-4.8"/><path class="arm" d="M13.6 15.2l1.9-5.7"/><circle cx="12" cy="20" r=".8"/>');
const HORN = svg('<path d="M2.5 9.5v5M2.5 12H7M7 10.3c4 0 6.5-1.3 8.5-4.3v12c-2-3-4.5-4.3-8.5-4.3zM19 9a5 5 0 0 1 0 6"/>'), TILT = svg('<rect x="8" y="4" width="8" height="16" rx="2" transform="rotate(14 12 12)"/><path d="M4.5 7.5A9 9 0 0 0 3 14M19.5 16.5A9 9 0 0 0 21 10"/>'), MAP = svg('<path d="M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5zM9 4v13.5M15 6.5V20"/>');
const DICE = svg('<path d="M4 7h3.5c5 0 4.5 10 9.5 10h3M4 17h3.5c1.8 0 2.9-1.3 3.8-3M13 9.5c.9-1.5 2-2.5 4-2.5h3M17.5 4.5 20 7l-2.5 2.5M17.5 14.5 20 17l-2.5 2.5"/>'), NEAR = svg('<circle cx="12" cy="12" r="5"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>'), SET = svg('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>'), INFO = svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.8h.01"/>');
const NEXT = svg('<path d="M9 5l7 7-7 7"/>'), PREV = svg('<path d="M15 5l-7 7 7 7"/>');
const FULL = svg('<path class="in" d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><path class="out" d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/>');

/** Puhelin vaakatilassa. Sama ehto on style.css:ssä. */
export const LOW = matchMedia('(orientation:landscape) and (max-height:500px) and (min-width:560px)');

export function createUI(app, act) {
  const { state, map } = app, sheet = $('#sheet'), info = $('#info'), viewBtn = $('#viewBtn'), linkBtn = $('#linkBtn'), fullBtn = $('#fullBtn'), cab = $('#cab'); let mode = null, arg = null, timer = 0, opener = null;
  const sname = c => state.stations.get(c)?.name || cleanName(c || '');
  const badge = t => `<span class="badge ${t.cat === 'Commuter' ? 'c' : t.cat === 'Long-distance' ? '' : 'o'}">${esc(t.cat === 'Long-distance' ? shareName(t) : t.line || t.type || '–')}</span>`;
  const late = d => (d === null || d === undefined ? '<span>ei tietoa</span>' : d <= 0 ? '<span class="ok">ajallaan</span>' : `<span class="late">${esc(d)} min myöhässä</span>`);
  const title = t => (t.line ? `${t.line}-juna ${t.num}` : `${{ PYO: 'Yöjuna', S: 'Pendolino', IC: 'InterCity', HDM: 'Taajamajuna', HL: 'Lähijuna' }[t.type] || t.type || 'Juna'} ${t.num}`);
  const lastKnown = w => `Viimeksi ${Math.round(w.v * 3.6)} km/h klo ${hm(w.t)}`, speed = t => { const w = act.waiting(t); return w ? lastKnown(w) : Math.round(t.speed) + ' km/h'; };
  const route = t => (t.rows.length ? `${sname(t.rows[0].code)} – ${sname(destination(t.rows))}` : 'Reitti ei ole tiedossa');
  const show = (m, a, html) => {
    const same = mode === m && arg === a, keep = same ? sheet.scrollTop : 0, at = same && sheet.contains(document.activeElement) ? [...sheet.querySelectorAll('button,input,a')].indexOf(document.activeElement) : -1;
    untag(); if (sheet.hidden) opener = document.activeElement; mode = m; arg = a; sheet.innerHTML = html; sheet.hidden = false; sheet.scrollTop = keep; document.body.classList.add('sheet');
    sheet.querySelector('.x')?.addEventListener('click', close); if (same) { if (at >= 0) sheet.querySelectorAll('button,input,a')[at]?.focus(); } else sheet.querySelector('h2')?.focus();
  };
  const shut = () => { mode = arg = null; clearInterval(timer); sheet.hidden = true; document.body.classList.remove('sheet'); if (opener?.isConnected) opener.focus({ preventScroll: true }); opener = null; };
  const close = () => { if (sheet.hidden) return; shut(); if (!state.ride) { state.selected = null; if (location.hash) history.replaceState(null, '', location.pathname + location.search); } map.triggerRepaint(); };
  const head = (b, h, p) => `<div class="head">${b}<div><h2 id="sheetH" tabindex="-1">${h}</h2>${p ? `<p>${p}</p>` : ''}</div><button class="x">Sulje</button></div>`;
  const row = (k, i, t, s) => `<button class="row" data-r="${k}">${i}<span>${t}<small>${s}</small></span>${NEXT}</button>`;
  const time = (s, e, diff) => (diff > 0 && e && hm(e) !== hm(s) ? `<span class="old">${hm(s)}</span><span class="late">${hm(e)}</span>` : hm(s));

  function train(t) {
    clearInterval(timer); act.setCars(t); if (!state.ride) { state.selected = t; history.replaceState(null, '', trainHash(t)); }
    const stops = []; for (const r of t.rows) { if (!r.stop) continue; const l = stops[stops.length - 1]; if (l && l.code === r.code && r.dep) { l.d = r; } else stops.push({ code: r.code, [r.dep ? 'd' : 'a']: r }); }
    const riding = state.ride === t, n = act.nextStop(t), main = t.cars.find(c => UNIT[c[0]]), known = t.comp?.order.length > 0;
    const passed = s => (s.d ? !!s.d.act : !!s.a?.act), first = stops.findIndex(s => !passed(s));
    show('train', t, head(badge(t), t.rows.length ? `${esc(sname(t.rows[0].code))} – ${esc(sname(destination(t.rows)))}` : 'Juna ' + esc(t.num), esc(title(t))) +
      `${riding ? '' : '<button class="go" data-go>Nouse kyytiin</button>'}
      <dl class="facts"><div><dt>Nopeus</dt><dd data-v>${speed(t)}</dd></div><div><dt>Aikataulu</dt><dd>${late(act.delay(t))}</dd></div>${n ? `<div><dt>Seuraavaksi</dt><dd>${esc(sname(n.code))}</dd></div>` : ''}</dl>
      <p class="unitname">${main ? esc(UNIT[main[0]]) : 'Kalusto'}, ${t.cars.length} vaunua, noin ${Math.round(t.length)} m${known ? '' : '. Kokoonpano arvioitu junatyypistä'}</p>
      <div class="units" style="--uc:${act.colorOf(t)}">${t.cars.slice().reverse().map(c => `<i style="--l:${/sr|dies/.test(c[0]) ? 18 : 26}"></i>`).join('')}</div>
      <table>${stops.map((s, i) => { const r = s.a || s.d, q = i < first ? s.d || s.a : r; return `<tr data-s="${esc(s.code)}" class="${i < first || first < 0 ? 'past' : ''} ${r.cancelled ? 'cx' : ''}"><td class="t">${time(q.sched, q.act || q.est, q.diff)}</td><td class="nm"><button>${esc(sname(s.code))}</button></td><td class="tr">${r.cancelled ? '<span class="bad">peruttu</span>' : r.track ? 'raide ' + esc(r.track) : ''}</td></tr>`; }).join('')}</table>`);
    const go = sheet.querySelector('[data-go]'); if (go) go.onclick = () => { shut(); act.startRide(t); };
    bindStations();
  }
  const bindStations = () => sheet.querySelectorAll('[data-s]').forEach(e => (e.onclick = () => { const s = state.stations.get(e.dataset.s); station(e.dataset.s); if (s && !state.ride) act.flyToStation(s); }));

  /** Asemalla pysähtyvät junat suunnasta riippumatta. Junan valinta vie suoraan kyytiin, ja tiedoissa näkyy, milloin juna on tällä asemalla. */
  async function station(code) {
    trackOnce('asema'); note('asema_avattu');
    clearInterval(timer); if (!state.ride) { state.selected = null; history.replaceState(null, '', '#asema=' + encodeURIComponent(code)); }
    const h = head('', esc(sname(code)), 'Kaikki asemalla pysähtyvät junat'); show('station', code, h); load('Ladataan aseman junia', sname(code), { wait: 300, who: 'taulu' }); let got = 0;
    const ask = async () => {
      try {
        const list = await fetchBoard(code); if (mode !== 'station' || arg !== code) return; got = Date.now();
        show('station', code, h + (list.length ? `<table>${list.map(t => `<tr data-t="${esc(t.date)}/${esc(t.num)}" class="${t.cancelled ? 'cx' : ''}"><td class="t">${time(t.row.sched, t.row.est, t.row.diff)}</td><td class="t">${badge(t)}</td><td class="nm"><button>${esc(sname(t.from))} – ${esc(sname(t.to))}</button>${t.ends ? '<small>Päättyy tänne</small>' : ''}</td><td class="tr">${t.cancelled ? '<span class="bad">peruttu</span>' : t.row.track ? 'raide ' + esc(t.row.track) : ''}</td></tr>`).join('')}</table>` : '<p class="msg">Asemalla ei pysähdy junia lähiaikoina.</p>'));
        sheet.querySelectorAll('[data-t]').forEach(e => (e.onclick = () => { const t = state.trains.get(e.dataset.t); if (t) { shut(); act.startRide(t, { station: code }); } else toast('Juna ei ole vielä liikkeellä.'); }));
      } catch { if (mode === 'station' && arg === code && !got) show('station', code, h + '<p class="msg">Aseman junia ei saatu haettua. Yritämme itse uudelleen.</p>'); }
      finally { loaded('taulu'); }
    };
    ask(); timer = setInterval(() => !document.hidden && Date.now() - got > 29e3 && ask(), 10e3);
  }

  /** Juna: haku, kartta, lähimmät asemat, selaus ja asetukset samassa paneelissa. */
  function find() {
    trackOnce('juna_paneeli'); clearInterval(timer); const n = count(), by = act.nearby().length;
    show('find', 0, head('', 'Juna', '') + `<label class="lbl" for="q">Junan numero tai asema</label><input id="q" class="field" type="search" placeholder="Esim. Tampere tai IC 148" autocomplete="off" enterkeyhint="search"><div class="res"></div><p class="sr" role="status" data-n></p>
      <div class="rows">${row('map', MAP, 'Kaikki junat kartalla', n + ' liikkeellä')}${by ? row('by', OUT, 'Junat lähellä', `${by} ${by === 1 ? 'juna' : 'junaa'} tämän junan ympärillä`) : ''}${row('near', NEAR, 'Lähimmät asemat', 'Kysyy sijaintiasi vasta tästä')}${row('dice', DICE, 'Selaa satunnaisia junia', 'Nuolilla junan kyydistä toiseen')}${row('set', SET, 'Asetukset', 'Kuvakulma, valo, sää, junat ja maisema')}${row('about', INFO, 'Tietoja ja lähteet', 'Aineistot, lisenssit ja käyttöohje')}</div>`);
    const f = sheet.querySelector('.field'), res = sheet.querySelector('.res'), rows = sheet.querySelector('.rows');
    f.oninput = () => {
      const q = f.value.trim().toLowerCase().replace(/\s+/g, ' '); rows.hidden = !!q; if (!q) { res.innerHTML = ''; sheet.querySelector('[data-n]').textContent = ''; return; }
      const st = [...state.stations.values()].filter(s => s.passenger && s.name.toLowerCase().includes(q)).sort((a, b) => a.name.toLowerCase().indexOf(q) - b.name.toLowerCase().indexOf(q) || a.name.localeCompare(b.name, 'fi')).slice(0, 6);
      const all = [...state.trains.values()].filter(t => t.type);
      const tr = all.filter(t => `${t.type} ${t.num}`.toLowerCase().startsWith(q) || `${t.type}${t.num}`.toLowerCase().startsWith(q) || String(t.num).startsWith(q) || t.line.toLowerCase() === q).slice(0, 10);
      res.innerHTML = st.slice(0, tr.length ? 3 : 6).map(stationRow).join('') + tr.map(t => `<button data-t="${esc(t.id)}">${badge(t)}<span>${esc(sname(t.rows[0]?.code))} – ${esc(sname(destination(t.rows)))}</span><small>${esc(t.num)}</small></button>`).join('') || '<p class="msg">Ei osumia. Haku löytää asemat ja nyt liikkeellä olevat junat.</p>';
      sheet.querySelector('[data-n]').textContent = `${st.length + tr.length} osumaa`;
      res.querySelectorAll('[data-t]').forEach(e => (e.onclick = () => { const t = state.trains.get(e.dataset.t); if (t) { shut(); act.startRide(t); } })); bindStations();
    };
    bindRows();
  }
  const stationRow = s => `<button data-s="${esc(s.code)}"><span>${esc(s.name)}</span><small>${s.d === undefined ? 'kaikki pysähtyvät junat' : s.d < 950 ? Math.round(s.d / 10) * 10 + ' m' : (s.d / 1000).toFixed(s.d < 9950 ? 1 : 0).replace('.', ',') + ' km'}</small></button>`;
  const rowDo = { map: () => { shut(); act.showMap(); }, by, near, dice: () => { shut(); act.browse(); }, set: () => layers(), about: () => $('#about').showModal() };
  const bindRows = () => sheet.querySelectorAll('[data-r]').forEach(b => (b.onclick = () => rowDo[b.dataset.r]()));
  /** Samat junat, jotka voi tunnistaa myös koskettamalla. Luettelo toimii näppäimistöllä ja ruudunlukijalla. */
  function by() {
    clearInterval(timer); const list = act.nearby();
    show('by', 0, head('', 'Junat lähellä', 'Lähin ensin. Valinta vie junan kyytiin') + `<div class="res">${list.map(t => `<button data-t="${esc(t.id)}">${badge(t)}<span>${esc(route(t))}</span><small>${esc(t.num)}</small></button>`).join('') || '<p class="msg">Lähellä ei ole nyt muita junia.</p>'}</div>`);
    sheet.querySelectorAll('[data-t]').forEach(e => (e.onclick = () => { const t = state.trains.get(e.dataset.t); shut(); if (t) act.startRide(t); else toast('Juna ei enää lähetä sijaintiaan.'); }));
  }
  function near() {
    if (!navigator.geolocation) return toast('Selain ei anna sijaintia.'); load('Haetaan sijaintia', 'Selain voi kysyä luvan', { wait: 300, who: 'paikka' });
    navigator.geolocation.getCurrentPosition(({ coords: c }) => {
      loaded('paikka'); const list = [...state.stations.values()].filter(s => s.passenger).map(s => ({ ...s, d: dist(c.longitude, c.latitude, s.lon, s.lat) })).sort((a, b) => a.d - b.d).slice(0, 6);
      show('near', 0, head('', 'Lähimmät asemat', 'Etäisyys linnuntietä') + `<div class="res">${list.map(stationRow).join('')}</div>`); bindStations();
    }, () => { loaded('paikka'); toast('Sijaintia ei saatu. Salli sijainti selaimen asetuksista.'); }, { timeout: 8000, maximumAge: 6e4 });
  }

  function layers() {
    clearInterval(timer); const o = state.opt, seg = (k, l, v) => `<fieldset><legend>${l}</legend><div class="seg" data-k="${k}">${v.map(([a, b]) => `<button data-v="${a}" aria-pressed="${o[k] === a}">${b}</button>`).join('')}</div></fieldset>`;
    const chk = (k, l) => `<label class="chk">${l}<input type="checkbox" data-c="${k}" ${o[k] ? 'checked' : ''}></label>`;
    show('layers', 0, head('', 'Asetukset', '') + angles() + seg('light', 'Valo', [['nyt', 'Nyt'], ['aamu', 'Aamu'], ['paiva', 'Päivä'], ['ilta', 'Ilta'], ['yo', 'Yö']]) + seg('cat', 'Junat', [['kaikki', 'Kaikki'], ['kauko', 'Kauko'], ['lahi', 'Lähi']]) +
      `<fieldset>${chk('late', 'Vain yli 5 min myöhässä')}${chk('sky', 'Aurinko, kuu, tähdet ja revontulet')}<div class="sub">${chk('weather', 'Oikea sää')}<p data-w></p></div>${chk('photo', 'Oikeat ilmakuvat')}${chk('terrain', 'Maaston muodot')}${chk('trees', 'Puut')}${chk('buildings', 'Rakennukset')}${act.fireworks() ? chk('fireworks', 'Uudenvuoden ilotulitus') : ''}</fieldset>
      ${row('about', INFO, 'Tietoja ja lähteet', 'Aineistot, lisenssit ja käyttöohje')}
      <p class="src">Junat näkyvät lähes reaaliajassa. Viimeisen sijainnin jälkeinen liike arvioidaan junan nopeudesta.</p>`);
    weather(); bindRows(); bindAngles();
    sheet.querySelectorAll('.seg[data-k] button').forEach(b => (b.onclick = () => { o[b.parentNode.dataset.k] = b.dataset.v; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); act.applyOptions(); count(); }));
    sheet.querySelectorAll('[data-c]').forEach(c => (c.onchange = () => { o[c.dataset.c] = c.checked; act.applyOptions(); count(); weather(); }));
  }
  // Kuvakulma painikkeista: sama kuin vetämällä ja nipistämällä.
  function angles() {
    const g = (l, v) => `<fieldset><legend>${l}</legend><div class="seg acts2">${v.map(([a, b]) => `<button data-a="${a}">${b}</button>`).join('')}</div></fieldset>`;
    if (!state.ride) return g('Kartan kulma', [['ylhaalta2', 'Ylhäältä'], ['vinosti', 'Vinosti'], ['pohjoinen', 'Pohjoinen ylös']]);
    if (state.view === 'cab') return g('Katse', [['vasen', 'Vasemmalle'], ['eteen', 'Eteen'], ['oikea', 'Oikealle']]);
    return g('Kuvakulma', [['edesta', 'Edestä'], ['sivulta', 'Sivulta'], ['takaa', 'Takaa'], ['ylhaalta', 'Ylhäältä']]) + g('Etäisyys', [['lahella', 'Lähellä'], ['keski', 'Tavallinen'], ['kaukana', 'Kaukana'], ['suomi', 'Koko Suomi']]);
  }
  const bindAngles = () => sheet.querySelectorAll('[data-a]').forEach(b => (b.onclick = () => act.setAngle(b.dataset.a)));
  /** Vallitseva sää asetuksen alle; tyhjä, kunnes havainnot on haettu. */
  function weather() { const p = mode === 'layers' && sheet.querySelector('[data-w]'); if (p) { const s = act.weatherText(); p.textContent = s && 'Nyt ' + s; p.hidden = !s; } }

  // ---------- alapalkki ----------
  // Tiedot ja painikkeet ovat aina näkyvissä. Vain koko ruudun tila piilottaa ne.
  let hinted = false, hornTip = false, shape = '', hudAt = 0;
  const hint = () => { if (hinted || state.view !== 'chase') return; hinted = true; toast(matchMedia('(pointer: coarse)').matches ? 'Voit liikuttaa näkymää sormella. Nipistämällä pääset koko Suomen kartalle asti.' : 'Voit liikuttaa näkymää hiirellä. Rullalla pääset koko Suomen kartalle asti.'); };
  const set = (q, text, html) => { const e = info.querySelector(q); if (!e || e.told === text) return; e.told = text; html ? (e.innerHTML = html) : (e.textContent = text); };
  function rideUI() {
    hornUp(); const t = state.ride, sel = state.browse && state.view === 'chase'; if (!t) leaveFull();
    const s = [t?.id, t?.type, sel, state.view].join('|'); if (s !== shape) {
      const had = info.contains(document.activeElement) && document.activeElement.dataset.b; shape = s;
      const main = b => `<button class="main" data-b="info" aria-describedby="infoTip">${b}</button>`;
      info.innerHTML = !t ? `<div class="main map"><span class="txt"><b data-h></b><span data-p></span></span></div>`
        : sel ? `<button class="sq" data-b="prev" aria-label="Edellinen juna">${PREV}</button><div class="mid" role="group" aria-label="Selaa satunnaisia junia"><p class="lead">Selaa satunnaisia junia</p>${main(`${badge(t)}<span class="txt"><b data-h></b><span data-p></span></span>`)}</div><button class="sq" data-b="next" aria-label="Seuraava juna">${NEXT}</button>`
        : main(`${badge(t)}<span class="txt"><b data-h></b><span data-p></span></span><span class="spd" data-kmh></span>`);
      info.className = sel ? 'sel' : '';
      const on = (b, f) => { const e = info.querySelector(`[data-b=${b}]`); if (e) e.onclick = f; }; on('prev', () => act.browse(-1)); on('next', () => act.browse(1)); on('info', () => train(state.ride));
      if (had) info.querySelector(`[data-b=${had}]`)?.focus();
    }
    viewBtn.innerHTML = !t || act.aloft() ? OUT + 'Kyytiin' : state.view === 'chase' ? CAB + 'Ohjaamo' : OUT + 'Ulkoa';
    if (mode === 'my' && arg !== t?.id) shut(); myRow(); cab.hidden = state.view !== 'cab' || !t; document.body.classList.toggle('incab', !cab.hidden); if (!cab.hidden) cabUI(); hudAt = 0; hud(); paintStatus(); if (t) hint();
  }
  function cabUI() {
    cab.innerHTML = `<button data-c="wipe" aria-pressed="${state.wipers}">${WIPERS}Pyyhkijät</button>${hornSupported() ? `<button data-c="horn" class="horn">${HORN}Torvi</button>` : ''}${act.tiltSupported() ? `<button data-c="tilt" aria-pressed="${state.tilt}">${TILT}Kallistus</button>` : ''}`;
    const wipe = cab.querySelector('[data-c=wipe]'), horn = cab.querySelector('.horn'), tilt = cab.querySelector('[data-c=tilt]');
    wipe.onclick = () => { trackOnce('pyyhkijat'); wipe.setAttribute('aria-pressed', act.toggleWipers()); }; if (horn) bindHorn(horn);
    if (tilt) tilt.onclick = async () => {
      const a = await act.toggleTilt(); if (a === 'granted') trackOnce('kallistus'); tilt.setAttribute('aria-pressed', state.tilt);
      if (a === 'granted') toast('Kallista puhelinta, niin katse kääntyy.'); else if (a !== 'off') toast('Liiketunnistin ei ole käytössä. Sulje selain kokonaan ja avaa se uudelleen, niin lupaa voi pyytää uudestaan.', 9000);
    };
  }
  viewBtn.onclick = () => {
    if (!state.ride) { const t = state.selected; close(); return t ? act.startRide(t) : act.browse(); }
    if (act.aloft()) { shut(); return act.closer(); }
    untag();
    state.view = state.view === 'chase' ? 'cab' : 'chase'; if (state.view === 'cab') { primeHorn(); trackOnce('ohjaamo'); } $('#toast').hidden = true; if (mode === 'layers') layers(); rideUI();
  };
  // Koko ruudun tilassa logo näkyy, mutta ei ole painike: vahinkokosketus ei saa vaihtaa junaa.
  const fullName = () => { fullBtn.setAttribute('aria-label', isFull() ? 'Poistu koko ruudun tilasta' : 'Koko ruutu'); $('#top').inert = isFull(); }; fullBtn.innerHTML = FULL; fullName();
  new MutationObserver(fullName).observe(document.body, { attributeFilter: ['class'] });
  fullBtn.onclick = () => { if (isFull()) return leaveFull(); untag(); close(); trackOnce('koko_ruutu'); enterFull(); };
  $('#findBtn').onclick = () => (mode === 'find' ? close() : find());
  $('#home').onclick = () => { close(); act.browse(); };
  /** Torvi soi niin kauan kuin painiketta pidetään pohjassa. Näppäimistöllä ja ruudunlukijalla tulee yksi töräys. */
  function bindHorn(b) {
    const up = () => { if (!b.classList.contains('on')) return; b.classList.remove('on'); hornUp(); };
    b.onpointerdown = e => { if (e.button) return; trackOnce('torvi'); b.setPointerCapture(e.pointerId); b.classList.add('on'); hornDown(); };
    b.onpointerup = b.onpointercancel = b.onlostpointercapture = up; b.oncontextmenu = e => e.preventDefault();
    b.onclick = e => {
      if (!e.detail) { hornDown(); setTimeout(hornUp, 700); }
      if (!hornTip && /iPhone|iPad/.test(navigator.userAgent)) { hornTip = true; toast('Pidä pohjassa, niin torvi soi pidempään. Jos ääntä ei kuulu, ota puhelimen äänetön tila pois.', 6000); }
    };
  }
  document.addEventListener('visibilitychange', () => document.hidden && hornUp());
  /** Puhelimen oma jakovalikko; jos sitä ei ole, linkki kopioidaan. Kartalta jaetaan sovelluksen linkki. */
  // Tunnus ei saa olla shareBtn: esimerkiksi Braven somepainikkeiden esto (Fanboy's Social List) piilottaa sen.
  linkBtn.innerHTML = SHARE + 'Jaa'; $('#findBtn').innerHTML = FIND + 'Juna';
  linkBtn.onclick = async () => {
    const base = new URL('.', location.origin + location.pathname).href, url = state.ride ? shareUrl(state.ride, base) : base + SHARED;
    track('jako', { kohde: state.ride ? trainSlug(state.ride) : 'sovellus' });
    const t = state.ride, shared = tulos => note('jako', { sisalto: t ? 'juna' : 'sovellus', juna: t ? String(t.num) : undefined, tulos });
    if (navigator.share) try { await navigator.share({ url }); shared('jaettu'); return; } catch (e) { if (e.name === 'AbortError') return shared('peruttu'); }
    try { await navigator.clipboard.writeText(url); shared('kopioitu'); } catch { shared('virhe'); toast('Kopiointi ei onnistunut. Voit kopioida linkin osoiteriviltä.'); return; }
    toast(state.ride ? 'Junan linkki kopioitu' : 'Raidelinnun linkki kopioitu'); linkBtn.innerHTML = CHECK + 'Jaa'; setTimeout(() => (linkBtn.innerHTML = SHARE + 'Jaa'), 2000);
  };
  /** Mitä käyttäjälle kerrotaan: odottajalle oma asema, linkistä tulleelle perilläolo, muille seuraava asema. */
  function facts(t) {
    const end = [...t.rows].reverse().find(r => r.stop && !r.cancelled);
    // Kun oma asema on omalla rivillään, ylärivillä on junan reitti ja nopeus.
    if (state.station && stationView(t.rows, state.station, Date.now())) return { h: route(t), p: !end ? '' : end.act ? 'perillä' : `pääteasemalla ${hm(end.est || end.sched)}`, own: true };
    const n = state.linked && end && !end.act ? end : act.nextStop(t);
    if (!n) return { h: t.rows.length ? 'Pääteasema' : 'Juna ' + t.num, p: '' };
    const when = n.est || n.sched, m = Math.max(0, Math.round((when - Date.now()) / 6e4)), h = `${sname(n.code)} ${hm(when)}`, track = n.track ? `raide ${n.track}` : '';
    return { h, p: n === end && state.linked ? `perillä ${duration(m)} päästä` : track, own: n === end && state.linked };
  }
  /** Kyydissä olevan junan sijaintia odotetaan, vaikka palvelu vastaa. Ruudunlukijalle kerrotaan vain muutos samassa junassa. */
  let held = null, heldBy = null;
  function hold(t) {
    const w = t && link.state === 'live' ? act.waiting(t) : null, was = heldBy === t && held; heldBy = t; if (!!w === !!held && !!w === !!was) { held = w; return; } held = w; paintStatus();
    if (w) $('#tila').textContent = `Odotetaan junan sijaintia. ${lastKnown(w)}.`; else if (was && link.state === 'live') $('#tila').textContent = 'Junan sijainti päivittyy taas.';
  }
  function hud() {
    const now = performance.now(); if (now - hudAt < 500) return; hudAt = now; const t = state.ride; hold(t);
    if (!t) { const n = count(); set('[data-h]', `${n} junaa liikkeellä`); set('[data-p]', 'Napauta junaa tai asemaa'); return; }
    const v = Math.round((t.motion.speedAt(Date.now() - state.offset) || 0) * 3.6), f = facts(t), d = act.delay(t), dl = d > 0 ? `<span class="late">${d} min myöhässä</span>` : d === null || !f.h ? '' : 'ajallaan'; set('[data-h]', f.h);
    const off = link.state !== 'live' ? `Tiedot klo ${hm(link.at)}` : '', sel = info.className === 'sel', parts = off ? [off] : held ? [lastKnown(held)] : sel ? [`${v} km/h`, dl] : f.own ? [f.p, !state.station && d > 0 && f.p.length < 18 ? dl : ''] : [f.p, dl]; const html = parts.filter(Boolean).join(', '); set('[data-p]', html, html || ' ');
    myRow(); const still = act.waiting(t); set('[data-kmh]', still ? '' : String(v), still ? '' : `<b>${v}</b> km/h`); // vanhaa nopeutta ei näytetä nykyisenä
  }

  // ---------- oma asema ----------
  // Odottaja ja matkustaja näkevät ajan valitsemalleen asemalle. Satunnaisesti selatuissa junissa valintaa ei ole.
  const myBtn = $('#myBtn'), ask = () => (state.linked ? 'Mille asemalle odotat junaa?' : 'Valitse oma asema');
  const BIG = { now: 'nyt', cancelled: 'Peruttu' };
  function myHtml(v, stale) {
    const big = v.state === 'done' ? (v.origin ? 'Lähti' : 'Perillä') : BIG[v.state] || duration(v.minutes), track = v.track ? `raide ${v.track}` : '';
    const late = v.late > 0 ? `<span class="late">${esc(v.late)} min myöhässä</span>` : v.state === 'coming' ? 'ajallaan' : '';
    const sub = v.state === 'cancelled' ? 'Juna ei pysähdy täällä' : v.state === 'done' ? [v.origin ? 'lähtö' : 'saapui', track].filter(Boolean).join(', ')
      : stale ? `arvio, tiedot klo ${hm(stale)}` : [v.origin ? 'lähtee' : '', esc(track), v.state === 'now' && !v.origin ? 'saapumassa' : late].filter(Boolean).join(', ');
    return `<span class="t"><b>${esc(sname(v.code))} ${hm(v.when)}</b><small>${sub}</small></span><span class="m">${big}</span>${NEXT}<span class="sr">, vaihda asema</span>`;
  }
  const paint = (e, html, set) => { if (e.told === html) return; e.told = html; e.innerHTML = html; e.classList.toggle('set', set); };
  /** Alapalkin oma rivi: ennen valintaa kysymys, valinnan jälkeen aika asemalle. */
  function myRow() {
    const t = state.ride, now = Date.now(), ok = t && !state.browse && isPassenger(t), v = ok && state.station ? stationView(t.rows, state.station, now) : null;
    const show = !!v || (ok && upcoming(t.rows, now).length > 0); if (myBtn.hidden === show) myBtn.hidden = !show;
    document.body.classList.toggle('hasmy', show); if (show) paint(myBtn, v ? myHtml(v, link.state === 'live' ? 0 : link.at) : esc(ask()), !!v);
  }
  const options = (rows, code) => upcoming(rows, Date.now()).map(v => `<button data-m="${esc(v.code)}" aria-pressed="${v.code === code}"><span class="h">${hm(v.when)}</span><b>${esc(sname(v.code))}</b><span class="m">${v.state === 'now' ? 'nyt' : duration(v.minutes)}</span></button>`).join('')
    + (code ? '<button data-m="" class="none">Ei omaa asemaa</button>' : '');
  function my(t) {
    clearInterval(timer);
    show('my', t.id, head('', ask(), esc(`Näet, milloin ${shareName(t)} on siellä. Voit vaihtaa asemaa milloin tahansa.`)) + `<div class="pick">${options(t.rows, state.station)}</div>`);
    sheet.querySelectorAll('[data-m]').forEach(b => (b.onclick = () => {
      const code = b.dataset.m || null; shut(); act.setStation(code); if (myBtn.hidden) return; myBtn.focus({ preventScroll: true });
      const v = code && stationView(t.rows, code, Date.now()); if (v) $('#tila').textContent = `Oma asema ${sname(code)}, ${hm(v.when)}.`;
    }));
  }
  myBtn.onclick = () => { if (!state.ride) return; trackOnce('oma_asema'); mode === 'my' ? close() : my(state.ride); };
  // Sama valinta ilmoituksessa, kun junaa odotetaan ennen kuin se näkyy kartalla.
  const goneSt = $('#goneSt'); let st = null, choosing = false, stTimer = 0;
  function goneStation() {
    const v = st?.code && !choosing ? stationView(st.rows, st.code, Date.now()) : null;
    const html = !st ? '' : choosing ? `<div class="pick">${options(st.rows, st.code)}</div>` : v ? `<button class="my set">${myHtml(v, 0)}</button>` : upcoming(st.rows, Date.now()).length ? '<button class="my">Mille asemalle odotat junaa?</button>' : '';
    if (goneSt.told === html) return; goneSt.told = html; goneSt.innerHTML = html;
    const open = goneSt.querySelector('.my'); if (open) open.onclick = () => { choosing = true; goneStation(); goneSt.querySelector('button')?.focus(); };
    goneSt.querySelectorAll('[data-m]').forEach(b => (b.onclick = () => { st.code = b.dataset.m || null; st.pick(st.code); choosing = false; goneStation(); goneSt.querySelector('button')?.focus(); }));
  }
  const goneRows = rows => { if (st) { st.rows = rows; goneStation(); } };

  // ---------- kosketetun junan lappu ----------
  // Näkyy hetken ja häviää itsestään, mutta ei silloin, kun käyttäjä on juuri siinä (hiiri tai näppäimistö).
  const tagBox = $('#tag'), TAG_MS = 10e3; let tagged = null, tagT = 0;
  const untag = () => {
    if (!tagged) return; clearTimeout(tagT); tagged = null; const had = tagBox.contains(document.activeElement); tagBox.hidden = true; if (had) info.querySelector('[data-b=info]')?.focus({ preventScroll: true }); map.triggerRepaint();
  };
  const fade = () => { clearTimeout(tagT); tagT = setTimeout(() => (tagBox.matches(':hover, :focus-within') ? fade() : untag()), TAG_MS); };
  /** back = kosketuskohta metreinä keulasta, jotta lappu osoittaa siihen, mihin koskettiin. */
  function tag(t, back) {
    if (isFull()) return; // koko ruudun tilassa ei tuoda painikkeita
    const own = t === state.ride, name = t.type ? title(t) : 'Juna ' + t.num; tagged = { train: t, back };
    tagBox.innerHTML = `<div class="who">${badge(t)}<p><b>${esc(route(t))}</b><span>${esc(name)}</span></p></div>${own ? '<p class="own">Olet tämän junan kyydissä</p>' : '<button class="go">Hyppää kyytiin</button>'}<i aria-hidden="true"></i>`;
    tagBox.setAttribute('aria-label', name); tagBox.style.visibility = 'hidden'; tagBox.hidden = false; $('#toast').hidden = true;
    $('#tila').textContent = `${name}, ${route(t)}.${own ? ' Olet tämän junan kyydissä.' : ''}`;
    const go = tagBox.querySelector('.go'); const born = performance.now(); if (go) go.onclick = () => { if (performance.now() - born < 400) return; untag(); act.startRide(t); }; // kaksoisnapautus ei saa viedä vahingossa kyytiin
    fade(); map.triggerRepaint();
  }
  function moveTag(place) {
    const top = $('#top').getBoundingClientRect().bottom + 4, dock = (cab.hidden ? $('#dock') : cab).getBoundingClientRect(), { x, y, under, tip } = place([tagBox.offsetWidth, tagBox.offsetHeight], { left: 12, right: innerWidth - 12, top, bottom: dock.top - 8 });
    tagBox.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`; tagBox.style.visibility = ''; tagBox.className = tip === null ? '' : under ? 'under' : 'over'; if (tip !== null) tagBox.style.setProperty('--tip', Math.round(tip) + 'px');
  }

  // ---------- palvelun tila ----------
  let link = { state: 'live', at: 0 }; const TELL = { live: 'Live', poikki: 'Yhdistetään', vanha: 'Tiedot myöhässä', odottaa: 'Odotetaan sijaintia' };
  const paintStatus = () => { const e = $('#live'), s = held ? 'odottaa' : link.state; e.className = 'live ' + s; e.textContent = TELL[s]; };
  /** live, poikki (haku ei onnistu) tai vanha (palvelu vastaa vanhoilla tiedoilla). Ruudunlukijalle kerrotaan vain muutos. */
  function status(s, at = 0) {
    if (link.state === s) { link.at = at; return; } link = { state: s, at }; hudAt = 0; paintStatus(); hud();
    $('#tila').textContent = s === 'live' ? 'Yhteys palautui, tiedot ovat taas ajan tasalla.' : s === 'poikki' ? `Yhteys katkesi. Tiedot ovat kello ${hm(at)}. Yhdistämme itse uudelleen.` : `Junatiedot ovat myöhässä, viimeisin on kello ${hm(at)}.`;
  }
  // Yksi latausnäkymä kaikkeen: sama paikka ja animaatio, vain teksti vaihtuu.
  const box = $('#load'); let loadT = 0, owner = '';
  function load(h, p, { stuck = false, wait = 0, who = 'juna' } = {}) {
    clearTimeout(loadT); owner = who; if (wait) { loadT = setTimeout(() => load(h, p, { stuck, who }), wait); return; }
    for (const [q, v] of [['.h', h], ['.p', p]]) { const e = box.querySelector(q); if (e.textContent !== v) e.textContent = v; }
    box.classList.toggle('stuck', stuck); box.querySelector('button').hidden = !stuck; box.hidden = false;
    if (!state.ride) set('[data-p]', stuck ? 'Odotetaan junatietoja' : 'Avataan junaa');
  }
  const loading = () => !box.hidden;
  function loaded(who = 'juna') { if (who !== owner) return; clearTimeout(loadT); box.hidden = true; document.body.classList.remove('booting'); }
  box.querySelector('button').onclick = act.wake;

  const count = () => { const n = [...state.trains.values()].filter(act.visible).length, v = mode === 'train' && sheet.querySelector('[data-v]'); if (v) v.textContent = speed(arg); if (!state.ride && !document.body.classList.contains('booting')) set('[data-h]', `${n} junaa liikkeellä`); return n; };
  let tt; function toast(m, ms = 6000) { const e = $('#toast'); e.textContent = m; e.hidden = false; clearTimeout(tt); tt = setTimeout(() => (e.hidden = true), ms); }
  // Ilmoitus, kun linkin juna ei ole seurattavissa. Modaali dialogi vie ruudunlukijan ja näppäimistön suoraan siihen.
  const goneBox = $('#gone'); let goneDo = null;
  function gone(note, to) {
    goneDo = note ? to : null; clearInterval(stTimer); st = note ? to.station : null; choosing = false; goneStation(); if (!note) return goneBox.open && goneBox.close();
    if (st) stTimer = setInterval(goneStation, 10e3);
    $('#goneH').textContent = note.h; $('#goneP').textContent = note.p; $('#goneNow').hidden = !to.other; $('#goneNow').textContent = `Seuraa nyt kulkevaa junaa ${note.train}`; $('#about').close(); untag(); if (!goneBox.open) goneBox.showModal();
  }
  // Sulkeminen painikkeella, taustaa koskettamalla tai Esc-näppäimellä päättää myös odottamisen.
  const leave = then => { const to = goneDo; goneDo = null; clearInterval(stTimer); goneBox.close(); to?.closed(); then?.(to); };
  $('#goneNow').onclick = () => leave(to => to?.other?.()); $('#gonePick').onclick = () => leave(() => find()); $('#goneX').onclick = () => leave(); goneBox.onclick = e => { if (e.target === goneBox) leave(); }; goneBox.oncancel = e => { e.preventDefault(); leave(); };
  const year = new Date().getFullYear(); if (year > 2026) $('#year').textContent = `2026–${year}`;
  $('#aboutX').onclick = () => $('#about').close(); $('#about').onclick = e => { if (e.target.id === 'about') $('#about').close(); };
  $('#src').onclick = e => { if (!e.target.closest('[href="#tietoja"]')) return; e.preventDefault(); $('#about').showModal(); };
  addEventListener('keydown', e => { if ($('#about').open || $('#gone').open) return; if (e.key === 'Escape') { if (tagged) untag(); else close(); } if (e.key === '/' && e.target.tagName !== 'INPUT') { e.preventDefault(); find(); } });
  rideUI(); set('[data-h]', 'Suomen junat livenä');
  return { gone, goneRows, tag, untag, moveTag, tagged: () => tagged, train, station, close, count, toast, ride: rideUI, hud, weather, load, loaded, loading, status, refresh: () => { if (mode === 'train') train(arg); if (state.ride) rideUI(); if (mode === 'my' && state.ride) my(state.ride); } };
}
