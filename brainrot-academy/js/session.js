// The core learning loop (MC / recall / swipe / speed) and boss battles.
import {
  S, save, getDeck, deckCards, getProg, grade, buildQueue, answerXP, addXP, sessionBonus,
  touchStudyDay, questEvent, checkAll, takeRewards, isMastered, MIN, DAY,
} from './core.js';
import { FEEDBACK, SUBJECTS, SESSION_LINES } from './data.js';
import { bossSVG, icon } from './art.js';
import { esc, $, sfx, haptic, burstAt, floatAt, shake, pickFresh, shuffle, toast, motionOK, burst, speak } from './fx.js';
import { COURSES, coursePool } from './courses.js';
import { mascot, showRewards } from './ui.js';

let onExit = () => {};
export function setExitHandler(fn) { onExit = fn; }

const norm = s => s.trim().toLowerCase().replace(/\s+/g, ' ');

function mcOptions(card, reverse = false) {
  const right = reverse ? card.front : card.back;
  if (right.length > 90) return null;
  const seen = new Set([norm(right)]);
  const pool = [];
  const cands = card.course ? shuffle(coursePool(card, reverse)) : shuffle(deckCards(card.deckId)).map(c => reverse ? c.front : c.back);
  for (const v of cands) {
    const k = norm(v);
    if (!seen.has(k) && v.length <= 90) { seen.add(k); pool.push(v); }
    if (pool.length === 3) break;
  }
  if (pool.length < 3) return null; // not enough unique answers: fall back to recall
  return shuffle([right, ...pool]);
}

const speakBtn = card => card.lang ? `<button class="speak" data-speak="${esc(card.front)}" data-lang="${card.lang}" aria-label="Play pronunciation">🔊</button>` : '';

function feedbackLine(correct) {
  const lvl = S.user.settings.brainrot;
  const set = FEEDBACK[lvl] || FEEDBACK.normal;
  return pickFresh(lvl + correct, correct ? set.correct : set.wrong);
}

function cardFace(card, { side = 'front', reverse = false, say = false } = {}) {
  const lang = card.lang ? ` lang="${card.lang.slice(0, 2)}"` : '';
  if (side === 'front') {
    if (reverse) {
      const c = COURSES[card.course];
      return `${card.emoji ? `<div class="cf-emoji">${card.emoji}</div>` : ''}<div class="cf-text">${esc(card.back)}</div>
        <div class="cf-sub">${say ? `🗣️ Say it out loud in ${c ? c.name : 'the language'}, then reveal` : c ? `Which ${c.name} word is it?` : 'Which one matches?'}</div>`;
    }
    const peek = card.reading || card.hint;
    return `${card.image ? `<img class="cf-img" src="${card.image}" alt="">` : ''}
      <div class="cf-text ${card.lang ? 'word' : ''}"${lang}>${esc(card.front)}</div>
      ${speakBtn(card)}
      ${peek ? `<button class="hint-btn" data-hint>${card.reading ? (card.course === 'zh' ? '👀 Pinyin' : '👀 How to say it') : '💡 Hint'}</button>` : ''}`;
  }
  if (card.lang) {
    return `<div class="cf-label">Answer</div>
      <div class="cf-word"${lang}>${esc(card.front)} ${speakBtn(card)}</div>
      ${card.reading ? `<div class="cf-read">${esc(card.reading)}</div>` : ''}
      <div class="cf-text ans">${card.emoji ? card.emoji + ' ' : ''}${esc(card.back)}</div>`;
  }
  return `<div class="cf-q">${esc(card.front)}</div><div class="cf-label">Answer</div><div class="cf-text ans">${esc(card.back)}</div>
    ${card.example ? `<div class="cf-ex"><b>Example:</b> ${esc(card.example)}</div>` : ''}`;
}

// ─────────────────────────────────────────────────────────────────
// STUDY SESSION
// ─────────────────────────────────────────────────────────────────
let T = null; // active session

export function startSession({ deckId = null, size = 5, mode = 'mix', kind = 'short', label = '', items = null, onDone = null } = {}) {
  const pool = items ? [...new Set(items.filter(x => !x.intro))] : deckId ? deckCards(deckId) : S.cards;
  if (!pool.length && !items) { toast('No cards yet. Add a few first ✏️'); return false; }
  const endless = size === Infinity && !items;
  const queue = items ? [...items] : buildQueue(pool, endless ? 12 : size);
  if (items) size = queue.filter(x => !x.intro).length;
  T = {
    deckId, size, mode, kind, label, endless, pool, queue, i: 0,
    answered: 0, correct: 0, combo: 0, bestCombo: 0, xp: 0, newCount: 0, masteredNow: 0,
    requeued: {}, seen: [], lastActive: Date.now(), studyMs: 0, timer: null, locked: false, onDone,
  };
  if (deckId) { S.lastDeckId = deckId; save(); }
  document.body.classList.add('in-session');
  const root = $('#overlay');
  root.innerHTML = `<div class="sess" role="main">
    <header class="sess-top">
      <button class="icon-btn" data-quit aria-label="End session">${icon('close')}</button>
      <div class="sess-prog"><div class="bar"><i></i></div><span class="sess-count"></span></div>
      <div class="sess-xp" aria-live="polite">${icon('bolt')}<b>0</b></div>
    </header>
    <div class="sess-mascot"><div class="sm-brain">${mascot('happy')}</div><div class="bubble" aria-live="polite"></div><div class="combo" hidden></div></div>
    <div class="stage"></div>
    <div class="answers"></div>
  </div>`;
  root.hidden = false;
  root.querySelector('[data-quit]').onclick = () => finish(true);
  bindSpeak(root);
  bubble(T.label || pickFresh('start', ['Let’s gooo.', 'One card at a time.', 'Tiny steps. Big brain.', 'Warming up the neurons…']));
  renderQ();
  return true;
}

function bubble(text, cls = '') { const b = $('#overlay .bubble'); if (b) { b.textContent = text; b.className = 'bubble pop ' + cls; } }
function setMascot(expr) { const m = $('#overlay .sm-brain'); if (m) m.innerHTML = mascot(expr, expr === 'excited' || expr === 'celebrating' ? 'hop' : expr === 'confused' ? 'wobble' : ''); }

function updateTop() {
  const total = T.endless ? '∞' : T.queue.length;
  const pct = T.endless ? (T.answered % 10) / 10 : T.i / T.queue.length;
  $('#overlay .sess-prog i').style.width = (pct * 100) + '%';
  $('#overlay .sess-count').textContent = `${Math.min(T.i + 1, T.queue.length)}/${total}`;
  $('#overlay .sess-xp b').textContent = T.xp;
}

