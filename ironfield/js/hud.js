import * as THREE from 'three';
import { clamp } from './util.js';

export class HUD {
  constructor(g, canvas) {
    this.g = g; this.c = canvas; this.ctx = canvas.getContext('2d');
    this.msgs = []; this.hit = 0; this.hitKind = 1; this.dmg = 0; this.dmgDir = null; this.showHelp = true;
    this.v = new THREE.Vector3();
    this.resize(); addEventListener('resize', () => this.resize());
  }
  resize() { const d = Math.min(devicePixelRatio, 2); this.dpr = d; this.c.width = innerWidth * d; this.c.height = innerHeight * d; this.W = innerWidth; this.H = innerHeight; }
  message(t, dur = 3) { this.msgs.push({ t, life: dur }); if (this.msgs.length > 4) this.msgs.shift(); }
  hitMarker(k) { this.hit = 0.25; this.hitKind = k; }
  damage(from) { this.dmg = 1; this.dmgDir = from ? from.clone() : null; }
  // world -> screen; returns null if behind
  project(p) {
    const v = this.v.copy(p).project(this.g.camera);
    if (v.z > 1) return null;
    return { x: (v.x * 0.5 + 0.5) * this.W, y: (-v.y * 0.5 + 0.5) * this.H, z: v.z };
  }
  font(px, w = 600) { this.ctx.font = `${w} ${px}px "Chakra Petch", "Barlow", system-ui, sans-serif`; }
  text(t, x, y, align = 'left', col) { const c = this.ctx; if (col) c.fillStyle = col; c.textAlign = align; c.fillText(t, x, y); }
  bar(x, y, w, h, frac, col, label) {
    const c = this.ctx; c.strokeStyle = col; c.lineWidth = 1; c.strokeRect(x + 0.5, y + 0.5, w, h);
    c.fillStyle = col; c.fillRect(x + 2, y + 2, Math.max(0, (w - 3) * clamp(frac, 0, 1)), h - 3);
    if (label) { this.font(11, 600); this.text(label, x, y - 4, 'left'); }
  }
  panel(x, y, lines, col) {
    if (this.capture) { this.captured = lines; return; } // shown on the cockpit MFD instead
    const c = this.ctx; this.font(13, 600);
    const w = 230, h = lines.length * 18 + 12;
    c.fillStyle = 'rgba(8,12,10,0.42)'; c.fillRect(x, y, w, h);
    lines.forEach((l, i) => {
      const [k, v, warn] = Array.isArray(l) ? l : [l, ''];
      c.fillStyle = warn ? '#ff6a4a' : col; c.textAlign = 'left'; c.fillText(k, x + 10, y + 20 + i * 18);
      c.textAlign = 'right'; c.fillText(v, x + w - 10, y + 20 + i * 18);
    });
  }
  targets(col, range = 3000, lockT = null) {
    const c = this.ctx, g = this.g;
    for (const t of g.targets.list) {
      if (!t.alive) continue; const d = t.pos.distanceTo(g.camera.position); if (d > range) continue;
      const s = this.project(t.pos); if (!s) continue;
      const sz = clamp(900 / d * t.radius, 8, 60);
      c.strokeStyle = t === lockT ? '#ff4b3a' : (t.hostile ? col : 'rgba(255,255,255,0.7)'); c.lineWidth = t === lockT ? 2 : 1.2;
      const q = sz * 0.35;
      c.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.moveTo(s.x + sx * sz, s.y + sy * sz - sy * q); c.lineTo(s.x + sx * sz, s.y + sy * sz); c.lineTo(s.x + sx * sz - sx * q, s.y + sy * sz); }
      c.stroke();
      this.font(11, 600); c.fillStyle = c.strokeStyle; c.textAlign = 'center';
      c.fillText(d > 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m', s.x, s.y + sz + 13);
      c.fillStyle = 'rgba(0,0,0,0.4)'; c.fillRect(s.x - sz, s.y - sz - 7, sz * 2, 3); c.fillStyle = c.strokeStyle; c.fillRect(s.x - sz, s.y - sz - 7, sz * 2 * t.hp / t.maxHp, 3);
      if (t === lockT) { this.font(12, 700); c.fillText('LOCK', s.x, s.y - sz - 12); }
    }
  }
  minimap(x, y, size, heading, col, range = 3000, force = false) {
    if (this.capture && !force) { this.capturedMap = { heading }; return; }
    const w = this.g.world; if (!w.minimap) return;
    const c = this.ctx, P = this.g.player.pos, scale = size / range;
    c.save(); c.beginPath(); c.arc(x, y, size / 2, 0, 7); c.clip();
    c.fillStyle = '#0b1416'; c.fillRect(x - size / 2, y - size / 2, size, size);
    c.translate(x, y); c.rotate(heading);
    const mpp = w.size / w.minimap.width; const k = scale * mpp;
    c.globalAlpha = 0.85; c.imageSmoothingEnabled = true;
    c.drawImage(w.minimap, (-w.size / 2 - P.x) * scale, (-w.size / 2 - P.z) * scale, w.minimap.width * k, w.minimap.height * k);
    c.globalAlpha = 1;
    for (const t of this.g.targets.list) { if (!t.alive) continue; c.fillStyle = t.hostile ? '#ff5a3c' : '#e8e8e8'; c.fillRect((t.pos.x - P.x) * scale - 2, (t.pos.z - P.z) * scale - 2, 4, 4); }
    c.fillStyle = '#f2c230'; const r = w.resupply; if (r) c.fillRect((r.x - P.x) * scale - 3, (r.z - P.z) * scale - 3, 6, 6);
    c.restore();
    c.strokeStyle = col; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, size / 2, 0, 7); c.stroke();
    c.fillStyle = col; c.beginPath(); c.moveTo(x, y - 7); c.lineTo(x + 5, y + 5); c.lineTo(x - 5, y + 5); c.fill();
    this.font(11, 700); this.text('N', x - Math.sin(heading) * (size / 2 - 9), y + Math.cos(heading) * (size / 2 - 9) + 4, 'center');
  }
  draw(dt) {
    const c = this.ctx, g = this.g; c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, this.W, this.H);
    if (g.state !== 'play' || !g.player) return;
    const P = g.player;
    const ph = g.panel ? g.panel.height() : 0;
    const ck = g.cockpit && g.cockpit.active; this.capture = ck;
    const clip = ck && g.cockpit.hudClip();
    if (clip) { c.save(); c.beginPath(); clip.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.clip(); }
    P.drawHUD(this, this.W, this.H - ph); this.capture = false;
    if (clip) c.restore();
    if ((ck || P.showNextStep) && P.checklist && P.alive) { const nx = P.checklist().find((x) => !x[1]); if (nx) { this.font(14, 600); c.fillStyle = 'rgba(8,12,10,0.55)'; const t = 'NEXT STEP: ' + nx[0]; const tw = c.measureText(t).width; c.fillRect(this.W / 2 - tw / 2 - 12, 54, tw + 24, 26); this.text(t, this.W / 2, 72, 'center', '#ffd24a'); } }
    const col = P.hudColor || '#9dffb0';
    if (g.fade > 0) { g.fade -= dt * 0.7; c.fillStyle = `rgba(255,255,255,${Math.max(0, g.fade)})`; c.fillRect(0, 0, this.W, this.H); }
    // hit marker
    if (this.hit > 0) { this.hit -= dt; c.strokeStyle = this.hitKind === 2 ? '#ff4b3a' : '#ffffff'; c.lineWidth = 2; const x = this.W / 2, y = this.H / 2; c.beginPath(); for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { c.moveTo(x + a * 8, y + b * 8); c.lineTo(x + a * 16, y + b * 16); } c.stroke(); }
    // damage vignette
    if (this.dmg > 0) {
      this.dmg -= dt * 1.5; const gr = c.createRadialGradient(this.W / 2, this.H / 2, this.H * 0.35, this.W / 2, this.H / 2, this.H * 0.85);
      gr.addColorStop(0, 'rgba(255,0,0,0)'); gr.addColorStop(1, `rgba(200,20,10,${0.45 * Math.max(this.dmg, 0)})`); c.fillStyle = gr; c.fillRect(0, 0, this.W, this.H);
    }
    // messages
    this.font(16, 600); let my = 92;
    for (let i = this.msgs.length - 1; i >= 0; i--) { const m = this.msgs[i]; m.life -= dt; if (m.life <= 0) { this.msgs.splice(i, 1); continue; } c.globalAlpha = Math.min(1, m.life * 2); this.text(m.t, this.W / 2, my, 'center', '#ffffff'); my += 24; }
    c.globalAlpha = 1;
    // help
    if (this.showHelp) {
      const lines = [...(ck ? g.cockpit.help() : P.help), ['V', 'Cockpit / chase view'], ['`', 'Show / hide control panel'], ['H', 'Hide this list'], ['Tab', 'Vehicle select'], ['Esc', 'Pause'], ['Enter', 'Respawn']];
      this.font(12, 600); const w = 260, h = lines.length * 16 + 30, x = this.W - w - 14, y = 14;
      c.fillStyle = 'rgba(8,12,10,0.5)'; c.fillRect(x, y, w, h); c.fillStyle = col; this.font(13, 700); this.text('CONTROLS', x + 10, y + 19);
      this.font(12, 500); lines.forEach(([k, v], i) => { this.text(k, x + 10, y + 38 + i * 16, 'left', col); this.text(v, x + 92, y + 38 + i * 16, 'left', 'rgba(255,255,255,0.85)'); });
    }
    this.font(12, 600); this.text(`KILLS ${g.score}   ${Math.round(1 / Math.max(g.fpsAvg, 1e-3))} FPS`, 14, this.H - 12, 'left', 'rgba(255,255,255,0.7)');
    if (!P.alive) { c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(0, 0, this.W, this.H); this.font(34, 700); this.text(P.deathText || 'DESTROYED', this.W / 2, this.H / 2 - 10, 'center', '#ff5a3c'); this.font(16, 500); this.text('Press Enter to respawn', this.W / 2, this.H / 2 + 22, 'center', '#fff'); }
  }
}
