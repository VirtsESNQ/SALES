// State, spaced repetition, XP, quests, achievements, collectibles.
// Everything here is deterministic; no randomness affects learning outcomes.
import {
  SUBJECTS, STARTER_DECKS, SKINS, ACCESSORIES, BACKGROUNDS, FRAMES, TITLES,
  ACHIEVEMENTS, ACHIEVEMENT_XP, QUESTS, QUEST_XP,
} from './data.js';

const KEY = 'brainrot-academy-v1';
export const DAY = 864e5;
export const MIN = 6e4;

export let S = null;

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function dayKey(ts = Date.now()) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function startOfDay(ts = Date.now()) { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); }
export function daysBetween(aKey, bKey) {
  const [a, b] = [aKey, bKey].map(k => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d); });
  return Math.round((b - a) / DAY);
}

function fresh() {
  const prefersReduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    v: 1,
    user: {
      id: uid(), name: '', createdAt: Date.now(), xp: 0,
      streak: 0, longestStreak: 0, lastStudyDay: null, prevStudyDay: null,
      title: 'apprentice',
      look: { skin: 'bubblegum', acc: 'none', bg: 'void', frame: 'classic' },
      settings: { sound: true, music: false, haptics: true, reducedMotion: prefersReduced, brainrot: 'slightly', speedSeconds: 8, speedTimer: true, base: 'en', audio: true },
    },
    decks: [], cards: [], progress: {},
    stats: { totalReviews: 0, correct: 0, studyMs: 0, sessions: 0, bossWins: 0, bossHardWins: 0, bossPlayed: 0, recovered: 0, cardsCreated: 0, bestCombo: 0, speedSessions: 0, tinySessions: 0, days: {}, xpDays: {}, sessionBonusDays: {}, comeback: false },
    achievements: {}, collectibles: {}, bossWins: {}, // bossWins: subject -> {easy,normal,hard}
    quest: null, lastDeckId: null, onboarded: false, courses: {}, activeCourse: null, updatedAt: 0, syncedAt: 0,
    pendingRewards: [],
  };
}

export function load() {
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch { S = null; }
  if (!S || S.v !== 1) S = fresh();
  // forward-compatible defaults
  const f = fresh();
  for (const k of Object.keys(f)) if (S[k] === undefined) S[k] = f[k];
  for (const k of Object.keys(f.stats)) if (S.stats[k] === undefined) S.stats[k] = f.stats[k];
  for (const k of Object.keys(f.user.settings)) if (S.user.settings[k] === undefined) S.user.settings[k] = f.user.settings[k];
  for (const k of Object.keys(f.user.look)) if (S.user.look[k] === undefined) S.user.look[k] = f.user.look[k];
  save(true);
  return S;
}

let saveErrShown = false;
/** quiet = bookkeeping only (no "local change" timestamp, no cloud push). */
export function save(quiet = false) {
  if (!quiet) S.updatedAt = Date.now();
  try {
    localStorage.setItem(KEY, JSON.stringify(S)); saveErrShown = false;
    if (!quiet) window.dispatchEvent(new Event('ba:saved'));
    return true;
  }
  catch (e) {
    if (!saveErrShown) { saveErrShown = true; window.dispatchEvent(new CustomEvent('ba:storage-full')); }
    return false;
  }
}
export function replaceState(obj) {
  if (!obj || obj.v !== 1 || !Array.isArray(obj.decks) || !Array.isArray(obj.cards)) throw new Error('Not a Brainrot Academy backup');
  localStorage.setItem(KEY, JSON.stringify(obj)); load();
}
export function resetAll() { localStorage.removeItem(KEY); S = null; load(); }

export function seedStarter() {
  for (const d of STARTER_DECKS) {
    const deck = addDeck({ name: d.name, subject: d.subject, icon: d.icon, color: d.color, description: d.description, difficulty: d.difficulty }, true);
    for (const [front, back, funny] of d.cards) addCard({ deckId: deck.id, front, back, funny }, true);
  }
}

