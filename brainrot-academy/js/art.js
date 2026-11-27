// Hand-built SVG art. Every asset is drawn in code with no image generation.
import { SKINS, SUBJECTS } from './data.js';

let gid = 0;
const INK = '#1A1033';

const BRAIN_PATH = 'M52 130 C28 126 20 98 38 85 C30 62 52 44 74 50 C82 33 109 29 121 44 C139 33 164 44 163 65 C183 71 186 100 171 112 C179 133 160 150 140 144 C130 160 104 162 96 150 C80 162 55 154 52 130 Z';

function eyes(expr) {
  const L = 82, R = 118, Y = 104;
  const pupil = (x, rx = 6.5, ry = 8.5) => `<ellipse cx="${x}" cy="${Y}" rx="${rx}" ry="${ry}" fill="${INK}"/><circle cx="${x + 2.2}" cy="${Y - 3.2}" r="2.6" fill="#fff"/>`;
  switch (expr) {
    case 'sleeping': return `<path d="M${L - 7} ${Y} Q${L} ${Y + 6} ${L + 7} ${Y}" class="ln"/><path d="M${R - 7} ${Y} Q${R} ${Y + 6} ${R + 7} ${Y}" class="ln"/>`;
    case 'celebrating': return `<path d="M${L - 7} ${Y + 3} Q${L} ${Y - 8} ${L + 7} ${Y + 3}" class="ln"/><path d="M${R - 7} ${Y + 3} Q${R} ${Y - 8} ${R + 7} ${Y + 3}" class="ln"/>`;
    case 'excited': return [L, R].map(x => `<ellipse cx="${x}" cy="${Y}" rx="8" ry="10" fill="${INK}"/><path d="M${x} ${Y - 6} l1.8 4 4 .6-3 2.8.8 4-3.6-2-3.6 2 .8-4-3-2.8 4-.6z" fill="#FFE066"/>`).join('');
    case 'confused': return `${pupil(L, 5, 6.5)}${pupil(R, 7.5, 9.5)}<path d="M${L - 8} ${Y - 14} l14 -3" class="ln"/><path d="M${R - 8} ${Y - 18} q8 -6 15 1" class="ln"/>`;
    case 'neutral': return `<circle cx="${L}" cy="${Y}" r="5" fill="${INK}"/><circle cx="${R}" cy="${Y}" r="5" fill="${INK}"/>`;
    default: return pupil(L) + pupil(R);
  }
}
function mouth(expr) {
  switch (expr) {
    case 'sleeping': return `<ellipse cx="100" cy="128" rx="4" ry="3" fill="${INK}"/>`;
    case 'confused': return `<path d="M87 129 q6.5 -6 13 0 t13 0" class="ln"/>`;
    case 'neutral': return `<path d="M91 127 h18" class="ln"/>`;
    case 'excited':
    case 'celebrating': return `<path d="M85 120 Q100 146 115 120 Z" fill="${INK}"/><path d="M92 131 Q100 140 108 131 Q100 127 92 131Z" fill="#FF6F91"/>`;
    default: return `<path d="M87 121 Q100 136 113 121" class="ln"/><path d="M95 129 q5 5 10 0" fill="#FF6F91"/>`;
  }
}
function extras(expr) {
  if (expr === 'sleeping') return `<g class="zzz" font-family="Bricolage Grotesque,system-ui" font-weight="800" fill="#B9A8FF"><text x="150" y="58" font-size="20">z</text><text x="164" y="40" font-size="15">z</text><text x="175" y="26" font-size="11">z</text></g>`;
  if (expr === 'confused') return `<text x="160" y="56" font-size="30" font-weight="900" fill="#FFC93C" font-family="Bricolage Grotesque,system-ui" class="qm">?</text>`;
  if (expr === 'celebrating') return `<g class="confetti"><rect x="30" y="40" width="7" height="12" rx="2" fill="#FFC93C" transform="rotate(-20 33 46)"/><rect x="166" y="36" width="7" height="12" rx="2" fill="#7CFF4F" transform="rotate(25 169 42)"/><circle cx="24" cy="78" r="4" fill="#4FC3FF"/><circle cx="178" cy="84" r="4" fill="#FF5FA2"/><rect x="150" y="20" width="6" height="10" rx="2" fill="#B47CFF"/></g>`;
  if (expr === 'excited') return `<g fill="#FFE066"><path d="M28 60 l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/><path d="M172 54 l2.4 5.6 5.6 2.4-5.6 2.4-2.4 5.6-2.4-5.6-5.6-2.4 5.6-2.4z"/></g>`;
  return '';
}
function accessory(acc) {
  switch (acc) {
    case 'glasses': return `<g fill="rgba(255,255,255,.18)" stroke="${INK}" stroke-width="4"><circle cx="82" cy="104" r="14"/><circle cx="118" cy="104" r="14"/></g><path d="M96 102 q4 -4 8 0" stroke="${INK}" stroke-width="4" fill="none"/>`;
    case 'cap': return `<g><path d="M76 52 L76 64 Q100 74 124 64 L124 52Z" fill="#241A45"/><path d="M52 44 L100 26 L148 44 L100 62Z" fill="#2E2257" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><circle cx="100" cy="44" r="4" fill="#FFC93C"/><path d="M100 44 Q132 46 140 70" stroke="#FFC93C" stroke-width="3" fill="none"/><rect x="135" y="68" width="10" height="14" rx="3" fill="#FFC93C"/></g>`;
    case 'headphones': return `<g><path d="M36 104 C30 30 170 30 164 104" stroke="${INK}" stroke-width="9" fill="none"/><path d="M36 104 C30 30 170 30 164 104" stroke="#9B5CFF" stroke-width="5" fill="none"/><rect x="22" y="92" width="22" height="36" rx="10" fill="#9B5CFF" stroke="${INK}" stroke-width="3.5"/><rect x="156" y="92" width="22" height="36" rx="10" fill="#9B5CFF" stroke="${INK}" stroke-width="3.5"/><text x="166" y="74" font-size="16" fill="#7CFF4F">♪</text></g>`;
    case 'crown': return `<g><path d="M70 46 L74 18 L88 34 L100 12 L112 34 L126 18 L130 46 Z" fill="#FFC93C" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/><circle cx="100" cy="36" r="4" fill="#FF5FA2"/><circle cx="82" cy="40" r="3" fill="#4FC3FF"/><circle cx="118" cy="40" r="3" fill="#7CFF4F"/></g>`;
    case 'halo': return `<ellipse cx="100" cy="22" rx="34" ry="9" fill="none" stroke="#FFE58A" stroke-width="6" class="halo"/>`;
    case 'wizard': return `<g><path d="M62 52 Q100 62 138 52 L104 -2 Q98 -6 94 4 Z" fill="#5E2DB0" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/><path d="M58 52 Q100 66 142 52" stroke="${INK}" stroke-width="6" fill="none"/><path d="M98 22 l2 5 5 1-4 3 1 5-4-3-4 3 1-5-4-3 5-1z" fill="#FFC93C"/><circle cx="112" cy="40" r="2.5" fill="#7CFF4F"/><circle cx="86" cy="42" r="2" fill="#4FC3FF"/></g>`;
    case 'horns': return `<g fill="#FF3D6E" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"><path d="M64 56 C54 40 52 24 60 12 C64 30 74 40 84 46 Z"/><path d="M136 56 C146 40 148 24 140 12 C136 30 126 40 116 46 Z"/></g>`;
    default: return '';
  }
}

