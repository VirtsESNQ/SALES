// Screens: Home, Study, Deck, Collection, Progress, Profile + editors, import, onboarding.
import {
  S, save, levelInfo, ensureQuest, questDef, skipQuest, getDeck, deckCards, addDeck, updateDeck, deleteDeck,
  addCard, updateCard, deleteCard, duplicateCard, moveCard, getProg, cardState, masteryOf, isMastered, dueCount,
  displayStreak, daysAway, dayKey, collectibleDefs, COSMETICS, isUnlocked, currentTitle, favoriteSubject,
  masteredCount, replaceState, resetAll, checkAll, takeRewards, getCard, DAY,
} from './core.js';
import { SUBJECTS, DECK_ICONS, DECK_COLORS, BRAINROT_LEVELS, ACHIEVEMENTS, QUESTS, SKINS, QUEST_XP } from './data.js';
import { brainSVG, bossSVG, icon } from './art.js';
import { esc, $, $$, openSheet, confirmSheet, toast, readImage, download, sfx, haptic, setMusic, burstAt } from './fx.js';
import { mascot, xpBar, collectibleCard, inspectCollectible, RARITY, RARITY_ORDER, showRewards, tiltify } from './ui.js';
import { startSession, startBoss } from './session.js';

export const refresh = () => window.dispatchEvent(new Event('ba:refresh'));
const go = h => { location.hash = h; };

const LENGTHS = {
  tiny:    { label: '30 sec', size: 3, kind: 'tiny' },
  short:   { label: '1 min', size: 5, kind: 'short' },
  medium:  { label: '5 min', size: 15, kind: 'medium' },
  endless: { label: 'Endless', size: Infinity, kind: 'endless' },
};
const MODES = {
  mix:    { label: 'Mix', icon: '🎲', desc: 'Multiple choice for new cards, recall once you know them.' },
  mc:     { label: 'Choice', icon: '🔘', desc: 'Pick 1 of 4 answers.' },
  recall: { label: 'Recall', icon: '🤔', desc: 'Think it, reveal it, rate yourself.' },
  swipe:  { label: 'Swipe', icon: '👉', desc: 'Right = knew it, left = forgot.' },
  speed:  { label: 'Speed', icon: '⚡', desc: 'Beat the timer. Optional, never the default.' },
};
const study = (len, deckId = null, mode) => {
  const L = LENGTHS[len];
  startSession({ deckId, size: L.size, kind: L.kind, mode: mode || S.user.settings.studyMode || 'mix' });
};

function homeExpr() {
  const away = daysAway();
  if (S.user.lastStudyDay && away >= 2) return 'sleeping';
  if (S.stats.days[dayKey()]) return 'happy';
  return 'excited';
}
function greeting() {
  const away = daysAway(), name = S.user.name ? `, ${esc(S.user.name)}` : '';
  if (S.user.lastStudyDay && away >= 3) return 'Welcome back. Your brain has been waiting for you.';
  if (S.user.lastStudyDay && away === 2) return 'Zzz… oh hey! One tiny card to wake me up?';
  if (!S.user.lastStudyDay) return `Hi${name}! I’m your brain. Feed me one card?`;
  const today = S.stats.days[dayKey()] || 0;
  if (today >= 15) return 'We are absolutely cooking today. Take a break whenever.';
  if (today > 0) return `${today} card${today > 1 ? 's' : ''} today. Neurons: warm.`;
  const h = new Date().getHours();
  return h < 12 ? `Morning${name}. Just one minute?` : h < 18 ? `Hey${name}. Quick brain snack?` : `Evening${name}. One tiny session before bed?`;
}

// ─────────────────────────────────────────────────────────────────
export function renderHome(el) {
  ensureQuest();
  const q = S.quest, qd = questDef();
  const last = getDeck(S.lastDeckId) || [...S.decks].sort((a, b) => dueCount(deckCards(b.id)).due - dueCount(deckCards(a.id)).due)[0];
  const streak = displayStreak();
  const allDue = dueCount(S.cards);
  const bossDeck = S.decks.find(d => deckCards(d.id).length >= 4);
  el.innerHTML = `
  <section class="home-hero">
    <div class="hero-top">
      <div><div class="eyebrow">${esc(currentTitle())}</div><h1 class="hello">${S.user.name ? esc(S.user.name) : 'Brainrot Academy'}</h1></div>
      <div class="streak-chip ${streak ? '' : 'off'}" title="Flexible streak: one card a day keeps it going. One missed day is forgiven.">${icon('flame')}<b>${streak}</b><span>day${streak === 1 ? '' : 's'}</span></div>
    </div>
    <div class="hero-mascot">
      <button class="mascot-btn" data-poke aria-label="Poke your brain">${mascot(homeExpr(), 'idle')}</button>
      <div class="bubble hero-bubble">${greeting()}</div>
    </div>
    ${xpBar()}
  </section>

  <button class="mega-btn" data-quick>
    <span class="mega-ico">${icon('play')}</span>
    <span class="mega-txt"><b>Study for 1 minute</b><small>${allDue.due ? `${allDue.due} card${allDue.due > 1 ? 's' : ''} ready for review` : allDue.fresh ? `${allDue.fresh} new card${allDue.fresh > 1 ? 's' : ''} to learn` : 'Practice anything, anytime'}</small></span>
  </button>
  <div class="len-row">
    <button class="len" data-len="tiny"><b>30s</b><small>just start</small></button>
    <button class="len" data-len="medium"><b>5 min</b><small>short session</small></button>
    <button class="len" data-len="endless"><b>∞</b><small>until I stop</small></button>
  </div>

  ${last ? (() => { const cs = deckCards(last.id), dc = dueCount(cs), m = cs.filter(c => isMastered(getProg(c.id))).length; return `
  <section class="card-panel continue" style="--dc:${last.color}">
    <div class="cp-head"><span class="eyebrow">Continue studying</span></div>
    <div class="cont-row">
      <div class="deck-ico big" style="background:${last.color}22;border-color:${last.color}55">${last.icon}</div>
      <div class="grow"><b class="deck-name">${esc(last.name)}</b>
        <div class="muted small">${dc.due} due · ${dc.fresh} new · ${m}/${cs.length} mastered</div>
        <div class="bar thin mt-s"><i style="width:${cs.length ? m / cs.length * 100 : 0}%;background:${last.color}"></i></div></div>
      <button class="btn primary" data-continue="${last.id}">Continue</button>
    </div>
  </section>`; })() : ''}

  ${qd ? `<section class="card-panel quest ${q.done ? 'done' : ''}">
    <div class="cp-head"><span class="eyebrow">Daily quest</span><span class="reward-pill">+${QUEST_XP} XP</span></div>
    <div class="quest-row">
      <div class="quest-ico">${q.done ? '✅' : qd.icon}</div>
      <div class="grow"><b>${esc(qd.name)}</b><div class="bar thin mt-s"><i style="width:${q.progress / qd.target * 100}%"></i></div>
      <div class="muted small mt-s">${q.done ? 'Done! See you tomorrow ✨' : `${q.progress} / ${qd.target}`}</div></div>
      ${q.done ? '' : `<button class="icon-btn ghost" data-skip title="Swap quest (no penalty)" aria-label="Swap quest">${icon('skip')}</button>`}
    </div>
  </section>` : ''}

  ${bossDeck ? `<button class="card-panel boss-teaser" data-boss style="--bc:${(SUBJECTS[bossDeck.subject] || SUBJECTS.other).color}">
    <div class="bt-art"><div class="mini-boss">${bossSVG(bossDeck.subject)}</div></div>
    <div class="grow left"><span class="eyebrow">Boss battle</span><b>${esc((SUBJECTS[bossDeck.subject] || SUBJECTS.other).boss)} awaits</b><div class="muted small">10 questions. Beat it for +100 XP and a trophy.</div></div>
    <span class="chev">${icon('sword')}</span>
  </button>` : ''}
  `;

  el.querySelector('[data-quick]').onclick = () => study('short');
  el.querySelectorAll('[data-len]').forEach(b => b.onclick = () => study(b.dataset.len));
  el.querySelector('[data-continue]')?.addEventListener('click', e => study('short', e.currentTarget.dataset.continue));
  el.querySelector('[data-skip]')?.addEventListener('click', () => { skipQuest(); sfx('tap'); refresh(); });
  el.querySelector('[data-boss]')?.addEventListener('click', () => bossPicker());
  const poke = el.querySelector('[data-poke]');
  poke.onclick = () => {
    const exprs = ['excited', 'happy', 'celebrating', 'confused'];
    poke.dataset.n = (+poke.dataset.n || 0) + 1;
    poke.innerHTML = mascot(exprs[poke.dataset.n % exprs.length], 'hop');
    el.querySelector('.hero-bubble').textContent = ['Hehe. That tickles.', 'I run on flashcards, you know.', 'Feed me knowledge!', 'Boop.', 'Did you know I’m 60% fat? Rude.'][poke.dataset.n % 5];
    sfx('tap'); haptic(8);
  };
}

