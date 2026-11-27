// Sound (synthesized with WebAudio, no audio files), haptics, particles, toasts, modals.
import { S } from './core.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const motionOK = () => !S.user.settings.reducedMotion;

// ── Audio ────────────────────────────────────────────────────────
let ctx = null;
function ac() {
  if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ctx = new C(); }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, t0, dur, { type = 'sine', vol = 0.12, slide = 0 } = {}) {
  const a = ac(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, a.currentTime + t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, a.currentTime + t0 + dur);
  g.gain.setValueAtTime(0.0001, a.currentTime + t0);
  g.gain.exponentialRampToValueAtTime(vol, a.currentTime + t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t0 + dur);
  o.connect(g).connect(a.destination); o.start(a.currentTime + t0); o.stop(a.currentTime + t0 + dur + 0.05);
}
const SFX = {
  tap:     () => tone(520, 0, 0.06, { type: 'triangle', vol: 0.05 }),
  correct: () => { tone(660, 0, 0.12, { type: 'triangle' }); tone(990, 0.08, 0.18, { type: 'triangle' }); },
  wrong:   () => tone(220, 0, 0.22, { type: 'sine', vol: 0.08, slide: 0.8 }),
  flip:    () => tone(400, 0, 0.08, { type: 'triangle', vol: 0.05, slide: 1.6 }),
  xp:      () => tone(1200, 0, 0.07, { type: 'square', vol: 0.03 }),
  level:   () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.25, { type: 'triangle', vol: 0.1 })),
  reveal:  () => [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.07, 0.3, { type: 'triangle', vol: 0.08 })),
  hit:     () => { tone(160, 0, 0.12, { type: 'square', vol: 0.06, slide: 0.5 }); tone(880, 0, 0.08, { type: 'triangle', vol: 0.06 }); },
  hurt:    () => tone(110, 0, 0.3, { type: 'sawtooth', vol: 0.05, slide: 0.6 }),
  win:     () => [523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.3, { type: 'triangle', vol: 0.1 })),
  tick:    () => tone(900, 0, 0.03, { type: 'square', vol: 0.02 }),
};
export function sfx(name) { if (S.user.settings.sound) try { SFX[name]?.(); } catch {} }

// Gentle generative lo-fi loop. Off by default.
let musicTimer = null;
export function setMusic(on) {
  clearInterval(musicTimer); musicTimer = null;
  if (!on) return;
  const chords = [[261.6, 329.6, 392], [220, 261.6, 329.6], [174.6, 220, 261.6], [196, 246.9, 293.7]];
  let i = 0;
  const play = () => { const ch = chords[i++ % chords.length]; ch.forEach((f, k) => tone(f / 2, k * 0.25, 1.6, { type: 'sine', vol: 0.025 })); tone(ch[2] * 2, 1.0, 0.4, { type: 'triangle', vol: 0.012 }); };
  play(); musicTimer = setInterval(play, 2000);
}

export function haptic(pattern = 12) { if (S.user.settings.haptics && navigator.vibrate) try { navigator.vibrate(pattern); } catch {} }

// ── Particles & floating text ────────────────────────────────────
const COLORS = ['#9B5CFF', '#7CFF4F', '#3DA9FF', '#FFC93C', '#FF5FA2'];
export function burst(x, y, n = 18, spread = 1) {
  if (!motionOK()) return;
  const layer = $('#fx');
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    const ang = Math.random() * Math.PI * 2, dist = (40 + Math.random() * 90) * spread;
    p.className = 'pt' + (Math.random() < 0.3 ? ' sq' : '');
    p.style.cssText = `left:${x}px;top:${y}px;background:${COLORS[i % COLORS.length]};--dx:${Math.cos(ang) * dist}px;--dy:${Math.sin(ang) * dist - 30}px;--r:${Math.random() * 540}deg`;
    layer.appendChild(p); setTimeout(() => p.remove(), 900);
  }
}
export function burstAt(el, n, spread) { const r = el.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height / 2, n, spread); }
export function floatText(text, x, y, cls = '') {
  const el = document.createElement('div'); el.className = 'floaty ' + cls; el.textContent = text;
  el.style.left = x + 'px'; el.style.top = y + 'px'; $('#fx').appendChild(el); setTimeout(() => el.remove(), 1200);
}
export function floatAt(el, text, cls) { const r = el.getBoundingClientRect(); floatText(text, r.left + r.width / 2, r.top, cls); }
export function shake(el) { if (!el || !motionOK()) return; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }

