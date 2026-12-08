// Clickable cockpit control panel: switches, guarded switches, push buttons, levers, sliders, selectors.
// Each vehicle returns a spec from panelSpec(); the panel reads state with get() and writes with set().
export class Panel {
  constructor(g, el) {
    this.g = g; this.el = el; this.items = []; this.t = 0; this.open = true;
    el.addEventListener('mousedown', (e) => e.stopPropagation());
    // never keep keyboard focus on a panel control: Space/Enter belong to the vehicle
    el.addEventListener('click', () => setTimeout(() => { const a = document.activeElement; if (a && a !== document.body && a.getAttribute('role') !== 'slider') a.blur(); }), true);
    el.addEventListener('pointerup', () => setTimeout(() => { const a = document.activeElement; if (a && a.blur) a.blur(); }));
  }
  build(v) {
    const el = this.el; el.innerHTML = ''; this.items = []; this.v = v;
    if (!v || !v.panelSpec) { el.hidden = true; return; }
    el.hidden = !this.open;
    const spec = v.panelSpec();
    const head = document.createElement('div'); head.className = 'p-head';
    head.innerHTML = '<span class="p-title"></span><span class="p-hint">Click switches · drag levers · <b>`</b> hides</span><button type="button" class="p-x">Hide</button>';
    head.querySelector('.p-x').addEventListener('click', () => this.toggle());
    head.querySelector('.p-title').textContent = v.name;
    el.appendChild(head);
    // big machines group their sections into tabs
    const tabs = [...new Set(spec.map((x) => x.tab).filter(Boolean))]; this.secEls = [];
    el.classList.toggle('p-tabbed', tabs.length > 0);
    if (tabs.length) {
      if (!tabs.includes(this.tab)) this.tab = tabs[0];
      const bar = document.createElement('div'); bar.className = 'p-tabs'; this.tabBtns = [];
      for (const t of tabs) { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.addEventListener('click', () => { this.g.audio.init(); this.g.audio.beep(1800, 0.02, 0.05, 'square'); this.showTab(t); }); bar.appendChild(b); this.tabBtns.push(b); }
      head.insertBefore(bar, head.querySelector('.p-hint'));
    }
    const body = document.createElement('div'); body.className = 'p-body'; el.appendChild(body);
    body.addEventListener('wheel', (e) => { if (body.scrollWidth > body.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { body.scrollLeft += e.deltaY; e.preventDefault(); e.stopPropagation(); } }, { passive: false });
    if (v.checklist) {
      const cl = document.createElement('div'); cl.className = 'p-sec p-check';
      cl.innerHTML = '<h3>Procedure</h3><ol></ol>'; body.appendChild(cl); this.checkEl = cl.querySelector('ol');
    } else this.checkEl = null;
    for (const sec of spec) {
      const s = document.createElement('div'); s.className = 'p-sec';
      const h = document.createElement('h3'); h.textContent = sec.title; s.appendChild(h);
      const row = document.createElement('div'); row.className = 'p-row'; s.appendChild(row);
      for (const it of sec.items) row.appendChild(this.make(it));
      body.appendChild(s); if (sec.tab) { s.dataset.tab = sec.tab; this.secEls.push(s); }
    }
    if (tabs.length) this.showTab(this.tab);
    this.update(true);
  }
  make(it) {
    const w = document.createElement('div'); w.className = 'ctl ctl-' + it.t;
    const lab = document.createElement('label'); lab.textContent = it.label;
    const audio = this.g.audio;
    const click = () => { audio.init(); audio.beep(2400, 0.015, 0.05, 'square'); };
    if (it.t === 'switch') {
      const b = document.createElement('button'); b.className = 'sw'; b.type = 'button';
      b.innerHTML = '<span class="lamp"></span><span class="tog"></span><span class="st"></span>';
      if (it.guard) { const gd = document.createElement('span'); gd.className = 'guard'; b.appendChild(gd); }
      let guardOpen = false;
      b.addEventListener('click', () => {
        click();
        if (it.guard && !guardOpen && !it.get()) { guardOpen = true; b.classList.add('open'); setTimeout(() => { guardOpen = false; b.classList.remove('open'); }, 4000); return; }
        it.set(!it.get()); guardOpen = false; b.classList.remove('open'); this.update(true);
      });
      w.append(lab, b); it.ref = { b, st: b.querySelector('.st') };
    } else if (it.t === 'button') {
      const b = document.createElement('button'); b.className = 'pb'; b.type = 'button'; b.innerHTML = '<span class="lamp"></span><span class="cap"></span>';
      b.querySelector('.cap').textContent = it.cap || it.label;
      if (it.hold) {
        const down = (e) => { e.preventDefault(); click(); it.act(true); b.classList.add('down'); };
        const up = () => { if (b.classList.contains('down')) { it.act(false); b.classList.remove('down'); } };
        b.addEventListener('pointerdown', down); addEventListener('pointerup', up); b.addEventListener('pointerleave', up);
      } else b.addEventListener('click', () => { click(); it.act(); this.update(true); });
      w.append(lab, b); it.ref = { b };
    } else if (it.t === 'lever' || it.t === 'hslider') {
      const horiz = it.t === 'hslider';
      const track = document.createElement('div'); track.className = 'track'; track.setAttribute('role', 'slider'); track.tabIndex = 0;
      const knob = document.createElement('div'); knob.className = 'knob'; track.appendChild(knob);
      for (const d of it.detents || []) { const m = document.createElement('i'); m.className = 'det'; const f = (d - it.min) / (it.max - it.min); m.style[horiz ? 'left' : 'bottom'] = f * 100 + '%'; track.appendChild(m); }
      const val = document.createElement('span'); val.className = 'val';
      const setFrom = (e) => {
        const r = track.getBoundingClientRect();
        let f = horiz ? (e.clientX - r.left) / r.width : 1 - (e.clientY - r.top) / r.height; f = Math.min(1, Math.max(0, f));
        let v = it.min + f * (it.max - it.min);
        for (const d of it.detents || []) if (Math.abs(v - d) < (it.max - it.min) * 0.035) v = d;
        if (it.step) v = Math.round(v / it.step) * it.step;
        it.set(v); this.update(true);
      };
      track.addEventListener('pointerdown', (e) => { e.preventDefault(); this.g.audio.init(); track.setPointerCapture(e.pointerId); setFrom(e); track.onpointermove = setFrom; });
      track.addEventListener('pointerup', (e) => { track.onpointermove = null; try { track.releasePointerCapture(e.pointerId); } catch (_) { /* already released */ } });
      track.addEventListener('keydown', (e) => { const k = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (k) { e.preventDefault(); e.stopPropagation(); it.set(Math.min(it.max, Math.max(it.min, it.get() + k * (it.step || (it.max - it.min) / 20)))); this.update(true); } });
      w.append(lab, track, val); it.ref = { track, knob, val, horiz };
    } else if (it.t === 'select') {
      const box = document.createElement('div'); box.className = 'sel' + (it.vertical ? ' vert' : '');
      it.ref = { opts: [] };
      it.options.forEach((o, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = o; b.addEventListener('click', () => { click(); it.set(i); this.update(true); }); box.appendChild(b); it.ref.opts.push(b); });
      w.append(lab, box);
    } else if (it.t === 'pips') {
      const box = document.createElement('div'); box.className = 'pips'; it.ref = { cols: [] };
      it.cols.forEach((c, ci) => {
        const col = document.createElement('div'); col.className = 'pcol'; const cells = [];
        for (let k = 4; k >= 1; k--) { const b = document.createElement('button'); b.type = 'button'; b.addEventListener('click', () => { click(); it.set(c.key, k); this.update(true); }); col.appendChild(b); cells.unshift(b); }
        const nm = document.createElement('span'); nm.textContent = c.label; col.appendChild(nm); box.appendChild(col); it.ref.cols.push({ cells, key: c.key });
      });
      w.append(lab, box);
    } else if (it.t === 'gauge') {
      const g = document.createElement('div'); g.className = 'gauge'; g.innerHTML = '<div class="gbar"><i></i></div><span class="gv"></span>';
      w.append(lab, g); it.ref = { fill: g.querySelector('i'), v: g.querySelector('.gv') };
    }
    if (it.title) w.title = it.title;
    this.items.push(it);
    return w;
  }
  update(force) {
    if (!this.v || this.el.hidden) return;
    this.t += 1; if (!force && this.t % 5) return;
    for (const it of this.items) {
      const r = it.ref; if (!r) continue;
      if (it.t === 'switch') { const on = !!it.get(); r.b.classList.toggle('on', on); r.st.textContent = on ? (it.on || 'ON') : (it.off || 'OFF'); r.b.classList.toggle('warn', !!(it.warn && it.warn())); }
      else if (it.t === 'button') { const l = it.lamp ? it.lamp() : 0; r.b.dataset.lamp = l === true ? 'on' : l || ''; if (it.disabled) r.b.disabled = !!it.disabled(); }
      else if (it.t === 'lever' || it.t === 'hslider') {
        const v = it.get(), f = (v - it.min) / (it.max - it.min);
        r.knob.style[r.horiz ? 'left' : 'bottom'] = f * 100 + '%'; r.val.textContent = it.fmt ? it.fmt(v) : v.toFixed(0); r.track.setAttribute('aria-valuenow', String(v));
      } else if (it.t === 'select') { const cur = it.get(); r.opts.forEach((b, i) => { b.classList.toggle('on', i === cur); b.disabled = it.allowed ? !it.allowed(i) : false; }); }
      else if (it.t === 'pips') { const P = it.get(); r.cols.forEach((c) => c.cells.forEach((b, i) => b.classList.toggle('on', i < P[c.key]))); }
      else if (it.t === 'gauge') { const v = it.get(); r.fill.style.width = Math.max(0, Math.min(1, v)) * 100 + '%'; r.v.textContent = it.fmt ? it.fmt(v) : Math.round(v * 100) + '%'; r.fill.classList.toggle('hot', !!(it.hot && it.hot(v))); }
    }
    if (this.checkEl && this.v.checklist) {
      const list = this.v.checklist(); const html = list.map(([t, ok]) => `<li class="${ok ? 'ok' : ''}">${esc(t)}</li>`).join('');
      if (html !== this._ck) { this.checkEl.innerHTML = html; this._ck = html; }
    }
  }
  showTab(t) {
    this.tab = t; for (const s of this.secEls) s.hidden = s.dataset.tab !== t;
    for (const b of this.tabBtns || []) b.classList.toggle('on', b.textContent === t);
  }
  toggle() { this.open = !this.open; this.el.hidden = !this.open || !this.v; }
  height() { return this.el.hidden || this.el.classList.contains('fp') ? 0 : this.el.offsetHeight; }
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
