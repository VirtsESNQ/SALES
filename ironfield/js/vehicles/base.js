import * as THREE from 'three';
import { clamp, damp } from '../util.js';

export const UP = new THREE.Vector3(0, 1, 0);
const _v = new THREE.Vector3(), _q = new THREE.Quaternion();

export class Vehicle {
  constructor(g) {
    this.g = g; this.root = new THREE.Group(); this.vel = new THREE.Vector3();
    this.maxHp = this.hp = 100; this.alive = true; this.radius = 5; this.firstPerson = false;
    this.hideInFirst = []; this.showInFirst = [];
    this.lookYaw = 0; this.lookPitch = 0; this.lookIdle = 0; // free-look offsets
    this.camPos = new THREE.Vector3(); this.camInit = false; this.fov = 65; this.shake = 0;
    this.hudColor = '#9dffb0'; this.help = [];
  }
  get pos() { return this.root.position; }
  setFirstPerson(fp) {
    this.firstPerson = fp;
    for (const o of this.hideInFirst) o.visible = !fp;
    for (const o of this.showInFirst) o.visible = fp;
    this.camInit = false;
  }
  takeDamage(d, from) {
    if (!this.alive) return;
    this.hp -= d * (this.armor ?? 1); this.g.hud.damage(from); this.shake = Math.max(this.shake, Math.min(1, d / 20));
    this.g.audio.beep(220, 0.06, 0.08, 'square');
    if (this.hp <= 0) this.destroy();
  }
  destroy(text) {
    if (!this.alive) return; this.alive = false; this.hp = 0; this.deathText = text || 'DESTROYED';
    this.g.fx.explosion(this.pos.clone(), 3, { space: this.g.world.isSpace });
    this.g.audio.explosion(0, 3);
    this.root.traverse((o) => { if (o.isMesh && o.material && o.material.color && !o.userData.darkened) { o.material = o.material.clone(); o.material.color.multiplyScalar(0.25); o.userData.darkened = true; } });
  }
  // cursor offset from screen centre as a joystick (deadzone + gentle curve). Up on screen = +y here.
  stick(input, dead = 0.05) {
    if (this.g.cockpit && this.g.cockpit.active) return this.g.cockpit.yokeStick();
    const f = (v) => { const a = Math.abs(v); if (a < dead) return 0; const t = Math.min(1, (a - dead) / (0.85 - dead)); return Math.sign(v) * (t * 0.35 + t * t * 0.65); };
    if (!input.inView && !input.mouse.b[0] && !input.mouse.b[2]) return { x: 0, y: 0 };
    return { x: f(input.mx), y: f(-input.my) };
  }
  // cursor near the screen edges turns the view (used for mech and ship gun directors)
  edge(input) {
    const f = (v) => { const a = Math.abs(v); return a < 0.45 ? 0 : Math.sign(v) * ((a - 0.45) / 0.55) ** 1.5; };
    return input.inView ? { x: f(input.mx), y: f(input.my) } : { x: 0, y: 0 };
  }
  // ray through the mouse cursor
  aimFromCursor(max = 4000) {
    const g = this.g, cam = g.camera;
    if (g.cockpit && g.cockpit.active && g.cockpit.uiOver && this._aim) return this._aim; // cursor is on the panel: keep the last aim
 const v = new THREE.Vector3(g.input.mx, -g.input.my, 0.5).unproject(cam).sub(cam.position).normalize();
    const r = g.raycast(cam.position, v, max, this); r.dir = v; this._aim = r; return r;
  }
  armedCheck() { if (!this.armed) { if (this.g.time - (this._armMsg || -9) > 2) { this._armMsg = this.g.time; this.g.hud.message('MASTER ARM is SAFE — arm it on the panel'); } return false; } return true; }
  // generic free look from mouse (for vehicles flown with the keyboard)
  freeLook(dt, input, limitYaw = 2.6, limitPitch = 1.3, recenter = true) {
    const m = input.mouse, s = 0.0024;
    if (this.g.cockpit && this.g.cockpit.active) return; // the cockpit owns the head (right-drag look)
    if (input.down('AltLeft') || input.mouse.b[1]) { this.lookYaw = -input.mx * limitYaw; this.lookPitch = -input.my * limitPitch; this.lookIdle = 0; return; }
    if (false) { this.lookYaw = clamp(this.lookYaw - m.dx * s, -limitYaw, limitYaw); this.lookPitch = clamp(this.lookPitch - m.dy * s, -limitPitch, limitPitch); this.lookIdle = 0; }
    else this.lookIdle += dt;
    if (recenter && this.lookIdle > 1.5 && !input.down('AltLeft')) { this.lookYaw = damp(this.lookYaw, 0, 3, dt); this.lookPitch = damp(this.lookPitch, 0, 3, dt); }
  }
  // cockpit camera fixed to an anchor (with free look)
  cockpitCam(cam, anchor, dt) {
    anchor.getWorldPosition(cam.position); anchor.getWorldQuaternion(_q);
    cam.quaternion.copy(_q);
    cam.rotateY(Math.PI + this.lookYaw); cam.rotateX(this.lookPitch); // anchor faces +Z, camera looks down -Z
    this.applyShake(cam, dt);
  }
  // chase camera, orientation-following, with orbit offsets
  chaseCam(cam, dt, quat, dist, height, stiff = 6, lookAhead = 30) {
    const fwd = _v.set(0, 0, 1).applyQuaternion(quat);
    const yaw = Math.atan2(fwd.x, fwd.z) + this.lookYaw;
    const pitch = clamp(Math.asin(clamp(fwd.y, -1, 1)) * 0.6 + this.lookPitch - 0.12, -1.3, 1.3);
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const desired = this.pos.clone().addScaledVector(dir, -dist); desired.y += height;
    if (!this.camInit) { this.camPos.copy(desired); this.camInit = true; }
    this.camPos.lerp(desired, 1 - Math.exp(-stiff * dt));
    this.clampCam(this.camPos);
    cam.position.copy(this.camPos);
    cam.lookAt(this.pos.clone().addScaledVector(dir, lookAhead).add(new THREE.Vector3(0, height * 0.4, 0)));
    this.applyShake(cam, dt);
  }
  // orbit camera around a point using absolute yaw/pitch (mechs, ships)
  orbitCam(cam, dt, center, yaw, pitch, dist, stiff = 12) {
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const desired = center.clone().addScaledVector(dir, -dist);
    if (!this.camInit) { this.camPos.copy(desired); this.camInit = true; }
    this.camPos.lerp(desired, 1 - Math.exp(-stiff * dt)); this.clampCam(this.camPos);
    cam.position.copy(this.camPos); cam.lookAt(center.clone().addScaledVector(dir, 200));
    this.applyShake(cam, dt);
  }
  clampCam(p) { const w = this.g.world; if (w.isSpace) return; const s = w.surfaceAt(p.x, p.z) + 1.5; if (p.y < s) p.y = s; }
  applyShake(cam, dt) {
    if (this.shake > 0.001) { const s = this.shake * 0.04; cam.rotateX((Math.random() - 0.5) * s); cam.rotateY((Math.random() - 0.5) * s); this.shake *= Math.exp(-5 * dt); }
  }
  // aim ray from the camera centre: returns {point, target}
  aimFromCamera(max = 4000) { const cam = this.g.camera; const dir = new THREE.Vector3(); cam.getWorldDirection(dir); return this.g.raycast(cam.position, dir, max, this); }
  // pick target closest to a direction within a cone
  findLock(origin, dir, cone, range, filter) {
    let best = null, bestA = cone;
    for (const t of this.g.targets.list) {
      if (!t.alive || (filter && !filter(t))) continue;
      const to = t.pos.clone().sub(origin); const d = to.length(); if (d > range || d < 30) continue;
      const a = to.normalize().angleTo(dir); if (a < bestA) { bestA = a; best = t; }
    }
    return best;
  }
  inResupply() {
    const w = this.g.world; const r = w.resupply; if (!r || w.isSpace) return false;
    return (this.pos.x - r.x) ** 2 + (this.pos.z - r.z) ** 2 < r.r * r.r && this.vel.length() < 2;
  }
  update() {}
  updateCamera() {}
  drawHUD() {}
  dispose() { this.root.parent && this.root.parent.remove(this.root); }
}
