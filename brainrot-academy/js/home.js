// Home (daily goal + course path), course/node sheets, onboarding, account UI, reminders.
import {
  S, save, levelInfo, ensureQuest, questDef, skipQuest, dueCount, displayStreak, weekStrip, todayXP, dailyGoal,
  goalDoneToday, GOALS, daysAway, dayKey, getDeck, deckCards, seedStarter, currentTitle, getProg, isMastered,
} from './core.js';
import { QUEST_XP, SCENES, BRAINROT_LEVELS } from './data.js';
import { COURSES, pathNodes, nodeStatus, enroll, enrolledCourses, lessonCards, unitDeck, markDone, courseStats, applyBaseLanguage, UNIT_COLORS, loadPack, skipToUnit, CHAT_PARTNER, LEVEL_EMOJI, PACK_SOURCES } from './courses.js';
import { buildQueue } from './core.js';
import { brainSVG, bossSVG, icon } from './art.js';
import { esc, openSheet, toast, sfx, haptic, download, shuffle, speak, burstAt } from './fx.js';
import { mascot, xpBar } from './ui.js';
import { startSession, startBoss, startChat } from './session.js';
import { cloudConfigured, cloudUser, cloudStatus, signIn, signUp, signOut, push } from './cloud.js';

const refresh = () => window.dispatchEvent(new Event('ba:refresh'));

// ── Shared art ───────────────────────────────────────────────────
export function courseBadge(cid, size = 56) {
  const c = COURSES[cid];
  return `<div class="cbadge" style="width:${size}px;height:${size}px;--c1:${c.colors[0]};--c2:${c.colors[1]}"><span lang="${cid}">${c.glyph}</span></div>`;
}
export function sceneFor(cid, ui) { return SCENES[(({ ru: 0, zh: 9, gk: 12 })[cid] + ui) % SCENES.length]; }
export function sceneBg(sc, shade = [0.35, 0.82]) {
  return `background-image:linear-gradient(180deg,rgba(11,7,22,${shade[0]}),rgba(11,7,22,${shade[1]})),url(assets/bg/${sc.id}.jpg),linear-gradient(160deg,${sc.a},${sc.b});`;
}

// ── Home ─────────────────────────────────────────────────────────
function nudge() {
  const away = daysAway(), name = S.user.name ? `, ${esc(S.user.name)}` : '';
  const h = new Date().getHours(), streak = displayStreak();
  if (S.user.lastStudyDay && away >= 3) return { expr: 'sleeping', text: 'Welcome back. Your brain has been waiting for you. One minute and we’re rolling again.' };
  if (goalDoneToday()) return { expr: 'celebrating', text: pickDay(['Goal done. Streak safe. You can scroll in peace now.', 'Daily goal smashed. Anything extra is bonus aura.', 'Streak secured 🔒 The council is pleased.']) };
  if (streak && h >= 18) return { expr: 'confused', text: `Your 🔥 ${streak} day streak is waiting${name}. One minute saves it.` };
  if (streak) return { expr: 'excited', text: `Day ${streak + 1} loading${name}. ${dailyGoal() - todayXP()} XP to keep the flame alive.` };
  if (!S.user.lastStudyDay) return { expr: 'excited', text: `Hi${name}! Tiny lesson? It’s like 60 seconds.` };
  return { expr: 'happy', text: `Start a new streak today${name}. Day 1 is the only hard one.` };
}
const pickDay = arr => arr[new Date().getDate() % arr.length];