// ── Answer checking for typed answers (forgiving: case, accents, articles, small typos) ──
const typable = s => s.length <= 40 && !s.includes('…');
const fold = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/ё/g, 'е').replace(/[’'"!?.,:¿¡…()\[\]~]/g, ' ').replace(/\s+/g, ' ').trim();
const ART = /^(to|the|a|an|der|die|das|ein|eine|einen|sich|zu) /;
const strip = s => s.replace(ART, '').replace(ART, '');
function lev(a, b) {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { let prev = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; } }
  return d[b.length];
}
function answerVariants(card) {
  const raw = [card.back];
  if (card.trans) for (const t of Object.values(card.trans)) raw.push(typeof t === 'object' ? t.b : t);
  const out = new Set();
  for (const r of raw) {
    if (!r) continue;
    const noParen = r.replace(/\([^)]*\)/g, ' ');
    out.add(strip(fold(noParen)));
    for (const part of noParen.split(/[;\/,]| or | oder /)) { const v = strip(fold(part)); if (v) out.add(v); }
  }
  return [...out].filter(Boolean);
}
export function checkTyped(input, card) {
  const x = strip(fold(input)); if (!x) return false;
  let best = false;
  for (const v of answerVariants(card)) {
    if (x === v) return 'exact';
    const tol = v.length >= 9 ? 2 : v.length >= 4 ? 1 : 0;
    if (tol && lev(x, v) <= tol) best = 'typo';
  }
  return best;
}

function pickInteraction(card) {
  const m = T.mode;
  if (m === 'recall') return { type: 'recall', reverse: !!card.lang && Math.random() < 0.5 };
  if (m === 'swipe') return 'swipe';
  const p = getProg(card.id), fresh = !p || p.reviews === 0;
  if (m === 'mc' || m === 'speed') {
    const reverse = !!card.lang && Math.random() < 0.5, opts = mcOptions(card, reverse);
    return opts ? { type: 'mc', opts, reverse } : { type: 'recall' };
  }
  // Default (Mix): choices ONLY on the very first encounter. After that you have to know it yourself.
  if (fresh) { const opts = mcOptions(card); if (opts) return { type: 'mc', opts, reverse: false }; }
  const n = p ? p.reviews : 0;
  if (card.lang) return n % 2 === 1 && typable(card.back) ? { type: 'type' } : { type: 'recall', reverse: true };
  if (card.course) return typable(card.back) ? { type: 'type' } : { type: 'recall' };
  return { type: 'recall' }; // own decks: classic Anki
}

function bindSpeak(root) {
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-speak]'); if (!b) return;
    e.stopPropagation(); speak(b.dataset.speak, b.dataset.lang, true);
    b.classList.remove('ping'); void b.offsetWidth; b.classList.add('ping');
  }, true);
}

function renderIntro(card) {
  T.card = null; T.locked = false; T.intro = true;
  updateTop();
  const stage = $('#overlay .stage'), answers = $('#overlay .answers');
  const lang = card.lang ? ` lang="${card.lang.slice(0, 2)}"` : '';
  stage.innerHTML = `<div class="intro-card enter">
    <div class="eyebrow">${card.knowledge ? 'New fact' : 'New word'}</div>
    <div class="intro-emoji">${card.emoji || '✨'}</div>
    ${card.knowledge ? `<div class="intro-q">${esc(card.front)}</div><div class="intro-word fact">${esc(card.back)}</div>` : `<div class="intro-word"${lang}>${esc(card.front)}</div>`}
    ${card.reading ? `<div class="intro-read">${esc(card.reading)}</div>` : ''}
    ${speakBtn(card).replace('class="speak"', 'class="speak big"')}
    ${card.knowledge ? '' : `<div class="intro-trans">${esc(card.back)}</div>`}
    ${card.funny ? `<div class="intro-funny">🧠 ${esc(card.funny)}</div>` : ''}
  </div>`;
  answers.innerHTML = `<button class="btn primary wide big" data-gotit>Got it <kbd>↵</kbd></button>`;
  bubble(card.knowledge ? pickFresh('introk', ['Brain reboot in progress…', 'Fun fact unlocked. Quiz comes in a sec.', 'Read it once. That’s it. No pressure.', 'Restoring deleted knowledge…'])
    : pickFresh('intro', ['New word. Just look at it, no test yet.', 'Fresh vocab incoming.', 'Say it out loud once. Feels weird, works great.', 'Just vibe with this one for a sec.']));
  setMascot('excited');
  if (card.lang) setTimeout(() => speak(card.front, card.lang), 250);
  answers.querySelector('[data-gotit]').onclick = () => { sfx('tap'); T.intro = false; T.i++; renderQ(); };
}