// ─────────────────────────────────────────────────────────────────
export function renderStudy(el) {
  const st = S.user.settings;
  st.studyMode ||= 'mix'; st.studyLen ||= 'short';
  el.innerHTML = `
  <header class="page-head"><h1>Study</h1>
    <div class="row gap-s"><button class="btn small" data-import>${icon('upload')} Import</button><button class="btn small primary" data-newdeck>${icon('plus')} Deck</button></div></header>

  <section class="card-panel">
    <div class="eyebrow">Mode</div>
    <div class="chips mt-s" role="radiogroup" aria-label="Study mode">${Object.entries(MODES).map(([k, m]) => `<button class="chip ${st.studyMode === k ? 'on' : ''}" data-mode="${k}" role="radio" aria-checked="${st.studyMode === k}">${m.icon} ${m.label}</button>`).join('')}</div>
    <p class="muted small mt-s">${MODES[st.studyMode].desc}</p>
    <div class="eyebrow mt">Length</div>
    <div class="chips mt-s" role="radiogroup" aria-label="Session length">${Object.entries(LENGTHS).map(([k, l]) => `<button class="chip ${st.studyLen === k ? 'on' : ''}" data-l="${k}" role="radio" aria-checked="${st.studyLen === k}">${l.label}</button>`).join('')}</div>
    <button class="btn primary wide mt" data-all ${S.cards.length ? '' : 'disabled'}>${icon('play')} Study all decks</button>
  </section>

  <div class="section-title">Your decks <span class="muted">${S.decks.length}</span></div>
  <div class="deck-list">
    ${S.decks.length ? S.decks.map(deckTile).join('') : `<div class="empty">${brainSVG({ expr: 'confused' })}<p>No decks yet. Make one in seconds.</p><button class="btn primary" data-newdeck>${icon('plus')} Create a deck</button></div>`}
  </div>

  ${S.decks.some(d => deckCards(d.id).length >= 4) ? `<div class="section-title">Boss arena</div>
  <button class="card-panel boss-teaser" data-boss><div class="grow left"><b>Choose your fight</b><div class="muted small">Every subject has a boss. Easy, Normal or Hard.</div></div><span class="chev">${icon('sword')}</span></button>` : ''}
  `;
  el.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { st.studyMode = b.dataset.mode; save(); sfx('tap'); refresh(); });
  el.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { st.studyLen = b.dataset.l; save(); sfx('tap'); refresh(); });
  el.querySelector('[data-all]').onclick = () => study(st.studyLen);
  el.querySelectorAll('[data-newdeck]').forEach(b => b.onclick = () => deckEditor());
  el.querySelector('[data-import]').onclick = () => importSheet();
  el.querySelectorAll('[data-deck]').forEach(b => b.onclick = e => { if (e.target.closest('[data-play]')) return; go('#/deck/' + b.dataset.deck); });
  el.querySelectorAll('[data-play]').forEach(b => b.onclick = () => study(st.studyLen, b.dataset.play));
  el.querySelector('[data-boss]')?.addEventListener('click', () => bossPicker());
}

function deckTile(d) {
  const cs = deckCards(d.id), dc = dueCount(cs), m = cs.filter(c => isMastered(getProg(c.id))).length;
  const sub = SUBJECTS[d.subject] || SUBJECTS.other;
  return `<div class="deck-tile" data-deck="${d.id}" role="button" tabindex="0" style="--dc:${d.color}">
    ${d.cover ? `<div class="dt-cover" style="background-image:url(${d.cover})"></div>` : ''}
    <div class="deck-ico" style="background:${d.color}22;border-color:${d.color}55">${d.icon}</div>
    <div class="grow">
      <b class="deck-name">${esc(d.name)}</b>
      <div class="muted small">${sub.name} · ${cs.length} card${cs.length === 1 ? '' : 's'}</div>
      <div class="bar thin mt-s"><i style="width:${cs.length ? m / cs.length * 100 : 0}%;background:${d.color}"></i></div>
    </div>
    <div class="dt-side">
      ${dc.due ? `<span class="pill due">${dc.due} due</span>` : dc.fresh ? `<span class="pill new">${dc.fresh} new</span>` : `<span class="pill ok">✓</span>`}
      ${cs.length ? `<button class="icon-btn play" data-play="${d.id}" aria-label="Study ${esc(d.name)}">${icon('play')}</button>` : ''}
    </div>
  </div>`;
}