export function renderHome(el) {
  ensureQuest();
  const q = S.quest, qd = questDef();
  const streak = displayStreak(), goal = dailyGoal(), txp = Math.min(todayXP(), goal);
  const pct = txp / goal, done = goalDoneToday();
  const n = nudge();
  const due = dueCount(S.cards);
  const courses = enrolledCourses();
  if (!S.activeCourse || !courses.includes(S.activeCourse)) S.activeCourse = courses[0] || null;
  const cid = S.activeCourse;
  if (cid && PACK_SOURCES[cid] && !COURSES[cid].packLoaded) loadPack(cid);

  el.innerHTML = `
  <header class="topbar">
    ${cid ? `<button class="tb-course" data-courses aria-label="Switch course">${courseBadge(cid, 30)}<span>${COURSES[cid].name}</span>${icon('back', 'rot')}</button>` : `<button class="tb-course" data-courses>${icon('plus')}<span>Add course</span></button>`}
    <div class="tb-stats">
      <span class="tb-chip fire ${streak ? '' : 'off'}" title="Streak">${icon('flame')}<b>${streak}</b></span>
      <span class="tb-chip ice" title="Streak freezes (earned every 7 days)">🧊<b>${S.user.freezes ?? 1}</b></span>
      <span class="tb-chip lvl">LV <b>${levelInfo().level}</b></span>
    </div>
  </header>

  <section class="goal-card ${done ? 'done' : ''}">
    <div class="goal-ring" style="--p:${pct * 100}"><div>${done ? '🔥' : `<b>${txp}</b><small>/${goal}</small>`}</div></div>
    <div class="grow">
      <div class="eyebrow">${done ? 'Daily goal done' : 'Daily goal'}</div>
      <b class="goal-title">${done ? `Streak safe. ${streak} day${streak === 1 ? '' : 's'} 🔥` : `${goal - txp} XP to go today`}</b>
      <div class="week">${weekStrip().map(d => `<div class="wd ${d.state} ${d.today ? 'today' : ''}"><i>${d.state === 'goal' ? '🔥' : d.state === 'frozen' ? '🧊' : d.state === 'some' ? '·' : ''}</i><span>${d.label}</span></div>`).join('')}</div>
    </div>
  </section>

  <section class="nudge-row">
    <div class="nudge-brain">${mascot(n.expr, 'idle')}</div>
    <div class="bubble nudge-bubble">${n.text}</div>
  </section>

  ${S.cards.length ? `<button class="mega-btn" data-quick>
    <span class="mega-ico">${icon('play')}</span>
    <span class="mega-txt"><b>${due.due ? 'Review for 1 minute' : 'Study for 1 minute'}</b><small>${due.due ? `${due.due} card${due.due > 1 ? 's' : ''} about to be forgotten` : 'Quick mix of everything you know'}</small></span>
  </button>` : ''}

  ${qd ? `<section class="quest-mini ${q.done ? 'done' : ''}">
    <span class="qm-ico">${q.done ? '✅' : qd.icon}</span>
    <div class="grow"><b>${esc(qd.name)}</b><div class="bar thin"><i style="width:${q.progress / qd.target * 100}%"></i></div></div>
    <span class="reward-pill">+${QUEST_XP}</span>
    ${q.done ? '' : `<button class="icon-btn ghost sm" data-skip title="Swap quest" aria-label="Swap quest">${icon('skip')}</button>`}
  </section>` : ''}

  ${cid ? pathHTML(cid) : coursePickerHTML()}
  ${!cid && S.decks.length ? `<button class="card-panel row gap" data-decks>${icon('study')}<div class="grow left"><b>Your own decks</b><div class="muted small">${S.decks.length} deck${S.decks.length > 1 ? 's' : ''}</div></div>${icon('play')}</button>` : ''}
  `;

  el.querySelector('[data-quick]')?.addEventListener('click', () => startSession({ size: 5, kind: 'short', mode: S.user.settings.studyMode || 'mix' }));
  el.querySelector('[data-skip]')?.addEventListener('click', () => { skipQuest(); sfx('tap'); refresh(); });
  el.querySelector('[data-courses]').onclick = courseSwitcher;
  el.querySelector('[data-decks]')?.addEventListener('click', () => { location.hash = '#/study'; });
  el.querySelectorAll('[data-enroll]').forEach(b => b.onclick = () => { enroll(b.dataset.enroll); sfx('correct'); refresh(); });
  el.querySelectorAll('[data-node]').forEach(b => b.onclick = () => nodeSheet(cid, b.dataset.node));
  el.querySelectorAll('[data-guide]').forEach(b => b.onclick = () => guideSheet(cid, +b.dataset.guide));
  el.querySelector('[data-showall]')?.addEventListener('click', () => { showCleared = true; refresh(); });
  el.querySelector('[data-review]')?.addEventListener('click', () => reviewCourse(cid));
  el.querySelectorAll('[data-skipto]').forEach(b => b.onclick = () => skipSheet(cid, +b.dataset.skipto, b.dataset.lvl));
  // Scroll the current node into view (only on first paint of the session).
  const cur = el.querySelector('.node.current');
  if (cur && !renderHome.scrolled) { renderHome.scrolled = true; setTimeout(() => cur.scrollIntoView({ block: 'center', behavior: 'smooth' }), 350); }
}

