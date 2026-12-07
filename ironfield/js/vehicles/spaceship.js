import * as THREE from 'three';
import { Vehicle } from './base.js';
import { metal, glow, glass, box, cyl, clamp, damp, approach, rand, DEG } from '../util.js';

const MASS = 22000;

export class Spaceship extends Vehicle {
  constructor(g) {
    super(g);
    this.name = 'SF-2 Lance starfighter'; this.radius = 8; this.maxHp = this.hp = 100; this.hudColor = '#7fe3ff'; this.fov = 75;
    this.q = new THREE.Quaternion(); this.w = new THREE.Vector3();
    this.mainPower = false; this.reactorOn = false; this.starting = false; this.spool = 0; this.thrusters = false; this.armed = false; this.boostHeld = false; this.fireMsl = false;
    this.vstick = new THREE.Vector2(); this.throttle = 0; this.fa = true; this.boost = 100; this.shield = 100; this.shieldDelay = 0;
    this.pips = { sys: 2, eng: 2, wep: 2 }; this.cap = 100; this.laserCD = 0; this.laserSide = 0; this.missiles = 8;
    this.lockCand = null; this.lockT = 0; this.locked = null; this.thrustVis = new THREE.Vector3(); this.docked = false;
    this.help = [['Cursor', 'Stick: pitch / yaw from centre'], ['Panel', 'Reactor, throttle, power, weapons'], ['I', 'Auto start'], ['W / S', 'Throttle (FA) / thrust'], ['A / D', 'Strafe'], ['Space / Ctrl', 'Vertical thrust'], ['Q / E', 'Roll'],
      ['Shift', 'Boost'], ['Z', 'Flight assist on / off'], ['X', 'Full stop'], ['Arrows', 'Power: ←SYS ↑ENG →WEP ↓reset'], ['LMB', 'Lasers'], ['RMB', 'Missile (lock)']];
    this.build();
  }
  build() {
    const R = this.root; const hull = metal(0xd4d7da, { metalness: 0.7, roughness: 0.32 }), dark = metal(0x30343a, { metalness: 0.8, roughness: 0.4 }), acc = metal(0x2b6f9c, { metalness: 0.6, roughness: 0.35 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.6, 12, 8).rotateX(Math.PI / 2), hull); body.scale.set(1.2, 0.7, 1); R.add(body);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.6, 4, 8).rotateX(Math.PI / 2), hull); nose.scale.set(1.2, 0.7, 1); nose.position.z = 8; R.add(nose);
    box(2.2, 0.8, 8, dark, 0, -0.6, -1.5, R);
    const can = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), glass(0x1a3550)); can.scale.set(0.8, 0.7, 2.4); can.position.set(0, 0.45, 2.8); R.add(can);
    for (const s of [-1, 1]) {
      const sh = new THREE.Shape(); sh.moveTo(0, 2); sh.lineTo(s * 7.5, -3); sh.lineTo(s * 7.5, -5.5); sh.lineTo(0, -4.5); sh.closePath();
      const gg = new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 1 }); gg.rotateX(Math.PI / 2);
      const wm = new THREE.Mesh(gg, hull); wm.position.set(s * 0.8, -0.1, 0); R.add(wm);
      box(0.4, 0.35, 4, acc, s * 3.5, 0.15, -1.6, R);
      const gun = cyl(0.12, 0.16, 4, dark, 8, R, 'z'); gun.position.set(s * 7.3, -0.1, -1.5);
      const fin = box(0.2, 2.4, 2.4, hull, s * 7.4, 1.0, -4.4, R); fin.rotation.x = -0.3;
      const pod = cyl(1.0, 1.1, 5.5, dark, 14, R, 'z'); pod.position.set(s * 2.3, -0.3, -4.2);
    }
    this.nozzles = [];
    for (const s of [-1, 1]) {
      const n = new THREE.Mesh(new THREE.CircleGeometry(0.85, 20), glow(0x5fb8ff, 1)); n.position.set(s * 2.3, -0.3, -6.98); n.rotation.y = Math.PI; R.add(n);
      const pl = new THREE.Mesh(new THREE.ConeGeometry(0.8, 7, 16, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -3.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.8, 2.2, 4), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      pl.position.set(s * 2.3, -0.3, -7.0); R.add(pl); this.nozzles.push({ n, pl });
    }
    this.guns = [new THREE.Vector3(7.3, -0.1, 0.8), new THREE.Vector3(-7.3, -0.1, 0.8)];
    this.navL = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), glow(0xff2020, 8)); this.navL.position.set(7.6, 0, -3); R.add(this.navL);
    this.navR = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), glow(0x20ff40, 8)); this.navR.position.set(-7.6, 0, -3); R.add(this.navR);
    this.shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: 0x55c8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); this.shieldMesh.scale.set(9, 4, 11); R.add(this.shieldMesh);
    R.traverse((o) => { if (o.isMesh && o.material.blending !== THREE.AdditiveBlending && o.material.emissiveIntensity !== 8) { o.castShadow = true; o.receiveShadow = true; } });
    // cockpit
    this.anchor = new THREE.Object3D(); this.anchor.position.set(0, 0.95, 2.6); R.add(this.anchor);
    const cp = new THREE.Group(); this.anchor.add(cp); const fr = metal(0x1a1d22, { metalness: 0.6, roughness: 0.5 });
    box(1.8, 0.6, 0.8, fr, 0, -0.6, 0.8, cp).rotation.x = -0.4;
    for (const [x, col] of [[-0.5, 0x30c8ff], [0, 0xff9a40], [0.5, 0x30c8ff]]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.24), glow(col, 0.7)); s.position.set(x, -0.42, 0.42); s.rotation.set(-0.4, Math.PI, 0); cp.add(s); }
    for (const s of [-1, 1]) { const b = box(0.07, 0.07, 2.2, fr, s * 0.7, 0.3, 0.6, cp); b.rotation.z = s * 0.55; b.rotation.x = -0.15; }
    box(0.08, 0.08, 1.6, fr, 0, 0.55, 0.9, cp).rotation.x = 0.4;
    cp.visible = false; this.showInFirst.push(cp); this.hideInFirst.push(can);
  }
  spawn() { const w = this.g.world; this.pos.copy(w.dockPoint).add(new THREE.Vector3(60, 40, 520)); this.q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI); this.root.quaternion.copy(this.q); this.vel.set(0, 0, 0); }
  takeDamage(d, from) {
    if (!this.alive) return;
    this.shieldDelay = 3;
    if (this.shield > 0) { const a = Math.min(this.shield, d * 1.2); this.shield -= a; d -= a / 1.2; this.shieldMesh.material.opacity = 0.35; this.g.audio.beep(160, 0.05, 0.06, 'triangle'); }
    if (d > 0) super.takeDamage(d, from); else this.g.hud.damage(from);
  }
  axes() { return { f: new THREE.Vector3(0, 0, 1).applyQuaternion(this.q), u: new THREE.Vector3(0, 1, 0).applyQuaternion(this.q), r: new THREE.Vector3(-1, 0, 0).applyQuaternion(this.q) }; }
  update(dt, input) {
    const g = this.g, w = g.world, fx = g.fx;
    if (!this.alive) { this.pos.addScaledVector(this.vel, dt); this.q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(dt * 0.6, dt * 0.3, dt * 1.2))); this.root.quaternion.copy(this.q); if (Math.random() < dt * 12) fx.smoke(this.pos.clone(), new THREE.Vector3(), 2, 4, 0x777777, 0.5); g.audio.engine({}); return; }
    // power distributor (6 pips total)
    const P = this.pips;
    const bump = (k) => { const others = Object.keys(P).filter((x) => x !== k); if (P[k] >= 4) return; P[k]++; const o = others.sort((a, b) => P[b] - P[a])[0]; if (P[o] > 0) P[o]--; else P[k]--; g.audio.beep(1400, 0.05, 0.06); };
    if (input.hit('ArrowLeft')) bump('sys'); if (input.hit('ArrowUp')) bump('eng'); if (input.hit('ArrowRight')) bump('wep'); if (input.hit('ArrowDown')) { P.sys = P.eng = P.wep = 2; g.audio.beep(900, 0.05, 0.06); }
    if (input.hit('KeyZ')) { this.fa = !this.fa; g.hud.message('Flight assist ' + (this.fa ? 'ON' : 'OFF — Newtonian')); g.audio.beep(this.fa ? 1200 : 600, 0.15, 0.08); }
    // virtual stick
    const m = input.mouse; const st = this.stick(input, 0.06); this.vstick.set(st.x, -st.y);
    if (input.hit('KeyI')) this.autoStart();
    if (this.starting) { this.spool += dt / 5; if (this.spool >= 1) { this.spool = 1; this.starting = false; this.reactorOn = true; g.hud.message('Reactor online — full power available'); } }
    const live = this.reactorOn && this.thrusters;
    const sx = live ? this.vstick.x : 0, sy = live ? this.vstick.y : 0;
    const roll = input.axis('KeyQ', 'KeyE');
    // rotation: with FA rates are held by RCS, without it only damping is weaker
    const engK = 0.7 + P.eng * 0.15;
    const tgt = new THREE.Vector3(sy * 1.1, -sx * 0.75, roll * 2.0).multiplyScalar(engK);
    const k = 1 - Math.exp(-dt / (this.fa ? 0.25 : 0.6));
    this.w.lerp(tgt, k);
    const mag = this.w.length(); if (mag > 1e-6) this.q.multiply(new THREE.Quaternion().setFromAxisAngle(this.w.clone().divideScalar(mag), mag * dt)).normalize();
    const { f, u, r } = this.axes();
    // translation
    if (input.down('KeyW')) this.throttle = Math.min(1, this.throttle + 0.6 * dt);
    if (input.down('KeyS')) this.throttle = Math.max(this.fa ? -0.3 : 0, this.throttle - 0.6 * dt);
    if (input.hit('KeyX')) this.throttle = 0;
    const boosting = live && (input.down('ShiftLeft') || input.down('ShiftRight') || this.boostHeld) && this.boost > 1;
    this.boost = clamp(this.boost + (boosting ? -30 : 10 + P.eng * 2) * dt, 0, 100);
    const strafe = input.axis('KeyA', 'KeyD'), vert = input.axis('ControlLeft', 'Space') + (input.down('ControlRight') ? -1 : 0);
    const aMain = live ? 22 * engK * (boosting ? 2.4 : 1) : 0, aSide = live ? 10 * engK : 0;
    const vmax = 260 * engK * (boosting ? 1.9 : 1);
    const acc = new THREE.Vector3();
    const lv = new THREE.Vector3(this.vel.dot(r), this.vel.dot(u), this.vel.dot(f));
    if (this.fa) {
      const want = new THREE.Vector3(strafe * 70, vert * 70, (boosting ? 1 : this.throttle) * vmax);
      const d = want.sub(lv);
      const ax = clamp(d.x / dt, -aSide, aSide), ay = clamp(d.y / dt, -aSide, aSide), az = clamp(d.z / dt, -(d.z < 0 ? aSide * 1.6 : aMain), aMain);
      acc.addScaledVector(r, ax).addScaledVector(u, ay).addScaledVector(f, az);
      this.thrustVis.set(aSide ? ax / aSide : 0, aSide ? ay / aSide : 0, aMain ? az / aMain : 0);
    } else {
      const fwdIn = input.axis('KeyS', 'KeyW');
      const az = (boosting ? 1 : fwdIn) * (fwdIn < 0 ? aSide * 1.6 : aMain);
      acc.addScaledVector(r, strafe * aSide).addScaledVector(u, vert * aSide).addScaledVector(f, az);
      this.thrustVis.set(live ? strafe : 0, live ? vert : 0, aMain ? az / aMain : 0);
    }
    this.vel.addScaledVector(acc, dt);
    this.gforce = acc.length() / 9.81;
    this.pos.addScaledVector(this.vel, dt);
    this.root.quaternion.copy(this.q);
    // collisions with asteroids / station
    for (const a of w.asteroids) {
      const d = this.pos.distanceTo(a.p), rr = a.r + this.radius;
      if (d < rr) {
        const n = this.pos.clone().sub(a.p).normalize(); const vn = this.vel.dot(n);
        if (vn < 0) { const impact = -vn; this.vel.addScaledVector(n, -vn * 1.5); this.takeDamage(impact * 0.6, this.pos.clone().addScaledVector(n, -1)); fx.sparks(this.pos.clone().addScaledVector(n, -this.radius), 20); this.shake = 1; g.audio.thud(1); }
        this.pos.copy(a.p).addScaledVector(n, rr);
      }
    }
    // thruster visuals
    const main = Math.max(0, this.thrustVis.z);
    this.nozzles.forEach(({ n, pl }) => { n.material.emissiveIntensity = 0.6 + main * 4 + (boosting ? 4 : 0); pl.visible = main > 0.05; pl.scale.set(0.7 + main * 0.4, 0.7 + main * 0.4, (0.3 + main * (boosting ? 1.8 : 1)) * rand(0.9, 1.1)); });
    if (Math.random() < 0.6) for (const [axis, val, off] of [[r, this.thrustVis.x, new THREE.Vector3(3.5, 0, 2)], [u, this.thrustVis.y, new THREE.Vector3(0, 1, 4)], [f, Math.min(0, this.thrustVis.z), new THREE.Vector3(0, 0, 8)]]) {
      if (Math.abs(val) < 0.15) continue; const p = off.clone().multiply(new THREE.Vector3(Math.sign(-val) || 1, Math.sign(-val) || 1, 1)).applyQuaternion(this.q).add(this.pos);
      fx.spawn(p, { tex: 'smoke', color: 0xcfe8ff, opacity: 0.5, vel: axis.clone().multiplyScalar(-val * 25).add(this.vel), life: 0.3, size: 0.6, size1: 2 });
    }
    this.navL.visible = this.navR.visible = Math.floor(w.time * 1.5) % 2 === 0;
    // shields & capacitor
    this.shieldDelay -= dt; if (this.shieldDelay <= 0 && this.reactorOn) this.shield = Math.min(100, this.shield + (2 + P.sys * 4) * dt);
    this.shieldMesh.material.opacity = Math.max(0, this.shieldMesh.material.opacity - dt * 0.8);
    this.cap = Math.min(100, this.cap + (this.reactorOn ? 6 + P.wep * 7 : 0) * dt);
    // weapons
    this.laserCD -= dt;
    if (m.b[0] && this.laserCD <= 0 && this.cap >= 4 && this.armedCheck()) {
      this.laserCD = 0.11; this.cap -= 4; this.laserSide ^= 1;
      const p = this.guns[this.laserSide].clone().applyQuaternion(this.q).add(this.pos);
      // converge at the lead point of the locked target, else 600 m ahead
      const conv = this.leadPoint || this.pos.clone().addScaledVector(f, 600);
      const dir = conv.clone().sub(p).normalize(); if (dir.dot(f) < 0.96) dir.copy(f);
      g.proj.fire({ pos: p, vel: dir.multiplyScalar(1500).add(this.vel), type: 'laser', owner: 'player', damage: 7, life: 1.6 });
      fx.muzzle(p, 1.6, 0x7fd8ff); g.audio.shot('laser', 0, 0.9);
    }
    const cand = this.findLock(this.pos, f, 10 * DEG, 3500);
    if (cand && cand === this.lockCand) { this.lockT += dt; if (this.lockT > 1.3 && this.locked !== cand) { this.locked = cand; g.audio.beep(1700, 0.2, 0.08); } } else { this.lockCand = cand; this.lockT = 0; this.locked = null; }
    const tgtT = this.lockCand;
    if (tgtT) { // lead indicator: first-order intercept for laser speed
      const rel = tgtT.pos.clone().sub(this.pos), rv = tgtT.vel.clone().sub(this.vel); const t = rel.length() / 1500; this.leadPoint = tgtT.pos.clone().addScaledVector(rv, t);
    } else this.leadPoint = null;
    if ((m.hit[2] || this.fireMsl) && this.missiles > 0 && this.armedCheck()) {
      this.missiles--; const p = new THREE.Vector3(this.missiles % 2 ? 2.3 : -2.3, -1.2, 0).applyQuaternion(this.q).add(this.pos);
      g.proj.fire({ pos: p, vel: this.vel.clone().addScaledVector(u, -15).addScaledVector(f, 40), type: 'missile', owner: 'player', damage: 80, splash: 10, life: 14, target: this.locked, turn: 2.6, accel: 300, maxSpeed: 900, boost: 0.3 });
      g.audio.shot('missile', 0, 0.9);
    }
    this.fireMsl = false;
    // docking: slow approach to the station's docking port repairs and rearms
    const dd = this.pos.distanceTo(w.dockPoint); this.docked = dd < 60 && this.vel.length() < 25;
    if (this.docked) { this.hp = Math.min(this.maxHp, this.hp + 20 * dt); this.missiles = Math.min(8, this.missiles + dt * 0.6); this.boost = 100; }
    this.missiles = Math.floor(this.missiles * 100) / 100;
    const sp = this.vel.length();
    g.audio.engine({ rumble: 0.06 + main * 0.2 + (boosting ? 0.2 : 0), rumbleF: 90 + main * 300, tone: 0.03 + main * 0.05, toneF: 50 + main * 40, whine: 0.02 + Math.abs(this.thrustVis.x) * 0.01, whineF: 700 + main * 900 + (boosting ? 800 : 0), wind: 0 });
  }
  startReactor() {
    const g = this.g; if (this.reactorOn) { this.reactorOn = false; this.spool = 0; g.hud.message('Reactor SCRAM'); return; }
    if (!this.mainPower) return g.hud.message('Main bus is dead — MAIN POWER off');
    this.starting = true; g.hud.message('Reactor ignition — fusion containment building');
  }
  setPip(k, v) { const P = this.pips; P[k] = v; let over = P.sys + P.eng + P.wep - 6; const others = Object.keys(P).filter((x) => x !== k).sort((a, b) => P[b] - P[a]); for (const o of others) { while (over > 0 && P[o] > 0) { P[o]--; over--; } } }
  autoStart() { this.mainPower = true; if (!this.reactorOn) this.startReactor(); this.thrusters = true; this.armed = true; }
  checklist() {
    return [['MAIN POWER — ON', this.mainPower], ['REACTOR — START', this.reactorOn], ['THRUSTERS — ENABLE', this.thrusters], ['THROTTLE — set lever', Math.abs(this.throttle) > 0.03], ['MASTER ARM — ARMED', this.armed]];
  }
  cockpit() {
    return { style: 'space', yoke: true, triggerKey: 'KeyF',
      hero: [{ kind: 'throttle', item: 'Throttle', pos: [-0.42, -0.48, -0.46], a0: 0.5, a1: -0.55, len: 0.16 },
        { kind: 'stick', pos: [0.43, -0.56, -0.44], len: 0.14, get: () => ({ x: this.vstick.x, y: -this.vstick.y }), tip: 'Side-stick — hold left mouse on the view and drag to steer' }],
      help: [['F', 'Lasers (trigger)'], ['W / S', 'Throttle'], ['Q / E', 'Roll'], ['A / D', 'Strafe']],
      dials: () => {
        const sp = this.vel.length();
        return [{ label: 'VELOCITY', unit: 'm/s', v: sp, min: 0, max: 600, ticks: 6 },
          { label: 'THROTTLE', unit: '%', v: this.throttle * 100, min: -30, max: 100, ticks: 13, tick: (v) => Math.round(v / 10) * 10 },
          { label: 'SHIELD', unit: '%', v: this.shield, min: 0, max: 100, red: [0, 25], green: [60, 100], ticks: 5 },
          { label: 'CAPACITOR', unit: '%', v: this.cap, min: 0, max: 100, amber: [0, 20], ticks: 5 },
          { label: 'BOOST', unit: '%', v: this.boost, min: 0, max: 100, ticks: 5 },
          { label: 'HULL', unit: '%', v: this.hp / this.maxHp * 100, min: 0, max: 100, red: [0, 30], ticks: 5, hot: this.hp < 30 }];
      } };
  }
  panelSpec() {
    return [
      { title: 'Power plant', items: [
        { t: 'switch', label: 'Main power', get: () => this.mainPower, set: (v) => { this.mainPower = v; if (!v) { this.reactorOn = false; this.starting = false; this.spool = 0; } } },
        { t: 'button', label: 'Reactor', cap: 'START', act: () => this.startReactor(), lamp: () => (this.starting ? 'amber' : this.reactorOn ? 'on' : '') },
        { t: 'switch', label: 'Thrusters', get: () => this.thrusters, set: (v) => { this.thrusters = v; } },
        { t: 'pips', label: 'Distributor', cols: [{ key: 'sys', label: 'SYS' }, { key: 'eng', label: 'ENG' }, { key: 'wep', label: 'WEP' }], get: () => this.pips, set: (k, v) => this.setPip(k, v) },
        { t: 'button', label: 'Quick', cap: 'AUTO START', act: () => this.autoStart() },
      ] },
      { title: 'Flight', items: [
        { t: 'lever', label: 'Throttle', min: -0.3, max: 1, detents: [0], get: () => this.throttle, set: (v) => { this.throttle = v; }, fmt: (v) => Math.round(v * 100) + '%' },
        { t: 'switch', label: 'Flight assist', get: () => this.fa, set: (v) => { this.fa = v; } },
        { t: 'button', label: 'Boost', cap: 'BOOST', hold: true, act: (d) => { this.boostHeld = d; }, lamp: () => (this.boost > 30 ? 'on' : 'amber') },
        { t: 'button', label: 'All stop', cap: 'STOP', act: () => { this.throttle = 0; } },
        { t: 'gauge', label: 'Velocity', get: () => this.vel.length() / 500, fmt: () => Math.round(this.vel.length()) + ' m/s' },
      ] },
      { title: 'Weapons', items: [
        { t: 'switch', label: 'Master arm', on: 'ARMED', off: 'SAFE', guard: true, get: () => this.armed, set: (v) => { this.armed = v; } },
        { t: 'button', label: 'Missile', cap: 'FIRE', act: () => { this.fireMsl = true; }, lamp: () => (this.locked ? 'red' : this.lockCand ? 'amber' : '') },
        { t: 'gauge', label: 'Capacitor', get: () => this.cap / 100 },
        { t: 'gauge', label: 'Shield', get: () => this.shield / 100, hot: (v) => v < 0.25 },
      ] },
    ];
  }
  updateCamera(cam, dt) {
    cam.fov = damp(cam.fov, this.fov + (this.boost < 99 && this.thrustVis.z > 0.9 ? 6 : 0), 3, dt); cam.near = 0.1; cam.updateProjectionMatrix();
    if (!this.firstPerson) this.lookYaw = this.lookPitch = 0;
    if (this.firstPerson) this.cockpitCam(cam, this.anchor, dt);
    else {
      const back = new THREE.Vector3(0, 6, -28).applyQuaternion(this.q).add(this.pos);
      if (!this.camInit) { this.camPos.copy(back); this.camInit = true; }
      this.camPos.lerp(back, 1 - Math.exp(-10 * dt)); cam.position.copy(this.camPos);
      cam.up.set(0, 1, 0).applyQuaternion(this.q); cam.lookAt(new THREE.Vector3(0, 2, 40).applyQuaternion(this.q).add(this.pos)); cam.up.set(0, 1, 0);
      this.applyShake(cam, dt);
    }
  }
  drawHUD(h, W, H) {
    const c = h.ctx, col = this.hudColor, cx = W / 2, cy = H / 2; c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 1.4;
    const { f } = this.axes();
    const bore = h.project(this.pos.clone().addScaledVector(f, 600)) || { x: cx, y: cy };
    c.beginPath(); c.arc(bore.x, bore.y, 14, 0, 7); c.stroke(); c.beginPath(); c.arc(bore.x, bore.y, 1.5, 0, 7); c.fill();
    // virtual stick indicator
    c.globalAlpha = 0.6; c.beginPath(); c.arc(cx, cy, 90, 0, 7); c.stroke(); c.globalAlpha = 1;
    const sx = cx + this.vstick.x * 90, sy = cy + this.vstick.y * 90; c.beginPath(); c.moveTo(cx, cy); c.lineTo(sx, sy); c.stroke(); c.beginPath(); c.arc(sx, sy, 4, 0, 7); c.fill();
    // prograde / retrograde markers
    const sp = this.vel.length();
    if (sp > 2) {
      const vd = this.vel.clone().normalize();
      const pro = h.project(this.pos.clone().addScaledVector(vd, 1000)); if (pro) { c.beginPath(); c.arc(pro.x, pro.y, 8, 0, 7); c.moveTo(pro.x, pro.y - 8); c.lineTo(pro.x, pro.y - 15); c.moveTo(pro.x - 8, pro.y); c.lineTo(pro.x - 15, pro.y); c.moveTo(pro.x + 8, pro.y); c.lineTo(pro.x + 15, pro.y); c.stroke(); }
      const ret = h.project(this.pos.clone().addScaledVector(vd, -1000)); if (ret) { c.beginPath(); c.arc(ret.x, ret.y, 8, 0, 7); c.moveTo(ret.x - 6, ret.y - 6); c.lineTo(ret.x + 6, ret.y + 6); c.moveTo(ret.x + 6, ret.y - 6); c.lineTo(ret.x - 6, ret.y + 6); c.stroke(); }
    }
    h.targets(col, 4000, this.locked);
    if (this.leadPoint) { const lp = h.project(this.leadPoint); if (lp) { c.strokeStyle = '#ffcf5a'; c.beginPath(); c.moveTo(lp.x, lp.y - 9); c.lineTo(lp.x + 9, lp.y); c.lineTo(lp.x, lp.y + 9); c.lineTo(lp.x - 9, lp.y); c.closePath(); c.stroke(); c.strokeStyle = col; } }
    if (this.lockCand) { const p = h.project(this.lockCand.pos); if (p) { const rr = this.locked ? 22 : 46 - 24 * this.lockT / 1.3; c.strokeStyle = this.locked ? '#ff4b3a' : col; c.beginPath(); c.arc(p.x, p.y, rr, 0, 7); c.stroke(); } }
    // speed / throttle
    c.strokeStyle = col; const tx = cx - 250, ty = cy - 100; c.strokeRect(tx, ty, 12, 200);
    const zero = ty + 200 * (1 / 1.3); c.beginPath(); c.moveTo(tx - 5, zero); c.lineTo(tx + 17, zero); c.stroke();
    const t2 = zero - this.throttle * 200 / 1.3; c.fillRect(tx, Math.min(t2, zero), 12, Math.abs(zero - t2));
    h.font(22, 700); h.text(Math.round(sp) + ' m/s', tx - 16, cy + 6, 'right', col); h.font(11, 600); h.text(this.fa ? 'FA ON' : 'FA OFF', tx + 6, ty - 8, 'center', this.fa ? col : '#ff6a4a');
    // shields/hull/capacitor arcs on the right
    const bx = cx + 240; h.bar(bx, cy - 80, 140, 10, this.shield / 100, '#7fe3ff', 'SHIELD'); h.bar(bx, cy - 40, 140, 10, this.hp / this.maxHp, this.hp < 35 ? '#ff6a4a' : col, 'HULL');
    h.bar(bx, cy, 140, 10, this.cap / 100, '#ffcf5a', 'CAPACITOR'); h.bar(bx, cy + 40, 140, 10, this.boost / 100, col, 'BOOST');
    // power pips
    const px = 20, py = H - 120; c.fillStyle = 'rgba(6,10,18,0.55)'; c.fillRect(px - 6, py - 22, 170, 112); h.font(12, 700); h.text('POWER', px, py - 6, 'left', col);
    [['SYS', 'sys'], ['ENG', 'eng'], ['WEP', 'wep']].forEach(([n, k], i) => { const x = px + i * 55; for (let p = 0; p < 4; p++) { c.fillStyle = p < this.pips[k] ? col : 'rgba(127,227,255,0.18)'; c.fillRect(x, py + 56 - p * 14, 40, 10); } h.font(11, 600); h.text(n, x + 20, py + 82, 'center', col); });
    h.panel(W - 244, H - 120, [['MISSILES', String(Math.floor(this.missiles))], ['G-LOAD', (this.gforce || 0).toFixed(1)], ['STATION', (this.pos.distanceTo(this.g.world.dockPoint) / 1000).toFixed(2) + ' km'], ['TARGET', this.lockCand ? this.lockCand.name : '—']], col);
    if (this.docked) { h.font(15, 700); h.text('DOCKING CLAMP — REPAIRING & REARMING', cx, cy + 130, 'center', '#f2c230'); }
    // docking marker
    const dp = h.project(this.g.world.dockPoint); if (dp && !this.docked) { c.strokeStyle = '#40ff80'; c.strokeRect(dp.x - 8, dp.y - 8, 16, 16); h.font(10, 600); h.text('DOCK', dp.x, dp.y - 12, 'center', '#40ff80'); }
  }
}
