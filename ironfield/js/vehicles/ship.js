import * as THREE from 'three';
import { Vehicle } from './base.js';
import { metal, glow, box, cyl, clamp, damp, wrapAngle, approach, rand, DEG, ballisticAngle, detail } from '../util.js';

const ORDERS = [['FULL ASTERN', -9], ['HALF ASTERN', -4.5], ['STOP', 0], ['SLOW AHEAD', 6], ['HALF AHEAD', 14], ['FULL AHEAD', 23], ['FLANK', 31]];
const KN = 0.5144;
const SHELL_V = 460;

export class Ship extends Vehicle {
  constructor(g) {
    super(g);
    this.name = 'DDG-71 Resolute destroyer'; this.radius = 32; this.maxHp = this.hp = 900; this.hudColor = '#e6f3ff'; this.fov = 72;
    this.yaw = 0; this.speed = 0; this.order = 2; this.rudder = 0; this.yawRate = 0; this.pitch = 0; this.roll = 0; this.heave = 0;
    this.aimYaw = 0; this.aimPitch = -0.1; this.zoom = false; this.aim = null;
    this.gt = [{ rpm: 0, st: false }, { rpm: 0, st: false }]; this.armed = false; this.mountOn = [true, true, true]; this.vlsArm = false; this.zoomT = false; this.fireReq = false; this.launchReq = false;
    this.vls = 16; this.ciwsAmmo = 1500; this.ciwsAuto = false; this.ciwsCD = 0; this.salvoCount = 0;
    this.lockCand = null; this.lockT = 0; this.locked = null; this.grounded = false;
    this.help = [['Cursor', 'Lay the guns on a point'], ['Screen edge', 'Train the director'], ['LMB', 'Main battery salvo'], ['RMB (hold)', 'Gunsight zoom'], ['Panel', 'Turbines, telegraph, helm, weapons'], ['W / S', 'Engine telegraph ±'], ['A / D', 'Rudder'], ['I', 'Auto start'],  ['Space', 'Launch VLS missile (lock)'], ['K', 'CIWS auto on/off']];
    this.build();
  }
  build() {
    const R = this.root; const d = detail();
    // hull: extruded plan form, narrowed towards the keel
    const prof = [[-75, 7.6], [-60, 8.8], [-30, 9.2], [10, 9.2], [35, 8.2], [52, 6.2], [64, 3.6], [72, 1.0], [76, 0]];
    const sh = new THREE.Shape(); sh.moveTo(prof[0][1], prof[0][0]);
    for (const [z, x] of prof) sh.lineTo(x, z);
    for (let i = prof.length - 2; i >= 0; i--) sh.lineTo(-prof[i][1], prof[i][0]);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 13.5, bevelEnabled: false, curveSegments: 4 });
    g.rotateX(Math.PI / 2); g.translate(0, 7, 0);
    const pa = g.attributes.position; const cols = new Float32Array(pa.count * 3);
    for (let i = 0; i < pa.count; i++) {
      const y = pa.getY(i), z = pa.getZ(i); let x = pa.getX(i);
      if (y < 0) x *= 1 - 0.55 * Math.min(1, -y / 6.5);
      // bow flare / sheer: deck rises towards the bow
      let yy = y; if (y > 6) yy = y + Math.max(0, (z - 20) / 56) * 2.2;
      pa.setXYZ(i, x, yy, z);
      const c = y < -0.4 ? [0.36, 0.12, 0.1] : y < 0.5 ? [0.07, 0.07, 0.08] : [0.42, 0.45, 0.48];
      cols.set(c, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3)); g.computeVertexNormals();
    const hullMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.15, roughness: 0.6, normalMap: d.normal, normalScale: new THREE.Vector2(0.3, 0.3), roughnessMap: d.albedo });
    const hull = new THREE.Mesh(g, hullMat); hull.castShadow = hull.receiveShadow = true; R.add(hull);
    // deck
    const dg = new THREE.ShapeGeometry(sh); dg.rotateX(Math.PI / 2);
    const dp = dg.attributes.position; for (let i = 0; i < dp.count; i++) { const z = dp.getZ(i); dp.setY(i, 7.05 + Math.max(0, (z - 20) / 56) * 2.2); }
    dg.computeVertexNormals();
    const deck = new THREE.Mesh(dg, new THREE.MeshStandardMaterial({ color: 0x3b3f42, roughness: 0.9, metalness: 0.2, side: THREE.DoubleSide })); deck.receiveShadow = true; R.add(deck);
    const grey = metal(0x7c8590, { metalness: 0.5, roughness: 0.5 }), dgrey = metal(0x4b525a, { metalness: 0.5 }), black = metal(0x1a1c1e, { metalness: 0.4 });
    // superstructure
    box(15, 8, 22, grey, 0, 11, 10, R);
    const br = box(13, 4, 9, grey, 0, 17, 15, R);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 1.1), new THREE.MeshPhysicalMaterial({ color: 0x0c1418, metalness: 0.6, roughness: 0.05, clearcoat: 1 })); win.position.set(0, 17.6, 19.52); R.add(win);
    for (const s of [-1, 1]) box(3, 0.4, 3, grey, s * 8, 18.8, 15, R);
    const mast = cyl(0.5, 1.1, 18, dgrey, 8, R); mast.position.set(0, 27, 10);
    box(8, 0.3, 0.3, dgrey, 0, 31, 10, R); box(5, 0.3, 0.3, dgrey, 0, 34, 10, R);
    this.radar = new THREE.Group(); this.radar.position.set(0, 36.5, 10); R.add(this.radar); box(5, 1.2, 0.3, dgrey, 0, 0, 0, this.radar);
    box(4, 5, 4, grey, 0, 15, 2, R); // phased array block
    for (const s of [-1, 1]) { const p = box(3.6, 3.6, 0.2, metal(0x384048), s * 2.05, 15.5, 2, R); p.rotation.y = s * Math.PI / 2; }
    const fun = box(6, 8, 10, grey, 0, 13, -10, R); box(6.2, 1.2, 10.2, black, 0, 17.4, -10, R);
    box(14, 7, 14, grey, 0, 10.5, -46, R);
    // helideck markings
    const hd = new THREE.Mesh(new THREE.CircleGeometry(6, 32).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd8d8d0, roughness: 0.8, transparent: true, opacity: 0.6 })); hd.position.set(0, 7.1, -64); R.add(hd);
    // VLS grid
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) box(1.6, 0.4, 1.6, dgrey, -2.7 + i * 1.8, 7.3, -22 + j * 1.8, R);
    // main turrets
    this.turrets = [];
    const mk = (z, y, rest, name) => {
      const base = new THREE.Group(); base.position.set(0, y, z); R.add(base);
      if (y > 8) box(7.5, y - 7, 7.5, grey, 0, -(y - 7) / 2, 0, base);
      const yawG = new THREE.Group(); base.add(yawG); yawG.rotation.y = rest;
      box(6.4, 2.8, 7.5, grey, 0, 1.4, -0.4, yawG);
      const slope = box(6.2, 2.2, 2.4, grey, 0, 1.5, 3.4, yawG); slope.rotation.x = -0.6;
      const pitchG = new THREE.Group(); pitchG.position.set(0, 1.5, 3.2); yawG.add(pitchG);
      const barrels = [], muzzles = [];
      for (const s of [-1, 1]) { const b = new THREE.Group(); b.position.x = s * 1.2; pitchG.add(b); const tube = cyl(0.22, 0.32, 10, dgrey, 12, b, 'z'); tube.position.z = 5; const m = new THREE.Object3D(); m.position.z = 10.2; b.add(m); barrels.push(b); muzzles.push(m); }
      const t = { name, base, yawG, pitchG, barrels, muzzles, rest, off: 0, elev: 0, cd: 0, arc: 150 * DEG, ready: false, blocked: false };
      this.turrets.push(t);
    };
    mk(44, 8.6, 0, 'A'); mk(31, 11.5, 0, 'B'); mk(-29, 10.8, Math.PI, 'C');
    // CIWS mounts
    this.ciws = [];
    for (const [x, y, z] of [[5.5, 19.4, 13], [-5.5, 19.4, 13], [0, 14.4, -50]]) {
      const b = new THREE.Group(); b.position.set(x, y, z); R.add(b); cyl(0.9, 1.1, 1.2, grey, 12, b);
      const yg = new THREE.Group(); yg.position.y = 1.4; b.add(yg); const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), metal(0xe6e6e0, { metalness: 0.2 })); yg.add(dome);
      const pg = new THREE.Group(); yg.add(pg); cyl(0.12, 0.12, 2.6, black, 6, pg, 'z').position.z = 1.4;
      const m = new THREE.Object3D(); m.position.z = 2.8; pg.add(m);
      this.ciws.push({ yg, pg, m });
    }
    R.traverse((o) => { if (o.isMesh && o !== hd) { o.castShadow = true; o.receiveShadow = true; } });
    this.anchor = new THREE.Object3D(); this.anchor.position.set(0, 18, 19.8); R.add(this.anchor);
  }
  spawn() { this.pos.set(-400, 0, 4400); this.yaw = Math.PI / 2; this.aimYaw = Math.PI / 2; }
  update(dt, input) {
    const g = this.g, w = g.world, fx = g.fx;
    if (!this.alive) { this.speed = damp(this.speed, 0, 0.3, dt); this.heave -= dt * 0.6; this.roll = damp(this.roll, 0.35, 0.3, dt); this.pos.y = this.heave; this.root.quaternion.setFromEuler(new THREE.Euler(this.pitch, this.yaw, this.roll, 'YXZ')); return; }
    const m = input.mouse; this.zoom = m.b[2] || this.zoomT || input.down('KeyZ');
    const ed = this.edge(input), rate = this.zoom ? 0.08 : 1.0;
    this.aimYaw -= ed.x * rate * dt; this.aimPitch = clamp(this.aimPitch - ed.y * rate * 0.5 * dt, -0.25, 0.6);
    // gas turbines
    for (const t of this.gt) { if (t.st) { t.rpm += dt / 8; if (t.rpm >= 1) { t.rpm = 1; t.st = false; g.hud.message('Gas turbine on line'); } } }
    if (input.hit('KeyI')) this.autoStart();
    const lim = this.orderLimits(); if (this.order > lim[1]) this.order = lim[1]; if (this.order < lim[0]) this.order = lim[0];
    // engine orders
    if (input.hit('KeyW') && this.order < lim[1]) { this.order++; g.audio.beep(1250, 0.12, 0.1); g.audio.beep(900, 0.12, 0.08); g.hud.message('Engine order: ' + ORDERS[this.order][0], 2); }
    if (input.hit('KeyS') && this.order > lim[0]) { this.order--; g.audio.beep(1250, 0.12, 0.1); g.hud.message('Engine order: ' + ORDERS[this.order][0], 2); }
    const ra = input.axis('KeyA', 'KeyD');
    if (ra) this.rudder = clamp(this.rudder + ra * 9 * dt, -35, 35);
    if (input.down('KeyR')) this.rudder = approach(this.rudder, 0, 12 * dt);
    if (input.hit('KeyK')) { this.ciwsAuto = !this.ciwsAuto; g.hud.message('CIWS ' + (this.ciwsAuto ? 'AUTO' : 'HOLD FIRE')); }
    const target = ORDERS[this.order][1] * KN * (this.gt.some((t) => t.rpm >= 1) ? 1 : 0);
    const acc = Math.sign(target - this.speed) === Math.sign(this.speed) || this.speed === 0 ? 0.22 : 0.32;
    this.speed = approach(this.speed, this.grounded ? 0 : target, acc * dt);
    this.speed *= 1 - Math.abs(this.rudder) / 35 * 0.012 * dt * Math.abs(this.speed) / 8;
    const ytarget = -(this.rudder / 35) * this.speed / 420;
    this.yawRate = damp(this.yawRate, ytarget, 0.45, dt);
    this.yaw += this.yawRate * dt;
    const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.pos.addScaledVector(fwd, this.speed * dt); this.vel.copy(fwd).multiplyScalar(this.speed);
    // grounding
    const bow = this.pos.clone().addScaledVector(fwd, 70 * Math.sign(this.speed || 1));
    const depthBow = w.heightAt(bow.x, bow.z), depthMid = w.heightAt(this.pos.x, this.pos.z);
    if ((depthBow > -6.5 || depthMid > -6.5) && Math.abs(this.speed) > 0.3) {
      if (!this.grounded) { g.hud.message('RUN AGROUND — HULL DAMAGE', 3); this.takeDamage(Math.abs(this.speed) * 12); this.shake = 1; }
      this.grounded = true; this.speed = 0; this.pos.addScaledVector(fwd, -1.5 * Math.sign(this.speed || 1));
    } else if (depthBow < -7) this.grounded = false;
    // buoyancy from the actual wave field
    const sideV = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); // port (+X when yaw 0)
    const hB = w.waveHeight(this.pos.x + fwd.x * 60, this.pos.z + fwd.z * 60), hS = w.waveHeight(this.pos.x - fwd.x * 60, this.pos.z - fwd.z * 60);
    const hP = w.waveHeight(this.pos.x + sideV.x * 8, this.pos.z + sideV.z * 8), hSt = w.waveHeight(this.pos.x - sideV.x * 8, this.pos.z - sideV.z * 8);
    const heel = this.yawRate * this.speed * 0.9;
    this.pitch = damp(this.pitch, -Math.atan((hB - hS) / 120) * 0.8 - this.speed * 0.0012, 1.6, dt);
    this.roll = damp(this.roll, Math.atan((hP - hSt) / 16) * 0.35 + heel + Math.sin(w.time * 0.55) * 0.012, 1.2, dt);
    this.heave = damp(this.heave, (hB + hS + hP + hSt) / 4 * 0.75, 1.5, dt);
    this.pos.y = this.heave;
    this.root.quaternion.setFromEuler(new THREE.Euler(this.pitch, this.yaw, this.roll, 'YXZ'));
    this.root.updateMatrixWorld(true);
    this.radar.rotation.y += dt * 2.6;
    // bow spray & wake
    const sp = Math.abs(this.speed);
    if (sp > 3) {
      if (Math.random() < dt * sp * 1.4) { const b = new THREE.Vector3(rand(-3, 3), 1, 66).applyQuaternion(this.root.quaternion).add(this.pos); b.y = hB + 0.5; fx.spawn(b, { tex: 'smoke', color: 0xf4f8fa, opacity: 0.75, vel: new THREE.Vector3(sideV.x * rand(-6, 6), rand(3, 7) + Math.max(0, hB - this.heave) * 3, sideV.z * rand(-6, 6)).addScaledVector(fwd, sp * 0.6), life: 1.6, size: 2, size1: 6, grav: 9.8, drag: 0.4 }); }
      if (Math.random() < dt * sp * 1.2) { const b = new THREE.Vector3(rand(-6, 6), 0.4, -74).applyQuaternion(this.root.quaternion).add(this.pos); b.y = 0.4; fx.spawn(b, { tex: 'smoke', color: 0xe9f2f4, opacity: 0.6, vel: new THREE.Vector3(rand(-1, 1), 0.2, rand(-1, 1)), life: 9, size: 4, size1: 16, drag: 0.2 }); }
    }
    if (Math.random() < dt * 3) { const f = new THREE.Vector3(0, 18, -10).applyQuaternion(this.root.quaternion).add(this.pos); fx.smoke(f, new THREE.Vector3(rand(-1, 1), 4, rand(-1, 1)).addScaledVector(fwd, -this.speed * 0.3), 2, 5, 0x6b6b6b, 0.25 + sp * 0.01); }
    // --- fire control
    const aim = this.aimFromCursor(16000); this.aim = aim;
    const ap = aim.point;
    for (const t of this.turrets) {
      t.cd -= dt;
      const tp = t.base.getWorldPosition(new THREE.Vector3());
      const dx = ap.x - tp.x, dz = ap.z - tp.z, R = Math.hypot(dx, dz), dy = ap.y - tp.y;
      let el = ballisticAngle(SHELL_V, R, dy); t.outOfRange = el === null; if (el === null) el = 45 * DEG;
      // stabilised: world firing direction expressed in hull coordinates
      const yawW = Math.atan2(dx, dz);
      const D = new THREE.Vector3(Math.sin(yawW) * Math.cos(el), Math.sin(el), Math.cos(yawW) * Math.cos(el)).applyQuaternion(this.root.quaternion.clone().invert());
      const rel = Math.atan2(D.x, D.z), elev = Math.asin(clamp(D.y, -1, 1));
      const want = wrapAngle(rel - t.rest); const wantC = clamp(want, -t.arc, t.arc);
      t.blocked = Math.abs(want) > t.arc;
      t.off = approach(t.off, wantC, 22 * DEG * dt); t.yawG.rotation.y = t.rest + t.off;
      t.elev = approach(t.elev, clamp(elev, -5 * DEG, 55 * DEG), 14 * DEG * dt); t.pitchG.rotation.x = -t.elev;
      t.ready = !t.blocked && Math.abs(t.off - want) < 0.8 * DEG && Math.abs(t.elev - elev) < 0.6 * DEG && t.cd <= 0;
      t.barrels.forEach((b) => { b.position.z = damp(b.position.z, 0, 4, dt); });
      t.tof = R / (SHELL_V * Math.cos(el));
    }
    if (((m.hit[0] || this.fireReq) || (m.b[0] && this.turrets.some((t, i) => t.ready && this.mountOn[i]))) && this.armedCheck()) {
      let fired = 0;
      for (const t of this.turrets) {
        if (!t.ready || !this.mountOn[this.turrets.indexOf(t)]) continue; t.cd = 3.2; fired++;
        t.muzzles.forEach((mz, i) => {
          setTimeout(() => {
            if (!this.alive) return;
            const p = mz.getWorldPosition(new THREE.Vector3()); const q = mz.getWorldQuaternion(new THREE.Quaternion());
            const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(q); dir.x += rand(-0.0015, 0.0015); dir.y += rand(-0.001, 0.001); dir.z += rand(-0.0015, 0.0015); dir.normalize();
            g.proj.fire({ pos: p, vel: dir.multiplyScalar(SHELL_V).add(this.vel), type: 'shell', owner: 'player', damage: 85, splash: 14, grav: 9.81, life: 40 });
            fx.muzzle(p, 9); fx.flash(p, 200, 0.15); for (let k = 0; k < 6; k++) fx.smoke(p, dir.clone().multiplyScalar(rand(8, 25)).add(new THREE.Vector3(rand(-2, 2), rand(0, 3), rand(-2, 2))), 3, 3.5, 0x9a958c, 0.5);
            t.barrels[i].position.z = -1.3; g.audio.shot('cannon', this.firstPerson ? 30 : 60, 1.3); this.shake = Math.max(this.shake, 0.35);
          }, i * 110);
        });
      }
      if (!fired && m.hit[0]) g.audio.beep(300, 0.08, 0.06, 'square');
    }
    // VLS lock & launch
    const cam = g.camera; const cdir = new THREE.Vector3(); cam.getWorldDirection(cdir);
    const cand = this.findLock(cam.position, aim.dir, 0.07, 9000);
    if (cand && cand === this.lockCand) { this.lockT += dt; if (this.lockT > 1.5 && this.locked !== cand) { this.locked = cand; g.audio.beep(1500, 0.3, 0.1); } } else { this.lockCand = cand; this.lockT = 0; this.locked = null; }
    if ((input.hit('Space') || this.launchReq) && this.armedCheck()) {
      if (!this.vlsArm) g.hud.message('VLS is SAFE — arm it on the panel');
      else if (this.vls > 0 && this.locked) {
        this.vls--; const i = 15 - this.vls; const p = new THREE.Vector3(-2.7 + (i % 4) * 1.8, 8, -22 + Math.floor(i / 4) * 1.8).applyMatrix4(this.root.matrixWorld);
        g.proj.fire({ pos: p, vel: new THREE.Vector3(0, 60, 0).add(this.vel), type: 'missile', owner: 'player', damage: 120, splash: 16, life: 30, target: this.locked, turn: 1.1, accel: 220, maxSpeed: 680, boost: 1.0, scale: 1.6 });
        for (let k = 0; k < 14; k++) fx.smoke(p, new THREE.Vector3(rand(-5, 5), rand(-2, 6), rand(-5, 5)), 3, 4, 0xdddddd, 0.6);
        fx.flash(p, 150, 0.4); g.audio.shot('missile', 20, 1.4); g.hud.message('Bird away — ' + this.locked.name);
      } else g.hud.message(this.vls ? 'No missile lock' : 'VLS empty');
    }
    // CIWS: automatic point defence against airborne threats
    this.ciwsCD -= dt; let engaged = null;
    if (this.ciwsAuto && this.ciwsAmmo > 0) {
      let best = 1600; for (const t of g.targets.list) { if (!t.alive || !t.air) continue; const d = t.pos.distanceTo(this.pos); if (d < best) { best = d; engaged = t; } }
    }
    for (const c of this.ciws) {
      if (!engaged) { c.yg.rotation.y = damp(c.yg.rotation.y, 0, 1, dt); continue; }
      const mp = c.m.getWorldPosition(new THREE.Vector3()); const tof = engaged.pos.distanceTo(mp) / 1100;
      const lead = engaged.pos.clone().addScaledVector(engaged.vel, tof).sub(mp);
      const L = lead.clone().applyQuaternion(this.root.quaternion.clone().invert());
      c.yg.rotation.y = Math.atan2(L.x, L.z); c.pg.rotation.x = -Math.atan2(L.y, Math.hypot(L.x, L.z));
      if (this.ciwsCD <= 0) {
        lead.normalize(); lead.x += rand(-0.006, 0.006); lead.y += rand(-0.006, 0.006); lead.z += rand(-0.006, 0.006);
        g.proj.fire({ pos: mp, vel: lead.normalize().multiplyScalar(1100), type: 'bullet', owner: 'player', damage: 3, life: 2.5 });
        fx.muzzle(mp, 1); this.ciwsAmmo--;
      }
    }
    if (engaged && this.ciwsCD <= 0) { this.ciwsCD = 0.035; if (Math.random() < 0.3) g.audio.shot('gun', 40, 0.6); }
    this.fireReq = false; this.launchReq = false;
    // naval resupply alongside the tanker
    const ns = w.navalSupply; this.resupplying = ns && (this.pos.x - ns.x) ** 2 + (this.pos.z - ns.z) ** 2 < ns.r * ns.r && sp < 2;
    if (this.resupplying) { this.vls = Math.min(16, this.vls + dt * 0.8); this.ciwsAmmo = Math.min(1500, this.ciwsAmmo + 200 * dt); this.hp = Math.min(this.maxHp, this.hp + 30 * dt); }
    g.audio.engine({ rumble: 0.22 + sp * 0.012, rumbleF: 90 + sp * 8, tone: 0.04, toneF: 38 + sp * 2.2, whine: 0.01 + sp * 0.0012, whineF: 400 + sp * 30, wind: 0.05 + sp * 0.004, windF: 600 });
  }
  orderLimits() { const n = this.gt.filter((t) => t.rpm >= 1).length; return n === 0 ? [2, 2] : n === 1 ? [1, 5] : [0, 6]; }
  setOrder(i) { const l = this.orderLimits(); if (i < l[0] || i > l[1]) { this.g.hud.message(l[1] === 2 ? 'No gas turbine on line' : 'Need both turbines for that order'); return; } this.order = i; this.g.audio.beep(1250, 0.12, 0.1); this.g.audio.beep(900, 0.12, 0.08); }
  autoStart() { this.gt.forEach((t) => { if (t.rpm < 1) t.st = true; }); this.armed = true; this.vlsArm = true; this.ciwsAuto = true; }
  checklist() {
    const on = this.gt.filter((t) => t.rpm >= 1).length;
    return [['GAS TURBINE 1 — START', this.gt[0].rpm >= 1], ['GAS TURBINE 2 — START', this.gt[1].rpm >= 1], ['TELEGRAPH — ring an order', this.order !== 2 && on > 0], ['HELM — set rudder', Math.abs(this.rudder) > 1], ['MASTER ARM — ARMED', this.armed], ['CIWS — AUTO', this.ciwsAuto]];
  }
  cockpit() {
    return { style: 'bridge', look: 'aim',
      hero: [{ kind: 'wheel', item: 'Rudder', pos: [0, -0.6, -0.42] },
        { kind: 'telegraph', item: 'Engine telegraph', pos: [-0.52, -0.33, -0.6], rotY: 0.6, scale: 0.62 }],
      help: [['Screen edge', 'Train the gun director'], ['Space', 'Launch VLS missile'], ['Z', 'Gunsight zoom (hold)']],
      dials: () => [
        { label: 'SPEED', unit: 'KNOTS', v: Math.abs(this.speed / KN), min: 0, max: 35, ticks: 7 },
        { label: 'RUDDER', unit: 'DEG', v: this.rudder, min: -35, max: 35, ticks: 7, red: [-35, -30], green: [-3, 3], fmt: (v) => Math.abs(v).toFixed(0) + (v > 0.5 ? ' S' : v < -0.5 ? ' P' : '') },
        { label: 'GT 1', unit: 'RPM %', v: this.gt[0].rpm * 100, min: 0, max: 110, ticks: 11, green: [95, 105], tick: (v) => Math.round(v / 10) },
        { label: 'GT 2', unit: 'RPM %', v: this.gt[1].rpm * 100, min: 0, max: 110, ticks: 11, green: [95, 105], tick: (v) => Math.round(v / 10) },
        { label: 'HULL', unit: '%', v: this.hp / this.maxHp * 100, min: 0, max: 100, ticks: 5, red: [0, 30] },
        { label: 'VLS', unit: 'CELLS', v: this.vls, min: 0, max: 16, ticks: 8 }] };
  }
  panelSpec() {
    const gtBtn = (i) => ({ t: 'button', label: 'Turbine ' + (i + 1), cap: 'START', act: () => { const t = this.gt[i]; if (t.rpm >= 1) { t.rpm = 0; this.g.hud.message('Turbine ' + (i + 1) + ' shut down'); } else { t.st = true; this.g.hud.message('Turbine ' + (i + 1) + ' starting…'); } }, lamp: () => (this.gt[i].st ? 'amber' : this.gt[i].rpm >= 1 ? 'on' : '') });
    return [
      { title: 'Engineering', items: [gtBtn(0), gtBtn(1),
        { t: 'select', label: 'Engine telegraph', vertical: true, options: ORDERS.map((o) => o[0]).reverse(), get: () => ORDERS.length - 1 - this.order, set: (i) => this.setOrder(ORDERS.length - 1 - i), allowed: (i) => { const l = this.orderLimits(), k = ORDERS.length - 1 - i; return k >= l[0] && k <= l[1]; } },
      ] },
      { title: 'Helm', items: [
        { t: 'hslider', label: 'Rudder', min: -35, max: 35, detents: [0], get: () => this.rudder, set: (v) => { this.rudder = v; }, fmt: (v) => Math.abs(v).toFixed(0) + '° ' + (v > 0.5 ? 'STBD' : v < -0.5 ? 'PORT' : '') },
        { t: 'button', label: 'Midships', cap: 'CENTRE', act: () => { this.rudder = 0; } },
        { t: 'gauge', label: 'Speed', get: () => this.speed / (31 * KN), fmt: () => (this.speed / KN).toFixed(1) + ' kn' },
      ] },
      { title: 'Weapons', items: [
        { t: 'switch', label: 'Master arm', on: 'ARMED', off: 'SAFE', guard: true, get: () => this.armed, set: (v) => { this.armed = v; } },
        ...this.turrets.map((t, i) => ({ t: 'switch', label: 'Mount ' + t.name, get: () => this.mountOn[i], set: (v) => { this.mountOn[i] = v; }, warn: () => t.blocked })),
        { t: 'button', label: 'Main battery', cap: 'FIRE', act: () => { this.fireReq = true; }, lamp: () => (this.turrets.some((t, i) => t.ready && this.mountOn[i]) ? 'on' : 'amber') },
        { t: 'switch', label: 'VLS', on: 'ARMED', off: 'SAFE', guard: true, get: () => this.vlsArm, set: (v) => { this.vlsArm = v; } },
        { t: 'button', label: 'Missile', cap: 'LAUNCH', act: () => { this.launchReq = true; }, lamp: () => (this.locked ? 'red' : this.lockCand ? 'amber' : '') },
        { t: 'switch', label: 'CIWS', on: 'AUTO', off: 'HOLD', get: () => this.ciwsAuto, set: (v) => { this.ciwsAuto = v; } },
        { t: 'switch', label: 'Gunsight', on: 'ZOOM', off: 'WIDE', get: () => this.zoomT, set: (v) => { this.zoomT = v; } },
      ] },
    ];
  }
  updateCamera(cam, dt) {
    cam.fov = damp(cam.fov, this.zoom ? 6 : this.fov, 8, dt); cam.updateProjectionMatrix();
    if (this.firstPerson) {
      this.anchor.getWorldPosition(cam.position);
      cam.rotation.order = 'YXZ'; cam.rotation.set(this.aimPitch, this.aimYaw + Math.PI, -this.roll * 0.15);
      this.applyShake(cam, dt);
    } else {
      const c = this.pos.clone(); c.y += 22;
      this.orbitCam(cam, dt, c, this.aimYaw, this.aimPitch * 0.7 - 0.05, this.zoom ? 40 : 150, 8);
    }
  }
  drawHUD(h, W, H) {
    const c = h.ctx, col = this.hudColor, cx = W / 2, cy = H / 2;
    c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 1.2;
    const kx = (this.g.input.mx + 1) / 2 * W, ky = (this.g.input.my + 1) / 2 * innerHeight;
    c.beginPath(); c.moveTo(kx - 40, ky); c.lineTo(kx - 8, ky); c.moveTo(kx + 8, ky); c.lineTo(kx + 40, ky); c.moveTo(kx, ky + 8); c.lineTo(kx, ky + 40); c.stroke();
    for (let i = 1; i <= 4; i++) { c.beginPath(); c.moveTo(kx - 6, ky + i * 8); c.lineTo(kx + 6, ky + i * 8); c.stroke(); }
    if (this.zoom) { c.strokeStyle = 'rgba(0,0,0,0.85)'; c.lineWidth = H; c.beginPath(); c.arc(cx, cy, H * 0.42 + H / 2, 0, 7); c.stroke(); c.lineWidth = 1.2; c.strokeStyle = col; c.beginPath(); c.arc(cx, cy, H * 0.42, 0, 7); c.stroke(); }
    if (this.aim) {
      const R = this.aim.dist; h.font(14, 700);
      h.text(`RNG ${R > 15990 ? '----' : (R / 1000).toFixed(2) + ' km'}`, kx + 50, ky - 8, 'left', col);
      const t0 = this.turrets[0]; h.font(12, 600); h.text(t0.outOfRange ? 'OUT OF RANGE' : `TOF ${t0.tof.toFixed(1)} s`, kx + 50, ky + 10, 'left', t0.outOfRange ? '#ff6a4a' : col);
    }
    if (this.lockCand) { const p = h.project(this.lockCand.pos); if (p) { const r = this.locked ? 18 : 40 - 20 * this.lockT / 1.5; c.strokeStyle = this.locked ? '#ff4b3a' : col; c.beginPath(); c.moveTo(p.x, p.y - r); c.lineTo(p.x + r, p.y); c.lineTo(p.x, p.y + r); c.lineTo(p.x - r, p.y); c.closePath(); c.stroke(); } }
    h.targets(col, 12000, this.locked);
    // shell splash prediction for each turret's current laying is shown as ready lamps
    // telegraph
    const tx = 14, ty = 120; if (false) { c.fillStyle = 'rgba(8,12,14,0.5)'; c.fillRect(tx, ty, 170, ORDERS.length * 22 + 34);
    h.font(12, 700); h.text('ENGINE TELEGRAPH', tx + 10, ty + 20, 'left', col);
    ORDERS.slice().reverse().forEach(([n], i) => { const idx = ORDERS.length - 1 - i, y = ty + 40 + i * 22; if (idx === this.order) { c.fillStyle = col; c.fillRect(tx + 6, y - 15, 158, 20); h.font(12, 700); h.text(n, tx + 12, y, 'left', '#0b1418'); } else { h.font(12, 500); h.text(n, tx + 12, y, 'left', 'rgba(230,243,255,0.65)'); } }); }
    // rudder indicator
    const rx = cx, ry = H - 60; c.strokeStyle = col; c.beginPath(); c.arc(rx, ry - 60, 70, Math.PI * 0.25, Math.PI * 0.75); c.stroke();
    for (let a = -30; a <= 30; a += 10) { const an = Math.PI / 2 - a * DEG * 1.3; c.beginPath(); c.moveTo(rx + Math.cos(an) * 66, ry - 60 + Math.sin(an) * 66); c.lineTo(rx + Math.cos(an) * 74, ry - 60 + Math.sin(an) * 74); c.stroke(); }
    const an = Math.PI / 2 - this.rudder * DEG * 1.3; c.lineWidth = 3; c.beginPath(); c.moveTo(rx, ry - 60); c.lineTo(rx + Math.cos(an) * 70, ry - 60 + Math.sin(an) * 70); c.stroke(); c.lineWidth = 1.2;
    h.font(12, 600); h.text(`RUDDER ${Math.abs(this.rudder).toFixed(0)}° ${this.rudder > 0.5 ? 'STBD' : this.rudder < -0.5 ? 'PORT' : ''}`, rx, ry + 26, 'center', col);
    // speed & heading
    h.font(22, 700); h.text((this.speed / KN).toFixed(1) + ' kn', cx - 200, H - 40, 'center', col);
    h.font(11, 600); h.text('SPEED', cx - 200, H - 22, 'center', col);
    const hdg = ((-this.yaw / DEG) % 360 + 360) % 360; h.font(22, 700); h.text(String(Math.round(hdg) % 360).padStart(3, '0') + '°', cx + 200, H - 40, 'center', col); h.font(11, 600); h.text('HEADING', cx + 200, H - 22, 'center', col);
    // turret status
    const turretLines = this.turrets.map((t) => [`MOUNT ${t.name}`, t.blocked ? 'BLOCKED ARC' : t.cd > 0 ? `RELOAD ${t.cd.toFixed(1)}` : t.ready ? 'READY' : 'TRAINING', t.blocked]);
    h.panel(14, H - 230, [...turretLines, ['VLS CELLS', Math.floor(this.vls) + ' / 16'], ['CIWS', (this.ciwsAuto ? 'AUTO ' : 'HOLD ') + this.ciwsAmmo], ['HULL', Math.round(this.hp / this.maxHp * 100) + '%', this.hp < 300], ['ROLL / PITCH', `${(this.roll / DEG).toFixed(1)}° / ${(-this.pitch / DEG).toFixed(1)}°`]], col);
    h.minimap(W - 100, H - 100, 170, Math.PI + this.yaw, col);
    if (this.resupplying) { h.font(14, 600); h.text('REPLENISHMENT AT SEA', cx, cy + 90, 'center', '#f2c230'); }
    else { const ns = this.g.world.navalSupply; const d = Math.hypot(this.pos.x - ns.x, this.pos.z - ns.z); if (this.vls < 4) { h.font(12, 600); h.text(`Tanker ${(d / 1000).toFixed(1)} km — come alongside below 4 kn to rearm`, cx, cy + 90, 'center', '#f2c230'); } }
  }
}