// ── Decks & cards ────────────────────────────────────────────────
export function addDeck(data, silent) {
  const deck = { id: uid(), name: data.name.trim(), description: data.description || '', subject: data.subject || 'other', color: data.color || '#9B5CFF', icon: data.icon || '🧠', cover: data.cover || '', difficulty: data.difficulty || '', createdAt: Date.now(), starter: !!silent };
  S.decks.push(deck);
  if (!silent) { save(); checkAll(); }
  return deck;
}
export function updateDeck(id, data) { Object.assign(getDeck(id), data); save(); }
export function deleteDeck(id) {
  const ids = new Set(S.cards.filter(c => c.deckId === id).map(c => c.id));
  S.cards = S.cards.filter(c => c.deckId !== id);
  for (const cid of ids) delete S.progress[cid];
  S.decks = S.decks.filter(d => d.id !== id);
  if (S.lastDeckId === id) S.lastDeckId = null;
  save();
}
export const getDeck = id => S.decks.find(d => d.id === id);
export const getCard = id => S.cards.find(c => c.id === id);
export const deckCards = id => S.cards.filter(c => c.deckId === id);

export function addCard(data, silent) {
  const card = { ...data, id: uid(), deckId: data.deckId, front: data.front.trim(), back: data.back.trim(), hint: data.hint || '', example: data.example || '', funny: data.funny || '', tags: data.tags || [], image: data.image || '', createdAt: Date.now() };
  S.cards.push(card);
  if (!silent) { S.stats.cardsCreated++; questEvent('create', 1); save(); checkAll(); }
  return card;
}
export function updateCard(id, data) { Object.assign(getCard(id), data); save(); }
export function deleteCard(id) { S.cards = S.cards.filter(c => c.id !== id); delete S.progress[id]; save(); }
export function duplicateCard(id) {
  const c = getCard(id); const copy = { ...c, id: uid(), createdAt: Date.now(), tags: [...(c.tags || [])] };
  S.cards.splice(S.cards.indexOf(c) + 1, 0, copy); save(); return copy;
}
export function moveCard(id, deckId) { getCard(id).deckId = deckId; save(); }

// ── Spaced repetition ────────────────────────────────────────────
// Transparent rules:
//   forgot  → interval resets, difficulty +0.15, back in ~10 minutes (and later in this session)
//   almost  → step stays, short interval, difficulty +0.05
//   knew it → step +1, interval grows along BASE_INTERVALS, difficulty −0.05
// Intervals are scaled by ease = 1.2 − 0.4·difficulty (0.8×…1.2×).
export const BASE_INTERVALS = [1, 3, 7, 14, 30]; // days
export const MASTERED_STEP = 3; // a card survived a ~7-day interval → mastered

export const getProg = id => S.progress[id];
function prog(id) {
  return S.progress[id] ||= { reviews: 0, correct: 0, incorrect: 0, difficulty: 0.3, step: 0, interval: 0, lastReviewed: 0, nextReview: 0, lapses: 0, recovering: false, xpDay: '', xpToday: 0 };
}
export function masteryOf(p) { return p ? Math.min(5, p.step) : 0; }
export function isMastered(p) { return !!p && p.step >= MASTERED_STEP; }
export function isDue(p, now = Date.now()) { return !!p && p.reviews > 0 && p.nextReview <= now; }
export function cardState(id, now = Date.now()) {
  const p = getProg(id);
  if (!p || p.reviews === 0) return 'new';
  if (isDue(p, now)) return 'due';
  if (isMastered(p)) return 'mastered';
  return 'learning';
}
function easeOf(p) { return 1.2 - 0.4 * p.difficulty; }
function intervalForStep(p) {
  if (p.step <= BASE_INTERVALS.length) return Math.max(1, Math.round(BASE_INTERVALS[p.step - 1] * easeOf(p)));
  return Math.max(1, Math.round(p.interval * (2.5 - p.difficulty)));
}

