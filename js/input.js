// Klavye ve dokunmatik kol. Kol klavyede %10 adımlarla kayar.
const KEYS = { KeyD: 'doors', KeyB: 'bell', KeyC: 'camera', KeyH: 'lights', KeyV: 'wiper', KeyO: 'auto', KeyP: 'pause', Escape: 'pause', KeyM: 'sound', KeyN: 'music', KeyQ: 'left', ArrowLeft: 'left', KeyE: 'right', ArrowRight: 'right', KeyX: 'straight' };
const UP = new Set(['KeyW', 'ArrowUp']);
const DOWN = new Set(['KeyS', 'ArrowDown']);

export class Input {
  constructor(lever, actions) {
    this.held = new Set();
    this.value = -0.4;
    this.emergency = false;
    this.active = false;
    this.paused = false;
    this.actions = actions;
    addEventListener('keydown', (e) => this.key(e, true));
    addEventListener('keyup', (e) => this.key(e, false));
    addEventListener('blur', () => this.held.clear());
    const set = (e) => { const r = lever.getBoundingClientRect(); const v = 1 - 2 * ((e.clientY - r.top) / r.height); this.value = Math.abs(v) < 0.08 ? 0 : Math.max(-1, Math.min(1, v)); this.emergency = false; actions.manual(); };
    let dragging = false;
    lever.addEventListener('pointerdown', (e) => { dragging = true; lever.setPointerCapture(e.pointerId); set(e); });
    lever.addEventListener('pointermove', (e) => { if (dragging) set(e); });
    ['pointerup', 'pointercancel'].forEach((n) => lever.addEventListener(n, () => { dragging = false; }));
  }

  key(e, down) {
    if (!down) this.held.delete(e.code);
    if (!this.active || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Space' && e.target.closest?.('button, a')) return; // düğme kendi tuşunu alır
    if (this.paused) { if (down && !e.repeat && ['pause', 'sound'].includes(KEYS[e.code])) this.actions[KEYS[e.code]](); return; }
    const isLever = UP.has(e.code) || DOWN.has(e.code);
    if (isLever || e.code === 'Space') e.preventDefault();
    if (!down) return;
    if (isLever) { this.held.add(e.code); this.emergency = false; if (!e.repeat) this.nudge(UP.has(e.code) ? 0.1 : -0.1); return; }
    if (e.repeat) return;
    if (e.code === 'Space') { this.trip(); return; }
    if (KEYS[e.code]) this.actions[KEYS[e.code]]();
  }

  trip() { this.emergency = !this.emergency; if (this.emergency) this.value = -1; this.actions.manual(); }

  nudge(d) { this.value = Math.max(-1, Math.min(1, Math.round((this.value + d) * 20) / 20)); this.actions.manual(); }

  update(dt) {
    const dir = [...this.held].reduce((s, k) => s + (UP.has(k) ? 1 : -1), 0);
    if (dir) this.value = Math.max(-1, Math.min(1, this.value + dir * dt * 0.9));
    return { lever: Math.abs(this.value) < 0.04 ? 0 : this.value, emergency: this.emergency };
  }

  reset() { this.value = -0.4; this.emergency = false; this.held.clear(); }
}
