// Fully synthesised audio (no samples): engines, weapons, explosions, warnings
export class Audio {
  constructor() { this.ctx = null; this.enabled = true; this.lastBeep = 0; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = 0.55;
    const comp = c.createDynamicsCompressor(); this.master.connect(comp); comp.connect(c.destination);
    const len = c.sampleRate * 2; this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0); let b = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = (b + 0.02 * w) / 1.02; d[i] = b * 3.5 * 0.5 + w * 0.5; }
    // engine bed: rumble noise + tonal oscillator + whine
    const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
    this.eFilt = c.createBiquadFilter(); this.eFilt.type = 'lowpass'; this.eFilt.frequency.value = 300; this.eFilt.Q.value = 1.5;
    this.eGain = c.createGain(); this.eGain.gain.value = 0; src.connect(this.eFilt); this.eFilt.connect(this.eGain); this.eGain.connect(this.master); src.start();
    this.osc = c.createOscillator(); this.osc.type = 'sawtooth'; this.oFilt = c.createBiquadFilter(); this.oFilt.type = 'lowpass'; this.oFilt.frequency.value = 400;
    this.oGain = c.createGain(); this.oGain.gain.value = 0; this.osc.connect(this.oFilt); this.oFilt.connect(this.oGain); this.oGain.connect(this.master); this.osc.start();
    this.whine = c.createOscillator(); this.whine.type = 'sine'; this.wGain = c.createGain(); this.wGain.gain.value = 0; this.whine.connect(this.wGain); this.wGain.connect(this.master); this.whine.start();
    // wind
    const ws = c.createBufferSource(); ws.buffer = this.noise; ws.loop = true; this.windF = c.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.frequency.value = 800; this.windF.Q.value = 0.6;
    this.windG = c.createGain(); this.windG.gain.value = 0; ws.connect(this.windF); this.windF.connect(this.windG); this.windG.connect(this.master); ws.start();
  }
  engine({ rumble = 0, rumbleF = 200, tone = 0, toneF = 60, whine = 0, whineF = 2000, wind = 0, windF = 900 } = {}) {
    if (!this.ctx) return; const t = this.ctx.currentTime, k = 0.08;
    this.eGain.gain.setTargetAtTime(rumble, t, k); this.eFilt.frequency.setTargetAtTime(rumbleF, t, k);
    this.oGain.gain.setTargetAtTime(tone, t, k); this.osc.frequency.setTargetAtTime(toneF, t, k); this.oFilt.frequency.setTargetAtTime(toneF * 5, t, k);
    this.wGain.gain.setTargetAtTime(whine, t, k); this.whine.frequency.setTargetAtTime(whineF, t, k);
    this.windG.gain.setTargetAtTime(wind, t, k); this.windF.frequency.setTargetAtTime(windF, t, k);
  }
  burst(dur, freq, q, gain, type = 'lowpass', delay = 0, sweep = 0) {
    const c = this.ctx; if (!c) return; const t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 0.7 + Math.random() * 0.6;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q; if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(20, freq * sweep), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  shot(kind, dist = 0, vol = 1) {
    if (!this.ctx) return; const a = vol / (1 + dist / 120);
    if (a < 0.01) return;
    if (kind === 'gun') { this.burst(0.09, 2400, 0.8, 0.5 * a, 'bandpass'); this.burst(0.12, 300, 1, 0.4 * a); }
    else if (kind === 'autocannon') { this.burst(0.25, 900, 0.7, 0.9 * a); this.burst(0.35, 120, 1, 0.9 * a); }
    else if (kind === 'cannon') { this.burst(1.3, 600, 0.5, 1.2 * a, 'lowpass', 0, 0.1); this.burst(0.9, 90, 1, 1.2 * a); }
    else if (kind === 'missile') { this.burst(1.4, 1800, 0.6, 0.5 * a, 'bandpass', 0, 0.3); this.burst(0.4, 200, 1, 0.5 * a); }
    else if (kind === 'rocket') { this.burst(0.6, 1500, 0.8, 0.45 * a, 'bandpass', 0, 0.4); }
    else if (kind === 'laser') {
      const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = 'square';
      o.frequency.setValueAtTime(1800, t); o.frequency.exponentialRampToValueAtTime(180, t + 0.18); g.gain.setValueAtTime(0.12 * a, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.22);
    }
  }
  explosion(dist = 0, size = 1) {
    if (!this.ctx) return; const a = Math.min(1.5, (0.6 + size * 0.5) / (1 + dist / 250)); const delay = Math.min(dist / 343, 3);
    this.burst(2.2, 400, 0.7, a, 'lowpass', delay, 0.15); this.burst(1.0, 2500, 0.5, a * 0.3, 'lowpass', delay, 0.2); this.burst(3, 60, 1, a, 'lowpass', delay);
  }
  thud(vol = 1) { if (!this.ctx) return; this.burst(0.5, 110, 2, 0.9 * vol); this.burst(0.18, 1200, 1, 0.15 * vol, 'bandpass'); }
  beep(freq = 1000, dur = 0.08, vol = 0.12, type = 'sine') {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.setValueAtTime(vol, t + dur * 0.8); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  // rate-limited warning tone
  warn(freq, interval, now) { if (now - this.lastBeep > interval) { this.lastBeep = now; this.beep(freq, interval * 0.45, 0.1, 'square'); } }
}
