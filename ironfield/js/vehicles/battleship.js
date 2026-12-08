// AV-1 LEVIATHAN — a 420 m flying battleship. Anti-gravity lift, eight main drives, an orbit burn to leave
// the atmosphere and a re-entry sequence to come back. 12 triple main turrets, 48 twin secondaries,
// 80 CIWS mounts, 48 broadside guns, 128 VLS cells, a spinal mass driver, laser lances, drones, bombs,
// EMP, tractor beam, shields and cloak — all run from a tabbed control panel.
import * as THREE from 'three';
import { Vehicle } from './base.js';
import { metal, glow, box, cyl, clamp, damp, approach, rand, DEG, wrapAngle, ballisticAngle } from '../util.js';

const G = 9.81, ORBIT_ALT = 7000, SHELL_V = 950, LEN = 420;
const AMMO = [{ n: 'AP', dmg: 300, splash: 14 }, { n: 'HE', dmg: 170, splash: 38 }, { n: 'PLASMA', dmg: 240, splash: 55 }];
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1);

export class Battleship extends Vehicle {
  constructor(g) {
    super(g);
    this.name = 'AV-1 Leviathan flying battleship'; this.radius = 120; this.maxHp = this.hp = 20000; this.hudColor = '#ffcf6a'; this.fov = 60;
    this.peaceful = true; this.defaultView = 'third'; this.showNextStep = true;
    // flight state
    this.yaw = Math.PI; this.yawRate = 0; this.pitch = 0; this.roll = 0; this.landed = true;
    this.throttle = 0; this.lift = 0; this.rudder = 0; this.altHold = false; this.altTarget = 0; this.dampers = true; this.clamps = true; this.legs = true; this.legT = 1;
    this.orbitBurn = false; this.reentry = 0;
    // power plant
    this.mainBus = false; this.reactors = [0, 1, 2, 3].map(() => ({ rpm: 0, st: false })); this.pumps = [false, false]; this.coreHeat = 0;
    this.gens = [false, false, false, false]; this.engines = Array(8).fill(false);
    // weapons
    this.armed = false; this.groups = [true, true, true, true]; this.fireMode = 0; this.ammo = 1; this.autoMain = false; this.trigger = 0;
    this.secOn = false; this.secMode = 0; this.secSide = [true, true]; this.ciwsAuto = false;
    this.bsElev = 4; this.vlsArm = false; this.salvo = 1; this.vls = 128; this.fab = false;
    this.hangar = false; this.hangarT = 0; this.drones = 24; this.bombBay = false; this.bayT = 0; this.bombs = 40;
    this.mdArm = false; this.mdCharge = 0; this.mdCharging = false; this.laserArm = false; this.laserHeld = false; this.emp = 1; this.tractor = false;
    this.shields = false; this.shield = 100; this.cloak = false; this.cloakT = 0; this.lights = false; this.nav = true; this.flares = 60; this.hornHeld = false; this.dcCD = 0;
    // helm extras, power distribution, sensors, special weapons, ship systems
    this.strafe = 0; this.trimP = 0; this.ap = 0; this.hdgTarget = 0; this.limiter = 2; this.overdrive = false; this.brake = false; this.jumpCharge = 0; this.jumpCharging = false; this.gAnchor = false;
    this.pips = { wpn: 2, shd: 2, eng: 2, sys: 2 }; this.reactorOut = 1; this.coolCD = 0; this.aux = false;
    this.radar = true; this.radarRange = 1; this.iff = true; this.vision = 0; this.camMode = 0; this.camFov = 55; this.lockT = null;
    this.turretOn = Array(12).fill(true); this.fuse = 0; this.spread = 1; this.secPrio = 2; this.spotMode = 0;
    this.orbCD = 0; this.amKeys = [false, false]; this.amCD = 0; this.amRound = null;
    this.shieldFocus = 1; this.ecm = false; this.repair = false; this.alert = 0; this.livery = 0; this.sdArm = false; this.sd = 0; this.strips = true;
    this.queue = []; this.camYaw = Math.PI; this.camPitch = 0.3; this.camDist = 620;
    this.help = [['LMB', 'Fire the trigger-assigned weapon at the cursor'], ['RMB drag', 'Orbit the camera'], ['Wheel', 'Camera distance'], ['Panel tabs', 'HELM · POWER · MAIN · SECONDARY · MISSILES · SPECIAL · DEFENCE'],
      ['I', 'Auto start (all systems)'], ['Q / E', 'Strafe'], ['L', 'Lock target under cursor'], ['J', 'Hyperjump charge (space)'], ['C', 'Camera mode'], ['N', 'Night / thermal vision'], ['W / S', 'Throttle'], ['A / D', 'Rudder'], ['R / F', 'Lift up / down'], ['Space', 'Main battery salvo'], ['X', 'All stop']];
    this.build();
  }