/** grade: 'easy' | 'good' | 'almost' (hard) | 'again'. Returns info used for XP and quests. */
export function grade(cardId, g, now = Date.now()) {
  const easy = g === 'easy'; if (easy) g = 'good';
  const p = prog(cardId);
  const prevLast = p.lastReviewed;
  const info = { isNew: p.reviews === 0, wasDue: isDue(p, now), wasTricky: p.lapses > 0, wasMastered: isMastered(p), recovered: false, masteredNow: false, hard: p.difficulty >= 0.5 || p.lapses >= 2, lastReviewed: p.lastReviewed };
  p.reviews++; p.lastReviewed = now;
  if (g === 'again') {
    p.incorrect++; p.lapses++;
    p.step = 0; p.interval = 0;
    p.difficulty = Math.min(1, p.difficulty + 0.15);
    p.nextReview = now + 10 * MIN;
    p.recovering = true;
  } else if (g === 'almost') {
    p.correct++;
    p.difficulty = Math.min(1, p.difficulty + 0.05);
    p.interval = p.step === 0 ? 1 : Math.max(1, Math.round(BASE_INTERVALS[Math.min(p.step, BASE_INTERVALS.length) - 1] * 0.5));
    p.nextReview = startOfDay(now) + p.interval * DAY;
  } else {
    p.correct++;
    // Seeing a card twice in one sitting only proves short-term memory: no promotion beyond step 1.
    const sameSitting = p.step >= 1 && now - prevLast < 20 * MIN;
    if (!sameSitting) p.step++;
    p.interval = intervalForStep(p);
    p.difficulty = Math.max(0, p.difficulty - 0.05);
    p.nextReview = startOfDay(now) + p.interval * DAY;
    if (p.recovering) { p.recovering = false; info.recovered = true; S.stats.recovered++; }
    if (easy) { p.interval = Math.round(p.interval * 1.5); p.nextReview = startOfDay(now) + p.interval * DAY; p.difficulty = Math.max(0, p.difficulty - 0.05); }
    if (!info.wasMastered && isMastered(p)) info.masteredNow = true;
  }
  return info;
}

/** Priority queue: overdue & struggled → recently learned → new → practice-ahead. */
export function buildQueue(cards, n, now = Date.now(), exclude = new Set()) {
  const due = [], fresh = [], ahead = [];
  for (const c of cards) {
    if (exclude.has(c.id)) continue;
    const p = getProg(c.id);
    if (!p || p.reviews === 0) fresh.push(c);
    else if (p.nextReview <= now) due.push(c);
    else ahead.push(c);
  }
  const score = c => { const p = getProg(c.id); return (now - p.nextReview) / DAY + p.difficulty * 3 + p.lapses * 0.5 + (p.step <= 1 ? 1 : 0); };
  due.sort((a, b) => score(b) - score(a));
  ahead.sort((a, b) => { const pa = getProg(a.id), pb = getProg(b.id); return (pa.nextReview - pb.nextReview) - (pb.difficulty - pa.difficulty) * DAY; });
  // Interleave: up to 2 due for every new card, so sessions don't feel like a wall of unknowns.
  const out = []; let di = 0, fi = 0;
  while (out.length < n && (di < due.length || fi < fresh.length)) {
    if (di < due.length) out.push(due[di++]);
    if (out.length < n && di < due.length) out.push(due[di++]);
    if (out.length < n && fi < fresh.length) out.push(fresh[fi++]);
  }
  for (const c of ahead) { if (out.length >= n) break; out.push(c); }
  return out;
}

export function dueCount(cards, now = Date.now()) {
  let due = 0, fresh = 0;
  for (const c of cards) { const p = getProg(c.id); if (!p || !p.reviews) fresh++; else if (p.nextReview <= now) due++; }
  return { due, fresh };
}

// ── XP & levels ──────────────────────────────────────────────────
export const xpToNext = lvl => 80 + lvl * 40; // L1→2: 120, L2→3: 160 …
export function levelInfo(xp = S.user.xp) {
  let lvl = 1, rem = xp;
  while (rem >= xpToNext(lvl)) { rem -= xpToNext(lvl); lvl++; }
  return { level: lvl, into: rem, need: xpToNext(lvl), pct: rem / xpToNext(lvl) };
}

/** Anti-exploit XP for one answer. Not due & recently seen or mastered → token XP; daily per-card cap. */
export function answerXP(cardId, correct, info, now = Date.now()) {
  if (!correct) return 0;
  let xp = info.hard ? 15 : 10;
  const notScheduled = !info.isNew && !info.wasDue;
  if (notScheduled && (info.wasMastered || now - info.lastReviewed < 60 * MIN)) xp = 2;
  else if (notScheduled) xp = 5;
  const p = getProg(cardId), today = dayKey(now);
  if (p.xpDay !== today) { p.xpDay = today; p.xpToday = 0; }
  xp = Math.max(0, Math.min(xp, 25 - p.xpToday));
  p.xpToday += xp;
  return xp;
}

export function addXP(amount) {
  if (amount <= 0) return [];
  const before = levelInfo().level;
  S.user.xp += amount;
  const k = dayKey(); S.stats.xpDays[k] = (S.stats.xpDays[k] || 0) + amount;
  const after = levelInfo().level;
  const ups = [];
  checkGoal();
  for (let l = before + 1; l <= after; l++) {
    ups.push(l);
    S.pendingRewards.push({ type: 'level', level: l, unlocks: unlocksForLevel(l) });
  }
  return ups;
}