// ── Toast ────────────────────────────────────────────────────────
export function toast(msg, kind = '') {
  const t = document.createElement('div'); t.className = 'toast ' + kind; t.innerHTML = msg; t.setAttribute('role', 'status');
  $('#toasts').appendChild(t); setTimeout(() => t.classList.add('out'), 2600); setTimeout(() => t.remove(), 3000);
}

// ── Modal / bottom sheet ─────────────────────────────────────────
const stack = [];
export function openSheet(html, { cls = '', onClose, dismissable = true } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap ' + cls;
  wrap.innerHTML = `<div class="sheet-bg"></div><div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  document.body.appendChild(wrap);
  const close = () => { if (!wrap.isConnected) return; wrap.classList.add('closing'); setTimeout(() => wrap.remove(), 200); stack.splice(stack.indexOf(entry), 1); onClose?.(); };
  const entry = { wrap, close, dismissable };
  stack.push(entry);
  if (dismissable) wrap.querySelector('.sheet-bg').onclick = close;
  wrap.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); });
  requestAnimationFrame(() => { const f = wrap.querySelector('[autofocus]'); if (f) f.focus(); });
  return { el: wrap.querySelector('.sheet'), close };
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && stack.length && stack.at(-1).dismissable) stack.at(-1).close(); });
export const sheetOpen = () => stack.length > 0;

export function confirmSheet(title, body, okLabel = 'Delete', danger = true) {
  return new Promise(res => {
    let answered = false;
    const { el, close } = openSheet(`<h2 class="sheet-title">${title}</h2><p class="muted">${body}</p>
      <div class="row gap mt"><button class="btn ghost grow" data-close>Cancel</button><button class="btn ${danger ? 'danger' : 'primary'} grow" data-ok>${okLabel}</button></div>`, { onClose: () => { if (!answered) res(false); } });
    el.querySelector('[data-ok]').onclick = () => { answered = true; res(true); close(); };
  });
}

// Resize an image File → dataURL (keeps localStorage small).
export function readImage(file, max = 640) {
  return new Promise((res, rej) => {
    if (!file || !file.type.startsWith('image/')) return rej(new Error('Not an image'));
    const fr = new FileReader();
    fr.onload = () => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        res(c.toDataURL('image/jpeg', 0.72));
      };
      img.onerror = rej; img.src = fr.result;
    };
    fr.onerror = rej; fr.readAsDataURL(file);
  });
}

export function download(name, text, type = 'text/plain') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

// Non-repeating pick from a list (avoids showing the same message twice in a row-ish).
const recent = {};
export function pickFresh(key, list) {
  const r = recent[key] ||= [];
  const pool = list.map((_, i) => i).filter(i => !r.includes(i));
  const i = pool[Math.floor(Math.random() * pool.length)] ?? 0;
  r.push(i); if (r.length > Math.min(4, list.length - 1)) r.shift();
  return list[i];
}
export const shuffle = arr => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// ── Pronunciation (browser text-to-speech, deterministic, no AI service) ──
let voices = [];
const loadVoices = () => { try { voices = speechSynthesis.getVoices(); } catch {} };
if (typeof speechSynthesis !== 'undefined') { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
export function speak(text, lang, force = false) {
  if (typeof speechSynthesis === 'undefined' || !lang) return;
  if (!force && !S.user.settings.audio) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang; u.rate = 0.85;
    const L = lang.toLowerCase();
    const v = voices.find(v => v.lang.replace('_', '-').toLowerCase() === L) || voices.find(v => v.lang.toLowerCase().startsWith(L.slice(0, 2)));
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  } catch {}
}