  // ================================================================== model
  build() {
    const R = this.root;
    const hullM = metal(0x5d646b, { metalness: 0.55, roughness: 0.5 }), dark = metal(0x2b3035, { metalness: 0.6, roughness: 0.55 }), deckM = metal(0x474c50, { metalness: 0.35, roughness: 0.75 });
    const steel = metal(0x8d949a, { metalness: 0.85, roughness: 0.32 }), red = metal(0x7a2a22, { metalness: 0.3, roughness: 0.6 }), gun = metal(0x3a3e42, { metalness: 0.75, roughness: 0.4 });
    this.hullMats = [hullM, dark, deckM, steel, red, gun];
    // hull from a plan-view outline, extruded downward from the deck
    const plan = new THREE.Shape(); const P = [[0, 215], [24, 165], [38, 95], [41, 20], [41, -170], [34, -205], [-34, -205], [-41, -170], [-41, 20], [-38, 95], [-24, 165]];
    plan.moveTo(P[0][0], P[0][1]); for (const [x, z] of P.slice(1)) plan.lineTo(x, z); plan.closePath();
    const hg = new THREE.ExtrudeGeometry(plan, { depth: 30, bevelEnabled: true, bevelThickness: 3, bevelSize: 3, bevelSegments: 2 }); hg.rotateX(Math.PI / 2); hg.translate(0, 18, 0);
    R.add(new THREE.Mesh(hg, hullM));
    const lg = new THREE.ExtrudeGeometry(plan, { depth: 14, bevelEnabled: true, bevelThickness: 4, bevelSize: 4, bevelSegments: 2 }); lg.rotateX(Math.PI / 2); lg.scale(0.72, 1, 0.92); lg.translate(0, -12, 0);
    R.add(new THREE.Mesh(lg, dark));
    // deck plating with a panel grid
    const dc = document.createElement('canvas'); dc.width = dc.height = 256; const c = dc.getContext('2d'); c.fillStyle = '#6b7075'; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(${rand(0, 40) | 0},${rand(0, 40) | 0},${rand(0, 40) | 0},${rand(0.05, 0.18)})`; c.fillRect(rand(0, 256), rand(0, 256), rand(8, 60), rand(8, 30)); }
    c.strokeStyle = 'rgba(20,22,24,.7)'; c.lineWidth = 2; for (let i = 0; i <= 256; i += 32) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 256); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(256, i); c.stroke(); }
    const dt = new THREE.CanvasTexture(dc); dt.wrapS = dt.wrapT = THREE.RepeatWrapping; dt.repeat.set(6, 30); dt.colorSpace = THREE.SRGBColorSpace; dt.anisotropy = 8;
    const deckGeo = new THREE.ShapeGeometry(plan); deckGeo.rotateX(Math.PI / 2); deckGeo.scale(0.97, 1, 0.97);
    const deck = new THREE.Mesh(deckGeo, new THREE.MeshStandardMaterial({ map: dt, roughness: 0.8, metalness: 0.3, side: THREE.DoubleSide })); deck.position.y = 21.2; R.add(deck); this.hullMats.push(deck.material);
    // armour belts and hull stripes
    for (const s of [-1, 1]) { box(1.5, 6, 340, red, s * 44.2, -4, -10, R); box(1.2, 2, 360, steel, s * 44.3, 12, -10, R); }
    // superstructure
    box(34, 16, 70, hullM, 0, 29, 8, R); box(26, 14, 44, hullM, 0, 44, 14, R); box(30, 9, 18, dark, 0, 55, 26, R);
    const win = new THREE.Mesh(new THREE.BoxGeometry(30.4, 1.6, 18.4), glow(0xffe0a0, 1.6)); win.position.set(0, 56, 26); R.add(win);
    box(14, 20, 14, hullM, 0, 61, 6, R); cyl(1.2, 1.6, 40, steel, 8, R).position.set(0, 86, 4);
    for (const y of [74, 84, 94]) box(16 - (y - 74) * 0.3, 0.8, 0.8, steel, 0, y, 4, R);
    this.radars = [];
    for (const [x, y, z, r] of [[0, 104, 4, 5], [-9, 72, -6, 4], [9, 72, -6, 4]]) { const d = new THREE.Group(); d.position.set(x, y, z); R.add(d); const dish = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.5), steel); dish.rotation.x = Math.PI / 2; d.add(dish); this.radars.push(d); }
    for (const s of [-1, 1]) { box(6, 22, 6, dark, s * 10, 46, -26, R); cyl(3, 3, 6, metal(0x151515), 10, R).position.set(s * 10, 59, -26); } // funnels / heat stacks
    // spinal mass driver along the keel
    const md = cyl(4, 4.5, 150, gun, 16, R, 'z'); md.position.set(0, -20, 150);
    this.coils = []; for (let i = 0; i < 10; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(6, 1.2, 8, 20), new THREE.MeshStandardMaterial({ color: 0x223040, emissive: 0x40c8ff, emissiveIntensity: 0, metalness: 0.7, roughness: 0.3 })); t.position.set(0, -20, 92 + i * 13); R.add(t); this.coils.push(t); }
    this.mdMuzzle = new THREE.Object3D(); this.mdMuzzle.position.set(0, -20, 228); R.add(this.mdMuzzle);
    // main drives
    this.flames = [];
    for (let i = 0; i < 8; i++) {
      const x = (i % 4 - 1.5) * 17, y = i < 4 ? 6 : -10;
      const n = cyl(7.5, 6, 14, dark, 20, R, 'z'); n.position.set(x, y, -210);
      const core = new THREE.Mesh(new THREE.CircleGeometry(5.6, 20), glow(0x8fd0ff, 0)); core.position.set(x, y, -217.1); core.rotation.y = Math.PI; R.add(core);
      const fl = new THREE.Mesh(new THREE.ConeGeometry(5.5, 40, 18, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -20), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 2.2, 4.0), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      fl.position.set(x, y, -217.5); R.add(fl); this.flames.push({ fl, core });
    }
    // anti-gravity generators under the hull
    this.gravRings = [];
    for (const [x, z] of [[26, 120], [-26, 120], [26, -120], [-26, -120]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(15, 2.2, 10, 40), new THREE.MeshStandardMaterial({ color: 0x182028, emissive: 0x50e0ff, emissiveIntensity: 0, metalness: 0.6, roughness: 0.3 }));
      ring.rotation.x = Math.PI / 2; ring.position.set(x, -27, z); R.add(ring);
      const glowDisc = new THREE.Mesh(new THREE.CircleGeometry(13, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 1.6, 2.4), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      glowDisc.rotation.x = Math.PI / 2; glowDisc.position.set(x, -28, z); R.add(glowDisc); this.gravRings.push({ ring, glowDisc });
    }
    // landing legs
    this.legParts = [];
    for (const [x, z] of [[30, 160], [-30, 160], [32, -170], [-32, -170]]) { const g = new THREE.Group(); g.position.set(x, -18, z); R.add(g); box(4, 22, 4, steel, 0, -11, 0, g); box(12, 2, 12, dark, 0, -22, 0, g); this.legParts.push(g); }
    // hangar doors (port / starboard), bomb bay doors (belly)
    this.hangarDoors = [-1, 1].map((s) => box(1, 14, 40, dark, s * 44.6, 2, -70, R));
    this.bayDoors = [-1, 1].map((s) => { const g = new THREE.Group(); g.position.set(s * 12, -26.5, -20); R.add(g); box(12, 1, 50, dark, -s * 6, 0, 0, g); return g; });
    // VLS cell blocks (two 8×8 grids on the foredeck)
    this.vlsCells = [];
    for (const s of [-1, 1]) { box(18, 1.2, 80, metal(0x2f3438, { metalness: 0.5 }), s * 22, 21.5, 150, R); for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) this.vlsCells.push(new THREE.Vector3(s * (14.5 + i * 2.1), 23, 113 + k * 10)); }
    // laser lance emitters
    this.emitters = [];
    for (const [x, z] of [[24, 80], [-24, 80], [24, -150], [-24, -150]]) { const b = cyl(4, 5, 4, dark, 14, R); b.position.set(x, 23, z); const e = new THREE.Mesh(new THREE.SphereGeometry(3.4, 16, 10), new THREE.MeshStandardMaterial({ color: 0x401010, emissive: 0xff3020, emissiveIntensity: 0.3 })); e.position.set(x, 27, z); R.add(e); this.emitters.push(e); }
    this.beams = this.emitters.map(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.6, 0.4), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })); m.visible = false; m.frustumCulled = false; return m; });
    this.tractorBeam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 16, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.4, 2.2), transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); this.tractorBeam.visible = false; this.tractorBeam.frustumCulled = false;
    this.mdTrail = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 10, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 3, 5), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); this.mdTrail.visible = false; this.mdTrail.frustumCulled = false;
    this.empRing = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 1.2, 3), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); this.empRing.visible = false;
    this.stripMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 1.6, 2.4) });
    for (const sx of [-1, 1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.6, 330), this.stripMat); st.position.set(sx * 40.5, 21.6, -10); R.add(st); const st2 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 300), this.stripMat); st2.position.set(sx * 44.8, 0, -10); R.add(st2); }
    this.lance = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 2.2, 6), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); this.lance.visible = false; this.lance.frustumCulled = false;
    this.lanceMark = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.6, 0.3), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); this.lanceMark.visible = false;
    this.fxObjs = [this.lance, this.lanceMark, ...this.beams, this.tractorBeam, this.mdTrail, this.empRing];
    // ---- main battery: 12 triple turrets
    this.turrets = [];
    const mk = (x, y, z, rest, arc, group) => {
      const base = new THREE.Group(); base.position.set(x, y, z); R.add(base);
      cyl(9.5, 10.5, 3, dark, 24, base).position.y = 1.5;
      if (y > 22) cyl(9, 9.5, y - 20, dark, 24, base).position.y = -(y - 20) / 2;
      if (Math.abs(x) > 40) { box(26, 4, 26, dark, -Math.sign(x) * 4, -1, 0, base); box(10, 14, 20, dark, -Math.sign(x) * 14, 6, 0, base); }
      const yawG = new THREE.Group(); yawG.rotation.y = rest; yawG.position.y = 3; base.add(yawG);
      const house = box(17, 7, 16, gun, 0, 3.5, 0, yawG); box(15, 2, 4, gun, 0, 6.2, 8, yawG).rotation.x = -0.4;
      const pitchG = new THREE.Group(); pitchG.position.set(0, 3.6, 7); yawG.add(pitchG);
      const barrels = [], muzzles = [];
      for (const bx of [-4.6, 0, 4.6]) { const b = cyl(0.8, 1.05, 26, steel, 10, pitchG, 'z'); b.position.set(bx, 0, 13); barrels.push(b); const m = new THREE.Object3D(); m.position.set(bx, 0, 26.5); pitchG.add(m); muzzles.push(m); }
      this.turrets.push({ base, yawG, pitchG, barrels, muzzles, rest, arc, group, off: 0, elev: 0, cd: rand(0, 1), ready: false, recoil: 0 });
    };
    mk(0, 21, 182, 0, 150 * DEG, 0); mk(0, 25, 146, 0, 150 * DEG, 0); mk(0, 33, 104, 0, 150 * DEG, 0);
    mk(0, 21, -178, Math.PI, 150 * DEG, 1); mk(0, 25, -142, Math.PI, 150 * DEG, 1); mk(0, 33, -100, Math.PI, 150 * DEG, 1);
    for (const z of [60, -10, -80]) { mk(50, -18, z, Math.PI / 2, 95 * DEG, 2); mk(-50, -18, z, -Math.PI / 2, 95 * DEG, 3); }
    // ---- secondaries (48 twin mounts, instanced) along both flanks
    this.secs = [];
    for (const s of [1, -1]) for (let i = 0; i < 24; i++) this.secs.push({ p: new THREE.Vector3(s * 43, 4 + (i % 2) * 6, -172 + i * 15), side: s, rest: s * Math.PI / 2, yaw: s * Math.PI / 2, el: 0, cd: rand(0, 2) });
    this.secBase = new THREE.InstancedMesh(new THREE.CylinderGeometry(2.4, 2.8, 1.4, 12), dark, 48);
    this.secHead = new THREE.InstancedMesh(new THREE.BoxGeometry(3.6, 2, 4).translate(0, 1, 0), gun, 48);
    const bg = new THREE.CylinderGeometry(0.3, 0.38, 7, 8).rotateX(Math.PI / 2); const b1 = bg.clone().translate(0.8, 0, 3.6), b2 = bg.clone().translate(-0.8, 0, 3.6);
    this.secBarrel = new THREE.InstancedMesh(mergeGeo([b1, b2]), steel, 48);
    this.secs.forEach((s, i) => { _m.compose(s.p, _q.identity(), _s); this.secBase.setMatrixAt(i, _m); });
    // ---- CIWS (80 mounts, instanced)
    this.ciws = [];
    for (const s of [1, -1]) for (let i = 0; i < 30; i++) this.ciws.push({ p: new THREE.Vector3(s * (36 - Math.max(0, i - 24) * 3), 22.5, -195 + i * 13.2 + (i > 24 ? 0 : 0)), yaw: 0, el: 0.3, cd: 0 });
    for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; this.ciws.push({ p: new THREE.Vector3(Math.cos(a) * 15, 37.5 + (i % 2) * 15, 14 + Math.sin(a) * 30), yaw: 0, el: 0.3, cd: 0 }); }
    this.ciwsDome = new THREE.InstancedMesh(new THREE.SphereGeometry(1.5, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), metal(0xe4e4dc, { metalness: 0.2, roughness: 0.5 }), this.ciws.length);
    this.ciwsGun = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.3, 3.2, 6).rotateX(Math.PI / 2).translate(0, 0.8, 1.8), gun, this.ciws.length);
    this.ciws.forEach((c, i) => { _m.compose(c.p, _q.identity(), _s); this.ciwsDome.setMatrixAt(i, _m); });
    // ---- broadside batteries (24 fixed guns per side)
    this.broad = [];
    for (const s of [1, -1]) for (let i = 0; i < 24; i++) this.broad.push({ p: new THREE.Vector3(s * 44.8, -6 + (i % 2) * 4, -150 + i * 13), side: s });
    this.broadMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.7, 0.9, 9, 8).rotateZ(Math.PI / 2).translate(4.5, 0, 0), gun, 48);
    for (const m of [this.secBase, this.secHead, this.secBarrel, this.ciwsDome, this.ciwsGun, this.broadMesh]) { m.castShadow = true; m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); R.add(m); }
    // shields, searchlights, nav lights
    this.shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 0.9, 1.6), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.shieldMesh.scale.set(95, 85, 270); this.shieldMesh.position.y = 15; R.add(this.shieldMesh);
    this.spots = [-1, 1].map((s) => { const l = new THREE.SpotLight(0xfff2d8, 0, 3000, 0.22, 0.4, 1.2); l.position.set(s * 12, 56, 36); const t = new THREE.Object3D(); t.position.set(s * 60, -200, 900); R.add(l, t); l.target = t;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(120, 900, 24, 1, true).translate(0, -450, 0), new THREE.MeshBasicMaterial({ color: 0xfff2d8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      cone.position.copy(l.position); cone.lookAt(t.position); cone.rotateX(-Math.PI / 2); R.add(cone); return { l, cone }; });
    this.navL = [[44, 18, 0, 0xff2020], [-44, 18, 0, 0x20ff40], [0, 18, -210, 0xffffff], [0, 106, 4, 0xff3030]].map(([x, y, z, c]) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1.4, 8, 6), glow(c, 8)); m.position.set(x, y, z); R.add(m); return m; });
    R.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.material && o.material.blending !== THREE.AdditiveBlending && !o.material.emissiveIntensity) { o.castShadow = true; o.receiveShadow = true; } });
    // bridge view anchor
    this.anchor = new THREE.Object3D(); this.anchor.position.set(0, 57, 36); R.add(this.anchor);
    this.updateInstances(0);
  }
  addFx(scene) { for (const o of this.fxObjs) if (o.parent !== scene) scene.add(o); }
  dispose() { const cv = document.getElementById('view'); if (cv) cv.style.filter = ''; for (const o of this.fxObjs) o.parent && o.parent.remove(o); for (const t of this.g.targets.list) t.held = false; super.dispose(); }

  spawn() {
    const w = this.g.world; this.addFx(w.scene);
    if (w.isSpace) { this.pos.set(0, 300, 4200); this.yaw = Math.PI; this.vel.set(0, 0, 0); this.landed = false; this.clamps = false; }
    else { // starts airborne: reactors hot, grav generators holding a hover over the sea south of the island
      this.pos.set(0, 380, 4000); this.yaw = Math.PI; this.landed = false; this.clamps = false; this.legs = false; this.legT = 0;
      this.mainBus = true; this.pumps = [true, true]; this.reactors.forEach((r) => { r.rpm = 1; }); this.gens = [true, true, true, true];
      this.altHold = true; this.altTarget = 380; }
    this.camYaw = this.yaw + 0.75; this.syncRoot();
  }
  syncRoot() { this.root.quaternion.setFromEuler(_e.set(this.pitch, this.yaw, this.roll, 'YXZ')); this.root.updateMatrixWorld(true); }
  fwd() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  toWorld(p, out = new THREE.Vector3()) { return out.copy(p).applyMatrix4(this.root.matrixWorld); }
  // lowest the hull can sit here (sea: floating draft; land: on legs or belly)
  floorAt(x, z, ignoreLegs = false) {
    const w = this.g.world; const f = this.fwd(); const r = new THREE.Vector3(f.z, 0, -f.x);
    let floor = -Infinity, sea = false;
    for (const [a, b] of [[0, 0], [190, 0], [-190, 0], [0, 40], [0, -40], [120, 30], [-120, -30]]) {
      const px = x + f.x * a + r.x * b, pz = z + f.z * a + r.z * b; const h = w.heightAt(px, pz);
      if (h < 0) { sea = true; floor = Math.max(floor, w.waveHeight(px, pz) + 22); } else floor = Math.max(floor, h + 30 + (this.legT > 0.5 && !ignoreLegs ? 22 * this.legT : 0));
    }
    this.overSea = sea; return floor;
  }

  // ================================================================== systems
  supply() { if (!this.mainBus) return 0; return (this.reactors.filter((r) => r.rpm >= 1).length * 0.25 + this.reactors.reduce((a, r) => a + (r.rpm < 1 ? r.rpm * 0.05 : 0), 0)) * this.reactorOut + (this.aux ? 0.08 : 0); }
  pip(k) { return 0.5 + this.pips[k] * 0.25; } // 1 pip 75 % · 2 pips 100 % · 4 pips 150 %
  demand() {
    let d = 0.04; // ship services
    d += this.gens.filter(Boolean).length * 0.11;
    d += (this.pips.wpn + this.pips.shd + this.pips.eng + this.pips.sys - 8) * 0.025;
    if (this.overdrive) d += 0.2; if (this.jumpCharging) d += 0.3; if (this.ecm) d += 0.05; if (this.repair) d += 0.06; if (this.radar) d += 0.01; if (this.gAnchor) d += 0.05;
    d += this.engines.filter(Boolean).length * (0.015 + 0.035 * Math.abs(this.throttle));
    if (this.shields) d += 0.12; if (this.cloak) d += 0.2; if (this.tractor) d += 0.08; if (this.lights) d += 0.01;
    if (this.laserFiring) d += 0.3; if (this.mdCharging) d += 0.35; if (this.secOn) d += 0.04; if (this.ciwsAuto) d += 0.03; if (this.orbitBurn) d += 0.25;
    return d;
  }
  startReactor(i) {
    const r = this.reactors[i], g = this.g;
    if (r.rpm >= 1 || r.st) { r.rpm = 0; r.st = false; g.hud.message(`Reactor ${i + 1} SCRAM`); return; }
    if (!this.mainBus) return g.hud.message('MAIN BUS is dead — switch it on first');
    if (!this.pumps[0] && !this.pumps[1]) return g.hud.message('No coolant flow — start a COOLANT PUMP before reactor ignition');
    r.st = true; g.hud.message(`Reactor ${i + 1} ignition — containment field building`);
  }
  autoStart() {
    this.mainBus = true; this.pumps = [true, true]; this.reactors.forEach((r) => { if (r.rpm < 1) r.st = true; });
    this.gens = [true, true, true, true]; this.engines.fill(true); this.clamps = false; this.armed = true; this.secOn = true; this.ciwsAuto = true; this.vlsArm = true; this.shields = true; this.mdArm = true; this.laserArm = true;
    this.g.hud.message('AUTO START — all stations manned, reactors lighting');
  }
  checklist() {
    const rOn = this.reactors.filter((r) => r.rpm >= 1).length;
    return [['MAIN BUS — ON', this.mainBus], ['COOLANT PUMPS — ON', this.pumps[0] || this.pumps[1]], [`REACTORS 1–4 — START (${rOn}/4)`, rOn >= 3], ['GRAV GENERATORS — ON', this.gens.filter(Boolean).length >= 3],
      ['DOCKING CLAMPS — RELEASE', !this.clamps], ['LANDING LEGS — RETRACT', !this.legs], ['POWER › MAIN DRIVES 1–8 — ON', this.engines.filter(Boolean).length >= 6], ['HELM › THROTTLE — ahead', this.throttle > 0.05 || this.vel.length() > 20],
      ['MAIN › MASTER ARM — ARMED', this.armed], ['SECONDARY › SECONDARIES + CIWS — ON', this.secOn && this.ciwsAuto], ['DEFENCE › SHIELDS — UP', this.shields], ['MISSILES › VLS — ARMED', this.vlsArm],
      ['SPECIAL › MASS DRIVER — ARM + CHARGE', this.mdCharge >= 1 || this.mdCharging], ['HELM › climb above 1500 m, ORBIT BURN', this.g.world.isSpace]];
  }
  battleStations() {
    this.armed = true; this.secOn = true; this.secMode = 0; this.ciwsAuto = true; this.shields = true; this.vlsArm = true; this.laserArm = true; this.mdArm = true; this.lights = true;
    this.klaxon = 3; this.g.hud.message('BATTLE STATIONS — ALL HANDS TO BATTLE STATIONS', 4);
  }
  orbit() {
    const g = this.g, w = g.world;
    if (w.isSpace) return g.hud.message('Already in orbit');
    if (this.reactors.filter((r) => r.rpm >= 1).length < 4) return g.hud.message('ORBIT BURN needs all four reactors on line');
    if (this.pos.y < 1500) return g.hud.message('Climb above 1500 m before the orbit burn');
    if (this.gens.filter(Boolean).length < 4) return g.hud.message('All four grav generators required');
    this.orbitBurn = !this.orbitBurn; g.hud.message(this.orbitBurn ? 'ORBIT BURN — max lift, leaving the atmosphere' : 'Orbit burn aborted', 3);
  }
  reenter() {
    const g = this.g;
    if (!g.world.isSpace) return g.hud.message('Re-entry is only possible from orbit');
    if (this.reentry > 0) return;
    if (!this.shields) return g.hud.message('Raise SHIELDS before re-entry — the hull needs heat protection');
    this.reentry = 0.001; g.hud.message('RE-ENTRY SEQUENCE — de-orbit burn, brace for heat', 4);
  }
  transfer(toSpace) {
    const g = this.g; this.orbitBurn = false; this.reentry = 0; this.tractorT = null; this.lockT = null; this.amRound = null; this.lanceT = null; this.lance.visible = this.lanceMark.visible = false; if (this.ap === 3) this.ap = 0;
    g.transfer(toSpace);
    const w = g.world; this.addFx(w.scene);
    if (toSpace) { this.pos.set(0, 300, 4600); this.vel.set(0, 0, -120); this.yaw = Math.PI; g.hud.message('ORBIT — enemy fleet detected near the station', 4); }
    else { this.pos.set(1400, 6200, 6400); this.vel.set(0, -90, -60); this.yaw = Math.PI; this.lift = 0; this.altHold = false; g.hud.message('Atmospheric entry complete — level off with the LIFT lever', 4); }
    this.camYaw = this.yaw + 0.75; this.camInit = false; this.syncRoot();
  }

  // ================================================================== update
  update(dt, input) {
    const g = this.g, w = g.world, fx = g.fx, space = w.isSpace;
    this.addFx(w.scene);
    if (!this.alive) { this.vel.y -= (space ? 0 : G) * dt * 0.5; this.pos.addScaledVector(this.vel, dt); this.roll = damp(this.roll, 0.4, 0.3, dt); this.syncRoot(); if (Math.random() < dt * 30) fx.explosion(this.toWorld(new THREE.Vector3(rand(-40, 40), rand(0, 30), rand(-200, 200))), 3, { space }); if (!space && this.pos.y < w.surfaceAt(this.pos.x, this.pos.z)) this.vel.set(0, 0, 0); g.audio.engine({}); return; }
    // --- camera input (third person orbit / bridge look)
    const m = input.mouse;
    if (m.b[2]) { if (this.firstPerson) { this.lookYaw = clamp(this.lookYaw - m.dx * 0.004, -2.8, 2.8); this.lookPitch = clamp(this.lookPitch - m.dy * 0.004, -1.2, 1.2); } else { this.camYaw -= m.dx * 0.004; this.camPitch = clamp(this.camPitch + m.dy * 0.003, -0.4, 1.3); } }
    if (m.wheel) { if (this.firstPerson) this.fov = clamp(this.fov + m.wheel * 4, 15, 75); else this.camDist = clamp(this.camDist * (1 + m.wheel * 0.12), 240, 2600); }
    // --- keys
    if (input.hit('KeyI')) this.autoStart();
    const sk = input.axis('KeyE', 'KeyQ'); this.strafe = sk ? clamp(this.strafe + sk * 2 * dt, -1, 1) : this.strafeKey ? approach(this.strafe, 0, 2 * dt) : this.strafe; this.strafeKey = !!sk || (this.strafeKey && this.strafe !== 0);
    if (input.hit('KeyL')) this.lockCursor();
    if (input.hit('KeyJ')) this.chargeJump();
    if (input.hit('KeyC')) { this.camMode = (this.camMode + 1) % 5; this.camInit = false; }
    if (input.hit('KeyN')) this.vision = (this.vision + 1) % 3;
    if (input.down('KeyW')) this.throttle = Math.min(1, this.throttle + 0.35 * dt);
    if (input.down('KeyS')) this.throttle = Math.max(-0.3, this.throttle - 0.35 * dt);
    if (input.hit('KeyX')) { this.throttle = 0; this.rudder = 0; }
    const rk = input.axis('KeyD', 'KeyA'); if (rk) this.rudder = clamp(this.rudder + rk * 0.8 * dt, -1, 1); 
    const lk = input.axis('KeyF', 'KeyR'); if (lk) { if (this.altHold) this.altTarget += lk * 40 * dt; else this.lift = clamp(this.lift + lk * 0.8 * dt, -1, 1); }
    // --- power plant
    for (const r of this.reactors) if (r.st) { r.rpm += dt / 4.5; if (r.rpm >= 1) { r.rpm = 1; r.st = false; g.audio.beep(520, 0.25, 0.1); } }
    if (!this.mainBus) for (const r of this.reactors) { r.rpm = 0; r.st = false; }
    const running = this.reactors.filter((r) => r.rpm > 0.3).length; const cool = (this.pumps[0] ? 1 : 0) + (this.pumps[1] ? 1 : 0);
    this.coreHeat = clamp(this.coreHeat + (running * 1.6 * this.reactorOut ** 2 + (this.overdrive ? 5 : 0) - cool * 4 - 1) * dt, 0, 100); this.coolCD = Math.max(0, this.coolCD - dt);
    if (this.coreHeat >= 100) { this.reactors.forEach((r) => { r.rpm = 0; r.st = false; }); this.coreHeat = 60; g.hud.message('CORE OVERHEAT — ALL REACTORS SCRAMMED. Run the coolant pumps!', 5); g.audio.beep(300, 0.6, 0.15, 'sawtooth'); }
    if (this.coreHeat > 80) g.audio.warn(880, 0.6, g.time);
    const sup = this.supply(), dem = this.demand(); this.sup = sup; this.dem = dem; this.pf = sup <= 0 ? 0 : Math.min(1, sup / dem);
    const pf = this.pf;
    // --- flight
    const genN = this.gens.filter(Boolean).length; const liftCap = genN / 4 * pf * 1.15; this.liftCap = liftCap;
    const engN = this.engines.filter(Boolean).length; const drive = engN / 8 * pf;
    this.legT = approach(this.legT, this.legs ? 1 : 0, dt / 5);
    this.hangarT = approach(this.hangarT, this.hangar ? 1 : 0, dt / 3); this.bayT = approach(this.bayT, this.bombBay ? 1 : 0, dt / 2);
    let liftCmd = this.lift;
    if (this.altHold) { const err = this.altTarget - this.pos.y; liftCmd = clamp(err / 60 - this.vel.y / 30, -1, 1); this.lift = liftCmd; }
    const f = this.fwd();
    if (this.clamps) { this.vel.multiplyScalar(Math.exp(-5 * dt)); }
    const maxSp = (space ? 650 : this.legT > 0.3 ? 40 : 150) * [0.25, 0.5, 1][this.limiter] * Math.min(1.3, this.pip('eng')) * (this.overdrive ? 1.6 : 1);
    let fwdSp = this.vel.dot(f);
    // forward drive
    const tgtSp = this.throttle * maxSp * drive;
    if (!this.clamps) {
      if (this.dampers || !space) fwdSp = approach(fwdSp, tgtSp, (space ? 25 : 4.5) * Math.max(drive, 0.15) * dt);
      else fwdSp += this.throttle * 18 * drive * dt;
      if (this.brake) fwdSp = approach(fwdSp, 0, (space ? 80 : 20) * dt);
    }
    // autopilot steers the rudder: heading hold · toward the cursor · toward the locked target
    if (this.ap) {
      let want = null;
      if (this.ap === 1) want = this.hdgTarget;
      else if (this.ap === 2 && this.aim) want = Math.atan2(this.aim.point.x - this.pos.x, this.aim.point.z - this.pos.z);
      else if (this.ap === 3 && this.lockT && this.lockT.alive) want = Math.atan2(this.lockT.pos.x - this.pos.x, this.lockT.pos.z - this.pos.z);
      if (want !== null) this.rudder = clamp(wrapAngle(want - this.yaw) * 3 - this.yawRate * 4, -1, 1);
    }
    // vertical: anti-gravity can hover the ship when it has enough capacity
    let vy = this.vel.y;
    if (space) {
      const vt = liftCmd * 120 * Math.min(1, liftCap);
      if (this.dampers) vy = approach(vy, vt, 25 * dt); else vy += liftCmd * 12 * liftCap * dt;
    } else if (this.orbitBurn) {
      vy = approach(vy, 420, 22 * dt); fwdSp = approach(fwdSp, 60, 5 * dt); this.shake = Math.max(this.shake, 0.25);
      if (Math.random() < dt * 40) fx.spawn(this.toWorld(new THREE.Vector3(rand(-40, 40), -30, rand(-180, 180))), { tex: 'fire', add: true, color: 0xffb070, vel: new THREE.Vector3(rand(-10, 10), -80, rand(-10, 10)), life: 1.2, size: 20, size1: 60, drag: 0.5 });
      if (this.pos.y > ORBIT_ALT) { this.transfer(true); return; }
    } else if (!this.clamps) {
      if (liftCap >= 0.75) { const vt = liftCmd * 45 * Math.min(1, (liftCap - 0.75) * 4 + 0.3); vy = approach(vy, vt, 7 * dt); }
      else vy -= G * (1 - liftCap / 0.75) * dt * 0.6; // sinking: not enough lift
      vy *= Math.exp(-0.05 * dt);
    } else vy = approach(vy, 0, 5 * dt);
    if (!space && this.pos.y > ORBIT_ALT - 600 && !this.orbitBurn && vy > 0) { vy = Math.min(vy, (ORBIT_ALT - 300 - this.pos.y) * 0.2); if (g.time - (this._ceil || -9) > 4) { this._ceil = g.time; g.hud.message('Upper atmosphere — engage ORBIT BURN to break through'); } }
    // re-entry sequence (from space)
    if (this.reentry > 0) { this.reentry += dt / 5; this.shake = Math.max(this.shake, 0.4 * this.reentry); if (Math.random() < dt * 60) fx.spawn(this.toWorld(new THREE.Vector3(rand(-45, 45), rand(-30, 25), rand(160, 220))), { tex: 'fire', add: true, color: 0xff8040, vel: f.clone().multiplyScalar(-150).add(new THREE.Vector3(rand(-20, 20), rand(-20, 20), rand(-20, 20))), life: 0.8, size: 15, size1: 50 }); if (this.reentry >= 1) { this.transfer(false); return; } }
    // rudder → yaw rate (huge ship: slow)
    const yr = this.rudder * (space ? 0.22 : 0.12) * (0.25 + 0.75 * Math.min(1, Math.abs(fwdSp) / 40 + (space ? 1 : 0.3))) * Math.max(drive, this.clamps ? 0 : 0.2);
    this.yawRate = damp(this.yawRate, this.clamps || this.landed ? 0 : yr, 0.8, dt); this.yaw += this.yawRate * dt;
    const nf = this.fwd(); const side = this.vel.clone().sub(f.clone().multiplyScalar(this.vel.dot(f))); side.y = 0;
    side.multiplyScalar(space && !this.dampers ? 1 : Math.exp(-1.5 * dt)); // lateral slip damped in air
    if (this.strafe && !this.clamps && !this.landed) { const rgt = new THREE.Vector3(-nf.z, 0, nf.x); const cur = side.dot(rgt); side.addScaledVector(rgt, approach(cur, -this.strafe * (space ? 120 : 30) * drive, (space ? 30 : 8) * dt) - cur); }
    if (!this.clamps && !this.landed && !space && this.trimP) vy += this.trimP * Math.abs(fwdSp) * 0.25 * dt;
    if (this.gAnchor) { fwdSp *= Math.exp(-3 * dt); side.multiplyScalar(Math.exp(-3 * dt)); vy *= Math.exp(-3 * dt); }
    this.vel.copy(nf).multiplyScalar(fwdSp).add(side); this.vel.y = vy;
    this.pos.addScaledVector(this.vel, dt);
    // ground / sea contact
    if (!space) {
      const floor = this.floorAt(this.pos.x, this.pos.z);
      if (this.pos.y <= floor) {
        if (this.vel.y < -14 && !this.landed) { this.takeDamage((-this.vel.y - 14) * 120); this.shake = 1; fx.explosion(this.pos.clone().setY(floor - 25), 6); g.audio.thud(1); g.hud.message(this.overSea ? 'HARD SPLASHDOWN — hull damage' : 'HULL STRIKE — crash landing'); }
        else if (!this.landed && this.vel.y < -2) { g.audio.thud(0.7); g.hud.message(this.overSea ? 'Splashdown' : 'Touchdown — ' + (this.legT > 0.9 ? 'on landing legs' : 'BELLY LANDING')); if (this.overSea) fx.splash(this.pos.clone().setY(0), 8); }
        this.pos.y = floor; if (this.vel.y < 0) this.vel.y = 0; this.landed = liftCmd <= 0.05 || liftCap < 0.75;
        if (this.landed) { this.vel.x *= Math.exp(-2 * dt); this.vel.z *= Math.exp(-2 * dt); }
      } else if (this.pos.y > floor + 2) this.landed = false;
    } else {
      this.landed = false;
      for (const a of w.asteroids) { const d = this.pos.distanceTo(a.p); if (d < a.r + 110) { const n = this.pos.clone().sub(a.p).normalize(); this.pos.copy(a.p).addScaledVector(n, a.r + 110); const vn = this.vel.dot(n); if (vn < 0) { this.vel.addScaledVector(n, -vn * 1.4); if (vn < -20) { this.takeDamage(-vn * 20); fx.explosion(a.p.clone().addScaledVector(n, a.r), 4, { space: true }); } } } }
      if (w.planetPos && this.pos.distanceTo(w.planetPos) < w.planetR + 2500 && this.reentry === 0) { this.reentry = 0.001; g.hud.message('Atmospheric interface — re-entry!', 3); }
    }
    // attitude: bank into turns, pitch with climb
    this.roll = damp(this.roll, clamp(this.yawRate * fwdSp * 0.012 + this.strafe * 0.04, -0.14, 0.14), 1.2, dt);
    this.pitch = damp(this.pitch, this.landed ? 0 : clamp(-this.vel.y * 0.0012 - this.trimP * 0.08, -0.12, 0.12) + Math.sin(g.time * 0.4) * 0.003, 1.0, dt);
    this.syncRoot();
    this.systems(dt);
    // --- weapons
    this.weapons(dt, input);
    this.defence(dt);
    this.visuals(dt);
    // audio bed
    const sp = this.vel.length();
    g.audio.engine({ rumble: 0.1 + pf * 0.25 + liftCap * 0.12, rumbleF: 40 + drive * Math.abs(this.throttle) * 60 + genN * 6, tone: 0.04 + genN * 0.02, toneF: 55 + genN * 6, whine: 0.02 + running * 0.008, whineF: 400 + running * 120, wind: space ? 0 : clamp(sp / 150, 0, 1) * 0.25, windF: 300 + sp * 3 });
    if (this.klaxon > 0) { this.klaxon -= dt; g.audio.warn(this.klaxon % 1 > 0.5 ? 520 : 680, 0.5, g.time); }
    if (this.hornHeld && g.time - (this._horn || 0) > 0.32) { this._horn = g.time; g.audio.beep(62, 0.42, 0.35, 'sawtooth'); g.audio.beep(93, 0.42, 0.2, 'sawtooth'); }
  }

  weapons(dt, input) {
    const g = this.g, w = g.world, fx = g.fx, space = w.isSpace, pf = this.pf, m = input.mouse;
    const aim = this.aimFromCursor(space ? 9000 : 20000); this.aim = aim; const ap = aim.point;
    const grav = space ? 0 : G;
    const live = this.armed && pf > 0.2;
    const lmbHit = m.hit[0];
    // trigger assignment: 0 MAIN · 1 SECONDARY · 2 BROADSIDE · 3 LASER · 4 MISSILES
    let mainFire = input.hit('Space') || this.fireReq || (this.trigger === 0 && lmbHit) || (this.autoMain && live);
    // --- main battery
    const qInv = this.root.quaternion.clone().invert(); let ready = 0;
    for (const t of this.turrets) {
      t.cd -= dt; t.recoil = Math.max(0, t.recoil - dt * 2);
      const tp = t.base.getWorldPosition(_v); const dx = ap.x - tp.x, dz = ap.z - tp.z, Rr = Math.hypot(dx, dz), dy = ap.y - tp.y;
      let el = space ? Math.atan2(dy, Rr) : ballisticAngle(SHELL_V, Rr, dy, grav); t.oor = el === null; if (el === null) el = 45 * DEG;
      const yawW = Math.atan2(dx, dz);
      const D = _v2.set(Math.sin(yawW) * Math.cos(el), Math.sin(el), Math.cos(yawW) * Math.cos(el)).applyQuaternion(qInv);
      const rel = wrapAngle(Math.atan2(D.x, D.z) - t.rest), elev = Math.asin(clamp(D.y, -1, 1));
      const want = clamp(rel, -t.arc, t.arc); t.blocked = Math.abs(rel) > t.arc;
      const pw = this.mainBus && pf > 0.1 ? 1 : 0;
      t.off = approach(t.off, want, 16 * DEG * dt * pw); t.yawG.rotation.y = t.rest + t.off;
      t.elev = approach(t.elev, clamp(elev, -8 * DEG, 50 * DEG), 9 * DEG * dt * pw); t.pitchG.rotation.x = -t.elev;
      t.barrels.forEach((b) => { b.position.z = 13 - t.recoil * 3; });
      t.ready = live && this.groups[t.group] && this.turretOn[this.turrets.indexOf(t)] && t.cd <= 0 && !t.blocked && !t.oor && Math.abs(want - t.off) < 1.5 * DEG && Math.abs(clamp(elev, -8 * DEG, 50 * DEG) - t.elev) < 1.5 * DEG;
      if (t.ready) ready++;
    }
    this.mainReady = ready;
    if (mainFire && this.armedCheck()) {
      const rdy = this.turrets.filter((t) => t.ready);
      if (!rdy.length) { if (lmbHit || input.hit('Space') || this.fireReq) g.audio.beep(300, 0.08, 0.06, 'square'); }
      else if (this.fireMode === 0) rdy.forEach((t, i) => this.queue.push({ at: g.time + i * 0.05, fn: () => this.fireTurret(t, grav) }));
      else if (this.fireMode === 1) rdy.forEach((t, i) => this.queue.push({ at: g.time + i * 0.35, fn: () => this.fireTurret(t, grav) }));
      else this.fireTurret(rdy[0], grav);
      rdy.forEach((t) => { t.cd = 0.3; }); // reserved until it fires
    }
    this.fireReq = false;
    // --- secondaries
    const hostiles = this.radar ? g.targets.list.filter((t) => t.alive && t.hostile && t.pos.distanceTo(this.pos) < 4200 && (this.secPrio === 2 || (this.secPrio === 0) === !!t.air)) : [];
    for (let i = 0; i < this.secs.length; i++) {
      const s = this.secs[i]; s.cd -= dt; const wp = this.toWorld(s.p, _v);
      let tgtP = null;
      if (this.secOn && this.secSide[s.side > 0 ? 0 : 1] && pf > 0.2) {
        if (this.secMode === 1) tgtP = ap;
        else { let best = 1e9; for (const t of hostiles) { const d = t.pos.distanceTo(wp); if (d < best && d < 3800) { const loc = this.root.worldToLocal(_v2.copy(t.pos)); if (Math.sign(loc.x) === s.side || Math.abs(loc.x) < 20) { best = d; tgtP = t.pos.clone().addScaledVector(t.vel, d / 1100); } } } }
      }
      let wantYaw = s.rest, wantEl = 0;
      if (tgtP) { const loc = this.root.worldToLocal(_v2.copy(tgtP)).sub(s.p); wantYaw = Math.atan2(loc.x, loc.z); const rel = wrapAngle(wantYaw - s.rest); if (Math.abs(rel) > 1.75) { tgtP = null; wantYaw = s.rest; } else wantEl = clamp(Math.atan2(loc.y, Math.hypot(loc.x, loc.z)), -0.3, 1.3); }
      s.yaw = approach(s.yaw, wantYaw, 1.4 * dt); s.el = approach(s.el, wantEl, 1.0 * dt);
      const aligned = tgtP && Math.abs(wrapAngle(s.yaw - wantYaw)) < 0.05 && Math.abs(s.el - wantEl) < 0.05;
      const manualTrig = this.secMode === 1 && this.trigger === 1 && m.b[0];
      if (aligned && s.cd <= 0 && live && (this.secMode === 0 || manualTrig)) {
        s.cd = rand(1.1, 1.6) / this.pip('wpn'); const dir = new THREE.Vector3(Math.sin(s.yaw) * Math.cos(s.el), Math.sin(s.el), Math.cos(s.yaw) * Math.cos(s.el)).transformDirection(this.root.matrixWorld);
        for (const off of [-0.8, 0.8]) { const mp = this.toWorld(_v2.set(s.p.x + off * Math.cos(s.yaw), s.p.y + 1, s.p.z - off * Math.sin(s.yaw)).addScaledVector(new THREE.Vector3(Math.sin(s.yaw), 0, Math.cos(s.yaw)), 7), new THREE.Vector3());
          g.proj.fire({ pos: mp, vel: dir.clone().multiplyScalar(1100).add(this.vel), type: 'bullet', owner: 'player', damage: 22, splash: 5, grav: 0, life: tgtP.distanceTo(mp) / 1100 + 0.4, scale: 2.4 }); }
        if (Math.random() < 0.4) { fx.muzzle(wp, 2.5); g.audio.shot('autocannon', g.camera.position.distanceTo(wp), 0.25); }
      }
    }
    // --- broadsides (staggered volley perpendicular to the hull)
    if (this.trigger === 2 && lmbHit && live) { const loc = this.root.worldToLocal(_v2.copy(ap)); this.broadside(loc.x > 0 ? 1 : -1); }
    // --- laser lances
    this.laserFiring = this.laserArm && live && (this.laserHeld || (this.trigger === 3 && m.b[0])) && pf > 0.4;
    this.beams.forEach((b, i) => {
      b.visible = this.laserFiring; if (!this.laserFiring) return;
      const e = this.emitters[i].getWorldPosition(new THREE.Vector3()); const len = e.distanceTo(ap);
      b.position.copy(e); b.lookAt(ap); b.scale.set(1.2 + Math.random() * 0.6, 1.2 + Math.random() * 0.6, len);
    });
    if (this.laserFiring) { if (aim.target) aim.target.takeDamage(260 * dt * this.pip('wpn')); if (Math.random() < dt * 30) fx.sparks(ap, 6, 0xff6a50); if (Math.random() < dt * 8) fx.flash(ap, 60, 0.1, 0xff4030); if (g.time - (this._lz || 0) > 0.15) { this._lz = g.time; g.audio.shot('laser', 0, 0.35); } }
    // --- VLS missiles
    if (this.trigger === 4 && lmbHit) this.launchVLS();
    // --- spinal mass driver
    if (this.mdCharging) { if (!this.mdArm || pf < 0.3) this.mdCharging = false; else { this.mdCharge = Math.min(1, this.mdCharge + dt / 6 * pf * this.pip('sys')); if (this.mdCharge >= 1) { this.mdCharging = false; g.hud.message('MASS DRIVER CHARGED — fire when the bow is on target'); g.audio.beep(1500, 0.3, 0.1); } } }
    if (this.mdTrailT > 0) { this.mdTrailT -= dt; this.mdTrail.material.opacity = Math.max(0, this.mdTrailT) * 1.5; if (this.mdTrailT <= 0) this.mdTrail.visible = false; }
    // --- tractor beam
    if (this.tractor) {
      if (!this.tractorT || !this.tractorT.alive) { let best = null, bd = 1800; for (const t of g.targets.list) { if (!t.alive) continue; const d = t.pos.distanceTo(ap); const dd = t.pos.distanceTo(this.pos); if (d < 400 && dd < bd) { bd = dd; best = t; } } if (best) { this.tractorT = best; best.held = true; g.hud.message(`Tractor lock: ${best.name}`); } }
      const t = this.tractorT;
      if (t && t.alive) { const hold = this.toWorld(new THREE.Vector3(0, -70, 0)); t.pos.lerp(hold, 1 - Math.exp(-0.6 * dt)); t.vel.set(0, 0, 0); this.tractorBeam.visible = true; const bp = this.toWorld(new THREE.Vector3(0, -28, 0)); this.tractorBeam.position.copy(bp); this.tractorBeam.lookAt(t.pos); this.tractorBeam.scale.set(10, 10, Math.max(1, bp.distanceTo(t.pos))); }
      else this.tractorBeam.visible = false;
    } else { if (this.tractorT) { this.tractorT.held = false; this.tractorT = null; } this.tractorBeam.visible = false; }
    // --- EMP recharge & ring
    this.emp = Math.min(1, this.emp + dt / 20 * pf * this.pip('sys'));
    if (this.empT > 0) { this.empT -= dt; const k = 1 - this.empT / 1.4; this.empRing.visible = true; this.empRing.position.copy(this.pos); this.empRing.scale.setScalar(50 + k * 2600); this.empRing.material.opacity = (1 - k) * 0.5; if (this.empT <= 0) this.empRing.visible = false; }
    // --- fabricator reloads the VLS slowly
    if (this.fab && pf > 0.5) { this.vls = Math.min(128, this.vls + dt * 0.8); this.drones = Math.min(24, this.drones + dt * 0.15); this.bombs = Math.min(40, this.bombs + dt * 0.25); }
    // queued shots (ripples, volleys, staggered launches)
    for (let i = this.queue.length - 1; i >= 0; i--) if (g.time >= this.queue[i].at) { const q = this.queue[i]; this.queue.splice(i, 1); q.fn(); }
  }
  fireTurret(t, grav) {
    const g = this.g, fx = g.fx, a = AMMO[this.ammo];
    t.cd = 6.5 / Math.max(0.4, this.pf) / this.pip('wpn'); t.recoil = 1; this.shake = Math.max(this.shake, this.firstPerson ? 0.25 : 0.12);
    t.muzzles.forEach((mz, i) => this.queue.push({ at: g.time + i * 0.06, fn: () => {
      const mp = mz.getWorldPosition(new THREE.Vector3()); const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(mz.getWorldQuaternion(new THREE.Quaternion()));
      const sp = [0.0008, 0.003, 0.009][this.spread]; dir.x += rand(-sp, sp); dir.y += rand(-sp, sp); dir.z += rand(-sp, sp); dir.normalize();
      const life = this.fuse === 1 && this.aim ? Math.max(0.5, Math.hypot(this.aim.point.x - mp.x, this.aim.point.z - mp.z) / (SHELL_V * Math.max(0.2, Math.hypot(dir.x, dir.z)))) : 32;
      g.proj.fire({ pos: mp, vel: dir.multiplyScalar(SHELL_V).add(this.vel), type: 'shell', owner: 'player', damage: a.dmg, splash: a.splash * (this.fuse === 1 ? 1.6 : 1), grav, life, scale: this.ammo === 2 ? 4 : 3 });
      fx.muzzle(mp, 9); fx.flash(mp, 300, 0.12); for (let k = 0; k < 4; k++) fx.smoke(mp, dir.clone().multiplyScalar(30), 4, 12, 0x8a8682, 0.5);
      g.audio.shot('cannon', g.camera.position.distanceTo(mp) * 0.3, 0.9);
    } }));
  }
  broadside(side) {
    const g = this.g; if (!this.armedCheck()) return; if (g.time - (this._bs || -99) < 8) return g.hud.message('Broadside batteries reloading');
    this._bs = g.time; const grav = g.world.isSpace ? 0 : G; const el = this.bsElev * DEG;
    this.broad.filter((b) => b.side === side).forEach((b, i) => this.queue.push({ at: g.time + i * 0.045, fn: () => {
      const mp = this.toWorld(new THREE.Vector3(b.p.x + side * 9, b.p.y, b.p.z)); const dir = new THREE.Vector3(side * Math.cos(el), Math.sin(el), 0).transformDirection(this.root.matrixWorld);
      g.proj.fire({ pos: mp, vel: dir.multiplyScalar(760).add(this.vel), type: 'shell', owner: 'player', damage: 130, splash: 22, grav, life: 20, scale: 2.2 });
      g.fx.muzzle(mp, 6); g.fx.smoke(mp, dir.clone().multiplyScalar(0.05), 3, 10, 0x8a8682, 0.4); if (i % 3 === 0) g.audio.shot('cannon', g.camera.position.distanceTo(mp) * 0.5, 0.6);
    } }));
    g.hud.message(`BROADSIDE ${side > 0 ? 'PORT' : 'STARBOARD'} — 24 guns`, 2); this.shake = Math.max(this.shake, 0.3);
  }
  launchVLS() {
    const g = this.g; if (!this.vlsArm) return g.hud.message('VLS is SAFE — arm it on the MISSILES tab'); if (!this.armedCheck()) return;
    const n = Math.min([1, 4, 16, 32][this.salvo], Math.floor(this.vls)); if (n <= 0) return g.hud.message('VLS cells empty — run the FABRICATOR');
    const ap = this.aim ? this.aim.point : this.pos; const dir = this.aim ? this.aim.dir : this.fwd();
    const cands = (this.lockT && this.lockT.alive) ? [this.lockT] : g.targets.list.filter((t) => t.alive && t.pos.distanceTo(this.pos) < 9000).sort((a, b) => (a.pos.distanceTo(ap) - b.pos.distanceTo(ap)));
    for (let i = 0; i < n; i++) {
      const cell = this.vlsCells[(128 - Math.floor(this.vls) + i) % 128]; const tgt = cands.length ? cands[i % Math.min(cands.length, Math.max(1, Math.ceil(n / 2)))] : null;
      this.queue.push({ at: g.time + i * 0.09, fn: () => { const p = this.toWorld(cell); g.proj.fire({ pos: p, vel: new THREE.Vector3(0, 90, 0).applyQuaternion(this.root.quaternion).add(this.vel), type: 'missile', owner: 'player', damage: 240, splash: 20, life: 28, target: tgt, turn: 1.8, accel: 260, maxSpeed: 750, boost: 0.7, scale: 2.2 });
        g.fx.smoke(p, new THREE.Vector3(0, 20, 0), 6, 14, 0xd8d8d8, 0.7); g.fx.flash(p, 80, 0.1); g.audio.shot('missile', g.camera.position.distanceTo(p) * 0.3, 0.6); } });
    }
    this.vls -= n; g.hud.message(`VLS salvo: ${n} missile${n > 1 ? 's' : ''} away`, 2);
  }
  fireMassDriver() {
    const g = this.g; if (!this.mdArm) return g.hud.message('MASS DRIVER capacitors are SAFE'); if (this.mdCharge < 1) return g.hud.message(`Mass driver not charged (${Math.round(this.mdCharge * 100)}%) — press CHARGE`); if (!this.armedCheck()) return;
    this.mdCharge = 0; const mp = this.mdMuzzle.getWorldPosition(new THREE.Vector3()); const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion);
    g.proj.fire({ pos: mp, vel: dir.clone().multiplyScalar(4200).add(this.vel), type: 'shell', owner: 'player', damage: 4000, splash: 110, grav: 0, life: 3.5, scale: 8 });
    this.mdTrail.visible = true; this.mdTrail.position.copy(mp); this.mdTrail.lookAt(mp.clone().add(dir)); this.mdTrail.scale.set(3, 3, 9000); this.mdTrailT = 0.7;
    g.fx.flash(mp, 2000, 0.4, 0x9fd8ff); g.fx.explosion(mp.clone().addScaledVector(dir, 10), 3, { space: g.world.isSpace }); this.shake = 1; this.vel.addScaledVector(dir, -6);
    g.audio.explosion(0, 4); g.hud.message('MASS DRIVER FIRED', 2);
  }
  pulseEMP() {
    const g = this.g; if (this.emp < 1) return g.hud.message(`EMP capacitor ${Math.round(this.emp * 100)}%`); if (!this.armedCheck()) return;
    this.emp = 0; this.empT = 1.4; let n = 0;
    for (const t of g.targets.list) if (t.alive && t.pos.distanceTo(this.pos) < 2700) { t.stun = 10; n++; if (t.air) t.vel.set(0, -20, 0); }
    g.audio.beep(90, 1.2, 0.3, 'sawtooth'); g.audio.beep(180, 0.8, 0.12, 'square'); g.hud.message(`EMP PULSE — ${n} contacts disabled for 10 s`, 3);
  }
  launchDrones() {
    const g = this.g; if (this.hangarT < 0.95) return g.hud.message('Open the HANGAR DOORS first'); if (this.drones < 1) return g.hud.message('Drone bay empty'); if (!this.armedCheck()) return;
    const n = Math.min(6, Math.floor(this.drones)); const ts = (this.lockT && this.lockT.alive) ? [this.lockT] : g.targets.list.filter((t) => t.alive && t.hostile).sort((a, b) => a.pos.distanceTo(this.pos) - b.pos.distanceTo(this.pos));
    for (let i = 0; i < n; i++) { const side = i % 2 ? 1 : -1; this.queue.push({ at: g.time + i * 0.4, fn: () => { const p = this.toWorld(new THREE.Vector3(side * 50, 2, -70 + rand(-15, 15))); const v = new THREE.Vector3(side * 40, 10, 0).applyQuaternion(this.root.quaternion).add(this.vel);
      g.proj.fire({ pos: p, vel: v, type: 'missile', owner: 'player', damage: 120, splash: 14, life: 45, target: ts[i % Math.max(1, ts.length)] || null, turn: 1.1, accel: 60, maxSpeed: 200, boost: 1.2, scale: 2.8 }); g.audio.shot('rocket', 0, 0.4); } }); }
    this.drones -= n; g.hud.message(`${n} strike drones launched`, 2);
  }
  dropBombs() {
    const g = this.g; if (this.bayT < 0.95) return g.hud.message('Open the BOMB BAY first'); if (this.bombs < 1) return g.hud.message('Bomb bay empty'); if (!this.armedCheck()) return;
    const n = Math.min(8, Math.floor(this.bombs));
    for (let i = 0; i < n; i++) this.queue.push({ at: g.time + i * 0.18, fn: () => { const p = this.toWorld(new THREE.Vector3(rand(-6, 6), -30, -20 + rand(-20, 20))); g.proj.fire({ pos: p, vel: this.vel.clone().add(new THREE.Vector3(rand(-2, 2), -8, rand(-2, 2))), type: 'shell', owner: 'player', damage: 500, splash: 75, grav: g.world.isSpace ? 0 : G, life: 60, scale: 5 }); } });
    this.bombs -= n; g.hud.message(`Graviton bombs away (${n})`, 2);
  }
  dropFlares() {
    const g = this.g; if (this.flares < 1) return; this.flares -= 6;
    for (let i = 0; i < 40; i++) { const s = i % 2 ? 1 : -1; const p = this.toWorld(new THREE.Vector3(s * 45, rand(-10, 20), rand(-150, 150))); g.fx.spawn(p, { tex: 'fire', add: true, color: 0xffe0a0, vel: new THREE.Vector3(s * rand(20, 60), rand(-10, 30), rand(-20, 20)).applyQuaternion(this.root.quaternion).add(this.vel), life: rand(2, 4), size: 6, size1: 2, grav: g.world.isSpace ? 0 : 9.8, drag: 0.3 }); }
    g.fx.flash(this.pos, 400, 0.3, 0xffe0a0); g.audio.beep(1800, 0.3, 0.05); g.hud.message('Countermeasures deployed');
  }
  damageControl() { const g = this.g; if (this.dcCD > 0) return g.hud.message(`Damage control teams busy (${Math.ceil(this.dcCD)} s)`); this.dcCD = 25; this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.15); g.hud.message('Damage control: hull breaches patched (+15%)'); }

  defence(dt) {
    const g = this.g, space = g.world.isSpace; this.dcCD = Math.max(0, this.dcCD - dt);
    // CIWS: up to three closest air contacts, four nearest mounts each
    const ciwsOn = this.ciwsAuto && this.radar && this.armed && this.pf > 0.15;
    const near = ciwsOn ? g.targets.list.filter((t) => t.alive && t.hostile && t.pos.distanceTo(this.pos) < 1600).sort((a, b) => (b.air - a.air) || a.pos.distanceTo(this.pos) - b.pos.distanceTo(this.pos)).slice(0, 3) : [];
    for (const c of this.ciws) c.tgt = null;
    for (const t of near) {
      const ranked = this.ciws.map((c, i) => [i, this.toWorld(c.p, _v).distanceTo(t.pos)]).sort((a, b) => a[1] - b[1]).slice(0, 4);
      for (const [i] of ranked) this.ciws[i].tgt = t;
    }
    for (const c of this.ciws) {
      c.cd -= dt; if (!c.tgt) continue; const t = c.tgt; const wp = this.toWorld(c.p, new THREE.Vector3()); const d = wp.distanceTo(t.pos);
      const lead = t.pos.clone().addScaledVector(t.vel, d / 1300); const loc = this.root.worldToLocal(lead.clone()).sub(c.p);
      c.yaw = Math.atan2(loc.x, loc.z); c.el = Math.atan2(loc.y, Math.hypot(loc.x, loc.z));
      if (c.cd <= 0) { c.cd = 0.09; const dir = lead.sub(wp).normalize(); dir.x += rand(-0.01, 0.01); dir.y += rand(-0.01, 0.01); dir.normalize(); g.proj.fire({ pos: wp.addScaledVector(dir, 3.5), vel: dir.multiplyScalar(1300).add(this.vel), type: 'bullet', owner: 'player', damage: 6, life: d / 1300 + 0.2, scale: 1.4 }); if (Math.random() < 0.15) g.audio.shot('gun', g.camera.position.distanceTo(wp), 0.12); }
    }
    // shields
    if (this.shields && this.pf > 0.2) this.shield = Math.min(100, this.shield + dt * 3 * this.pip('shd'));
    this.shieldMesh.material.opacity = damp(this.shieldMesh.material.opacity, this.shields && this.pf > 0.2 ? (space ? 0.018 : 0.035) + (this.reentry > 0 ? 0.25 : 0) : 0, 3, dt);
    if (this.reentry > 0) this.shieldMesh.material.color.setRGB(2.4, 0.9, 0.4); else this.shieldMesh.material.color.setRGB(0.4, 0.9, 1.6);
    // cloak fades the hull
    this.cloakT = approach(this.cloakT, this.cloak && this.pf > 0.3 ? 1 : 0, dt / 2);
    if (this.cloakT !== this._cloakApplied) { this._cloakApplied = this.cloakT; const op = 1 - this.cloakT * 0.85; for (const mm of this.hullMats) { mm.transparent = op < 0.999; mm.opacity = op; mm.depthWrite = op > 0.5; mm.needsUpdate = true; } }
    // hull fires when badly damaged
    if (this.hp < this.maxHp * 0.5 && Math.random() < dt * (1 - this.hp / this.maxHp) * 20) g.fx.smoke(this.toWorld(new THREE.Vector3(rand(-35, 35), 22, rand(-190, 190))), new THREE.Vector3(0, space ? 2 : 8, 0), 6, 20, 0x2a2624, 0.7);
  }
  takeDamage(d, from) { if (this.shields && this.shield > 0 && this.pf > 0.2) { const a = Math.min(this.shield * 40, d * 0.8 * Math.min(1.2, this.pip('shd'))); this.shield -= a / 40; d -= a; this.shieldMesh.material.opacity = 0.3; } if (d > 0) super.takeDamage(d, from); }

  visuals(dt) {
    const g = this.g, pf = this.pf, t = g.time;
    const engN = this.engines.filter(Boolean).length;
    this.flames.forEach((f, i) => { const on = this.engines[i] && pf > 0; const k = on ? clamp(Math.abs(this.throttle) * pf, 0, 1) + (this.orbitBurn ? 1 : 0) : 0; f.fl.material.opacity = k * (0.5 + Math.random() * 0.15); f.fl.scale.set(1, 1, 0.3 + k * 1.2); f.core.material.emissiveIntensity = on ? 1.2 + k * 3 : 0; });
    this.gravRings.forEach((r, i) => { const on = this.gens[i] && pf > 0; r.ring.material.emissiveIntensity = on ? 1.5 + Math.sin(t * 6 + i) * 0.5 : 0; r.glowDisc.material.opacity = on ? 0.35 + Math.max(0, this.lift) * 0.4 + (this.orbitBurn ? 0.5 : 0) : 0; r.ring.rotation.z += dt * (on ? 2 : 0); });
    this.coils.forEach((c, i) => { c.material.emissiveIntensity = this.mdCharge * 4 * (0.6 + 0.4 * Math.sin(t * 20 - i)); });
    this.emitters.forEach((e) => { e.material.emissiveIntensity = this.laserFiring ? 8 : this.laserArm ? 1.2 : 0.2; });
    this.radars.forEach((r, i) => { r.rotation.y += dt * (this.mainBus ? 1.5 + i : 0); });
    this.legParts.forEach((l) => { l.position.y = -18 + (1 - this.legT) * 20; l.visible = this.legT > 0.02; });
    this.hangarDoors.forEach((d) => { d.position.y = 2 + this.hangarT * 13; });
    this.bayDoors.forEach((d, i) => { d.rotation.z = (i ? -1 : 1) * this.bayT * 1.3; });
    if (this.spotMode === 1 && this.aim) this.spots.forEach((s) => { s.l.target.position.copy(this.root.worldToLocal(this.aim.point.clone())); s.cone.position.copy(s.l.position); s.cone.lookAt(this.toWorld(s.l.target.position)); s.cone.rotateX(-Math.PI / 2); });
    this.spots.forEach((s) => { s.l.intensity = this.lights ? 9e5 : 0; s.cone.material.opacity = this.lights ? (g.world.isSpace ? 0.03 : 0.05) : 0; });
    const blink = Math.floor(t * 1.2) % 2 === 0; this.navL.forEach((n, i) => { n.visible = this.nav && (i < 2 || blink); });
    this.updateInstances(dt);
  }
  updateInstances() {
    this.secs.forEach((s, i) => {
      _q.setFromAxisAngle(_v.set(0, 1, 0), s.yaw); _m.compose(_v2.copy(s.p).setY(s.p.y + 0.7), _q, _s); this.secHead.setMatrixAt(i, _m);
      _q.setFromEuler(_e.set(-s.el, s.yaw, 0, 'YXZ')); _m.compose(_v2.copy(s.p).setY(s.p.y + 1.7), _q, _s); this.secBarrel.setMatrixAt(i, _m);
    });
    this.ciws.forEach((c, i) => { _q.setFromEuler(_e.set(-c.el, c.yaw, 0, 'YXZ')); _m.compose(c.p, _q, _s); this.ciwsGun.setMatrixAt(i, _m); });
    const el = this.bsElev * DEG;
    this.broad.forEach((b, i) => { _q.setFromEuler(_e.set(0, b.side > 0 ? 0 : Math.PI, b.side > 0 ? el : el, 'YXZ')); _m.compose(b.p, _q, _s); this.broadMesh.setMatrixAt(i, _m); });
    for (const m of [this.secHead, this.secBarrel, this.ciwsGun, this.broadMesh]) m.instanceMatrix.needsUpdate = true;
  }

  // ================================================================== extra systems
  systems(dt) {
    const g = this.g, fx = g.fx, space = g.world.isSpace;
    // hyperjump (orbit only): charge, then a 3 km fold forward
    if (this.jumpCharging) {
      if (!space || this.pf < 0.5) { this.jumpCharging = false; this.jumpCharge = 0; }
      else { this.jumpCharge = Math.min(1, this.jumpCharge + dt / 5 * this.pip('sys')); this.shake = Math.max(this.shake, this.jumpCharge * 0.2); if (Math.random() < dt * 30) fx.spawn(this.toWorld(new THREE.Vector3(rand(-60, 60), rand(-40, 60), rand(-220, 220))), { tex: 'soft', add: true, color: 0x80c0ff, vel: new THREE.Vector3(), life: 0.4, size: 8, size1: 1 });
        if (this.jumpCharge >= 1) { this.jumpCharging = false; this.jumpCharge = 0; const from = this.pos.clone(); this.pos.addScaledVector(this.fwd(), 3000); g.fx.flash(from, 3000, 0.5, 0x9fd0ff); g.fade = 0.9; this.camInit = false; g.audio.explosion(0, 2); g.hud.message('HYPERJUMP — 3 km fold complete', 3); } }
    }
    // repair drones knit the hull back together
    if (this.repair && this.pf > 0.3) this.hp = Math.min(this.maxHp, this.hp + dt * 40 * this.pip('sys'));
    if (this.ecm && Math.random() < dt * 2) g.audio.beep(rand(2000, 4000), 0.02, 0.01, 'square');
    // self-destruct countdown
    if (this.sd > 0) {
      const before = Math.ceil(this.sd); this.sd -= dt; this.klaxon = 1;
      if (Math.ceil(this.sd) !== before) { g.hud.message(`SELF-DESTRUCT IN ${Math.max(0, Math.ceil(this.sd))}`, 1); g.audio.beep(1200, 0.15, 0.15, 'square'); }
      if (this.sd <= 0) { this.sd = 0; for (let i = 0; i < 24; i++) this.queue.push({ at: g.time + i * 0.12, fn: () => fx.explosion(this.toWorld(new THREE.Vector3(rand(-40, 40), rand(-20, 30), rand(-200, 200))), 6, { space }) });
        for (const t of g.targets.list) if (t.alive && t.pos.distanceTo(this.pos) < 900) t.takeDamage(8000); g.fx.flash(this.pos, 6000, 1, 0xffd0a0); this.destroy('SCUTTLED — SELF-DESTRUCT'); }
    }
    // orbital lance: target ring, then a beam from orbit
    this.orbCD = Math.max(0, this.orbCD - dt); this.amCD = Math.max(0, this.amCD - dt);
    if (this.lanceT !== undefined && this.lanceT !== null) {
      this.lanceT -= dt; const P = this.lanceP; const k = Math.max(0, this.lanceT);
      this.lanceMark.visible = true; this.lanceMark.position.copy(P).add(new THREE.Vector3(0, 2, 0)); this.lanceMark.scale.setScalar(140 * (0.3 + k / 3)); this.lanceMark.rotation.y += dt * 3;
      if (this.lanceT <= 0 && !this.lanceFired) { this.lanceFired = true; for (const t of g.targets.list) if (t.alive && t.pos.distanceTo(P) < 180 + t.radius) t.takeDamage(5000); for (let i = 0; i < 8; i++) fx.explosion(P.clone().add(new THREE.Vector3(rand(-80, 80), rand(0, 40), rand(-80, 80))), 5, { space }); fx.flash(P, 5000, 0.6, 0xb0c8ff); g.audio.explosion(g.camera.position.distanceTo(P) * 0.3, 5); this.shake = 0.6; }
      if (this.lanceT <= 0) { const a = Math.max(0, 1 + this.lanceT / 1.5); this.lance.visible = true; this.lance.position.copy(P); this.lance.scale.set(60 * a + 10, space ? 9000 : 9000, 60 * a + 10); if (space) { this.lance.position.y -= 4500; } this.lance.material.opacity = a; }
      if (this.lanceT < -1.5) { this.lanceT = null; this.lance.visible = false; this.lanceMark.visible = false; }
    }
    // antimatter torpedo: watch the round, detonate with a huge blast
    const am = this.amRound;
    if (am) { if (g.proj.list.includes(am)) this.amPos = am.mesh.position.clone(); else { this.amRound = null; const P = this.amPos || this.pos;
      for (const t of g.targets.list) if (t.alive && t.pos.distanceTo(P) < 650) t.takeDamage(12000 * (1 - t.pos.distanceTo(P) / 800));
      fx.flash(P, 20000, 1.2, 0xffffff); for (let i = 0; i < 30; i++) this.queue.push({ at: g.time + i * 0.05, fn: () => fx.explosion(P.clone().add(new THREE.Vector3(rand(-300, 300), rand(-120, 200), rand(-300, 300))), 7, { space }) });
      g.fade = 0.8; g.audio.explosion(0, 8); this.shake = 1; g.hud.message('ANTIMATTER DETONATION', 4); } }
    // camera filters for vision modes
    const cv = document.getElementById('view'); const f = ['', 'grayscale(1) sepia(1) hue-rotate(70deg) saturate(4) brightness(1.4) contrast(1.2)', 'grayscale(1) contrast(2.2) brightness(1.1) sepia(1) hue-rotate(-25deg) saturate(5)'][this.vision];
    if (cv && cv.style.filter !== f) cv.style.filter = f;
    // alert-state deck strips
    const sc = [[0.4, 1.6, 2.4], [2.4, 1.6, 0.2], [3, 0.2, 0.1]][this.alert]; const pulse = this.alert === 2 ? 0.55 + 0.45 * Math.sin(g.time * 6) : 1;
    this.stripMat.color.setRGB(sc[0] * pulse, sc[1] * pulse, sc[2] * pulse); this.stripMat.visible = this.strips && this.mainBus;
    if (this.lockT && !this.lockT.alive) this.lockT = null;
  }
  lockCursor() {
    const g = this.g; if (!this.radar) return g.hud.message('Radar is OFF — no lock');
    let t = this.aim && this.aim.target; if (!t && this.aim) { let bd = 600; for (const c of g.targets.list) { if (!c.alive) continue; const d = c.pos.distanceTo(this.aim.point); if (d < bd) { bd = d; t = c; } } }
    this.lockT = t || null; g.hud.message(t ? `TARGET LOCKED: ${t.name}` : 'No contact under the cursor'); if (t) g.audio.beep(1600, 0.12, 0.08);
  }
  chargeJump() { const g = this.g; if (!g.world.isSpace) return g.hud.message('Hyperjump only works in orbit — the atmosphere would tear the fold'); if (this.jumpCharging) return; this.jumpCharging = true; g.hud.message('Fold drive charging…'); }
  orbitalLance() {
    const g = this.g; if (!this.armedCheck()) return; if (this.orbCD > 0) return g.hud.message(`Orbital lance recharging (${Math.ceil(this.orbCD)} s)`); if (!this.aim) return;
    this.orbCD = 40; this.lanceP = this.aim.point.clone(); this.lanceT = 3; this.lanceFired = false; g.hud.message('ORBITAL LANCE — impact in 3 s, mark on target', 3); g.audio.beep(400, 0.8, 0.12, 'sawtooth');
  }
  antimatter() {
    const g = this.g; if (!this.amKeys[0] || !this.amKeys[1]) return g.hud.message('Antimatter release needs BOTH launch keys turned'); if (!this.armedCheck()) return;
    if (this.amCD > 0) return g.hud.message(`Containment cycling (${Math.ceil(this.amCD)} s)`);
    this.amCD = 60; this.amKeys = [false, false];
    const p = this.toWorld(new THREE.Vector3(0, 26, 200)); const tgt = this.lockT && this.lockT.alive ? this.lockT : this.aim && this.aim.target;
    const dir = (this.aim ? this.aim.point.clone().sub(p) : this.fwd()).normalize();
    this.amRound = g.proj.fire({ pos: p, vel: dir.multiplyScalar(120).add(this.vel), type: 'missile', owner: 'player', damage: 2000, splash: 60, life: 40, target: tgt || null, turn: 0.9, accel: 120, maxSpeed: 500, boost: 0.8, scale: 7 });
    g.hud.message('ANTIMATTER TORPEDO AWAY — keys reset', 3); g.audio.shot('missile', 0, 1);
  }
  selfDestruct() { const g = this.g; if (!this.sdArm) return g.hud.message('Arm SELF-DESTRUCT (guarded) first'); if (this.sd > 0) return; this.sd = 10; g.hud.message('SELF-DESTRUCT SEQUENCE INITIATED', 3); }
  setLivery(i) { this.livery = i; const c = [0x5d646b, 0x23262b, 0xd8dad8, 0x6e2a24, 0x4b5a3e][i]; this.hullMats[0].color.setHex(c); }

  // ================================================================== panel
  panelSpec() {
    const sw = (label, get, set, o = {}) => ({ t: 'switch', label, get, set, ...o });
    const btn = (label, cap, act, o = {}) => ({ t: 'button', label, cap, act, ...o });
    const sel = (label, options, get, set, o = {}) => ({ t: 'select', vertical: true, label, options, get, set, ...o });
    const gauge = (label, get, o = {}) => ({ t: 'gauge', label, get, ...o });
    const pct = (v) => Math.round(v * 100) + '%';
    const space = () => this.g.world.isSpace;
    const rBtn = (i) => btn('Reactor ' + (i + 1), 'START', () => this.startReactor(i), { lamp: () => (this.reactors[i].st ? 'amber' : this.reactors[i].rpm >= 1 ? 'on' : '') });
    const gen = (i) => sw('Grav gen ' + (i + 1), () => this.gens[i], (v) => { this.gens[i] = v; }, { warn: () => this.gens[i] && this.pf < 0.5 });
    const eng = (i) => sw('Drive ' + (i + 1), () => this.engines[i], (v) => { this.engines[i] = v; });
    const grp = (i, n) => sw(n, () => this.groups[i], (v) => { this.groups[i] = v; });
    const tur = (i) => sw(['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'P1', 'S1', 'P2', 'S2', 'P3', 'S3'][i], () => this.turretOn[i], (v) => { this.turretOn[i] = v; }, { on: 'LIVE', off: 'SAFE', warn: () => this.turretOn[i] && this.turrets[i].blocked });
    const hdg = () => Math.round((((-this.yaw / DEG + 180) % 360) + 360) % 360);
    return [
      // ---------------- HELM
      { tab: 'HELM', title: 'Flight', items: [
        { t: 'lever', label: 'Throttle', min: -0.3, max: 1, detents: [0], get: () => this.throttle, set: (v) => { this.throttle = v; }, fmt: (v) => pct(v) },
        { t: 'lever', label: 'Lift', min: -1, max: 1, detents: [0], get: () => this.lift, set: (v) => { this.lift = v; if (this.altHold) this.altTarget = this.pos.y + v * 300; }, fmt: (v) => (v > 0.02 ? 'UP ' : v < -0.02 ? 'DN ' : '') + Math.round(Math.abs(v) * 100) + '%' },
        { t: 'lever', label: 'Pitch trim', min: -1, max: 1, detents: [0], get: () => this.trimP, set: (v) => { this.trimP = v; }, fmt: (v) => (v > 0.02 ? 'NOSE UP ' : v < -0.02 ? 'NOSE DN ' : '') + Math.round(Math.abs(v) * 100) },
        { t: 'hslider', label: 'Rudder', min: -1, max: 1, detents: [0], get: () => this.rudder, set: (v) => { this.rudder = v; this.ap = 0; }, fmt: (v) => (v > 0.02 ? 'PORT ' : v < -0.02 ? 'STBD ' : '') + Math.round(Math.abs(v) * 100) + '%' },
        { t: 'hslider', label: 'Lateral thrusters', min: -1, max: 1, detents: [0], get: () => this.strafe, set: (v) => { this.strafe = v; }, fmt: (v) => (v > 0.02 ? 'PORT ' : v < -0.02 ? 'STBD ' : '') + Math.round(Math.abs(v) * 100) + '%' },
        btn('Helm', 'ALL STOP', () => { this.throttle = 0; this.rudder = 0; this.lift = 0; this.strafe = 0; this.trimP = 0; this.ap = 0; }),
      ] },
      { tab: 'HELM', title: 'Flight assist', items: [
        sw('Altitude hold', () => this.altHold, (v) => { this.altHold = v; this.altTarget = this.pos.y; }),
        sw('Inertial dampers', () => this.dampers, (v) => { this.dampers = v; }),
        sel('Autopilot', ['OFF', 'HDG HOLD', 'CURSOR', 'LOCKED TGT'], () => this.ap, (i) => { this.ap = i; this.hdgTarget = this.yaw; if (i === 3 && !this.lockT) this.g.hud.message('No target locked — press L or LOCK on the NAV tab'); }),
        sel('Speed limit', ['25%', '50%', 'FULL'], () => this.limiter, (i) => { this.limiter = i; }),
        btn('Overdrive', 'OVERDRIVE', (d) => { this.overdrive = d; }, { hold: true, lamp: () => (this.overdrive ? 'red' : '') }),
        btn('Brakes', 'REVERSE THRUST', (d) => { this.brake = d; }, { hold: true, lamp: () => (this.brake ? 'amber' : '') }),
        gauge('Heading', () => hdg() / 360, { fmt: () => String(hdg()).padStart(3, '0') + '°' }),
      ] },
      { tab: 'HELM', title: 'Ground & orbit', items: [
        sw('Docking clamps', () => this.clamps, (v) => { this.clamps = v; }, { on: 'LOCKED', off: 'FREE', warn: () => this.clamps && this.lift > 0.1 }),
        sw('Landing legs', () => this.legs, (v) => { this.legs = v; }, { on: 'DOWN', off: 'UP' }),
        btn('Orbit', 'ORBIT BURN', () => this.orbit(), { lamp: () => (this.orbitBurn ? 'red' : space() ? '' : this.pos.y > 1500 ? 'amber' : '') }),
        btn('Return', 'RE-ENTRY', () => this.reenter(), { lamp: () => (this.reentry > 0 ? 'red' : space() ? 'amber' : '') }),
        gauge('Altitude', () => clamp(this.pos.y / ORBIT_ALT, 0, 1), { fmt: () => (space() ? 'ORBIT' : Math.round(this.pos.y) + ' m') }),
        gauge('Speed', () => this.vel.length() / (space() ? 650 : 150), { fmt: () => Math.round(this.vel.length()) + ' m/s' }),
      ] },
      // ---------------- NAV & SENSORS
      { tab: 'NAV', title: 'Fold drive', items: [
        btn('Hyperjump', 'CHARGE FOLD', () => this.chargeJump(), { lamp: () => (this.jumpCharging ? 'amber' : space() ? 'on' : '') }),
        gauge('Fold charge', () => this.jumpCharge),
        sw('Gravity anchor', () => this.gAnchor, (v) => { this.gAnchor = v; }, { on: 'SET', off: 'FREE' }),
      ] },
      { tab: 'NAV', title: 'Sensors', items: [
        sw('Radar', () => this.radar, (v) => { this.radar = v; if (!v) this.lockT = null; }, { warn: () => !this.radar }),
        sel('Radar range', ['3 km', '7 km', '12 km'], () => this.radarRange, (i) => { this.radarRange = i; }),
        sw('IFF', () => this.iff, (v) => { this.iff = v; }),
        btn('Target', 'LOCK CURSOR', () => this.lockCursor(), { lamp: () => (this.lockT ? 'red' : '') }),
        btn('Target', 'UNLOCK', () => { this.lockT = null; if (this.ap === 3) this.ap = 0; }),
        sel('Vision', ['NORMAL', 'NIGHT', 'THERMAL'], () => this.vision, (i) => { this.vision = i; }),
      ] },
      { tab: 'NAV', title: 'External cameras', items: [
        sel('Camera', ['ORBIT', 'BELLY', 'TOWER', 'FLY-BY', 'PADLOCK'], () => this.camMode, (i) => { this.camMode = i; this.camInit = false; }),
        { t: 'hslider', label: 'Zoom (FOV)', min: 20, max: 85, step: 1, get: () => this.camFov, set: (v) => { this.camFov = v; }, fmt: (v) => v.toFixed(0) + '°' },
        { t: 'hslider', label: 'Camera distance', min: 240, max: 2600, step: 10, get: () => this.camDist, set: (v) => { this.camDist = v; }, fmt: (v) => v.toFixed(0) + ' m' },
      ] },
      // ---------------- POWER
      { tab: 'POWER', title: 'Electrical & coolant', items: [
        sw('Main bus', () => this.mainBus, (v) => { this.mainBus = v; }),
        sw('Coolant pump A', () => this.pumps[0], (v) => { this.pumps[0] = v; }), sw('Coolant pump B', () => this.pumps[1], (v) => { this.pumps[1] = v; }),
        sw('Aux generator', () => this.aux, (v) => { this.aux = v; }),
        btn('Emergency', 'COOLANT DUMP', () => { if (this.coolCD > 0) return this.g.hud.message(`Coolant tanks refilling (${Math.ceil(this.coolCD)} s)`); this.coolCD = 45; this.coreHeat = Math.max(0, this.coreHeat - 60); for (let i = 0; i < 30; i++) this.g.fx.smoke(this.toWorld(new THREE.Vector3(rand(-12, 12), 60, -26)), new THREE.Vector3(rand(-5, 5), 30, rand(-5, 5)), 8, 6, 0xffffff, 0.6); this.g.hud.message('Coolant vented — core heat dropping'); }, { lamp: () => (this.coolCD > 0 ? 'amber' : this.coreHeat > 70 ? 'red' : '') }),
        gauge('Core heat', () => this.coreHeat / 100, { hot: (v) => v > 0.8 }),
        btn('Quick', 'AUTO START', () => this.autoStart()),
      ] },
      { tab: 'POWER', title: 'Fusion reactors', items: [rBtn(0), rBtn(1), rBtn(2), rBtn(3),
        { t: 'lever', label: 'Reactor output', min: 0.6, max: 1.25, detents: [1], get: () => this.reactorOut, set: (v) => { this.reactorOut = v; }, fmt: (v) => pct(v) },
        gauge('Supply', () => this.sup || 0, { fmt: () => pct(this.sup || 0) }), gauge('Demand', () => this.dem || 0, { fmt: () => pct(this.dem || 0), hot: () => (this.dem || 0) > (this.sup || 0) })] },
      { tab: 'POWER', title: 'Power distribution', items: [
        { t: 'pips', label: 'Allocation (1–4)', cols: [{ key: 'wpn', label: 'WPN' }, { key: 'shd', label: 'SHD' }, { key: 'eng', label: 'ENG' }, { key: 'sys', label: 'SYS' }], get: () => this.pips, set: (k, v) => { this.pips[k] = v; } },
        btn('Preset', 'BALANCE', () => { this.pips = { wpn: 2, shd: 2, eng: 2, sys: 2 }; }), btn('Preset', 'ATTACK', () => { this.pips = { wpn: 4, shd: 2, eng: 1, sys: 1 }; }), btn('Preset', 'DEFEND', () => { this.pips = { wpn: 1, shd: 4, eng: 2, sys: 1 }; }), btn('Preset', 'RUN', () => { this.pips = { wpn: 1, shd: 2, eng: 4, sys: 1 }; }),
      ] },
      { tab: 'POWER', title: 'Anti-gravity', items: [gen(0), gen(1), gen(2), gen(3), gauge('Lift capacity', () => (this.liftCap || 0) / 1.15, { fmt: () => pct(this.liftCap || 0), hot: () => (this.liftCap || 0) < 0.75 })] },
      { tab: 'POWER', title: 'Main drives', items: [eng(0), eng(1), eng(2), eng(3), eng(4), eng(5), eng(6), eng(7)] },
      // ---------------- MAIN BATTERY
      { tab: 'MAIN', title: 'Fire control', items: [
        sw('Master arm', () => this.armed, (v) => { this.armed = v; }, { on: 'ARMED', off: 'SAFE', guard: true }),
        sel('LMB trigger', ['MAIN', 'SEC', 'BROAD', 'LASER', 'VLS'], () => this.trigger, (i) => { this.trigger = i; }),
        sel('Fire mode', ['SALVO', 'RIPPLE', 'SINGLE'], () => this.fireMode, (i) => { this.fireMode = i; }),
        sel('Shell', AMMO.map((a) => a.n), () => this.ammo, (i) => { this.ammo = i; }),
        sel('Fuze', ['IMPACT', 'AIRBURST'], () => this.fuse, (i) => { this.fuse = i; }),
        sel('Dispersion', ['TIGHT', 'NORMAL', 'WIDE'], () => this.spread, (i) => { this.spread = i; }),
        sw('Auto fire', () => this.autoMain, (v) => { this.autoMain = v; }, { warn: () => this.autoMain }),
      ] },
      { tab: 'MAIN', title: 'Groups', items: [grp(0, 'A (fwd)'), grp(1, 'B (aft)'), grp(2, 'P (port)'), grp(3, 'S (stbd)'),
        btn('Main battery', 'FIRE', () => { this.fireReq = true; }, { lamp: () => (this.mainReady ? 'on' : 'amber') }),
        gauge('Turrets ready', () => (this.mainReady || 0) / 12, { fmt: () => (this.mainReady || 0) + ' / 12' })] },
      { tab: 'MAIN', title: 'Turret breakers — 12 × triple 460 mm', items: Array.from({ length: 12 }, (_, i) => tur(i)) },
      // ---------------- SECONDARY
      { tab: 'SECONDARY', title: 'Secondary battery — 48 × twin 127 mm', items: [
        sw('Secondaries', () => this.secOn, (v) => { this.secOn = v; }),
        sel('Mode', ['AUTO', 'CURSOR'], () => this.secMode, (i) => { this.secMode = i; }),
        sel('Priority', ['AIR', 'SURFACE', 'ALL'], () => this.secPrio, (i) => { this.secPrio = i; }),
        sw('Port mounts', () => this.secSide[0], (v) => { this.secSide[0] = v; }), sw('Stbd mounts', () => this.secSide[1], (v) => { this.secSide[1] = v; }),
      ] },
      { tab: 'SECONDARY', title: 'Point defence — 80 CIWS', items: [sw('CIWS', () => this.ciwsAuto, (v) => { this.ciwsAuto = v; }, { on: 'AUTO', off: 'HOLD' })] },
      { tab: 'SECONDARY', title: 'Broadside — 2 × 24 guns', items: [
        { t: 'lever', label: 'Elevation', min: -5, max: 30, step: 1, get: () => this.bsElev, set: (v) => { this.bsElev = v; }, fmt: (v) => v.toFixed(0) + '°' },
        btn('Port', 'FIRE PORT', () => this.broadside(1)), btn('Starboard', 'FIRE STBD', () => this.broadside(-1)),
      ] },
      // ---------------- MISSILES
      { tab: 'MISSILES', title: 'Vertical launch — 128 cells', items: [
        sw('VLS', () => this.vlsArm, (v) => { this.vlsArm = v; }, { on: 'ARMED', off: 'SAFE', guard: true }),
        sel('Salvo', ['1', '4', '16', '32'], () => this.salvo, (i) => { this.salvo = i; }),
        btn('Missiles', 'LAUNCH', () => this.launchVLS(), { lamp: () => (this.vlsArm && this.vls >= 1 ? 'red' : '') }),
        gauge('Cells', () => this.vls / 128, { fmt: () => Math.floor(this.vls) + ' / 128', hot: (v) => v < 0.1 }),
        sw('Fabricator', () => this.fab, (v) => { this.fab = v; }, { on: 'RUN', off: 'IDLE' }),
      ] },
      { tab: 'MISSILES', title: 'Drone hangar', items: [sw('Hangar doors', () => this.hangar, (v) => { this.hangar = v; }, { on: 'OPEN', off: 'SHUT' }), btn('Drones', 'LAUNCH 6', () => this.launchDrones(), { lamp: () => (this.hangarT > 0.95 ? 'on' : '') }), gauge('Drones', () => this.drones / 24, { fmt: () => Math.floor(this.drones) + ' / 24' })] },
      { tab: 'MISSILES', title: 'Bomb bay', items: [sw('Bay doors', () => this.bombBay, (v) => { this.bombBay = v; }, { on: 'OPEN', off: 'SHUT' }), btn('Bombs', 'RELEASE', () => this.dropBombs(), { lamp: () => (this.bayT > 0.95 ? 'red' : '') }), gauge('Bombs', () => this.bombs / 40, { fmt: () => Math.floor(this.bombs) + ' / 40' })] },
      // ---------------- SPECIAL
      { tab: 'SPECIAL', title: 'Spinal mass driver', items: [
        sw('Capacitors', () => this.mdArm, (v) => { this.mdArm = v; if (!v) { this.mdCharging = false; this.mdCharge = 0; } }, { on: 'ARMED', off: 'SAFE', guard: true }),
        btn('Charge', 'CHARGE', () => { if (!this.mdArm) return this.g.hud.message('Arm the capacitors first'); this.mdCharging = true; }, { lamp: () => (this.mdCharging ? 'amber' : this.mdCharge >= 1 ? 'on' : '') }),
        btn('Fire', 'FIRE', () => this.fireMassDriver(), { lamp: () => (this.mdCharge >= 1 ? 'red' : '') }),
        gauge('Charge', () => this.mdCharge),
      ] },
      { tab: 'SPECIAL', title: 'Laser lances', items: [sw('Lances', () => this.laserArm, (v) => { this.laserArm = v; }, { on: 'ARMED', off: 'SAFE' }), btn('Beam', 'FIRE (HOLD)', (d) => { this.laserHeld = d; }, { hold: true, lamp: () => (this.laserFiring ? 'red' : '') })] },
      { tab: 'SPECIAL', title: 'Orbital lance', items: [btn('Strike', 'MARK CURSOR', () => this.orbitalLance(), { lamp: () => (this.orbCD > 0 ? 'amber' : 'red') }), gauge('Recharge', () => 1 - this.orbCD / 40)] },
      { tab: 'SPECIAL', title: 'Antimatter torpedo', items: [
        sw('Launch key A', () => this.amKeys[0], (v) => { this.amKeys[0] = v; }, { on: 'TURNED', off: 'SAFE', guard: true }),
        sw('Launch key B', () => this.amKeys[1], (v) => { this.amKeys[1] = v; }, { on: 'TURNED', off: 'SAFE', guard: true }),
        btn('Release', 'LAUNCH', () => this.antimatter(), { lamp: () => (this.amKeys[0] && this.amKeys[1] && this.amCD <= 0 ? 'red' : this.amCD > 0 ? 'amber' : '') }),
      ] },
      { tab: 'SPECIAL', title: 'Gadgets', items: [
        btn('EMP', 'PULSE', () => this.pulseEMP(), { lamp: () => (this.emp >= 1 ? 'on' : 'amber') }), gauge('EMP charge', () => this.emp),
        sw('Tractor beam', () => this.tractor, (v) => { this.tractor = v; }, { on: 'ON', off: 'OFF' }),
        sw('Cloak', () => this.cloak, (v) => { this.cloak = v; }, { on: 'ACTIVE', off: 'OFF' }),
      ] },
      // ---------------- DEFENCE
      { tab: 'DEFENCE', title: 'Shields', items: [
        sw('Shields', () => this.shields, (v) => { this.shields = v; }, { on: 'UP', off: 'DOWN' }), gauge('Shield', () => this.shield / 100, { hot: (v) => v < 0.25 }),
        sel('Focus', ['FORWARD', 'BALANCED', 'AFT'], () => this.shieldFocus, (i) => { this.shieldFocus = i; this.shieldMesh.position.z = (1 - i) * 40; }),
      ] },
      { tab: 'DEFENCE', title: 'Electronic warfare', items: [sw('ECM jammer', () => this.ecm, (v) => { this.ecm = v; }), btn('Flares', 'DEPLOY', () => this.dropFlares())] },
      { tab: 'DEFENCE', title: 'Damage control', items: [
        btn('Crew', 'DAMAGE CTRL', () => this.damageControl(), { lamp: () => (this.dcCD > 0 ? 'amber' : '') }),
        sw('Repair drones', () => this.repair, (v) => { this.repair = v; }, { on: 'ACTIVE', off: 'DOCKED' }),
        gauge('Hull', () => this.hp / this.maxHp, { hot: (v) => v < 0.3 }),
      ] },
      // ---------------- SHIP
      { tab: 'SHIP', title: 'Alert & crew', items: [
        sel('Alert', ['GREEN', 'YELLOW', 'RED'], () => this.alert, (i) => { this.alert = i; if (i === 2) this.battleStations(); else this.klaxon = 0; }),
        btn('Alarm', 'BATTLE STATIONS', () => { this.alert = 2; this.battleStations(); }, { lamp: () => (this.klaxon > 0 ? 'red' : '') }),
        btn('PA', 'ALL HANDS', () => { this.g.hud.message('“All hands, this is the captain. Stand by for action.”', 4); this.g.audio.beep(880, 0.2, 0.08); this.g.audio.beep(660, 0.3, 0.08); }),
        btn('Horn', 'HORN', (d) => { this.hornHeld = d; }, { hold: true }),
      ] },
      { tab: 'SHIP', title: 'Lighting', items: [
        sw('Searchlights', () => this.lights, (v) => { this.lights = v; }), sel('Light aim', ['FORWARD', 'CURSOR'], () => this.spotMode, (i) => { this.spotMode = i; }),
        sw('Nav lights', () => this.nav, (v) => { this.nav = v; }), sw('Deck strips', () => this.strips, (v) => { this.strips = v; }),
      ] },
      { tab: 'SHIP', title: 'Livery', items: [sel('Hull paint', ['GREY', 'BLACK', 'WHITE', 'RED', 'OLIVE'], () => this.livery, (i) => this.setLivery(i))] },
      { tab: 'SHIP', title: 'Self-destruct', items: [
        sw('Arm', () => this.sdArm, (v) => { this.sdArm = v; if (!v) this.sd = 0; }, { on: 'ARMED', off: 'SAFE', guard: true }),
        btn('Sequence', 'INITIATE', () => this.selfDestruct(), { lamp: () => (this.sd > 0 ? 'red' : '') }),
        btn('Sequence', 'ABORT', () => { if (this.sd > 0) { this.sd = 0; this.klaxon = 0; this.g.hud.message('Self-destruct aborted'); } }),
      ] },
    ];
  }

  // ================================================================== camera & HUD
  updateCamera(cam, dt) {
    cam.fov = damp(cam.fov, this.firstPerson ? this.fov : this.camFov, 6, dt); cam.updateProjectionMatrix();
    this.camYaw += this.yawRate * dt; // the orbit follows the ship's turn
    if (this.firstPerson) { this.cockpitCam(cam, this.anchor, dt); return; }
    const m = this.camMode;
    if (m === 0) { const c = this.pos.clone(); c.y += 40; this.orbitCam(cam, dt, c, this.camYaw, -this.camPitch, this.camDist, 6); }
    else if (m === 1) { cam.position.copy(this.toWorld(new THREE.Vector3(0, -46, 120))); cam.lookAt(this.toWorld(new THREE.Vector3(0, -60, 900))); this.applyShake(cam, dt); } // belly
    else if (m === 2) { cam.position.copy(this.toWorld(new THREE.Vector3(0, 140, -260))); cam.lookAt(this.toWorld(new THREE.Vector3(0, 20, 300))); this.applyShake(cam, dt); } // mast-top tower
    else if (m === 3) { // fly-by: a fixed point ahead of the ship, reset when it passes
      if (!this.flyP || this.flyP.distanceTo(this.pos) > 1500 || !this.camInit) { this.camInit = true; const f = this.fwd(); this.flyP = this.pos.clone().addScaledVector(f, 700 + this.vel.length() * 4).add(new THREE.Vector3(f.z * 260, 60, -f.x * 260)); this.clampCam(this.flyP); }
      cam.position.copy(this.flyP); cam.lookAt(this.pos); }
    else { const t = this.lockT && this.lockT.alive ? this.lockT.pos : this.aim ? this.aim.point : this.pos.clone().add(this.fwd()); const d = t.clone().sub(this.pos).setY(0).normalize(); // padlock: behind the ship, framing the target
      const c = this.pos.clone().addScaledVector(d, -this.camDist * 0.9).add(new THREE.Vector3(0, this.camDist * 0.35, 0)); this.clampCam(c); cam.position.lerp(c, 1 - Math.exp(-4 * dt)); cam.lookAt(t); }
  }
  clampCam(p) { const w = this.g.world; if (w.isSpace) return; const s = w.surfaceAt(p.x, p.z) + 4; if (p.y < s) p.y = s; }
  drawHUD(h, W, H) {
    const c = h.ctx, col = this.hudColor, g = this.g; c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 1.5;
    if (this.radar) h.targets(col, [3000, 7000, 12000][this.radarRange], this.lockT || this.tractorT);
    // cursor fire-control reticle
    const kx = (g.input.mx + 1) / 2 * innerWidth, ky = (g.input.my + 1) / 2 * innerHeight;
    if (ky < H) {
      c.beginPath(); c.arc(kx, ky, 18, 0, 7); c.stroke(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.beginPath(); c.moveTo(kx + a * 24, ky + b * 24); c.lineTo(kx + a * 40, ky + b * 40); c.stroke(); }
      if (this.aim) { h.font(13, 700); const R = this.aim.dist; h.text(`RNG ${(R / 1000).toFixed(2)} km`, kx + 46, ky - 6, 'left', col); h.text(['MAIN', 'SECONDARY', 'BROADSIDE', 'LASER', 'VLS'][this.trigger] + (this.trigger === 0 ? ` ${this.mainReady || 0}/12` : ''), kx + 46, ky + 10, 'left', col);
        if (this.aim.target && this.radar) { h.text(this.iff ? this.aim.target.name.toUpperCase() : 'UNKNOWN CONTACT', kx + 46, ky + 26, 'left', '#ff7a50'); } }
    }
    // turret readiness strip
    const bx = W / 2 - 12 * 9; this.turrets.forEach((t, i) => { c.fillStyle = t.ready ? '#7dff9a' : t.blocked ? '#555' : t.cd > 0.3 ? '#ffb020' : '#c0c0c0'; c.fillRect(bx + i * 18, 20, 14, 8); }); const hdg = ((-this.yaw / DEG + 180) % 360 + 360) % 360; h.font(11, 600); h.text(`MAIN BATTERY · HDG ${String(Math.round(hdg) % 360).padStart(3, '0')}°`, W / 2, 44, 'center', col);
    const space = g.world.isSpace;
    h.panel(14, H - 370, [['ALTITUDE', space ? 'ORBIT' : Math.round(this.pos.y) + ' m'], ['SPEED', Math.round(this.vel.length()) + ' m/s'], ['THR / LIFT', `${Math.round(this.throttle * 100)}% / ${Math.round(this.lift * 100)}%${this.altHold ? ' HOLD' : ''}`], ['POWER', `${Math.round((this.sup || 0) * 100)}% / ${Math.round((this.dem || 0) * 100)}%`, (this.dem || 0) > (this.sup || 0)], ['REACTORS', this.reactors.map((r) => (r.rpm >= 1 ? '■' : r.st ? '▣' : '□')).join(' ')], ['CORE HEAT', Math.round(this.coreHeat) + '%', this.coreHeat > 80],
      ['LIFT CAP', Math.round((this.liftCap || 0) * 100) + '%', (this.liftCap || 0) < 0.75 && !this.landed], ['SHIELD', this.shields ? Math.round(this.shield) + '%' : 'DOWN'], ['HULL', Math.round(this.hp / this.maxHp * 100) + '%', this.hp < this.maxHp * 0.3],
      ['VLS', Math.floor(this.vls) + ' / 128'], ['MASS DRIVER', this.mdCharge >= 1 ? 'READY' : Math.round(this.mdCharge * 100) + '%'], ['EMP', this.emp >= 1 ? 'READY' : Math.round(this.emp * 100) + '%'], ['MODE', ['ORBIT CAM', 'BELLY CAM', 'TOWER CAM', 'FLY-BY', 'PADLOCK'][this.camMode] + (this.vision ? ' · ' + ['', 'NIGHT', 'THERMAL'][this.vision] : '')], ['LOCK', this.lockT ? (this.iff ? this.lockT.name : 'CONTACT') + ' ' + (this.lockT.pos.distanceTo(this.pos) / 1000).toFixed(1) + ' km' : '—'],
      ['STATUS', this.sd > 0 ? 'SELF-DESTRUCT ' + Math.ceil(this.sd) : this.jumpCharging ? 'FOLD ' + Math.round(this.jumpCharge * 100) + '%' : this.clamps ? 'CLAMPED' : this.landed ? 'LANDED' : this.orbitBurn ? 'ORBIT BURN' : this.reentry > 0 ? 'RE-ENTRY' : 'FLYING', this.orbitBurn || this.reentry > 0 || this.sd > 0]], col);
    h.minimap(W - 100, H - 100, 170, Math.PI + this.yaw, col, 9000);
    if (this.orbitBurn || this.reentry > 0) { h.font(20, 700); const t = this.orbitBurn ? `ORBIT BURN — ${Math.round(this.pos.y)} / ${ORBIT_ALT} m` : `RE-ENTRY ${Math.round(this.reentry * 100)}%`; h.text(t, W / 2, H / 2 - 120, 'center', '#ff9a50'); }
    if ((this.liftCap || 0) < 0.75 && !this.landed && !g.world.isSpace) { h.font(16, 700); h.text('INSUFFICIENT LIFT — SINKING', W / 2, H / 2 - 96, 'center', '#ff5a3c'); }
  }
}

// small geometry merge for the twin barrels
function mergeGeo(list) {
  const pos = [], nor = [], idx = []; let off = 0;
  for (const gg of list) { const g = gg.index ? gg : gg; const p = g.attributes.position.array, n = g.attributes.normal.array; pos.push(...p); nor.push(...n); for (const i of g.index.array) idx.push(i + off); off += p.length / 3; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setIndex(idx); return out;
}
