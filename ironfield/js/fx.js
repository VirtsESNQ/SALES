import * as THREE from 'three';
import { radialTexture, rand, segPointDist, clamp, canvasTex } from './util.js';

// ---------------------------------------------------------------- particles
export class FX {
  constructor() {
    this.group = new THREE.Group();
    this.tex = {
      soft: radialTexture([[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,0.5)'], [1, 'rgba(255,255,255,0)']]),
      smoke: canvasTex(128, 128, (ctx, w) => {
        for (let i = 0; i < 18; i++) { const x = w / 2 + rand(-22, 22), y = w / 2 + rand(-22, 22), r = rand(20, 44); const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(255,255,255,0.32)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, w); }
      }),
      fire: radialTexture([[0, 'rgba(255,255,230,1)'], [0.25, 'rgba(255,200,90,0.9)'], [0.6, 'rgba(240,90,20,0.4)'], [1, 'rgba(120,20,0,0)']]),
    };
    this.pool = []; this.active = [];
    for (let i = 0; i < 900; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.soft, transparent: true, depthWrite: false }));
      s.visible = false; this.group.add(s); this.pool.push({ s, vel: new THREE.Vector3() });
    }
    this.lights = [];
    for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xffaa55, 0, 300, 1.6); this.group.add(l); this.lights.push({ l, life: 0, max: 1, I: 0 }); }
  }
  attach(scene) { scene.add(this.group); this.clear(); }
  clear() { for (const p of this.active) { p.s.visible = false; this.pool.push(p); } this.active.length = 0; }
  spawn(pos, o) {
    const p = this.pool.pop(); if (!p) return;
    p.s.visible = true; p.s.position.copy(pos);
    const m = p.s.material; m.map = this.tex[o.tex || 'soft']; m.color.set(o.color ?? 0xffffff);
    m.blending = o.add ? THREE.AdditiveBlending : THREE.NormalBlending; m.opacity = o.opacity ?? 1; m.rotation = rand(0, 6.28);
    p.vel.copy(o.vel || new THREE.Vector3());
    p.life = 0; p.max = o.life || 1; p.s0 = o.size || 1; p.s1 = o.size1 ?? p.s0 * 2; p.o0 = m.opacity; p.drag = o.drag ?? 1; p.grav = o.grav ?? 0; p.spin = rand(-1, 1) * (o.spin ?? 0.5);
    p.fadeIn = o.fadeIn || 0;
    p.s.scale.setScalar(p.s0); this.active.push(p);
  }
  flash(pos, intensity = 60, life = 0.25, color = 0xffaa55) {
    const L = this.lights.reduce((a, b) => (a.life / a.max > b.life / b.max || a.I === 0 ? a : b));
    const l = this.lights.find((x) => x.I === 0) || L;
    l.l.position.copy(pos); l.l.color.set(color); l.I = intensity; l.life = 0; l.max = life; l.l.intensity = intensity;
  }
  explosion(pos, scale = 1, opts = {}) {
    const v = new THREE.Vector3();
    for (let i = 0; i < 14 * Math.min(scale, 3); i++) { v.randomDirection().multiplyScalar(rand(6, 22) * scale); v.y = Math.abs(v.y) * 0.8; this.spawn(pos, { tex: 'fire', add: true, vel: v.clone(), life: rand(0.35, 0.8), size: 3 * scale, size1: 9 * scale, drag: 3.5 }); }
    for (let i = 0; i < 12 * Math.min(scale, 3); i++) { v.randomDirection().multiplyScalar(rand(2, 10) * scale); v.y = Math.abs(v.y) + 3 * scale; this.spawn(pos, { tex: 'smoke', color: opts.space ? 0x6a6a70 : 0x2d2a28, opacity: 0.85, vel: v.clone(), life: rand(2, 5) * Math.sqrt(scale), size: 4 * scale, size1: 18 * scale, drag: 1.2, grav: opts.space ? 0 : -1.5 }); }
    for (let i = 0; i < 20; i++) { v.randomDirection().multiplyScalar(rand(30, 90) * Math.sqrt(scale)); this.spawn(pos, { add: true, color: 0xffcc77, vel: v.clone(), life: rand(0.4, 1.3), size: 0.6, size1: 0.1, drag: 0.6, grav: opts.space ? 0 : 9.8 }); }
    this.flash(pos, 120 * scale, 0.35);
  }
  splash(pos, scale = 1) {
    const v = new THREE.Vector3();
    for (let i = 0; i < 26 * scale; i++) { v.set(rand(-1, 1) * 5 * scale, rand(12, 30) * Math.sqrt(scale), rand(-1, 1) * 5 * scale); this.spawn(pos, { tex: 'smoke', color: 0xf2f6f8, opacity: 0.85, vel: v.clone(), life: rand(1.2, 2.6), size: 2 * scale, size1: 7 * scale, drag: 0.6, grav: 14 }); }
    for (let i = 0; i < 6; i++) { v.set(rand(-3, 3), 1, rand(-3, 3)); this.spawn(pos, { tex: 'smoke', color: 0xe8eef0, opacity: 0.6, vel: v.clone(), life: 3, size: 4 * scale, size1: 14 * scale, drag: 1 }); }
  }
  dust(pos, scale = 1, color = 0x8a7c66) {
    const v = new THREE.Vector3();
    for (let i = 0; i < 8 * scale; i++) { v.set(rand(-6, 6), rand(1, 5), rand(-6, 6)).multiplyScalar(scale); this.spawn(pos, { tex: 'smoke', color, opacity: 0.55, vel: v.clone(), life: rand(1.5, 3), size: 2 * scale, size1: 8 * scale, drag: 1.4 }); }
  }
  sparks(pos, n = 8, color = 0xffd08a) {
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) { v.randomDirection().multiplyScalar(rand(10, 40)); this.spawn(pos, { add: true, color, vel: v.clone(), life: rand(0.2, 0.5), size: 0.4, size1: 0.05, grav: 9.8 }); }
    this.spawn(pos, { add: true, tex: 'fire', life: 0.12, size: 2.5, size1: 4 });
  }
  muzzle(pos, size = 1.5, color = 0xffd9a0) { this.spawn(pos, { add: true, tex: 'fire', color, life: 0.06, size, size1: size * 1.6 }); }
  smoke(pos, vel, size = 1.5, life = 2, color = 0xbbbbbb, opacity = 0.5) { this.spawn(pos, { tex: 'smoke', color, opacity, vel, life, size, size1: size * 4, drag: 0.8 }); }
  update(dt) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i]; p.life += dt; const t = p.life / p.max;
      if (t >= 1) { p.s.visible = false; this.active[i] = this.active[this.active.length - 1]; this.active.pop(); this.pool.push(p); continue; }
      p.vel.multiplyScalar(Math.exp(-p.drag * dt)); p.vel.y -= p.grav * dt;
      p.s.position.addScaledVector(p.vel, dt);
      p.s.scale.setScalar(p.s0 + (p.s1 - p.s0) * Math.sqrt(t));
      p.s.material.opacity = p.o0 * (1 - t) * (p.fadeIn ? Math.min(1, p.life / p.fadeIn) : 1);
      p.s.material.rotation += p.spin * dt;
    }
    for (const L of this.lights) { if (L.I > 0) { L.life += dt; const k = 1 - L.life / L.max; if (k <= 0) { L.I = 0; L.l.intensity = 0; } else L.l.intensity = L.I * k * k; } }
  }
}