function coursePickerHTML() {
  return `<div class="section-title">Pick a language</div>
  <div class="course-pick">${Object.values(COURSES).map(c => `<button class="course-card" data-enroll="${c.id}">
    ${courseBadge(c.id, 64)}<div class="grow left"><b>${c.name}</b> <span class="muted" lang="${c.id}">${c.native}</span><div class="muted small">${c.tagline} · ${c.units.length} units · ${c.units.length * 8} ${c.knowledge ? 'facts' : 'words'}</div></div>${icon('play')}</button>`).join('')}</div>`;
}

const PAT = [0, 52, 78, 52, 0];
const NODE_ICON = { l1: '⭐', l2: '⭐', c: '💬', p: '🔁', b: '👹' };
const NODE_LABEL = { l1: 'Lesson 1', l2: 'Lesson 2', c: 'Chat', p: 'Practice', b: 'Boss' };
let showCleared = false;
function pathHTML(cid) {
  const c = COURSES[cid], ns = nodeStatus(cid), st = courseStats(cid);
  const cur = ns.find(n => n.status === 'current');
  const curUi = cur ? cur.ui : c.units.length - 1;
  const from = showCleared ? 0 : Math.max(0, curUi - 1), to = Math.min(c.units.length - 1, curUi + 4);
  const dueN = dueCount(S.cards.filter(x => x.course === cid)).due;
  let html = `<div class="path-head"><div><div class="eyebrow">${c.name} course${c.packLoaded ? ' · goal B2/C1' : ''}</div><b>${st.learned}/${st.total} ${c.knowledge ? 'facts' : 'words'} · ${st.mastered} mastered</b></div><div class="bar thin"><i style="width:${st.nodesDone / st.nodesTotal * 100}%"></i></div></div>
  ${dueN ? `<button class="review-banner" data-review><span class="rb-ico">🔁</span><div class="grow left"><b>${dueN} ${c.knowledge ? 'facts' : 'words'} to review today</b><small>Old stuff first. That’s what makes it stick.</small></div>${icon('play')}</button>` : ''}
  <div class="path">`;
  if (from > 0) html += `<button class="path-more" data-showall>✓ ${from} unit${from > 1 ? 's' : ''} cleared · show</button>`;
  for (let ui = from; ui <= to; ui++) {
    const u = c.units[ui], prev = c.units[ui - 1];
    if (u.pack && (!prev || !prev.pack || prev.level !== u.level)) html += `<div class="level-banner">${LEVEL_EMOJI[u.level] || '📦'} Level ${u.level} starts here</div>`;
    const sc = sceneFor(cid, ui), nodes = ns.filter(n => n.ui === ui);
    const allDone = nodes.every(n => n.status === 'done'), locked = nodes.every(n => n.status === 'locked');
    html += `<section class="unit ${locked ? 'locked' : ''}" style="${sceneBg(sc)}--uc:${UNIT_COLORS[ui % UNIT_COLORS.length]}">
      <div class="unit-head"><div><span class="eyebrow">Unit ${ui + 1}${allDone ? ' · cleared ✓' : ''}</span><h3>${u.title} ${u.emoji}</h3></div>
        <button class="icon-btn guide" data-guide="${ui}" aria-label="Word list for unit ${ui + 1}">📖</button></div>
      <div class="nodes">${nodes.map((n, k) => {
        const x = PAT[k % PAT.length] * (ui % 2 ? -1 : 1);
        return `<div class="node-row" style="--x:${x}px">
          ${n.status === 'current' ? `<div class="start-tip">START</div><div class="node-brain" style="--side:${x > 0 ? -1 : 1}">${mascot('excited', 'idle')}</div>` : ''}
          <button class="node ${n.status} t-${n.type}" data-node="${n.id}" aria-label="${NODE_LABEL[n.type]}, ${n.status}">
            <span>${n.status === 'locked' ? icon('lock') : n.type === 'b' && n.status !== 'done' ? `<span class="nb">${bossSVG(c.knowledge ? 'other' : 'languages')}</span>` : n.status === 'done' ? (n.type === 'b' ? '🏆' : '✓') : NODE_ICON[n.type]}</span>
          </button></div>`;
      }).join('')}</div>
    </section>`;
  }
  // Summary of what's ahead, grouped by level, with placement skip.
  const ahead = {};
  for (let ui = to + 1; ui < c.units.length; ui++) { const u = c.units[ui], k = u.level || 'Core'; (ahead[k] ||= { first: ui, n: 0, w: 0 }); ahead[k].n++; ahead[k].w += u.words.length; }
  for (const [lvl, a] of Object.entries(ahead)) html += `<div class="level-gate"><div class="grow"><b>${LEVEL_EMOJI[lvl] || '🗺️'} ${lvl === 'Core' ? 'More core units' : `Level ${lvl}`}</b><small>${a.n} units · ${a.w} ${c.knowledge ? 'facts' : 'words'}</small></div>${a.first > curUi ? `<button class="btn small" data-skipto="${a.first}" data-lvl="${lvl}">Skip here</button>` : ''}</div>`;
  if (PACK_SOURCES[cid] && !c.packLoaded) html += `<div class="path-end">Loading levels A1 to C1…</div>`;
  else html += `<div class="path-end">${c.knowledge ? 'More knowledge units coming.' : 'That’s C1 territory. Absolute legend.'} Reviews keep everything fresh 🧠</div>`;
  return html + '</div>';
}

