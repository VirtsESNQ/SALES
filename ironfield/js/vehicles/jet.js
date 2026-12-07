import * as THREE from 'three';
import { Vehicle } from './base.js';
import { metal, glow, glass, box, cyl, clamp, damp, approach, rand, DEG } from '../util.js';
import { BASE } from '../world.js';

const MASS = 13500, S = 38, G = 9.81;
const KT = 1.94384, FT = 3.28084;

export class Jet extends Vehicle {
  constructor(g) {
    super(g);
    this.name = 'F/A-31 Kestrel fighter'; this.radius = 7; this.maxHp = this.hp = 120; this.hudColor = '#7dff9a'; this.fov = 72;
    this.q = new THREE.Quaternion(); this.w = new THREE.Vector3(); // body rates (x pitch, y yaw, z roll) in local axes
    this.throttle = 0; this.flaps = 1; this.gear = true; this.gearT = 1; this.brake = false; this.airbrake = 0; this.fuel = 3800;
    this.batt = false; this.apuOn = false; this.apu = 0; this.fuelPump = false; this.eng = [{ rpm: 0, running: false, starting: false }, { rpm: 0, running: false, starting: false }]; this.armed = false; this.parkBrake = true; this.abSwitch = false; this.fireMsl = false;
    this.onGround = true; this.gunAmmo = 650; this.gunCD = 0; this.missiles = 4; this.lockCand = null; this.lockT = 0; this.locked = null;
    this.alpha = 0; this.beta = 0; this.gload = 1; this.stall = false; this.ias = 0;
    this.help = [['Cursor', 'Stick: up = nose up, sides = roll'], ['Alt / MMB', 'Look around'], ['Panel', 'Start-up, throttle, flaps, gear'], ['I', 'Auto start'], ['W / S', 'Pitch down / up'], ['A / D', 'Roll'], ['Q / E', 'Rudder / nosewheel'], ['Shift / Ctrl', 'Throttle (AB > 100%)'], ['G', 'Landing gear'], ['F', 'Flaps 0 / 1 / 2'],
      ['B', 'Airbrake (hold)'], ['X', 'Wheel brakes'], ['LMB / Space', 'Cannon'], ['RMB', 'Missile (lock)']];
    this.build();
  }
  build() {
    const R = this.root; const body = metal(0x8b949c, { metalness: 0.65, roughness: 0.38 }), dark = metal(0x3b4148, { metalness: 0.7 }), panel = metal(0x7d868f, { metalness: 0.6, roughness: 0.45 });
    // fuselage lathe (axis along +Z)
    const pts = [[0, 9.5], [0.25, 9], [0.6, 8], [0.95, 6.5], [1.15, 4.5], [1.25, 2], [1.3, -2], [1.25, -5], [1.05, -7], [0.95, -8]].map(([r, y]) => new THREE.Vector2(r, y));
    const fg = new THREE.LatheGeometry(pts, 24); fg.rotateX(Math.PI / 2); fg.scale(1, 0.9, 1);
    const fus = new THREE.Mesh(fg, body); R.add(fus);
    // intakes / spine
    for (const s of [-1, 1]) { const it = box(0.9, 1.3, 6, dark, s * 1.45, -0.2, 1.2, R); box(0.8, 1.1, 8, panel, s * 1.35, -0.15, -3.5, R); }
    box(1.0, 0.6, 9, panel, 0, 0.9, -2.5, R);
    // canopy
    const can = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), glass(0x2a3a40)); can.scale.set(0.75, 0.75, 2.6); can.position.set(0, 0.75, 4.6); R.add(can);
    this.canopy = can;
    // wings (separate shapes for each side)
    const wing = (s) => {
      const sh = new THREE.Shape(); sh.moveTo(0, 2.5); sh.lineTo(s * 6.2, -2.4); sh.lineTo(s * 6.2, -3.6); sh.lineTo(0, -4.6); sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.18, bevelEnabled: false }); g.rotateX(Math.PI / 2); g.translate(0, 0, 0);
      const m = new THREE.Mesh(g, body); m.position.set(s * 1.1, 0, -0.6); R.add(m);
      const ail = new THREE.Group(); ail.position.set(s * 4.6, -0.05, -3.4); R.add(ail); box(2.8, 0.12, 0.8, panel, s * 0.2, 0, -0.4, ail);
      const fl = new THREE.Group(); fl.position.set(s * 2.4, -0.05, -4.6); R.add(fl); box(2.4, 0.12, 0.7, panel, 0, 0, -0.35, fl);
      // pylons + missiles
      const ms = [];
      for (const k of [3.2, 5.6]) { const p = new THREE.Group(); p.position.set(s * k, -0.35, -1.2); R.add(p); box(0.15, 0.4, 1.2, dark, 0, 0.1, 0, p); const mm = cyl(0.13, 0.13, 3, metal(0xdedcd4, { metalness: 0.3 }), 8, p, 'z'); mm.position.y = -0.25; const fin = box(0.7, 0.05, 0.4, dark, 0, -0.25, -1.3, p); ms.push(p); }
      return { ail, fl, ms };
    };
    const L = wing(1), Rw = wing(-1);
    this.ailerons = [L.ail, Rw.ail]; this.flapsG = [L.fl, Rw.fl]; this.missileMeshes = [...L.ms, ...Rw.ms];
    // stabilators and twin fins
    this.stabs = [];
    for (const s of [-1, 1]) {
      const st = new THREE.Group(); st.position.set(s * 1.4, 0, -7.0); R.add(st);
      const sh = new THREE.Shape(); sh.moveTo(0, 1.2); sh.lineTo(s * 3, -0.8); sh.lineTo(s * 3, -1.6); sh.lineTo(0, -1.8); sh.closePath();
      const gg = new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: false }); gg.rotateX(Math.PI / 2); st.add(new THREE.Mesh(gg, body)); this.stabs.push(st);
      const fin = new THREE.Group(); fin.position.set(s * 1.1, 0.8, -5.4); fin.rotation.z = -s * 0.35; R.add(fin);
      const fs = new THREE.Shape(); fs.moveTo(0, 1.5); fs.lineTo(3.4, -1.4); fs.lineTo(3.4, -2.6); fs.lineTo(0, -2.5); fs.closePath();
      const fg2 = new THREE.ExtrudeGeometry(fs, { depth: 0.12, bevelEnabled: false }); fg2.rotateY(-Math.PI / 2); fg2.rotateX(0); const fm = new THREE.Mesh(fg2, body);
      fm.rotation.set(0, 0, Math.PI / 2); fm.rotation.order = 'ZYX'; fin.add(fm);
      const rud = new THREE.Group(); rud.position.set(0, 2.0, -2.5); fin.add(rud); box(0.1, 1.8, 0.7, panel, 0, 0, -0.3, rud); this.rudders = (this.rudders || []).concat(rud);
    }
    // engines
    this.flames = [];
    for (const s of [-1, 1]) {
      const n = cyl(0.62, 0.55, 1.4, dark, 18, R, 'z'); n.position.set(s * 0.6, -0.05, -8.4);
      const inner = new THREE.Mesh(new THREE.CircleGeometry(0.5, 18), glow(0xff7a30, 0.6)); inner.position.set(s * 0.6, -0.05, -9.05); inner.rotation.y = Math.PI; R.add(inner);
      const fl = new THREE.Mesh(new THREE.ConeGeometry(0.5, 6, 16, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -3), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 1.4, 3), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      fl.position.set(s * 0.6, -0.05, -9.1); R.add(fl); this.flames.push({ fl, inner });
    }
    // landing gear
    this.gearParts = [];
    const strut = (x, z, len, nose) => {
      const g = new THREE.Group(); g.position.set(x, -0.8, z); R.add(g);
      cyl(0.09, 0.09, len, metal(0xcfd2d4, { metalness: 0.8 }), 8, g).position.y = -len / 2;
      const wh = cyl(0.42, 0.42, 0.3, metal(0x161616, { metalness: 0, roughness: 0.9 }), 16, g, 'x'); wh.position.y = -len;
      this.gearParts.push({ g, nose, side: Math.sign(x) });
    };
    strut(0, 5.6, 1.6, true); strut(1.6, -1.6, 1.6, false); strut(-1.6, -1.6, 1.6, false);
    this.gearH = 0.8 + 1.6 + 0.42; // origin height above ground when on wheels
    R.traverse((o) => { if (o.isMesh && !o.material.blending) { o.castShadow = true; o.receiveShadow = true; } });
    // cockpit
    this.anchor = new THREE.Object3D(); this.anchor.position.set(0, 1.05, 4.6); R.add(this.anchor);
    const cp = new THREE.Group(); this.anchor.add(cp);
    const frame = metal(0x202428, { metalness: 0.4, roughness: 0.7 });
    const dash = box(1.4, 0.5, 0.6, frame, 0, -0.5, 0.75, cp); dash.rotation.x = -0.3;
    const mfd = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.26), glow(0x23ff7a, 0.6)); mfd.position.set(-0.38, -0.36, 0.44); mfd.rotation.set(-0.3, Math.PI, 0); cp.add(mfd);
    const mfd2 = mfd.clone(); mfd2.position.x = 0.38; cp.add(mfd2);
    const hudGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.26), new THREE.MeshBasicMaterial({ color: 0x8aff9a, transparent: true, opacity: 0.06 })); hudGlass.position.set(0, -0.08, 0.62); hudGlass.rotation.y = Math.PI; cp.add(hudGlass);
    for (const s of [-1, 1]) { const b = box(0.06, 0.06, 1.6, frame, s * 0.55, 0.25, 0.4, cp); b.rotation.z = s * 0.4; b.rotation.x = -0.1; }
    box(0.08, 0.08, 1.0, frame, 0, 0.38, 0.6, cp).rotation.x = 0.35;
    cp.visible = false; this.showInFirst.push(cp); this.hideInFirst.push(can);
  }
  spawn() {
    this.pos.set(BASE.runwayX, BASE.h + this.gearH, BASE.runwayZ0 + 40);
    this.q.identity(); this.root.quaternion.copy(this.q); this.vel.set(0, 0, 0); this.w.set(0, 0, 0); this.onGround = true; this.throttle = 0;
  }
  axes() { const f = new THREE.Vector3(0, 0, 1).applyQuaternion(this.q), u = new THREE.Vector3(0, 1, 0).applyQuaternion(this.q), r = new THREE.Vector3(-1, 0, 0).applyQuaternion(this.q); return { f, u, r }; }
  update(dt, input) {
    const g = this.g, w = g.world, fx = g.fx;
    if (!this.alive) { this.vel.y -= G * dt; this.pos.addScaledVector(this.vel, dt); const gr = w.surfaceAt(this.pos.x, this.pos.z); if (this.pos.y < gr) { this.pos.y = gr; this.vel.multiplyScalar(0.5); } if (Math.random() < dt * 20) fx.smoke(this.pos.clone(), new THREE.Vector3(0, 6, 0), 3, 5, 0x222222, 0.7); g.audio.engine({}); return; }
    this.freeLook(dt, input);
    // ---- controls
    if (input.down('ShiftLeft') || input.down('ShiftRight')) this.throttle = Math.min(1.15, this.throttle + 0.45 * dt);
    if (input.down('ControlLeft') || input.down('ControlRight')) this.throttle = Math.max(0, this.throttle - 0.45 * dt);
    if (input.hit('KeyG')) this.setGear(!this.gear);
    if (input.hit('KeyI')) this.autoStart();
    if (input.hit('KeyF')) { this.flaps = (this.flaps + 1) % 3; g.hud.message('Flaps ' + ['UP', 'TAKEOFF', 'LANDING'][this.flaps]); }
    this.airbrake = approach(this.airbrake, input.down('KeyB') || this.abSwitch ? 1 : 0, 1.5 * dt);
    this.brake = input.down('KeyX') || this.parkBrake;
    this.gearT = approach(this.gearT, this.gear ? 1 : 0, dt / 3.5);
    const st = (input.down('AltLeft') || input.mouse.b[1]) ? { x: 0, y: 0 } : this.stick(input); this.stickPos = st;
    const pitchIn = clamp(input.axis('KeyS', 'KeyW') * -1 + input.axis('ArrowDown', 'ArrowUp') * -1 + st.y, -1, 1); // + = nose up
    const rollIn = clamp(input.axis('KeyA', 'KeyD') + input.axis('ArrowLeft', 'ArrowRight') + st.x, -1, 1);
    const yawIn = input.axis('KeyE', 'KeyQ');
    // ---- atmosphere & aero
    const { f, u, r } = this.axes();
    const alt = this.pos.y; const rho = 1.225 * Math.exp(-alt / 8500);
    const V = this.vel.length(); const vhat = V > 0.5 ? this.vel.clone().divideScalar(V) : f.clone();
    const vf = this.vel.dot(f), vu = this.vel.dot(u), vr = this.vel.dot(r);
    this.alpha = V > 5 ? Math.atan2(-vu, vf) : 0; this.beta = V > 5 ? Math.atan2(vr, vf) : 0;
    const qd = 0.5 * rho * V * V; this.ias = Math.sqrt(qd / 0.6125);
    const aStall = (16 + this.flaps * 2) * DEG;
    let CL = 0.12 + this.flaps * 0.32 * (1 - this.flaps * 0.15) + 4.3 * this.alpha;
    const aa = Math.abs(this.alpha);
    this.stall = aa > aStall && V > 15;
    if (aa > aStall) CL = Math.sign(this.alpha) * Math.max(0.35, (0.12 + 4.3 * aStall) * (1 - (aa - aStall) * 2.2)) + this.flaps * 0.15;
    const CD = 0.021 + 0.07 * CL * CL + 0.022 * this.gearT + 0.012 * this.flaps + 0.09 * this.airbrake + (aa > aStall ? 0.6 * (aa - aStall) : 0) + 0.25 * Math.abs(this.beta);
    const F = new THREE.Vector3();
    const liftDir = u.clone().addScaledVector(vhat, -u.dot(vhat)); if (liftDir.lengthSq() > 1e-6) liftDir.normalize();
    F.addScaledVector(liftDir, qd * S * CL);
    F.addScaledVector(vhat, -qd * S * CD);
    F.addScaledVector(r, -qd * S * 0.7 * this.beta);
    // thrust: dry up to 100%, afterburner above
    // twin turbofans: APU-assisted start, spool lag, flameout without fuel pressure
    this.apu = approach(this.apu, this.batt && this.apuOn ? 1 : 0, dt / 6);
    const fuelOK = this.batt && this.fuelPump && this.fuel > 0;
    let thrust = 0, ab = false;
    this.eng.forEach((e, i) => {
      if (e.starting) { if (this.apu < 0.95 || !fuelOK) { e.starting = false; g.hud.message('Engine ' + (i ? 'R' : 'L') + ' start aborted'); } else { e.rpm += dt * 0.6 / 9; if (e.rpm >= 0.6) { e.rpm = 0.6; e.starting = false; e.running = true; g.hud.message('Engine ' + (i ? 'R' : 'L') + ' stable at idle'); } } }
      if (e.running && !fuelOK) { e.running = false; g.hud.message('ENGINE ' + (i ? 'R' : 'L') + ' FLAMEOUT'); }
      if (!e.starting) e.rpm = approach(e.rpm, e.running ? 0.6 + 0.4 * Math.min(this.throttle, 1) : 0, (e.running ? 0.18 : 0.1) * dt);
      if (e.running) { const k = (e.rpm - 0.6) / 0.4; let t = 2500 + 38500 * Math.pow(k, 1.3); if (this.throttle > 1 && e.rpm > 0.97) { t += (this.throttle - 1) / 0.15 * 25000; ab = true; } thrust += t; }
    });
    thrust *= Math.pow(rho / 1.225, 0.7) * (1 - Math.min(0.4, V / 900));
    F.addScaledVector(f, thrust);
    this.fuel = Math.max(0, this.fuel - ((this.eng[0].running + this.eng[1].running) * (0.04 + Math.min(this.throttle, 1) * 0.37) + (ab ? 3.2 : 0)) * dt);
    F.y -= MASS * G;
    // ---- rotation: control authority scales with dynamic pressure
    const eff = clamp(qd / 18000, 0.04, 1.35);
    const gLimitRate = (9 * G) / Math.max(V, 60);
    const tgt = new THREE.Vector3(
      -pitchIn * Math.min(1.05 * eff, gLimitRate) + (this.alpha - 1.5 * DEG) * -2.4 * eff * 0, // body pitch rate (negative = nose up)
      yawIn * 0.35 * eff,
      rollIn * 3.6 * Math.min(eff, 1));
    if (this.onGround) { tgt.z = 0; tgt.y = yawIn * clamp(V / 15, 0, 1) * 0.5 * (V < 40 ? 1 : 0.3); }
    const k = 1 - Math.exp(-dt / 0.22);
    this.w.x += (tgt.x - this.w.x) * k; this.w.y += (tgt.y - this.w.y) * k; this.w.z += (tgt.z - this.w.z) * k;
    // weathervane stability: nose follows the air flow
    const stab = 1.9 * eff;
    const wx = this.w.x + this.alpha * stab * 1.0 * (this.onGround ? 0 : 1); // pitch towards velocity
    const wy = this.w.y - this.beta * stab * 0.8;
    let wz = this.w.z + (this.stall ? (Math.random() - 0.5) * 2 * aa : 0);
    if (this.stall) this.shake = Math.max(this.shake, 0.25);
    const dq = new THREE.Quaternion();
    const ang = new THREE.Vector3(wx, wy, wz); const mag = ang.length();
    if (mag > 1e-6) { dq.setFromAxisAngle(ang.clone().divideScalar(mag), mag * dt); this.q.multiply(dq).normalize(); }
    // ---- integrate
    const acc = F.divideScalar(MASS);
    this.gload = (acc.clone().add(new THREE.Vector3(0, G, 0))).dot(u) / G;
    this.vel.addScaledVector(acc, dt);
    // ---- ground contact
    const gh = w.heightAt(this.pos.x, this.pos.z); const onRunway = Math.abs(this.pos.x - BASE.runwayX) < 32 && this.pos.z > BASE.runwayZ0 && this.pos.z < BASE.runwayZ1;
    const groundY = Math.max(gh, 0) + (this.gearT > 0.98 ? this.gearH : 1.0);
    if (gh < 0 && this.pos.y < w.waveHeight(this.pos.x, this.pos.z) + 1) { this.pos.addScaledVector(this.vel, dt); this.destroy('DITCHED IN THE SEA'); g.fx.splash(this.pos.clone(), 3); return; }
    if (this.pos.y + this.vel.y * dt <= groundY) {
      const { f: f2, u: u2 } = this.axes();
      const bank = Math.asin(clamp(new THREE.Vector3(-1, 0, 0).applyQuaternion(this.q).y, -1, 1));
      const pitch = Math.asin(clamp(f2.y, -1, 1));
      const sink = -this.vel.y;
      if (this.gearT < 0.98 || sink > 5.5 || Math.abs(bank) > 0.35 || pitch < -0.15 || pitch > 0.42 || u2.y < 0.5 || (!onRunway && V > 40 && gh > 0 && w.normalAt(this.pos.x, this.pos.z).y < 0.97)) {
        this.pos.y = groundY; this.destroy(this.gearT < 0.98 ? 'BELLY LANDING — AIRFRAME LOST' : 'CRASHED'); return;
      }
      if (!this.onGround && sink > 0.3) { g.hud.message(`Touchdown ${(sink * 196.85).toFixed(0)} ft/min`, 3); fx.smoke(this.pos.clone().setY(gh), new THREE.Vector3(0, 1, 0), 2, 2, 0xdddddd, 0.6); g.audio.thud(0.6); }
      this.onGround = true; this.pos.y = groundY; if (this.vel.y < 0) this.vel.y = 0;
      // wheel friction: rolling + brakes, strong lateral grip
      const fwdH = f2.clone(); fwdH.y = 0; fwdH.normalize();
      const along = this.vel.dot(fwdH); const lat = this.vel.clone().addScaledVector(fwdH, -along); lat.y = 0;
      const decel = (0.025 + (this.brake ? 0.55 : 0) + (onRunway ? 0 : 0.12)) * G * dt;
      const na = Math.sign(along) * Math.max(0, Math.abs(along) - decel);
      this.vel.set(fwdH.x * na, this.vel.y, fwdH.z * na).addScaledVector(lat, Math.exp(-8 * dt));
      // keep wings level and let the nose settle on the nosewheel unless rotating
      const e = new THREE.Euler().setFromQuaternion(this.q, 'YXZ');
      e.z = damp(e.z, 0, 10, dt);
      if (e.x > 0) e.x = damp(e.x, 0, 6, dt); // nose-down past level not allowed
      if (e.x < 0 && pitchIn >= 0) e.x = damp(e.x, 0, 1.5, dt);
      this.q.setFromEuler(e);
      if (V > 2 && Math.random() < dt * V * 0.2 && !onRunway) fx.dust(this.pos.clone().setY(gh), 0.6);
    } else if (this.pos.y > groundY + 0.5) this.onGround = false;
    this.pos.addScaledVector(this.vel, dt);
    this.root.quaternion.copy(this.q);
    // obstacles
    for (const o of w.obstacles) if (this.pos.y < o.top && (this.pos.x - o.x) ** 2 + (this.pos.z - o.z) ** 2 < (o.r + 4) ** 2) { this.destroy('COLLISION'); return; }
    // ---- animate surfaces
    this.ailerons[0].rotation.x = -rollIn * 0.35; this.ailerons[1].rotation.x = rollIn * 0.35;
    this.stabs.forEach((s, i) => { s.rotation.x = pitchIn * 0.3 + (i ? -1 : 1) * rollIn * 0.08; });
    this.flapsG.forEach((fl) => { fl.rotation.x = damp(fl.rotation.x, this.flaps * 0.32, 2, dt); });
    (this.rudders || []).forEach((rd) => { rd.rotation.y = -yawIn * 0.4; });
    this.gearParts.forEach((p) => { p.g.rotation.x = p.nose ? -(1 - this.gearT) * 1.6 : 0; p.g.rotation.z = p.nose ? 0 : p.side * (1 - this.gearT) * 1.6; p.g.visible = this.gearT > 0.02; });
    this.flames.forEach(({ fl, inner }) => { const t = Math.max(0, this.throttle - 0.6) / 0.55; fl.visible = this.fuel > 0 && this.throttle > 0.6; fl.scale.set(0.8 + t * 0.4, 0.8 + t * 0.4, (ab ? 1.4 : 0.35 * t) * rand(0.9, 1.1)); fl.material.color.setRGB(ab ? 3 : 1.5, ab ? 1.5 : 0.9, ab ? 2.6 : 1.8); inner.material.emissiveIntensity = 0.5 + this.throttle * 3 + (ab ? 4 : 0); });
    // vapour at high G
    if (this.gload > 6 && Math.random() < 0.6) for (const s of [-1, 1]) { const p = new THREE.Vector3(s * 6, 0.1, -3).applyQuaternion(this.q).add(this.pos); fx.spawn(p, { tex: 'smoke', color: 0xffffff, opacity: 0.4, vel: this.vel.clone().multiplyScalar(0.95), life: 0.4, size: 1, size1: 3 }); }
    // ---- weapons
    this.gunCD -= dt;
    if ((input.mouse.b[0] || input.down('Space')) && this.gunCD <= 0 && this.gunAmmo > 0 && this.armedCheck()) {
      this.gunCD = 0.045; this.gunAmmo--;
      const mp = new THREE.Vector3(1.0, 0.5, 6).applyQuaternion(this.q).add(this.pos);
      const dir = f.clone(); dir.x += rand(-0.003, 0.003); dir.y += rand(-0.003, 0.003); dir.normalize();
      g.proj.fire({ pos: mp, vel: dir.multiplyScalar(1030).add(this.vel), type: 'bullet', owner: 'player', damage: 6, grav: G, life: 2.5 });
      fx.muzzle(mp, 1.2); if (Math.random() < 0.5) g.audio.shot('gun', 0, 0.7); this.shake = Math.max(this.shake, 0.08);
    }
    const cand = this.findLock(this.pos, f, 12 * DEG, 4500);
    if (cand && cand === this.lockCand) { this.lockT += dt; if (this.lockT > 1.0 && this.locked !== cand) this.locked = cand; } else { this.lockCand = cand; this.lockT = 0; this.locked = null; }
    if (this.lockCand && this.missiles > 0) { if (this.locked) g.audio.warn(1900, 0.09, g.time); else g.audio.warn(1100, 0.3, g.time); }
    if ((input.mouse.hit[2] || this.fireMsl) && this.missiles > 0 && this.armedCheck()) {
      const m = this.missileMeshes[4 - this.missiles]; m.visible = false; this.missiles--;
      const p = m.getWorldPosition(new THREE.Vector3());
      g.proj.fire({ pos: p, vel: this.vel.clone().addScaledVector(u, -8), type: 'missile', owner: 'player', damage: 90, splash: 10, life: 18, target: this.locked, turn: 3.2, accel: 380, maxSpeed: 1100, boost: 0.35 });
      g.audio.shot('missile', 0, 1); g.hud.message(this.locked ? 'Fox two' : 'Missile away (no lock)');
    }
    // resupply when parked on the apron
    if (this.onGround && this.inResupply()) { this.fuel = Math.min(3800, this.fuel + 200 * dt); this.gunAmmo = Math.min(650, this.gunAmmo + 200 * dt); this.hp = Math.min(this.maxHp, this.hp + 15 * dt); if (this.missiles < 4 && Math.random() < dt * 0.5) { this.missiles++; this.missileMeshes[4 - this.missiles].visible = true; } }
    this.gunAmmo = Math.floor(this.gunAmmo);
    // terrain warning
    const agl = this.pos.y - Math.max(gh, 0); const ttg = this.vel.y < -1 ? agl / -this.vel.y : 99;
    this.pullUp = !this.onGround && ttg < 6 && !this.gear; if (this.pullUp) g.audio.warn(700, 0.35, g.time);
    if (this.stall) g.audio.warn(450, 0.2, g.time);
    this.fireMsl = false;
    const rpm = (this.eng[0].rpm + this.eng[1].rpm) / 2 + this.apu * 0.05;
    g.audio.engine({ rumble: 0.12 + this.throttle * 0.28 + (ab ? 0.25 : 0), rumbleF: 180 + this.throttle * 700, tone: 0.02, toneF: 70 + rpm * 60, whine: 0.025 * rpm, whineF: 1600 + rpm * 2600, wind: clamp(V / 300, 0, 1) * 0.35, windF: 300 + V * 3 });
  }
  setGear(v) { if (!v && this.onGround) { this.g.hud.message('Gear handle locked — weight on wheels'); return; } if (v !== this.gear) { this.gear = v; this.g.hud.message(v ? 'Gear DOWN' : 'Gear UP'); } }
  startEngine(i) {
    const e = this.eng[i], g = this.g;
    if (e.running) { e.running = false; g.hud.message('Engine ' + (i ? 'R' : 'L') + ' shut down'); return; }
    if (!this.batt) return g.hud.message('No electrical power — BATTERY off');
    if (this.apu < 0.95) return g.hud.message('APU not ready — start the APU first');
    if (!this.fuelPump) return g.hud.message('No fuel pressure — FUEL PUMPS off');
    e.starting = true; g.hud.message('Engine ' + (i ? 'R' : 'L') + ' start — motoring');
  }
  autoStart() { this.batt = true; this.apuOn = true; this.apu = 1; this.fuelPump = true; this.eng.forEach((e) => { if (!e.running) { e.starting = true; } }); this.armed = true; }
  checklist() {
    return [['BATTERY — ON', this.batt], ['APU — START, wait for READY', this.apu > 0.95], ['FUEL PUMPS — ON', this.fuelPump], ['ENGINE L — START', this.eng[0].running], ['ENGINE R — START', this.eng[1].running],
      ['FLAPS — T/O, brake OFF', this.flaps === 1 && !this.parkBrake], ['THROTTLE — MIL/AB, rotate 150 kt', !this.onGround], ['GEAR — UP', !this.gear], ['MASTER ARM — ARMED', this.armed]];
  }
  cockpit() {
    return { style: 'fighter', yoke: true, triggerKey: 'Space',
      hero: [{ kind: 'stick', pos: [0, -0.8, -0.36], len: 0.3, get: () => this.stickPos || { x: 0, y: 0 } },
        { kind: 'throttle', item: 'Throttle', pos: [-0.42, -0.48, -0.46], a0: 0.5, a1: -0.6, len: 0.15, label: 'THROTTLE' },
        { kind: 'gear', item: 'Gear', pos: [-0.37, -0.42, -0.62], transit: () => this.gearT > 0.02 && this.gearT < 0.98 }],
      help: [['Space', 'Cannon'], ['Shift / Ctrl', 'Throttle'], ['Q / E', 'Rudder'], ['G / F / B', 'Gear / flaps / airbrake']],
      dials: () => {
        const ft = this.pos.y * 3.28084;
        return [{ label: 'AIRSPEED', unit: 'KNOTS', v: this.ias * 1.94384, min: 0, max: 800, ticks: 8, red: [750, 800] },
          { label: 'ALTITUDE', unit: 'FT ×1000', v: ft / 1000 % 10, min: 0, max: 10, ticks: 10, fmt: () => Math.round(ft) + '' },
          { label: 'VERT SPEED', unit: 'FT/MIN ×1000', v: clamp(this.vel.y * 196.85 / 1000, -6, 6), min: -6, max: 6, ticks: 6, fmt: () => Math.round(this.vel.y * 196.85) + '' },
          { label: 'RPM L', unit: '%', v: this.eng[0].rpm * 100, min: 0, max: 110, ticks: 11, green: [60, 100], red: [102, 110], tick: (v) => Math.round(v / 10) },
          { label: 'RPM R', unit: '%', v: this.eng[1].rpm * 100, min: 0, max: 110, ticks: 11, green: [60, 100], red: [102, 110], tick: (v) => Math.round(v / 10) },
          { label: 'FUEL', unit: 'KG ×1000', v: this.fuel / 1000, min: 0, max: 4, ticks: 4, red: [0, 0.6], fmt: () => Math.round(this.fuel) + '', hot: this.fuel < 600 }];
      } };
  }
  panelSpec() {
    const eb = (i) => ({ t: 'button', label: 'Engine ' + (i ? 'R' : 'L'), cap: 'START', act: () => this.startEngine(i), lamp: () => (this.eng[i].starting ? 'amber' : this.eng[i].running ? 'on' : '') });
    return [
      { title: 'Electrical & engines', items: [
        { t: 'switch', label: 'Battery', get: () => this.batt, set: (v) => { this.batt = v; } },
        { t: 'button', label: 'APU', cap: 'START/STOP', act: () => { if (!this.batt) return this.g.hud.message('BATTERY off'); this.apuOn = !this.apuOn; }, lamp: () => (this.apuOn ? (this.apu > 0.95 ? 'on' : 'amber') : '') },
        { t: 'switch', label: 'Fuel pumps', get: () => this.fuelPump, set: (v) => { this.fuelPump = v; } },
        eb(0), eb(1),
        { t: 'gauge', label: 'RPM L / R', get: () => (this.eng[0].rpm + this.eng[1].rpm) / 2, fmt: () => Math.round(this.eng[0].rpm * 100) + ' / ' + Math.round(this.eng[1].rpm * 100) + '%' },
        { t: 'button', label: 'Quick', cap: 'AUTO START', act: () => this.autoStart() },
      ] },
      { title: 'Flight', items: [
        { t: 'lever', label: 'Throttle', min: 0, max: 1.15, detents: [1], get: () => this.throttle, set: (v) => { this.throttle = v; }, fmt: (v) => (v > 1.0 ? 'AB ' : '') + Math.round(v * 100) + '%' },
        { t: 'select', label: 'Flaps', vertical: true, options: ['LAND', 'T/O', 'UP'], get: () => 2 - this.flaps, set: (i) => { this.flaps = 2 - i; } },
        { t: 'select', label: 'Gear', vertical: true, options: ['UP', 'DOWN'], get: () => (this.gear ? 1 : 0), set: (i) => this.setGear(i === 1) },
        { t: 'switch', label: 'Speedbrake', on: 'OUT', off: 'IN', get: () => this.abSwitch, set: (v) => { this.abSwitch = v; } },
        { t: 'switch', label: 'Park brake', get: () => this.parkBrake, set: (v) => { this.parkBrake = v; } },
      ] },
      { title: 'Weapons', items: [
        { t: 'switch', label: 'Master arm', on: 'ARMED', off: 'SAFE', guard: true, get: () => this.armed, set: (v) => { this.armed = v; } },
        { t: 'button', label: 'Missile', cap: 'FIRE', act: () => { this.fireMsl = true; }, lamp: () => (this.locked ? 'red' : this.lockCand ? 'amber' : '') },
        { t: 'gauge', label: 'Fuel', get: () => this.fuel / 3800, fmt: (v) => Math.round(this.fuel) + ' kg', hot: (v) => v < 0.15 },
      ] },
    ];
  }
  updateCamera(cam, dt) {
    cam.fov = damp(cam.fov, this.fov + (this.throttle > 1 ? 4 : 0), 3, dt); cam.updateProjectionMatrix();
    if (this.firstPerson) { this.cockpitCam(cam, this.anchor, dt); if (this.gload > 4) this.shake = Math.max(this.shake, (this.gload - 4) * 0.02); }
    else this.chaseCam(cam, dt, this.q, 26, 5, 9, 60);
  }
  drawHUD(h, W, H) {
    const c = h.ctx, col = this.hudColor; const cam = this.g.camera;
    const { f, u, r } = this.axes();
    c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 1.4;
    const bore = h.project(this.pos.clone().addScaledVector(f, 2000));
    // pitch ladder around the boresight
    if (bore && (this.firstPerson ? Math.abs(this.lookYaw) < 0.3 && Math.abs(this.lookPitch) < 0.3 : true)) {
      const hdgY = Math.atan2(f.x, f.z);
      c.save(); c.beginPath(); c.rect(W / 2 - 230, H / 2 - 220, 460, 440); c.clip();
      for (let p = -90; p <= 90; p += 5) {
        const dir = new THREE.Vector3(Math.sin(hdgY) * Math.cos(p * DEG), Math.sin(p * DEG), Math.cos(hdgY) * Math.cos(p * DEG));
        const ctr = h.project(this.pos.clone().addScaledVector(dir, 3000)); if (!ctr) continue;
        const side = new THREE.Vector3(Math.cos(hdgY), 0, -Math.sin(hdgY));
        const a = h.project(this.pos.clone().addScaledVector(dir, 3000).addScaledVector(side, 120)); if (!a) continue;
        const dx = a.x - ctr.x, dy = a.y - ctr.y, l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l;
        const len = p === 0 ? 200 : 60, gap = p === 0 ? 40 : 24;
        c.setLineDash(p < 0 ? [6, 5] : []);
        c.beginPath(); c.moveTo(ctr.x + ux * gap, ctr.y + uy * gap); c.lineTo(ctr.x + ux * len, ctr.y + uy * len); c.moveTo(ctr.x - ux * gap, ctr.y - uy * gap); c.lineTo(ctr.x - ux * len, ctr.y - uy * len); c.stroke();
        if (p !== 0) { h.font(11, 600); h.text(String(Math.abs(p)), ctr.x + ux * (len + 14), ctr.y + uy * (len + 14) + 4, 'center'); }
      }
      c.setLineDash([]); c.restore();
      // boresight cross
      c.beginPath(); c.moveTo(bore.x - 12, bore.y); c.lineTo(bore.x - 4, bore.y); c.moveTo(bore.x + 4, bore.y); c.lineTo(bore.x + 12, bore.y); c.moveTo(bore.x, bore.y - 4); c.lineTo(bore.x, bore.y - 10); c.stroke();
    }
    // flight path marker
    if (this.vel.length() > 20) {
      const fpm = h.project(this.pos.clone().addScaledVector(this.vel.clone().normalize(), 2000));
      if (fpm) { c.beginPath(); c.arc(fpm.x, fpm.y, 7, 0, 7); c.moveTo(fpm.x - 18, fpm.y); c.lineTo(fpm.x - 7, fpm.y); c.moveTo(fpm.x + 7, fpm.y); c.lineTo(fpm.x + 18, fpm.y); c.moveTo(fpm.x, fpm.y - 7); c.lineTo(fpm.x, fpm.y - 14); c.stroke(); }
    }
    // gun pipper (lead computed for the locked or nearest target distance)
    const tgt = this.lockCand; const range = tgt ? tgt.pos.distanceTo(this.pos) : 800; const tof = range / 1030;
    const pip = h.project(this.pos.clone().addScaledVector(f, range).addScaledVector(this.vel, tof * 0).add(new THREE.Vector3(0, -0.5 * G * tof * tof, 0)));
    if (pip) { c.beginPath(); c.arc(pip.x, pip.y, 22, 0, 7); c.stroke(); c.beginPath(); c.arc(pip.x, pip.y, 2, 0, 7); c.fill(); }
    h.targets(col, 6000, this.locked);
    if (this.lockCand) { const p = h.project(this.lockCand.pos); if (p) { const rr = this.locked ? 20 : 44 - 24 * this.lockT; c.beginPath(); c.arc(p.x, p.y, rr, 0, 7); c.stroke(); } }
    // speed & altitude tapes
    const cy = H / 2; const kt = this.ias * KT, altFt = this.pos.y * FT;
    this.tape(h, W / 2 - 280, cy, kt, 10, 50, 'left'); this.tape(h, W / 2 + 280, cy, altFt, 100, 500, 'right');
    h.font(11, 600); h.text('KIAS', W / 2 - 280, cy - 130, 'center', col); h.text('ALT FT', W / 2 + 280, cy - 130, 'center', col);
    const vs = this.vel.y * 196.85; h.text(`VS ${vs > 0 ? '+' : ''}${Math.round(vs / 10) * 10}`, W / 2 + 280, cy + 130, 'center');
    const mach = this.vel.length() / (340 - this.pos.y * 0.004);
    h.font(13, 700); h.text(`M ${mach.toFixed(2)}`, W / 2 - 280, cy + 130, 'center'); h.text(`G ${this.gload.toFixed(1)}`, W / 2 - 280, cy + 150, 'center', this.gload > 7.5 ? '#ff6a4a' : col);
    h.text(`α ${(this.alpha / DEG).toFixed(1)}°`, W / 2 - 280, cy + 170, 'center', this.stall ? '#ff6a4a' : col);
    // heading tape
    const hdg = ((-Math.atan2(f.x, f.z) / DEG) % 360 + 360) % 360;
    c.strokeStyle = col; h.font(11, 600);
    for (let a = Math.floor(hdg - 40); a <= hdg + 40; a++) { if (a % 5) continue; const x = W / 2 + (a - hdg) * 5; c.beginPath(); c.moveTo(x, 40); c.lineTo(x, a % 10 ? 46 : 52); c.stroke(); if (a % 10 === 0) h.text(String(((a % 360) + 360) % 360 / 10 | 0).padStart(2, '0'), x, 34, 'center'); }
    h.font(14, 700); h.text(String(Math.round(hdg) % 360).padStart(3, '0'), W / 2, 70, 'center');
    // throttle & status
    const thrPct = Math.round(this.throttle * 100);
    h.panel(14, H - 230, [['THROTTLE', thrPct > 100 ? `AB ${thrPct}%` : thrPct + '%', thrPct > 100], ['FUEL', Math.round(this.fuel) + ' kg', this.fuel < 600], ['GEAR', this.gearT > 0.98 ? 'DOWN' : this.gearT < 0.02 ? 'UP' : 'TRANSIT'], ['FLAPS', ['UP', 'T/O', 'LAND'][this.flaps]],
      ['SPEEDBRAKE', this.airbrake > 0.1 ? 'OUT' : 'IN'], ['GUN', String(this.gunAmmo)], ['MSL', `${this.missiles}${this.locked ? '  LOCK' : ''}`], ['AIRFRAME', Math.round(this.hp / this.maxHp * 100) + '%', this.hp < 50], ['RADALT', Math.round((this.pos.y - Math.max(this.g.world.heightAt(this.pos.x, this.pos.z), 0) - (this.onGround ? this.gearH : 0)) * FT) + ' ft']], col);
    h.minimap(W - 100, H - 100, 170, Math.PI + Math.atan2(f.x, f.z), col);
    if (this.stall) { h.font(26, 700); h.text('STALL', W / 2, H / 2 + 120, 'center', '#ff5a3c'); }
    if (this.pullUp) { h.font(26, 700); h.text('PULL UP', W / 2, H / 2 + 150, 'center', '#ff5a3c'); }
    if (this.onGround && this.vel.length() < 1 && !(this.eng[0].running && this.eng[1].running)) { h.font(14, 600); h.text('Cold aircraft — follow the start-up procedure on the panel (or press I)', W / 2, H / 2 + 110, 'center', col); }
    if (this.stickPos) { const sx = W / 2 + this.stickPos.x * 70, sy = H - 70 - this.stickPos.y * 40; c.strokeStyle = col; c.strokeRect(W / 2 - 70, H - 110, 140, 80); c.beginPath(); c.arc(sx, sy, 5, 0, 7); c.fill(); h.font(10, 600); h.text('STICK', W / 2, H - 116, 'center', col); }
  }
  tape(h, x, y, val, minor, major, side) {
    const c = h.ctx, col = this.hudColor; const px = 2.2 / minor * 10; c.strokeStyle = col; c.save(); c.beginPath(); c.rect(x - 50, y - 110, 100, 220); c.clip();
    h.font(11, 600);
    const start = Math.floor((val - 110 / px) / minor) * minor;
    for (let v = start; v < val + 110 / px; v += minor) { const yy = y - (v - val) * px; const d = side === 'left' ? 1 : -1; c.beginPath(); c.moveTo(x + d * 30, yy); c.lineTo(x + d * (v % major === 0 ? 18 : 24), yy); c.stroke(); if (v % major === 0) h.text(String(v), x + d * 14, yy + 4, side === 'left' ? 'right' : 'left'); }
    c.restore();
    c.fillStyle = 'rgba(0,20,8,0.6)'; c.fillRect(x - 36, y - 12, 72, 24); c.strokeRect(x - 36, y - 12, 72, 24); h.font(15, 700); h.text(String(Math.round(val)), x, y + 5, 'center', col);
  }
}