function renderQ() {
  clearTimeout(T.timer); T.locked = false;
  if (T.i >= T.queue.length) {
    if (T.endless) {
      const more = buildQueue(T.pool, 10, Date.now(), new Set(T.seen.slice(-Math.min(6, T.pool.length - 1))));
      if (!more.length) return finish();
      T.queue.push(...more);
    } else return finish();
  }
  if (T.queue[T.i].intro) return renderIntro(T.queue[T.i].intro);
  T.intro = false;
  const card = T.queue[T.i];
  T.card = card; T.started = Date.now();
  updateTop();
  const it = pickInteraction(card);
  const stage = $('#overlay .stage'), answers = $('#overlay .answers');
  const deck = getDeck(card.deckId);
  const tag = `<div class="card-tag">${deck ? deck.icon + ' ' + esc(deck.name) : ''}${!getProg(card.id)?.reviews ? ' · <span class="new-pill">NEW</span>' : ''}</div>`;

  T.right = it.reverse ? card.front : card.back;
  if (it.type === 'mc') {
    stage.innerHTML = `<div class="qcard enter">${tag}${cardFace(card, { reverse: it.reverse })}</div>`;
    const ol = it.reverse && card.lang ? ` lang="${card.lang.slice(0, 2)}"` : '';
    answers.innerHTML = `<div class="mc ${it.reverse && card.lang ? 'words' : ''}">${it.opts.map((o, k) => `<button class="opt" data-o="${esc(o)}" style="--d:${k * 40}ms"><span class="k">${k + 1}</span><span${ol}>${esc(o)}</span></button>`).join('')}</div>${speedBar()}`;
    answers.querySelectorAll('.opt').forEach(b => b.onclick = () => chooseMC(b, b.dataset.o === T.right));
    if (!it.reverse && card.lang) setTimeout(() => speak(card.front, card.lang), 200);
  } else if (it === 'swipe') {
    stage.innerHTML = `<div class="flip swipe enter" tabindex="0" aria-label="Flashcard. Tap to flip, swipe right if you knew it, left if you forgot.">
      <div class="swipe-tint l">FORGOT</div><div class="swipe-tint r">KNEW IT</div>
      <div class="flip-in"><div class="face front">${tag}${cardFace(card)}</div><div class="face back">${cardFace(card, { side: 'back' })}</div></div></div>`;
    answers.innerHTML = `<div class="swipe-hint muted">Tap to flip · swipe ← forgot · knew it →</div>
      <div class="row gap"><button class="btn grade again grow" data-g="again">${icon('close')} Forgot</button><button class="btn grade good grow" data-g="good">${icon('check')} Knew it</button></div>`;
    answers.querySelectorAll('[data-g]').forEach(b => b.onclick = () => selfGrade(b.dataset.g, b));
    bindSwipe(stage.querySelector('.swipe'));
  } else if (it.type === 'type') {
    T.right = card.back;
    stage.innerHTML = `<div class="qcard enter">${tag}${cardFace(card)}</div>`;
    answers.innerHTML = `<form class="typeform" autocomplete="off">
        <input class="type-in" name="a" placeholder="${card.knowledge ? 'Type the answer' : 'Type the meaning'}" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-label="Your answer">
        <button class="btn primary" type="submit">Check</button></form>
      <button class="btn ghost wide idk" data-idk>I don’t know</button>${speedBar()}`;
    const form = answers.querySelector('form'), inp = form.a;
    setTimeout(() => inp.focus({ preventScroll: true }), 60);
    if (card.lang) setTimeout(() => speak(card.front, card.lang), 200);
    form.onsubmit = e => { e.preventDefault(); if (!inp.value.trim()) { shake(inp); return; } submitTyped(inp.value, inp); };
    answers.querySelector('[data-idk]').onclick = () => submitTyped('', inp);
    T.reveal = () => submitTyped(inp.value, inp);
  } else {
    const rev = !!it.reverse;
    stage.innerHTML = `<div class="flip enter" tabindex="0"><div class="flip-in"><div class="face front">${tag}${cardFace(card, { reverse: rev, say: rev })}</div><div class="face back">${cardFace(card, { side: 'back' })}</div></div></div>`;
    answers.innerHTML = `<p class="recall-hint">${rev ? 'No options. Pull it out of your own head 🧠' : 'Think of the answer first. Then reveal.'}</p><button class="btn primary wide big reveal-btn" data-reveal>Reveal <kbd>space</kbd></button>${speedBar()}`;
    const reveal = () => {
      const f = stage.querySelector('.flip'); if (f.classList.contains('flipped')) return;
      f.classList.add('flipped'); sfx('flip'); haptic(8);
      clearTimeout(T.timer);
      if (card.lang) setTimeout(() => speak(card.front, card.lang), 250);
      answers.innerHTML = `<p class="recall-hint">Be honest. Only you know. That’s how it sticks.</p><div class="grades four">
        <button class="btn grade again" data-g="again"><span class="ge">😵</span>Again<kbd>1</kbd></button>
        <button class="btn grade almost" data-g="almost"><span class="ge">😬</span>Hard<kbd>2</kbd></button>
        <button class="btn grade good" data-g="good"><span class="ge">😎</span>Good<kbd>3</kbd></button>
        <button class="btn grade easy" data-g="easy"><span class="ge">🚀</span>Easy<kbd>4</kbd></button></div>`;
      answers.querySelectorAll('[data-g]').forEach(b => b.onclick = () => selfGrade(b.dataset.g, b));
    };
    answers.querySelector('[data-reveal]').onclick = reveal;
    stage.querySelector('.flip').onclick = e => { if (!e.target.closest('[data-hint],[data-speak]')) reveal(); };
    T.reveal = reveal;
  }
  stage.querySelector('[data-hint]')?.addEventListener('click', e => { e.stopPropagation(); e.currentTarget.outerHTML = `<div class="hint-btn open">${esc(card.reading || card.hint)}</div>`; });
  if (T.mode === 'speed') startTimer(it);
}

function speedBar() { return T.mode === 'speed' && S.user.settings.speedTimer ? `<div class="timer"><i></i></div>` : ''; }
function startTimer(it) {
  if (!S.user.settings.speedTimer) return;
  const secs = S.user.settings.speedSeconds || 8;
  const bar = $('#overlay .timer i'); if (!bar) return;
  bar.style.transition = 'none'; bar.style.width = '100%';
  requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.transition = `width ${secs}s linear`; bar.style.width = '0%'; }));
  T.timer = setTimeout(() => {
    if (T.locked) return;
    if (it.type === 'mc') {
      const right = [...document.querySelectorAll('#overlay .opt')].find(b => b.dataset.o === T.right);
      chooseMC(null, false, true, right);
    } else { T.reveal?.(); }
  }, secs * 1000);
}

function submitTyped(value, inp) {
  if (T.locked) return;
  const verdict = value.trim() ? checkTyped(value, T.card) : false;
  clearTimeout(T.timer);
  const answers = $('#overlay .answers');
  inp.disabled = true;
  if (verdict) {
    T.locked = true;
    inp.classList.add('ok');
    answers.querySelector('[data-idk]')?.remove(); answers.querySelector('.typeform button')?.remove();
    if (verdict === 'typo') answers.insertAdjacentHTML('beforeend', `<div class="typo-note">Almost perfect. Exact spelling: <b>${esc(T.card.back)}</b></div>`);
    resolve('good', true, inp, {});
    return;
  }
  inp.classList.add('bad');
  answers.querySelector('[data-idk]')?.remove(); answers.querySelector('.typeform button')?.remove();
  answers.insertAdjacentHTML('beforeend', `<div class="explain no"><div class="ex-ans"><span class="muted">${value.trim() ? 'You typed' : 'Answer'}</span>${value.trim() ? `<s>${esc(value)}</s><span class="muted">Answer</span>` : ''}<b>${esc(T.card.back)}</b>${T.card.reading ? `<span class="muted">${esc(T.card.front)} · ${esc(T.card.reading)}</span>` : ''}</div></div>
    <div class="row gap judge">${value.trim() ? '<button class="btn grow" data-j="good">I was right (synonym)</button>' : ''}<button class="btn primary grow" data-j="again">Got it, next</button></div>`);
  if (T.card.lang) setTimeout(() => speak(T.card.front, T.card.lang), 300);
  answers.querySelectorAll('[data-j]').forEach(b => b.onclick = () => {
    answers.querySelector('.judge').remove(); answers.querySelector('.explain')?.remove();
    T.locked = true; resolve(b.dataset.j, b.dataset.j === 'good', inp, {});
  });
}