function courseSwitcher() {
  const enrolled = enrolledCourses();
  const { el, close } = openSheet(`<h2 class="sheet-title">Your courses</h2>
    <div class="course-pick">${Object.values(COURSES).map(c => { const on = enrolled.includes(c.id), st = courseStats(c.id); return `<button class="course-card ${S.activeCourse === c.id ? 'active' : ''}" data-c="${c.id}">
      ${courseBadge(c.id, 52)}<div class="grow left"><b>${c.name}</b> <span class="muted" lang="${c.id}">${c.native}</span><div class="muted small">${on ? `${st.learned} words · ${st.nodesDone}/${st.nodesTotal} steps` : 'Not started · tap to add'}</div></div>${on ? (S.activeCourse === c.id ? icon('check') : '') : icon('plus')}</button>`; }).join('')}</div>
    <button class="btn ghost wide mt" data-decks>${icon('study')} My own flashcard decks</button>`);
  el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { const id = b.dataset.c; if (!enrolledCourses().includes(id)) enroll(id); S.activeCourse = id; save(); renderHome.scrolled = false; close(); refresh(); });
  el.querySelector('[data-decks]').onclick = () => { close(); location.hash = '#/study'; };
}

function guideSheet(cid, ui) {
  const c = COURSES[cid], u = c.units[ui], base = S.user.settings.base || 'en';
  if (c.knowledge) {
    openSheet(`<h2 class="sheet-title">${u.emoji} ${u.title}</h2><div class="guide-list">${u.words.map(w => `<div class="gw fact"><span class="gw-e">${w[4]}</span><span class="gw-t">${esc(base === 'de' ? w[1] : w[0])}</span><b>${esc(base === 'de' ? w[3] : w[2])}</b></div>`).join('')}</div>`);
    return;
  }
  const { el } = openSheet(`<h2 class="sheet-title">${u.emoji} ${u.title}</h2><p class="muted small">Tap a word to hear it.</p>
    <div class="guide-list">${u.words.map(w => { const card = S.cards.find(x => x.wkey === `${cid}:${u.id}:${u.words.indexOf(w)}`); const m = card && isMastered(getProg(card.id)); return `<button class="gw" data-say="${esc(w[0])}"><span class="gw-e">${w[4]}</span><span class="gw-w" lang="${cid}">${esc(w[0])}</span><span class="gw-r muted">${esc(w[1])}</span><span class="gw-t">${esc(base === 'de' ? w[3] : w[2])}</span>${m ? '<span class="pill ok">⭐</span>' : card ? '<span class="pill learning">learning</span>' : ''}</button>`; }).join('')}</div>`);
  el.querySelectorAll('[data-say]').forEach(b => b.onclick = () => speak(b.dataset.say, c.lang, true));
}