/** The brain mascot. opts: { skin, acc, expr, cls } */
export function brainSVG({ skin = 'bubblegum', acc = 'none', expr = 'happy', cls = '' } = {}) {
  const s = SKINS.find(k => k.id === skin) || SKINS[0];
  const id = `bg${++gid}`;
  const fill = s.rainbow
    ? `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FF6FAE"/><stop offset=".35" stop-color="#FFC93C"/><stop offset=".65" stop-color="#7CFF4F"/><stop offset="1" stop-color="#4FC3FF"/></linearGradient>`
    : `<linearGradient id="${id}" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="${s.a}"/><stop offset="1" stop-color="${s.b}"/></linearGradient>`;
  const stars = s.stars ? `<g fill="#fff" opacity=".85"><circle cx="60" cy="80" r="1.6"/><circle cx="140" cy="70" r="1.2"/><circle cx="150" cy="118" r="1.8"/><circle cx="70" cy="136" r="1.3"/><circle cx="118" cy="58" r="1"/><circle cx="46" cy="104" r="1.1"/><circle cx="126" cy="140" r="1.4"/></g>` : '';
  const faceInk = s.id === 'galaxy' ? '#fff' : INK;
  return `<svg class="brain ${cls} expr-${expr}" viewBox="0 0 200 200" role="img" aria-label="Brain mascot looking ${expr}">
  <defs>${fill}</defs>
  <style>.ln{stroke:${faceInk};stroke-width:4.5;stroke-linecap:round;fill:none}</style>
  <ellipse cx="100" cy="182" rx="52" ry="8" fill="rgba(0,0,0,.35)" class="shadow"/>
  <g class="brain-body">
    <path d="${BRAIN_PATH}" fill="url(#${id})" stroke="${s.line}" stroke-width="5" stroke-linejoin="round"/>
    <g fill="none" stroke="${s.line}" stroke-width="4" stroke-linecap="round" opacity=".75">
      <path d="M101 38 C96 52 106 62 100 78"/>
      <path d="M58 72 C68 64 80 72 75 84"/>
      <path d="M134 60 C145 54 156 64 151 75"/>
      <path d="M154 96 C166 100 166 114 156 120"/>
      <path d="M44 100 C54 96 62 104 57 114"/>
      <path d="M72 146 C78 138 90 140 92 148"/>
      <path d="M118 52 C116 60 126 66 122 74"/>
    </g>
    ${stars}
    <ellipse cx="68" cy="120" rx="8" ry="5" fill="#FF4F8B" opacity=".35"/>
    <ellipse cx="132" cy="120" rx="8" ry="5" fill="#FF4F8B" opacity=".35"/>
    <g style="--ink:${faceInk}">${eyes(expr).replaceAll(INK, faceInk)}${mouth(expr).replaceAll(INK, faceInk)}</g>
    ${accessory(acc)}
  </g>
  ${extras(expr)}
</svg>`;
}

