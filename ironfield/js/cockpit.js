// Virtual 3D cockpit: you sit inside, look around with the right mouse button and click real switches,
// buttons, knobs and levers. Each vehicle describes its own cockpit (style, signature controls, gauges)
// through cockpit(); the remaining controls from panelSpec() are laid out on the side panels.
import * as THREE from 'three';
import { clamp, damp } from './util.js';

const PI = Math.PI, DEG = PI / 180;
const FONT = '"Chakra Petch", "Barlow", system-ui, sans-serif';
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();

// ------------------------------------------------------------------ cockpit styles
const STYLES = {
  fighter: { paint: '#2b3035', frame: 0x2a2f34, tub: 0x24282c, text: '#e9e6d6', back: '#15181b', glass: 'steam', pitch: -0.13 },
  heli: { paint: '#262a24', frame: 0x2a3026, tub: 0x22261f, text: '#e8ecd8', back: '#121510', glass: 'steam', pitch: -0.24 },
  mech: { paint: '#2c2b27', frame: 0x34332e, tub: 0x262521, text: '#f1e9cf', back: '#141310', glass: 'glass', pitch: -0.1, hazard: true },
  bridge: { paint: '#3a4148', frame: 0x4a525a, tub: 0x353b41, text: '#eef1f2', back: '#1a1e22', glass: 'steam', pitch: -0.12, brass: true },
  space: { paint: '#1d2329', frame: 0xc9ced3, tub: 0x2a3138, text: '#c8f2ff', back: '#0a0e12', glass: 'glass', pitch: -0.1 },
};

function canvasTexture(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return { c, ctx: c.getContext('2d'), t };
}
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.25, ...o });
function bx(w, h, d, mat, x, y, z, parent) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; }
function cy(r1, r2, h, mat, seg, parent) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat); m.castShadow = m.receiveShadow = true; parent.add(m); return m; }
// a tube between two points
function tube(a, b, r, mat, parent) {
  const d = b.clone().sub(a), len = d.length(); const m = cy(r, r, len, mat, 10, parent);
  m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m;
}
const LAMP = { on: 0x39ff6a, amber: 0xffb020, red: 0xff3020, '': 0x000000 };

export class Cockpit {
  constructor(g) {
    this.g = g; this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(70, 1, 0.02, 40);
    this.holder = new THREE.Group(); this.holder.matrixAutoUpdate = false; this.scene.add(this.holder);
    this.hemi = new THREE.HemisphereLight(0xc4d8ff, 0x3b342c, 0.9); this.scene.add(this.hemi);
    const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    const sc = sun.shadow.camera; sc.left = sc.bottom = -1.8; sc.right = sc.top = 1.8; sc.near = 0.1; sc.far = 8; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.01;
    this.sun = sun; this.scene.add(sun, sun.target);
    this.flood = new THREE.PointLight(0xffd6a0, 0, 3, 1.5); this.scene.add(this.flood);
    this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2();
    this.controls = []; this.picks = []; this.hover = null; this.drag = null; this.built = null;
    this.yoke = { x: 0, y: 0, held: false }; this.lmb = null; this.lastDown = null; this.rmb = null; this.altClick = false;
    this.mfdPage = 0; this.mapRange = 3000; this.cursor = { x: -1, y: -1, in: false };
    this.tip = document.createElement('div'); this.tip.id = 'cktip'; this.tip.hidden = true; document.body.appendChild(this.tip);
    const el = g.renderer.domElement; this.el = el;
    el.addEventListener('pointerdown', (e) => this.onDown(e));
    addEventListener('pointermove', (e) => this.onMove(e));
    addEventListener('pointerup', (e) => this.onUp(e));
    el.addEventListener('pointerleave', () => { this.cursor.in = false; });
    el.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
  }
  get active() { const P = this.g.player; return !!(P && this.built === P && P.firstPerson && this.g.state === 'play'); }

