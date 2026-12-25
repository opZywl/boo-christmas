// Keyboard, mouse-follow, touch and gamepad → one move vector + a few edge-triggered actions.
import * as THREE from 'three';
import { clamp } from './utils.js';
import { view } from './view.js';

const MOVE_KEYS = {
  KeyW: [0, 1], ArrowUp: [0, 1],
  KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

export class Input {
  /** @param opts.stick optional element for the on-screen thumb-stick (touch screens) */
  constructor(surface, opts = {}) {
    this.surface = surface;
    this.keys = new Set();
    this.move = new THREE.Vector2();
    this.pointer = { x: 0, y: 0, active: false, touch: false, id: -1 };
    this.taps = new Map(); // pointerId → where/when a finger went down (a quick lift is a tap)
    this.booAt = null;
    this.mode = 'pointer'; // pointer | keys | pad | stick
    this.enabled = true;
    this.events = { boo: false, pause: false, mute: false, any: false, photo: false, globe: false, wreath: false, ok: false, back: false, start: false };
    this.look = new THREE.Vector2(); // pointer in -1..1, for the ghost's eyes on the title screen
    this.onGlobe = null; // optional (x, y) => boolean: is this screen point on the minimap?
    this.pad = { x: 0, y: 0, mag: 0, boo: false, use: false, start: false, ok: false, back: false, nx: 0, ny: 0 };
    this.padActive = false;
    this.nav = null;
    // Touch screens get a thumb-stick (see .stick in the CSS). A touch that begins on it steers
    // like a joystick, measured from where the thumb went down; a touch anywhere else on the
    // screen still steers toward the finger, as before. So both ways work, with nothing to set.
    this.stick = { el: opts.stick || null, id: -1, ox: 0, oy: 0, x: 0, y: 0, hx: 0, hy: 0, reach: 40 };
    this._wireStick();

    window.addEventListener('keydown', (e) => {
      this.padActive = false;
      const on = e.target instanceof Element ? e.target : document.body;
      if (on.closest('input, textarea')) return;
      const way = MOVE_KEYS[e.code];
      if (way && e.code.startsWith('Arrow')) { this.nav = { x: way[0], y: -way[1] }; e.preventDefault(); }
      if (e.repeat || on.closest('[data-keep-tab]')) return;
      const confirm = e.code === 'Space' || e.code === 'Enter';
      if (confirm && on.closest('button, a[href]')) return;
      this.events.any = true;
      if (way) { this.keys.add(e.code); this.mode = 'keys'; e.preventDefault(); return; }
      if (confirm) { this.events.boo = true; this.booAt = null; e.preventDefault(); }
      else if (e.code === 'Escape' || e.code === 'KeyP') this.events.pause = true;
      else if (e.code === 'KeyM') this.events.mute = true;
      else if (e.code === 'KeyH') this.events.photo = true;
      else if (e.code === 'KeyG') this.events.globe = true;
      else if (e.code === 'KeyE') this.events.wreath = true;
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    const letGo = () => { this.pointer.active = false; this.pointer.id = -1; this.taps.clear(); this._dropStick(); };
    window.addEventListener('blur', () => { this.keys.clear(); letGo(); });

    // The mouse steers from anywhere in the window (the HUD's buttons shouldn't interrupt it), so
    // moves are heard on the window. A touch only steers if it began on the play surface: the first
    // finger down is the steering finger, and any other finger is just a tap.
    window.addEventListener('pointermove', (e) => {
      const p = this.pointer;
      if (e.pointerId === this.stick.id) { this._moveStick(e.clientX, e.clientY); return; }
      if (e.pointerType === 'mouse') {
        if (Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y) > 3) { this.mode = 'pointer'; this.padActive = false; }
        p.active = true; p.touch = false; p.id = -1;
      } else {
        const tap = this.taps.get(e.pointerId);
        if (tap) { tap.lx = e.clientX; tap.ly = e.clientY; }
        if (e.pointerId !== p.id) return;
      }
      p.x = e.clientX; p.y = e.clientY;
      this.look.set((e.clientX / view.w) * 2 - 1, -((e.clientY / view.h) * 2 - 1));
    });
    surface.addEventListener('pointerdown', (e) => {
      const p = this.pointer;
      this.events.any = true;
      this.padActive = false;
      const globe = !!(this.onGlobe && this.onGlobe(e.clientX, e.clientY));
      if (e.pointerType === 'mouse') {
        p.x = e.clientX; p.y = e.clientY;
        if (e.button === 0) this._tap(globe, e);
        return;
      }
      this.taps.set(e.pointerId, { t: performance.now(), x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, globe });
      if (!globe && p.id === -1) {
        p.id = e.pointerId; p.touch = true; p.active = true; this.mode = 'pointer';
        p.x = e.clientX; p.y = e.clientY;
      }
      try { surface.setPointerCapture(e.pointerId); } catch (_) { /* fine */ }
    });
    const up = (e) => {
      if (e.pointerType === 'mouse') return;
      const p = this.pointer;
      const tap = this.taps.get(e.pointerId);
      this.taps.delete(e.pointerId);
      // a quick tap is a BOO (or, on the minimap, a zoom)
      if (tap && e.type === 'pointerup' && performance.now() - tap.t < 220 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 14) {
        this._tap(tap.globe, e);
      }
      if (e.pointerId !== p.id) return;
      p.active = false; p.id = -1;
      for (const [id, other] of this.taps) {
        if (other.globe) continue;
        p.id = id; p.x = other.lx; p.y = other.ly; p.active = true;
        break;
      }
    };
    surface.addEventListener('pointerup', up);
    surface.addEventListener('pointercancel', up);
    // the mouse leaving the window altogether lets go of the reins
    document.documentElement.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') this.pointer.active = false; });
    document.addEventListener('mouseleave', () => { if (!this.pointer.touch) this.pointer.active = false; });
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  _tap(globe, e) {
    this.events[globe ? 'globe' : 'boo'] = true;
    if (!globe) this.booAt = { x: e.clientX, y: e.clientY };
  }

  // ---------------------------------------------------------------- the thumb-stick

  _wireStick() {
    const s = this.stick, el = s.el;
    if (!el) return;
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' || s.id !== -1) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      s.id = e.pointerId;
      s.hx = r.left + r.width / 2; s.hy = r.top + r.height / 2; // where the stick lives
      s.ox = s.x = e.clientX; s.oy = s.y = e.clientY; // it re-centres under the thumb: no lurch on touching it
      s.reach = r.width * 0.24; // how far the knob travels for full speed
      this.events.any = true;
      try { el.setPointerCapture(e.pointerId); } catch (_) { /* fine */ }
      el.classList.add('held');
      this._drawStick();
    });
    const end = (e) => { if (e.pointerId === s.id) this._dropStick(); };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  _moveStick(x, y) {
    const s = this.stick;
    s.x = x; s.y = y;
    // push past the rim and the whole stick comes along, so changing direction never needs a long reach back
    const dx = x - s.ox, dy = y - s.oy, d = Math.hypot(dx, dy);
    if (d > s.reach) { s.ox = x - (dx / d) * s.reach; s.oy = y - (dy / d) * s.reach; }
    this._drawStick();
  }

  _dropStick() {
    const s = this.stick;
    if (s.id === -1) return;
    s.id = -1;
    s.x = s.ox = s.hx; s.y = s.oy = s.hy;
    if (s.el) { s.el.classList.remove('held'); this._drawStick(); }
  }

  _drawStick() {
    const s = this.stick, st = s.el.style;
    st.setProperty('--bx', (s.ox - s.hx).toFixed(1) + 'px');
    st.setProperty('--by', (s.oy - s.hy).toFixed(1) + 'px');
    st.setProperty('--kx', (s.x - s.hx).toFixed(1) + 'px');
    st.setProperty('--ky', (s.y - s.hy).toFixed(1) + 'px');
  }

  /** Read-and-clear an edge-triggered action. */
  take(name) {
    const v = this.events[name];
    this.events[name] = false;
    return v;
  }

  takeNav() {
    const n = this.nav;
    this.nav = null;
    return n;
  }

  poll() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const was = this.pad;
    const now = { x: 0, y: 0, mag: 0, boo: false, use: false, start: false, ok: false, back: false, nx: 0, ny: 0 };
    let dx = 0, dy = 0;
    for (const pad of pads) {
      if (!pad) continue;
      const down = (i) => !!(pad.buttons[i] && pad.buttons[i].pressed);
      const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0, mag = Math.hypot(ax, ay);
      if (mag > now.mag) { now.mag = mag; now.x = ax; now.y = ay; }
      now.ok = now.ok || down(0);
      now.back = now.back || down(1);
      now.use = now.use || down(2) || down(3);
      now.start = now.start || down(9);
      dx += (down(15) ? 1 : 0) - (down(14) ? 1 : 0);
      dy += (down(13) ? 1 : 0) - (down(12) ? 1 : 0);
    }
    now.boo = now.ok || now.back;
    if (now.mag <= 0.22 && (dx || dy)) { now.mag = 1; now.x = dx / Math.hypot(dx, dy); now.y = dy / Math.hypot(dx, dy); }
    const push = now.mag > (was.nx || was.ny ? 0.35 : 0.6);
    if (push) {
      if (Math.abs(now.x) > Math.abs(now.y)) now.nx = Math.sign(now.x);
      else now.ny = Math.sign(now.y);
      if (now.nx !== was.nx || now.ny !== was.ny) this.nav = { x: now.nx, y: now.ny };
    }
    if (now.boo && !was.boo) { this.events.boo = true; this.booAt = null; }
    if (now.use && !was.use) this.events.wreath = true;
    if (now.start && !was.start) this.events.start = true;
    if (now.ok && !was.ok) this.events.ok = true;
    if (now.back && !was.back) this.events.back = true;
    if (now.boo || now.use || now.start || push) this.padActive = true;
    if ((now.boo && !was.boo) || (now.use && !was.use) || (now.start && !was.start)) this.events.any = true;
    this.pad = now;
  }

  /**
   * @param ox, oy  where pointer steering is measured from, in CSS pixels (the middle of the screen,
   *                which is where the camera keeps the ghost)
   */
  update(ox, oy) {
    const m = this.move.set(0, 0);
    if (!this.enabled) return m;

    if (this.pad.mag > 0.22) {
      this.mode = 'pad';
      return m.set(this.pad.x, -this.pad.y).multiplyScalar(Math.min(1, (this.pad.mag - 0.2) / 0.7) / this.pad.mag);
    }
    if (this.mode === 'pad') return m;

    // the thumb-stick, while a thumb is on it
    const s = this.stick;
    if (s.id !== -1) {
      this.mode = 'stick';
      const dx = (s.x - s.ox) / s.reach, dy = -(s.y - s.oy) / s.reach, d = Math.hypot(dx, dy);
      const dead = 0.16;
      if (d > dead) {
        const mag = Math.min(1, (d - dead) / (1 - dead));
        m.set((dx / d) * mag, (dy / d) * mag);
      }
      return m;
    }
    if (this.mode === 'stick') this.mode = 'pointer';

    if (this.mode === 'keys') {
      for (const code of this.keys) {
        const d = MOVE_KEYS[code];
        if (d) { m.x += d[0]; m.y += d[1]; }
      }
      if (m.lengthSq() > 1) m.normalize();
      return m;
    }

    // pointer-follow: steer toward the cursor, faster the further it is from the middle
    const p = this.pointer;
    if (p.active) {
      const dx = p.x - ox, dy = -(p.y - oy);
      const dist = Math.hypot(dx, dy);
      const dead = p.touch ? 18 : 30;
      const full = Math.min(view.w, view.h) * (p.touch ? 0.16 : 0.2);
      if (dist > dead) {
        const mag = clamp((dist - dead) / Math.max(1, full - dead));
        m.set((dx / dist) * mag, (dy / dist) * mag);
      }
    }
    return m;
  }
}