// ── Bosses ───────────────────────────────────────────────────────
const BOSS_SHAPES = [
  'M40 150 C20 120 24 60 60 46 C80 20 120 20 140 46 C176 60 180 120 160 150 C140 172 60 172 40 150Z',
  'M36 140 C30 96 44 50 100 40 C156 50 170 96 164 140 C150 172 50 172 36 140Z',
  'M50 160 C26 140 30 80 52 60 C70 30 130 30 148 60 C170 80 174 140 150 160 C120 176 80 176 50 160Z',
];
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v + (amt < 0 ? v : 255 - v) * amt))));
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
}
export function bossSVG(subjectId, state = 'idle') {
  const keys = Object.keys(SUBJECTS);
  const i = Math.max(0, keys.indexOf(subjectId));
  const sub = SUBJECTS[subjectId] || SUBJECTS.other;
  const col = sub.color, dark = shade(col, -0.55), mid = shade(col, -0.25);
  const id = `bs${++gid}`;
  const shape = BOSS_SHAPES[i % 3];
  const eyeCount = [2, 1, 3][i % 3];
  const eyeXs = eyeCount === 1 ? [100] : eyeCount === 2 ? [78, 122] : [70, 100, 130];
  const eyeR = eyeCount === 1 ? 20 : 13;
  const dead = state === 'defeated';
  const eyesSvg = eyeXs.map(x => dead
    ? `<path d="M${x - 8} 88 l16 16 M${x + 8} 88 l-16 16" stroke="#1A1033" stroke-width="5" stroke-linecap="round"/>`
    : `<circle cx="${x}" cy="96" r="${eyeR}" fill="#FFFBEA" stroke="#1A1033" stroke-width="4"/><circle cx="${x + 3}" cy="99" r="${eyeR * 0.45}" fill="#1A1033"/><path d="M${x - eyeR - 2} ${78 - (eyeCount === 1 ? 6 : 0)} L${x + eyeR + 2} ${86}" stroke="#1A1033" stroke-width="6" stroke-linecap="round"/>`).join('');
  const horns = i % 2 === 0
    ? `<path d="M58 56 C40 40 38 20 46 6 C54 26 66 36 80 44Z" fill="${dark}" stroke="#1A1033" stroke-width="4" stroke-linejoin="round"/><path d="M142 56 C160 40 162 20 154 6 C146 26 134 36 120 44Z" fill="${dark}" stroke="#1A1033" stroke-width="4" stroke-linejoin="round"/>`
    : `<path d="M70 46 L62 14 L86 38Z M130 46 L138 14 L114 38Z M100 38 L100 8 L110 34Z" fill="${dark}" stroke="#1A1033" stroke-width="4" stroke-linejoin="round"/>`;
  const mouthSvg = dead
    ? `<path d="M76 136 q24 -12 48 0" stroke="#1A1033" stroke-width="5" fill="none" stroke-linecap="round"/>`
    : `<path d="M66 126 Q100 156 134 126 Z" fill="#1A1033"/><path d="M72 128 l6 10 6 -8 6 10 6 -10 6 10 6 -10 6 10 6 -8 6 8 6 -12" fill="#FFFBEA"/>`;
  return `<svg class="boss boss-${state}" viewBox="0 0 200 200" role="img" aria-label="${sub.boss}">
  <defs><radialGradient id="${id}" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="${col}"/><stop offset="1" stop-color="${mid}"/></radialGradient></defs>
  <ellipse cx="100" cy="186" rx="60" ry="9" fill="rgba(0,0,0,.4)"/>
  <g class="boss-body">
    ${horns}
    <path d="${shape}" fill="url(#${id})" stroke="#1A1033" stroke-width="5" stroke-linejoin="round"/>
    <path d="M50 150 q10 12 20 0 q10 12 20 0" fill="none" stroke="${dark}" stroke-width="4" opacity=".6"/>
    ${eyesSvg}
    ${mouthSvg}
    <text x="100" y="66" font-size="22" text-anchor="middle">${sub.icon}</text>
  </g>
</svg>`;
}

