// Lupakysely käyttötilastoon. Valinnan voi muuttaa Tietoja-ikkunassa.
import { choice, live, setStats } from './stats.js';
const ask = document.getElementById('ask'), box = document.getElementById('statsOn');
const answer = yes => { setStats(yes); box.checked = yes; ask.hidden = true; };
box.checked = choice() === '1';
box.onchange = () => answer(box.checked);
for (const b of ask.querySelectorAll('button')) b.onclick = () => answer(b.value === '1');
ask.querySelector('a').onclick = e => { e.preventDefault(); document.getElementById('about').showModal(); box.scrollIntoView({ block: 'center' }); };
ask.hidden = !live || choice() !== null;