function chooseMC(btn, correct, timedOut = false, rightBtn) {
  if (T.locked) return; T.locked = true; clearTimeout(T.timer);
  const all = [...document.querySelectorAll('#overlay .opt')];
  const right = rightBtn || all.find(b => b.dataset.o === T.right);
  all.forEach(b => b.disabled = true);
  right?.classList.add('right');
  if (btn && !correct) btn.classList.add('wrong');
  const fast = T.mode === 'speed' && Date.now() - T.started < 3000;
  resolve(correct ? 'good' : 'again', correct, btn || right, { timedOut, fast });
}

function selfGrade(g, el) {
  if (T.locked) return; T.locked = true; clearTimeout(T.timer);
  // In swipe mode, make sure the answer is visible after grading.
  const f = $('#overlay .flip'); if (f && !f.classList.contains('flipped')) f.classList.add('flipped');
  resolve(g, g !== 'again', el, {});
}

function resolve(g, correct, el, { timedOut, fast }) {
  const card = T.card, now = Date.now();
  T.studyMs += Math.min(now - T.lastActive, 60000); T.lastActive = now;
  const info = grade(card.id, g, now);
  S.stats.totalReviews++; if (correct) S.stats.correct++;
  touchStudyDay(now);
  let xp = answerXP(card.id, correct, info, now);
  if (g === 'almost') xp = Math.ceil(xp / 2);
  if (fast && correct) xp += 2;
  addXP(xp); T.xp += xp;
  T.answered++; if (correct) T.correct++;
  if (info.isNew) { T.newCount++; questEvent('new'); }
  if (info.masteredNow) T.masteredNow++;
  questEvent('answer'); if (correct) questEvent('correct'); if (info.wasTricky) questEvent('tricky');
  T.combo = correct ? T.combo + 1 : 0; T.bestCombo = Math.max(T.bestCombo, T.combo);
  S.stats.bestCombo = Math.max(S.stats.bestCombo, T.combo);
  questEvent('combo', T.combo, true);
  T.seen.push(card.id);

  // Forgotten cards come back later in this session (max twice).
  let back = '';
  if (g === 'again') {
    const n = T.requeued[card.id] || 0;
    if ((T.size >= 5 || T.endless) && n < 2) {
      T.requeued[card.id] = n + 1;
      const pos = Math.min(T.i + 4, T.queue.length);
      T.queue.splice(pos, 0, card);
      back = 'This card will come back in a moment.';
    } else back = 'It’ll come back in your next session.';
  }
  checkAll();
  save();

  // ── Feedback ──
  const comboEl = $('#overlay .combo');
  if (T.combo >= 3) { comboEl.hidden = false; comboEl.textContent = `${T.combo}× combo`; comboEl.className = 'combo pop'; } else comboEl.hidden = true;
  const cooked = S.user.settings.brainrot === 'absolutely';
  if (correct) {
    sfx('correct'); haptic(15); setMascot(T.combo >= 5 ? 'celebrating' : 'excited');
    bubble(feedbackLine(true), 'good');
    if (el) { burstAt(el, cooked ? 32 : 16, cooked ? 1.4 : 1); if (xp) floatAt(el, `+${xp} XP`, 'xp'); }
    if (xp) setTimeout(() => sfx('xp'), 120);
    if (info.masteredNow) setTimeout(() => toast('<span class="t-ico">⭐</span><span><b>Mastered!</b> This one’s locked in long-term.</span>', 'gold'), 300);
    if (info.recovered) bubble(pickFresh('rec', ['Forgotten → remembered. That’s how it works.', 'The file has been reinstalled.', 'Comeback complete.']), 'good');
  } else {
    sfx('wrong'); haptic([30, 40, 30]); setMascot('confused'); shake($('#overlay .stage'));
    bubble(timedOut ? '⏰ Time’s up. No stress.' : feedbackLine(false), 'bad');
  }
  updateTop();

  if (card.lang) setTimeout(() => speak(card.front, card.lang), correct ? 150 : 400);
  // Explanation panel + next.
  const answers = $('#overlay .answers');
  const hasExtra = card.funny || (!correct) || card.example;
  const panel = `<div class="explain ${correct ? 'ok' : 'no'}">
      ${!correct ? `<div class="ex-ans"><span class="muted">Correct answer</span><b>${card.lang ? `${esc(card.front)} = ${esc(card.back)}` : esc(card.back)}</b>${card.reading ? `<span class="muted">${esc(card.reading)}</span>` : ''}</div>` : card.reading ? `<div class="ex-ok"><b>${esc(card.front)}</b> <span class="muted">${esc(card.reading)}</span> = ${esc(card.back)}</div>` : ''}
      ${card.funny ? `<div class="ex-funny">🧠 ${esc(card.funny)}</div>` : ''}
      ${card.example && T.mode !== 'recall' && !$('#overlay .flip.flipped') ? `<div class="ex-ex"><b>Example:</b> ${esc(card.example)}</div>` : ''}
      ${back ? `<div class="ex-back">${icon('shuffle')} ${back} No XP lost.</div>` : ''}
    </div>
    <button class="btn primary wide big next-btn" data-next>Next <kbd>↵</kbd></button>`;
  const isMC = !!document.querySelector('#overlay .mc, #overlay .typeform');
  if (isMC) {
    answers.querySelector('.timer')?.remove();
    answers.insertAdjacentHTML('beforeend', panel);
  } else {
    answers.innerHTML = panel;
  }
  const nextBtn = answers.querySelector('[data-next]');
  nextBtn.onclick = next;
  // Correct + nothing extra to read → auto-advance for a fast loop.
  if (correct && !card.funny && !card.reading && !(card.example && isMC)) T.timer = setTimeout(next, motionOK() ? 1100 : 1400);
  else nextBtn.focus({ preventScroll: true });
}

function next() {
  clearTimeout(T.timer);
  if (!T || !T.locked) return;
  T.i++; setMascot('happy'); renderQ();
}

