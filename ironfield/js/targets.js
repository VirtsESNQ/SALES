import * as THREE from 'three';
import { metal, glow, box, cyl, rand, clamp, ballisticAngle, shadowAll } from './util.js';

class Target {
  constructor(g, kind, obj, o) {
    this.g = g; this.kind = kind; this.obj = obj; this.pos = obj.position; this.vel = new THREE.Vector3();
    this.radius = o.radius; this.maxHp = this.hp = o.hp; this.hostile = !!o.hostile; this.alive = true; this.name = o.name;
    this.home = obj.position.clone(); this.t = rand(0, 100); this.cd = rand(2, 5); this.respawn = 0; this.air = !!o.air;
    this.update = o.update; this.data = o.data || {};
  }
  takeDamage(d) {
    if (!this.alive) return; this.hp -= d;
    if (this.hp <= 0) {
      this.alive = false; this.obj.visible = false; this.respawn = 25; this.g.score++;
      this.g.fx.explosion(this.pos.clone(), this.air ? 1.6 : 2.2, { space: this.g.world.isSpace });
      this.g.audio.explosion(this.g.camera.position.distanceTo(this.pos), 1.5);
      this.g.hud.message(`${this.name} destroyed`, 2);
    }
  }
}

export class Targets {
  constructor(g) { this.g = g; this.list = []; this.group = new THREE.Group(); }
  attach(scene, world) {
    scene.add(this.group);
    for (const t of this.list) this.group.remove(t.obj);
    this.list.length = 0;
    if (world.isSpace) this.populateSpace(world); else this.populateEarth(world);
    if (this.g.kind === 'battleship') this.populateArmada(world);
  }
  add(kind, obj, o) { const t = new Target(this.g, kind, obj, o); this.group.add(obj); this.list.push(t); return t; }

  // fire at the player with lead / ballistic compensation
  shoot(t, from, type, speed, dmg, spread, grav = 0) {
    const g = this.g, P = g.player; if (!P || !P.alive || P.peaceful) return; // the battleship's enemies never open fire
    const d = P.pos.distanceTo(from); const tof = d / speed;
    const aim = P.pos.clone().addScaledVector(P.vel, tof);
    const dir = aim.sub(from);
    if (grav) { const R = Math.hypot(dir.x, dir.z); const a = ballisticAngle(speed, R, dir.y, grav); if (a === null) return; dir.y = Math.tan(a) * R; }
    dir.normalize(); dir.x += rand(-spread, spread); dir.y += rand(-spread, spread); dir.z += rand(-spread, spread); dir.normalize();
    g.proj.fire({ pos: from, vel: dir.multiplyScalar(speed), type, owner: 'enemy', damage: dmg, grav, splash: type === 'shell' ? 5 : 0, life: 8 });
    g.fx.muzzle(from, type === 'shell' ? 3 : 1.2);
    g.audio.shot(type === 'shell' ? 'cannon' : type === 'laser' ? 'laser' : 'gun', g.camera.position.distanceTo(from), 0.5);
  }