// ─────────────────────────────────────────────────────────────────
let deckSearch = '';
export function renderDeck(el, id) {
  const d = getDeck(id);
  if (!d) { go('#/study'); return; }
  const cs = deckCards(id), dc = dueCount(cs), m = cs.filter(c => isMastered(getProg(c.id))).length;
  const sub = SUBJECTS[d.subject] || SUBJECTS.other;
  el.innerHTML = `
  <header class="page-head"><button class="icon-btn" data-back aria-label="Back">${icon('back')}</button><div class="grow"></div>
    <button class="icon-btn" data-edit aria-label="Edit deck">${icon('edit')}</button><button class="icon-btn" data-del aria-label="Delete deck">${icon('trash')}</button></header>
  <section class="deck-hero" style="--dc:${d.color}">
    ${d.cover ? `<div class="dh-cover" style="background-image:url(${d.cover})"></div>` : ''}
    <div class="deck-ico xl" style="background:${d.color}22;border-color:${d.color}66">${d.icon}</div>
    <h1>${esc(d.name)}</h1>
    <div class="muted">${sub.icon} ${sub.name}${d.difficulty ? ` · ${esc(d.difficulty)}` : ''}</div>
    ${d.description ? `<p class="dh-desc">${esc(d.description)}</p>` : ''}
    <div class="dh-stats"><div><b>${cs.length}</b><span>cards</span></div><div><b>${dc.due}</b><span>due</span></div><div><b>${dc.fresh}</b><span>new</span></div><div><b>${m}</b><span>mastered</span></div></div>
  </section>
  <div class="row gap wrap-row">
    <button class="btn primary grow" data-study ${cs.length ? '' : 'disabled'}>${icon('play')} Study</button>
    <button class="btn grow" data-bossd ${cs.length >= 4 ? '' : 'disabled'} title="${cs.length >= 4 ? '' : 'Needs 4+ cards'}">${icon('sword')} Boss</button>
  </div>
  <div class="row gap mt-s wrap-row">
    <button class="btn small grow" data-add>${icon('plus')} Card</button>
    <button class="btn small grow" data-import>${icon('upload')} Import</button>
    <button class="btn small grow" data-export ${cs.length ? '' : 'disabled'}>${icon('download')} CSV</button>
  </div>
  <div class="search mt"><span>${icon('search')}</span><input type="search" placeholder="Search cards or #tags" value="${esc(deckSearch)}" aria-label="Search cards"></div>
  <div class="card-list"></div>
  <button class="fab" data-add aria-label="Add card">${icon('plus')}</button>`;
  const list = el.querySelector('.card-list');
  const draw = () => {
    const q = deckSearch.trim().toLowerCase();
    const shown = cs.filter(c => !q || (q.startsWith('#') ? (c.tags || []).some(t => t.toLowerCase().includes(q.slice(1))) : (c.front + ' ' + c.back + ' ' + (c.tags || []).join(' ')).toLowerCase().includes(q)));
    list.innerHTML = shown.length ? shown.map(cardRow).join('') : `<div class="empty small"><p>${cs.length ? 'No matches.' : 'No cards yet. Add your first one — it takes 10 seconds.'}</p></div>`;
    list.querySelectorAll('[data-card]').forEach(r => r.onclick = () => cardMenu(r.dataset.card));
  };
  draw();
  el.querySelector('.search input').oninput = e => { deckSearch = e.target.value; draw(); };
  el.querySelector('[data-back]').onclick = () => { deckSearch = ''; go('#/study'); };
  el.querySelector('[data-edit]').onclick = () => deckEditor(id);
  el.querySelector('[data-del]').onclick = async () => { if (await confirmSheet('Delete deck?', `“${esc(d.name)}” and its ${cs.length} cards will be removed. This can’t be undone.`)) { deleteDeck(id); toast('Deck deleted'); go('#/study'); } };
  el.querySelector('[data-study]').onclick = () => study(S.user.settings.studyLen || 'short', id);
  el.querySelector('[data-bossd]').onclick = () => bossPicker(id);
  el.querySelectorAll('[data-add]').forEach(b => b.onclick = () => cardEditor(null, id));
  el.querySelector('[data-import]').onclick = () => importSheet(id);
  el.querySelector('[data-export]').onclick = () => { download(`${d.name.replace(/[^\w-]+/g, '_')}.csv`, toCSV(cs), 'text/csv'); toast('CSV exported'); };
}