function bindSwipe(el) {
  let x0 = null, dx = 0, moved = false, id = null;
  el.addEventListener('pointerdown', e => { x0 = e.clientX; dx = 0; moved = false; id = e.pointerId; el.setPointerCapture(id); el.classList.add('dragging'); });
  el.addEventListener('pointermove', e => {
    if (x0 === null) return; dx = e.clientX - x0; if (Math.abs(dx) > 6) moved = true;
    el.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`;
    el.style.setProperty('--l', Math.max(0, -dx / 120)); el.style.setProperty('--r', Math.max(0, dx / 120));
  });
  const end = () => {
    if (x0 === null) return; el.classList.remove('dragging');
    const d = dx; x0 = null;
    if (Math.abs(d) > 90 && !T.locked) {
      el.style.transform = `translateX(${Math.sign(d) * 600}px) rotate(${d / 8}deg)`; el.style.opacity = 0;
      haptic(12); selfGrade(d > 0 ? 'good' : 'again', el);
      return;
    }
    el.style.transform = ''; el.style.setProperty('--l', 0); el.style.setProperty('--r', 0);
    if (!moved && !T.locked) { el.classList.toggle('flipped'); sfx('flip'); }
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}

// Keyboard shortcuts for desktop.
document.addEventListener('keydown', e => {
  if (!T || $('#overlay').hidden || document.querySelector('.sheet-wrap') || e.target.matches('input,textarea,select')) return;
  if (T.boss) return bossKeys(e);
  if (T.chat) { const r = document.querySelector('#overlay [data-reveal]'); if (e.key === ' ' && r) { e.preventDefault(); r.click(); } const g = document.querySelectorAll('#overlay [data-g]'); if (/^[1-4]$/.test(e.key) && g.length) g[+e.key - 1]?.click(); if (e.key === 'Enter' && document.querySelector('#overlay [data-home]')) document.querySelector('#overlay [data-home]').click(); return; }
  if (e.key === 'Enter' && document.querySelector('#overlay [data-gotit]')) { e.preventDefault(); document.querySelector('#overlay [data-gotit]').click(); return; }
  const opts = [...document.querySelectorAll('#overlay .opt')];
  if (/^[1-4]$/.test(e.key) && opts.length && !T.locked) { opts[+e.key - 1]?.click(); return; }
  const g = document.querySelectorAll('#overlay [data-g]');
  if (/^[1-4]$/.test(e.key) && g.length && !T.locked) { g[+e.key - 1]?.click(); return; }
  if (e.key === ' ' && document.querySelector('#overlay [data-reveal]')) { e.preventDefault(); T.reveal?.(); return; }
  if (e.key === 'ArrowRight' && T.mode === 'swipe' && !T.locked) return selfGrade('good');
  if (e.key === 'ArrowLeft' && T.mode === 'swipe' && !T.locked) return selfGrade('again');
  if (e.key === 'Enter' && T.locked) { e.preventDefault(); next(); }
});

function finish(early = false) {
  clearTimeout(T.timer);
  if (T.answered === 0) { closeOverlay(); return; }
  T.studyMs += Math.min(Date.now() - T.lastActive, 60000);
  S.stats.studyMs += T.studyMs; S.stats.sessions++;
  const tk = new Date().toDateString(); S.stats.msDays = { [tk]: ((S.stats.msDays || {})[tk] || 0) + T.studyMs };
  const tired = S.stats.msDays[tk] > 12 * 60000;
  if (T.kind === 'tiny') S.stats.tinySessions++;
  if (T.mode === 'speed') S.stats.speedSessions++;
  const bonus = sessionBonus(T.answered);
  addXP(bonus); T.xp += bonus;
  questEvent('session');
  checkAll(); save();
  const secs = Math.max(1, Math.round(T.studyMs / 1000));
  const lines = SESSION_LINES[T.kind === 'tiny' ? 'tiny' : secs > 240 ? 'long' : 'short'];
  let line = pickFresh('end' + T.kind, lines);
  if (T.kind === 'tiny') line = `That was ${secs} seconds of learning. Your future self appreciates it.`;
  if (T.kind === 'lesson') line = `${T.newCount || 'New'} words just moved into your brain. They’ll come back right before you’d forget them.`;
  if (T.kind === 'practice') line = 'Practice done. These words are getting sticky.';
  const pathDone = T.onDone ? T.onDone({ answered: T.answered, correct: T.correct, early }) : false;
  const acc = Math.round(T.correct / T.answered * 100);
  $('#overlay').innerHTML = `<div class="sess done">
    <div class="done-hero">
      <div class="mascot-xl">${mascot('celebrating', 'bounce-in')}</div>
      <h1 class="done-title">${T.kind === 'lesson' ? (pathDone ? 'Lesson complete!' : 'Nice start!') : early && T.answered < 3 ? 'Every card counts.' : 'Session complete!'}</h1>
      <p class="done-line">${esc(line)}</p>
      ${tired ? '<p class="break-line">☕ 12+ minutes today. Your brain files stuff away while you rest, so a break right now literally helps you remember.</p>' : ''}
    </div>
    <div class="done-stats">
      <div class="ds"><b>${T.answered}</b><span>cards</span></div>
      <div class="ds"><b>${acc}%</b><span>correct</span></div>
      <div class="ds xp"><b>+${T.xp}</b><span>XP</span></div>
      <div class="ds"><b>${T.bestCombo}</b><span>best combo</span></div>
    </div>
    ${T.newCount || T.masteredNow ? `<p class="muted center">${T.newCount ? `${T.newCount} new card${T.newCount > 1 ? 's' : ''} learned. ` : ''}${T.masteredNow ? `⭐ ${T.masteredNow} mastered.` : ''}</p>` : ''}
    ${bonus ? `<p class="center bonus-line">+${bonus} XP session bonus</p>` : ''}
    <div class="done-actions">
      ${T.onDone ? `<button class="btn primary wide big" data-home>Continue</button>` : `<button class="btn primary wide big" data-again>${icon('play')} One more round</button>
      <button class="btn ghost wide" data-home>Done for now</button>`}
    </div>
  </div>`;
  sfx('win');
  setTimeout(() => { const h = $('#overlay .mascot-xl'); if (h) burstAt(h, 40, 1.6); }, 200);
  const params = { deckId: T.deckId, size: T.size, mode: T.mode, kind: T.kind };
  const rewards = takeRewards();
  setTimeout(() => showRewards(rewards), 650);
  $('#overlay [data-again]')?.addEventListener('click', () => startSession(params));
  $('#overlay [data-home]').onclick = () => closeOverlay();
}

function closeOverlay() {
  clearTimeout(T?.timer); T = null;
  const o = $('#overlay'); o.hidden = true; o.innerHTML = '';
  document.body.classList.remove('in-session');
  const r = takeRewards(); if (r.length) showRewards(r);
  onExit();
}

// ─────────────────────────────────────────────────────────────────
// BOSS BATTLES
// ─────────────────────────────────────────────────────────────────
const BOSS_Q = 10, HITS_TO_WIN = 7, PLAYER_HP = 3;

function bossPick(cards, diff) {
  const now = Date.now();
  const mastery = c => { const p = getProg(c.id); return p ? p.step * 10 - p.difficulty * 5 : -5; };
  const hardness = c => { const p = getProg(c.id); return p ? p.difficulty + p.lapses * 0.2 + Math.max(0, (now - p.nextReview) / DAY) * 0.1 : 0.4; };
  const easy = [...cards].sort((a, b) => mastery(b) - mastery(a));
  const hard = [...cards].sort((a, b) => hardness(b) - hardness(a));
  let order;
  if (diff === 'easy') order = easy;
  else if (diff === 'hard') order = hard;
  else { order = []; const used = new Set(); for (let i = 0; order.length < cards.length; i++) for (const src of [easy, hard]) { const c = src[i]; if (c && !used.has(c.id)) { used.add(c.id); order.push(c); } } }
  const picked = order.slice(0, BOSS_Q);
  while (picked.length < BOSS_Q) picked.push(...shuffle(order).slice(0, BOSS_Q - picked.length));
  return shuffle(picked);
}

export function startBoss(deckId, diff = 'normal', onDone = null) {
  const deck = getDeck(deckId), cards = deckCards(deckId);
  if (!deck || cards.length < 4) { toast('A boss needs at least 4 cards in the deck.'); return; }
  const sub = SUBJECTS[deck.subject] || SUBJECTS.other;
  T = { boss: true, onDone, deckId, deck, diff, sub, queue: bossPick(cards, diff), i: 0, bossHP: HITS_TO_WIN, hp: PLAYER_HP, xp: 0, correct: 0, answered: 0, lastActive: Date.now(), studyMs: 0, locked: false };
  S.lastDeckId = deckId; save();
  document.body.classList.add('in-session');
  const root = $('#overlay');
  root.innerHTML = `<div class="sess boss-fight" style="--bc:${sub.color}">
    <header class="sess-top">
      <button class="icon-btn" data-quit aria-label="Flee battle">${icon('close')}</button>
      <div class="boss-hud"><div class="boss-name">${esc(sub.boss)} <span class="diff-pill ${diff}">${diff}</span></div><div class="hpbar boss-hp"><i style="width:100%"></i></div></div>
      <div class="sess-xp">${icon('bolt')}<b>0</b></div>
    </header>
    <div class="arena"><div class="boss-wrap">${bossSVG(deck.subject)}</div><div class="boss-say bubble pop">${esc(sub.bossLine)}</div></div>
    <div class="player-hud"><div class="hearts" aria-label="Your health"></div><div class="qcount"></div></div>
    <div class="stage"></div>
    <div class="answers"></div>
  </div>`;
  root.hidden = false;
  root.querySelector('[data-quit]').onclick = () => bossEnd(false, true);
  bindSpeak(root);
  bossQ();
}

function hud() {
  $('#overlay .boss-hp i').style.width = (T.bossHP / HITS_TO_WIN * 100) + '%';
  $('#overlay .hearts').innerHTML = Array.from({ length: PLAYER_HP }, (_, k) => `<span class="heart ${k < T.hp ? '' : 'lost'}">${icon('heart')}</span>`).join('');
  $('#overlay .qcount').textContent = `Question ${Math.min(T.i + 1, BOSS_Q)} / ${BOSS_Q}`;
  $('#overlay .sess-xp b').textContent = T.xp;
}

function bossQ() {
  T.locked = false;
  if (T.bossHP <= 0) return bossEnd(true);
  if (T.hp <= 0 || T.i >= T.queue.length) return bossEnd(false);
  hud();
  const card = T.card = T.queue[T.i];
  const bp = getProg(card.id), fresh = !bp || !bp.reviews;
  const opts = fresh ? mcOptions(card) : null; // known cards: no options, recall it yourself
  const stage = $('#overlay .stage'), answers = $('#overlay .answers');
  stage.innerHTML = `<div class="qcard enter small">${cardFace(card)}</div>`;
  if (card.lang) setTimeout(() => speak(card.front, card.lang), 200);
  if (!opts && typable(card.back)) {
    answers.innerHTML = `<form class="typeform" autocomplete="off"><input class="type-in" name="a" placeholder="Type it to attack ⚔️" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Your answer"><button class="btn primary" type="submit">Hit</button></form>`;
    const f = answers.querySelector('form'); setTimeout(() => f.a.focus({ preventScroll: true }), 60);
    f.onsubmit = e => { e.preventDefault(); if (T.locked) return; T.locked = true; const ok = !!checkTyped(f.a.value, card); f.a.disabled = true; f.a.classList.add(ok ? 'ok' : 'bad'); f.querySelector('button').remove(); bossResolve(ok, f.a); };
    return;
  }
  T.right = card.back;
  stage.querySelector('[data-hint]')?.addEventListener('click', e => { e.currentTarget.outerHTML = `<div class="hint-btn open">${esc(card.reading || card.hint)}</div>`; });
  if (opts) {
    answers.innerHTML = `<div class="mc">${opts.map((o, k) => `<button class="opt" data-o="${esc(o)}" style="--d:${k * 40}ms"><span class="k">${k + 1}</span><span>${esc(o)}</span></button>`).join('')}</div>`;
    answers.querySelectorAll('.opt').forEach(b => b.onclick = () => {
      if (T.locked) return; T.locked = true;
      const ok = b.dataset.o === card.back;
      answers.querySelectorAll('.opt').forEach(x => { x.disabled = true; if (x.dataset.o === card.back) x.classList.add('right'); });
      if (!ok) b.classList.add('wrong');
      bossResolve(ok, b);
    });
  } else {
    answers.innerHTML = `<button class="btn primary wide big" data-reveal>Reveal answer <kbd>space</kbd></button>`;
    answers.querySelector('[data-reveal]').onclick = () => {
      stage.querySelector('.qcard').insertAdjacentHTML('beforeend', `<div class="boss-reveal">${cardFace(card, { side: 'back' })}</div>`);
      answers.innerHTML = `<p class="muted center small-note">Be honest. The boss can tell.</p><div class="row gap"><button class="btn grade again grow" data-g="0">😵 I forgot</button><button class="btn grade good grow" data-g="1">😎 I knew it</button></div>`;
      answers.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { if (T.locked) return; T.locked = true; bossResolve(b.dataset.g === '1', b); });
    };
  }
}

