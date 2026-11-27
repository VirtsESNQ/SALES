// Shared UI components.
import { S, levelInfo, collectibleDefs, currentTitle } from './core.js';
import { brainSVG, icon } from './art.js';
import { ACHIEVEMENTS, SUBJECTS } from './data.js';
import { esc, openSheet, sfx, burst, toast, haptic, motionOK } from './fx.js';

export function mascot(expr = 'happy', cls = '') {
  const l = S.user.look;
  return brainSVG({ skin: l.skin, acc: l.acc, expr, cls });
}

export function xpBar(compact = false) {
  const li = levelInfo();
  return `<div class="xpbar ${compact ? 'compact' : ''}">
    <div class="xp-top"><span class="lvl-badge">LV ${li.level}</span><span class="xp-num"><b>${li.into}</b> / ${li.need} XP</span></div>
    <div class="bar"><i style="width:${(li.pct * 100).toFixed(1)}%"></i></div>
    ${compact ? '' : `<div class="xp-foot muted">${li.need - li.into} XP to level ${li.level + 1}</div>`}
  </div>`;
}

export const RARITY = {
  common:    { name: 'Common',    stars: 1 },
  uncommon:  { name: 'Uncommon',  stars: 2 },
  rare:      { name: 'Rare',      stars: 3 },
  epic:      { name: 'Epic',      stars: 4 },
  legendary: { name: 'Legendary', stars: 5 },
};
export const RARITY_ORDER = Object.keys(RARITY);

export function collectibleCard(def, owned = true, { big = false, frame = S.user.look.frame } = {}) {
  const sub = SUBJECTS[def.subject];
  const subName = sub ? sub.name : 'General';
  const col = sub ? sub.color : '#9B5CFF';
  if (!owned) {
    return `<button class="ccard locked ${big ? 'big' : ''}" data-cid="${def.id}" aria-label="Locked: ${esc(def.name)}">
      <div class="cc-inner"><div class="cc-lock">${icon('lock')}</div><div class="cc-q">???</div><div class="cc-cond">${esc(def.cond)}</div>
      <div class="cc-rar r-${def.rarity}">${RARITY[def.rarity].name}</div></div></button>`;
  }
  return `<button class="ccard r-${def.rarity} f-${frame} ${big ? 'big' : ''}" data-cid="${def.id}" style="--cc:${col}" aria-label="${esc(def.name)}, ${RARITY[def.rarity].name}">
    <div class="cc-inner">
      <div class="cc-head"><span class="cc-sub">${esc(subName)}</span><span class="cc-stars">${'★'.repeat(RARITY[def.rarity].stars)}</span></div>
      <div class="cc-art"><div class="cc-rays"></div><span class="cc-glyph">${def.glyph}</span></div>
      <div class="cc-name">${esc(def.name)}</div>
      ${big ? `<div class="cc-flavor">“${esc(def.flavor)}”</div>` : ''}
      <div class="cc-rar r-${def.rarity}">${RARITY[def.rarity].name}</div>
    </div>
    <div class="cc-shine"></div>
  </button>`;
}

export function inspectCollectible(id) {
  const def = collectibleDefs().find(d => d.id === id); if (!def) return;
  const owned = !!S.collectibles[id];
  openSheet(`<div class="center">${collectibleCard(def, owned, { big: true })}
    <p class="muted mt">${owned ? `Unlocked ${new Date(S.collectibles[id]).toLocaleDateString()} · ${esc(def.cond)}` : `How to unlock: <b>${esc(def.cond)}</b>`}</p>
    <button class="btn primary wide mt" data-close>Nice</button></div>`, { cls: 'sheet-center' });
  tiltify();
}

// Subtle 3D tilt on big collectible cards (pointer-driven).
export function tiltify() {
  if (!motionOK()) return;
  document.querySelectorAll('.ccard.big:not([data-tilt])').forEach(card => {
    card.dataset.tilt = 1;
    card.addEventListener('pointermove', e => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      card.style.transform = `rotateY(${x * 18}deg) rotateX(${-y * 18}deg)`;
      card.style.setProperty('--mx', `${(x + 0.5) * 100}%`);
    });
    card.addEventListener('pointerleave', () => { card.style.transform = ''; });
  });
}

/** Shows queued rewards one by one. Achievements/quests as toasts; level-ups and collectibles as reveals. */
export async function showRewards(list) {
  for (const r of list) {
    if (r.type === 'achievement') {
      const a = ACHIEVEMENTS.find(x => x.id === r.id);
      if (a) toast(`<span class="t-ico">${a.icon}</span><span><b>Achievement:</b> ${esc(a.name)} <small>+20 XP</small></span>`, 'gold');
    } else if (r.type === 'quest') {
      toast(`<span class="t-ico">🎯</span><span><b>Daily quest done!</b> ${esc(r.name)} <small>+${r.xp} XP</small></span>`, 'green');
    }
  }
  for (const r of list) {
    if (r.type === 'goal') await goalSheet(r);
    if (r.type === 'level') await levelUpSheet(r);
    if (r.type === 'collectible') await collectibleReveal(r.id);
  }
}