function nodeSheet(cid, nodeId) {
  const n = nodeStatus(cid).find(x => x.id === nodeId); if (!n) return;
  const u = n.unit, base = S.user.settings.base || 'en';
  const title = { l1: 'Lesson 1', l2: 'Lesson 2', c: `Chat with ${(CHAT_PARTNER[cid] || {}).name || 'a friend'}`, p: 'Practice', b: 'Unit boss' }[n.type];
  const words = n.type === 'l1' ? u.words.slice(0, 4) : n.type === 'l2' ? u.words.slice(4, 8) : u.words;
  const kn = COURSES[cid].knowledge, W = kn ? 'facts' : 'words';
  const desc = { l1: `4 new ${W}. ${kn ? 'Read' : 'Look, listen'}, then a few quick taps.`, l2: `4 more ${W}, then a mixed round with the first 4.`, p: `Quick review of this unit. No options, recall it yourself.`, c: 'A real mini conversation. You read their message, then say your reply out loud. No options.', b: `Beat the boss with this unit’s ${W}. 7 hits wins.` }[n.type];
  const time = { l1: '≈ 90 sec', l2: '≈ 90 sec', c: '≈ 1 min', p: '≈ 1 min', b: '≈ 2 min' }[n.type];
  const { el, close } = openSheet(`<div class="node-sheet" style="--uc:${UNIT_COLORS[n.ui % UNIT_COLORS.length]}">
    <div class="eyebrow">Unit ${n.ui + 1} · ${u.title}</div>
    <h2 class="sheet-title">${title} ${n.status === 'done' ? '✓' : ''}</h2>
    <p class="muted">${desc} <b>${time}</b></p>
    ${n.type === 'b' ? `<div class="boss-mini">${bossSVG('languages')}</div>` : `<div class="word-chips">${kn ? `<span>${u.emoji} ${u.title}</span>` : words.map(w => `<span lang="${cid}">${w[4]} ${esc(w[0])}${n.type.startsWith('l') ? '' : ` · ${esc(base === 'de' ? w[3] : w[2])}`}</span>`).join('')}</div>`}
    ${n.status === 'locked' ? `<button class="btn wide big mt" disabled>${icon('lock')} Finish the step before first</button>`
      : `<button class="btn primary wide big mt" data-go>${n.status === 'done' ? 'Replay' : n.type === 'b' ? '⚔️ Fight' : 'Start'} <span class="muted-in">+XP</span></button>`}
  </div>`);
  el.querySelector('[data-go]')?.addEventListener('click', () => {
    close();
    const due = dueCount(S.cards.filter(x => x.course === cid)).due;
    if ((n.type === 'l1' || n.type === 'l2') && n.status !== 'done' && due >= 10) reviewGate(cid, n, due);
    else startNode(cid, n);
  });
}

export function startNode(cid, n) {
  const u = n.unit;
  const finishNode = () => {
    if (markDone(cid, n.id)) {
      const ns = nodeStatus(cid).filter(x => x.ui === n.ui);
      if (ns.every(x => x.status === 'done')) setTimeout(() => toast(`<span class="t-ico">🏛️</span><span><b>Unit ${n.ui + 1} cleared!</b> Next theme unlocked.</span>`, 'gold'), 900);
    }
    return true;
  };
  if (n.type === 'l1' || n.type === 'l2') {
    const cards = lessonCards(cid, u, n.type === 'l1' ? 0 : 1); save();
    const [a, b, c, d] = cards;
    // Warm-up: up to 3 due cards from earlier units first, because repeating old stuff daily is the whole point.
    const fresh = new Set(cards.map(x => x.id));
    const warm = buildQueue(S.cards.filter(x => x.course === cid && !fresh.has(x.id) && getProg(x.id)?.reviews), 3).filter(x => getProg(x.id).nextReview <= Date.now());
    const items = [...warm, { intro: a }, { intro: b }, a, b, ...(c ? [{ intro: c }] : []), ...(d ? [{ intro: d }] : []), ...[c, d].filter(Boolean), ...shuffle(cards)];
    startSession({ items, kind: 'lesson', mode: 'mix', onDone: r => (!r.early ? finishNode() : false) });
  } else if (n.type === 'c') {
    lessonCards(cid, u, 0); lessonCards(cid, u, 1); save();
    const cards = u.words.map((w, i) => S.cards.find(x => x.wkey === `${cid}:${u.id}:${i}`));
    startChat({ cid, unit: u, cards, partner: CHAT_PARTNER[cid] || { name: 'Friend', avatar: '🙂' }, onDone: () => finishNode() });
  } else if (n.type === 'p') {
    unitDeck(cid, u);
    const cards = S.cards.filter(c => c.course === cid && c.wkey.split(':')[1] === u.id);
    const items = shuffle(cards).slice(0, 8);
    startSession({ items, kind: 'practice', mode: 'mix', onDone: r => (r.answered >= 5 ? finishNode() : false) });
  } else {
    const d = unitDeck(cid, u);
    startBoss(d.id, 'normal', won => { if (won) finishNode(); });
  }
}