function bossKeys(e) {
  const opts = [...document.querySelectorAll('#overlay .opt')];
  if (/^[1-4]$/.test(e.key) && opts.length && !T.locked) opts[+e.key - 1]?.click();
  else if (e.key === ' ' && document.querySelector('#overlay [data-reveal]')) { e.preventDefault(); document.querySelector('#overlay [data-reveal]').click(); }
  else if (e.key === 'Enter' && document.querySelector('#overlay [data-next]')) { e.preventDefault(); document.querySelector('#overlay [data-next]').click(); }
}

function bossResolve(ok, el) {
  const card = T.card, now = Date.now();
  T.studyMs += Math.min(now - T.lastActive, 60000); T.lastActive = now;
  const info = grade(card.id, ok ? 'good' : 'again', now);
  S.stats.totalReviews++; if (ok) S.stats.correct++;
  touchStudyDay(now);
  const xp = answerXP(card.id, ok, info, now); addXP(xp); T.xp += xp;
  T.answered++; questEvent('answer');
  if (ok) { T.correct++; questEvent('correct'); }
  if (info.isNew) questEvent('new');
  if (info.wasTricky) questEvent('tricky');
  save();
  const bw = $('#overlay .boss-wrap'), say = $('#overlay .boss-say');
  if (ok) {
    T.bossHP--; sfx('hit'); haptic(20);
    bw.classList.remove('hit'); void bw.offsetWidth; bw.classList.add('hit');
    floatAt(bw, `-${120 + Math.floor(Math.random() * 60)}`, 'dmg'); burstAt(bw, 20, 1.2);
    say.textContent = pickFresh('bossHurt', ['OW. Okay, you know that one.', 'Lucky guess! …right?', 'My HP! MY HP!', 'Stop remembering things!', 'That actually hurt.', 'Who taught you that?!']);
    if (el) floatAt(el, xp ? `+${xp} XP` : 'HIT!', 'xp');
  } else {
    T.hp--; sfx('hurt'); haptic([40, 30, 40]);
    bw.classList.remove('attack'); void bw.offsetWidth; bw.classList.add('attack');
    shake($('#overlay .sess'));
    $('#overlay .boss-fight').classList.add('flash'); setTimeout(() => $('#overlay .boss-fight')?.classList.remove('flash'), 300);
    say.textContent = pickFresh('bossWin', ['HAHA. Forgotten!', 'Your neuron is mine now.', 'Mwahaha. Try again.', 'Knowledge: stolen.', 'Is that all you’ve got?']);
  }
  say.className = 'boss-say bubble pop';
  hud();
  const answers = $('#overlay .answers');
  answers.insertAdjacentHTML('beforeend', `<div class="explain ${ok ? 'ok' : 'no'}">${!ok ? `<div class="ex-ans"><span class="muted">Answer</span><b>${esc(card.back)}</b></div>` : ''}${card.funny ? `<div class="ex-funny">🧠 ${esc(card.funny)}</div>` : ''}</div>
    <button class="btn primary wide big" data-next>${T.bossHP <= 0 ? 'Finish him!' : T.hp <= 0 ? 'Continue' : 'Next attack'} <kbd>↵</kbd></button>`);
  answers.querySelector('[data-next]').onclick = () => { T.i++; bossQ(); };
  answers.querySelector('[data-next]').focus({ preventScroll: true });
}