function cardRow(c) {
  const st = cardState(c.id), p = getProg(c.id), m = masteryOf(p);
  return `<button class="card-row" data-card="${c.id}">
    <div class="grow left"><div class="cr-front">${esc(c.front)}</div><div class="cr-back muted">${esc(c.back)}</div>
    ${(c.tags || []).length ? `<div class="tags">${c.tags.map(t => `<span>#${esc(t)}</span>`).join('')}</div>` : ''}</div>
    <div class="cr-side"><span class="pill ${st}">${st}</span><div class="dots" aria-label="Mastery ${m} of 5">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= m ? 'on' : ''}"></i>`).join('')}</div></div>
  </button>`;
}

function cardMenu(id) {
  const c = getCard(id); const p = getProg(id);
  const next = p && p.reviews ? (p.nextReview <= Date.now() ? 'now' : new Date(p.nextReview).toLocaleDateString()) : '—';
  const { el, close } = openSheet(`<h2 class="sheet-title">${esc(c.front)}</h2><p class="muted">${esc(c.back)}</p>
    <div class="mini-stats"><span>Reviews <b>${p?.reviews || 0}</b></span><span>Correct <b>${p?.correct || 0}</b></span><span>Missed <b>${p?.incorrect || 0}</b></span><span>Next <b>${next}</b></span></div>
    <div class="menu-list">
      <button data-a="edit">${icon('edit')} Edit</button>
      <button data-a="dup">${icon('copy')} Duplicate</button>
      ${S.decks.length > 1 ? `<button data-a="move">${icon('move')} Move to deck…</button>` : ''}
      <button data-a="del" class="danger-txt">${icon('trash')} Delete</button>
    </div>`);
  el.querySelector('[data-a=edit]').onclick = () => { close(); cardEditor(id, c.deckId); };
  el.querySelector('[data-a=dup]').onclick = () => { duplicateCard(id); close(); toast('Duplicated'); refresh(); };
  el.querySelector('[data-a=del]').onclick = async () => { close(); if (await confirmSheet('Delete card?', 'Its progress will be removed too.')) { deleteCard(id); toast('Card deleted'); refresh(); } };
  el.querySelector('[data-a=move]')?.addEventListener('click', () => {
    close();
    const s = openSheet(`<h2 class="sheet-title">Move to…</h2><div class="menu-list">${S.decks.filter(d => d.id !== c.deckId).map(d => `<button data-to="${d.id}">${d.icon} ${esc(d.name)}</button>`).join('')}</div>`);
    s.el.querySelectorAll('[data-to]').forEach(b => b.onclick = () => { moveCard(id, b.dataset.to); s.close(); toast('Moved'); refresh(); });
  });
}

// ── Editors ──────────────────────────────────────────────────────
export function deckEditor(id = null, onCreated) {
  const d = id ? getDeck(id) : { name: '', description: '', subject: 'other', color: DECK_COLORS[0], icon: '🧠', cover: '', difficulty: '' };
  let cover = d.cover;
  const { el, close } = openSheet(`<form class="editor" novalidate>
    <h2 class="sheet-title">${id ? 'Edit deck' : 'New deck'}</h2>
    <label class="fld"><span>Name</span><input name="name" required maxlength="60" placeholder="e.g. Biology Exam" value="${esc(d.name)}" autofocus></label>
    <div class="fld"><span>Subject</span><div class="chips scroll">${Object.entries(SUBJECTS).map(([k, s]) => `<button type="button" class="chip ${d.subject === k ? 'on' : ''}" data-sub="${k}">${s.icon} ${s.name}</button>`).join('')}</div></div>
    <details ${id ? 'open' : ''}><summary>More options</summary>
      <label class="fld"><span>Description</span><input name="description" maxlength="140" placeholder="Optional" value="${esc(d.description)}"></label>
      <div class="fld"><span>Icon</span><div class="emoji-grid">${DECK_ICONS.map(i => `<button type="button" class="${d.icon === i ? 'on' : ''}" data-ic="${i}">${i}</button>`).join('')}</div></div>
      <div class="fld"><span>Color</span><div class="swatches">${DECK_COLORS.map(c => `<button type="button" class="${d.color === c ? 'on' : ''}" data-col="${c}" style="background:${c}" aria-label="Color ${c}"></button>`).join('')}</div></div>
      <div class="fld"><span>Difficulty</span><div class="chips">${['', 'easy', 'medium', 'hard'].map(x => `<button type="button" class="chip ${d.difficulty === x ? 'on' : ''}" data-diff="${x}">${x || 'none'}</button>`).join('')}</div></div>
      <div class="fld"><span>Cover image</span><div class="row gap"><label class="btn small">${icon('image')} Choose<input type="file" accept="image/*" hidden data-cover></label><span class="muted small cover-note">${cover ? 'Image set' : 'Optional'}</span>${cover ? '<button type="button" class="btn small ghost" data-nocover>Remove</button>' : ''}</div></div>
    </details>
    <button class="btn primary wide big mt" type="submit">${id ? 'Save' : 'Create deck'}</button>
  </form>`);
  const f = el.querySelector('form');
  let sel = { subject: d.subject, icon: d.icon, color: d.color, difficulty: d.difficulty };
  const pick = (attr, key) => el.querySelectorAll(`[data-${attr}]`).forEach(b => b.onclick = () => {
    sel[key] = b.dataset[attr]; el.querySelectorAll(`[data-${attr}]`).forEach(x => x.classList.toggle('on', x === b));
    if (key === 'subject' && !id) { const s = SUBJECTS[sel.subject]; sel.icon = s.icon; el.querySelectorAll('[data-ic]').forEach(x => x.classList.toggle('on', x.dataset.ic === s.icon)); }
  });
  pick('sub', 'subject'); pick('ic', 'icon'); pick('col', 'color'); pick('diff', 'difficulty');
  el.querySelector('[data-cover]').onchange = async e => { try { cover = await readImage(e.target.files[0], 900); el.querySelector('.cover-note').textContent = 'Image set ✓'; } catch { toast('Could not read that image'); } };
  el.querySelector('[data-nocover]')?.addEventListener('click', () => { cover = ''; el.querySelector('.cover-note').textContent = 'Removed'; });
  f.onsubmit = e => {
    e.preventDefault();
    const name = f.name.value.trim();
    if (!name) { f.name.focus(); f.name.classList.add('err'); return; }
    const data = { name, description: f.description.value.trim(), ...sel, cover };
    if (id) { updateDeck(id, data); toast('Saved'); close(); refresh(); }
    else {
      const deck = addDeck(data); close(); sfx('correct'); toast(`Deck created ${deck.icon}`);
      if (onCreated) onCreated(deck); else { go('#/deck/' + deck.id); setTimeout(() => cardEditor(null, deck.id), 250); }
      flushRewards();
    }
  };
}

export function cardEditor(id, deckId) {
  const c = id ? getCard(id) : { front: '', back: '', hint: '', example: '', funny: '', tags: [], image: '' };
  let image = c.image;
  let added = 0;
  const { el, close } = openSheet(`<form class="editor" novalidate>
    <h2 class="sheet-title">${id ? 'Edit card' : 'New card'} <span class="muted small added-count"></span></h2>
    <label class="fld"><span>Front · question</span><textarea name="front" rows="2" required placeholder="What is the powerhouse of the cell?" autofocus>${esc(c.front)}</textarea></label>
    <label class="fld"><span>Back · answer</span><textarea name="back" rows="2" required placeholder="Mitochondria">${esc(c.back)}</textarea></label>
    <details ${id && (c.hint || c.example || c.funny || c.tags?.length || c.image) ? 'open' : ''}><summary>Hint, example, meme explanation, tags, image</summary>
      <label class="fld"><span>Hint</span><input name="hint" value="${esc(c.hint)}" placeholder="Optional nudge"></label>
      <label class="fld"><span>Example</span><input name="example" value="${esc(c.example)}" placeholder="Optional"></label>
      <label class="fld"><span>🧠 Funny explanation <small class="muted">(shown after the answer)</small></span><input name="funny" value="${esc(c.funny)}" placeholder="The electricity bill department of the cell."></label>
      <label class="fld"><span>Tags <small class="muted">(comma separated)</small></span><input name="tags" value="${esc((c.tags || []).join(', '))}" placeholder="chapter1, exam"></label>
      <div class="fld"><span>Image</span><div class="row gap"><label class="btn small">${icon('image')} Choose<input type="file" accept="image/*" hidden data-img></label><span class="muted small img-note">${image ? 'Image set' : 'Optional'}</span>${image ? '<button type="button" class="btn small ghost" data-noimg>Remove</button>' : ''}</div></div>
    </details>
    <div class="row gap mt">
      ${id ? '' : '<button class="btn grow" type="button" data-next>Save + next <kbd>⌘↵</kbd></button>'}
      <button class="btn primary grow" type="submit">${id ? 'Save' : 'Save'}</button>
    </div>
  </form>`, { onClose: () => { if (added) { refresh(); flushRewards(); } } });
  const f = el.querySelector('form');
  el.querySelector('[data-img]').onchange = async e => { try { image = await readImage(e.target.files[0]); el.querySelector('.img-note').textContent = 'Image set ✓'; } catch { toast('Could not read that image'); } };
  el.querySelector('[data-noimg]')?.addEventListener('click', () => { image = ''; el.querySelector('.img-note').textContent = 'Removed'; });
  const collect = () => {
    const front = f.front.value.trim(), back = f.back.value.trim();
    f.front.classList.toggle('err', !front); f.back.classList.toggle('err', !back);
    if (!front) { f.front.focus(); return null; }
    if (!back) { f.back.focus(); return null; }
    return { front, back, hint: f.hint.value.trim(), example: f.example.value.trim(), funny: f.funny.value.trim(), tags: f.tags.value.split(',').map(t => t.trim().replace(/^#/, '')).filter(Boolean), image };
  };
  const saveIt = andNext => {
    const data = collect(); if (!data) return;
    if (id) { updateCard(id, data); toast('Saved'); close(); refresh(); return; }
    addCard({ ...data, deckId }); added++; sfx('correct'); haptic(8);
    if (andNext) {
      f.reset(); image = ''; el.querySelector('.img-note').textContent = 'Optional';
      el.querySelector('.added-count').textContent = `· ${added} added`;
      f.front.focus();
    } else { close(); toast(added > 1 ? `${added} cards added` : 'Card added'); }
  };
  f.onsubmit = e => { e.preventDefault(); saveIt(false); };
  el.querySelector('[data-next]')?.addEventListener('click', () => saveIt(true));
  f.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); saveIt(!id); } });
}

function flushRewards() { const r = takeRewards(); if (r.length) setTimeout(() => showRewards(r), 350); }

// ── Boss picker ──────────────────────────────────────────────────
function bossPicker(deckId) {
  const decks = S.decks.filter(d => deckCards(d.id).length >= 4);
  if (!decks.length) { toast('A boss needs a deck with at least 4 cards.'); return; }
  let chosen = deckId && decks.find(d => d.id === deckId) ? deckId : (decks.find(d => d.id === S.lastDeckId) || decks[0]).id;
  let diff = 'normal';
  const { el, close } = openSheet(`<h2 class="sheet-title">Boss battle</h2>
    <div class="boss-preview"></div>
    <div class="fld"><span>Deck</span><div class="chips scroll">${decks.map(d => `<button class="chip ${d.id === chosen ? 'on' : ''}" data-bd="${d.id}">${d.icon} ${esc(d.name)}</button>`).join('')}</div></div>
    <div class="fld"><span>Difficulty</span><div class="seg">${[['easy', 'Easy', 'Mostly mastered cards'], ['normal', 'Normal', 'A mix'], ['hard', 'Hard', 'Your trickiest cards']].map(([k, n, s]) => `<button class="${k === diff ? 'on' : ''}" data-df="${k}"><b>${n}</b><small>${s}</small></button>`).join('')}</div></div>
    <p class="muted small">Get 7 right to win. 3 misses and the boss wins (you keep all progress).</p>
    <button class="btn primary wide big mt" data-fight>${icon('sword')} Fight!</button>`);
  const preview = () => { const d = getDeck(chosen), s = SUBJECTS[d.subject] || SUBJECTS.other; el.querySelector('.boss-preview').innerHTML = `<div class="bp-art">${bossSVG(d.subject)}</div><div><b>${esc(s.boss)}</b><p class="muted small">“${esc(s.bossLine)}”</p>${S.bossWins[d.subject] ? '<span class="pill ok">Defeated before</span>' : ''}</div>`; };
  preview();
  el.querySelectorAll('[data-bd]').forEach(b => b.onclick = () => { chosen = b.dataset.bd; el.querySelectorAll('[data-bd]').forEach(x => x.classList.toggle('on', x === b)); preview(); });
  el.querySelectorAll('[data-df]').forEach(b => b.onclick = () => { diff = b.dataset.df; el.querySelectorAll('[data-df]').forEach(x => x.classList.toggle('on', x === b)); });
  el.querySelector('[data-fight]').onclick = () => { close(); startBoss(chosen, diff); };
}

// ── Import / export ──────────────────────────────────────────────
export function parseCSV(text) {
  const first = text.split(/\r?\n/)[0] || '';
  const delim = first.includes('\t') ? '\t' : (first.split(';').length > first.split(',').length ? ';' : ',');
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"' && cur === '') q = true;
    else if (ch === delim) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  let cols = ['front', 'back', 'hint', 'example', 'funny', 'tags'];
  const head = (rows[0] || []).map(h => h.trim().toLowerCase());
  const alias = { question: 'front', term: 'front', prompt: 'front', front: 'front', answer: 'back', definition: 'back', back: 'back', hint: 'hint', example: 'example', funny: 'funny', meme: 'funny', 'funny explanation': 'funny', tags: 'tags', tag: 'tags' };
  if (head.some(h => h === 'front' || h === 'question' || h === 'term')) { cols = head.map(h => alias[h] || null); rows.shift(); }
  return rows.filter(r => r.some(x => x.trim())).map(r => toRow(Object.fromEntries(cols.map((k, i) => [k, r[i] ?? '']).filter(([k]) => k))));
}
export function parseText(text) {
  return text.split(/\r?\n/).filter(l => l.trim()).map(line => {
    const parts = line.includes('|') ? line.split('|') : line.includes('\t') ? line.split('\t') : line.includes(' :: ') ? line.split(' :: ') : [line];
    const [front = '', back = '', hint = '', example = '', funny = '', tags = ''] = parts.map(s => s.trim());
    return toRow({ front, back, hint, example, funny, tags });
  });
}
function toRow(o) {
  const r = { front: (o.front || '').trim(), back: (o.back || '').trim(), hint: (o.hint || '').trim(), example: (o.example || '').trim(), funny: (o.funny || '').trim(), tags: String(o.tags || '').split(/[,;]/).map(t => t.trim().replace(/^#/, '')).filter(Boolean) };
  r.ok = !!(r.front && r.back);
  return r;
}
function toCSV(cards) {
  const q = s => /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  return ['front,back,hint,example,funny,tags', ...cards.map(c => [c.front, c.back, c.hint, c.example, c.funny, (c.tags || []).join(';')].map(x => q(x || '')).join(','))].join('\n');
}

export function importSheet(deckId = null) {
  let rows = [];
  const { el, close } = openSheet(`<div class="editor">
    <h2 class="sheet-title">Import cards</h2>
    <div class="seg tabs"><button class="on" data-tab="paste"><b>Paste text</b></button><button data-tab="file"><b>CSV / TXT file</b></button></div>
    <div data-pane="paste">
      <textarea class="mono" rows="6" placeholder="Question | Answer&#10;Capital of France? | Paris&#10;H2O is…? | Water | hint | example | funny explanation | tags"></textarea>
      <p class="muted small">One card per line: <code>Question | Answer</code>. Optional extra columns: hint | example | funny | tags. Tabs work too.</p>
      <button class="btn wide" data-parse>Preview</button>
    </div>
    <div data-pane="file" hidden>
      <label class="dropzone">${icon('upload')}<b>Choose a .csv or .txt file</b><small class="muted">CSV columns: front, back, hint, example, funny, tags (header row optional)</small><input type="file" accept=".csv,.txt,.tsv,text/csv,text/plain" hidden></label>
    </div>
    <div class="preview" hidden></div>
  </div>`);
  el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { el.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('on', x === b)); el.querySelectorAll('[data-pane]').forEach(p => p.hidden = p.dataset.pane !== b.dataset.tab); });
  el.querySelector('[data-parse]').onclick = () => { rows = parseText(el.querySelector('textarea').value); showPreview(); };
  el.querySelector('input[type=file]').onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    const text = await file.text();
    rows = /\.(csv|tsv)$/i.test(file.name) ? parseCSV(text) : (text.includes('|') ? parseText(text) : parseCSV(text));
    showPreview();
  };
  function showPreview() {
    const pv = el.querySelector('.preview'); pv.hidden = false;
    if (!rows.length) { pv.innerHTML = '<p class="muted">Nothing found. Check the format.</p>'; return; }
    const okN = rows.filter(r => r.ok).length;
    pv.innerHTML = `<div class="section-title">Review before saving <span class="muted">${okN} valid${rows.length - okN ? ` · ${rows.length - okN} need fixing` : ''}</span></div>
      <div class="imp-list">${rows.map((r, i) => `<div class="imp-row ${r.ok ? '' : 'bad'}" data-i="${i}">
        <input data-k="front" value="${esc(r.front)}" placeholder="Front" aria-label="Front ${i + 1}"><input data-k="back" value="${esc(r.back)}" placeholder="Back" aria-label="Back ${i + 1}">
        <button class="icon-btn ghost" data-rm aria-label="Remove row">${icon('close')}</button></div>`).join('')}</div>
      <div class="fld mt"><span>Save into</span><select data-target>${S.decks.map(d => `<option value="${d.id}" ${d.id === deckId ? 'selected' : ''}>${d.icon} ${esc(d.name)}</option>`).join('')}<option value="__new" ${deckId ? '' : (S.decks.length ? '' : 'selected')}>＋ New deck…</option></select></div>
      <input class="newdeck-name" placeholder="New deck name" ${deckId || S.decks.length ? 'hidden' : ''} value="Imported deck">
      <button class="btn primary wide big mt" data-save>Import ${okN} card${okN === 1 ? '' : 's'}</button>`;
    pv.querySelectorAll('.imp-row input').forEach(inp => inp.oninput = () => { const r = rows[inp.closest('.imp-row').dataset.i]; r[inp.dataset.k] = inp.value.trim(); r.ok = !!(r.front && r.back); inp.closest('.imp-row').classList.toggle('bad', !r.ok); pv.querySelector('[data-save]').textContent = `Import ${rows.filter(x => x.ok).length} cards`; });
    pv.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { rows.splice(+b.closest('.imp-row').dataset.i, 1); showPreview(); });
    const sel = pv.querySelector('[data-target]'), nn = pv.querySelector('.newdeck-name');
    sel.onchange = () => { nn.hidden = sel.value !== '__new'; };
    pv.querySelector('[data-save]').onclick = () => {
      const good = rows.filter(r => r.ok); if (!good.length) return toast('No valid cards to import');
      let target = sel.value;
      if (target === '__new') target = addDeck({ name: nn.value.trim() || 'Imported deck', subject: 'other' }).id;
      for (const r of good) addCard({ ...r, deckId: target }, true);
      S.stats.cardsCreated += good.length; save(); checkAll();
      close(); toast(`Imported ${good.length} cards 🎉`); sfx('correct');
      go('#/deck/' + target); refresh(); flushRewards();
    };
  }
}

// ─────────────────────────────────────────────────────────────────
let colFilter = { rarity: 'all', subject: 'all', tab: 'cards' };
export function renderCollection(el) {
  const defs = collectibleDefs();
  const owned = defs.filter(d => S.collectibles[d.id]).length;
  const pct = defs.length ? Math.round(owned / defs.length * 100) : 0;
  const subjects = [...new Set(defs.map(d => d.subject))];
  const shown = defs.filter(d => (colFilter.rarity === 'all' || d.rarity === colFilter.rarity) && (colFilter.subject === 'all' || d.subject === colFilter.subject))
    .sort((a, b) => (!!S.collectibles[b.id] - !!S.collectibles[a.id]) || RARITY_ORDER.indexOf(b.rarity) - RARITY_ORDER.indexOf(a.rarity));
  const achN = Object.keys(S.achievements).length;
  el.innerHTML = `
  <header class="page-head"><h1>Collection</h1></header>
  <section class="card-panel col-hero">
    <div class="ring" style="--p:${pct}"><b>${pct}%</b></div>
    <div class="grow"><b>${owned} / ${defs.length} cards collected</b><p class="muted small">Master concepts, clear decks and beat bosses to unlock more. Rarity is purely cosmetic.</p></div>
  </section>
  <div class="seg tabs"><button class="${colFilter.tab === 'cards' ? 'on' : ''}" data-tab="cards"><b>Cards</b></button><button class="${colFilter.tab === 'ach' ? 'on' : ''}" data-tab="ach"><b>Achievements ${achN}/${ACHIEVEMENTS.length}</b></button></div>
  ${colFilter.tab === 'cards' ? `
  <div class="chips scroll mt-s">${['all', ...RARITY_ORDER].map(r => `<button class="chip ${colFilter.rarity === r ? 'on' : ''} ${r !== 'all' ? 'rc-' + r : ''}" data-r="${r}">${r === 'all' ? 'All rarities' : RARITY[r].name}</button>`).join('')}</div>
  <div class="chips scroll mt-s">${['all', ...subjects].map(s => `<button class="chip ${colFilter.subject === s ? 'on' : ''}" data-s="${s}">${s === 'all' ? 'All subjects' : s === 'general' ? '🧠 General' : `${SUBJECTS[s].icon} ${SUBJECTS[s].name}`}</button>`).join('')}</div>
  <div class="cc-grid">${shown.map(d => collectibleCard(d, !!S.collectibles[d.id])).join('') || '<p class="muted">Nothing here yet.</p>'}</div>`
  : `<div class="ach-list">${ACHIEVEMENTS.map(a => { const u = S.achievements[a.id]; return `<div class="ach ${u ? 'on' : ''}"><div class="ach-ico">${u ? a.icon : icon('lock')}</div><div class="grow"><b>${esc(a.name)}</b><div class="muted small">${esc(a.desc)}</div></div>${u ? `<span class="pill ok">+20 XP</span>` : ''}</div>`; }).join('')}</div>`}
  `;
  el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { colFilter.tab = b.dataset.tab; refresh(); });
  el.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { colFilter.rarity = b.dataset.r; refresh(); });
  el.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { colFilter.subject = b.dataset.s; refresh(); });
  el.querySelectorAll('[data-cid]').forEach(b => b.onclick = () => inspectCollectible(b.dataset.cid));
}

// ─────────────────────────────────────────────────────────────────
export function renderProgress(el) {
  const now = Date.now();
  let mastered = 0, learning = 0, due = 0, fresh = 0;
  for (const c of S.cards) { const s = cardState(c.id, now); if (s === 'mastered') mastered++; else if (s === 'learning') learning++; else if (s === 'due') due++; else fresh++; }
  const masteredAll = masteredCount();
  const acc = S.stats.totalReviews ? Math.round(S.stats.correct / S.stats.totalReviews * 100) : 0;
  const secsAll = Math.round(S.stats.studyMs / 1000), mins = Math.round(secsAll / 60);
  const li = levelInfo();
  const defs = collectibleDefs(); const owned = defs.filter(d => S.collectibles[d.id]).length;
  const days = Array.from({ length: 14 }, (_, i) => { const t = now - (13 - i) * DAY; const k = dayKey(t); return { k, n: S.stats.days[k] || 0, d: new Date(t).toLocaleDateString(undefined, { weekday: 'narrow' }) }; });
  const maxN = Math.max(5, ...days.map(d => d.n));
  const total = S.cards.length || 1;
  el.innerHTML = `
  <header class="page-head"><h1>Progress</h1></header>
  <section class="card-panel big-metric">
    <div class="eyebrow">Concepts you reliably remember</div>
    <div class="bm-num">${masteredAll}</div>
    <p class="muted small">Cards that survived a 7+ day gap. This is the number that matters.</p>
    <div class="stack-bar" role="img" aria-label="${mastered} mastered, ${learning} learning, ${due} due, ${fresh} new">
      <i class="mastered" style="width:${mastered / total * 100}%"></i><i class="learning" style="width:${learning / total * 100}%"></i><i class="due" style="width:${due / total * 100}%"></i><i class="new" style="width:${fresh / total * 100}%"></i>
    </div>
    <div class="legend"><span class="mastered">Mastered ${mastered}</span><span class="learning">Learning ${learning}</span><span class="due">Due ${due}</span><span class="new">New ${fresh}</span></div>
  </section>
  <div class="tiles">
    <div class="tile"><b>${S.cards.length}</b><span>cards created</span></div>
    <div class="tile"><b>${S.stats.correct}</b><span>successful reviews</span></div>
    <div class="tile"><b>${acc}%</b><span>accuracy</span></div>
    <div class="tile"><b>${secsAll < 60 ? secsAll + 's' : mins < 60 ? mins + 'm' : (mins / 60).toFixed(1) + 'h'}</b><span>study time</span></div>
    <div class="tile"><b>LV ${li.level}</b><span>${S.user.xp} XP total</span></div>
    <div class="tile"><b>${owned}/${defs.length}</b><span>collection</span></div>
  </div>
  <section class="card-panel">
    <div class="cp-head"><span class="eyebrow">Last 14 days</span><span class="muted small">cards answered</span></div>
    <div class="chart" role="img" aria-label="Cards answered per day over the last 14 days">${days.map(d => `<div class="col ${d.k === dayKey() ? 'today' : ''}" title="${d.k}: ${d.n}"><span class="v">${d.n || ''}</span><i style="height:${d.n / maxN * 100}%"></i><span class="d">${d.d}</span></div>`).join('')}</div>
  </section>
  <section class="card-panel">
    <div class="eyebrow">Mastery by deck</div>
    ${S.decks.map(d => { const cs = deckCards(d.id); const m = cs.filter(c => isMastered(getProg(c.id))).length; return `<div class="deck-prog"><span>${d.icon} ${esc(d.name)}</span><span class="muted small">${m}/${cs.length}</span><div class="bar thin"><i style="width:${cs.length ? m / cs.length * 100 : 0}%;background:${d.color}"></i></div></div>`; }).join('') || '<p class="muted">No decks yet.</p>'}
  </section>
  <p class="muted small center">Streak: ${displayStreak()} (best ${S.user.longestStreak}). Streaks are flexible — one card counts, one missed day is forgiven.</p>`;
}

// ─────────────────────────────────────────────────────────────────
let profTab = 'skin';
export function renderProfile(el) {
  const li = levelInfo(), st = S.user.settings, look = S.user.look;
  const fav = favoriteSubject();
  const tabs = { skin: 'Skin', acc: 'Accessory', bg: 'Background', frame: 'Card frame', title: 'Title' };
  const items = COSMETICS[profTab];
  const cur = profTab === 'title' ? S.user.title : look[profTab];
  const unlockText = it => it.unlock.level ? `Level ${it.unlock.level}` : it.unlock.boss === 'hard' ? 'Win a Hard boss' : 'Win a boss';
  const preview = it => {
    if (profTab === 'skin') return brainSVG({ skin: it.id, acc: look.acc, expr: 'happy' });
    if (profTab === 'acc') return brainSVG({ skin: look.skin, acc: it.id, expr: 'happy' });
    if (profTab === 'bg') return `<div class="bg-swatch bg-${it.id}"></div>`;
    if (profTab === 'frame') return `<div class="frame-swatch f-${it.id}"><span>★</span></div>`;
    return `<div class="title-swatch">${esc(it.name)}</div>`;
  };
  el.innerHTML = `
  <header class="page-head"><h1>Profile</h1></header>
  <section class="profile-hero">
    <div class="ph-mascot">${mascot('happy', 'idle')}</div>
    <input class="name-input" value="${esc(S.user.name)}" placeholder="Your name" maxlength="24" aria-label="Your name">
    <div class="title-tag">${esc(currentTitle())}</div>
    <div class="ph-stats">
      <div><b>${li.level}</b><span>level</span></div>
      <div><b>${masteredCount()}</b><span>mastered</span></div>
      <div><b>${Object.keys(S.collectibles).length}</b><span>collectibles</span></div>
      <div><b>${fav ? fav.icon : '—'}</b><span>${fav ? esc(fav.name) : 'fav subject'}</span></div>
    </div>
  </section>

  <section class="card-panel">
    <div class="eyebrow">Customize</div>
    <div class="chips scroll mt-s">${Object.entries(tabs).map(([k, n]) => `<button class="chip ${profTab === k ? 'on' : ''}" data-pt="${k}">${n}</button>`).join('')}</div>
    <div class="cos-grid ${profTab}">${items.map(it => { const un = isUnlocked(it); return `<button class="cos ${cur === it.id ? 'on' : ''} ${un ? '' : 'locked'}" data-cos="${it.id}" ${un ? '' : 'aria-disabled="true"'}>
      <div class="cos-prev">${preview(it)}</div><b>${esc(it.name)}</b><small>${un ? (cur === it.id ? 'Equipped' : 'Unlocked') : `${icon('lock')} ${unlockText(it)}`}</small></button>`; }).join('')}</div>
  </section>

  <section class="card-panel settings">
    <div class="eyebrow">Brainrot mode</div>
    <div class="seg mt-s">${BRAINROT_LEVELS.map(b => `<button class="${st.brainrot === b.id ? 'on' : ''}" data-br="${b.id}"><b>${b.name}</b><small>${b.desc}</small></button>`).join('')}</div>
    <div class="eyebrow mt">Settings</div>
    ${toggle('sound', 'Sound effects', st.sound)}
    ${toggle('music', 'Lo-fi music', st.music)}
    ${toggle('haptics', 'Haptic feedback', st.haptics)}
    ${toggle('reducedMotion', 'Reduce motion', st.reducedMotion)}
    ${toggle('speedTimer', 'Timer in Speed mode', st.speedTimer)}
    <label class="set-row"><span>Speed timer length</span><select data-speed>${[5, 8, 12, 20].map(s => `<option ${st.speedSeconds === s ? 'selected' : ''} value="${s}">${s}s</option>`).join('')}</select></label>
  </section>

  <section class="card-panel">
    <div class="eyebrow">Your data</div>
    <p class="muted small">Everything lives on this device — works offline, no account needed. Back it up anytime.</p>
    <div class="row gap wrap-row mt-s">
      <button class="btn small grow" data-backup>${icon('download')} Export backup</button>
      <label class="btn small grow">${icon('upload')} Restore backup<input type="file" accept=".json,application/json" hidden data-restore></label>
    </div>
    <button class="btn small ghost danger-txt wide mt-s" data-reset>Reset everything</button>
  </section>
  <p class="muted small center about">Brainrot Academy · 100% deterministic, 0% AI.<br>Made for people who hate studying but still want to learn.</p>`;

  const nm = el.querySelector('.name-input');
  nm.onchange = () => { S.user.name = nm.value.trim(); save(); toast('Name saved'); };
  el.querySelectorAll('[data-pt]').forEach(b => b.onclick = () => { profTab = b.dataset.pt; refresh(); });
  el.querySelectorAll('[data-cos]').forEach(b => b.onclick = () => {
    const it = items.find(i => i.id === b.dataset.cos);
    if (!isUnlocked(it)) { toast(`🔒 Unlocks at: ${unlockText(it)}`); return; }
    if (profTab === 'title') S.user.title = it.id; else look[profTab] = it.id;
    save(); sfx('correct'); haptic(8); applyLook(); refresh();
  });
  el.querySelectorAll('[data-br]').forEach(b => b.onclick = () => { st.brainrot = b.dataset.br; save(); sfx('tap'); refresh(); });
  el.querySelectorAll('[data-tg]').forEach(inp => inp.onchange = () => {
    st[inp.dataset.tg] = inp.checked; save();
    if (inp.dataset.tg === 'music') setMusic(inp.checked);
    if (inp.dataset.tg === 'reducedMotion') applyLook();
    if (inp.dataset.tg === 'haptics' && inp.checked) haptic(20);
  });
  el.querySelector('[data-speed]').onchange = e => { st.speedSeconds = +e.target.value; save(); };
  el.querySelector('[data-backup]').onclick = () => { download(`brainrot-academy-backup-${dayKey()}.json`, JSON.stringify(S, null, 1), 'application/json'); toast('Backup downloaded'); };
  el.querySelector('[data-restore]').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const obj = JSON.parse(await f.text()); if (!(await confirmSheet('Restore backup?', 'This replaces all current data on this device.', 'Restore', false))) return; replaceState(obj); applyLook(); toast('Backup restored'); refresh(); }
    catch { toast('That file isn’t a valid backup'); }
  };
  el.querySelector('[data-reset]').onclick = async () => { if (await confirmSheet('Reset everything?', 'All decks, cards, progress and unlocks on this device will be deleted. Export a backup first if you want to keep them.', 'Reset')) { resetAll(); applyLook(); go('#/home'); refresh(); onboarding(); } };
}
const toggle = (k, label, on) => `<label class="set-row"><span>${label}</span><input type="checkbox" class="switch" data-tg="${k}" ${on ? 'checked' : ''}></label>`;

export function applyLook() {
  const b = document.body;
  b.className = b.className.replace(/\bbg-\S+/g, '').trim();
  b.classList.add('bg-' + S.user.look.bg);
  document.documentElement.classList.toggle('reduce-motion', !!S.user.settings.reducedMotion);
}

// ── Onboarding ───────────────────────────────────────────────────
export function onboarding() {
  if (S.onboarded) return;
  let step = 0, name = '', vibe = S.user.settings.brainrot;
  const { el, close } = openSheet('<div class="onb"></div>', { cls: 'sheet-center onb-wrap', dismissable: false });
  const box = el.querySelector('.onb');
  const draw = () => {
    if (step === 0) box.innerHTML = `<div class="mascot-xl">${mascot('excited', 'bounce-in')}</div>
      <h1 class="onb-title">Brainrot Academy</h1><p class="onb-sub">The flashcard game for people who hate studying but still want to learn.</p>
      <ul class="onb-points"><li>🎮 Tiny 30-second sessions</li><li>🧠 Smart reviews so you actually remember</li><li>🃏 Collect cards, level up, beat bosses</li></ul>
      <input class="name-input" placeholder="What should I call you?" maxlength="24" aria-label="Your name" autofocus>
      <button class="btn primary wide big mt" data-n>Let’s go</button>`;
    if (step === 1) box.innerHTML = `<div class="mascot-l">${mascot('confused', 'wobble')}</div>
      <h2 class="onb-title s">How cooked do you want it?</h2><p class="onb-sub">Changes the jokes and effects — never the learning. Change it anytime.</p>
      <div class="seg col">${BRAINROT_LEVELS.map(b => `<button class="${vibe === b.id ? 'on' : ''}" data-v="${b.id}"><b>${b.name}</b><small>${b.desc}</small></button>`).join('')}</div>
      <button class="btn primary wide big mt" data-n>Next</button>`;
    if (step === 2) box.innerHTML = `<div class="mascot-l">${mascot('celebrating', 'bounce-in')}</div>
      <h2 class="onb-title s">You’re in${name ? ', ' + esc(name) : ''}!</h2><p class="onb-sub">I loaded two starter decks so you can play right now. Make your own anytime — or import from CSV.</p>
      <button class="btn primary wide big mt" data-play>${icon('play')} Play your first 30 seconds</button>
      <button class="btn ghost wide mt-s" data-n>Look around first</button>`;
    box.querySelector('.name-input')?.addEventListener('input', e => name = e.target.value.trim());
    box.querySelector('.name-input')?.addEventListener('keydown', e => { if (e.key === 'Enter') box.querySelector('[data-n]').click(); });
    box.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { vibe = b.dataset.v; box.querySelectorAll('[data-v]').forEach(x => x.classList.toggle('on', x === b)); sfx('tap'); });
    box.querySelector('[data-n]').onclick = () => { sfx('tap'); if (step < 2) { step++; draw(); } else done(false); };
    box.querySelector('[data-play]')?.addEventListener('click', () => done(true));
  };
  const done = play => {
    S.user.name = name; S.user.settings.brainrot = vibe; S.onboarded = true; save();
    close(); refresh();
    if (play) setTimeout(() => startSession({ size: 3, kind: 'tiny', mode: 'mix' }), 200);
  };
  draw();
}
