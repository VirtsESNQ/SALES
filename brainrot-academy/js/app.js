import { S, load, checkAll, takeRewards, settleStreak } from './core.js';
import { icon } from './art.js';
import { $, toast, setMusic, openSheet } from './fx.js';
import { showRewards, mascot } from './ui.js';
import { setExitHandler } from './session.js';
import { renderStudy, renderDeck, renderCollection, renderProgress, renderProfile, applyLook } from './views.js';
import { renderHome, onboarding, askConflict } from './home.js';
import { initCloud, onCloud } from './cloud.js';

load();

const TABS = [
  ['home', 'home', 'Learn'], ['study', 'study', 'Decks'], ['collection', 'collection', 'Collection'], ['progress', 'progress', 'Progress'], ['profile', 'profile', 'Me'],
];

function nav(active) {
  $('#nav').innerHTML = TABS.map(([k, ic, n]) => `<a href="#/${k}" class="${active === k ? 'on' : ''}" ${active === k ? 'aria-current="page"' : ''}>${icon(ic)}<span>${n}</span></a>`).join('');
}

let lastRoute = '';
function render() {
  const [, route = 'home', arg] = (location.hash || '#/home').split('/');
  const view = $('#view');
  nav(route === 'deck' ? 'study' : route);
  const keepScroll = lastRoute === location.hash;
  const y = window.scrollY;
  ({ home: renderHome, study: renderStudy, deck: el => renderDeck(el, arg), collection: renderCollection, progress: renderProgress, profile: renderProfile }[route] || renderHome)(view);
  if (!keepScroll) { window.scrollTo(0, 0); view.classList.remove('enter'); void view.offsetWidth; view.classList.add('enter'); }
  else window.scrollTo(0, y);
  lastRoute = location.hash;
  applyLook();
}

window.addEventListener('hashchange', render);
window.addEventListener('ba:refresh', render);
window.addEventListener('ba:storage-full', () => toast('⚠️ Device storage is full. Try removing card images, or export a backup.', 'bad'));
setExitHandler(render);
onCloud(() => { if (location.hash.startsWith('#/profile')) render(); });

const streakNews = settleStreak();
applyLook();
render();
checkAll();
const initial = takeRewards();
if (!S.onboarded) onboarding();
else {
  if (streakNews?.type === 'frozen') toast(`<span class="t-ico">🧊</span><span><b>Streak freeze used.</b> Your streak survived ${streakNews.used} missed day${streakNews.used > 1 ? 's' : ''}. Close one!</span>`, 'green');
  if (streakNews?.type === 'lost') openSheet(`<div class="center"><div class="mascot-l">${mascot('sleeping')}</div>
    <h2 class="sheet-title">Your ${streakNews.lost} day streak took a nap</h2>
    <p class="muted">No drama. Everything you learned is still here. One tiny lesson starts a new streak, and your best is still on the board.</p>
    <button class="btn primary wide big mt" data-close>Start day 1</button></div>`, { cls: 'sheet-center' });
  if (initial.length) showRewards(initial);
}

if (S.user.settings.music) document.addEventListener('pointerdown', () => setMusic(true), { once: true });
initCloud(askConflict);

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