function bossEnd(won, fled = false) {
  if (fled && T.answered === 0) return closeOverlay();
  T.studyMs += Math.min(Date.now() - T.lastActive, 60000);
  S.stats.studyMs += T.studyMs; S.stats.bossPlayed++;
  questEvent('boss');
  let reward = 0;
  if (won) {
    S.stats.bossWins++;
    if (T.diff === 'hard') S.stats.bossHardWins++;
    const key = T.deck.subject;
    S.bossWins[key] = { ...(S.bossWins[key] || {}), [T.diff]: Date.now() };
    const dayKeyStr = new Date().toDateString();
    T.deck.bossDay = T.deck.bossDay || {};
    reward = T.deck.bossDay[dayKeyStr] ? 30 : 100; // full reward once per deck per day
    T.deck.bossDay = { [dayKeyStr]: true };
    addXP(reward); T.xp += reward;
  }
  T.onDone?.(won);
  checkAll(); save();
  const sub = T.sub;
  $('#overlay').innerHTML = `<div class="sess done boss-end ${won ? 'won' : 'lost'}" style="--bc:${sub.color}">
    <div class="done-hero">
      <div class="boss-final">${bossSVG(T.deck.subject, won ? 'defeated' : 'idle')}</div>
      <div class="eyebrow">${won ? 'Victory' : fled ? 'Retreat' : 'Defeat'}</div>
      <h1 class="done-title">${won ? `${esc(sub.boss)} has fallen!` : `${esc(sub.boss)} survives… for now.`}</h1>
      <p class="done-line">${won ? 'Your neurons formed a union and won.' : 'No progress lost. Every answer still trained your memory. Come back stronger.'}</p>
    </div>
    <div class="done-stats">
      <div class="ds"><b>${T.correct}/${T.answered}</b><span>hits</span></div>
      <div class="ds xp"><b>+${T.xp}</b><span>XP</span></div>
      ${won ? `<div class="ds"><b>+${reward}</b><span>boss bonus</span></div>` : `<div class="ds"><b>${T.hp}</b><span>hearts left</span></div>`}
    </div>
    <div class="done-actions">
      <button class="btn primary wide big" data-retry>${won ? 'Fight again' : 'Retry battle'}</button>
      ${!won ? `<button class="btn wide" data-train>${icon('study')} Train this deck first</button>` : ''}
      <button class="btn ghost wide" data-home>Back</button>
    </div></div>`;
  if (won) { sfx('win'); setTimeout(() => { const b = $('#overlay .boss-final'); if (b) burstAt(b, 60, 1.8); }, 200); }
  const { deckId, diff } = T;
  const rewards = takeRewards();
  setTimeout(() => showRewards(rewards), 700);
  const od = T.onDone;
  $('#overlay [data-retry]').onclick = () => startBoss(deckId, diff, od);
  $('#overlay [data-train]')?.addEventListener('click', () => startSession({ deckId, size: 10, mode: 'mix', kind: 'short' }));
  $('#overlay [data-home]').onclick = () => closeOverlay();
}

export const sessionActive = () => !!T;

