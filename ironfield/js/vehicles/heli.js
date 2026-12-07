import * as THREE from 'three';
import { Vehicle } from './base.js';
import { metal, glow, glass, box, cyl, clamp, damp, approach, rand, DEG } from '../util.js';
import { BASE } from '../world.js';

const MASS = 5200, G = 9.81, KT = 1.94384, FT = 3.28084;

export class Heli extends Vehicle {
  constructor(g) {
    super(g);
    this.name = 'AH-9 Harrier attack helicopter'; this.radius = 7; this.maxHp = this.hp = 160; this.hudColor = '#c9ff6a'; this.fov = 72;
    this.q = new THREE.Quaternion(); this.w = new THREE.Vector3();
    this.batt = false; this.fuelValve = false; this.rotorBrake = true; this.armed = false; this.mouseCyclic = true; this.pedalTrim = 0; this.rocketHeld = false;
    this.rpm = 0; this.engineOn = false; this.collective = 0; this.sas = true; this.onGround = true; this.fuel = 1200;
    this.gunAmmo = 900; this.rockets = 38; this.gunCD = 0; this.rocketCD = 0; this.rocketSide = 0; this.rotorAngle = 0;
    this.help = [['Cursor', 'Cyclic stick + aims the chin gun'], ['Alt / MMB', 'Look around'], ['Panel', 'Start-up, collective, pedals, SAS'], ['I', 'Auto start'], ['Shift / Ctrl', 'Collective up / down'], ['W / S', 'Cyclic fore / aft'], ['A / D', 'Cyclic left / right'], ['Q / E', 'Anti-torque pedals'],
      ['L', 'Stability augmentation'], ['Mouse', 'Look / slew chin gun'], ['LMB', 'Chin gun'], ['RMB', 'Rockets']];
    this.build();
  }
  build() {
    const R = this.root; const skin = metal(0x4f5a43, { metalness: 0.4, roughness: 0.55 }), dark = metal(0x23272a, { metalness: 0.6 }), steel = metal(0x9aa0a4, { metalness: 0.85, roughness: 0.3 });
    const fus = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), skin); fus.scale.set(1.25, 1.35, 4.2); fus.position.set(0, 0.2, 0.8); R.add(fus);
    box(1.6, 1.4, 3.6, skin, 0, 1.2, -0.8, R); // engine deck
    for (const s of [-1, 1]) { const ex = cyl(0.35, 0.35, 1.8, dark, 10, R, 'z'); ex.position.set(s * 0.9, 1.5, -2.6); }
    const boom = cyl(0.55, 0.28, 8.5, skin, 14, R, 'z'); boom.position.set(0, 0.6, -6.8);
    const finSh = new THREE.Shape(); finSh.moveTo(0, 0); finSh.lineTo(1.8, 2.4); finSh.lineTo(1.0, 2.6); finSh.lineTo(-0.6, 0.3); finSh.closePath();
    const fg = new THREE.ExtrudeGeometry(finSh, { depth: 0.15, bevelEnabled: false }); fg.rotateY(Math.PI / 2); fg.rotateY(Math.PI);
    const fin = new THREE.Mesh(fg, skin); fin.position.set(0, 0.6, -10.4); R.add(fin);
    box(3.0, 0.12, 0.9, skin, 0, 0.7, -9.6, R);
    // canopy (tandem)
    const can = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), glass(0x22343a)); can.scale.set(0.95, 1.05, 2.4); can.position.set(0, 0.9, 2.2); R.add(can);
    // stub wings with rocket pods
    for (const s of [-1, 1]) { box(2.4, 0.15, 1.2, skin, s * 2.2, 0.0, 0.2, R).rotation.z = -s * 0.08; const pod = cyl(0.38, 0.38, 2.2, dark, 12, R, 'z'); pod.position.set(s * 2.6, -0.45, 0.3); const face = cyl(0.39, 0.39, 0.05, metal(0x111111), 12, R, 'z'); face.position.set(s * 2.6, -0.45, 1.42); }
    // skids
    for (const s of [-1, 1]) { const sk = cyl(0.08, 0.08, 6, steel, 8, R, 'z'); sk.position.set(s * 1.3, -1.75, 0.6); for (const z of [-0.6, 2]) { const st = cyl(0.06, 0.06, 1.3, steel, 6, R); st.position.set(s * 1.15, -1.15, z); st.rotation.z = s * 0.3; } }
    // chin turret
    this.turret = new THREE.Group(); this.turret.position.set(0, -1.15, 3.6); R.add(this.turret);
    this.turret.add(new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), dark));
    this.gunPitch = new THREE.Group(); this.turret.add(this.gunPitch); const bar = cyl(0.07, 0.09, 1.8, steel, 8, this.gunPitch, 'z'); bar.position.z = 1.0;
    this.gunMuzzle = new THREE.Object3D(); this.gunMuzzle.position.z = 2.0; this.gunPitch.add(this.gunMuzzle);
    // main rotor
    this.rotor = new THREE.Group(); this.rotor.position.set(0, 2.45, -0.3); R.add(this.rotor);
    cyl(0.18, 0.18, 0.9, steel, 10, R).position.set(0, 2.0, -0.3);
    cyl(0.35, 0.35, 0.3, dark, 12, this.rotor);
    this.blades = [];
    for (let i = 0; i < 4; i++) { const b = new THREE.Group(); b.rotation.y = i * Math.PI / 2; this.rotor.add(b); const bl = box(0.45, 0.06, 6.4, dark, 0, 0, 3.4, b); this.blades.push(bl); }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(6.6, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1a1d1f, transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide }));
    this.rotor.add(disc); this.disc = disc;
    // tail rotor
    this.trotor = new THREE.Group(); this.trotor.position.set(0.3, 1.9, -10.4); R.add(this.trotor);
    for (let i = 0; i < 4; i++) { const b = box(0.05, 1.5, 0.18, dark, 0, 0, 0, this.trotor); b.rotation.x = i * Math.PI / 2; b.geometry = b.geometry.clone().translate(0, 0.75, 0); }
    R.traverse((o) => { if (o.isMesh && o !== disc) { o.castShadow = true; o.receiveShadow = true; } });
    this.skidH = 1.83;
    // cockpit
    this.anchor = new THREE.Object3D(); this.anchor.position.set(0, 1.0, 2.9); R.add(this.anchor);
    const cp = new THREE.Group(); this.anchor.add(cp); const frame = metal(0x1c1f1d, { metalness: 0.4, roughness: 0.7 });
    box(1.5, 0.45, 0.5, frame, 0, -0.55, 0.65, cp).rotation.x = -0.35;
    const mfd = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.24), glow(0xb4ff60, 0.6)); mfd.position.set(-0.35, -0.42, 0.38); mfd.rotation.set(-0.35, Math.PI, 0); cp.add(mfd); const m2 = mfd.clone(); m2.position.x = 0.35; cp.add(m2);
    for (const s of [-1, 1]) { const b = box(0.06, 0.06, 1.8, frame, s * 0.62, 0.3, 0.3, cp); b.rotation.z = s * 0.5; }
    cp.visible = false; this.showInFirst.push(cp); this.hideInFirst.push(can);
  }
  spawn() { this.pos.set(BASE.helipad.x, BASE.h + this.skidH, BASE.helipad.z); this.q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2); this.root.quaternion.copy(this.q); this.onGround = true; }
  axes() { return { f: new THREE.Vector3(0, 0, 1).applyQuaternion(this.q), u: new THREE.Vector3(0, 1, 0).applyQuaternion(this.q), r: new THREE.Vector3(-1, 0, 0).applyQuaternion(this.q) }; }
  update(dt, input) {
    const g = this.g, w = g.world, fx = g.fx;
    this.rotorAngle += this.rpm * 32 * dt; this.rotor.rotation.y = this.rotorAngle; this.trotor.rotation.x = this.rotorAngle * 4.5;
    this.disc.material.opacity = clamp((this.rpm - 0.4) * 0.35, 0, 0.18); this.blades.forEach((b) => { b.visible = this.rpm < 0.85 || Math.random() < 0.5; });
    if (!this.alive) { this.rpm = damp(this.rpm, 0, 0.5, dt); this.vel.y -= G * dt; this.pos.addScaledVector(this.vel, dt); const gr = w.surfaceAt(this.pos.x, this.pos.z) + 1; if (this.pos.y < gr) { this.pos.y = gr; this.vel.set(0, 0, 0); } if (Math.random() < dt * 15) fx.smoke(this.pos.clone(), new THREE.Vector3(0, 5, 0), 2.5, 5, 0x222222, 0.7); g.audio.engine({}); return; }
    this.freeLook(dt, input, 2.0, 1.2, false);
    if (input.hit('KeyI')) this.autoStart();
    if (this.rotorBrake) this.rpm = approach(this.rpm, 0, 0.3 * dt);
    if (input.hit('KeyL')) { this.sas = !this.sas; g.hud.message('SAS ' + (this.sas ? 'ON' : 'OFF')); }
    if (this.fuel <= 0) this.engineOn = false;
    this.rpm = approach(this.rpm, this.engineOn ? 1 : 0, (this.engineOn ? 0.09 : 0.05) * dt);
    this.fuel = Math.max(0, this.fuel - (this.engineOn ? 0.15 + this.collective * 0.5 : 0) * dt);
    if (input.down('ShiftLeft') || input.down('ShiftRight')) this.collective = Math.min(1, this.collective + 0.45 * dt);
    if (input.down('ControlLeft') || input.down('ControlRight')) this.collective = Math.max(0, this.collective - 0.45 * dt);
    const st = this.mouseCyclic && !(input.down('AltLeft') || input.mouse.b[1]) ? this.stick(input, 0.08) : { x: 0, y: 0 }; this.stickPos = st;
    const cyP = clamp(input.axis('KeyS', 'KeyW') - st.y * 0.8, -1, 1), cyR = clamp(input.axis('KeyA', 'KeyD') + st.x * 0.8, -1, 1), ped = clamp(input.axis('KeyE', 'KeyQ') + this.pedalTrim, -1, 1);
    const { f, u, r } = this.axes();
    const alt = this.pos.y, rho = 1.225 * Math.exp(-alt / 8500);
    const gh = w.surfaceAt(this.pos.x, this.pos.z); const agl = this.pos.y - this.skidH - Math.max(gh, w.isSpace ? 0 : gh);
    const ge = 1 + 0.18 * clamp(1 - agl / 13, 0, 1); // ground effect
    const V = this.vel.length(); const vh = Math.hypot(this.vel.x, this.vel.z);
    const etl = 1 + 0.12 * clamp((vh - 8) / 12, 0, 1) * clamp(1 - (vh - 40) / 40, 0.4, 1); // translational lift
    const T = this.collective * this.rpm * this.rpm * 1.95 * MASS * G * ge * etl * (rho / 1.225);
    const F = u.clone().multiplyScalar(T); F.y -= MASS * G;
    // fuselage drag (anisotropic) + rotor drag
    const lv = this.vel.clone(); const df = lv.dot(f), du = lv.dot(u), dr = lv.dot(r);
    F.addScaledVector(f, -0.5 * rho * Math.abs(df) * df * 3.2); F.addScaledVector(u, -0.5 * rho * Math.abs(du) * du * 25); F.addScaledVector(r, -0.5 * rho * Math.abs(dr) * dr * 12);
    // rotation
    const auth = this.rpm * this.rpm;
    const e = new THREE.Euler().setFromQuaternion(this.q, 'YXZ');
    const tgt = new THREE.Vector3(cyP * 0.9 * auth, ped * 1.1 * auth, cyR * 1.6 * auth);
    // torque reaction from the main rotor wants to yaw the airframe
    tgt.y += -this.collective * this.rpm * 0.35;
    if (this.sas) {
      if (!cyP) tgt.x += -e.x * 1.6 * auth; // auto-level pitch
      if (!cyR) tgt.z += -e.z * 1.6 * auth; // auto-level roll
      if (!ped) tgt.y += this.collective * this.rpm * 0.35 - this.w.y * 0.0; // yaw hold compensates torque
    }
    if (this.onGround) { tgt.x = 0; tgt.z = 0; }
    const k = 1 - Math.exp(-dt / (this.sas ? 0.25 : 0.5));
    this.w.x += (tgt.x - this.w.x) * k; this.w.y += (tgt.y - this.w.y) * k; this.w.z += (tgt.z - this.w.z) * k;
    const mag = this.w.length(); if (mag > 1e-6) { this.q.multiply(new THREE.Quaternion().setFromAxisAngle(this.w.clone().divideScalar(mag), mag * dt)).normalize(); }
    this.vel.addScaledVector(F.divideScalar(MASS), dt);
    // contact
    const ground = (gh < 0 && !w.isSpace) ? w.waveHeight(this.pos.x, this.pos.z) : gh;
    let floor = ground + this.skidH;
    for (const o of w.obstacles) if ((this.pos.x - o.x) ** 2 + (this.pos.z - o.z) ** 2 < o.r * o.r) floor = Math.max(floor, o.top + this.skidH);
    if (this.pos.y + this.vel.y * dt <= floor) {
      const tilt = Math.acos(clamp(u.y, -1, 1));
      if (gh < 0) { this.destroy('DITCHED'); fx.splash(this.pos.clone(), 3); return; }
      if (-this.vel.y > 4.5 || tilt > 25 * DEG || vh > 14) { this.pos.y = floor; this.destroy('HARD LANDING — AIRFRAME LOST'); return; }
      if (!this.onGround && -this.vel.y > 0.5) { g.audio.thud(0.5); g.hud.message(`Touchdown ${(-this.vel.y * 196.85).toFixed(0)} fpm`); }
      this.onGround = true; this.pos.y = floor; if (this.vel.y < 0) this.vel.y = 0;
      this.vel.x *= Math.exp(-4 * dt); this.vel.z *= Math.exp(-4 * dt);
      e.setFromQuaternion(this.q, 'YXZ'); e.x = damp(e.x, 0, 6, dt); e.z = damp(e.z, 0, 6, dt); this.q.setFromEuler(e);
      this.w.y *= this.collective < 0.3 ? 0.2 : 1;
    } else if (this.pos.y > floor + 0.3) this.onGround = false;
    this.pos.addScaledVector(this.vel, dt);
    this.root.quaternion.copy(this.q);
    // rotor wash
    if (this.rpm > 0.6 && agl < 25 && Math.random() < dt * 30 * this.collective) {
      const p = new THREE.Vector3(this.pos.x + rand(-8, 8), 0, this.pos.z + rand(-8, 8)); const h0 = w.heightAt(p.x, p.z);
      if (h0 < 0) { p.y = w.waveHeight(p.x, p.z); fx.spawn(p, { tex: 'smoke', color: 0xf2f6f8, opacity: 0.5, vel: new THREE.Vector3(p.x - this.pos.x, 2, p.z - this.pos.z).multiplyScalar(1.2), life: 1.5, size: 2, size1: 6 }); }
      else { p.y = h0; fx.spawn(p, { tex: 'smoke', color: 0x9a8c74, opacity: 0.35, vel: new THREE.Vector3(p.x - this.pos.x, 1.5, p.z - this.pos.z).multiplyScalar(1.4), life: 1.8, size: 2, size1: 7 }); }
    }
    // chin gun follows the look direction
    const cam = g.camera; const aim = this.aimFromCursor(3000); this.aimPt = aim.point;
    const local = this.root.worldToLocal(aim.point.clone()).sub(this.turret.position);
    const ty = clamp(Math.atan2(local.x, local.z), -110 * DEG, 110 * DEG), tp = clamp(Math.atan2(local.y, Math.hypot(local.x, local.z)), -60 * DEG, 15 * DEG);
    this.turret.rotation.y = approach(this.turret.rotation.y, ty, 2.5 * dt); this.gunPitch.rotation.x = approach(this.gunPitch.rotation.x, -tp, 2 * dt);
    this.gunCD -= dt; this.rocketCD -= dt;
    if (input.mouse.b[0] && this.gunCD <= 0 && this.gunAmmo > 0 && this.armedCheck()) {
      this.gunCD = 0.095; this.gunAmmo--;
      const mp = this.gunMuzzle.getWorldPosition(new THREE.Vector3()); const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(this.gunMuzzle.getWorldQuaternion(new THREE.Quaternion()));
      dir.x += rand(-0.004, 0.004); dir.y += rand(-0.004, 0.004); dir.normalize();
      g.proj.fire({ pos: mp, vel: dir.multiplyScalar(800).add(this.vel), type: 'bullet', owner: 'player', damage: 9, splash: 2.5, grav: G, life: 3, scale: 1.6 });
      fx.muzzle(mp, 1.4); g.audio.shot('autocannon', 0, 0.45);
    }
    if ((input.mouse.b[2] || this.rocketHeld) && this.rocketCD <= 0 && this.rockets > 0 && this.armedCheck()) {
      this.rocketCD = 0.14; this.rockets--; this.rocketSide ^= 1;
      const p = new THREE.Vector3(this.rocketSide ? 2.6 : -2.6, -0.45, 1.6).applyQuaternion(this.q).add(this.pos);
      const dir = f.clone(); dir.x += rand(-0.006, 0.006); dir.y += rand(-0.006, 0.006); dir.normalize();
      g.proj.fire({ pos: p, vel: dir.multiplyScalar(600).add(this.vel), type: 'rocket', owner: 'player', damage: 45, splash: 7, grav: G * 0.6, life: 6 });
      g.audio.shot('rocket', 0, 0.8); fx.smoke(p, new THREE.Vector3(), 1.5, 1.5, 0xcccccc, 0.5);
    }
    if (this.onGround && this.inResupply() || (this.onGround && Math.hypot(this.pos.x - BASE.helipad.x, this.pos.z - BASE.helipad.z) < 16)) { this.fuel = Math.min(1200, this.fuel + 80 * dt); this.gunAmmo = Math.min(900, this.gunAmmo + 150 * dt | 0); this.rockets = Math.min(38, this.rockets + 6 * dt); this.hp = Math.min(this.maxHp, this.hp + 15 * dt); this.resupplying = true; } else this.resupplying = false;
    this.rockets = Math.floor(this.rockets * 10) / 10;
    this.agl = agl;
    const bladeF = this.rpm * 4 * 4.5; // blade pass frequency feel
    g.audio.engine({ rumble: 0.08 + this.rpm * 0.25, rumbleF: 60 + this.rpm * 90 + this.collective * 60, tone: this.rpm * (0.08 + this.collective * 0.08), toneF: 10 + bladeF * 0.9, whine: this.engineOn ? 0.02 + this.rpm * 0.02 : this.rpm * 0.02, whineF: 900 + this.rpm * 3500, wind: clamp(V / 80, 0, 1) * 0.2, windF: 400 + V * 6 });
    if (this.rpm > 0.2 && this.rpm < 0.85 && this.engineOn && Math.random() < dt * 0.4) g.hud.message(`Rotor ${Math.round(this.rpm * 100)}% — wait for 100% before lifting`, 1.2);
  }
  starter() {
    const g = this.g;
    if (this.engineOn) { this.engineOn = false; g.hud.message('Engine shutdown'); return; }
    if (!this.batt) return g.hud.message('No power — BATTERY off');
    if (!this.fuelValve) return g.hud.message('Fuel valve CLOSED');
    if (this.rotorBrake) return g.hud.message('ROTOR BRAKE is ON — release it first');
    this.engineOn = true; g.hud.message('Starter engaged — rotor spooling');
  }
  autoStart() { this.batt = true; this.fuelValve = true; this.rotorBrake = false; if (!this.engineOn) this.starter(); this.armed = true; }
  checklist() {
    return [['BATTERY — ON', this.batt], ['FUEL VALVE — OPEN', this.fuelValve], ['ROTOR BRAKE — OFF', !this.rotorBrake], ['STARTER — press', this.engineOn], ['ROTOR — wait for 100%', this.rpm > 0.98],
      ['COLLECTIVE — raise to lift', !this.onGround], ['MASTER ARM — ARMED', this.armed]];
  }
  cockpit() {
    return { style: 'heli', yoke: true, triggerKey: 'Space',
      hero: [{ kind: 'stick', pos: [0, -0.82, -0.34], len: 0.34, get: () => this.stickPos || { x: 0, y: 0 }, tip: 'Cyclic — hold left mouse on the view and drag (back = nose up)' },
        { kind: 'collective', item: 'Collective', pos: [-0.42, -0.49, -0.08], len: 0.36, a1: 0.5, label: 'COLLECTIVE' },
        { kind: 'pedals', pos: [0, -1.0, -0.78], get: () => this.pedalTrim }],
      help: [['Space', 'Chin gun (aims at cursor)'], ['Shift / Ctrl', 'Collective'], ['Q / E', 'Pedals']],
      dials: () => {
        const vh = Math.hypot(this.vel.x, this.vel.z);
        return [{ label: 'AIRSPEED', unit: 'KNOTS', v: vh * 1.94384, min: 0, max: 200, ticks: 10 },
          { label: 'RADAR ALT', unit: 'FT', v: Math.max(0, (this.agl || 0) * 3.28084), min: 0, max: 1500, ticks: 6, amber: [0, 50] },
          { label: 'VERT SPEED', unit: 'FT/MIN ×100', v: clamp(this.vel.y * 196.85 / 100, -20, 20), min: -20, max: 20, ticks: 8, fmt: () => Math.round(this.vel.y * 196.85) + '' },
          { label: 'ROTOR', unit: 'NR %', v: this.rpm * 100, min: 0, max: 120, ticks: 12, green: [95, 105], red: [108, 120], tick: (v) => Math.round(v / 10) },
          { label: 'TORQUE', unit: '%', v: this.collective * this.rpm * this.rpm * 100, min: 0, max: 120, ticks: 12, red: [100, 120], tick: (v) => Math.round(v / 10) },
          { label: 'FUEL', unit: 'KG', v: this.fuel, min: 0, max: 1200, ticks: 6, red: [0, 200], hot: this.fuel < 200 }];
      } };
  }
  panelSpec() {
    return [
      { title: 'Engine', items: [
        { t: 'switch', label: 'Battery', get: () => this.batt, set: (v) => { this.batt = v; if (!v) this.engineOn = false; } },
        { t: 'switch', label: 'Fuel valve', on: 'OPEN', off: 'CLOSED', get: () => this.fuelValve, set: (v) => { this.fuelValve = v; if (!v) this.engineOn = false; } },
        { t: 'switch', label: 'Rotor brake', get: () => this.rotorBrake, set: (v) => { this.rotorBrake = v; }, warn: () => this.rotorBrake && this.engineOn },
        { t: 'button', label: 'Starter', cap: 'START/STOP', act: () => this.starter(), lamp: () => (this.engineOn ? (this.rpm > 0.98 ? 'on' : 'amber') : '') },
        { t: 'gauge', label: 'Rotor RPM', get: () => this.rpm, hot: (v) => v < 0.9 && this.engineOn },
        { t: 'button', label: 'Quick', cap: 'AUTO START', act: () => this.autoStart() },
      ] },
      { title: 'Flight controls', items: [
        { t: 'lever', label: 'Collective', min: 0, max: 1, get: () => this.collective, set: (v) => { this.collective = v; }, fmt: (v) => Math.round(v * 100) + '%' },
        { t: 'switch', label: 'Mouse cyclic', get: () => this.mouseCyclic, set: (v) => { this.mouseCyclic = v; } },
        { t: 'switch', label: 'SAS', get: () => this.sas, set: (v) => { this.sas = v; } },
        { t: 'hslider', label: 'Pedals', min: -1, max: 1, detents: [0], get: () => this.pedalTrim, set: (v) => { this.pedalTrim = v; }, fmt: (v) => (v > 0.05 ? 'L ' : v < -0.05 ? 'R ' : '') + Math.round(Math.abs(v) * 100) + '%' },
        { t: 'gauge', label: 'Torque', get: () => this.collective * this.rpm * this.rpm, hot: (v) => v > 0.95 },
      ] },
      { title: 'Weapons', items: [
        { t: 'switch', label: 'Master arm', on: 'ARMED', off: 'SAFE', guard: true, get: () => this.armed, set: (v) => { this.armed = v; } },
        { t: 'button', label: 'Rockets', cap: 'RIPPLE', hold: true, act: (d) => { this.rocketHeld = d; } },
        { t: 'gauge', label: 'Fuel', get: () => this.fuel / 1200, fmt: () => Math.round(this.fuel) + ' kg', hot: (v) => v < 0.17 },
      ] },
    ];
  }
  updateCamera(cam, dt) {
    cam.fov = damp(cam.fov, input_zoom(this) ? 25 : this.fov, 8, dt); cam.updateProjectionMatrix();
    if (this.firstPerson) this.cockpitCam(cam, this.anchor, dt);
    else this.chaseCam(cam, dt, this.q, 22, 6, 7, 40);
  }
  drawHUD(h, W, H) {
    const c = h.ctx, col = this.hudColor; const { f, u } = this.axes(); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 1.4;
    // gun reticle where the chin gun is actually pointed
    const mp = this.gunMuzzle.getWorldPosition(new THREE.Vector3()); const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(this.gunMuzzle.getWorldQuaternion(new THREE.Quaternion()));
    const d = this.aimPt ? this.aimPt.distanceTo(mp) : 500; const gp = h.project(mp.clone().addScaledVector(dir, d));
    if (gp) { c.strokeRect(gp.x - 10, gp.y - 10, 20, 20); }
    c.beginPath(); c.arc(W / 2, H / 2, 3, 0, 7); c.stroke();
    // rocket aiming cross (fixed forward)
    const rp = h.project(this.pos.clone().addScaledVector(f, 600)); if (rp) { c.beginPath(); c.moveTo(rp.x - 16, rp.y); c.lineTo(rp.x + 16, rp.y); c.moveTo(rp.x, rp.y - 16); c.lineTo(rp.x, rp.y + 16); c.stroke(); h.font(10, 600); h.text('RKT', rp.x + 20, rp.y + 4, 'left'); }
    // horizon line
    const e = new THREE.Euler().setFromQuaternion(this.q, 'YXZ');
    const hx = W / 2, hy = H / 2 - e.x * 0; c.save(); c.translate(W / 2, H / 2 + (-e.x) * 0); c.rotate(-e.z);
    const off = -e.x * 400; c.beginPath(); c.moveTo(-160, off); c.lineTo(-60, off); c.moveTo(60, off); c.lineTo(160, off); c.stroke(); c.restore();
    h.targets(col, 3000, null);
    const vh = Math.hypot(this.vel.x, this.vel.z);
    h.font(24, 700); h.text(Math.round(vh * KT) + ' kt', W / 2 - 240, H / 2 + 6, 'right', col); h.text(Math.round(this.agl * FT) + ' ft', W / 2 + 240, H / 2 + 6, 'left', col);
    h.font(11, 600); h.text('GROUND SPEED', W / 2 - 240, H / 2 - 22, 'right'); h.text('RADAR ALT', W / 2 + 240, H / 2 - 22, 'left');
    h.font(14, 700); h.text(`VS ${this.vel.y > 0 ? '+' : ''}${Math.round(this.vel.y * 196.85)} fpm`, W / 2 + 240, H / 2 + 28, 'left', -this.vel.y > 4 ? '#ff6a4a' : col);
    // hover drift vector
    const lf = new THREE.Vector3(f.x, 0, f.z).normalize(), lr = new THREE.Vector3(-lf.z, 0, lf.x);
    const dx = this.vel.dot(lr), dz = this.vel.dot(lf);
    const bx = W / 2, by = H - 110; c.strokeRect(bx - 50, by - 50, 100, 100); c.beginPath(); c.moveTo(bx, by); c.lineTo(bx - clamp(dx * 3, -50, 50), by - clamp(dz * 3, -50, 50)); c.stroke(); h.font(10, 600); h.text('DRIFT', bx, by + 64, 'center');
    // gauges
    const tq = this.collective * this.rpm * this.rpm * 100;
    const hdg = ((-Math.atan2(f.x, f.z) / DEG) % 360 + 360) % 360;
    h.font(16, 700); h.text(String(Math.round(hdg) % 360).padStart(3, '0') + '°', W / 2, 40, 'center');
    h.panel(14, H - 230, [['ENGINE', this.engineOn ? 'RUN' : 'OFF', !this.engineOn], ['ROTOR RPM', Math.round(this.rpm * 100) + '%', this.rpm < 0.9 && this.engineOn], ['TORQUE', Math.round(tq) + '%', tq > 95], ['COLLECTIVE', Math.round(this.collective * 100) + '%'], ['SAS', this.sas ? 'ON' : 'OFF', !this.sas],
      ['FUEL', Math.round(this.fuel) + ' kg', this.fuel < 200], ['GUN', String(this.gunAmmo)], ['ROCKETS', String(Math.floor(this.rockets))], ['AIRFRAME', Math.round(this.hp / this.maxHp * 100) + '%', this.hp < 60]], col);
    h.minimap(W - 100, H - 100, 170, Math.PI + Math.atan2(f.x, f.z), col);
    if (!this.engineOn && this.rpm < 0.05) { h.font(15, 700); h.text('Cold aircraft — follow the start-up procedure on the panel (or press I)', W / 2, H / 2 + 90, 'center', col); }
    else if (this.rpm >= 0.99 && this.onGround && this.collective < 0.3) { h.font(14, 600); h.text('Rotor at 100% — raise collective (Shift) to lift off', W / 2, H / 2 + 90, 'center', col); }
    if (this.resupplying) { h.font(14, 600); h.text('REFUELLING & REARMING', W / 2, H / 2 + 115, 'center', '#f2c230'); }
  }
}
function input_zoom(v) { return v.g.input.down('KeyZ'); }