export function sessionBonus(answered) {
  const k = dayKey(); const n = S.stats.sessionBonusDays[k] || 0;
  if (n >= 8 || answered === 0) return 0; // no farming tiny sessions all day
  S.stats.sessionBonusDays[k] = n + 1;
  return answered >= 3 ? 25 : 10;
}

// ── Cosmetic unlocks ─────────────────────────────────────────────
export const COSMETICS = { skin: SKINS, acc: ACCESSORIES, bg: BACKGROUNDS, frame: FRAMES, title: TITLES };
export function isUnlocked(item) {
  const u = item.unlock;
  if (u.level) return levelInfo().level >= u.level;
  if (u.boss === 'first') return S.stats.bossWins > 0;
  if (u.boss === 'hard') return S.stats.bossHardWins > 0;
  return false;
}
export function unlocksForLevel(l) {
  const out = [];
  const label = { skin: 'Brain skin', acc: 'Accessory', bg: 'Background', frame: 'Card frame', title: 'Title' };
  for (const [kind, list] of Object.entries(COSMETICS)) for (const it of list) if (it.unlock.level === l) out.push({ kind, id: it.id, name: it.name, label: label[kind] });
  return out;
}
export const currentTitle = () => (TITLES.find(t => t.id === S.user.title) || TITLES[0]).name;

// ── Daily goal + streak ──────────────────────────────────────────
// A day counts when you hit your daily XP goal (30 / 60 / 120). Streak freezes are earned
// (start with 1, +1 every 7 streak days, max 2) and get used automatically for missed days.
export const GOALS = [
  { xp: 30, name: 'Chill', desc: '≈ 1 minute' },
  { xp: 60, name: 'Regular', desc: '≈ 1 lesson' },
  { xp: 120, name: 'Locked in', desc: '≈ 2 lessons' },
];
export const MILESTONES = [3, 7, 14, 30, 50, 100, 200, 365];
const u = () => S.user;
export const dailyGoal = () => u().goal || 60;
export const todayXP = () => S.stats.xpDays[dayKey()] || 0;

export function touchStudyDay(now = Date.now()) {
  const today = dayKey(now);
  S.stats.days[today] = (S.stats.days[today] || 0) + 1;
  if (u().lastStudyDay && u().lastStudyDay !== today && daysBetween(u().lastStudyDay, today) >= 3) S.stats.comeback = true;
  u().lastStudyDay = today;
}

/** Run on app start: spends freezes on missed days, or ends the streak. */
export function settleStreak() {
  const U = u(); U.frozen ||= {}; if (U.freezes === undefined) U.freezes = 1;
  if (!U.lastGoalDay || !U.streak) return null;
  const today = dayKey();
  const missed = daysBetween(U.lastGoalDay, today) - 1;
  if (missed <= 0) return null;
  if (missed <= U.freezes) {
    for (let i = 1; i <= missed; i++) U.frozen[dayKey(Date.now() - i * DAY)] = true;
    U.freezes -= missed;
    U.lastGoalDay = dayKey(Date.now() - DAY);
    save(true);
    return { type: 'frozen', used: missed };
  }
  const lost = U.streak; U.streak = 0; save(true);
  return { type: 'lost', lost };
}

/** Called after XP is added: completes the day when the goal is reached. */
function checkGoal() {
  const U = u(), today = dayKey();
  if (U.lastGoalDay === today || todayXP() < dailyGoal()) return;
  const yesterday = dayKey(Date.now() - DAY);
  U.streak = U.lastGoalDay === yesterday ? (U.streak || 0) + 1 : 1;
  U.lastGoalDay = today;
  U.longestStreak = Math.max(U.longestStreak || 0, U.streak);
  let freeze = false;
  if (U.streak % 7 === 0 && (U.freezes || 0) < 2) { U.freezes = (U.freezes || 0) + 1; freeze = true; }
  S.pendingRewards.push({ type: 'goal', streak: U.streak, milestone: MILESTONES.includes(U.streak), freeze });
}
export const goalDoneToday = () => u().lastGoalDay === dayKey();
export function displayStreak() {
  const U = u(); if (!U.lastGoalDay) return 0;
  return daysBetween(U.lastGoalDay, dayKey()) <= 1 ? U.streak : 0;
}
export function daysAway() {
  if (!S.user.lastStudyDay) return 0;
  return daysBetween(S.user.lastStudyDay, dayKey());
}
/** Last 7 days for the week strip: 'goal' | 'frozen' | 'some' | 'none' | 'today' */
export function weekStrip() {
  const out = [];
  for (let i = 6; i >= 0; i--) {
    const t = Date.now() - i * DAY, k = dayKey(t);
    const goal = (S.stats.xpDays[k] || 0) >= dailyGoal() || u().lastGoalDay === k;
    out.push({ k, label: new Date(t).toLocaleDateString(undefined, { weekday: 'narrow' }), state: goal ? 'goal' : u().frozen?.[k] ? 'frozen' : S.stats.days[k] ? 'some' : 'none', today: i === 0 });
  }
  return out;
}