// ─────────────────────────────────────────────────────────────────
// CHAT (conversation practice, production only: no options)
// ─────────────────────────────────────────────────────────────────
export function startChat({ cid, unit, cards, partner, onDone }) {
  T = { chat: true, cid, unit, cards, partner, onDone, i: 0, xp: 0, answered: 0, correct: 0, studyMs: 0, lastActive: Date.now(), locked: false };
  document.body.classList.add('in-session');
  const root = $('#overlay');
  root.innerHTML = `<div class="sess chat">
    <header class="sess-top">
      <button class="icon-btn" data-quit aria-label="Leave chat">${icon('close')}</button>
      <div class="chat-title"><span class="chat-ava">${partner.avatar}</span><div><b>${esc(partner.name)}</b><small>online · ${esc(unit.title)}</small></div></div>
      <div class="sess-xp">${icon('bolt')}<b>0</b></div>
    </header>
    <div class="chat-log" aria-live="polite"></div>
    <div class="answers"></div>
  </div>`;
  root.hidden = false;
  bindSpeak(root);
  root.querySelector('[data-quit]').onclick = () => chatEnd(true);
  chatTurn();
}

function msgHTML(card, who) {
  const lang = card.lang ? ` lang="${card.lang.slice(0, 2)}"` : '';
  return `<div class="msg ${who}">${who === 'them' ? `<span class="ava">${T.partner.avatar}</span>` : ''}<div class="mb">
    <div class="mt"${lang}>${esc(card.front)} ${speakBtn(card)}</div>${card.reading ? `<small class="mr">${esc(card.reading)}</small>` : ''}
    ${who === 'them' ? `<button class="tr" data-tr="${esc(card.back)}">Translate</button>` : `<small class="mm">${esc(card.back)}</small>`}</div></div>`;
}

function chatTurn() {
  const log = $('#overlay .chat-log'), answers = $('#overlay .answers');
  const turns = T.unit.dialog;
  if (T.i >= turns.length) return chatEnd(false);
  const them = T.cards[turns[T.i][0]], me = T.cards[turns[T.i][1]];
  log.insertAdjacentHTML('beforeend', `<div class="typing"><i></i><i></i><i></i></div>`);
  log.scrollTop = log.scrollHeight;
  setTimeout(() => {
    log.querySelector('.typing')?.remove();
    log.insertAdjacentHTML('beforeend', msgHTML(them, 'them'));
    log.querySelectorAll('[data-tr]').forEach(b => b.onclick = () => { b.outerHTML = `<small class="mm">${esc(b.dataset.tr)}</small>`; });
    log.scrollTop = log.scrollHeight;
    speak(them.front, them.lang);
    sfx('tap');
    answers.innerHTML = `<div class="your-turn"><span class="muted">Your reply means</span><b>“${esc(me.back)}”</b><p>🗣️ Say it out loud in ${COURSES[T.cid]?.name || 'the language'}. No options, just your brain.</p></div>
      <button class="btn primary wide big" data-reveal>Reveal my line <kbd>space</kbd></button>`;
    answers.querySelector('[data-reveal]').onclick = () => {
      log.insertAdjacentHTML('beforeend', msgHTML(me, 'me'));
      log.scrollTop = log.scrollHeight;
      speak(me.front, me.lang);
      answers.innerHTML = `<p class="recall-hint">Did you have it?</p><div class="grades four">
        <button class="btn grade again" data-g="again"><span class="ge">😵</span>No<kbd>1</kbd></button>
        <button class="btn grade almost" data-g="almost"><span class="ge">😬</span>Kinda<kbd>2</kbd></button>
        <button class="btn grade good" data-g="good"><span class="ge">😎</span>Yes<kbd>3</kbd></button>
        <button class="btn grade easy" data-g="easy"><span class="ge">🚀</span>Easy<kbd>4</kbd></button></div>`;
      answers.querySelectorAll('[data-g]').forEach(b => b.onclick = () => {
        const g = b.dataset.g, ok = g !== 'again', now = Date.now();
        T.studyMs += Math.min(now - T.lastActive, 60000); T.lastActive = now;
        const info = grade(me.id, g, now);
        S.stats.totalReviews++; if (ok) S.stats.correct++;
        touchStudyDay(now);
        let xp = answerXP(me.id, ok, info, now); if (g === 'almost') xp = Math.ceil(xp / 2);
        xp += ok ? 5 : 0; // speaking bonus
        addXP(xp); T.xp += xp; T.answered++; if (ok) T.correct++;
        questEvent('answer'); if (ok) questEvent('correct');
        checkAll(); save();
        $('#overlay .sess-xp b').textContent = T.xp;
        if (ok) { sfx('correct'); burstAt(b, 14); if (xp) floatAt(b, `+${xp} XP`, 'xp'); } else sfx('wrong');
        log.lastElementChild.classList.add(ok ? 'sent' : 'retry');
        answers.innerHTML = '';
        T.i++; setTimeout(chatTurn, 650);
      });
    };
  }, motionOK() ? 700 : 50);
}

function chatEnd(early) {
  if (early && T.answered === 0) return closeOverlay();
  S.stats.studyMs += T.studyMs; S.stats.sessions++;
  questEvent('session');
  const done = !early && T.onDone ? T.onDone(true) : false;
  const bonus = sessionBonus(T.answered); addXP(bonus); T.xp += bonus;
  checkAll(); save();
  const lines = T.unit.dialog.flatMap(([a, b]) => [T.cards[a], T.cards[b]]);
  $('#overlay').innerHTML = `<div class="sess done chat-done">
    <div class="done-hero"><div class="mascot-l">${mascot('celebrating', 'bounce-in')}</div>
      <h1 class="done-title">${early ? 'Chat paused' : 'Conversation done!'}</h1>
      <p class="done-line">${early ? 'Come back and finish it anytime.' : `You just had a real ${esc(COURSES[T.cid]?.name || '')} conversation. Read it out loud once more, top to bottom.`}</p></div>
    ${early ? '' : `<div class="transcript">${lines.map((c, k) => `<div class="tl ${k % 2 ? 'me' : 'them'}"><span lang="${(c.lang || '').slice(0, 2)}">${esc(c.front)}</span><small>${esc(c.back)}</small></div>`).join('')}</div>`}
    <div class="done-stats"><div class="ds"><b>${T.correct}/${T.answered}</b><span>lines nailed</span></div><div class="ds xp"><b>+${T.xp}</b><span>XP</span></div></div>
    <div class="done-actions"><button class="btn primary wide big" data-home>Continue <kbd>↵</kbd></button></div></div>`;
  if (!early) { sfx('win'); setTimeout(() => { const h = $('#overlay .mascot-l'); if (h) burstAt(h, 30, 1.4); }, 200); }
  const rewards = takeRewards();
  setTimeout(() => showRewards(rewards), 650);
  $('#overlay [data-home]').onclick = () => closeOverlay();
}