  // ================================================================== build
  build(v) {
    for (const c of [...this.holder.children]) { this.holder.remove(c); c.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    this.controls = []; this.picks = []; this.wings = []; this.hover = null; this.drag = null; this.built = null; this.tip.hidden = true;
    if (!v || !v.cockpit) return;
    const spec = v.cockpit(); const S = { ...STYLES[spec.style], ...spec }; this.S = S; this.v = v; this.spec = spec;
    const root = new THREE.Group(); root.rotation.y = PI; this.holder.add(root); this.root = root; // pilot frame: -Z forward, +X right
    this.mats = { paint: std(new THREE.Color(S.paint), { roughness: 0.82, metalness: 0.15 }), frame: std(S.frame, { roughness: 0.55, metalness: 0.45 }), tub: std(S.tub, { roughness: 0.9, metalness: 0.1 }),
      black: std(0x0d0e0f, { roughness: 0.5, metalness: 0.3 }), steel: std(0xb7bcc0, { roughness: 0.3, metalness: 0.9 }), rubber: std(0x151515, { roughness: 0.95, metalness: 0 }),
      brass: std(0xc89b4a, { roughness: 0.28, metalness: 1 }), red: std(0xc42a1e, { roughness: 0.45, metalness: 0.2 }), yellow: std(0xe0b21e, { roughness: 0.5 }), glass: new THREE.MeshPhysicalMaterial({ color: 0x9fd8c0, transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0, depthWrite: false }) };
    this.shell(root, S);
    // panel items: everything not taken by a signature control
    const sections = v.panelSpec ? v.panelSpec() : []; const byLabel = {}; for (const s of sections) for (const it of s.items) byLabel[it.label] = it;
    const used = new Set();
    for (const h of spec.hero || []) { const it = h.item ? byLabel[h.item] : null; if (h.item && !it) continue; if (it) used.add(it); this.hero(root, h, it, S); }
    const secs = sections.map((s) => ({ title: s.title, items: s.items.filter((it) => !used.has(it)) })).filter((s) => s.items.length);
    // left side panel: start-up sections, right side panel: flight + weapons
    const leverSec = sections.findIndex((s) => s.items.some((it) => used.has(it) && (it.t === 'lever' || it.t === 'hslider' || it.t === 'select')));
    const last = secs[secs.length - 1];
    const left = [], right = [];
    for (const s of secs) { const oi = sections.findIndex((q) => q.title === s.title); if (s === last || oi === leverSec) right.push(s); else left.push(s); }
    if (!left.length && right.length > 1) left.push(right.shift());
    this.wing(root, -1, left, S); this.wing(root, 1, right, S);
    this.instruments(root, S);
    for (const o of v.showInFirst) o.visible = false; v.showInFirst = [];
    if (spec.look !== 'aim') { v.lookYaw = 0; v.lookPitch = S.pitch || 0; }
    this.built = v;
    this.redrawWings(true);
  }

  // ------------------------------------------------------------------ the tub, panels and frames
  shell(root, S) {
    const M = this.mats, st = S.style;
    const wide = st === 'bridge' ? 1.7 : st === 'mech' ? 0.95 : 0.62;
    // side walls, floor, sills
    for (const s of [-1, 1]) {
      bx(0.06, 0.95, 1.6, M.tub, s * wide, -0.6, -0.2, root);
      bx(0.16, 0.05, 1.6, M.frame, s * (wide - 0.05), -0.12, -0.2, root);
    }
    bx(wide * 2, 0.05, 1.6, M.tub, 0, -1.05, -0.2, root);
    // the main instrument panel body and glareshield
    const P = this.cp = { w: 0.64, h: 0.36, y: -0.29, z: -0.72, tilt: 0.2 };
    const body = new THREE.Group(); body.position.set(0, P.y, P.z); body.rotation.x = -P.tilt; root.add(body); this.panelBody = body;
    bx(P.w + 0.02, P.h + 0.02, 0.1, M.paint, 0, 0, -0.055, body);
    bx(P.w + 0.24, 0.055, 0.26, M.black, 0, P.h / 2 + 0.03, 0.06, body).material = std(0x111214, { roughness: 0.95 }); // glareshield (matte)
    bx(wide * 2, 0.5, 0.06, M.tub, 0, -0.45, -0.2, body); // lower panel / knee wall
    if (S.hazard) { const hz = canvasTexture(256, 32); const c = hz.ctx; c.fillStyle = '#d8a414'; c.fillRect(0, 0, 256, 32); c.fillStyle = '#141414'; for (let x = -32; x < 256; x += 32) { c.beginPath(); c.moveTo(x, 32); c.lineTo(x + 16, 32); c.lineTo(x + 32, 0); c.lineTo(x + 16, 0); c.fill(); } hz.t.wrapS = THREE.RepeatWrapping; hz.t.repeat.set(4, 1);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(P.w + 0.24, 0.03), new THREE.MeshStandardMaterial({ map: hz.t, roughness: 0.7 })); m.position.set(0, P.h / 2 + 0.003, 0.192); body.add(m); }
    const fr = M.frame, V = (x, y, z) => new THREE.Vector3(x, y, z);
    if (st === 'fighter') {
      // windscreen arch, canopy bow, HUD combiner
      for (const s of [-1, 1]) { tube(V(s * 0.4, -0.08, -0.62), V(s * 0.24, 0.3, -0.2), 0.016, fr, root); tube(V(s * 0.24, 0.3, -0.2), V(s * 0.45, -0.1, 0.35), 0.02, fr, root); }
      tube(V(-0.24, 0.3, -0.2), V(0.24, 0.3, -0.2), 0.018, fr, root);
      const hud = new THREE.Group(); hud.position.set(0, -0.06, -0.6); root.add(hud);
      for (const s of [-1, 1]) bx(0.012, 0.16, 0.012, M.black, s * 0.085, 0.06, 0, hud);
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.14), new THREE.MeshPhysicalMaterial({ color: 0x9effb4, transparent: true, opacity: 0.08, roughness: 0, depthWrite: false })); gl.position.set(0, 0.075, 0); gl.rotation.x = -0.25; hud.add(gl);
      bx(0.2, 0.04, 0.12, M.black, 0, -0.01, 0.02, hud);
      // ejection seat handle between the knees (decor)
      const ej = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.008, 6, 16, PI), std(0xe2b01c, { roughness: 0.5 })); ej.position.set(0, -0.82, -0.2); ej.rotation.x = -PI / 2; root.add(ej);
    } else if (st === 'heli') {
      for (const s of [-1, 1]) { tube(V(s * 0.52, -0.1, -0.78), V(s * 0.45, 0.38, -0.4), 0.022, fr, root); tube(V(s * 0.45, 0.38, -0.4), V(s * 0.5, 0.42, 0.4), 0.022, fr, root); tube(V(s * 0.6, -0.1, -0.15), V(s * 0.55, 0.4, -0.1), 0.02, fr, root); }
      tube(V(0, -0.08, -0.82), V(0, 0.4, -0.45), 0.014, fr, root);
      // overhead console
      const oh = bx(0.36, 0.06, 0.5, M.paint, 0, 0.44, 0.0, root); oh.rotation.x = 0.1;
      for (let i = 0; i < 8; i++) { const sw = cy(0.004, 0.004, 0.025, M.steel, 6, root); sw.position.set(-0.12 + (i % 4) * 0.08, 0.405, -0.12 + Math.floor(i / 4) * 0.1); }
    } else if (st === 'mech') {
      // armoured canopy: heavy bars around a slit viewport
      bx(2.0, 0.22, 1.6, M.frame, 0, 0.42, -0.2, root); bx(0.22, 0.8, 0.3, M.frame, -0.78, 0.0, -0.75, root); bx(0.22, 0.8, 0.3, M.frame, 0.78, 0.0, -0.75, root);
      for (const s of [-1, 1]) { const b = bx(0.1, 0.62, 0.1, M.frame, s * 0.3, 0.02, -0.95, root); b.rotation.z = s * 0.12; }
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const bolt = cy(0.012, 0.012, 0.02, M.steel, 6, root); bolt.rotation.x = PI / 2; bolt.position.set(s * 0.72, 0.25 - i * 0.2, -0.6); }
    } else if (st === 'bridge') {
      // bridge windows with mullions, deckhead
      bx(4.0, 0.12, 0.2, fr, 0, -0.02, -1.45, root); bx(4.0, 0.18, 0.2, fr, 0, 0.72, -1.45, root);
      for (let x = -1.6; x <= 1.61; x += 0.8) bx(0.08, 0.75, 0.12, fr, x, 0.35, -1.45, root);
      bx(4.0, 0.05, 2.2, M.tub, 0, 0.82, -0.4, root);
      bx(4.0, 0.06, 0.6, M.frame, 0, -0.1, -1.15, root);
      for (const s of [-1, 1]) { const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.02, 0.06), new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xfff2d0, emissiveIntensity: 1.4 })); lamp.position.set(s * 0.9, 0.79, -0.3); root.add(lamp); }
    } else if (st === 'space') {
      for (const s of [-1, 1]) { tube(V(s * 0.42, -0.08, -0.66), V(s * 0.3, 0.36, -0.25), 0.02, fr, root); tube(V(s * 0.3, 0.36, -0.25), V(s * 0.5, 0.2, 0.4), 0.024, fr, root); }
      tube(V(-0.3, 0.36, -0.25), V(0.3, 0.36, -0.25), 0.02, fr, root);
      for (const s of [-1, 1]) { const strip = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, 1.0), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 1.6, 2.4) })); strip.position.set(s * 0.56, -0.15, -0.2); root.add(strip); }
    }
    // seat headrest behind
    bx(0.36, 0.5, 0.12, M.rubber, 0, -0.1, 0.42, root);
  }

  // ------------------------------------------------------------------ side panels with generic controls
  wing(root, side, sections, S) {
    const P = this.cp, W = 0.36, H = 0.36, phi = 0.36;
    const g = new THREE.Group(); g.rotation.order = 'YXZ'; g.rotation.y = -side * phi; g.rotation.x = -P.tilt;
    const inner = new THREE.Vector3(side * (P.w / 2 + 0.015), P.y, P.z);
    g.position.copy(inner).add(new THREE.Vector3(side * Math.cos(phi) * W / 2, 0, Math.sin(phi) * W / 2));
    root.add(g);
    bx(W + 0.02, H + 0.02, 0.1, this.mats.paint, 0, 0, -0.055, g);
    const tex = canvasTexture(768, 768); const face = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: tex.t, emissiveMap: tex.t, emissive: 0xffffff, emissiveIntensity: 0.16, roughness: 0.85, metalness: 0.1 }));
    face.receiveShadow = true; g.add(face);
    const cols = 4, rows = 4, mx = 0.014, my = 0.012, hdr = 0.016, cw = (W - 2 * mx) / cols, ch = (H - 2 * my - hdr * Math.max(1, sections.length)) / rows;
    const wingRec = { tex, W, H, cells: [], boxes: [] }; this.wings.push(wingRec);
    let row = 0, yTop = H / 2 - my;
    for (const sec of sections) {
      let col = 0; const r0 = row; const boxTop = yTop - 0.004; yTop -= hdr;
      for (const it of sec.items) {
        const span = it.t === 'hslider' || it.t === 'pips' || it.t === 'lever' ? 2 : 1;
        if (col + span > cols) { col = 0; row++; }
        if (row >= rows) break;
        const cx = -W / 2 + mx + (col + span / 2) * cw, cyy = yTop - (row - r0 + 0.5) * ch;
        const cell = new THREE.Group(); cell.position.set(cx, cyy, 0); g.add(cell);
        const rec = this.makeControl(cell, it, span * cw, ch);
        wingRec.cells.push({ it, rec, x: cx, y: cyy, w: span * cw, h: ch });
        col += span;
      }
      yTop -= (row - r0 + 1) * ch;
      wingRec.boxes.push({ title: sec.title, x0: -W / 2 + mx * 0.5, x1: W / 2 - mx * 0.5, y0: boxTop, y1: yTop + 0.002 });
      row++;
    }
  }

  // one generic control inside a cell (local: +z toward the pilot, +y up)
  makeControl(cell, it, w, h) {
    const M = this.mats, rec = { it, cell, picks: [], parts: {} };
    const hit = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, h * 0.62, 0.05), new THREE.MeshBasicMaterial({ visible: false })); hit.position.z = 0.02; hit.position.y = -h * 0.04; cell.add(hit);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(hit.geometry), new THREE.LineBasicMaterial({ color: 0x6fe3ff, transparent: true, opacity: 0.9 })); edge.position.copy(hit.position); edge.visible = false; cell.add(edge); rec.edge = edge;
    const pick = (m) => { m.userData.ctl = rec; this.picks.push(m); rec.picks.push(m); };
    pick(hit);
    const y0 = -h * 0.04;
    if (it.t === 'switch') {
      const base = cy(0.013, 0.015, 0.008, M.steel, 12, cell); base.rotation.x = PI / 2; base.position.set(0, y0, 0.004);
      const piv = new THREE.Group(); piv.position.set(0, y0, 0.008); cell.add(piv);
      const bat = cy(0.0032, 0.0048, 0.03, M.steel, 8, piv); bat.rotation.x = PI / 2; bat.position.z = 0.015;
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 10, 8), M.steel); tip.position.z = 0.031; piv.add(tip);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 10, 8), new THREE.MeshStandardMaterial({ color: 0x202020, emissive: 0x000000, emissiveIntensity: 2.5 })); lamp.position.set(w * 0.3, y0 + 0.022, 0.003); cell.add(lamp);
      rec.parts = { piv, lamp };
      if (it.guard) {
        const gp = new THREE.Group(); gp.position.set(0, y0 - 0.026, 0.004); cell.add(gp);
        const cover = bx(0.034, 0.052, 0.003, M.red, 0, 0.026, 0.036, gp); for (const s of [-1, 1]) bx(0.003, 0.052, 0.036, M.red, s * 0.0165, 0.026, 0.018, gp);
        const stripe = bx(0.03, 0.006, 0.0035, M.yellow, 0, 0.042, 0.0365, gp); stripe.castShadow = false;
        rec.parts.guard = gp; rec.guardOpen = 0;
      }
      rec.down = () => {
        this.click();
        if (it.guard && !rec.guardOpen && !it.get()) { rec.guardOpen = this.g.time + 4; return; }
        it.set(!it.get()); if (!it.get()) rec.guardOpen = 0; this.redrawWings(true);
      };
      rec.tip = () => `${it.label}: ${it.get() ? (it.on || 'ON') : (it.off || 'OFF')}` + (it.guard && !it.get() && !(rec.guardOpen > this.g.time) ? ' — click to lift the guard' : ' — click to flip');
      rec.update = (dt) => {
        const on = !!it.get(); rec.parts.piv.rotation.x = damp(rec.parts.piv.rotation.x, on ? -0.55 : 0.55, 30, dt);
        const warn = it.warn && it.warn(); rec.parts.lamp.material.emissive.setHex(warn ? LAMP.amber : on ? LAMP.on : 0); rec.parts.lamp.material.color.setHex(on || warn ? 0x666666 : 0x202020);
        if (rec.parts.guard) { const open = on || rec.guardOpen > this.g.time; rec.parts.guard.rotation.x = damp(rec.parts.guard.rotation.x, open ? 1.95 : 0, 14, dt); }
      };
    } else if (it.t === 'button') {
      bx(0.044, 0.044, 0.012, M.black, 0, y0, 0.006, cell);
      const capMat = new THREE.MeshStandardMaterial({ color: 0x2a2c2e, emissive: 0, emissiveIntensity: 1.6, roughness: 0.35 });
      const cap = bx(0.034, 0.034, 0.012, capMat, 0, y0, 0.016, cell); rec.parts = { cap };
      const lab = canvasTexture(128, 128); this.capLabel(lab, it.cap || it.label); const lp = new THREE.Mesh(new THREE.PlaneGeometry(0.032, 0.032), new THREE.MeshBasicMaterial({ map: lab.t, transparent: true, toneMapped: false })); lp.position.z = 0.0062; cap.add(lp);
      rec.pressed = 0;
      rec.down = () => { if (it.disabled && it.disabled()) return; this.click(); rec.pressed = 1; if (it.hold) { it.act(true); rec.holding = true; } else { it.act(); this.redrawWings(true); } };
      rec.up = () => { if (rec.holding) { it.act(false); rec.holding = false; } };
      rec.tip = () => `${it.label}: ${it.cap || ''}` + (it.hold ? ' — press and hold' : ' — click');
      rec.update = (dt) => {
        const l = it.lamp ? it.lamp() : ''; const k = l === true ? 'on' : l || ''; capMat.emissive.setHex(LAMP[k] ?? 0); capMat.emissiveIntensity = k ? 0.9 : 0;
        rec.pressed = Math.max(rec.holding ? 1 : 0, rec.pressed - dt * 8); cap.position.z = 0.016 - rec.pressed * 0.005;
      };
    } else if (it.t === 'select') {
      const knob = new THREE.Group(); knob.position.set(0, y0, 0); cell.add(knob);
      const sk = cy(0.017, 0.019, 0.016, M.black, 18, knob); sk.rotation.x = PI / 2; sk.position.z = 0.008;
      const ptr = bx(0.004, 0.017, 0.004, std(0xf2f2ea, { roughness: 0.4 }), 0, 0.009, 0.0175, knob); ptr.castShadow = false;
      const n = it.options.length; rec.ang = (i) => (n === 1 ? 0 : (-0.5 + i / (n - 1)) * (n > 3 ? 2.4 : 1.4));
      rec.parts = { knob };
      rec.down = (hitLocal) => { this.click(); this.stepSelect(it, hitLocal && hitLocal.x < 0 ? -1 : 1); this.redrawWings(true); };
      rec.wheel = (d) => { this.click(); this.stepSelect(it, d); this.redrawWings(true); };
      rec.tip = () => `${it.label}: ${it.options[it.get()]} — click left / right side or scroll`;
      rec.update = (dt) => { knob.rotation.z = damp(knob.rotation.z, -rec.ang(it.get()), 18, dt); };
    } else if (it.t === 'lever' || it.t === 'hslider') {
      const horiz = it.t === 'hslider' || w > h * 1.5; const L = horiz ? w * 0.78 : h * 0.62;
      bx(horiz ? L : 0.008, horiz ? 0.008 : L, 0.004, M.black, 0, y0, 0.002, cell);
      const hd = new THREE.Group(); cell.add(hd); const k = bx(horiz ? 0.014 : 0.03, horiz ? 0.03 : 0.014, 0.02, std(0xdedbd0, { roughness: 0.4 }), 0, 0, 0.012, hd);
      rec.parts = { hd }; rec.horiz = horiz; rec.L = L;
      rec.down = () => { this.click(); this.drag = { rec, kind: 'slide', start: it.get() }; };
      rec.slide = (dx, dy) => { const span = it.max - it.min, f = (horiz ? dx : -dy) / 260; this.setLever(it, this.drag.start + f * span); };
      rec.wheel = (d) => this.setLever(it, it.get() + d * (it.step || (it.max - it.min) / 20));
      rec.tip = () => `${it.label}: ${it.fmt ? it.fmt(it.get()) : it.get().toFixed(0)} — drag or scroll`;
      rec.update = (dt) => { const f = (it.get() - it.min) / (it.max - it.min) - 0.5; if (horiz) hd.position.set(f * L, y0, 0); else hd.position.set(0, y0 + f * L, 0); };
    } else if (it.t === 'pips') {
      rec.cells = []; const nC = it.cols.length;
      it.cols.forEach((c, ci) => {
        for (let k = 1; k <= 4; k++) {
          const m = new THREE.MeshStandardMaterial({ color: 0x1a2024, emissive: 0x000000, emissiveIntensity: 2, roughness: 0.4 });
          const b = bx(0.022, 0.009, 0.008, m, (ci - (nC - 1) / 2) * 0.04, y0 - 0.026 + k * 0.0115, 0.006, cell);
          b.userData.pip = { key: c.key, k }; pick(b); rec.cells.push({ m, key: c.key, k });
        }
      });
      rec.down = (hitLocal, obj) => { const p = obj && obj.userData.pip; if (!p) return; this.click(); it.set(p.key, p.k); };
      rec.tip = (obj) => { const P = it.get(); return `${it.label}: ` + it.cols.map((c) => `${c.label} ${P[c.key]}`).join(' · ') + ' — click a bar'; };
      rec.update = () => { const P = it.get(); for (const c of rec.cells) c.m.emissive.setHex(c.k <= P[c.key] ? 0x40c8ff : 0); };
    } else if (it.t === 'gauge') {
      hit.userData.ctl = rec; rec.tip = () => `${it.label}: ${it.fmt ? it.fmt(it.get()) : Math.round(it.get() * 100) + '%'}`; rec.passive = true;
    }
    this.controls.push(rec);
    return rec;
  }
  capLabel(lab, text) {
    const c = lab.ctx; c.clearRect(0, 0, 128, 128); c.fillStyle = '#f3f1e8'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const words = String(text).split(/[\s/]+/).filter(Boolean); const fs = words.some((w) => w.length > 5) ? 24 : 30; c.font = `700 ${fs}px ${FONT}`;
    words.slice(0, 3).forEach((w, i) => c.fillText(w, 64, 64 + (i - (Math.min(3, words.length) - 1) / 2) * (fs + 4)));
    lab.t.needsUpdate = true;
  }
  stepSelect(it, d) {
    const n = it.options.length; let i = it.get();
    for (let k = 0; k < n; k++) { i += d; if (i < 0 || i >= n) return; if (!it.allowed || it.allowed(i)) { it.set(i); return; } }
  }
  setLever(it, v) {
    v = clamp(v, it.min, it.max);
    for (const d of it.detents || []) if (Math.abs(v - d) < (it.max - it.min) * 0.03) v = d;
    if (it.step) v = Math.round(v / it.step) * it.step;
    it.set(v);
  }
  click() { const a = this.g.audio; a.init(); a.beep(2600, 0.012, 0.06, 'square'); a.beep(900, 0.02, 0.03, 'triangle'); }

  // ------------------------------------------------------------------ signature controls
  hero(root, h, it, S) {
    const M = this.mats, rec = { it, picks: [], hero: h.kind };
    const pick = (m) => { m.userData.ctl = rec; this.picks.push(m); rec.picks.push(m); };
    const hitbox = (parent, w, hh, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), new THREE.MeshBasicMaterial({ visible: false })); m.position.set(x, y, z); parent.add(m); pick(m); const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: 0x6fe3ff })); e.position.copy(m.position); e.visible = false; parent.add(e); rec.edge = e; return m; };
    const plate = (parent, text, x, y, z, w = 0.12, rx = -PI / 2) => { const lab = canvasTexture(256, 64); const c = lab.ctx; c.fillStyle = '#141618'; c.fillRect(0, 0, 256, 64); c.fillStyle = S.text; c.font = `700 30px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 128, 34); lab.t.needsUpdate = true; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshStandardMaterial({ map: lab.t, roughness: 0.6 })); m.position.set(x, y, z); m.rotation.x = rx; parent.add(m); return m; };
    const pos = new THREE.Vector3(...(h.pos || [0, 0, 0]));
    if (h.kind === 'stick') {
      // centre or side stick; grabbing it (or the view) flies the aircraft
      const base = new THREE.Group(); base.position.copy(pos); root.add(base);
      const boot = cy(0.05, 0.07, 0.06, M.rubber, 14, base); boot.position.y = 0.0;
      const piv = new THREE.Group(); piv.position.y = 0.02; base.add(piv);
      const L = h.len || 0.3; const shaft = cy(0.011, 0.013, L, M.black, 10, piv); shaft.position.y = L / 2;
      const grip = new THREE.Group(); grip.position.y = L; piv.add(grip);
      const gm = cy(0.024, 0.02, 0.12, M.rubber, 12, grip); gm.position.y = 0.06; gm.rotation.x = 0.25;
      const hat = cy(0.008, 0.008, 0.012, M.black, 8, grip); hat.position.set(0, 0.125, -0.01);
      const trig = bx(0.012, 0.03, 0.012, M.black, 0, 0.07, -0.03, grip);
      const red = cy(0.009, 0.009, 0.01, M.red, 10, grip); red.position.set(0.016, 0.115, -0.006); red.rotation.z = 0.6;
      hitbox(grip, 0.08, 0.16, 0.08, 0, 0.06, 0);
      rec.down = () => { this.lmb = 'yoke'; this.yokeStart(); };
      rec.tip = () => h.tip || 'Control stick — hold left mouse and drag to fly (anywhere on the view works too)';
      rec.update = (dt) => { const s = h.get ? h.get() : { x: 0, y: 0 }; piv.rotation.x = damp(piv.rotation.x, (s.y || 0) * 0.32, 20, dt); piv.rotation.z = damp(piv.rotation.z, -(s.x || 0) * 0.3, 20, dt); };
      rec.grab = true;
    } else if (h.kind === 'throttle' || h.kind === 'collective') {
      // quadrant lever: pivot at the base, arm swings fore / aft (throttle) or up / down (collective)
      const base = new THREE.Group(); base.position.copy(pos); if (h.rotY) base.rotation.y = h.rotY; root.add(base);
      const coll = h.kind === 'collective';
      if (!coll) { bx(0.07, 0.07, 0.3, M.paint, 0, -0.035, 0, base); bx(0.012, 0.004, 0.26, M.black, 0, 0.0, 0, base);
        for (const d of it.detents || []) { const f = (d - it.min) / (it.max - it.min); const a = h.a0 + f * (h.a1 - h.a0); const m = bx(0.05, 0.006, 0.006, std(0xd23a1c), 0, 0.003, Math.sin(a) * 0.04, base); m.castShadow = false; } }
      else { bx(0.06, 0.08, 0.12, M.paint, 0, -0.03, 0.06, base); }
      const piv = new THREE.Group(); base.add(piv);
      const L = h.len || 0.2;
      const arm = coll ? cy(0.012, 0.014, L, M.black, 10, piv) : bx(0.016, L, 0.022, M.frame, 0, L / 2, 0, piv);
      if (coll) { arm.rotation.x = PI / 2; arm.position.z = -L / 2; }
      const head = new THREE.Group(); if (coll) head.position.set(0, 0, -L); else head.position.set(0, L, 0); piv.add(head);
      if (coll) { const g2 = cy(0.022, 0.022, 0.12, M.rubber, 12, head); g2.rotation.x = PI / 2; g2.position.z = -0.05; const sw = bx(0.04, 0.03, 0.04, M.black, 0, 0.02, -0.1, head); hitbox(head, 0.07, 0.07, 0.16, 0, 0.0, -0.05); }
      else { const g2 = bx(0.075, 0.05, 0.06, M.rubber, h.side === 1 ? 0.02 : -0.02, 0.02, 0, head); const b1 = cy(0.007, 0.007, 0.01, M.red, 8, head); b1.position.set(0, 0.05, 0.01); hitbox(head, 0.1, 0.08, 0.08, 0, 0.02, 0); }
      plate(base, h.label || it.label.toUpperCase(), coll ? 0 : 0.0, coll ? 0.012 : 0.001, coll ? 0.14 : 0.18, 0.1);
      rec.down = () => { this.click(); this.drag = { rec, kind: 'slide', start: it.get() }; };
      rec.slide = (dx, dy) => { const span = it.max - it.min; this.setLever(it, this.drag.start + (-dy / 300) * span); };
      rec.wheel = (d) => this.setLever(it, it.get() + d * (it.max - it.min) / 25);
      rec.tip = () => `${it.label}: ${it.fmt ? it.fmt(it.get()) : it.get().toFixed(2)} — drag up / down or scroll`;
      rec.update = (dt) => { const f = (it.get() - it.min) / (it.max - it.min); piv.rotation.x = damp(piv.rotation.x, coll ? f * (h.a1 ?? 0.45) : h.a0 + f * (h.a1 - h.a0), 18, dt); };
      rec.cursor = 'ns-resize';
    } else if (h.kind === 'gear') {
      // wheel-shaped gear handle with a transit light
      const base = new THREE.Group(); base.position.copy(pos); root.add(base);
      bx(0.05, 0.16, 0.02, M.paint, 0, 0, -0.01, base);
      const piv = new THREE.Group(); piv.position.y = -0.06; base.add(piv);
      const arm = bx(0.012, 0.12, 0.012, M.steel, 0, 0.06, 0.03, piv);
      const knob = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.01, 10, 20), std(0xf0f0ea, { roughness: 0.5 })); knob.position.set(0, 0.125, 0.03); knob.rotation.y = PI / 2; piv.add(knob);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 8), new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0, emissiveIntensity: 3 })); lamp.position.set(0.04, 0.06, 0.004); base.add(lamp);
      hitbox(piv, 0.06, 0.07, 0.06, 0, 0.12, 0.03);
      plate(base, 'GEAR', 0, -0.095, 0.002, 0.06, 0);
      rec.down = () => { this.click(); it.set(it.get() ? 0 : 1); this.g.audio.thud?.(0.15); };
      rec.tip = () => `Landing gear: ${it.options[it.get()]} — click to move the handle`;
      rec.update = (dt) => { piv.rotation.x = damp(piv.rotation.x, it.get() ? 0.5 : -0.5, 10, dt); const tr = h.transit ? h.transit() : false; lamp.material.emissive.setHex(tr ? 0xff2010 : 0); };
    } else if (h.kind === 'wheel') {
      // ship's helm: drag around the rim to turn
      const base = new THREE.Group(); base.position.copy(pos); base.rotation.x = -0.35; root.add(base);
      const ped = cy(0.05, 0.08, 0.7, M.frame, 12, root); ped.position.set(pos.x, pos.y - 0.42, pos.z - 0.05);
      const wheel = new THREE.Group(); base.add(wheel); const R = 0.2;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.014, 10, 40), M.brass); rim.castShadow = true; wheel.add(rim);
      const hub = cy(0.035, 0.035, 0.04, M.brass, 14, wheel); hub.rotation.x = PI / 2;
      for (let i = 0; i < 8; i++) { const a = i * PI / 4; const sp = cy(0.007, 0.007, R + 0.075, std(0x6b4423, { roughness: 0.6 }), 6, wheel); sp.position.set(Math.cos(a) * (R + 0.075) / 2, Math.sin(a) * (R + 0.075) / 2, 0); sp.rotation.z = a - PI / 2;
        const knob = cy(0.012, 0.016, 0.05, std(0x6b4423, { roughness: 0.6 }), 8, wheel); knob.position.set(Math.cos(a) * (R + 0.09), Math.sin(a) * (R + 0.09), 0); knob.rotation.z = a - PI / 2; }
      const hb = hitbox(wheel, R * 2.6, R * 2.6, 0.06, 0, 0, 0); rec.wheelObj = wheel; rec.center = base;
      rec.down = () => { this.click(); const sc = this.screenOf(base); this.drag = { rec, kind: 'turn', sc, a: Math.atan2(this.cursor.y - sc.y, this.cursor.x - sc.x), start: it.get() }; };
      rec.turn = (ang) => { const d = this.drag; let da = ang - d.a; da = Math.atan2(Math.sin(da), Math.cos(da)); d.a = ang; d.start = clamp(d.start + da / 2.6 * 35 * (h.k || 1), it.min, it.max); this.setLever(it, d.start); };
      rec.wheel = (d) => this.setLever(it, it.get() + d * 2.5);
      rec.tip = () => `Helm — rudder ${it.fmt ? it.fmt(it.get()) : it.get().toFixed(0)} · drag around the wheel or scroll`;
      rec.update = (dt) => { wheel.rotation.z = damp(wheel.rotation.z, -(it.get() / 35) * 2.6, 14, dt); };
      rec.cursor = 'grab';
    } else if (h.kind === 'telegraph') {
      // engine order telegraph: brass drum with a handle across the orders
      const base = new THREE.Group(); base.position.copy(pos); base.rotation.order = 'YXZ'; base.rotation.x = -0.3; if (h.rotY) base.rotation.y = h.rotY; base.scale.setScalar(h.scale || 1); root.add(base);
      const col = cy(0.03, 0.045, 0.7, M.brass, 14, root); col.position.set(pos.x, pos.y - 0.42, pos.z - 0.02);
      const drum = cy(0.17, 0.17, 0.08, M.brass, 32, base); drum.rotation.x = PI / 2;
      const face = canvasTexture(512, 512); rec.face = face; const n = it.options.length;
      const fm = new THREE.Mesh(new THREE.CircleGeometry(0.155, 40), new THREE.MeshStandardMaterial({ map: face.t, roughness: 0.4, emissiveMap: face.t, emissive: 0xffffff, emissiveIntensity: 0.15 })); fm.position.z = 0.041; base.add(fm);
      const piv = new THREE.Group(); piv.position.z = 0.05; base.add(piv);
      const arm = bx(0.016, 0.2, 0.012, M.brass, 0, 0.1, 0.0, piv); const knob = cy(0.02, 0.02, 0.07, M.brass, 12, piv); knob.position.set(0, 0.2, 0.03); knob.rotation.x = PI / 2;
      const ang = (i) => (-0.5 + i / (n - 1)) * 4.2; rec.ang = ang;
      hitbox(base, 0.38, 0.38, 0.08, 0, 0, 0.04);
      rec.drawFace = () => { const c = face.ctx; c.fillStyle = '#f2ead6'; c.beginPath(); c.arc(256, 256, 256, 0, 7); c.fill(); c.strokeStyle = '#2a2016'; c.lineWidth = 6; c.stroke();
        c.save(); c.translate(256, 256); for (let i = 0; i < n; i++) { const a = ang(i); c.save(); c.rotate(a); const sel = i === it.get(); const ok = !it.allowed || it.allowed(i);
          c.fillStyle = sel ? '#b3261e' : ok ? '#1f1a12' : '#9a917e'; c.font = `700 ${n > 7 ? 21 : 26}px ${FONT}`; c.textAlign = 'center'; c.translate(0, -168); String(it.options[i]).split(' ').forEach((wd, k, arr) => c.fillText(wd, 0, (k - (arr.length - 1) / 2) * 22)); c.restore();
          c.strokeStyle = '#2a2016'; c.lineWidth = 3; c.beginPath(); c.moveTo(Math.sin(a) * 215, -Math.cos(a) * 215); c.lineTo(Math.sin(a) * 245, -Math.cos(a) * 245); c.stroke(); }
        c.fillStyle = '#1f1a12'; c.font = `700 26px ${FONT}`; c.textAlign = 'center'; c.fillText('ENGINE ORDER', 0, 70); c.restore(); face.t.needsUpdate = true; };
      rec.drawFace();
      rec.down = (hitLocal) => { this.click(); this.stepSelect(it, hitLocal && hitLocal.x > 0 ? 1 : -1); this.g.audio.beep(1250, 0.15, 0.08); rec.drawFace(); };
      rec.wheel = (d) => { this.stepSelect(it, d); rec.drawFace(); };
      rec.tip = () => `Engine telegraph: ${it.options[it.get()]} — click left / right side or scroll`;
      rec.update = (dt) => { piv.rotation.z = damp(piv.rotation.z, -ang(it.get()), 10, dt); if ((rec.t = (rec.t || 0) + 1) % 15 === 0) rec.drawFace(); };
    } else if (h.kind === 'grip') {
      // mech weapon grip: follows the torso aim, trigger fires
      const base = new THREE.Group(); base.position.copy(pos); root.add(base);
      bx(0.12, 0.05, 0.2, M.paint, 0, -0.03, 0, base);
      const piv = new THREE.Group(); base.add(piv);
      const shaft = cy(0.014, 0.016, 0.12, M.black, 10, piv); shaft.position.y = 0.06;
      const g2 = cy(0.026, 0.022, 0.12, M.rubber, 12, piv); g2.position.set(0, 0.17, 0); g2.rotation.x = 0.3;
      const trig = bx(0.012, 0.03, 0.014, M.red, 0, 0.16, -0.035, piv);
      rec.passive = true; hitbox(piv, 0.07, 0.2, 0.07, 0, 0.12, 0);
      rec.tip = () => h.tip || 'Weapon grip — aim with the cursor, left click fires';
      rec.update = (dt) => { const s = h.get ? h.get() : { x: 0, y: 0 }; piv.rotation.x = damp(piv.rotation.x, -s.y * 0.35, 12, dt); piv.rotation.z = damp(piv.rotation.z, -s.x * 0.35, 12, dt); trig.position.z = -0.035 + (this.g.input.mouse.b[0] && this.lmb === 'world' ? 0.008 : 0); };
    } else if (h.kind === 'pedals') {
      const base = new THREE.Group(); base.position.copy(pos); root.add(base);
      rec.ped = [-1, 1].map((s) => { const p = new THREE.Group(); p.position.x = s * 0.16; base.add(p); bx(0.08, 0.14, 0.02, M.frame, 0, 0.07, 0, p).rotation.x = -0.4; return p; });
      rec.passive = true;
      rec.update = (dt) => { const y = h.get ? h.get() : 0; rec.ped[0].position.z = damp(rec.ped[0].position.z, y * 0.04, 12, dt); rec.ped[1].position.z = damp(rec.ped[1].position.z, -y * 0.04, 12, dt); };
    }
    this.controls.push(rec);
  }
  // screen polygon above the glareshield: the HUD symbology is only visible through the windscreen
  hudClip() {
    if (!this.active || !this.panelBody) return null;
    const P = this.cp, pts = [];
    for (const x of [-(P.w / 2 + 0.12), P.w / 2 + 0.12]) { _v.set(x, P.h / 2 + 0.058, 0.19); this.panelBody.localToWorld(_v); _v.project(this.cam); if (_v.z > 1 || _v.z < -1) return null; pts.push({ x: (_v.x * 0.5 + 0.5) * innerWidth, y: (-_v.y * 0.5 + 0.5) * innerHeight }); }
    pts.sort((a, b) => a.x - b.x); const [a, b] = pts; const k = (b.y - a.y) / (b.x - a.x || 1);
    return [[0, 0], [innerWidth, 0], [innerWidth, b.y + (innerWidth - b.x) * k], [0, a.y - a.x * k]];
  }
  screenOf(obj) { obj.getWorldPosition(_v); _v.project(this.cam); return { x: (_v.x * 0.5 + 0.5) * innerWidth, y: (-_v.y * 0.5 + 0.5) * innerHeight }; }

  // ------------------------------------------------------------------ instrument panel (canvas instruments)
  instruments(root, S) {
    const P = this.cp; const tex = canvasTexture(1536, 864); this.inst = tex;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(P.w, P.h), new THREE.MeshStandardMaterial({ map: tex.t, emissiveMap: tex.t, emissive: 0xffffff, emissiveIntensity: S.glass === 'glass' ? 0.55 : 0.32, roughness: 0.55, metalness: 0.1 }));
    face.receiveShadow = true; this.panelBody.add(face);
    const px = (x, y) => new THREE.Vector3(x / 1536 * P.w - P.w / 2, P.h / 2 - y / 864 * P.h, 0);
    this.instLayout = { dials: [128, 384, 640, 896, 1152, 1408].map((x) => ({ x, y: 742, r: 104 })), adi: { x: 768, y: 192, r: 162 }, hsi: { x: 768, y: 505, r: 118 }, mfdL: [14, 14, 484, 484], mfdR: [1038, 14, 484, 484] };
    const L = this.instLayout;
    const bezel = (x, y, r) => { const t = new THREE.Mesh(new THREE.TorusGeometry(r / 1536 * P.w, 0.0055, 8, 40), this.mats.black); t.position.copy(px(x, y)); t.position.z = 0.003; t.castShadow = true; this.panelBody.add(t);
      const gl = new THREE.Mesh(new THREE.CircleGeometry(r / 1536 * P.w, 32), this.mats.glass); gl.position.copy(px(x, y)); gl.position.z = 0.0045; this.panelBody.add(gl); };
    for (const d of L.dials) bezel(d.x, d.y, d.r + 4); bezel(L.adi.x, L.adi.y, L.adi.r + 4); bezel(L.hsi.x, L.hsi.y, L.hsi.r + 4);
    // MFD bezels with push buttons along the bottom
    const mfd = (r, buttons) => {
      const [x, y, w, h] = r; const c = px(x + w / 2, y + h / 2); const W = w / 1536 * P.w, H = h / 864 * P.h;
      for (const [dx, dy, ww, hh] of [[0, H / 2 + 0.006, W + 0.024, 0.012], [0, -H / 2 - 0.006, W + 0.024, 0.012], [W / 2 + 0.006, 0, 0.012, H], [-W / 2 - 0.006, 0, 0.012, H]]) bx(ww, hh, 0.012, this.mats.black, c.x + dx, c.y + dy, 0.006, this.panelBody);
      buttons.forEach((b, i) => {
        const g = new THREE.Group(); g.position.set(c.x + (i - (buttons.length - 1) / 2) * 0.034, c.y - H / 2 + 0.006, 0.012); this.panelBody.add(g);
        const rec = { it: { label: b.label }, picks: [] }; const m = bx(0.02, 0.012, 0.008, std(0x3a3d40, { roughness: 0.5 }), 0, 0, 0, g); m.userData.ctl = rec; this.picks.push(m); rec.picks.push(m);
        rec.down = () => { this.click(); b.act(); }; rec.tip = () => b.label; rec.update = () => {}; this.controls.push(rec);
      });
    };
    mfd(L.mfdL, [{ label: 'MFD page: status', act: () => { this.mfdPage = 0; } }, { label: 'MFD page: procedure checklist', act: () => { this.mfdPage = 1; } }]);
    mfd(L.mfdR, [{ label: 'Map range −', act: () => { this.mapRange = Math.max(1500, this.mapRange / 2); } }, { label: 'Map range +', act: () => { this.mapRange = Math.min(24000, this.mapRange * 2); } }]);
  }
  drawInstruments() {
    const v = this.v, S = this.S, { ctx: c, t } = this.inst, L = this.instLayout;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = S.paint; c.fillRect(0, 0, 1536, 864);
    // screws
    c.fillStyle = 'rgba(0,0,0,.45)'; for (const [x, y] of [[8, 8], [1528, 8], [8, 856], [1528, 856], [500, 600], [1036, 600]]) { c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); }
    // attitude & heading from the airframe
    const q = v.root.quaternion, f = _v.set(0, 0, 1).applyQuaternion(q); _e.setFromQuaternion(q, 'YXZ');
    const pitch = -_e.x, roll = _e.z, hdg = ((-Math.atan2(f.x, f.z) / DEG) % 360 + 360) % 360;
    this.adi(c, L.adi, pitch, roll, S); this.hsi(c, L.hsi, hdg, S);
    const dials = this.spec.dials ? this.spec.dials() : [];
    L.dials.forEach((d, i) => { if (dials[i]) this.dial(c, d, dials[i], S); });
    // MFDs
    this.mfdLeft(c, L.mfdL, S); this.mfdRight(c, L.mfdR, S, hdg);
    // annunciators from the warning lines + master caution
    const lines = (this.g.hud.captured || []).slice(0, 8); const anyWarn = lines.some((l) => l[2]);
    for (let i = 0; i < 8; i++) { const l = lines[i]; const x = 20 + (i % 4) * 118, y = 512 + Math.floor(i / 4) * 52; c.fillStyle = l && l[2] ? '#ff5a28' : '#14171a'; c.fillRect(x, y, 112, 44); c.strokeStyle = '#000'; c.lineWidth = 3; c.strokeRect(x, y, 112, 44);
      if (l) { c.fillStyle = l[2] ? '#fff2e0' : '#4b5157'; c.font = `700 16px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(l[0]).slice(0, 12), x + 56, y + 23); } }
    const blink = anyWarn && Math.floor(this.g.time * 2.5) % 2 === 0;
    c.fillStyle = blink ? '#ffb020' : '#2a2416'; c.fillRect(1044, 512, 200, 96); c.strokeStyle = '#000'; c.lineWidth = 4; c.strokeRect(1044, 512, 200, 96);
    c.fillStyle = blink ? '#1a1000' : '#5a4c2a'; c.font = `700 26px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('MASTER', 1144, 545); c.fillText('CAUTION', 1144, 577);
    // clock
    const tm = this.g.time; const hh = Math.floor(tm / 3600 + 9) % 24, mm = Math.floor(tm / 60) % 60, ss = Math.floor(tm) % 60;
    c.fillStyle = '#0a0b0c'; c.fillRect(1260, 512, 260, 96); c.fillStyle = '#ffb34a'; c.font = `700 40px ${FONT}`; c.fillText(`${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`, 1390, 562);
    // name plate
    c.fillStyle = S.text; c.globalAlpha = 0.65; c.font = `600 18px ${FONT}`; c.fillText(v.name.toUpperCase(), 768, 846); c.globalAlpha = 1;
    t.needsUpdate = true;
  }
  adi(c, { x, y, r }, pitch, roll, S) {
    c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.clip(); c.translate(x, y); c.rotate(-roll);
    const k = r / 0.6; const off = clamp(pitch, -1.2, 1.2) * k;
    const glass = S.glass === 'glass';
    c.fillStyle = glass ? '#1d5fa8' : '#2f78c4'; c.fillRect(-r * 2, -r * 3 + off, r * 4, r * 3); c.fillStyle = glass ? '#6b4423' : '#7a4f26'; c.fillRect(-r * 2, off, r * 4, r * 3);
    c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.moveTo(-r * 2, off); c.lineTo(r * 2, off); c.stroke();
    c.lineWidth = 2; c.fillStyle = '#fff'; c.font = `600 18px ${FONT}`; c.textAlign = 'right'; c.textBaseline = 'middle';
    for (let p = -60; p <= 60; p += 10) { if (!p) continue; const yy = off - p * DEG * k; if (Math.abs(yy) > r) continue; const w = p % 20 ? 28 : 56; c.beginPath(); c.moveTo(-w, yy); c.lineTo(w, yy); c.stroke(); if (!(p % 20)) { c.fillText(Math.abs(p), -w - 6, yy); } }
    c.restore();
    // roll scale + fixed aircraft symbol
    c.save(); c.translate(x, y); c.strokeStyle = '#fff'; c.lineWidth = 3;
    for (const a of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) { const aa = a * DEG - PI / 2; const r1 = r - (a % 30 ? 12 : 22); c.beginPath(); c.moveTo(Math.cos(aa) * r, Math.sin(aa) * r); c.lineTo(Math.cos(aa) * r1, Math.sin(aa) * r1); c.stroke(); }
    c.save(); c.rotate(-roll); c.fillStyle = '#ffcf3a'; c.beginPath(); c.moveTo(0, -r + 24); c.lineTo(-10, -r + 42); c.lineTo(10, -r + 42); c.fill(); c.restore();
    c.strokeStyle = '#ffb21e'; c.lineWidth = 7; c.beginPath(); c.moveTo(-90, 0); c.lineTo(-34, 0); c.lineTo(-18, 16); c.moveTo(90, 0); c.lineTo(34, 0); c.lineTo(18, 16); c.stroke();
    c.fillStyle = '#ffb21e'; c.beginPath(); c.arc(0, 0, 6, 0, 7); c.fill();
    c.restore();
  }
  hsi(c, { x, y, r }, hdg, S) {
    c.save(); c.translate(x, y); c.fillStyle = '#0b0c0d'; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
    c.rotate(-hdg * DEG); c.strokeStyle = '#e8e8e0'; c.fillStyle = '#e8e8e0'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let a = 0; a < 360; a += 5) { c.save(); c.rotate(a * DEG); c.lineWidth = a % 10 ? 1.5 : 3; c.beginPath(); c.moveTo(0, -r + 4); c.lineTo(0, -r + (a % 10 ? 14 : 22)); c.stroke();
      if (!(a % 30)) { c.font = `700 ${a % 90 ? 20 : 26}px ${FONT}`; c.fillStyle = a % 90 ? '#e8e8e0' : '#ffcf3a'; c.fillText(a % 90 ? String(a / 10) : 'NESW'[a / 90], 0, -r + 40); } c.restore(); }
    c.restore(); c.save(); c.translate(x, y);
    c.fillStyle = '#ffb21e'; c.beginPath(); c.moveTo(0, -r - 2); c.lineTo(-9, -r - 16); c.lineTo(9, -r - 16); c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.moveTo(0, -26); c.lineTo(0, 30); c.moveTo(-26, -2); c.lineTo(26, -2); c.moveTo(-11, 24); c.lineTo(11, 24); c.stroke();
    c.fillStyle = '#000'; c.fillRect(-40, 34, 80, 32); c.fillStyle = '#ffcf3a'; c.font = `700 24px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(Math.round(hdg) % 360).padStart(3, '0'), 0, 51);
    c.restore();
  }
  dial(c, { x, y, r }, d, S) {
    const a0 = 135 * DEG, sweep = 270 * DEG, fr = (val) => clamp((val - d.min) / (d.max - d.min), 0, 1);
    c.save(); c.translate(x, y);
    const gr = c.createRadialGradient(0, -r * 0.3, r * 0.1, 0, 0, r); gr.addColorStop(0, '#1f2224'); gr.addColorStop(1, '#08090a'); c.fillStyle = gr; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
    const band = (from, to, col) => { c.strokeStyle = col; c.lineWidth = 9; c.beginPath(); c.arc(0, 0, r - 12, a0 + fr(from) * sweep, a0 + fr(to) * sweep); c.stroke(); };
    if (d.green) band(d.green[0], d.green[1], '#2fbf4a'); if (d.amber) band(d.amber[0], d.amber[1], '#e8a51c'); if (d.red) band(d.red[0], d.red[1], '#d8321e');
    const n = d.ticks || 10; c.strokeStyle = '#eceae0'; c.fillStyle = '#eceae0'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let i = 0; i <= n * 2; i++) { const a = a0 + i / (n * 2) * sweep, major = i % 2 === 0; c.lineWidth = major ? 3 : 1.5; c.beginPath(); c.moveTo(Math.cos(a) * (r - 4), Math.sin(a) * (r - 4)); c.lineTo(Math.cos(a) * (r - (major ? 20 : 12)), Math.sin(a) * (r - (major ? 20 : 12))); c.stroke();
      if (major && (n <= 6 || i % 4 === 0)) { const val = d.min + i / (n * 2) * (d.max - d.min); c.font = `600 16px ${FONT}`; c.fillText(d.tick ? d.tick(val) : String(Math.round(val)), Math.cos(a) * (r - 36), Math.sin(a) * (r - 36)); } }
    c.font = `700 15px ${FONT}`; c.fillStyle = S.text; c.fillText(d.label, 0, -r * 0.32); if (d.unit) { c.font = `500 13px ${FONT}`; c.fillStyle = '#9da3a6'; c.fillText(d.unit, 0, -r * 0.32 + 17); }
    // digital readout
    c.fillStyle = '#000'; c.fillRect(-42, r * 0.38, 84, 26); c.fillStyle = d.hot ? '#ff6a3a' : '#9dffb0'; c.font = `700 18px ${FONT}`; c.fillText(d.fmt ? d.fmt(d.v) : String(Math.round(d.v)), 0, r * 0.38 + 14);
    const a = a0 + fr(d.v) * sweep; c.rotate(a); c.fillStyle = '#f5f5ee'; c.beginPath(); c.moveTo(-14, -4); c.lineTo(r - 16, -1.5); c.lineTo(r - 16, 1.5); c.lineTo(-14, 4); c.fill();
    c.restore(); c.fillStyle = '#2b2e31'; c.beginPath(); c.arc(x, y, 9, 0, 7); c.fill();
  }
  mfdLeft(c, [x, y, w, h], S) {
    c.fillStyle = '#040605'; c.fillRect(x, y, w, h); const col = this.v.hudColor || '#9dffb0';
    c.font = `700 22px ${FONT}`; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    if (this.mfdPage === 1 && this.v.checklist) {
      c.fillStyle = col; c.fillText('PROCEDURE', x + 18, y + 36); let first = true;
      this.v.checklist().forEach(([t, ok], i) => { const yy = y + 78 + i * 40; const next = !ok && first; if (next) first = false;
        c.fillStyle = ok ? 'rgba(157,255,176,.45)' : next ? '#ffffff' : '#7f8a84'; c.font = `${next ? 700 : 600} 20px ${FONT}`; c.fillText((ok ? '✓ ' : next ? '▸ ' : '  ') + t, x + 18, yy); });
    } else {
      c.fillStyle = col; c.fillText('STATUS', x + 18, y + 36);
      (this.g.hud.captured || []).forEach((l, i) => { const yy = y + 80 + i * 36; c.fillStyle = l[2] ? '#ff6a4a' : col; c.font = `600 20px ${FONT}`; c.textAlign = 'left'; c.fillText(l[0], x + 18, yy); c.textAlign = 'right'; c.fillText(l[1], x + w - 18, yy); });
      c.textAlign = 'left';
    }
    c.fillStyle = '#7f8a84'; c.font = `600 15px ${FONT}`; c.textAlign = 'center'; c.fillText('STAT', x + w / 2 - 49, y + h - 20); c.fillText('CHK', x + w / 2 + 19, y + h - 20); c.textAlign = 'left';
  }
  mfdRight(c, [x, y, w, h], S, hdg) {
    c.fillStyle = '#040605'; c.fillRect(x, y, w, h); const hud = this.g.hud, mm = hud.capturedMap, col = this.v.hudColor || '#9dffb0';
    if (mm) { const old = hud.ctx; hud.ctx = c; c.save(); hud.minimap(x + w / 2, y + h / 2 - 6, h - 60, mm.heading, col, this.mapRange, true); c.restore(); hud.ctx = old; }
    c.fillStyle = col; c.font = `700 20px ${FONT}`; c.textAlign = 'left'; c.fillText('MAP', x + 16, y + 30); c.textAlign = 'right'; c.fillText((this.mapRange / 1000).toFixed(1) + ' km', x + w - 16, y + 30);
    c.fillStyle = '#7f8a84'; c.font = `600 15px ${FONT}`; c.textAlign = 'center'; c.fillText('RNG−', x + w / 2 - 49, y + h - 20); c.fillText('RNG+', x + w / 2 + 19, y + h - 20); c.textAlign = 'left';
  }
  // labels, section boxes and small bar gauges on the side panels
  redrawWings(force) {
    if (!this.wings) return; this._wt = (this._wt || 0) + 1; if (!force && this._wt % 8) return;
    const S = this.S;
    for (const wr of this.wings) {
      const { ctx: c, c: cv, t } = wr.tex; const sx = cv.width / wr.W, sy = cv.height / wr.H; const X = (x) => (x + wr.W / 2) * sx, Y = (y) => (wr.H / 2 - y) * sy;
      c.fillStyle = S.paint; c.fillRect(0, 0, cv.width, cv.height);
      c.strokeStyle = S.text; c.globalAlpha = 0.55; c.lineWidth = 2;
      for (const b of wr.boxes) { c.strokeRect(X(b.x0), Y(b.y0) + 4, X(b.x1) - X(b.x0), Y(b.y1) - Y(b.y0) - 6); }
      c.globalAlpha = 1; c.font = `700 19px ${FONT}`; c.textAlign = 'left'; c.textBaseline = 'middle';
      for (const b of wr.boxes) { const tw = c.measureText(b.title.toUpperCase()).width; c.fillStyle = S.paint; c.fillRect(X(b.x0) + 10, Y(b.y0) - 6, tw + 12, 20); c.fillStyle = S.text; c.fillText(b.title.toUpperCase(), X(b.x0) + 16, Y(b.y0) + 4); }
      for (const cell of wr.cells) {
        const it = cell.it, cx = X(cell.x), top = Y(cell.y + cell.h / 2), bot = Y(cell.y - cell.h / 2); c.textAlign = 'center';
        c.fillStyle = S.text; c.font = `600 17px ${FONT}`; c.fillText(it.label.toUpperCase().slice(0, 16), cx, top + 14);
        let st = '';
        if (it.t === 'switch') { const on = !!it.get(); c.font = `700 14px ${FONT}`; c.fillStyle = on ? '#ffd24a' : S.text; c.globalAlpha = on ? 1 : 0.55; c.fillText(it.on || 'ON', cx, top + 46); c.fillStyle = !on ? '#ffd24a' : S.text; c.globalAlpha = !on ? 1 : 0.55; c.fillText(it.off || 'OFF', cx, bot - 16); c.globalAlpha = 1; c.fillStyle = S.text; }
        else if (it.t === 'lever' || it.t === 'hslider') st = it.fmt ? it.fmt(it.get()) : it.get().toFixed(0);
        else if (it.t === 'select') { st = it.options[it.get()]; const r = cell.rec; const n = it.options.length; c.font = `600 12px ${FONT}`;
          it.options.forEach((o, i) => { if (n > 5 && i % 2 && i !== it.get()) return; const a = r.ang(i); c.fillStyle = i === it.get() ? '#ffd24a' : S.text; c.fillText(o.slice(0, 6), cx + Math.sin(a) * 52, Y(cell.y - cell.h * 0.04) - Math.cos(a) * 40); }); c.fillStyle = S.text; st = ''; }
        else if (it.t === 'gauge') { const v = clamp(it.get(), 0, 1); const gx = cx - cell.w * sx * 0.4, gw = cell.w * sx * 0.8, gy = Y(cell.y) - 10; c.fillStyle = '#060707'; c.fillRect(gx, gy, gw, 22); c.fillStyle = it.hot && it.hot(it.get()) ? '#ff5a3a' : '#4fe07a'; c.fillRect(gx + 2, gy + 2, (gw - 4) * v, 18); st = it.fmt ? it.fmt(it.get()) : Math.round(it.get() * 100) + '%'; }
        else if (it.t === 'pips') { c.font = `600 12px ${FONT}`; it.cols.forEach((co, ci) => c.fillText(co.label, cx + (ci - (it.cols.length - 1) / 2) * 0.04 * sx, bot - 30)); }
        if (st) { c.font = `700 15px ${FONT}`; c.fillStyle = '#ffd24a'; c.fillText(String(st).slice(0, 14), cx, bot - 14); }
      }
      t.needsUpdate = true;
    }
  }

  // ================================================================== input
  pickAt(x, y) {
    this.ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.cam);
    const hits = this.ray.intersectObjects(this.picks, false);
    const h = hits[0]; if (!h) return null;
    const local = h.object.worldToLocal(h.point.clone());
    return { rec: h.object.userData.ctl, obj: h.object, local };
  }
  overInterior(x, y) {
    this.ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); this.ray.setFromCamera(this.ndc, this.cam);
    const hit = this.ray.intersectObject(this.root, true).find((h) => h.object.isMesh && h.object.material && h.object.material.visible !== false && !h.object.material.transparent);
    return !!hit;
  }
  onDown(e) {
    if (!this.active) return;
    this.cursor = { x: e.clientX, y: e.clientY, in: true };
    if (e.button === 0) {
      const p = this.pickAt(e.clientX, e.clientY);
      if (p && p.rec && !p.rec.passive) { this.lmb = 'ui'; this.uiRec = p.rec; this.down0 = { x: e.clientX, y: e.clientY }; p.rec.down && p.rec.down(p.local, p.obj); }
      else if (this.overInterior(e.clientX, e.clientY)) this.lmb = 'ui';
      else if (this.spec.yoke) { this.lmb = 'yoke'; this.yokeStart(); }
      else this.lmb = 'world';
      this.lastDown = this.lmb;
    } else if (e.button === 2) {
      this.rmb = { x: e.clientX, y: e.clientY, moved: 0, trigger: this.lmb === 'yoke' };
      this.el.style.cursor = this.rmb.trigger ? 'crosshair' : 'move';
    } else if (e.button === 1) { e.preventDefault(); const v = this.v; v.lookYaw = 0; v.lookPitch = this.S.pitch || 0; }
  }
  yokeStart() { this.yoke.held = true; this.yoke.x0 = this.cursor.x - this.yoke.x * innerHeight * 0.22; this.yoke.y0 = this.cursor.y - this.yoke.y * innerHeight * 0.22; this.el.style.cursor = 'grabbing'; }
  onMove(e) {
    const dx = e.clientX - this.cursor.x, dy = e.clientY - this.cursor.y;
    this.cursor = { x: e.clientX, y: e.clientY, in: e.target === this.el };
    if (!this.active) return;
    if (this.drag) {
      const d = this.drag;
      if (d.kind === 'slide') { d.dx = (d.dx || 0) + dx; d.dy = (d.dy || 0) + dy; d.rec.slide(d.dx, d.dy); }
      else if (d.kind === 'turn') d.rec.turn(Math.atan2(e.clientY - d.sc.y, e.clientX - d.sc.x));
    }
    if (this.rmb && !this.rmb.trigger) {
      this.rmb.moved += Math.abs(dx) + Math.abs(dy);
      if (this.rmb.moved > 4) {
        const v = this.v, k = 0.0042 * (this.g.camera.fov / 70);
        if (this.spec.look === 'aim') { v.aimYaw -= dx * k; v.aimPitch = clamp(v.aimPitch - dy * k, -0.6, 0.7); }
        else { v.lookYaw = clamp(v.lookYaw - dx * k, -2.7, 2.7); v.lookPitch = clamp(v.lookPitch - dy * k, -1.3, 1.25); }
      }
    }
  }
  onUp(e) {
    if (e.button === 0) {
      if (this.uiRec && this.uiRec.up) this.uiRec.up();
      this.uiRec = null; this.drag = null; this.lmb = null; this.yoke.held = false;
    } else if (e.button === 2 && this.rmb) {
      if (!this.rmb.trigger && this.rmb.moved <= 4 && this.active) this.altClick = true;
      this.rmb = null;
    }
  }
  onWheel(e) {
    if (!this.active) return; e.preventDefault();
    const d = -Math.sign(e.deltaY); const p = this.pickAt(e.clientX, e.clientY);
    if (p && p.rec && p.rec.wheel) { p.rec.wheel(d); this.click(); this.redrawWings(true); return; }
    const v = this.v; v.fov0 = v.fov0 || v.fov; v.fov = clamp(v.fov - d * 5, v.fov0 * 0.4, v.fov0 * 1.2);
  }
  help() {
    const y = this.spec.yoke;
    return [['LMB on a control', 'Flip / press / drag it'], y ? ['LMB drag (view)', 'Fly: drag = stick (back = pull)'] : ['LMB (view)', 'Fire at the cursor'], y ? ['+ RMB while flying', 'Trigger (guns)'] : ['Cursor', 'Aim'], ['RMB drag', 'Look around'], ['RMB click', 'Missile / secondary'],
      ['Wheel', 'Zoom · turn the knob under cursor'], ['MMB', 'Reset view'], ...(this.spec.help || [])];
  }
  yokeStick(dead = 0.03) {
    const f = (v) => { const a = Math.abs(v); if (a < dead) return 0; const t = Math.min(1, (a - dead) / (1 - dead)); return Math.sign(v) * (t * 0.45 + t * t * 0.55); };
    return { x: f(this.yoke.x), y: f(this.yoke.y) };
  }

  // before the vehicle update: hover, yoke, and a filtered mouse for the vehicle
  pre(dt, input) {
    if (!this.active) { this.tip.hidden = true; if (this.hover && this.hover.edge) this.hover.edge.visible = false; this.hover = null; return; }
    const cur = this.cursor; this.uiOver = false;
    // yoke deflection
    if (this.yoke.held) { this.yoke.x = clamp((cur.x - this.yoke.x0) / (innerHeight * 0.22), -1, 1); this.yoke.y = clamp((cur.y - this.yoke.y0) / (innerHeight * 0.22), -1, 1); }
    else { this.yoke.x = damp(this.yoke.x, 0, 6, dt); this.yoke.y = damp(this.yoke.y, 0, 6, dt); if (Math.abs(this.yoke.x) < 0.002) this.yoke.x = 0; if (Math.abs(this.yoke.y) < 0.002) this.yoke.y = 0; }
    // hover
    let hov = null, tipText = '';
    if (cur.in && !this.yoke.held && !this.drag && !this.rmb) {
      const p = this.pickAt(cur.x, cur.y); if (p && p.rec) { hov = p.rec; tipText = p.rec.tip ? p.rec.tip(p.obj) : p.rec.it?.label || ''; }
      this.uiOver = !!hov || this.overInterior(cur.x, cur.y);
    } else if (this.drag || this.uiRec) { hov = this.uiRec || this.drag.rec; tipText = hov.tip ? hov.tip() : ''; this.uiOver = true; }
    if (hov !== this.hover) { if (this.hover && this.hover.edge) this.hover.edge.visible = false; if (hov && hov.edge && !hov.passive) hov.edge.visible = true; this.hover = hov; }
    if (tipText) { this.tip.hidden = false; this.tip.textContent = tipText; const tw = this.tip.offsetWidth; this.tip.style.left = Math.min(innerWidth - tw - 8, cur.x + 16) + 'px'; this.tip.style.top = Math.max(8, cur.y - 34) + 'px'; } else this.tip.hidden = true;
    if (!this.yoke.held && !this.rmb && !this.drag) this.el.style.cursor = hov && !hov.passive ? (hov.cursor || (hov.grab ? 'grab' : 'pointer')) : this.spec.yoke && !this.uiOver ? 'grab' : 'default';
    // filtered mouse: the vehicle only sees clicks meant for the world, and the stick trigger
    this.saved = { b: input.mouse.b, hit: input.mouse.hit, inView: input.inView };
    const rb = input.mouse.b, rh = input.mouse.hit; const yokeV = !!this.spec.yoke;
    const trig = yokeV && this.lmb === 'yoke' && !!this.rmb && rb[2];
    const world = !yokeV && this.lmb === 'world';
    input.mouse.b = [world && rb[0] || trig || (yokeV && this.spec.triggerKey && input.down(this.spec.triggerKey)), false, false];
    input.mouse.hit = [(!yokeV && this.lastDown === 'world' && rh[0]) || (trig && rh[2]), false, this.altClick];
    this.altClick = false;
    input.inView = cur.in && !this.uiOver && this.lmb !== 'ui';
  }
  post(input) { if (this.saved) { input.mouse.b = this.saved.b; input.mouse.hit = this.saved.hit; input.inView = this.saved.inView; this.saved = null; } }

  // after the camera: follow the airframe, light, animate and redraw
  sync(dt) {
    if (!this.active) return;
    const v = this.v, g = this.g, gc = g.camera;
    v.anchor.updateWorldMatrix(true, false); this.holder.matrix.copy(v.anchor.matrixWorld); this.holder.matrixWorldNeedsUpdate = true;
    this.cam.position.copy(gc.position); this.cam.quaternion.copy(gc.quaternion);
    if (this.cam.fov !== gc.fov || this.cam.aspect !== gc.aspect) { this.cam.fov = gc.fov; this.cam.aspect = gc.aspect; this.cam.updateProjectionMatrix(); }
    const w = g.world; this.scene.environment = w.scene.environment; this.scene.environmentIntensity = (w.scene.environmentIntensity ?? 1) * 0.9;
    const hp = _v.setFromMatrixPosition(v.anchor.matrixWorld);
    this.sun.color.copy(w.sun.color); this.sun.intensity = w.sun.intensity * (w.isSpace ? 0.8 : 1.0);
    this.sun.target.position.copy(hp); this.sun.position.copy(hp).addScaledVector(w.sunDir, 4);
    this.hemi.intensity = w.isSpace ? 0.15 : 0.75;
    this.flood.position.copy(hp); this.flood.intensity = w.isSpace ? 0.9 : 0.15;
    for (const r of this.controls) if (r.update) r.update(dt);
    this._it = (this._it || 0) + 1; if (this._it % 2 === 0) this.drawInstruments();
    this.redrawWings(false);
  }
}
