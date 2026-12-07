export class Input {
  constructor(el) {
    this.keys = new Set(); this.hits = new Set();
    this.mouse = { dx: 0, dy: 0, wheel: 0, b: [false, false, false], hit: [false, false, false] };
    this.locked = false; this.el = el; this.mx = 0; this.my = 0; this.inView = false;
    addEventListener('keydown', (e) => {
      if (e.target && (e.target.getAttribute?.('role') === 'slider')) return;
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Backquote'].includes(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.hits.add(e.code);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.mouse.b = [false, false, false]; });
    // works with pointer lock, and falls back to plain cursor motion where the frame refuses the lock
    addEventListener('mousemove', (e) => { this.mouse.dx += e.movementX || 0; this.mouse.dy += e.movementY || 0; this.mx = (e.clientX / innerWidth) * 2 - 1; this.my = (e.clientY / innerHeight) * 2 - 1; this.inView = e.target === el; });
    el.addEventListener('mouseleave', () => { this.inView = false; });
    el.addEventListener('mousedown', (e) => { this.mouse.b[e.button] = true; this.mouse.hit[e.button] = true; });
    addEventListener('mouseup', (e) => { this.mouse.b[e.button] = false; });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('wheel', (e) => { this.mouse.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; });
  }
  lock() { /* the cursor stays free: it steers, aims and operates the cockpit panel */ }
  down(c) { return this.keys.has(c); }
  hit(c) { return this.hits.has(c); }
  axis(neg, pos) { return (this.down(pos) ? 1 : 0) - (this.down(neg) ? 1 : 0); }
  endFrame() { this.hits.clear(); this.mouse.dx = this.mouse.dy = 0; this.mouse.wheel = 0; this.mouse.hit = [false, false, false]; }
}
