import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { EarthWorld, SpaceWorld } from './world.js';
import { FX, Projectiles } from './fx.js';
import { Targets } from './targets.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { HUD } from './hud.js';
import { Panel } from './panel.js';
import { Cockpit } from './cockpit.js';
import { raySphere } from './util.js';
import { Mech } from './vehicles/mech.js';
import { Ship } from './vehicles/ship.js';
import { Jet } from './vehicles/jet.js';
import { Heli } from './vehicles/heli.js';
import { Spaceship } from './vehicles/spaceship.js';
import { Battleship } from './vehicles/battleship.js';

const KINDS = { mech: Mech, ship: Ship, jet: Jet, heli: Heli, space: Spaceship, battleship: Battleship };

class Game {
  constructor() {
    const canvas = document.getElementById('view');
    this.quality = 'high';
    try { this.quality = localStorage.getItem('ironfield.quality') || 'high'; } catch (e) { /* storage unavailable */ }
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, this.quality === 'high' ? 1.5 : 1));
    renderer.setSize(innerWidth, innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.5;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = renderer;
    this.camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.3, 60000);
    this.camera.rotation.order = 'YXZ';
    this.input = new Input(canvas); this.audio = new Audio(); this.fx = new FX(); this.proj = new Projectiles(this); this.targets = new Targets(this);
    this.hud = new HUD(this, document.getElementById('hud'));
    this.panel = new Panel(this, document.getElementById('panel'));
    this.cockpit = new Cockpit(this);
    this.state = 'loading'; this.score = 0; this.time = 0; this.fpsAvg = 1 / 60; this.player = null; this.hadLock = false;
    addEventListener('resize', () => this.resize());

  }
  async init(progress) {
    progress('Generating terrain, forests and ocean…', 0.15); await frame();
    this.earth = new EarthWorld(this.renderer);
    progress('Compiling shaders…', 0.8); await frame();
    this.setWorld(this.earth);
    this.setupComposer();
    this.renderer.compile(this.earth.scene, this.camera);
    progress('Ready', 1); await frame();
    this.setState('menu');
    this.last = performance.now();
    this.renderer.setAnimationLoop(() => this.loop());
  }
  setupComposer() {
    const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: this.quality === 'high' ? 4 : 2 });
    this.composer = new EffectComposer(this.renderer, rt);
    this.renderPass = new RenderPass(this.world.scene, this.camera);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.32, 0.55, 0.92);
    // the 3D cockpit is drawn over the world with its own near plane and lighting
    this.ckPass = new RenderPass(this.cockpit.scene, this.cockpit.cam); this.ckPass.clear = false; this.ckPass.clearDepth = true; this.ckPass.enabled = false;
    this.composer.addPass(this.renderPass); this.composer.addPass(this.ckPass); this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
    this.bloom.enabled = this.quality === 'high';
  }
  setWorld(w) {
    this.world = w;
    this.fx.attach(w.scene); this.proj.attach(w.scene); this.targets.attach(w.scene, w);
    if (this.renderPass) this.renderPass.scene = w.scene;
    this.renderer.toneMappingExposure = w.isSpace ? 1.0 : 0.5;
    this.camera.far = w.isSpace ? 80000 : 60000; this.camera.updateProjectionMatrix();
  }
  resize() {
    this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
    this.renderer.setSize(innerWidth, innerHeight); if (this.composer) this.composer.setSize(innerWidth, innerHeight);
  }
  setQuality(q) {
    this.quality = q; try { localStorage.setItem('ironfield.quality', q); } catch (e) { /* ignore */ }
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, q === 'high' ? 1.5 : 1)); this.resize();
    if (this.bloom) this.bloom.enabled = q === 'high';
    for (const w of [this.earth, this.space]) if (w) { const s = q === 'high' ? (w.isSpace ? 2048 : 4096) : 1024; w.sun.shadow.mapSize.set(s, s); if (w.sun.shadow.map) { w.sun.shadow.map.dispose(); w.sun.shadow.map = null; } }
  }
  start(kind) {
    this.audio.init();
    const needSpace = kind === 'space';
    if (needSpace && !this.space) this.space = new SpaceWorld(this.renderer);
    const w = needSpace ? this.space : this.earth;
    if (this.player) this.player.dispose();
    this.kind = kind;
    if (this.world !== w) this.setWorld(w); else { this.proj.clear(); this.fx.clear(); this.targets.attach(w.scene, w); }
    const v = new KINDS[kind](this); this.player = v; w.scene.add(v.root); v.spawn();
    v.setFirstPerson(v.defaultView === 'third' ? false : (this.firstPerson ?? true));
    this.panel.build(v); this.cockpit.build(v);
    this.camera.fov = v.fov; this.camera.updateProjectionMatrix();
    this.hud.msgs.length = 0; this.hud.message(v.name, 3);
    this.setState('play');
  }
  // move the current vehicle between Earth and orbit (the flying battleship)
  transfer(toSpace) {
    const v = this.player; const w = toSpace ? (this.space || (this.space = new SpaceWorld(this.renderer))) : this.earth;
    if (this.world === w) return;
    this.world.scene.remove(v.root); this.setWorld(w); w.scene.add(v.root);
    this.fade = 1;
  }
  respawn() { if (this.kind) this.start(this.kind); }
  setState(s) {
    this.state = s;
    document.body.dataset.state = s;
    if (s !== 'play' && this.audio.ctx) this.audio.engine({});
    const resume = document.getElementById('resume'); if (resume) resume.hidden = !this.player;
  }
  // ray against targets, terrain/sea or asteroids
  raycast(o, d, max, self) {
    let best = max, target = null;
    for (const t of this.targets.list) { if (!t.alive) continue; const tt = raySphere(o, d, t.pos, t.radius); if (tt >= 0 && tt < best) { best = tt; target = t; } }
    const w = this.world;
    if (!w.isSpace) {
      let t = 2, prev = 0;
      while (t < best) {
        const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
        if (y < w.surfaceAt(x, z)) { let a = prev, b = t; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (o.y + d.y * m < w.surfaceAt(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; } if (b < best) { best = b; target = null; } break; }
        if (y > 1400 && d.y > 0) break;
        prev = t; t += Math.max(3, t * 0.012);
      }
    } else {
      for (const a of w.asteroids) { const tt = raySphere(o, d, a.p, a.r); if (tt >= 0 && tt < best) { best = tt; target = null; } }
    }
    return { point: o.clone().addScaledVector(d, best), dist: best, target };
  }
  loop() {
    const now = performance.now(); let dt = (now - this.last) / 1000; this.last = now; dt = Math.min(dt, 0.05);
    this.fpsAvg += (dt - this.fpsAvg) * 0.05;
    const inp = this.input;
    if (this.state === 'play') {
      this.time += dt;
      if (inp.hit('Tab') || inp.hit('KeyM')) { this.setState('menu'); document.exitPointerLock?.(); }
      if (inp.hit('KeyV')) { this.firstPerson = !this.player.firstPerson; this.player.setFirstPerson(this.firstPerson); if (this.firstPerson && this.cockpit.built === this.player) this.cockpit.build(this.player); }
      if (inp.hit('KeyH')) this.hud.showHelp = !this.hud.showHelp;
      if (inp.hit('Backquote')) this.panel.toggle();
      if (inp.hit('Enter')) this.respawn();
      if (inp.hit('KeyP')) this.setState('pause');
      const P = this.player;
      const ck = this.cockpit; ck.pre(dt, inp);
      P.update(dt, inp);
      ck.post(inp);
      this.targets.update(dt); this.proj.update(dt);
      P.updateCamera(this.camera, dt);
      ck.sync(dt);
      this.panel.el.classList.toggle('fp', ck.active);
      this.panel.update();
      this.world.update(dt, this.camera.position, P.pos);
    } else {
      this.time += dt * 0.5;
      if (this.state === 'menu' && !this.player) this.menuCamera();
      else if (this.player) this.player.updateCamera(this.camera, 0);
      this.world.update(this.state === 'menu' ? dt : 0, this.camera.position, this.player ? this.player.pos : this.camera.position);
      if (this.state === 'menu' && !this.player) this.targets.update(dt);
    }
    this.fx.update(this.state === 'play' ? dt : 0);
    this.ckPass.enabled = this.cockpit.active || (this.state === 'pause' && this.player && this.player.firstPerson && this.cockpit.built === this.player);
    this.composer.render();
    this.hud.draw(dt);
    inp.endFrame();
  }
  menuCamera() {
    const t = this.time * 0.03; const r = 900;
    this.camera.position.set(520 + Math.cos(t) * r, 240 + Math.sin(t * 0.7) * 40, Math.sin(t) * r);
    this.camera.lookAt(520, 40, 0);
  }
}

