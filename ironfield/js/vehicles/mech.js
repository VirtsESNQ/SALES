import * as THREE from 'three';
import { Vehicle } from './base.js';
import { metal, glow, glass, box, cyl, clamp, damp, wrapAngle, approach, rand, DEG } from '../util.js';

const L1 = 3.6, L2 = 3.8, HIP = 7.0, ANKLE = 0.6;

export class Mech extends Vehicle {
  constructor(g) {
    super(g);
    this.name = 'MW-7 Warden walker'; this.radius = 6; this.maxHp = this.hp = 400; this.hudColor = '#8ff0ff'; this.fov = 70;
    this.legYaw = 0; this.torsoYaw = 0; this.aimYaw = 0; this.aimPitch = 0; this.armPitch = 0;
    this.speed = 0; this.throttle = 0; this.vy = 0; this.airborne = false; this.phase = 0; this.groundY = 0;
    this.heat = 20; this.shutdown = true; this.batt = false; this.spool = 0; this.starting = false; this.gyro = false; this.pump = false; this.armed = false; this.wAC = true; this.wMS = true; this.jjArm = false; this.autoSteer = true; this.override = false; this.jet = 100; this.coolant = 3;
    this.acAmmo = 480; this.msAmmo = 36; this.acCD = 0; this.acSide = 0; this.salvo = 0; this.salvoCD = 0;
    this.lockCand = null; this.lockT = 0; this.locked = null; this.aimDist = 600; this.zoom = false;
    this.help = [['Cursor', 'Aim torso & arms'], ['Screen edge', 'Turn view (legs follow)'], ['Panel', 'Start-up, throttle, weapons'], ['W / S', 'Throttle up / down'], ['A / D', 'Turn legs'], ['I', 'Auto start'],
      ['LMB', 'Autocannons'], ['RMB', 'Missile salvo (lock)'], ['Space', 'Jump jets'], ['F', 'Coolant flush'], ['O', 'Shutdown override'], ['Z', 'Zoom']];
    this.build();
  }
  build() {
    const armor = metal(0x6f7663, { metalness: 0.55, roughness: 0.5 }), dark = metal(0x2c302b, { metalness: 0.7, roughness: 0.45 }), trim = metal(0xb8792a, { metalness: 0.4, roughness: 0.5 }), steel = metal(0x8d9196, { metalness: 0.9, roughness: 0.3 });
    const R = this.root;
    this.pelvis = new THREE.Group(); this.pelvis.position.y = HIP; R.add(this.pelvis);
    box(3.4, 1.3, 2.4, dark, 0, 0.2, 0, this.pelvis); cyl(0.9, 0.9, 4.4, steel, 14, this.pelvis, 'x');
    this.torso = new THREE.Group(); this.torso.position.y = 0.9; this.pelvis.add(this.torso);
    const T = this.torso;
    const hull = new THREE.Group(); T.add(hull);
    box(5.4, 3.0, 4.0, armor, 0, 2.4, -0.2, hull);
    const brow = box(5.0, 1.2, 1.6, armor, 0, 3.7, 1.6, hull); brow.rotation.x = -0.35;
    const chin = box(4.6, 1.3, 1.4, armor, 0, 1.2, 1.7, hull); chin.rotation.x = 0.4;
    box(5.6, 0.25, 4.2, trim, 0, 3.95, -0.2, hull);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.75, 0.15), glass(0x18323f)); canopy.position.set(0, 2.85, 1.86); canopy.rotation.x = -0.12; hull.add(canopy);
    box(1.6, 2.2, 2.0, dark, 0, 2.5, -2.6, hull); // reactor block
    for (const s of [-1, 1]) {
      const v = cyl(0.25, 0.25, 2.2, steel, 8, hull); v.position.set(s * 0.6, 2.5, -3.7); v.rotation.z = Math.PI / 2;
      const ant = cyl(0.04, 0.04, 3, steel, 4, hull); ant.position.set(s * 2.4, 5.2, -1.4);
    }
    this.jetGlow = [];
    for (const s of [-1, 1]) {
      const n = cyl(0.55, 0.75, 1.4, dark, 12, T); n.position.set(s * 1.3, 1.6, -2.9); n.rotation.x = 0.4;
      const gl = new THREE.Mesh(new THREE.ConeGeometry(0.55, 4, 12, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.6, 0.6), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
      gl.position.set(s * 1.3, 0.2, -3.5); gl.rotation.x = Math.PI + 0.4; gl.visible = false; T.add(gl); this.jetGlow.push(gl);
    }
    // shoulder missile pods
    this.pods = [];
    for (const s of [-1, 1]) {
      const pod = new THREE.Group(); pod.position.set(s * 3.7, 4.3, 0); T.add(pod);
      box(1.9, 1.7, 2.8, armor, 0, 0, 0, pod); box(2.0, 0.2, 2.9, trim, 0, 0.9, 0, pod);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const t = cyl(0.22, 0.22, 0.2, dark, 8, pod, 'z'); t.position.set(-0.55 + i * 0.55, -0.35 + j * 0.7, 1.42); }
      this.pods.push(pod);
    }
    // arms with autocannons
    this.arms = []; this.muzzles = [];
    for (const s of [-1, 1]) {
      const sh = new THREE.Group(); sh.position.set(s * 3.4, 2.4, 0.2); T.add(sh);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 12), dark); sh.add(ball);
      const arm = new THREE.Group(); arm.position.x = s * 0.9; sh.add(arm);
      box(1.3, 2.4, 1.3, armor, 0, -1.0, 0, arm);
      box(1.5, 1.5, 3.6, armor, 0, -2.2, 1.2, arm); box(1.6, 0.25, 3.7, trim, 0, -1.4, 1.2, arm);
      const bar = cyl(0.2, 0.26, 3.6, steel, 12, arm, 'z'); bar.position.set(0, -2.2, 4.6);
      const brake = cyl(0.32, 0.32, 0.6, dark, 10, arm, 'z'); brake.position.set(0, -2.2, 6.3);
      const m = new THREE.Object3D(); m.position.set(0, -2.2, 6.8); arm.add(m); this.muzzles.push(m);
      this.arms.push(arm);
    }
    // legs
    this.legs = [];
    for (const s of [-1, 1]) {
      const hip = new THREE.Group(); hip.position.set(s * 2.1, 0, 0); this.pelvis.add(hip);
      box(1.4, L1, 1.6, armor, 0, -L1 / 2, 0, hip); cyl(0.3, 0.3, 2.8, steel, 8, hip).position.set(s * -0.75, -L1 / 2, -0.6);
      const knee = new THREE.Group(); knee.position.y = -L1; hip.add(knee);
      const kc = new THREE.Mesh(new THREE.SphereGeometry(0.85, 14, 10), dark); knee.add(kc); box(1.4, 1.2, 0.5, trim, 0, -0.2, 0.8, knee);
      box(1.2, L2, 1.4, armor, 0, -L2 / 2, -0.1, knee); cyl(0.25, 0.25, 3, steel, 8, knee).position.set(0, -L2 / 2, -0.95);
      const ankle = new THREE.Group(); ankle.position.y = -L2; knee.add(ankle);
      ankle.add(new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 8), dark));
      box(2.0, 0.55, 3.4, dark, 0, -0.32, 0.5, ankle); box(1.6, 0.4, 1.2, armor, 0, -0.1, 1.9, ankle); box(1.4, 0.4, 0.9, armor, 0, -0.15, -1.3, ankle);
      const foot = new THREE.Object3D(); foot.position.y = -0.6; ankle.add(foot);
      this.legs.push({ hip, knee, ankle, foot, side: s, lastPhase: 0 });
    }
    R.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    // cockpit (only visible from the inside)
    this.anchor = new THREE.Object3D(); this.anchor.position.set(0, 2.9, 1.5); T.add(this.anchor);
    const cp = new THREE.Group(); this.anchor.add(cp);
    const frame = metal(0x1d211e, { metalness: 0.6, roughness: 0.6 });
    box(3.2, 0.9, 0.9, frame, 0, -0.75, 0.75, cp).rotation.x = -0.5;
    box(3.4, 0.25, 0.5, frame, 0, 0.62, 0.85, cp);
    for (const s of [-1, 1]) { const p = box(0.18, 1.6, 0.18, frame, s * 1.2, 0, 1.0, cp); p.rotation.z = s * 0.25; }
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.35), glow(0x2fd0ff, 1.2)); scr.position.set(-0.7, -0.55, 0.58); scr.rotation.set(-0.5, Math.PI, 0); cp.add(scr);
    const scr2 = scr.clone(); scr2.position.x = 0.7; scr2.material = glow(0xffa040, 1.1); cp.add(scr2);
    cp.visible = false; this.showInFirst.push(cp); this.hideInFirst.push(hull);
  }
  spawn() {
    const w = this.g.world; const x = 560, z = 120;
    this.pos.set(x, w.heightAt(x, z), z); this.legYaw = this.aimYaw = Math.PI * 0.5; this.root.rotation.y = this.legYaw; this.groundY = this.pos.y;
  }
  update(dt, input) {
    const g = this.g, w = g.world, fx = g.fx;
    if (!this.alive) { this.speed = damp(this.speed, 0, 2, dt); return; }
    // --- view: push the cursor towards a screen edge to turn the view
    const ed = this.edge(input), rate = this.zoom ? 0.35 : 1.3;
    this.aimYaw -= ed.x * rate * dt; this.aimPitch = clamp(this.aimPitch - ed.y * rate * 0.6 * dt, -0.45, 0.6);
    if (input.hit('KeyC')) this.aimYaw = this.legYaw + this.torsoYaw;
    const rel = clamp(wrapAngle(this.aimYaw - this.legYaw), -2.1, 2.1);
    this.aimYaw = this.legYaw + rel;
    // --- torso and arms track the point under the cursor
    const cur = this.aimFromCursor(4000); this.cursorPt = cur.point;
    const o = this.pos.clone(); o.y += HIP + 3.3; const dv = cur.point.clone().sub(o);
    const relT = clamp(wrapAngle(Math.atan2(dv.x, dv.z) - this.legYaw), -2.1, 2.1), pitchT = clamp(Math.atan2(dv.y, Math.hypot(dv.x, dv.z)), -0.5, 0.7);
    if (!this.shutdown) { this.torsoYaw = approach(this.torsoYaw, relT, 1.7 * dt); this.armPitch = approach(this.armPitch, pitchT, 1.3 * dt); }
    if (input.hit('KeyZ')) this.zoom = !this.zoom;
    // --- reactor start-up
    if (this.starting) { this.spool += dt / 5; if (this.spool >= 1) { this.spool = 1; this.starting = false; this.shutdown = false; g.hud.message('Reactor online'); g.audio.beep(660, 0.2, 0.1); } }
    if (input.hit('KeyI')) this.autoStart();
    // --- heat
    if (input.hit('KeyO')) { this.override = !this.override; g.hud.message(this.override ? 'Shutdown override ENGAGED' : 'Shutdown override off'); }
    if ((input.hit('KeyF') || this.flush) && this.coolant > 0 && this.heat > 15) { this.coolant--; this.heat = Math.max(0, this.heat - 45); for (let i = 0; i < 20; i++) fx.smoke(this.pos.clone().add(new THREE.Vector3(rand(-3, 3), 9, rand(-3, 3))), new THREE.Vector3(rand(-4, 4), rand(4, 9), rand(-4, 4)), 2, 2, 0xffffff, 0.6); g.hud.message('Coolant flushed'); }
    const gh = w.heightAt(this.pos.x, this.pos.z), wave = w.waveHeight(this.pos.x, this.pos.z), depth = gh < 0 ? wave - gh : 0;
    this.heat = Math.max(0, this.heat - ((this.pump ? 6.5 : 1.8) + (depth > 1 ? 9 : 0)) * dt);
    if (this.heat >= 100 && !this.override && !this.shutdown) { this.shutdown = true; this.spool = 0; g.hud.message('HEAT CRITICAL — REACTOR SCRAM. Restart below 40% heat', 4); g.audio.beep(300, 0.6, 0.15, 'sawtooth'); }
    if (this.heat > 100 && this.override) { this.hp -= 6 * dt; if (this.hp <= 0) this.destroy('REACTOR BREACH'); }
    if (this.heat > 82) g.audio.warn(880, 0.5, g.time);
    // --- locomotion
    if (input.down('KeyW')) this.throttle = Math.min(1, this.throttle + 0.7 * dt);
    if (input.down('KeyS')) this.throttle = Math.max(-0.4, this.throttle - 0.7 * dt);
    if (input.hit('KeyX')) this.throttle = 0;
    const maxSp = 17.5; const mobile = !this.shutdown && this.gyro; let target = mobile ? this.throttle * maxSp : 0;
    if (!this.gyro && !this.shutdown && Math.abs(this.throttle) > 0.05 && g.time - (this._gyMsg || -9) > 3) { this._gyMsg = g.time; g.hud.message('GYRO OFFLINE — legs locked'); }
    const fwd = new THREE.Vector3(Math.sin(this.legYaw), 0, Math.cos(this.legYaw));
    const ahead = w.heightAt(this.pos.x + fwd.x * 4 * Math.sign(this.speed || 1), this.pos.z + fwd.z * 4 * Math.sign(this.speed || 1));
    const grade = (ahead - gh) / 4;
    if (grade > 0.3) target *= clamp(1 - (grade - 0.3) * 2.5, 0, 1);
    if (depth > 1) target *= clamp(1 - depth / 14, 0.25, 1);
    if (!this.airborne) this.speed = approach(this.speed, target, (Math.abs(target) > Math.abs(this.speed) ? 3.2 : 6) * dt);
    if (ahead < -11 && this.speed > 0 && !this.airborne) { this.speed = 0; g.hud.message('Water too deep'); }
    let turn = mobile ? input.axis('KeyD', 'KeyA') : 0;
    if (mobile && !turn && this.autoSteer) { const d = wrapAngle(this.aimYaw - this.legYaw); if (Math.abs(d) > 0.08 && Math.abs(this.throttle) > 0.05) turn = clamp(d * 2, -1, 1); }
    const tr = (0.75 - 0.3 * Math.abs(this.speed) / maxSp) * (this.airborne ? 0.4 : 1);
    this.legYaw += turn * tr * dt; this.aimYaw += turn * tr * dt; // torso is carried by the legs
    this.root.rotation.y = this.legYaw;
    fwd.set(Math.sin(this.legYaw), 0, Math.cos(this.legYaw));
    this.vel.set(fwd.x * this.speed, this.vy, fwd.z * this.speed);
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    for (const o of w.obstacles) { const dx = this.pos.x - o.x, dz = this.pos.z - o.z, d = Math.hypot(dx, dz), r = o.r + 4; if (d < r && this.pos.y < o.top) { this.pos.x = o.x + dx / d * r; this.pos.z = o.z + dz / d * r; this.speed *= 0.5; } }
    // --- jump jets / vertical
    const ground = w.heightAt(this.pos.x, this.pos.z);
    const jetting = !!((input.down("Space") || this.jjHeld) && this.jet > 0 && !this.shutdown && this.jjArm);
    this.jetGlow.forEach((j) => { j.visible = jetting; j.scale.y = rand(0.8, 1.2); });
    if (jetting) {
      this.vy += 23 * dt; this.jet -= 28 * dt; this.heat += 9 * dt; this.airborne = true;
      if (Math.random() < 0.9) for (const s of [-1, 1]) { const p = new THREE.Vector3(s * 1.3, HIP - 1, -3.6).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.legYaw + this.torsoYaw).add(this.pos); fx.spawn(p, { tex: 'fire', add: true, vel: new THREE.Vector3(rand(-2, 2), -25, rand(-2, 2)), life: 0.25, size: 1.4, size1: 3, drag: 2 }); fx.smoke(p, new THREE.Vector3(rand(-2, 2), -12, rand(-2, 2)), 1.5, 2.5, 0x8a8478, 0.35); }
    } else this.jet = Math.min(100, this.jet + (this.airborne ? 0 : 9) * dt);
    if (this.airborne) {
      this.vy -= 9.81 * dt; this.pos.y += this.vy * dt;
      if (this.pos.y <= ground && this.vy <= 0) {
        if (this.vy < -13) this.takeDamage((-this.vy - 13) * 6);
        this.shake = Math.min(1, -this.vy / 15); this.airborne = false; this.vy = 0; this.pos.y = ground; g.audio.thud(1.4); fx.dust(this.pos.clone(), 2.5);
      }
    } else { this.pos.y = damp(this.pos.y, ground, 18, dt); if (this.pos.y < ground) this.pos.y = ground; }
    // --- gait
    const sp = Math.abs(this.speed);
    const stride = clamp(2.5 + sp * 0.55, 2.5, 11);
    if (sp > 0.3 && !this.airborne) this.phase += Math.sign(this.speed) * Math.PI * 2 * sp / stride * dt;
    else this.phase = damp(this.phase, Math.round(this.phase / Math.PI) * Math.PI, 4, dt);
    const amp = sp > 0.3 ? stride / 4 : 0;
    let bob = 0;
    this.legs.forEach((L, i) => {
      const ph = this.phase + i * Math.PI;
      const s = Math.sin(ph), cph = Math.cos(ph);
      let z = -amp * cph, lift = this.airborne ? 0.8 : (s > 0 ? s * Math.min(1.4, 0.4 + sp * 0.08) : 0);
      if (this.airborne) z = 0.6 * (i ? 1 : -1);
      // conform foot to terrain
      const fw = new THREE.Vector3(L.side * 2.1, 0, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.legYaw).add(this.pos);
      const tOff = this.airborne ? 0 : clamp(w.heightAt(fw.x, fw.z) - this.pos.y, -1.5, 1.5);
      this.solveLeg(L, z, -(HIP + bob - ANKLE) + lift + tOff);
      // footfall
      const wrapped = ((ph % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      if (sp > 0.5 && L.lastPhase < Math.PI && wrapped >= Math.PI && !this.airborne) this.footfall(fw);
      L.lastPhase = wrapped;
      bob += -Math.abs(Math.sin(ph)) * 0.0;
    });
    const bobAmt = sp > 0.3 ? -Math.abs(Math.sin(this.phase)) * 0.35 * Math.min(1, sp / 8) : 0;
    this.pelvis.position.y = HIP + bobAmt;
    this.pelvis.rotation.z = Math.sin(this.phase) * 0.03 * Math.min(1, sp / 6);
    this.pelvis.rotation.x = clamp(this.speed / maxSp, -0.5, 1) * 0.06;
    this.torso.rotation.y = this.torsoYaw;
    this.arms.forEach((a) => { a.rotation.x = -this.armPitch; });
    // --- weapons
    this.acCD -= dt; this.salvoCD -= dt;
    const wDir = this.weaponDir();
    const origin = new THREE.Vector3(0, HIP + 3.3, 0).add(this.pos);
    this.aimDist = Math.max(30, cur.point.distanceTo(origin));
    const conv = origin.clone().addScaledVector(wDir, this.aimDist);
    if (!this.shutdown && input.mouse.b[0] && this.wAC && this.acCD <= 0 && this.acAmmo > 0 && this.armedCheck()) {
      this.acCD = 0.16; this.acAmmo--; this.heat += 1.5;
      const mz = this.muzzles[this.acSide]; this.acSide ^= 1;
      const mp = mz.getWorldPosition(new THREE.Vector3());
      const dir = conv.clone().sub(mp).normalize(); dir.x += rand(-0.002, 0.002); dir.y += rand(-0.002, 0.002);
      g.proj.fire({ pos: mp, vel: dir.multiplyScalar(950), type: 'bullet', owner: 'player', damage: 11, splash: 3, grav: 9.81, life: 3, scale: 2.2 });
      fx.muzzle(mp, 2.4); fx.smoke(mp, new THREE.Vector3(0, 2, 0), 0.8, 1.2, 0xaaaaaa, 0.3); g.audio.shot('autocannon', 0, 0.8); this.shake = Math.max(this.shake, 0.18);
      const arm = this.arms[this.acSide ^ 1]; arm.position.z = -0.35;
    }
    this.arms.forEach((a) => { a.position.z = damp(a.position.z, 0, 12, dt); });
    // missile lock
    const cand = this.shutdown ? null : this.findLock(origin, wDir, 0.12, 2200);
    if (cand && cand === this.lockCand) { this.lockT += dt; if (this.lockT > 1.2 && this.locked !== cand) { this.locked = cand; g.audio.beep(1600, 0.25, 0.1); } }
    else { this.lockCand = cand; this.lockT = 0; this.locked = null; }
    if (this.lockCand && !this.locked) g.audio.warn(900, 0.25, g.time);
    if ((input.mouse.hit[2] || this.fireMs) && !this.shutdown && this.wMS && this.msAmmo > 0 && this.salvo <= 0 && this.armedCheck()) this.salvo = Math.min(6, this.msAmmo);
    if (this.salvo > 0 && this.salvoCD <= 0) {
      this.salvo--; this.msAmmo--; this.salvoCD = 0.11; this.heat += 3;
      const pod = this.pods[this.salvo % 2]; const p = new THREE.Vector3(rand(-0.5, 0.5), rand(-0.3, 0.3), 1.6); pod.localToWorld(p);
      const dir = wDir.clone(); dir.y += 0.12; dir.normalize();
      g.proj.fire({ pos: p, vel: dir.multiplyScalar(80).add(this.vel), type: 'missile', owner: 'player', damage: 32, splash: 7, life: 7, target: this.locked, turn: 2.2, accel: 300, maxSpeed: 420, boost: 0.15 });
      g.audio.shot('missile', 0, 0.8); fx.smoke(p, new THREE.Vector3(0, 0, 0), 2, 1.5, 0xcccccc, 0.5);
    }
    this.flush = false; this.fireMs = false;
    // resupply
    if (this.inResupply()) { this.acAmmo = Math.min(480, this.acAmmo + 120 * dt); this.msAmmo = Math.min(36, this.msAmmo + 6 * dt); this.hp = Math.min(this.maxHp, this.hp + 40 * dt); if (this.coolant < 3 && Math.random() < dt) this.coolant++; }
    this.acAmmo = Math.floor(this.acAmmo * 100) / 100;
    // audio
    g.audio.engine({ rumble: 0.18 + sp * 0.01, rumbleF: 120 + sp * 6, tone: 0.05 + (this.shutdown ? 0 : 0.03), toneF: 46 + sp * 1.5, whine: this.shutdown ? 0 : 0.015, whineF: 900 + this.heat * 6, wind: jetting ? 0.35 : 0, windF: 500 });
  }
  autoStart() { this.batt = true; this.pump = true; this.gyro = true; if (this.shutdown && !this.starting) this.startReactor(); this.armed = true; this.jjArm = true; }
  startReactor() {
    const g = this.g; if (!this.batt) return g.hud.message('No power — BATTERY is off');
    if (this.heat > 40) return g.hud.message('Reactor too hot to restart (' + Math.round(this.heat) + '%)');
    if (!this.shutdown || this.starting) return; this.starting = true; this.spool = 0; g.hud.message('Reactor ignition…'); g.audio.beep(330, 0.3, 0.1);
  }
  checklist() {
    return [['BATTERY — ON', this.batt], ['REACTOR START — online', !this.shutdown], ['COOLANT PUMP — ON', this.pump], ['GYRO — ON (legs unlock)', this.gyro], ['THROTTLE — set lever', Math.abs(this.throttle) > 0.05], ['MASTER ARM — ARMED', this.armed]];
  }
  cockpit() {
    return { style: 'mech', look: 'aim',
      hero: [{ kind: 'throttle', item: 'Throttle', pos: [-0.42, -0.48, -0.46], a0: 0.55, a1: -0.55, len: 0.18, label: 'DRIVE' },
        { kind: 'grip', pos: [0.43, -0.52, -0.46], get: () => ({ x: clamp(-this.torsoYaw * 0.7, -1, 1), y: clamp(this.armPitch * 1.6, -1, 1) }) }],
      help: [['Screen edge', 'Turn the view (legs follow)'], ['Space', 'Jump jets'], ['W / S', 'Drive lever']],
      dials: () => [
        { label: 'GROUND SPEED', unit: 'KM/H', v: Math.abs(this.speed) * 3.6, min: 0, max: 80, ticks: 8 },
        { label: 'REACTOR', unit: 'OUTPUT %', v: this.shutdown ? this.spool * 100 : 100, min: 0, max: 120, ticks: 6, green: [90, 110] },
        { label: 'CORE HEAT', unit: '%', v: this.heat, min: 0, max: 120, ticks: 6, amber: [65, 82], red: [82, 120], hot: this.heat > 82 },
        { label: 'JUMP JETS', unit: '%', v: this.jet, min: 0, max: 100, ticks: 5 },
        { label: 'ARMOUR', unit: '%', v: this.hp / this.maxHp * 100, min: 0, max: 100, ticks: 5, red: [0, 30] },
        { label: 'COOLANT', unit: 'CHARGES', v: this.coolant, min: 0, max: 3, ticks: 3, red: [0, 0.5] }] };
  }
  panelSpec() {
    return [
      { title: 'Power', items: [
        { t: 'switch', label: 'Battery', get: () => this.batt, set: (v) => { this.batt = v; if (!v) { this.shutdown = true; this.starting = false; } } },
        { t: 'button', label: 'Reactor', cap: 'START', act: () => this.startReactor(), lamp: () => (this.starting ? 'amber' : !this.shutdown ? 'on' : '') },
        { t: 'switch', label: 'Coolant pump', get: () => this.pump, set: (v) => { this.pump = v; } },
        { t: 'switch', label: 'Gyro', get: () => this.gyro, set: (v) => { this.gyro = v; } },
        { t: 'gauge', label: 'Heat', get: () => this.heat / 100, hot: (v) => v > 0.82 },
      ] },
      { title: 'Drive', items: [
        { t: 'lever', label: 'Throttle', min: -0.4, max: 1, detents: [0], get: () => this.throttle, set: (v) => { this.throttle = v; }, fmt: (v) => Math.round(v * 100) + '%' },
        { t: 'switch', label: 'Legs follow view', get: () => this.autoSteer, set: (v) => { this.autoSteer = v; } },
        { t: 'button', label: 'All stop', cap: 'STOP', act: () => { this.throttle = 0; } },
        { t: 'switch', label: 'Jump jets', on: 'ARMED', off: 'SAFE', get: () => this.jjArm, set: (v) => { this.jjArm = v; } },
        { t: 'button', label: 'Jets', cap: 'BURN', hold: true, act: (d) => { this.jjHeld = d; } },
      ] },
      { title: 'Weapons', items: [
        { t: 'switch', label: 'Master arm', on: 'ARMED', off: 'SAFE', guard: true, get: () => this.armed, set: (v) => { this.armed = v; } },
        { t: 'switch', label: 'Autocannons', get: () => this.wAC, set: (v) => { this.wAC = v; } },
        { t: 'switch', label: 'Missiles', get: () => this.wMS, set: (v) => { this.wMS = v; } },
        { t: 'button', label: 'Salvo', cap: 'FIRE', act: () => { this.fireMs = true; }, lamp: () => (this.locked ? 'red' : this.lockCand ? 'amber' : '') },
        { t: 'button', label: 'Coolant', cap: 'FLUSH ' , act: () => { this.flush = true; }, lamp: () => (this.coolant > 0 ? 'on' : '') },
        { t: 'switch', label: 'Override', on: 'ON', off: 'OFF', guard: true, get: () => this.override, set: (v) => { this.override = v; } },
        { t: 'switch', label: 'Zoom', get: () => this.zoom, set: (v) => { this.zoom = v; } },
      ] },
    ];
  }
  footfall(p) {
    const d = this.g.camera.position.distanceTo(p);
    this.g.audio.thud(1 / (1 + d / 60)); this.shake = Math.max(this.shake, this.firstPerson ? 0.35 : 0.18);
    const w = this.g.world; const h = w.heightAt(p.x, p.z);
    if (h < 0) this.g.fx.splash(new THREE.Vector3(p.x, w.waveHeight(p.x, p.z), p.z), 0.7); else this.g.fx.dust(new THREE.Vector3(p.x, h, p.z), 1.1);
  }
  solveLeg(L, fz, fy) {
    let d = Math.hypot(fz, fy); d = clamp(d, 1, L1 + L2 - 0.02);
    const aT = Math.atan2(-fz, -fy);
    const alpha = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
    const gamma = Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1));
    L.hip.rotation.x = aT - alpha; L.knee.rotation.x = Math.PI - gamma; L.ankle.rotation.x = -(L.hip.rotation.x + L.knee.rotation.x) - this.pelvis.rotation.x;
  }
  weaponDir() { const y = this.legYaw + this.torsoYaw, p = this.armPitch; return new THREE.Vector3(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)); }
  updateCamera(cam, dt) {
    cam.fov = damp(cam.fov, this.zoom ? 22 : this.fov, 10, dt); cam.updateProjectionMatrix();
    if (this.firstPerson) {
      this.anchor.getWorldPosition(cam.position);
      // the pilot looks where they aim; the torso lags behind
      cam.rotation.order = "YXZ"; cam.rotation.y = this.aimYaw + Math.PI; cam.rotation.x = this.aimPitch; cam.rotation.z = this.pelvis.rotation.z * 0.5;
      this.applyShake(cam, dt);
    } else {
      const c = this.pos.clone(); c.y += HIP + 5;
      const right = new THREE.Vector3(-Math.cos(this.aimYaw), 0, Math.sin(this.aimYaw));
      c.addScaledVector(right, 3.5);
      this.orbitCam(cam, dt, c, this.aimYaw, this.aimPitch * 0.85, this.zoom ? 10 : 24, 14);
    }
  }
  drawHUD(h, W, H) {
    const c = h.ctx, col = this.hudColor, cx = W / 2, cy = H / 2;
    c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 1.5;
    // desired aim (camera centre)
    const kx = (this.g.input.mx + 1) / 2 * W, ky = (this.g.input.my + 1) / 2 * innerHeight;
    c.beginPath(); c.arc(kx, ky, 2.5, 0, 7); c.fill();
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.beginPath(); c.moveTo(kx + a * 10, ky + b * 10); c.lineTo(kx + a * 22, ky + b * 22); c.stroke(); }
    // actual weapon convergence
    const conv = new THREE.Vector3(0, HIP + 3.3, 0).add(this.pos).addScaledVector(this.weaponDir(), this.aimDist);
    const s = h.project(conv);
    if (s) { c.beginPath(); c.arc(s.x, s.y, 16, 0, 7); c.stroke(); c.beginPath(); c.moveTo(s.x - 26, s.y); c.lineTo(s.x - 18, s.y); c.moveTo(s.x + 18, s.y); c.lineTo(s.x + 26, s.y); c.stroke(); }
    if (this.lockCand) { const p = h.project(this.lockCand.pos); if (p) { const k = this.locked ? 1 : this.lockT / 1.2; const r = 40 - 22 * Math.min(1, k); c.strokeStyle = this.locked ? '#ff4b3a' : col; c.strokeRect(p.x - r, p.y - r, r * 2, r * 2); } }
    h.targets(col, 2500, this.locked);
    // compass
    this.compass(h, W, this.aimYaw, col);
    // torso twist indicator
    const tx = cx, ty = H - 70; c.strokeStyle = col; c.globalAlpha = 0.8;
    c.beginPath(); c.arc(tx, ty, 34, Math.PI + 0.4, -0.4); c.stroke();
    const lx = tx + Math.sin(-this.torsoYaw) * 34, ly = ty - Math.cos(this.torsoYaw) * 34;
    c.beginPath(); c.moveTo(tx, ty); c.lineTo(lx, ly); c.stroke(); c.fillRect(tx - 6, ty - 3, 12, 12);
    c.globalAlpha = 1; h.font(11, 600); h.text('TORSO ' + Math.round(-this.torsoYaw / DEG) + '°', tx, ty + 24, 'center', col);
    // throttle ladder
    const bx = cx - 250, by = cy - 90; c.strokeStyle = col; c.strokeRect(bx, by, 10, 180);
    const zeroY = by + 180 * (1 / 1.4); c.beginPath(); c.moveTo(bx - 6, zeroY); c.lineTo(bx + 16, zeroY); c.stroke();
    const ty2 = zeroY - this.throttle * 180 / 1.4; c.fillRect(bx, Math.min(ty2, zeroY), 10, Math.abs(zeroY - ty2));
    h.font(18, 700); h.text(Math.round(this.speed * 3.6) + ' km/h', bx - 14, cy + 4, 'right', col);
    h.font(11, 600); h.text('THR', bx + 5, by - 8, 'center', col);
    // heat
    const hx = cx + 240; c.strokeRect(hx, by, 10, 180); const hf = clamp(this.heat / 120, 0, 1);
    c.fillStyle = this.heat > 82 ? '#ff5a3c' : col; c.fillRect(hx, by + 180 * (1 - hf), 10, 180 * hf);
    c.fillStyle = '#ff5a3c'; c.fillRect(hx - 5, by + 180 * (1 - 100 / 120), 20, 2);
    h.font(18, 700); h.text(Math.round(this.heat) + '%', hx + 24, cy + 4, 'left', this.heat > 82 ? '#ff5a3c' : col); h.font(11, 600); h.text('HEAT', hx + 5, by - 8, 'center', col);
    h.panel(14, H - 196, [['ARMOUR', Math.round(this.hp / this.maxHp * 100) + '%', this.hp < 120], ['AUTOCANNON', Math.floor(this.acAmmo) + ''], ['MISSILES', Math.floor(this.msAmmo) + (this.salvo ? ' FIRING' : '')], ['JUMP JETS', Math.round(this.jet) + '%'], ['COOLANT', this.coolant + ' / 3'], ['REACTOR', this.starting ? 'SPOOLING ' + Math.round(this.spool * 100) + '%' : this.shutdown ? 'OFFLINE' : this.override ? 'OVERRIDE' : 'NOMINAL', this.shutdown || this.override], ['ALT AGL', (this.pos.y - this.g.world.heightAt(this.pos.x, this.pos.z)).toFixed(1) + ' m']], col);
    h.minimap(W - 100, H - 100, 170, Math.PI + this.legYaw, col);
    if (this.shutdown && !this.starting) { h.font(22, 700); h.text(this.batt ? 'REACTOR OFFLINE — press REACTOR START' : 'COLD START — follow the procedure on the panel', cx, cy - 80, 'center', '#ff5a3c'); }
    if (this.inResupply()) { h.font(14, 600); h.text('RESUPPLYING', cx, cy + 90, 'center', '#f2c230'); }
  }
  compass(h, W, yaw, col) {
    const c = h.ctx, cx = W / 2, y = 34, span = 320; const hdg = ((-yaw / DEG) % 360 + 360) % 360; // 0 = +Z (north)
    c.strokeStyle = col; c.fillStyle = col; h.font(11, 600);
    for (let a = Math.floor(hdg - 60); a <= hdg + 60; a++) {
      if (a % 5) continue; const x = cx + (a - hdg) / 60 * span / 2 * 1.6; const big = a % 30 === 0;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + (big ? 10 : 5)); c.stroke();
      if (big) { const n = ((a % 360) + 360) % 360; h.text({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[n] || String(n / 10).padStart(2, '0'), x, y - 4, 'center'); }
    }
    c.beginPath(); c.moveTo(cx, y + 14); c.lineTo(cx - 5, y + 22); c.lineTo(cx + 5, y + 22); c.fill();
    h.font(13, 700); h.text(String(Math.round(hdg) % 360).padStart(3, '0'), cx, y + 36, 'center');
  }
}