// ── UI icons (stroke style) ──────────────────────────────────────
const P = {
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/>',
  study: '<rect x="4" y="5" width="13" height="15" rx="2.5"/><path d="M8 3.5h10.5A1.5 1.5 0 0 1 20 5v12.5"/><path d="M8 10h5M8 13.5h3"/>',
  collection: '<rect x="3" y="6" width="9" height="13" rx="2"/><rect x="12" y="4" width="9" height="13" rx="2" transform="rotate(8 16.5 10.5)"/>',
  progress: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
  profile: '<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20c1.2-4 4-5.5 7.5-5.5s6.3 1.5 7.5 5.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
  move: '<path d="M4 12h14M14 7l5 5-5 5"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
  download: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>',
  bolt: '<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>',
  flame: '<path d="M12 21c-4 0-7-2.6-7-6.5 0-3 2-5 3.5-6.5.3 2 1.3 3 2.5 3.5C11 8 12 5 15 3c-.5 3 3.5 5.5 3.5 10.5 0 4-2.5 7.5-6.5 7.5z"/>',
  sword: '<path d="M14.5 3.5H20v5.5L10 19l-5.5-5.5z"/><path d="m4 15 5 5M3 21l3-3"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M21.5 12h-3M5.5 12h-3M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1M18.7 18.7l-2.1-2.1M7.4 7.4 5.3 5.3"/>',
  sound: '<path d="M4 9.5v5h4l5 4v-13l-5 4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  skip: '<path d="M5 5l9 7-9 7zM18 5v14"/>',
  shuffle: '<path d="M3 7h4l10 10h4M3 17h4l3-3M14 10l3-3h4M18 4l3 3-3 3M18 14l3 3-3 3"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="m4 18 5-5 4 4 3-3 4 4"/>',
  heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.5 4.3 4.3 0 0 1 19.5 10C19.5 15.4 12 20 12 20z"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
};
export const icon = (name, cls = '') => `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;