// ── Daily quest ──────────────────────────────────────────────────
function hash(str) { let h = 2166136261; for (const ch of str) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function questAvailable(q) {
  if (q.needs === 'tricky') return Object.values(S.progress).filter(p => p.lapses > 0).length >= 2;
  if (q.needs === 'boss') return S.decks.some(d => deckCards(d.id).length >= 4);
  return true;
}
export function ensureQuest() {
  const today = dayKey();
  if (S.quest && S.quest.date === today) return S.quest;
  return pickQuest(today, 0);
}
function pickQuest(today, skips) {
  const base = hash(today + S.user.id);
  for (let i = 0; i < QUESTS.length; i++) {
    const q = QUESTS[(base + skips + i) % QUESTS.length];
    if (questAvailable(q)) { S.quest = { date: today, id: q.id, progress: 0, done: false, skips }; save(); return S.quest; }
  }
}
export function skipQuest() {
  if (!S.quest || S.quest.done) return;
  pickQuest(S.quest.date, (S.quest.skips || 0) + 1);
}
export const questDef = () => S.quest && QUESTS.find(q => q.id === S.quest.id);
export function questEvent(event, amount = 1, absolute = false) {
  const q = S.quest; if (!q || q.done || q.date !== dayKey()) return;
  const def = questDef(); if (!def || def.event !== event) return;
  q.progress = absolute ? Math.max(q.progress, amount) : q.progress + amount;
  if (q.progress >= def.target) {
    q.progress = def.target; q.done = true;
    S.pendingRewards.push({ type: 'quest', name: def.name, xp: QUEST_XP });
    addXP(QUEST_XP);
  }
}

// ── Collectibles (deterministic unlock conditions) ───────────────
export function masteredCount(filterFn = () => true) {
  let n = 0; for (const c of S.cards) if (filterFn(c) && isMastered(getProg(c.id))) n++; return n;
}
const subjectOf = c => (getDeck(c.deckId) || {}).subject;

export function collectibleDefs() {
  const defs = [
    { id: 'g_first',  name: 'The First Neuron',   subject: 'general', rarity: 'common',    glyph: '🧠', flavor: 'Every galaxy brain starts with one tiny spark.', cond: 'Master 1 card',  test: () => masteredCount() >= 1 },
    { id: 'g_spark',  name: 'Synapse Spark',      subject: 'general', rarity: 'uncommon',  glyph: '⚡', flavor: 'Bzzt. Something just connected.', cond: 'Master 5 cards', test: () => masteredCount() >= 5 },
    { id: 'g_big',    name: 'Big Brain Energy',   subject: 'general', rarity: 'rare',      glyph: '💪', flavor: 'Lifting knowledge, not weights.', cond: 'Master 25 cards', test: () => masteredCount() >= 25 },
    { id: 'g_galaxy', name: 'Galaxy Brain',       subject: 'general', rarity: 'legendary', glyph: '🌌', flavor: 'Thinks in nebulae. Dreams in flashcards.', cond: 'Master 100 cards', test: () => masteredCount() >= 100 },
    { id: 'g_boss',   name: 'Slayer’s Badge',     subject: 'general', rarity: 'rare',      glyph: '⚔️', flavor: 'The first boss never saw it coming.', cond: 'Win any boss battle', test: () => S.stats.bossWins >= 1 },
    { id: 'g_back',   name: 'The Comeback Arc',   subject: 'general', rarity: 'uncommon',  glyph: '🔁', flavor: 'Took a break. Came back. Iconic.', cond: 'Return after 3+ days away', test: () => S.stats.comeback },
    { id: 'g_reborn', name: 'The Reinstalled File', subject: 'general', rarity: 'epic',    glyph: '💾', flavor: 'Deleted once. Restored forever.', cond: 'Recover 10 forgotten cards', test: () => S.stats.recovered >= 10 },
    { id: 'g_combo',  name: 'Combo Crown',        subject: 'general', rarity: 'epic',      glyph: '👑', flavor: 'Ten in a row. The crowd goes wild.', cond: 'Get 10 right in a row', test: () => S.stats.bestCombo >= 10 },
  ];
  const subjects = [...new Set(S.decks.map(d => d.subject))].filter(s => SUBJECTS[s]);
  for (const s of subjects) {
    const sub = SUBJECTS[s], f = c => subjectOf(c) === s;
    defs.push(
      { id: `s_${s}_1`, name: `${sub.name} Initiate`, subject: s, rarity: 'common',    glyph: sub.icon, flavor: `You’ve started speaking fluent ${sub.name.toLowerCase()}.`, cond: `Master 3 ${sub.name} cards`, test: () => masteredCount(f) >= 3 },
      { id: `s_${s}_2`, name: `${sub.name} Scholar`,  subject: s, rarity: 'rare',      glyph: sub.icon, flavor: 'People are starting to ask you questions.', cond: `Master 10 ${sub.name} cards`, test: () => masteredCount(f) >= 10 },
      { id: `s_${s}_3`, name: `${sub.name} Legend`,   subject: s, rarity: 'legendary', glyph: sub.icon, flavor: 'Textbooks cite you now.', cond: `Master 30 ${sub.name} cards`, test: () => masteredCount(f) >= 30 },
      { id: `b_${s}`,   name: `${sub.boss} Trophy`,   subject: s, rarity: 'epic',      glyph: '🏆', boss: s, flavor: sub.bossLine.replace(/\.$/, '') + '… it said, before losing.', cond: `Defeat ${sub.boss}`, test: () => !!S.bossWins[s] },
    );
  }
  for (const d of S.decks) {
    const cards = deckCards(d.id);
    defs.push({ id: `d_${d.id}`, name: `${d.name}: Cleared`, subject: d.subject, rarity: 'epic', glyph: d.icon, deck: d.id, flavor: 'Every card in this deck: mastered.', cond: `Master all cards in “${d.name}” (min. 5)`, test: () => cards.length >= 5 && cards.every(c => isMastered(getProg(c.id))) });
  }
  return defs;
}

// ── Achievements ─────────────────────────────────────────────────
const ACH_TESTS = {
  first_card: () => S.stats.totalReviews >= 1,
  brain_booted: () => S.stats.sessions >= 1,
  tiny_win: () => S.stats.tinySessions >= 1,
  deck_builder: () => S.decks.some(d => !d.starter),
  card_smith: () => S.stats.cardsCreated >= 10,
  goblin: () => S.stats.totalReviews >= 20,
  centurion: () => S.stats.totalReviews >= 100,
  first_master: () => masteredCount() >= 1,
  master10: () => masteredCount() >= 10,
  boss_slayer: () => S.stats.bossWins >= 1,
  hard_mode: () => S.stats.bossHardWins >= 1,
  collector: () => Object.keys(S.collectibles).length >= 10,
  comeback: () => S.stats.comeback,
  reinstalled: () => S.stats.recovered >= 10,
  streak3: () => S.user.longestStreak >= 3,
  streak7: () => S.user.longestStreak >= 7,
  speedrun: () => S.stats.speedSessions >= 1,
  combo10: () => S.stats.bestCombo >= 10,
  level5: () => levelInfo().level >= 5,
  level10: () => levelInfo().level >= 10,
};

/** Re-evaluates collectibles + achievements; queues rewards. Loops because rewards can chain. */
export function checkAll() {
  let any = false;
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    for (const d of collectibleDefs()) {
      if (!S.collectibles[d.id] && d.test()) { S.collectibles[d.id] = Date.now(); S.pendingRewards.push({ type: 'collectible', id: d.id }); changed = true; }
    }
    for (const a of ACHIEVEMENTS) {
      if (!S.achievements[a.id] && ACH_TESTS[a.id]()) { S.achievements[a.id] = Date.now(); S.pendingRewards.push({ type: 'achievement', id: a.id }); addXP(ACHIEVEMENT_XP); changed = true; }
    }
    if (!changed) break;
    any = true;
  }
  if (any) save();
}

export function takeRewards() { const r = S.pendingRewards.splice(0); save(); return r; }

export function favoriteSubject() {
  const counts = {};
  for (const c of S.cards) { const p = getProg(c.id); if (p) { const s = subjectOf(c); counts[s] = (counts[s] || 0) + p.reviews; } }
  const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  return best ? SUBJECTS[best[0]] : null;
}