function reviewCourse(cid) {
  const cards = S.cards.filter(x => x.course === cid);
  const q = buildQueue(cards, 10).filter(x => (getProg(x.id)?.nextReview || 0) <= Date.now() && getProg(x.id)?.reviews);
  if (!q.length) { toast('Nothing due right now. Your brain is up to date ✨'); return; }
  startSession({ items: q, kind: 'review', mode: 'mix' });
}
function reviewGate(cid, n, due) {
  const { el, close } = openSheet(`<div class="center"><div class="mascot-l">${mascot('confused', 'wobble')}</div>
    <h2 class="sheet-title">${due} reviews are waiting</h2>
    <p class="muted">Anki rule: old stuff before new stuff. Otherwise you learn 10 words and forget 20. Two minutes of reviews first?</p>
    <button class="btn primary wide big mt" data-r>🔁 Review first</button>
    <button class="btn ghost wide mt-s" data-n>Learn new anyway</button></div>`, { cls: 'sheet-center' });
  el.querySelector('[data-r]').onclick = () => { close(); reviewCourse(cid); };
  el.querySelector('[data-n]').onclick = () => { close(); startNode(cid, n); };
}
function skipSheet(cid, ui, lvl) {
  const { el, close } = openSheet(`<h2 class="sheet-title">Skip to ${lvl === 'Core' ? 'here' : `level ${lvl}`}?</h2>
    <p class="muted">Everything before gets marked as done. Skipped words are <b>not</b> added to your reviews, so only skip what you really know. You can still open skipped units later and play them.</p>
    <div class="row gap mt"><button class="btn ghost grow" data-close>Cancel</button><button class="btn primary grow" data-ok>Skip</button></div>`);
  el.querySelector('[data-ok]').onclick = () => { skipToUnit(cid, ui); close(); showCleared = false; renderHome.scrolled = false; refresh(); toast(`Jumped to ${lvl === 'Core' ? 'the next part' : lvl} 🚀`); };
}

/** Next thing to do on the active path (used by onboarding). */
export function currentNode(cid) { return nodeStatus(cid).find(n => n.status === 'current'); }