const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

// ---------------------------------------------------------------- page wiring
const game = new Game();
window.__game = game;
const bar = document.getElementById('loadbar'), status = document.getElementById('loadtext');
const progress = (t, f) => { status.textContent = t; bar.style.width = Math.round(f * 100) + '%'; };
game.init(progress).catch((e) => { status.textContent = 'Could not start WebGL: ' + e.message; console.error(e); });

for (const b of document.querySelectorAll('[data-kind]')) b.addEventListener('click', () => { game.input.lock(); game.start(b.dataset.kind); });
document.getElementById('resume').addEventListener('click', () => { game.input.lock(); game.audio.init(); game.setState('play'); });
document.getElementById('pauseResume').addEventListener('click', () => { game.input.lock(); game.audio.init(); game.setState('play'); });
document.getElementById('pauseMenu').addEventListener('click', () => game.setState('menu'));
const qBtns = document.querySelectorAll('[data-quality]');
const syncQ = () => qBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.quality === game.quality)));
qBtns.forEach((b) => b.addEventListener('click', () => { game.setQuality(b.dataset.quality); syncQ(); })); syncQ();
document.getElementById('view').addEventListener('click', () => { if (game.state === 'play' && !document.pointerLockElement) game.input.lock(); });
addEventListener('keydown', (e) => { if (e.code === 'Escape' && game.state === 'play' && !game.hadLock) game.setState('pause'); });
