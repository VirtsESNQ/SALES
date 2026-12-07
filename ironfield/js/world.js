import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { makeNoise2D, smoothstep, clamp, lerp, canvasTex, noiseTextures, metal, glow, box, cyl, radialTexture, DEG, rand } from './util.js';

// Ocean waves shared by the GPU shader and the CPU buoyancy model: [dirX, dirZ, amplitude, wavelength, speed]
const WAVES = [[1, 0.3, 0.85, 128, 11], [0.2, 1, 0.5, 74, 8.6], [-0.6, 0.8, 0.3, 41, 6.4], [0.9, -0.4, 0.16, 23, 4.8], [-0.2, -1, 0.08, 13, 3.6]]
  .map(([x, z, a, l, s]) => { const n = Math.hypot(x, z); return [x / n, z / n, a, l, s]; });

export const BASE = { runwayX: 300, runwayZ0: -800, runwayZ1: 800, runwayW: 60, h: 14,
  apron: { x0: 340, x1: 660, z0: -220, z1: 220 }, helipad: { x: 430, z: -330 } };

export class EarthWorld {
  constructor(renderer) {
    this.isSpace = false;
    this.scene = new THREE.Scene();
    this.time = 0;
    this.size = 9000; this.seg = 450;
    this.obstacles = []; // {x,z,r,top}
    this.noise = makeNoise2D(1337); this.noise2 = makeNoise2D(42); this.noise3 = makeNoise2D(7);
    this.sunDir = new THREE.Vector3();
    this.buildSky(renderer);
    this.buildHeights();
    this.buildTerrain();
    this.buildOcean();
    this.buildVegetation();
    this.buildBase();
    this.buildClouds();
    this.buildMinimap();
  }

  rawHeight(x, z) {
    const n = this.noise;
    let h = 0, a = 1, f = 1 / 1500, tot = 0;
    for (let o = 0; o < 6; o++) { h += a * n(x * f + o * 17.3, z * f - o * 9.1); tot += a; a *= 0.5; f *= 2.03; }
    h /= tot;
    let ridge = 0; a = 1; f = 1 / 1100; tot = 0;
    for (let o = 0; o < 5; o++) { let r = 1 - Math.abs(this.noise2(x * f, z * f)); r *= r; ridge += r * a; tot += a; a *= 0.5; f *= 2.1; }
    ridge /= tot;
    const mtn = smoothstep(-0.15, 0.45, this.noise3(x / 2600 + 3, z / 2600 - 1));
    const d = Math.hypot(x * 0.92, z * 1.08) / 3200;
    const mask = 1 - smoothstep(0.62, 1.0, d);
    let land = 22 + h * 80 + (ridge * ridge * 300 + (h * 0.5 + 0.5) * 160) * mtn;
    let height = land * mask + (1 - mask) * (-90 + h * 20);
    height -= 30 * smoothstep(0.55, 0.95, d);
    // flatten the airbase
    const dx = Math.max(220 - x, 0, x - 700), dz = Math.max(-880 - z, 0, z - 880);
    const w = 1 - smoothstep(0, 260, Math.hypot(dx, dz));
    return lerp(height, BASE.h, w);
  }