// ── Daily reminder (.ics, works with every calendar app) ─────────
export function reminderICS(time = '19:00') {
  const [h, m] = time.split(':');
  const d = new Date(); const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const url = location.origin + location.pathname;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Brainrot Academy//Reminder//EN', 'BEGIN:VEVENT',
    `UID:brainrot-${Date.now()}@brainrot.academy`, `DTSTAMP:${ymd}T000000Z`, `DTSTART:${ymd}T${h}${m}00`, 'DURATION:PT5M', 'RRULE:FREQ=DAILY',
    'SUMMARY:🔥 Brainrot Academy: 1 minute keeps the streak alive', `DESCRIPTION:Open ${url} and do one tiny lesson.`, `URL:${url}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Streak time 🔥', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'];
  download('brainrot-daily-reminder.ics', lines.join('\r\n'), 'text/calendar');
  toast('Open the file to add a daily reminder to your calendar 📅');
}

// ── Account UI ───────────────────────────────────────────────────
export function askConflict(remote) {
  return new Promise(res => {
    let done = false;
    const lv = x => { let l = 1, r = x.user.xp; while (r >= 80 + l * 40) { r -= 80 + l * 40; l++; } return l; };
    const { el, close } = openSheet(`<h2 class="sheet-title">Which progress do you want?</h2>
      <p class="muted">This device and your account both have progress. Pick one, the other gets replaced.</p>
      <div class="conflict">
        <button data-pick="cloud"><b>☁️ Account</b><span>Level ${lv(remote)} · ${remote.stats.totalReviews} reviews</span></button>
        <button data-pick="device"><b>📱 This device</b><span>Level ${lv(S)} · ${S.stats.totalReviews} reviews</span></button>
      </div>`, { dismissable: false });
    el.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { done = true; close(); res(b.dataset.pick); });
  });
}

export function accountHTML() {
  if (!cloudConfigured()) return `<p class="muted small">Progress is saved on this device. Accounts aren’t reachable right now (offline, or the site was deployed without its server function). Export backup keeps you safe meanwhile.</p>`;
  const u = cloudUser();
  if (u) {
    const st = cloudStatus();
    return `<div class="acct-on"><div class="acct-ava">${(u.email || '?')[0].toUpperCase()}</div><div class="grow"><b>${esc(u.email)}</b><div class="muted small">${st === 'synced' ? '☁️ Synced' : st === 'syncing' ? '⏳ Syncing…' : st === 'offline' ? '📴 Offline, will sync later' : '☁️ Connected'}</div></div></div>
      <div class="row gap mt-s"><button class="btn small grow" data-sync>Sync now</button><button class="btn small ghost grow" data-logout>Log out</button></div>`;
  }
  return `<form class="acct-form" novalidate>
    <p class="muted small">Make an account so your streak and words are saved forever and sync between phone and laptop.</p>
    <input type="email" name="email" placeholder="Email" autocomplete="email" required>
    <input type="password" name="pw" placeholder="Password (6+ characters)" autocomplete="current-password" minlength="6" required>
    <div class="row gap"><button class="btn primary grow" data-mode="up" type="submit">Create account</button><button class="btn grow" type="button" data-mode="in">Log in</button></div>
    <p class="acct-msg small" aria-live="polite"></p>
  </form>`;
}
export function bindAccount(root, after = refresh) {
  root.querySelector('[data-sync]')?.addEventListener('click', async () => { await push(); toast('Synced ☁️'); after(); });
  root.querySelector('[data-logout]')?.addEventListener('click', async () => { await signOut(); toast('Logged out. Progress stays on this device.'); after(); });
  const f = root.querySelector('.acct-form'); if (!f) return;
  const msg = f.querySelector('.acct-msg');
  const go = async mode => {
    const email = f.email.value.trim(), pw = f.pw.value;
    if (!email || pw.length < 6) { msg.textContent = 'Enter an email and a password with 6+ characters.'; return; }
    msg.textContent = mode === 'up' ? 'Creating account…' : 'Logging in…';
    try {
      if (mode === 'up') { const r = await signUp(email, pw); msg.textContent = r.needsConfirm ? 'Check your inbox to confirm, then log in here.' : ''; if (!r.needsConfirm) { toast('Account created ☁️ Progress is saved.'); after(); } }
      else { await signIn(email, pw, askConflict); toast('Logged in ☁️'); after(); }
    } catch (e) { msg.textContent = (e && e.message) || 'That didn’t work. Check your connection.'; }
  };
  f.onsubmit = e => { e.preventDefault(); go('up'); };
  f.querySelector('[data-mode=in]').onclick = () => go('in');
}

// ── Onboarding ───────────────────────────────────────────────────
export function onboarding() {
  if (S.onboarded) return;
  const st = { step: 0, name: '', pick: null, base: 'en', goal: 60, vibe: S.user.settings.brainrot };
  const { el, close } = openSheet('<div class="onb"></div>', { cls: 'sheet-center onb-wrap', dismissable: false });
  const box = el.querySelector('.onb');
  const steps = ['hello', 'what', 'base', 'goal', 'vibe', 'account', 'go'];
  const skip = s => (s === 'base' && (st.pick === 'own')) || (s === 'account' && !cloudConfigured());
  const next = () => { do { st.step++; } while (skip(steps[st.step])); draw(); };
  const dots = () => `<div class="onb-dots">${steps.filter(s => !skip(s)).map(s => `<i class="${s === steps[st.step] ? 'on' : ''}"></i>`).join('')}</div>`;
  const draw = () => {
    const s = steps[st.step];
    if (s === 'hello') box.innerHTML = `${dots()}<div class="mascot-xl">${mascot('excited', 'bounce-in')}</div>
      <h1 class="onb-title">Brainrot Academy</h1><p class="onb-sub">Flashcards that feel like a game. Made for brains that TikTok already cooked.</p>
      <ul class="onb-points"><li>⏱️ Lessons take about 90 seconds</li><li>🧠 Anki-style reviews so words actually stick</li><li>🔥 One tiny session a day. That’s the whole trick.</li></ul>
      <input class="name-input" placeholder="What should I call you?" maxlength="24" aria-label="Your name" autofocus>
      <button class="btn primary wide big mt" data-n>Let’s go</button>`;
    if (s === 'what') box.innerHTML = `${dots()}<h2 class="onb-title s">What do you want to learn?</h2><p class="onb-sub">You can add more later.</p>
      <div class="course-pick">${Object.values(COURSES).map(c => `<button class="course-card" data-p="${c.id}">${courseBadge(c.id, 56)}<div class="grow left"><b>${c.name}</b> <span class="muted" lang="${c.id}">${c.native}</span><div class="muted small">${c.tagline}</div></div></button>`).join('')}
      <button class="course-card" data-p="own"><div class="cbadge own" style="width:56px;height:56px"><span>🃏</span></div><div class="grow left"><b>My own flashcards</b><div class="muted small">Any subject. Import from CSV or type them in.</div></div></button></div>`;
    if (s === 'base') box.innerHTML = `${dots()}<h2 class="onb-title s">Your language</h2><p class="onb-sub">For translations and questions.</p>
      <div class="seg col">${[['en', '🇬🇧 English'], ['de', '🇩🇪 Deutsch']].map(([k, n]) => `<button class="${st.base === k ? 'on' : ''}" data-b="${k}"><b>${n}</b></button>`).join('')}</div>
      <button class="btn primary wide big mt" data-n>Next</button>`;
    if (s === 'goal') box.innerHTML = `${dots()}<div class="mascot-l">${mascot('happy', 'bounce-in')}</div><h2 class="onb-title s">Your daily goal</h2>
      <p class="onb-sub">Hit it every day to grow your 🔥 streak. Small is fine. Daily is what matters.</p>
      <div class="seg col">${GOALS.map(g => `<button class="${st.goal === g.xp ? 'on' : ''}" data-g="${g.xp}"><b>${g.name} · ${g.xp} XP</b><small>${g.desc} a day</small></button>`).join('')}</div>
      <button class="btn primary wide big mt" data-n>Next</button>`;
    if (s === 'vibe') box.innerHTML = `${dots()}<div class="mascot-l">${mascot('confused', 'wobble')}</div>
      <h2 class="onb-title s">How cooked do you want it?</h2><p class="onb-sub">Changes the jokes and effects, never the learning.</p>
      <div class="seg col">${BRAINROT_LEVELS.map(b => `<button class="${st.vibe === b.id ? 'on' : ''}" data-v="${b.id}"><b>${b.name}</b><small>${b.desc}</small></button>`).join('')}</div>
      <button class="btn primary wide big mt" data-n>Next</button>`;
    if (s === 'account') box.innerHTML = `${dots()}<h2 class="onb-title s">Never lose your streak</h2>${accountHTML()}<button class="btn ghost wide mt-s" data-n>Maybe later</button>`;
    if (s === 'go') box.innerHTML = `${dots()}<div class="mascot-l">${mascot('celebrating', 'bounce-in')}</div>
      <h2 class="onb-title s">You’re in${st.name ? ', ' + esc(st.name) : ''}!</h2>
      <p class="onb-sub">${st.pick === 'own' ? 'Two starter decks are loaded so you can play right now.' : `First lesson: 4 ${COURSES[st.pick].knowledge ? 'facts to reboot your brain' : COURSES[st.pick].name + ' words'}. About 90 seconds. Let’s light day 1 🔥`}</p>
      <button class="btn primary wide big mt" data-play>${icon('play')} ${st.pick === 'own' ? 'Play 30 seconds' : 'Start lesson 1'}</button>
      <button class="btn ghost wide mt-s" data-later>Look around first</button>`;
    box.querySelector('.name-input')?.addEventListener('input', e => st.name = e.target.value.trim());
    box.querySelector('.name-input')?.addEventListener('keydown', e => { if (e.key === 'Enter') box.querySelector('[data-n]').click(); });
    const sel = (attr, key, cast = x => x) => box.querySelectorAll(`[data-${attr}]`).forEach(b => b.onclick = () => { st[key] = cast(b.dataset[attr]); box.querySelectorAll(`[data-${attr}]`).forEach(x => x.classList.toggle('on', x === b)); sfx('tap'); });
    sel('b', 'base'); sel('g', 'goal', Number); sel('v', 'vibe');
    box.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { st.pick = b.dataset.p; sfx('tap'); next(); });
    box.querySelector('[data-n]')?.addEventListener('click', () => { sfx('tap'); next(); });
    if (s === 'account') bindAccount(box, () => {
      if (S.onboarded) { close(); refresh(); toast(`Welcome back${S.user.name ? ', ' + esc(S.user.name) : ''}! Progress restored ☁️`); return; }
      next();
    });
    box.querySelector('[data-play]')?.addEventListener('click', () => done(true));
    box.querySelector('[data-later]')?.addEventListener('click', () => done(false));
  };
  const done = play => {
    Object.assign(S.user, { name: st.name, goal: st.goal });
    Object.assign(S.user.settings, { brainrot: st.vibe, base: st.base });
    if (st.pick === 'own') { if (!S.decks.some(d => d.starter)) seedStarter(); }
    else enroll(st.pick);
    S.onboarded = true; save(); applyBaseLanguage();
    close(); refresh();
    if (play) setTimeout(() => {
      if (st.pick === 'own') startSession({ size: 3, kind: 'tiny', mode: 'mix' });
      else startNode(st.pick, currentNode(st.pick));
    }, 200);
  };
  draw();
}
