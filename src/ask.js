// Peukkukysymys onnistuneen hetken jälkeen. Vain tilaston sallineille, enintään yksi käyntiä kohti.
// Vastaus on painikkeen painallus: ei vapaata tekstiä eikä tunnistetta.
import { allowed, flush, note, smooth, fresh } from './stats.js';
const KEY = 'raidelintu-kysely', PAUSE = 30 * 864e5;
export const QUESTIONS = {
  loytyi: ['Löysitkö junasi helposti?', 'En'],
  perilla: ['Oliko junan seuraaminen helppoa?', 'Ei'],
  jako: ['Oliko jakaminen helppoa?', 'Ei'],
};
const UP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11v9H4v-9zM7 11l4-8c1.7 0 2.6 1.2 2.3 2.8L12.7 9H19a2 2 0 0 1 2 2.4l-1.4 7A2 2 0 0 1 17.6 20H7"/></svg>';
let done = false, open = null, current = () => ({});

/** Mistä saadaan käynnissä olevan seurannan tiedot vastauksen mukaan. */
export const context = f => { current = f; };
/** Vastauksen tai sulkemisen jälkeen kysymyksissä pidetään kuukauden tauko. */
export const paused = (until, now) => +until > now;
const rest = () => { try { localStorage.setItem(KEY, String(Date.now() + PAUSE)); } catch { /* tallennus estetty */ } };
const resting = () => { try { return paused(localStorage.getItem(KEY), Date.now()); } catch { return true; } };

const close = () => {
  if (!open) return; const { box } = open, had = box.contains(document.activeElement); open = null; box.remove();
  if (had) document.getElementById('findBtn')?.focus({ preventScroll: true });
};
/** Kutsutaan kerran sekunnissa: kysymys väistyy, jos juna tai näkymä vaihtuu. */
export function sync(key) { if (open && !open.answered && open.key !== key) close(); }
export const viewKey = state => `${state.ride?.id || ''}|${state.view}`;

export function offer(kysymys, state) {
  const doc = globalThis.document;
  if (!doc || done || fresh() || !allowed() || doc.hidden || state.view === 'cab' || doc.body.classList.contains('full') || resting()) return;
  const dialog = doc.getElementById('gone'), [text, no] = QUESTIONS[kysymys]; done = true;
  const box = doc.createElement('div'); box.className = 'fb'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', text);
  box.innerHTML = `<p>${text}</p><button>${UP}Kyllä</button><button class="dn">${UP}${no}</button><button class="shut" aria-label="Sulje kysymys">×</button>`;
  if (dialog.open) doc.getElementById('goneFb').append(box); else doc.querySelector('#dock .acts').before(box);
  open = { box, key: viewKey(state), answered: false };
  const [yes, nope, shut] = box.querySelectorAll('button');
  const answer = vastaus => {
    rest(); open.answered = true; note('peukku', { kysymys, vastaus, sujuvuus: smooth(), ...current() }); flush();
    box.innerHTML = '<p tabindex="-1">Kiitos vastauksesta!</p>'; box.firstChild.focus({ preventScroll: true }); setTimeout(close, 4000);
  };
  yes.onclick = () => answer('kylla'); nope.onclick = () => answer('ei'); shut.onclick = () => { rest(); close(); };
  doc.getElementById('tila').textContent = text;
}