const STREAK_LINES = ['The flame lives. See you tomorrow.', 'Another day, another brain cell saved.', 'Consistency is the cheat code. You’re using it.', 'Your future self just got a little smarter.', 'Daily goal done. TikTok can have you now.'];
function goalSheet(r) {
  return new Promise(res => {
    sfx('level'); haptic([20, 40, 60]);
    const big = r.milestone || r.streak === 1;
    const { el } = openSheet(`<div class="center goal-up ${big ? 'big' : ''}">
      <div class="flame-wrap"><div class="flame">🔥</div><div class="flame-num">${r.streak}</div></div>
      <div class="eyebrow">${r.milestone ? 'Streak milestone' : 'Daily goal done'}</div>
      <h2 class="lu-title">${r.streak === 1 ? 'Day 1. The hardest one.' : `${r.streak} day streak!`}</h2>
      <p class="muted">${r.milestone ? `${r.streak} days in a row. Most people quit after 3. You didn’t.` : STREAK_LINES[r.streak % STREAK_LINES.length]}</p>
      ${r.freeze ? '<div class="unlock"><span>🧊 Streak freeze earned</span><b>Saves you on a missed day</b></div>' : ''}
      <button class="btn primary wide mt" data-close autofocus>${r.streak === 1 ? 'Day 2 tomorrow' : 'Keep it going'}</button></div>`, { cls: 'sheet-center', onClose: res });
    setTimeout(() => { const b = el.querySelector('.flame-wrap').getBoundingClientRect(); burst(b.left + b.width / 2, b.top + b.height / 2, big ? 60 : 30, big ? 1.8 : 1.2); }, 200);
  });
}

function levelUpSheet(r) {
  return new Promise(res => {
    sfx('level'); haptic([20, 40, 20]);
    const unlocks = r.unlocks.length
      ? `<div class="unlock-list">${r.unlocks.map(u => `<div class="unlock"><span class="muted">${u.label}</span><b>${esc(u.name)}</b></div>`).join('')}</div>`
      : `<p class="muted">Bragging rights unlocked. Next cosmetic soon.</p>`;
    const { el } = openSheet(`<div class="center levelup">
      <div class="lu-glow"></div>
      <div class="mascot-xl">${mascot('celebrating', 'bounce-in')}</div>
      <div class="eyebrow">Level up</div>
      <div class="lu-num">${r.level}</div>
      ${unlocks}
      <button class="btn primary wide mt" data-close autofocus>Let’s go</button></div>`, { cls: 'sheet-center', onClose: res });
    setTimeout(() => { const b = el.getBoundingClientRect(); burst(b.left + b.width / 2, b.top + 120, 40, 1.6); }, 150);
  });
}

function collectibleReveal(id) {
  return new Promise(res => {
    const def = collectibleDefs().find(d => d.id === id); if (!def) return res();
    const { el } = openSheet(`<div class="center reveal">
      <div class="eyebrow">New collectible</div>
      <div class="reveal-stage">
        <div class="reveal-flip">
          <div class="reveal-back r-${def.rarity}"><div class="rb-logo">${mascot('excited')}</div><div class="rb-hint">Tap to reveal</div></div>
          <div class="reveal-front">${collectibleCard(def, true, { big: true })}</div>
        </div>
      </div>
      <p class="muted mt reveal-cond" hidden>${esc(def.cond)}</p>
      <button class="btn primary wide mt" data-close hidden>Add to collection</button></div>`, { cls: 'sheet-center', onClose: res });
    const flip = el.querySelector('.reveal-flip');
    const go = () => {
      if (flip.classList.contains('on')) return;
      flip.classList.add('on'); sfx('reveal'); haptic([15, 30, 15]);
      el.querySelector('[data-close]').hidden = false; el.querySelector('.reveal-cond').hidden = false;
      const b = flip.getBoundingClientRect();
      setTimeout(() => burst(b.left + b.width / 2, b.top + b.height / 2, def.rarity === 'legendary' ? 60 : 30, 1.5), 250);
      setTimeout(tiltify, 700);
    };
    flip.onclick = go; flip.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') go(); };
    flip.tabIndex = 0; flip.focus();
    if (!motionOK()) go();
  });
}

export function titleLine() { return esc(currentTitle()); }