  buildHeights() {
    const N = this.seg + 1; this.N = N; this.step = this.size / this.seg;
    this.H = new Float32Array(N * N);
    const half = this.size / 2;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) this.H[j * N + i] = this.rawHeight(-half + i * this.step, -half + j * this.step);
  }

  heightAt(x, z) {
    const half = this.size / 2;
    const fx = (x + half) / this.step, fz = (z + half) / this.step;
    if (fx < 0 || fz < 0 || fx >= this.seg || fz >= this.seg) return -100;
    const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j, N = this.N, H = this.H;
    // match the triangle split used by the mesh
    if (tx + tz <= 1) return H[j * N + i] + (H[j * N + i + 1] - H[j * N + i]) * tx + (H[(j + 1) * N + i] - H[j * N + i]) * tz;
    return H[(j + 1) * N + i + 1] + (H[(j + 1) * N + i] - H[(j + 1) * N + i + 1]) * (1 - tx) + (H[j * N + i + 1] - H[(j + 1) * N + i + 1]) * (1 - tz);
  }
  normalAt(x, z, out = new THREE.Vector3()) {
    const e = 3; return out.set(this.heightAt(x - e, z) - this.heightAt(x + e, z), 2 * e, this.heightAt(x, z - e) - this.heightAt(x, z + e)).normalize();
  }
  waveHeight(x, z) {
    let h = 0; const t = this.time;
    for (const [dx, dz, A, L, S] of WAVES) h += A * Math.sin((6.2831853 / L) * (dx * x + dz * z - S * t));
    return h;
  }
  // surface (ground or sea) height
  surfaceAt(x, z) { const g = this.heightAt(x, z); return g < 0 ? Math.max(g, this.waveHeight(x, z)) : g; }

  buildSky(renderer) {
    const sky = new Sky(); sky.scale.setScalar(50000); this.sky = sky;
    const u = sky.material.uniforms;
    u.turbidity.value = 2.4; u.rayleigh.value = 1.0; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.86;
    const elev = 24 * DEG, az = 215 * DEG;
    this.sunDir.setFromSphericalCoords(1, Math.PI / 2 - elev, az);
    u.sunPosition.value.copy(this.sunDir);
    this.scene.add(sky);
    // environment map from the sky for physically based reflections
    const pm = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene(); const sky2 = new Sky(); sky2.scale.setScalar(1000); sky2.material.uniforms.sunPosition.value.copy(this.sunDir);
    Object.assign(sky2.material.uniforms.turbidity, { value: 3.2 }); sky2.material.uniforms.rayleigh.value = 1.0;
    envScene.add(sky2);
    this.scene.environment = pm.fromScene(envScene, 0.02).texture;
    this.scene.environmentIntensity = 0.7;
    this.fogColor = new THREE.Color(0xaec4d8);
    this.scene.fog = new THREE.FogExp2(this.fogColor, 0.000085);

    const sun = new THREE.DirectionalLight(0xfff1dc, 3.2);
    sun.position.copy(this.sunDir).multiplyScalar(1000);
    sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
    const sc = sun.shadow.camera; sc.left = -180; sc.right = 180; sc.top = 180; sc.bottom = -180; sc.near = 10; sc.far = 3000;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
    this.sun = sun; this.scene.add(sun); this.scene.add(sun.target);
    this.scene.add(new THREE.HemisphereLight(0xbcd4ec, 0x4a4432, 0.55));
  }

  buildTerrain() {
    const N = this.N, half = this.size / 2;
    const pos = new Float32Array(N * N * 3), col = new Float32Array(N * N * 3), uv = new Float32Array(N * N * 2);
    const n = this.noise3, c = new THREE.Color();
    const sand = new THREE.Color(0.72, 0.65, 0.48), wetSand = new THREE.Color(0.45, 0.42, 0.33), grass = new THREE.Color(0.25, 0.36, 0.14), grass2 = new THREE.Color(0.38, 0.42, 0.2), dirt = new THREE.Color(0.37, 0.31, 0.22), rock = new THREE.Color(0.40, 0.38, 0.36), rock2 = new THREE.Color(0.30, 0.29, 0.28), snow = new THREE.Color(0.93, 0.95, 0.98), seabed = new THREE.Color(0.3, 0.33, 0.3);
    const nrm = new THREE.Vector3();
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x = -half + i * this.step, z = -half + j * this.step, h = this.H[k];
      pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
      uv[k * 2] = i / 4; uv[k * 2 + 1] = j / 4;
      this.normalAt(x, z, nrm); const slope = 1 - nrm.y;
      const v = n(x / 180, z / 180) * 0.5 + 0.5, v2 = n(x / 40 + 9, z / 40) * 0.5 + 0.5;
      if (h < -3) c.copy(seabed).lerp(wetSand, smoothstep(-40, -3, h));
      else if (h < 3) c.copy(wetSand).lerp(sand, smoothstep(-1, 2.5, h));
      else { c.copy(grass).lerp(grass2, v).lerp(dirt, smoothstep(0.55, 0.9, v2) * 0.5); c.lerp(sand, 1 - smoothstep(3, 8, h)); }
      if (h > 0) {
        const rockAmt = Math.max(smoothstep(0.18, 0.38, slope), smoothstep(260, 380, h + v * 60));
        c.lerp(rock.clone().lerp(rock2, v2), rockAmt);
        const snowAmt = smoothstep(430, 520, h + v * 80) * (1 - smoothstep(0.35, 0.6, slope));
        c.lerp(snow, snowAmt);
      }
      col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
    }
    const idx = new Uint32Array(this.seg * this.seg * 6); let p = 0;
    for (let j = 0; j < this.seg; j++) for (let i = 0; i < this.seg; i++) {
      const a = j * N + i, b = a + 1, cc = a + N, d = cc + 1;
      idx[p++] = a; idx[p++] = cc; idx[p++] = b; idx[p++] = b; idx[p++] = cc; idx[p++] = d;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    const tex = noiseTextures(512, 8, 21);
    tex.albedo.repeat.set(1, 1); tex.normal.repeat.set(1, 1);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: tex.albedo, normalMap: tex.normal, normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.96, metalness: 0 });
    // second, larger-scale detail layer to break up tiling
    mat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
        vec4 t1 = texture2D(map, vMapUv);
        vec4 t2 = texture2D(map, vMapUv * 0.137 + 0.31);
        diffuseColor.rgb *= mix(t1.rgb, t2.rgb, 0.5) * 1.25;`);
    };
    const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; mesh.castShadow = false;
    this.terrain = mesh; this.scene.add(mesh);
  }

  buildOcean() {
    const wavesGLSL = WAVES.map(([x, z, a, l, s]) => `w(p, vec2(${x.toFixed(4)}, ${z.toFixed(4)}), ${a.toFixed(3)}, ${l.toFixed(2)}, ${s.toFixed(2)}, h, dx, dz);`).join('\n');
    const uniforms = {
      uTime: { value: 0 }, uSun: { value: this.sunDir }, uFog: { value: this.fogColor }, uFogD: { value: 0.000085 },
      uDeep: { value: new THREE.Color(0x05222f) }, uShallow: { value: new THREE.Color(0x1b6a73) }, uDisp: { value: 1 },
    };
    const vs = `
      uniform float uTime; uniform float uDisp; varying vec3 vW; varying vec3 vN; varying float vH;
      void w(vec2 p, vec2 d, float A, float L, float S, inout float h, inout float dx, inout float dz){
        float k = 6.2831853 / L; float f = k * (dot(d, p) - S * uTime);
        h += A * sin(f); float c = A * k * cos(f); dx += d.x * c; dz += d.y * c; }
      void main(){
        vec4 wp = modelMatrix * vec4(position, 1.0); vec2 p = wp.xz; float h = 0.0, dx = 0.0, dz = 0.0;
        ${wavesGLSL}
        wp.y += h * uDisp; vH = h; vN = normalize(vec3(-dx * uDisp, 1.0, -dz * uDisp)); vW = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp; }`;
    const fs = `
      uniform float uTime; uniform vec3 uSun; uniform vec3 uFog; uniform float uFogD; uniform vec3 uDeep; uniform vec3 uShallow;
      varying vec3 vW; varying vec3 vN; varying float vH;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
      vec2 ripple(vec2 p){ float e = 0.15; float a = 0.0; vec2 g = vec2(0.0); float amp = 1.0; float fr = 0.25;
        for (int i = 0; i < 4; i++) { vec2 q = p * fr + vec2(uTime * 0.6 * fr * 3.0, uTime * 0.4 * fr * 2.0);
          float c = vnoise(q); g += amp * vec2(vnoise(q + vec2(e,0.0)) - c, vnoise(q + vec2(0.0,e)) - c) / e; amp *= 0.55; fr *= 2.1; }
        return g; }
      void main(){
        vec3 V = normalize(cameraPosition - vW); float dist = length(cameraPosition - vW);
        vec2 r = ripple(vW.xz) * 0.35 * exp(-dist * 0.0012);
        vec3 N = normalize(vN + vec3(r.x, 0.0, r.y));
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
        vec3 R = reflect(-V, N); R.y = abs(R.y);
        vec3 skyCol = mix(vec3(0.62, 0.74, 0.86), vec3(0.22, 0.42, 0.72), pow(R.y, 0.45));
        skyCol += vec3(1.0, 0.9, 0.7) * pow(max(dot(R, uSun), 0.0), 8.0) * 0.4;
        float sss = pow(max(dot(V, -uSun + vec3(0.0, 0.3, 0.0)), 0.0), 3.0) * clamp(vH * 0.6 + 0.4, 0.0, 1.0);
        vec3 water = mix(uDeep, uShallow, clamp(vH * 0.35 + 0.3, 0.0, 1.0) * 0.6 + sss * 0.6);
        water *= 0.6 + 0.4 * max(uSun.y, 0.0);
        vec3 col = mix(water, skyCol, fres);
        float spec = pow(max(dot(R, uSun), 0.0), 900.0) * 30.0 + pow(max(dot(R, uSun), 0.0), 120.0) * 0.8;
        col += vec3(1.0, 0.92, 0.8) * spec;
        float foam = smoothstep(0.95, 1.6, vH + vnoise(vW.xz * 0.15 + uTime * 0.2) * 0.6);
        col = mix(col, vec3(0.9, 0.93, 0.95), foam * 0.55 * exp(-dist * 0.0008));
        float fogF = 1.0 - exp(-pow(dist * uFogD, 2.0) * 1.0);
        col = mix(col, uFog, clamp(1.0 - exp(-dist * uFogD), 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`;
    this.oceanMat = new THREE.ShaderMaterial({ uniforms, vertexShader: vs, fragmentShader: fs });
    const near = new THREE.Mesh(new THREE.PlaneGeometry(3200, 3200, 320, 320).rotateX(-Math.PI / 2), this.oceanMat);
    const farMat = this.oceanMat.clone(); farMat.uniforms = { ...uniforms, uDisp: { value: 0 } };
    this.farMat = farMat;
    // far ring: a big plane with a hole is overkill; push it slightly down so the near patch wins
    const far = new THREE.Mesh(new THREE.PlaneGeometry(120000, 120000, 1, 1).rotateX(-Math.PI / 2), farMat);
    far.position.y = -1.6; near.frustumCulled = false; far.frustumCulled = false;
    this.ocean = near; this.oceanFar = far;
    this.scene.add(near, far);
  }

  buildVegetation() {
    const trunkG = new THREE.CylinderGeometry(0.25, 0.45, 5, 6).translate(0, 2.5, 0);
    const crownG = new THREE.ConeGeometry(2.6, 9, 7).translate(0, 8.5, 0);
    const crown2 = new THREE.ConeGeometry(2.0, 6, 7).translate(0, 12, 0);
    const merged = mergeGeo([crownG, crown2]);
    const count = 6500;
    const trunks = new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: 1 }), count);
    const crowns = new THREE.InstancedMesh(merged, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }), count);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color(), nrm = new THREE.Vector3();
    let placed = 0, tries = 0;
    const forest = makeNoise2D(99);
    while (placed < count && tries < count * 30) {
      tries++;
      const x = rand(-3300, 3300), z = rand(-3300, 3300), h = this.heightAt(x, z);
      if (h < 6 || h > 380) continue;
      if (x > 180 && x < 760 && z > -950 && z < 950) continue;
      if (forest(x / 600, z / 600) < 0.05 + Math.random() * 0.3) continue;
      this.normalAt(x, z, nrm); if (nrm.y < 0.82) continue;
      const sc = rand(0.7, 1.5);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand(0, 6.28)); s.set(sc, sc * rand(0.85, 1.25), sc); p.set(x, h - 0.3, z);
      m.compose(p, q, s); trunks.setMatrixAt(placed, m); crowns.setMatrixAt(placed, m);
      c.setHSL(rand(0.24, 0.33), rand(0.35, 0.55), rand(0.13, 0.22)); crowns.setColorAt(placed, c);
      placed++;
    }
    trunks.count = crowns.count = placed;
    trunks.castShadow = crowns.castShadow = true; crowns.receiveShadow = true;
    this.scene.add(trunks, crowns);
    // boulders
    const rockG = new THREE.DodecahedronGeometry(1, 1);
    const pa = rockG.attributes.position; const rn = makeNoise2D(5);
    for (let i = 0; i < pa.count; i++) { const f = 1 + rn(pa.getX(i) * 2, pa.getZ(i) * 2 + pa.getY(i)) * 0.25; pa.setXYZ(i, pa.getX(i) * f, pa.getY(i) * f * 0.7, pa.getZ(i) * f); }
    rockG.computeVertexNormals();
    const rocks = new THREE.InstancedMesh(rockG, metal(0x77716a, { metalness: 0, roughness: 0.95, flat: true }), 900);
    placed = 0; tries = 0;
    while (placed < 900 && tries < 30000) {
      tries++; const x = rand(-3300, 3300), z = rand(-3300, 3300), h = this.heightAt(x, z);
      if (h < 4) continue; this.normalAt(x, z, nrm); if (nrm.y > 0.93 && Math.random() < 0.85) continue;
      if (x > 180 && x < 760 && z > -950 && z < 950) continue;
      const sc = rand(1.5, 7); q.setFromEuler(new THREE.Euler(rand(0, 3), rand(0, 6), rand(0, 3))); s.set(sc, sc, sc); p.set(x, h, z);
      m.compose(p, q, s); rocks.setMatrixAt(placed++, m);
    }
    rocks.count = placed; rocks.castShadow = rocks.receiveShadow = true; this.scene.add(rocks);
  }

  buildBase() {
    const B = BASE, g = new THREE.Group(); this.scene.add(g);
    const rw = canvasTex(256, 4096, (ctx, w, h) => {
      ctx.fillStyle = '#3a3b3c'; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 60000; i++) { const v = 40 + Math.random() * 40; ctx.fillStyle = `rgba(${v},${v},${v},0.35)`; ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      for (let i = 0; i < 40; i++) { ctx.fillStyle = 'rgba(20,20,20,0.18)'; ctx.fillRect(w / 2 - 30 + Math.random() * 40, h * 0.04 + Math.random() * h * 0.2, 8, 300); ctx.fillRect(w / 2 - 30 + Math.random() * 40, h * 0.76 + Math.random() * h * 0.2, 8, 300); }
      ctx.fillStyle = '#e8e8e2';
      for (let y = 300; y < h - 300; y += 160) ctx.fillRect(w / 2 - 3, y, 6, 90);
      ctx.fillRect(8, 0, 4, h); ctx.fillRect(w - 12, 0, 4, h);
      for (let k = 0; k < 8; k++) { ctx.fillRect(22 + k * 13, 30, 8, 150); ctx.fillRect(w - 30 - k * 13, h - 180, 8, 150); }
      ctx.font = 'bold 64px sans-serif'; ctx.textAlign = 'center';
      ctx.save(); ctx.translate(w / 2, 250); ctx.fillText('36', 0, 0); ctx.restore();
      ctx.save(); ctx.translate(w / 2, h - 250); ctx.rotate(Math.PI); ctx.fillText('18', 0, 0); ctx.restore();
      for (const zz of [0.2, 0.8]) { ctx.fillRect(40, h * zz - 30, 40, 60); ctx.fillRect(w - 80, h * zz - 30, 40, 60); }
    });
    const len = B.runwayZ1 - B.runwayZ0;
    const runway = new THREE.Mesh(new THREE.PlaneGeometry(B.runwayW, len).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: rw, roughness: 0.85 }));
    runway.position.set(B.runwayX, B.h + 0.06, (B.runwayZ0 + B.runwayZ1) / 2); runway.receiveShadow = true; g.add(runway);
    const conc = noiseTextures(256, 8, 77);
    conc.albedo.repeat.set(10, 10);
    const apronMat = new THREE.MeshStandardMaterial({ color: 0x8d8b86, map: conc.albedo, roughness: 0.9 });
    const A = B.apron;
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(A.x1 - A.x0, A.z1 - A.z0).rotateX(-Math.PI / 2), apronMat);
    apron.position.set((A.x0 + A.x1) / 2, B.h + 0.05, (A.z0 + A.z1) / 2); apron.receiveShadow = true; g.add(apron);
    const taxi = new THREE.Mesh(new THREE.PlaneGeometry(A.x0 - B.runwayX, 26).rotateX(-Math.PI / 2), apronMat);
    taxi.position.set((A.x0 + B.runwayX) / 2, B.h + 0.055, 0); g.add(taxi);
    // resupply marking
    const pad = canvasTex(256, 256, (ctx, w) => { ctx.strokeStyle = '#f2c230'; ctx.lineWidth = 10; ctx.strokeRect(10, 10, w - 20, w - 20); ctx.fillStyle = '#f2c230'; ctx.font = 'bold 44px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('RESUPPLY', w / 2, w / 2 + 14); });
    const padM = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: pad, transparent: true, roughness: 0.8 }));
    padM.position.set(600, B.h + 0.08, 0); g.add(padM);
    this.resupply = { x: 600, z: 0, r: 34 };
    const hp = canvasTex(256, 256, (ctx, w) => { ctx.fillStyle = '#2d3a2f'; ctx.beginPath(); ctx.arc(w / 2, w / 2, w / 2 - 4, 0, 7); ctx.fill(); ctx.strokeStyle = '#eee'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(w / 2, w / 2, w / 2 - 20, 0, 7); ctx.stroke(); ctx.fillStyle = '#eee'; ctx.font = 'bold 140px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('H', w / 2, w / 2 + 50); });
    const heli = new THREE.Mesh(new THREE.CircleGeometry(16, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: hp, roughness: 0.8 }));
    heli.position.set(B.helipad.x, B.h + 0.07, B.helipad.z); heli.receiveShadow = true; g.add(heli);

    const wall = metal(0x6e7468, { metalness: 0.3, roughness: 0.7 }), roof = metal(0x5a5f58, { metalness: 0.7, roughness: 0.45 });
    for (const z of [-170, -80, 10, 100]) {
      const hg = new THREE.Group(); hg.position.set(700, B.h, z);
      const shell = new THREE.Mesh(new THREE.CylinderGeometry(20, 20, 70, 32, 1, true, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), roof);
      roof.side = THREE.DoubleSide; shell.scale.set(1, 0.75, 1);
      hg.add(shell); box(40, 15, 1, wall, 0, 7.5, 35, hg); box(14, 9, 0.5, metal(0x2b2f2a), 0, 4.5, -34.5, hg);
      shadowGroup(hg); g.add(hg); this.obstacles.push({ x: 700, z, r: 34, top: B.h + 15 });
    }
    // control tower
    const tw = new THREE.Group(); tw.position.set(450, B.h, 300);
    box(10, 28, 10, wall, 0, 14, 0, tw);
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(9, 7, 6, 8), new THREE.MeshPhysicalMaterial({ color: 0x1c2a33, metalness: 0.4, roughness: 0.08, clearcoat: 1 }));
    cab.position.y = 31; tw.add(cab); box(19, 1, 19, roof, 0, 34.5, 0, tw);
    cyl(0.2, 0.2, 8, roof, 6, tw).position.y = 39;
    shadowGroup(tw); g.add(tw); this.obstacles.push({ x: 450, z: 300, r: 9, top: B.h + 35 });
    // fuel tanks
    for (const [x, z] of [[560, 330], [600, 330], [640, 330]]) {
      const t = cyl(12, 12, 14, metal(0xb9bcb2, { metalness: 0.5, roughness: 0.4 }), 28, g); t.position.set(x, B.h + 7, z);
      this.obstacles.push({ x, z, r: 12, top: B.h + 14 });
    }
    // runway edge lights
    const lg = new THREE.InstancedMesh(new THREE.SphereGeometry(0.35, 6, 4), glow(0xfff2c0, 4), 140); let k = 0; const m = new THREE.Matrix4();
    for (let z = B.runwayZ0; z <= B.runwayZ1 && k < 138; z += 25) { m.makeTranslation(B.runwayX - 32, B.h + 0.4, z); lg.setMatrixAt(k++, m); m.makeTranslation(B.runwayX + 32, B.h + 0.4, z); lg.setMatrixAt(k++, m); }
    lg.count = k; g.add(lg);
    // supply tanker for naval resupply
    const tk = new THREE.Group(); tk.position.set(900, 0, 3700);
    box(22, 10, 160, metal(0x3d4a52, { metalness: 0.4 }), 0, 1, 0, tk); box(22, 3, 160, metal(0x6b2a22, { metalness: 0.2 }), 0, -5, 0, tk);
    box(18, 14, 18, metal(0xd8d8d0, { metalness: 0.2 }), 0, 12, -60, tk); box(4, 10, 4, metal(0x222222), 0, 24, -65, tk);
    for (let i = 0; i < 5; i++) cyl(4, 4, 18, metal(0x8a8f8f), 12, tk, 'x').position.set(0, 7, -20 + i * 18);
    this.scene.add(tk); this.tanker = tk; this.navalSupply = { x: 900, z: 3700, r: 260 };
  }

  buildClouds() {
    const tex = canvasTex(256, 256, (ctx, w) => {
      for (let i = 0; i < 40; i++) {
        const x = w / 2 + (Math.random() - 0.5) * w * 0.55, y = w / 2 + (Math.random() - 0.5) * w * 0.3, r = 30 + Math.random() * 50;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, w);
      }
    });
    this.clouds = new THREE.Group();
    for (let i = 0; i < 110; i++) {
      const cx = rand(-9000, 9000), cz = rand(-9000, 9000), cy = rand(900, 1600);
      for (let k = 0; k < 5; k++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: new THREE.Color().setHSL(0.6, 0.1, rand(0.82, 0.98)), transparent: true, opacity: rand(0.5, 0.85), depthWrite: false, fog: true }));
        const sc = rand(300, 700); s.scale.set(sc * 1.6, sc * 0.7, 1); s.position.set(cx + rand(-350, 350), cy + rand(-40, 60), cz + rand(-350, 350));
        this.clouds.add(s);
      }
    }
    this.scene.add(this.clouds);
  }

  buildMinimap() {
    const S = 256; const c = document.createElement('canvas'); c.width = c.height = S; const ctx = c.getContext('2d');
    const img = ctx.createImageData(S, S); const half = this.size / 2;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const wx = -half + (x / S) * this.size, wz = -half + (y / S) * this.size, h = this.heightAt(wx, wz), i = (y * S + x) * 4;
      let r, g, b;
      if (h < 0) { const d = clamp(-h / 90, 0, 1); r = 20 - d * 10; g = 70 - d * 30; b = 90 - d * 20; }
      else { const t = clamp(h / 500, 0, 1); r = 70 + t * 120; g = 90 + t * 90; b = 50 + t * 130; if (Math.round(h) % 60 < 3) { r += 25; g += 25; b += 25; } }
      img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0); this.minimap = c;
  }

  update(dt, camPos, focus) {
    this.time += dt; this.sky.position.copy(camPos);
    this.oceanMat.uniforms.uTime.value = this.time; this.farMat.uniforms.uTime.value = this.time;
    const sn = 10; this.ocean.position.set(Math.round(camPos.x / sn) * sn, 0, Math.round(camPos.z / sn) * sn);
    this.oceanFar.position.x = camPos.x; this.oceanFar.position.z = camPos.z;
    // keep the shadow frustum centred on the player
    const f = focus || camPos;
    const snap = 4; const fx = Math.round(f.x / snap) * snap, fy = Math.round(f.y / snap) * snap, fz = Math.round(f.z / snap) * snap;
    this.sun.target.position.set(fx, fy, fz); this.sun.position.set(fx, fy, fz).addScaledVector(this.sunDir, 1200);
    this.clouds.position.x = (this.time * 4) % 3000;
  }
}

function shadowGroup(g) { g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); }

function mergeGeo(list) {
  // minimal merge for non-indexed copies
  const geos = list.map((g) => (g.index ? g.toNonIndexed() : g));
  let n = 0; for (const g of geos) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
  for (const g of geos) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}

// ---------------------------------------------------------------- SPACE
export class SpaceWorld {
  constructor(renderer) {
    this.isSpace = true; this.time = 0;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x010103);
    this.asteroids = []; // {p, r}
    this.sunDir = new THREE.Vector3(-0.6, 0.35, -0.7).normalize();
    const sun = new THREE.DirectionalLight(0xfff4e8, 4.0); sun.position.copy(this.sunDir).multiplyScalar(1000); this.scene.add(sun, sun.target);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = sc.bottom = -120; sc.right = sc.top = 120; sc.far = 3000; sun.shadow.bias = -0.0005; this.sun = sun;
    this.scene.add(new THREE.AmbientLight(0x1a2030, 0.6));
    this.buildStars(); this.buildPlanet(); this.buildStation(); this.buildAsteroids(); this.buildNebula();
    const pm = new THREE.PMREMGenerator(renderer);
    const env = new THREE.Scene(); env.background = new THREE.Color(0x0b0d14);
    const sunSpr = new THREE.Mesh(new THREE.SphereGeometry(50, 16, 8), new THREE.MeshBasicMaterial({ color: 0xffffff })); sunSpr.position.copy(this.sunDir).multiplyScalar(400); env.add(sunSpr);
    const pl = new THREE.Mesh(new THREE.SphereGeometry(200, 16, 8), new THREE.MeshBasicMaterial({ color: 0x1d3e66 })); pl.position.set(0, -300, -300); env.add(pl);
    this.scene.environment = pm.fromScene(env, 0.04).texture; this.scene.environmentIntensity = 0.5;
  }
  buildStars() {
    const n = 9000, pos = new Float32Array(n * 3), col = new Float32Array(n * 3); const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(40000);
      // concentrate some stars on a galactic band
      if (i % 3 === 0) { v.y *= 0.15; v.normalize().multiplyScalar(40000); }
      pos.set([v.x, v.y, v.z], i * 3);
      c.setHSL(rand(0.55, 0.68) - (Math.random() < 0.2 ? 0.5 : 0), rand(0, 0.5), rand(0.55, 1)); col.set([c.r, c.g, c.b], i * 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, depthWrite: false }));
    this.scene.add(this.stars);
    const sunCore = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTexture([[0, 'rgba(255,255,255,1)'], [0.1, 'rgba(255,250,235,1)'], [0.3, 'rgba(255,220,170,0.35)'], [1, 'rgba(255,200,150,0)']]), blending: THREE.AdditiveBlending, depthWrite: false }));
    sunCore.position.copy(this.sunDir).multiplyScalar(45000); sunCore.scale.setScalar(14000); this.scene.add(sunCore); this.sunSprite = sunCore;
  }
  buildPlanet() {
    const n = makeNoise2D(2024), n2 = makeNoise2D(77);
    const W = 1024, H = 512;
    const fbm = (x, y, nz) => { let h = 0, a = 1, f = 1; for (let o = 0; o < 6; o++) { h += a * nz(x * f, y * f); a *= 0.5; f *= 2; } return h; };
    const sph = (u, v) => { const th = u * Math.PI * 2, ph = v * Math.PI; return [Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)]; };
    const map = canvasTex(W, H, (ctx) => {
      const img = ctx.createImageData(W, H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const [px, py, pz] = sph(x / W, y / H); const h = fbm(px * 1.6 + pz * 0.9, py * 1.6 - pz * 0.7, n);
        const lat = Math.abs(py); let r, g, b;
        if (h < 0.05) { const d = clamp(-h, 0, 1); r = 12 + 20 * (1 - d); g = 40 + 50 * (1 - d); b = 80 + 60 * (1 - d); }
        else { const t = clamp(h * 1.6, 0, 1); const dry = clamp(fbm(px * 3, pz * 3 + py, n2) + 0.2, 0, 1); r = 60 + 90 * dry + 40 * t; g = 85 + 40 * dry + 20 * t; b = 45 + 30 * dry + 30 * t; }
        if (lat > 0.82 + n2(px * 4, pz * 4) * 0.06) { r = g = b = 235; }
        const i = (y * W + x) * 4; img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    });
    const clouds = canvasTex(W, H, (ctx) => {
      const img = ctx.createImageData(W, H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const [px, py, pz] = sph(x / W, y / H); const c = clamp((fbm(px * 2.5 + 5, py * 5 + pz * 2, n2) - 0.05) * 2.2, 0, 1);
        const i = (y * W + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = c * 230;
      }
      ctx.putImageData(img, 0, 0);
    });
    const R = 9000; const g = new THREE.Group(); g.position.set(4000, -7000, -22000); this.planetPos = g.position; this.planetR = R;
    const planet = new THREE.Mesh(new THREE.SphereGeometry(R, 96, 64), new THREE.MeshStandardMaterial({ map, roughness: 0.85, metalness: 0 }));
    const cl = new THREE.Mesh(new THREE.SphereGeometry(R * 1.008, 96, 64), new THREE.MeshStandardMaterial({ map: clouds, transparent: true, depthWrite: false, roughness: 1 }));
    const atm = new THREE.Mesh(new THREE.SphereGeometry(R * 1.06, 64, 48), new THREE.ShaderMaterial({
      uniforms: { uSun: { value: this.sunDir } }, transparent: true, blending: THREE.AdditiveBlending, side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'uniform vec3 uSun; varying vec3 vN; varying vec3 vW; void main(){ vec3 V = normalize(cameraPosition - vW); float rim = pow(1. - abs(dot(V, vN)), 2.5); float lit = clamp(dot(-vN, uSun) * 0.8 + 0.4, 0., 1.); gl_FragColor = vec4(vec3(0.35, 0.6, 1.0) * rim * lit * 1.6, rim * lit); }',
    }));
    g.add(planet, cl, atm); this.planetClouds = cl; this.planet = planet; this.scene.add(g);
    // moon
    const moon = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), metal(0x8d8a86, { metalness: 0, roughness: 1 }));
    moon.position.set(-9000, 2500, -16000); this.scene.add(moon);
  }
  buildStation() {
    const st = new THREE.Group(); st.position.set(0, 0, -900); this.stationPos = st.position;
    const hull = metal(0xc9ccd0, { metalness: 0.75, roughness: 0.35 }), dark = metal(0x3a3f47, { metalness: 0.8, roughness: 0.4 });
    cyl(22, 22, 220, hull, 24, st, 'z');
    const ring = new THREE.Group(); st.add(ring); this.ring = ring;
    const torus = new THREE.Mesh(new THREE.TorusGeometry(170, 14, 16, 64), hull); torus.castShadow = torus.receiveShadow = true; ring.add(torus);
    for (let i = 0; i < 6; i++) { const s = cyl(4, 4, 170, dark, 8, ring); s.rotation.z = i * Math.PI / 3; s.position.set(Math.cos(i * Math.PI / 3 + Math.PI / 2) * 85, Math.sin(i * Math.PI / 3 + Math.PI / 2) * 85, 0); }
    const win = new THREE.InstancedMesh(new THREE.BoxGeometry(3, 3, 1), glow(0xffd9a0, 2.5), 128); const m = new THREE.Matrix4();
    for (let i = 0; i < 128; i++) { const a = i / 128 * Math.PI * 2; m.makeTranslation(Math.cos(a) * 170, Math.sin(a) * 170, 14.5); win.setMatrixAt(i, m); }
    ring.add(win);
    const panelMat = new THREE.MeshStandardMaterial({ color: 0x1b2a55, metalness: 0.9, roughness: 0.25, emissive: 0x05081a });
    for (const sx of [-1, 1]) for (const z of [-70, 70]) { const p = box(140, 1, 36, panelMat, sx * 110, 0, z, st); box(80, 3, 3, dark, sx * 50, 0, z, st); }
    const dock = cyl(30, 30, 10, dark, 24, st, 'z'); dock.position.z = 115;
    this.dockLights = [];
    for (let i = 0; i < 8; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(1.6, 8, 6), glow(0x40ff80, 5)); const a = i / 8 * Math.PI * 2; l.position.set(Math.cos(a) * 34, Math.sin(a) * 34, 121); st.add(l); this.dockLights.push(l); }
    this.dockPoint = new THREE.Vector3(0, 0, -900 + 150);
    this.scene.add(st); this.station = st;
    this.asteroids.push({ p: st.position, r: 40, solid: true });
  }
  buildAsteroids() {
    const n = makeNoise2D(31);
    const variants = [];
    for (let v = 0; v < 4; v++) {
      const g = new THREE.IcosahedronGeometry(1, 3); const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const f = 1 + n(x * 1.5 + v * 10, y * 1.5 + z) * 0.35 + n(x * 4 + v, z * 4 - y) * 0.08; p.setXYZ(i, x * f, y * f * 0.8, z * f); }
      g.computeVertexNormals(); variants.push(g);
    }
    const mat = metal(0x6b625a, { metalness: 0.1, roughness: 0.95 });
    const per = 160; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    this.astMeshes = [];
    for (const g of variants) {
      const im = new THREE.InstancedMesh(g, mat, per);
      for (let i = 0; i < per; i++) {
        const a = rand(0, Math.PI * 2), r = rand(1800, 4200);
        p.set(Math.cos(a) * r + 600, rand(-350, 350), Math.sin(a) * r * 0.6 - 1500);
        const sc = Math.random() < 0.08 ? rand(60, 140) : rand(6, 40);
        q.setFromEuler(new THREE.Euler(rand(0, 6), rand(0, 6), rand(0, 6))); s.set(sc, sc, sc);
        m.compose(p, q, s); im.setMatrixAt(i, m); this.asteroids.push({ p: p.clone(), r: sc * 0.95 });
      }
      im.castShadow = im.receiveShadow = true; this.scene.add(im); this.astMeshes.push(im);
    }
  }
  buildNebula() {
    this.nebula = new THREE.Group(); this.scene.add(this.nebula);
    const cols = [[0.75, 0.2, 0.35], [0.2, 0.3, 0.7], [0.5, 0.2, 0.6], [0.1, 0.45, 0.55]];
    for (let i = 0; i < 14; i++) {
      const c = cols[i % 4]; const t = radialTexture([[0, `rgba(${c[0] * 255 | 0},${c[1] * 255 | 0},${c[2] * 255 | 0},0.22)`], [0.5, `rgba(${c[0] * 200 | 0},${c[1] * 200 | 0},${c[2] * 200 | 0},0.08)`], [1, 'rgba(0,0,0,0)']]);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      const d = new THREE.Vector3(rand(-1, 1), rand(-0.3, 0.5), rand(-1, 0.2)).normalize(); s.position.copy(d).multiplyScalar(42000); s.scale.setScalar(rand(14000, 30000));
      this.nebula.add(s);
    }
  }
  heightAt() { return -1e9; }
  surfaceAt() { return -1e9; }
  waveHeight() { return -1e9; }
  update(dt, camPos, focus) {
    this.time += dt;
    this.ring.rotation.z += dt * 0.06;
    this.planetClouds.rotation.y += dt * 0.002; this.planet.rotation.y += dt * 0.001;
    const on = Math.floor(this.time * 2) % 2 === 0;
    this.dockLights.forEach((l, i) => { l.visible = on || i % 2 === 0; });
    const f = focus || camPos;
    this.sun.target.position.copy(f); this.sun.position.copy(f).addScaledVector(this.sunDir, 1000);
    this.stars.position.copy(camPos); this.nebula.position.copy(camPos); this.sunSprite.position.copy(camPos).addScaledVector(this.sunDir, 45000);
  }
}