  populateEarth(w) {
    const camo = metal(0x55583f, { metalness: 0.35, roughness: 0.7 }), dark = metal(0x2d2f28, { metalness: 0.5 }), red = metal(0xa8322a, { metalness: 0.2 });
    // armoured vehicles patrolling the plains
    const spots = [[1300, 700], [-700, -400], [900, -1300], [-1500, 900], [200, 1500], [1500, -400], [-300, 1100], [1100, 1300]];
    for (const [x, z] of spots) {
      if (w.heightAt(x, z) < 4) continue;
      const o = new THREE.Group();
      const hull = box(4, 1.6, 7.5, camo, 0, 1.3, 0, o); box(4.6, 1, 7.8, dark, 0, 0.6, 0, o);
      const tur = new THREE.Group(); tur.position.y = 2.5; o.add(tur);
      box(2.8, 1.1, 3.4, camo, 0, 0, -0.2, tur); const gun = cyl(0.14, 0.18, 4.5, dark, 8, tur, 'z'); gun.position.set(0, 0.1, 3.4);
      shadowAll(o); o.position.set(x, w.heightAt(x, z), z);
      this.add('tank', o, { radius: 4.5, hp: 140, hostile: true, name: 'Armoured vehicle', data: { tur, cx: x, cz: z, r: rand(60, 160), dir: Math.random() < 0.5 ? 1 : -1 },
        update(dt) {
          const d = this.data; this.t += dt * 4 / d.r * d.dir;
          const nx = d.cx + Math.cos(this.t) * d.r, nz = d.cz + Math.sin(this.t) * d.r;
          const ny = w.heightAt(nx, nz);
          if (ny > 1) { this.vel.set(nx - this.pos.x, ny - this.pos.y, nz - this.pos.z).divideScalar(Math.max(dt, 1e-3)); this.pos.set(nx, ny, nz); }
          this.obj.rotation.y = Math.atan2(-Math.sin(this.t) * d.dir, Math.cos(this.t) * d.dir);
          const P = this.g.player; if (!P || !P.alive) return;
          const to = P.pos.clone().sub(this.pos); const dist = to.length();
          d.tur.rotation.y = Math.atan2(to.x, to.z) - this.obj.rotation.y;
          this.cd -= dt;
          if (dist < 1300 && this.cd <= 0 && P.pos.y - this.pos.y < 600) { this.cd = rand(5, 8); const m = new THREE.Vector3(0, 2.7, 0).add(this.pos).addScaledVector(to.normalize(), 5); this.g.targets.shoot(this, m, 'shell', 260, 14, 0.008, 9.81); }
        } });
    }
    // practice targets near the airbase
    for (let i = 0; i < 6; i++) {
      const x = 860 + i * 45, z = 260 + (i % 2) * 40, h = w.heightAt(x, z);
      const o = new THREE.Group(); box(0.4, 6, 0.4, dark, -2.2, 3, 0, o); box(0.4, 6, 0.4, dark, 2.2, 3, 0, o);
      const face = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 0.3, 32).rotateX(Math.PI / 2), red); face.position.y = 6; o.add(face);
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 0.35, 32).rotateX(Math.PI / 2), metal(0xeeeeee, { metalness: 0 })); ring.position.y = 6; o.add(ring);
      const bull = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.4, 24).rotateX(Math.PI / 2), red); bull.position.y = 6; o.add(bull);
      shadowAll(o); o.position.set(x, h, z); o.rotation.y = -0.6;
      this.add('board', o, { radius: 3.5, hp: 30, name: 'Practice target', update() {} });
    }
    // drones orbiting the island
    for (let i = 0; i < 7; i++) {
      const o = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.35, 7, 10).rotateX(Math.PI / 2), metal(0x8a9096, { metalness: 0.6 })); o.add(body);
      box(10, 0.15, 1.6, metal(0x7a8086), 0, 0, 0.2, o); box(3.5, 0.12, 0.9, metal(0x7a8086), 0, 0, -3, o); box(0.12, 1.4, 0.9, metal(0x7a8086), 0, 0.6, -3, o);
      const prop = box(2.4, 0.08, 0.2, dark, 0, 0, -3.6, o); o.add(new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), glow(0xff3020, 6)).translateX(5));
      shadowAll(o);
      const cx = rand(-1800, 1800), cz = rand(-1800, 1800), alt = rand(380, 900), r = rand(500, 1100);
      o.position.set(cx + r, alt, cz);
      this.add('drone', o, { radius: 5.5, hp: 45, hostile: true, air: true, name: 'Hostile drone', data: { cx, cz, alt, r, prop, sp: rand(55, 80) },
        update(dt) {
          const d = this.data; this.t += dt * d.sp / d.r; d.prop.rotation.z += dt * 60;
          const nx = d.cx + Math.cos(this.t) * d.r, nz = d.cz + Math.sin(this.t) * d.r, ny = d.alt + Math.sin(this.t * 3) * 40;
          this.vel.set(nx - this.pos.x, ny - this.pos.y, nz - this.pos.z).divideScalar(Math.max(dt, 1e-3));
          this.pos.set(nx, ny, nz); this.obj.lookAt(this.pos.x + this.vel.x, this.pos.y + this.vel.y, this.pos.z + this.vel.z); this.obj.rotateZ(-0.45);
          const P = this.g.player; if (!P || !P.alive) return;
          this.cd -= dt; const dist = P.pos.distanceTo(this.pos);
          if (dist < 750 && this.cd <= 0) { this.cd = rand(0.7, 1.6); this.g.targets.shoot(this, this.pos.clone(), 'bullet', 700, 3, 0.012); }
        } });
    }
    // fast attack craft at sea
    for (let i = 0; i < 5; i++) {
      const o = new THREE.Group();
      const hull = box(5, 2.2, 22, metal(0x5c6670, { metalness: 0.4 }), 0, 0.6, 0, o); box(3.6, 2.8, 6, metal(0x707a84), 0, 3, -2, o);
      const tur = new THREE.Group(); tur.position.set(0, 2.3, 6); o.add(tur); cyl(1, 1.1, 1, dark, 12, tur); cyl(0.1, 0.12, 3, dark, 6, tur, 'z').position.set(0, 0.3, 1.5);
      shadowAll(o);
      const cx = rand(-1200, 1800), cz = rand(3200, 4000), r = rand(250, 600);
      o.position.set(cx + r, 0, cz);
      this.add('boat', o, { radius: 9, hp: 160, hostile: true, name: 'Fast attack craft', data: { cx, cz, r, tur, sp: rand(10, 16) },
        update(dt) {
          const d = this.data; this.t += dt * d.sp / d.r;
          const nx = d.cx + Math.cos(this.t) * d.r, nz = d.cz + Math.sin(this.t) * d.r;
          this.vel.set(nx - this.pos.x, 0, nz - this.pos.z).divideScalar(Math.max(dt, 1e-3));
          this.pos.set(nx, w.waveHeight(nx, nz) - 0.3, nz); this.obj.rotation.y = Math.atan2(this.vel.x, this.vel.z);
          this.obj.rotation.z = Math.sin(this.g.world.time * 1.3 + this.t) * 0.05; this.obj.rotation.x = Math.sin(this.g.world.time * 0.9) * 0.03;
          if (Math.random() < dt * 8) this.g.fx.smoke(new THREE.Vector3(0, 0, -11).applyQuaternion(this.obj.quaternion).add(this.pos), new THREE.Vector3(0, 1, 0), 1.2, 2, 0xf4f8fa, 0.5);
          const P = this.g.player; if (!P || !P.alive) return;
          const to = P.pos.clone().sub(this.pos); d.tur.rotation.y = Math.atan2(to.x, to.z) - this.obj.rotation.y;
          this.cd -= dt; if (to.length() < 1600 && this.cd <= 0) { this.cd = rand(3, 6); this.g.targets.shoot(this, this.pos.clone().add(new THREE.Vector3(0, 3, 0)), 'shell', 320, 10, 0.006, 9.81); }
        } });
    }
  }

  populateSpace(w) {
    const hullM = metal(0x7d2a2a, { metalness: 0.7, roughness: 0.35 }), dark = metal(0x2a2c32, { metalness: 0.8 });
    for (let i = 0; i < 8; i++) {
      const o = new THREE.Group();
      const b = new THREE.Mesh(new THREE.OctahedronGeometry(3, 0), hullM); b.scale.set(1, 0.5, 2.2); o.add(b);
      for (const s of [-1, 1]) { const wing = box(0.4, 7, 5, dark, s * 4, 0, -1, o); wing.rotation.z = s * 0.3; }
      o.add(new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 6), glow(0xff4030, 8)).translateZ(-6.5));
      shadowAll(o);
      const axis = new THREE.Vector3(rand(-0.4, 0.4), 1, rand(-0.4, 0.4)).normalize();
      const center = new THREE.Vector3(rand(-600, 600), rand(-200, 200), rand(-1500, -400)), r = rand(500, 1100);
      const base = new THREE.Vector3(1, 0, 0).cross(axis).normalize();
      o.position.copy(center).addScaledVector(base, r);
      this.add('fighter', o, { radius: 7, hp: 70, hostile: true, air: true, name: 'Raider', data: { axis, center, r, base, sp: rand(90, 140), wob: rand(0, 6) },
        update(dt) {
          const d = this.data; this.t += dt * d.sp / d.r;
          const p = d.base.clone().applyAxisAngle(d.axis, this.t).multiplyScalar(d.r).add(d.center);
          p.addScaledVector(d.axis, Math.sin(this.t * 2.3 + d.wob) * 120);
          this.vel.copy(p).sub(this.pos).divideScalar(Math.max(dt, 1e-3)); this.pos.copy(p);
          this.obj.lookAt(p.clone().add(this.vel)); this.obj.rotateZ(Math.sin(this.t * 3) * 0.6);
          const P = this.g.player; if (!P || !P.alive) return;
          this.cd -= dt; const dist = P.pos.distanceTo(this.pos);
          if (dist < 1100 && this.cd <= 0) { this.cd = rand(0.5, 1.4); this.g.targets.shoot(this, this.pos.clone(), 'laser', 1200, 4, 0.01); }
        } });
    }
    for (let i = 0; i < 10; i++) {
      const o = new THREE.Group(); box(8, 8, 16, metal([0xc58a2a, 0x3a6a8a, 0x8a8a8a][i % 3], { metalness: 0.5 }), 0, 0, 0, o);
      for (let k = -1; k <= 1; k++) box(8.4, 8.4, 0.6, dark, 0, 0, k * 6, o);
      shadowAll(o); o.position.set(rand(-700, 700), rand(-150, 150), rand(-700, 200));
      const spin = new THREE.Vector3(rand(-0.2, 0.2), rand(-0.2, 0.2), rand(-0.2, 0.2));
      this.add('pod', o, { radius: 9, hp: 60, name: 'Cargo container', data: { spin }, update(dt) { this.obj.rotation.x += this.data.spin.x * dt; this.obj.rotation.y += this.data.spin.y * dt; } });
    }
  }

  // a big enemy fleet for the flying battleship to fight (they never shoot back)
  populateArmada(w) {
    const hullM = metal(0x4c5258, { metalness: 0.55, roughness: 0.5 }), dark = metal(0x25282c, { metalness: 0.6 }), red = metal(0x8a2c24, { metalness: 0.4 });
    const lamp = (o, x, y, z) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1.6, 8, 6), glow(0xff3020, 8)); m.position.set(x, y, z); o.add(m); };
    if (!w.isSpace) {
      // cruisers circling the island out at sea
      for (let i = 0, n = 0; i < 40 && n < 6; i++) {
        const a = rand(0, Math.PI * 2), r = rand(3000, 4200), x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (w.heightAt(x, z) > -6) continue; n++;
        const o = new THREE.Group(); box(14, 8, 90, hullM, 0, 2, 0, o); box(10, 3, 30, hullM, 0, 6, 34, o).rotation.x = 0.03; box(10, 10, 22, hullM, 0, 11, -4, o); box(6, 8, 6, dark, 0, 20, -4, o);
        for (const zz of [28, -32]) { const tt = new THREE.Group(); tt.position.set(0, 8, zz); o.add(tt); box(7, 3, 7, dark, 0, 1.5, 0, tt); for (const bx of [-1.2, 1.2]) cyl(0.35, 0.45, 9, dark, 8, tt, 'z').position.set(bx, 2, zz > 0 ? 5 : -5); }
        lamp(o, 0, 25, -4); shadowAll(o); o.position.set(x, 0, z);
        this.add('cruiser', o, { radius: 45, hp: 2500, hostile: true, name: 'Enemy cruiser', data: { a, r, sp: rand(8, 13) / r },
          update(dt) { const d = this.data; d.a += dt * d.sp; const nx = Math.cos(d.a) * d.r, nz = Math.sin(d.a) * d.r; this.vel.set(nx - this.pos.x, 0, nz - this.pos.z).divideScalar(Math.max(dt, 1e-3)); this.pos.set(nx, w.waveHeight(nx, nz) - 1, nz); this.obj.rotation.y = Math.atan2(this.vel.x, this.vel.z); this.obj.rotation.z = Math.sin(w.time * 0.6 + d.a * 9) * 0.03; } });
      }
      // sky fortresses: slow heavy airships at high altitude
      for (let i = 0; i < 4; i++) {
        const o = new THREE.Group(); const body = new THREE.Mesh(new THREE.CapsuleGeometry(18, 70, 8, 16).rotateX(Math.PI / 2), hullM); o.add(body);
        box(70, 3, 18, dark, 0, 0, -10, o); for (const s of [-1, 1]) { const p = cyl(7, 7, 12, dark, 14, o, 'z'); p.position.set(s * 36, 0, -16); const disc = new THREE.Mesh(new THREE.CircleGeometry(6, 16), glow(0xff7030, 4)); disc.position.set(s * 36, 0, -22.1); disc.rotation.y = Math.PI; o.add(disc); }
        box(10, 12, 24, red, 0, 18, 0, o); lamp(o, 0, 26, 0); shadowAll(o);
        const cx = rand(-2500, 2500), cz = rand(-2500, 2500), alt = rand(1500, 2600), r = rand(900, 1600);
        o.position.set(cx + r, alt, cz);
        this.add('fortress', o, { radius: 60, hp: 4000, hostile: true, air: true, name: 'Sky fortress', data: { cx, cz, alt, r, sp: rand(25, 40) },
          update(dt) { const d = this.data; this.t += dt * d.sp / d.r; const nx = d.cx + Math.cos(this.t) * d.r, nz = d.cz + Math.sin(this.t) * d.r, ny = d.alt + Math.sin(this.t * 2) * 30;
            this.vel.set(nx - this.pos.x, ny - this.pos.y, nz - this.pos.z).divideScalar(Math.max(dt, 1e-3)); this.pos.set(nx, ny, nz); this.obj.rotation.y = Math.atan2(this.vel.x, this.vel.z); } });
      }
      // escort drone swarm
      for (let i = 0; i < 16; i++) {
        const o = new THREE.Group(); const b = new THREE.Mesh(new THREE.ConeGeometry(2, 9, 6).rotateX(Math.PI / 2), red); o.add(b); box(14, 0.4, 3, dark, 0, 0, -1, o); shadowAll(o);
        const cx = rand(-3000, 3000), cz = rand(-3000, 4000), alt = rand(300, 1600), r = rand(300, 900);
        o.position.set(cx + r, alt, cz);
        this.add('drone', o, { radius: 8, hp: 60, hostile: true, air: true, name: 'Strike drone', data: { cx, cz, alt, r, sp: rand(70, 110) },
          update(dt) { const d = this.data; this.t += dt * d.sp / d.r; const nx = d.cx + Math.cos(this.t) * d.r, nz = d.cz + Math.sin(this.t) * d.r, ny = d.alt + Math.sin(this.t * 3) * 60;
            this.vel.set(nx - this.pos.x, ny - this.pos.y, nz - this.pos.z).divideScalar(Math.max(dt, 1e-3)); this.pos.set(nx, ny, nz); this.obj.lookAt(nx + this.vel.x, ny + this.vel.y, nz + this.vel.z); } });
      }
    } else {
      // dreadnoughts holding station around the space station
      for (let i = 0; i < 4; i++) {
        const o = new THREE.Group(); const b = new THREE.Mesh(new THREE.OctahedronGeometry(30, 0), red); b.scale.set(1.2, 0.6, 4); o.add(b);
        box(110, 6, 30, dark, 0, 0, -30, o); box(16, 22, 40, hullM, 0, 18, -20, o); for (const s of [-1, 1]) { box(20, 20, 50, hullM, s * 55, 0, -40, o); const g = new THREE.Mesh(new THREE.CircleGeometry(8, 16), glow(0xff5030, 6)); g.position.set(s * 55, 0, -65.1); g.rotation.y = Math.PI; o.add(g); }
        lamp(o, 0, 30, -20); shadowAll(o);
        const a = i / 4 * Math.PI * 2 + 0.4, r = rand(1600, 2600), center = new THREE.Vector3(0, rand(-300, 300), -900);
        o.position.set(Math.cos(a) * r, center.y, -900 + Math.sin(a) * r);
        this.add('dread', o, { radius: 90, hp: 6000, hostile: true, air: true, name: 'Dreadnought', data: { a, r, center, sp: rand(15, 25) / r },
          update(dt) { const d = this.data; d.a += dt * d.sp; const nx = d.center.x + Math.cos(d.a) * d.r, nz = d.center.z + Math.sin(d.a) * d.r; this.vel.set(nx - this.pos.x, 0, nz - this.pos.z).divideScalar(Math.max(dt, 1e-3)); this.pos.set(nx, d.center.y, nz); this.obj.lookAt(nx + this.vel.x, d.center.y, nz + this.vel.z); } });
      }
      // a swarm of extra raiders
      for (let i = 0; i < 12; i++) {
        const o = new THREE.Group(); const b = new THREE.Mesh(new THREE.OctahedronGeometry(4, 0), red); b.scale.set(1, 0.5, 2.2); o.add(b); for (const s of [-1, 1]) box(0.5, 9, 6, dark, s * 5, 0, -1, o); o.add(new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), glow(0xff4030, 8)).translateZ(-8)); shadowAll(o);
        const axis = new THREE.Vector3(rand(-0.5, 0.5), 1, rand(-0.5, 0.5)).normalize(), center = new THREE.Vector3(rand(-1500, 1500), rand(-400, 400), rand(-2500, 1500)), r = rand(400, 1000), base = new THREE.Vector3(1, 0, 0).cross(axis).normalize();
        o.position.copy(center).addScaledVector(base, r);
        this.add('fighter', o, { radius: 9, hp: 80, hostile: true, air: true, name: 'Raider', data: { axis, center, r, base, sp: rand(100, 160) },
          update(dt) { const d = this.data; this.t += dt * d.sp / d.r; const p = d.base.clone().applyAxisAngle(d.axis, this.t).multiplyScalar(d.r).add(d.center); this.vel.copy(p).sub(this.pos).divideScalar(Math.max(dt, 1e-3)); this.pos.copy(p); this.obj.lookAt(p.clone().add(this.vel)); } });
      }
    }
  }

  update(dt) {
    for (const t of this.list) {
      if (!t.alive) { t.respawn -= dt; if (t.respawn <= 0) { t.alive = true; t.hp = t.maxHp; t.obj.visible = true; t.held = false; t.stun = 0; } continue; }
      if (t.held) continue; // locked in a tractor beam
      if (t.stun > 0) { t.stun -= dt; if (t.air && !this.g.world.isSpace) { t.pos.y = Math.max(t.pos.y - 15 * dt, 60); } if (Math.random() < dt * 4) this.g.fx.sparks(t.pos, 4, 0x88ccff); continue; } // EMP
      t.update(dt);
    }
  }
}
