import { S, load, checkAll, takeRewards } from './core.js';
import { icon } from './art.js';
import { $, toast, setMusic, sheetOpen } from './fx.js';
import { showRewards } from './ui.js';
import { setExitHandler } from './session.js';
import { renderHome, renderStudy, renderDeck, renderCollection, renderProgress, renderProfile, applyLook, onboarding } from './views.js';

load();

const TABS = [
  ['home', 'Home'], ['study', 'Study'], ['collection', 'Collection'], ['progress', 'Progress'], ['profile', 'Profile'],
];

function nav(active) {
  $('#nav').innerHTML = TABS.map(([k, n]) => `<a href="#/${k}" class="${active === k ? 'on' : ''}" ${active === k ? 'aria-current="page"' : ''}>${icon(k)}<span>${n}</span></a>`).join('');
}

let lastRoute = '';
function render() {
  const [, route = 'home', arg] = (location.hash || '#/home').split('/');
  const view = $('#view');
  const tab = route === 'deck' ? 'study' : route;
  nav(tab);
  const keepScroll = lastRoute === location.hash;
  const y = window.scrollY;
  ({ home: renderHome, study: renderStudy, deck: el => renderDeck(el, arg), collection: renderCollection, progress: renderProgress, profile: renderProfile }[route] || renderHome)(view);
  if (!keepScroll) { window.scrollTo(0, 0); view.classList.remove('enter'); void view.offsetWidth; view.classList.add('enter'); }
  else window.scrollTo(0, y);
  lastRoute = location.hash;
}

window.addEventListener('hashchange', render);
window.addEventListener('ba:refresh', render);
window.addEventListener('ba:storage-full', () => toast('⚠️ Device storage is full. Try removing card images, or export a backup.', 'bad'));
setExitHandler(render);

applyLook();
render();
checkAll();
const initial = takeRewards();
if (!S.onboarded) onboarding();
else if (initial.length) showRewards(initial);

// Music needs a user gesture to start.
if (S.user.settings.music) document.addEventListener('pointerdown', () => setMusic(true), { once: true });

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