// ---------------------------------------------------------------- projectiles
const GEO = {
  bullet: new THREE.BoxGeometry(0.12, 0.12, 7),
  shell: new THREE.BoxGeometry(0.35, 0.35, 4),
  laser: new THREE.BoxGeometry(0.35, 0.35, 26),
  rocket: new THREE.CylinderGeometry(0.1, 0.1, 1.6, 6).rotateX(Math.PI / 2),
  missile: new THREE.CylinderGeometry(0.17, 0.17, 3, 8).rotateX(Math.PI / 2),
};
const MAT = {
  bullet: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3, 1.4), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
  ebullet: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.2, 0.8), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
  shell: new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.5, 0.8), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
  laser: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 3, 5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
  elaser: new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.6, 0.8), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
  missile: new THREE.MeshStandardMaterial({ color: 0xd8d8d2, metalness: 0.5, roughness: 0.4 }),
};

export class Projectiles {
  constructor(game) { this.g = game; this.list = []; this.group = new THREE.Group(); this.tmp = new THREE.Vector3(); this.prev = new THREE.Vector3(); }
  attach(scene) { scene.add(this.group); this.clear(); }
  clear() { for (const p of this.list) this.group.remove(p.mesh); this.list.length = 0; }
  fire(o) {
    const type = o.type || 'bullet';
    const matKey = (o.owner === 'enemy' && (type === 'bullet' || type === 'laser')) ? 'e' + type : type;
    const mesh = new THREE.Mesh(GEO[type], MAT[matKey] || MAT[type]);
    mesh.position.copy(o.pos);
    const p = { type, mesh, vel: o.vel.clone(), owner: o.owner || 'player', damage: o.damage ?? 5, splash: o.splash ?? 0, life: o.life ?? 4, grav: o.grav ?? 0, target: o.target || null,
      turn: o.turn ?? 0, accel: o.accel ?? 0, maxSpeed: o.maxSpeed ?? 0, age: 0, smokeT: 0, boost: o.boost ?? 0, scale: o.scale || 1 };
    if (type === 'missile' || type === 'rocket') { const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.g.fx.tex.fire, blending: THREE.AdditiveBlending, depthWrite: false })); f.scale.setScalar(type === 'missile' ? 2.4 : 1.4); f.position.z = -1.8; mesh.add(f); }
    mesh.scale.setScalar(p.scale);
    this.orient(p); this.group.add(mesh); this.list.push(p); return p;
  }
  orient(p) { this.tmp.copy(p.mesh.position).add(p.vel); p.mesh.lookAt(this.tmp); }
  update(dt) {
    const g = this.g, world = g.world, fx = g.fx;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]; p.age += dt; p.life -= dt;
      this.prev.copy(p.mesh.position);
      if (p.type === 'missile') {
        if (p.age < p.boost) { /* straight launch phase */ }
        else if (p.target && p.target.alive) {
          // proportional-ish pursuit with lead
          const tp = p.target.pos, tv = p.target.vel || this.tmp.set(0, 0, 0);
          const dist = tp.distanceTo(p.mesh.position), tgo = dist / Math.max(p.vel.length(), 50);
          const aim = new THREE.Vector3().copy(tp).addScaledVector(tv, tgo * 0.9).sub(p.mesh.position).normalize();
          const cur = p.vel.clone().normalize(); const ang = cur.angleTo(aim); const maxT = p.turn * dt;
          if (ang > 1e-4) { const axis = new THREE.Vector3().crossVectors(cur, aim).normalize(); cur.applyAxisAngle(axis, Math.min(ang, maxT)); }
          p.vel.copy(cur.multiplyScalar(p.vel.length()));
        }
        const sp = p.vel.length(); if (sp < p.maxSpeed) p.vel.multiplyScalar((sp + p.accel * dt) / sp);
        p.smokeT -= dt; if (p.smokeT <= 0) { p.smokeT = 0.025; fx.smoke(p.mesh.position, new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)), 0.9, 2.5, world.isSpace ? 0x9aa0aa : 0xdedede, 0.45); }
      } else if (p.type === 'rocket') {
        p.smokeT -= dt; if (p.smokeT <= 0) { p.smokeT = 0.03; fx.smoke(p.mesh.position, new THREE.Vector3(), 0.6, 1.5, 0xcfcfcf, 0.4); }
      }
      p.vel.y -= p.grav * dt;
      if (p.type !== 'bullet' && p.type !== 'laser' && world.isSpace === false) { const v2 = p.vel.lengthSq(); /* light air drag on shells */ if (p.type === 'shell') p.vel.multiplyScalar(1 - 0.00002 * Math.sqrt(v2) * dt); }
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.type !== 'laser') this.orient(p);
      const pos = p.mesh.position;
      let hit = null, hitPos = null;
      // vehicles / targets
      if (p.owner === 'player') {
        for (const t of g.targets.list) { if (!t.alive) continue; const r = t.radius + (p.type === 'missile' ? 3 : 0); if (segPointDist(this.prev, pos, t.pos) < r) { hit = t; hitPos = pos.clone(); break; } }
      } else if (g.player && g.player.alive) {
        if (segPointDist(this.prev, pos, g.player.pos) < g.player.radius) { hit = g.player; hitPos = pos.clone(); }
      }
      let ground = false, water = false;
      if (!hit) {
        if (!world.isSpace) {
          const gh = world.heightAt(pos.x, pos.z);
          if (gh >= 0 && pos.y < gh) { ground = true; hitPos = pos.clone(); hitPos.y = gh; }
          else if (gh < 0 && pos.y < world.waveHeight(pos.x, pos.z)) { water = true; hitPos = pos.clone(); }
          else for (const o of world.obstacles) { if (pos.y < o.top && (pos.x - o.x) ** 2 + (pos.z - o.z) ** 2 < o.r * o.r) { ground = true; hitPos = pos.clone(); break; } }
        } else {
          for (const a of world.asteroids) { const dx = pos.x - a.p.x, dy = pos.y - a.p.y, dz = pos.z - a.p.z; if (dx * dx + dy * dy + dz * dz < a.r * a.r) { ground = true; hitPos = pos.clone(); break; } }
        }
      }
      if (hit || ground || water || p.life <= 0) {
        if (hit) {
          hit.takeDamage(p.damage, this.prev);
          if (p.owner === 'player') g.hud.hitMarker(hit.alive ? 1 : 2);
        }
        if (hitPos) this.impact(p, hitPos, hit, water);
        else if (p.type === 'missile' || p.type === 'shell') this.impact(p, pos.clone(), null, false, true);
        this.group.remove(p.mesh); this.list.splice(i, 1);
      }
    }
  }
  impact(p, at, direct, water, air = false) {
    const g = this.g, fx = g.fx, s = p.splash;
    if (s > 0) {
      for (const t of (p.owner === 'player' ? g.targets.list : [g.player])) {
        if (!t || !t.alive || t === direct) continue; const d = t.pos.distanceTo(at);
        if (d < s + t.radius) t.takeDamage(p.damage * 0.6 * (1 - d / (s + t.radius)), at);
      }
    }
    const dist = g.camera.position.distanceTo(at);
    if (water) { fx.splash(at, p.type === 'shell' ? 2.2 : p.type === 'missile' ? 1.5 : 0.35); if (s > 0) g.audio.explosion(dist, 0.5); return; }
    if (s >= 6 || p.type === 'missile' || p.type === 'shell') { fx.explosion(at, clamp(s / 8, 0.6, 2.6), { space: g.world.isSpace }); g.audio.explosion(dist, s / 10); if (!air && !g.world.isSpace) fx.dust(at, 1.5); }
    else { fx.sparks(at, 6, p.type === 'laser' ? 0x88ddff : 0xffd08a); if (!direct && !g.world.isSpace) fx.dust(at, 0.4); }
  }
}
