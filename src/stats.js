// Käytön mittaus Simple Analyticsilla. Ei evästeitä eikä mitään kävijää yksilöivää: tapahtumiin vain junan tunnus ja valinnat.
// Ennen mittausskriptin latautumista tapahtumat jäävät jonoon, jonka skripti lähettää.
const w = globalThis.window, seen = new Set();
if (w) w.sa_event ||= (...args) => (w.sa_event.q ||= []).push(args);
export const track = (name, data) => w?.sa_event(name, data);
/** Usein toistuvat toiminnot lasketaan kerran käyntiä kohti. */
export const trackOnce = (name, data) => { if (!seen.has(name)) { seen.add(name); track(name, data); } };
