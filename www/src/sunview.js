// The view that opens only for a people building a ring round its sun: the sun and its family from outside, worlds
// being taken apart, the ring growing, and, once it is closed, what it is like to stand on it.
// Distances are squeezed and the ring is drawn some eight times as wide as it would be, or there would be nothing to see.

import { h } from './dom.js';
import { TAU, colours, dice, look, mix, ringStyle } from './culture.js';
import { arkPicture } from './hulls.js';
import { order, shades, tile } from './rings.js';
import { HomeWorld } from './homeworld.js';

const N = 224; // pieces the ring is drawn in
const R = 1.13; // its radius
const HOME = 0.95; // where the home world goes round, with room for its moons before the ring
const HALF = 0.085;
const SHADES = 18; // plates nearer the sun that make night on the ring
const SHADE_R = 0.46;
const NEAREST = 0.15; // as close as the camera goes to the home world
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const disc = (g, x, y, r) => { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU); };

/** Smooth noise that repeats every `w` across. */
function field(seed, w, hgt) {
  const r = dice(seed);
  const v = Float32Array.from({ length: w * (hgt + 1) }, () => r());
  return (x, y) => {
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [f, k] = [ease(x - i), ease(y - j)];
    const at = (a, b) => v[(((a % w) + w) % w) + Math.min(hgt, b) * w];
    return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - k) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * k;
  };
}
/** The land and seas on the inside, by day and by night, as two long strips. */
function country(clade, nation) {
  const [w, H] = [N * 18, 128];
  const { wet } = ringStyle(clade);
  const c = colours(clade, nation, 5);
  const rgb = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  const big = field(clade * 31 + nation, 150, 6);
  const mid = field(clade * 17 + 5, 420, 16);
  const fine = field(clade * 7 + 9, 1500, 48);
  const tone = field(clade * 3 + 2, 44, 3);
  const [deep, shoal, sand, green, wood, dry, rock, snow] = ['#16456e', '#3d93ad', '#dcc88e', mix('#6fa04a', c.roofs[0].mid, 0.12), '#2f6238', mix('#c4a45c', c.ground, 0.3), '#7d7468', '#f4f8fa'].map(rgb);
  const lamp = rgb(c.lamp);
  const make = () => { const e = document.createElement('canvas'); e.width = w; e.height = H; return e; };
  const [day, night] = [make(), make()];
  const [a, b] = [new ImageData(w, H), new ImageData(w, H)];
  const cut = wet ? 0.56 : 0.44;
  for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) {
    const [u, v] = [x / w, y / H];
    const e = big(u * 150, v * 6) * 0.55 + mid(u * 420, v * 16) * 0.3 + fine(u * 1500, v * 48) * 0.15;
    const warm = tone(u * 44, v * 3);
    const rim = Math.min(v, 1 - v);
    let p;
    let live = 0;
    if (rim < 0.055 + 0.03 * fine(u * 1500, v * 48)) p = rim < 0.03 ? snow : rock; // mountains heaped against the walls
    else if (e < cut) { const t = clamp((cut - e) * 9); p = shoal.map((q, i) => q + (deep[i] - q) * t); } else {
      const t = (e - cut) * 9;
      p = t < 0.12 ? sand : warm > 0.64 ? dry : t > 1.5 ? rock : warm < 0.4 ? wood : green;
      live = t > 0.1 && warm < 0.7 ? 1 : 0.15;
    }
    const s = 0.86 + 0.28 * fine(u * 1500 + 7, v * 48);
    const cloud = clamp((mid(u * 420 + 31, v * 16 + 3) * 0.6 + fine(u * 1500 + 50, v * 48) * 0.4 - 0.63) * 5);
    const o = (y * w + x) * 4;
    const lit = live * (fine(u * 1500 + 3, v * 48 + 1) > 0.62 ? 1 : 0) * ((x * 7 + y * 13) % 5 < 2 ? 1 : 0.25);
    for (let i = 0; i < 3; i++) { a.data[o + i] = (p[i] * s) * (1 - cloud) + 250 * cloud; b.data[o + i] = p[i] * 0.1 + [6, 10, 26][i] + lamp[i] * lit; }
    a.data[o + 3] = b.data[o + 3] = 255;
  }
  day.getContext('2d').putImageData(a, 0, 0); night.getContext('2d').putImageData(b, 0, 0);
  return { day, night, w, h: H };
}

export class SunView {
  #cam = { yaw: 0.6, pitch: 0.42, far: 4.5 };
  #home = { at: [HOME, 0, 0], turn: null };
  #planet = new HomeWorld();
  #asked = -1e9;
  /** The renderer's readings of the sky: see `Sim::env`. */
  env = null;
  #aim = null;
  #last = 0;
  #clock = 0;
  #shown = null;
  #strip = null;
  #flash = 0;
  /** `state()` gives the newest readings; `cat` is what the simulation says of itself. */
  constructor(cat, state, onclose, ask) {
    this.cat = cat; this.state = state; this.onclose = onclose; this.ask = ask; // for a new picture of the planet
    this.open = false;
    this.canvas = h('canvas', { tabindex: 0, 'aria-label': 'The sun and its worlds. Drag to turn, scroll to move nearer or farther.' });
    this.title = h('h2'); this.text = h('p'); this.meter = h('div'); this.stand = h('button', { onclick: () => this.#stand(!this.ground) });
    this.visit = h('button', { onclick: () => this.#visit() });
    this.kind = h('div.kind');
    this.root = h('div', { id: 'sun', hidden: true, role: 'dialog', 'aria-label': 'The ring round the sun' }, this.canvas, this.kind,
      h('div.sunbar', h('div', this.title, this.text, h('div.meter', this.meter)), h('div.sunkeys', this.visit, this.stand, h('button', { onclick: () => this.show(false) }, 'Back to the planet'))));
    document.body.append(this.root);
    this.root.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); this.show(false); } });
    let held = null;
    const c = this.canvas;
    c.onpointerdown = (e) => { held = [e.clientX, e.clientY]; c.setPointerCapture(e.pointerId); this.#aim = null; };
    c.onpointermove = (e) => { if (!held) return; const [dx, dy] = [e.clientX - held[0], e.clientY - held[1]]; held = [e.clientX, e.clientY]; if (this.ground) { this.look[0] = clamp(this.look[0] - dx * 0.004, -1.2, 1.2); this.look[1] = clamp(this.look[1] + dy * 0.004, 0.05, 1.45); } else { this.#cam.yaw += dx * 0.005; this.#cam.pitch = clamp(this.#cam.pitch + dy * 0.004, -1.45, 1.45); } };
    c.onpointerup = c.onpointercancel = () => { held = null; };
    c.addEventListener('wheel', (e) => { e.preventDefault(); this.#aim = null; if (!this.ground) this.#cam.far = clamp(this.#cam.far * Math.exp(e.deltaY * 0.001), NEAREST, 16); }, { passive: false });
    this.ground = false; this.look = [0, 0.27];
  }
  show(on, closing = false) {
    if (on === this.open) { if (closing) this.#close(); return; }
    this.open = on; this.root.hidden = !on;
    document.body.classList.toggle('sunlit', on);
    if (on) { this.#shown = null; this.ground = false; this.canvas.focus(); if (closing) this.#close(); else { this.#cam = { yaw: 0.6, pitch: 0.42, far: 9 }; this.#aim = { yaw: 0.6, pitch: 0.42, far: 4.5 }; } } else { this.kind.replaceChildren(); this.onclose?.(); }
    this.draw(performance.now(), Math.min(devicePixelRatio || 1, 2)); // at once, and not an empty screen until the next frame
  }
  /** The last piece goes in: a light runs round the ring, the camera draws back, and it is given its name. */
  #close() {
    this.#stand(false);
    this.#flash = performance.now();
    this.#cam = { yaw: 0.2, pitch: 0.1, far: 1.9 };
    this.#aim = { yaw: 1.5, pitch: 0.5, far: 4.6, slow: true };
    this.kind.replaceChildren(h('b', 'Type II'), h('span', 'Stellar civilization'));
  }
  /** How much of the camera's attention is on the home world: none from afar, all of it close by. */
  #near() { return 1 - ease((this.#cam.far - 0.7) / 1.1); }
  painted(data, width) { this.#planet.paint(data, width); }
  /** Fly to the home world, or back out to where the whole ring can be seen. */
  #visit() {
    if (this.#near() > 0.5) { this.#aim = { yaw: this.#cam.yaw, pitch: 0.42, far: 4.5 }; return; }
    // From the sunny side, a little to the left, and the short way round.
    const want = Math.atan2(this.#home.at[1], this.#home.at[0]) + Math.PI - 0.75;
    const yaw = this.#cam.yaw + ((((want - this.#cam.yaw + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
    this.#aim = { yaw, pitch: 0.3, far: 0.32 };
  }
  #stand(on) { this.ground = on; this.look = [0, 0.27]; }

  draw(now, ratio) {
    if (!this.open) return;
    const s = this.state();
    const c = this.canvas;
    const [w, hgt] = [Math.round(innerWidth * ratio), Math.round(innerHeight * ratio)];
    if (c.width !== w || c.height !== hgt) { c.width = w; c.height = hgt; }
    const g = c.getContext('2d');
    const dt = Math.min(0.1, (now - this.#last) / 1000);
    this.#last = now;
    this.#clock += matchMedia('(prefers-reduced-motion: reduce)').matches ? dt * 0.15 : dt;
    const [done, clade, nation, ruin] = s.hoops[2];
    this.#shown = this.#shown === null || Math.abs(done - this.#shown) > 0.3 ? done : this.#shown + clamp(done - this.#shown, -1, dt * 0.08);
    if (this.#strip?.key !== clade * 100 + nation) this.#strip = { key: clade * 100 + nation, ...country(clade || 11, nation), c: colours(clade || 11, nation, 5) };
    const f = { g, now, u: ratio, w, h: hgt, done: this.#shown, ruin, clade: clade || 11, nation, flag: this.cat.nations[nation % 12], family: this.cat.families[s.preset], lived: s.polities.length > 0 && !ruin, t: this.#clock };
    this.#words(s, f);
    if (now - this.#asked > 5000) { this.#asked = now; this.ask?.(); }
    // The camera goes round with the home world while it is there.
    const turn = f.family.home * 2.1 + 0.7 + this.#clock * 0.05;
    const gone = (turn - (this.#home.turn ?? turn)) * this.#near();
    this.#home = { at: [Math.cos(turn) * HOME, Math.sin(turn) * HOME, 0], turn };
    this.#cam.yaw += gone; if (this.#aim) this.#aim.yaw += gone;
    if (this.#aim) { const k = 1 - Math.exp(-dt * (this.#aim.slow ? 0.55 : 1.6)); for (const q of ['yaw', 'pitch', 'far']) this.#cam[q] += (this.#aim[q] - this.#cam[q]) * k; } else if (!this.ground) this.#cam.yaw += dt * 0.012 * (1 - this.#near());
    f.see = this.ground ? this.#from() : this.#outside();
    this.#stars(f);
    if (this.ground) this.#standing(f); else this.#system(f);
  }
  #words(s, f) {
    const whole = f.done >= 1 && !f.ruin;
    const who = s.polities.find((p) => p.id === f.nation)?.name;
    const title = f.ruin ? 'A broken ring round the sun' : whole ? 'Type II: a stellar civilization' : 'A ring round the sun';
    const next = f.family.worlds.filter((x) => x.from < f.done && x.to > f.done).map((x) => x.name);
    const text = f.ruin ? 'Nobody is left to fly it. It drifts, and its pieces catch the light.' : whole ? `All the light of the sun falls on somebody. There is room here for three million worlds${who ? `, and the ${who} have begun with one` : ''}.` : next.length ? `Being taken apart: ${next.join(' and ')}.` : 'The first machines are on their way out.';
    if (this.said !== title + text) { this.said = title + text; this.title.textContent = title; this.text.textContent = text; }
    this.meter.style.width = `${f.done * 100}%`;
    this.visit.hidden = this.ground; this.visit.textContent = this.#near() > 0.5 ? 'See the whole ring' : 'See the home world';
    this.stand.hidden = !(f.done >= 1); this.stand.textContent = this.ground ? 'See it from outside' : 'Stand on the ring';
  }

  // ---------- where things are on the screen ----------
  #lens(eye, ahead, up, fov) {
    const side = unit(cross(ahead, up));
    const top = cross(side, ahead);
    return (p, { w, h: hgt }) => { const d = sub(p, eye); const z = dot(d, ahead); const k = (Math.max(w, hgt * 1.3) * fov) / z; return [w / 2 + dot(d, side) * k, hgt / 2 - dot(d, top) * k, z, k]; };
  }
  #outside() {
    const { yaw, pitch, far } = this.#cam;
    const off = [Math.cos(yaw) * Math.cos(pitch) * far, Math.sin(yaw) * Math.cos(pitch) * far, Math.sin(pitch) * far];
    const near = this.#near();
    const eye = off.map((v, i) => v + this.#home.at[i] * near);
    this.eye = eye;
    return this.#lens(eye, unit(off.map((v) => -v)), [0, 0, 1], 0.95);
  }
  /** Standing on the inside and looking along the ring: `look` is how far to the side and how far up. */
  #from() {
    const [turn, up] = this.look;
    const eye = [R - 0.004, 0, 0];
    this.eye = eye;
    const [ahead, over, side] = [[0, 1, 0], [-1, 0, 0], [0, 0, 1]];
    const flat = ahead.map((v, i) => v * Math.cos(turn) + side[i] * Math.sin(turn));
    const dir = unit(flat.map((v, i) => v * Math.cos(up) + over[i] * Math.sin(up)));
    return this.#lens(eye, dir, over.map((v, i) => v * Math.cos(up) - flat[i] * Math.sin(up)), 0.62);
  }

  #stars({ g, w, h: hgt }) {
    const sky = g.createLinearGradient(0, 0, w, hgt);
    sky.addColorStop(0, '#05060f'); sky.addColorStop(0.5, '#0b0b1c'); sky.addColorStop(1, '#06070f');
    g.fillStyle = sky; g.fillRect(0, 0, w, hgt);
    const r = dice(77);
    const drift = this.ground ? this.look[0] * 400 : this.#cam.yaw * 260;
    for (let i = 0; i < 420; i++) { const [a, b, c] = [r(), r(), r()]; g.globalAlpha = 0.25 + 0.75 * c * c; g.fillStyle = c > 0.9 ? '#ffd9a8' : c < 0.1 ? '#a8c8ff' : '#ffffff'; const s = (0.5 + 1.3 * c * c) * (w / 1600 + 0.4); g.fillRect((((a * w + drift) % w) + w) % w, b * hgt, s, s); }
    g.globalAlpha = 1;
  }

  // ---------- the ring ----------
  /** In this people's own order, which pieces of the ring are there yet. */
  #built(f, i) {
    if (f.ruin && (((i * 29) % N) / N) < f.ruin * 0.8) return 0;
    if (f.done >= 1) return 1;
    const go = clamp((f.done - 0.1) / 0.88);
    const slots = 32; const each = N / slots;
    const s = Math.floor(i / each);
    const when = order(ringStyle(f.clade).gather, s, slots) * 0.8;
    const k = clamp((go - when) / 0.2);
    return (i % each) / each < k ? 1 : 0;
  }
  #piece(i, f) {
    const wob = f.ruin ? ((((i / 7) | 0) * 13) % 9 - 4) * 0.02 * f.ruin : 0;
    return [i, i + 1].map((j) => { const a = (j * TAU) / N; return [[Math.cos(a) * R, Math.sin(a) * R, -HALF + wob], [Math.cos(a) * R, Math.sin(a) * R, HALF + wob]]; });
  }
  /** How much of a shade's night lies on the ring at angle `a`. */
  #night(a, t) { const x = ((((a - t * 0.03) * SHADES) / TAU) % 1 + 1) % 1; return ease((0.21 - Math.abs(x - 0.5)) / 0.04); }
  #segment(f, i, fog = 0) {
    const { g, see, u } = f;
    const [[a0, a1], [b0, b1]] = this.#piece(i, f);
    const p = [a0, a1, b0, b1].map((q) => see(q, f));
    if (p.some((q) => q[2] < 0.012)) return;
    if (!p.some((q) => q[0] > -f.w && q[0] < f.w * 2 && q[1] > -f.h * 2 && q[1] < f.h * 2)) return;
    const mid = ((i + 0.5) * TAU) / N;
    const inward = [-Math.cos(mid), -Math.sin(mid), 0];
    const inside = dot(inward, sub(this.eye, [Math.cos(mid) * R, Math.sin(mid) * R, 0])) > 0;
    const quad = (lo, hi, grow = 0) => {
      const e = (x, y, t) => [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t];
      const [A, B, C, D] = [e(p[0], p[1], lo), e(p[2], p[3], lo), e(p[2], p[3], hi), e(p[0], p[1], hi)];
      const [ex, ey] = [(B[0] - A[0]) * grow, (B[1] - A[1]) * grow];
      g.moveTo(A[0] - ex, A[1] - ey); g.lineTo(B[0] + ex, B[1] + ey); g.lineTo(C[0] + ex, C[1] + ey); g.lineTo(D[0] - ex, D[1] - ey); g.closePath();
    };
    if (inside) {
      const s = this.#strip;
      const sw = s.w / N;
      const dark = f.ruin ? 0 : this.#night(mid, f.t);
      const lay = (img, alpha) => {
        g.save(); g.globalAlpha = alpha; g.beginPath(); quad(0, 1, 0.03); g.clip();
        // One slanted picture for each half, which is close enough for pieces this small.
        g.transform((p[2][0] - p[0][0]) / sw, (p[2][1] - p[0][1]) / sw, ((p[1][0] + p[3][0] - p[0][0] - p[2][0]) / 2) / s.h, ((p[1][1] + p[3][1] - p[0][1] - p[2][1]) / 2) / s.h, p[0][0], p[0][1]);
        g.drawImage(img, i * sw, 0, Math.min(sw + 1, s.w - i * sw), s.h, -0.3, -3, sw + 1.3, s.h + 6);
        g.restore();
      };
      if (dark < 1) lay(s.day, 1);
      if (dark > 0) lay(s.night, dark);
      if (f.ruin) { g.fillStyle = `rgba(70,60,55,${0.55 * f.ruin + 0.2})`; g.beginPath(); quad(0, 1, 0.02); g.fill(); }
      g.fillStyle = '#dfe9ee'; g.beginPath(); quad(-0.035, 0.004, 0.03); quad(0.996, 1.035, 0.03); g.fill();
      if (fog) { g.fillStyle = `rgba(150,196,232,${fog})`; g.beginPath(); quad(-0.04, 1.04, 0.03); g.fill(); }
    } else {
      const paint = shades(this.#strip.c);
      const hull = ringStyle(f.clade).hull;
      g.fillStyle = '#141b26'; g.beginPath(); quad(-0.05, 1.05, 0.03); g.fill();
      for (let r = 0; r < 5; r++) { const k = tile(hull, i, r); g.fillStyle = k === 5 ? (f.lived ? paint[5] : '#3a3d44') : mix(paint[k], '#0c1220', f.ruin ? 0.7 : 0.42); g.beginPath(); quad(r * 0.2 + 0.015, r * 0.2 + 0.185); g.fill(); }
      g.fillStyle = f.flag; g.globalAlpha = 0.8; g.beginPath(); quad(-0.05, -0.01, 0.03); g.fill(); g.globalAlpha = 1;
      if (f.lived) { g.fillStyle = '#ffe9b8'; const q = p[0]; for (let k = 0; k < 3; k++) { const t = ((i * 7 + k * 31) % 19) / 19; g.fillRect(q[0] + (p[1][0] - q[0]) * t, q[1] + (p[1][1] - q[1]) * t, u, u); } }
    }
    // Closing: a white light runs round it both ways.
    const since = (f.now - this.#flash) / 1000;
    if (this.#flash && since < 9) { const far = Math.abs(((mid + Math.PI) % TAU) - Math.PI) / Math.PI; const k = Math.exp(-(((since / 5 - far) * 7) ** 2)) + (since > 5 ? Math.max(0, 0.5 - (since - 5) / 5) : 0); if (k > 0.02) { g.fillStyle = `rgba(255,255,240,${clamp(k)})`; g.beginPath(); quad(-0.06, 1.06, 0.03); g.fill(); } }
  }

  #sun({ g, see, now, u }, f) {
    const [x, y, z, k] = see([0, 0, 0], f);
    if (z <= 0) return;
    const r = Math.max(6 * u, k * 0.12);
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const [m, c0, c1] of [[9, 'rgba(255,170,80,.22)', 'rgba(255,120,40,0)'], [4, 'rgba(255,205,120,.5)', 'rgba(255,150,60,0)'], [1.9, 'rgba(255,240,200,.9)', 'rgba(255,190,90,0)']]) { const q = r * m * (1 + 0.02 * Math.sin(now / 700 + m)); const l = g.createRadialGradient(x, y, r * 0.4, x, y, q); l.addColorStop(0, c0); l.addColorStop(1, c1); g.fillStyle = l; disc(g, x, y, q); g.fill(); }
    g.restore();
    const b = g.createRadialGradient(x - r * 0.2, y - r * 0.2, 0, x, y, r); b.addColorStop(0, '#ffffff'); b.addColorStop(0.65, '#fff3cf'); b.addColorStop(1, '#ffc95e'); g.fillStyle = b; disc(g, x, y, r); g.fill();
  }

  // ---------- from outside ----------
  #system(f) {
    const { g, see, u, family, done, t } = f;
    const home = family.worlds[family.home];
    // Farther orbits are drawn in, so that all of them fit.
    const out = (au) => { const a = au / home.au; return a < 1 ? 0.3 + 0.7 * a : a ** 0.52 * 1.06; };
    this.sunAt = see([0, 0, 0], f);
    const things = [];
    const goals = [];
    for (let k = 0; k < 8; k++) goals.push(((k + 0.5) * TAU) / 8);
    family.worlds.forEach((p, i) => {
      const r = i === family.home ? HOME : out(p.au);
      const a = i * 2.1 + 0.7 + (t * 0.05) / r ** 1.5;
      const left = 1 - ease((done - p.from) / (p.to - p.from));
      const here = i === family.home;
      const at = here ? this.#home.at : [Math.cos(a) * r, Math.sin(a) * r, 0];
      const taking = done > p.from && done < p.to && !f.ruin;
      if (p.sort === 'belt') { this.#belt(f, r, left, things); if (left <= 0.01) return; } else {
        // Where it goes round, or went.
        g.strokeStyle = left > 0.02 ? '#8fa8d02e' : '#ffffff14'; g.lineWidth = u; g.setLineDash(left > 0.02 ? [] : [u * 3, u * 6]); g.beginPath();
        let pen = false; for (let q = 0; q <= 96; q++) { const [x, y, z] = see([Math.cos((q * TAU) / 96) * r, Math.sin((q * TAU) / 96) * r, 0], f); if (z < 0.05) { pen = false; continue; } if (pen) g.lineTo(x, y); else g.moveTo(x, y); pen = true; } g.stroke(); g.setLineDash([]);
        const v = see(at, f);
        if (here) things.push(...this.#planet.things(f, { at, size: 0.046 * p.size, name: p.name, eye: this.eye, env: this.env, stats: this.state(), nations: this.cat.nations }));
        else if (v[2] > 0.05) things.push([v[2], () => this.#world(f, p, v, left, taking, at)]);
      }
      if (taking) this.#stream(f, p, at, r, goals, things);
    });
    for (let i = 0; i < N; i++) if (this.#built(f, i)) { const a = ((i + 0.5) * TAU) / N; things.push([see([Math.cos(a) * R, Math.sin(a) * R, 0], f)[2], () => this.#segment(f, i)]); }
    // The plates that make night, hung on wires.
    const hung = f.ruin ? 0 : done >= 1 ? SHADES : Math.floor(clamp((done - 0.55) / 0.4) * SHADES);
    for (let k = 0; k < hung; k++) {
      const a = ((k + 0.5) * TAU) / SHADES + t * 0.03;
      const [d, z] = [0.066, HALF * 0.62];
      const q = [[-d, -z], [d, -z], [d, z], [-d, z]].map(([s, up]) => see([Math.cos(a + s) * SHADE_R, Math.sin(a + s) * SHADE_R, up], f));
      if (q.some((x) => x[2] < 0.05)) continue;
      const lit = Math.cos(a) * this.eye[0] + Math.sin(a) * this.eye[1] < SHADE_R * 1.0;
      things.push([q[0][2], () => { g.fillStyle = lit ? '#c98f3a' : '#080a12'; g.strokeStyle = lit ? '#ffe2a0' : '#5a6a8a'; g.lineWidth = u * 0.8; g.beginPath(); q.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fill(); g.stroke(); }]);
    }
    things.push([see([0, 0, 0], f)[2], () => this.#sun(f, f)]);
    if (done < 1 && !f.ruin) this.#yards(f, things);
    things.sort((a, b) => b[0] - a[0]).forEach((x) => x[1]());
  }
  #belt(f, r, left, things) {
    const { g, see, u, t } = f;
    const own = dice(11);
    for (let i = 0; i < 340; i++) {
      const [a, b, c, d] = [own(), own(), own(), own()];
      if (a > left) continue;
      const an = d * TAU + t * 0.025;
      const v = see([Math.cos(an) * r * (0.93 + 0.14 * b), Math.sin(an) * r * (0.93 + 0.14 * b), (c - 0.5) * 0.06], f);
      if (v[2] > 0.05) things.push([v[2], () => { g.fillStyle = c > 0.5 ? '#b9ab95' : '#83796c'; const s = Math.max(u * 0.9, v[3] * 0.003 * (0.5 + b * 1.6)); g.fillRect(v[0], v[1], s, s * 0.8); }]);
    }
  }
  #world({ g, u, now, flag }, p, [x, y, , k], left, taking) {
    if (left < 0.02) return;
    const r = Math.max(2.2 * u, k * 0.046 * p.size) * Math.cbrt(left);
    const [sx, sy] = this.sunAt ?? [x, y];
    const a = Math.atan2(sy - y, sx - x);
    const seen = p.sort === 'ringed' ? left : 0;
    const hoop = (front) => { for (const [m, c, al] of [[1.45, '#d9c79a', 0.6], [1.75, '#f1e6c6', 0.8], [2.1, '#b3a27c', 0.55]]) { g.strokeStyle = c; g.globalAlpha = al * seen; g.lineWidth = r * 0.24; g.beginPath(); g.ellipse(x, y, r * m, r * m * 0.3, -0.3, front ? 0 : Math.PI, front ? Math.PI : TAU); g.stroke(); } g.globalAlpha = 1; };
    if (seen > 0.05) hoop(false);
    g.save(); disc(g, x, y, r); g.clip();
    g.fillStyle = p.color; g.fillRect(x - r, y - r, r * 2, r * 2);
    if (p.sort === 'giant' || p.sort === 'ringed') for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? mix(p.color, '#ffffff', 0.35) : mix(p.color, '#6a3a20', 0.35); g.globalAlpha = 0.6; g.fillRect(x - r, y - r + (i * r * 2) / 9 + Math.sin(i * 3) * r * 0.04, r * 2, r * 0.13); }
    if (p.sort === 'giant') { g.globalAlpha = 0.9; g.fillStyle = '#b8553a'; g.beginPath(); g.ellipse(x + r * 0.3, y + r * 0.35, r * 0.24, r * 0.13, 0, 0, TAU); g.fill(); }
    if (p.sort === 'rock') { g.globalAlpha = 0.4; const o = dice(p.name.length * 9); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? mix(p.color, '#ffffff', 0.4) : mix(p.color, '#203020', 0.45); disc(g, x + (o() - 0.5) * 2 * r, y + (o() - 0.5) * 2 * r, r * (0.15 + 0.3 * o())); g.fill(); } }
    g.globalAlpha = 1;
    if (taking) {
      // Coming apart: it glows where it has been opened.
      const o = dice(p.name.length * 5 + 1);
      g.lineCap = 'round';
      for (let i = 0; i < 9; i++) { const b = o() * TAU; const q = o(); g.strokeStyle = i % 2 ? '#ff7a2a' : '#ffe08a'; g.globalAlpha = (1 - left) * 0.9 * (0.7 + 0.3 * Math.sin(now / 250 + i)); g.lineWidth = r * 0.07; g.beginPath(); g.moveTo(x + Math.cos(b) * r, y + Math.sin(b) * r); g.quadraticCurveTo(x + Math.cos(b + q) * r * 0.5, y + Math.sin(b + q) * r * 0.5, x + Math.cos(b + q * 2) * r * 0.1, y + Math.sin(b + q * 2) * r * 0.15); g.stroke(); }
      g.globalAlpha = 1;
    }
    const s = g.createLinearGradient(x + Math.cos(a) * r, y + Math.sin(a) * r, x - Math.cos(a) * r, y - Math.sin(a) * r); s.addColorStop(0, '#fffbe030'); s.addColorStop(0.5, '#00000000'); s.addColorStop(1, '#02030cd8'); g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2);
    g.restore();
    if (seen > 0.05) hoop(true);
    if (taking) { g.strokeStyle = flag; g.lineWidth = u * 1.2; g.globalAlpha = 0.85; for (let i = 0; i < 3; i++) { const b = now / 1400 + (i * TAU) / 3; g.beginPath(); g.arc(x, y, r * 1.22 + 3 * u, b, b + 1.2); g.stroke(); } g.globalAlpha = 1; }
    if (r > 3 * u) { g.font = `500 ${11.5 * u}px 'Archivo Variable', sans-serif`; g.textAlign = 'center'; g.fillStyle = '#d9e2f0b0'; g.fillText(p.name, x, y + r * (seen > 0.05 ? 1.2 : 1) + 15 * u); }
  }
  /** What is taken from a world falls in long curves toward the ring, with haulers among it. */
  #stream(f, p, at, r, goals, things) {
    const { g, see, u, t, clade, nation } = f;
    const n = p.sort === 'belt' ? 70 : 110;
    const a0 = Math.atan2(at[1], at[0]);
    for (let i = 0; i < n; i++) {
      const own = dice(i * 3 + p.name.length * 101);
      const [q, c, d] = [own(), own(), own()];
      const k = (t * 0.045 * (0.7 + 0.6 * c) + q) % 1;
      const from = p.sort === 'belt' ? d * TAU : a0;
      let to = goals[i % 8] - from; to = ((to + Math.PI) % TAU + TAU) % TAU - Math.PI;
      const e = ease(k);
      const [an, rad] = [from + to * e, r + (R - r) * e];
      const v = see([Math.cos(an) * rad, Math.sin(an) * rad, Math.sin(k * Math.PI) * (d - 0.5) * 0.35], f);
      if (v[2] < 0.05) continue;
      const hauler = i % 22 === 0;
      things.push([v[2], () => {
        if (hauler) { const w = see([Math.cos(an + to * 0.02) * (rad + (R - r) * 0.02), Math.sin(an + to * 0.02) * (rad + (R - r) * 0.02), 0], f); const s = Math.max(16 * u, v[3] * 0.07); const pic = arkPicture(clade, nation, s / 3, true); g.save(); g.translate(v[0], v[1]); g.rotate(Math.atan2(w[1] - v[1], w[0] - v[0])); g.drawImage(pic, -s / 2, (-s * pic.height) / pic.width / 2, s, (s * pic.height) / pic.width); g.restore(); return; }
        g.globalAlpha = Math.sin(k * Math.PI) * 0.9; g.fillStyle = k > 0.8 ? '#ffe2a8' : mix(p.color, '#ffffff', 0.3 * c); const s = u * (0.8 + 1.5 * c); g.fillRect(v[0], v[1], s, s); g.globalAlpha = 1;
      }]);
    }
  }
  /** Sparks where the ring is growing. */
  #yards(f, things) {
    const { g, see, u, now } = f;
    for (let i = 0; i < N; i++) {
      if (!this.#built(f, i) || this.#built(f, (i + 1) % N)) continue;
      const a = ((i + 1) * TAU) / N;
      const v = see([Math.cos(a) * R, Math.sin(a) * R, 0], f);
      if (v[2] < 0.05) continue;
      things.push([v[2] - 0.01, () => { const s = Math.max(3 * u, v[3] * 0.05); const l = g.createRadialGradient(v[0], v[1], 0, v[0], v[1], s * 2); l.addColorStop(0, '#fff6d8'); l.addColorStop(0.3, '#ffb24a90'); l.addColorStop(1, '#ff7a2a00'); g.globalAlpha = 0.6 + 0.4 * Math.sin(now / 70 + i); g.fillStyle = l; disc(g, v[0], v[1], s * 2); g.fill(); g.globalAlpha = 1; }]);
    }
  }

  // ---------- standing on it ----------
  #standing(f) {
    const { g, w, h: hgt, see, u, t, clade } = f;
    const dark = f.ruin ? 0.5 : this.#night(0, t);
    // The arch: from the ground far ahead, up over the sun, and down behind.
    const skyline = see([R - 0.004, 1, 0], f);
    for (let i = N / 2; i > 3; i--) { const far = i / N; if (this.#built(f, i)) this.#segment(f, i, clamp(0.72 - far * 3.4) * (1 - dark)); }
    for (let i = N / 2; i < N - 3; i++) if (this.#built(f, i)) this.#segment(f, i, 0.1 * (1 - dark));
    this.#sun(f, f);
    const top = see([0, 0, 0], f);
    // A plate crossing the sun makes it night.
    if (dark > 0 && top[2] > 0) { g.fillStyle = `rgba(6,8,18,${dark})`; const s = top[3] * 0.13; g.fillRect(top[0] - s * 1.6, top[1] - s, s * 3.2, s * 2); }
    const y0 = Number.isFinite(skyline[1]) && skyline[2] > 0 ? skyline[1] : hgt * 2;
    // Air: blue by day, thickest at the horizon.
    const air = g.createLinearGradient(0, y0 - hgt * 1.1, 0, y0);
    air.addColorStop(0, 'rgba(60,120,210,0.12)'); air.addColorStop(0.6, 'rgba(110,170,230,0.32)'); air.addColorStop(1, 'rgba(206,228,240,0.8)');
    g.globalAlpha = 1 - 0.88 * dark; g.fillStyle = air; g.fillRect(0, 0, w, Math.max(0, y0)); g.globalAlpha = 1;
    this.#homes(f, y0, dark, clade);
  }
  /** Hills, water and this people's houses in front of the arch. */
  #homes({ g, w, h: hgt, u, nation, t }, y0, dark, clade) {
    const c = this.#strip.c;
    const { wet } = ringStyle(clade);
    const dim = (x) => mix(x, '#070b1c', dark * 0.82);
    const s = hgt * 0.001;
    const pan = -this.look[0] * w * 0.6;
    const o = dice(clade * 5 + nation);
    const ridge = (base, tall, step, seed, color) => { const q = dice(seed); g.fillStyle = dim(color); g.beginPath(); g.moveTo(-w, hgt * 3); let y = 0; for (let x = -w; x <= w * 2; x += step) { y = base - tall * q(); g.lineTo(x + pan * 0.7, y); } g.lineTo(w * 2, hgt * 3); g.closePath(); g.fill(); };
    ridge(y0 + 6 * s, 46 * s, 46 * s, 3, '#9db8c4'); ridge(y0 + 26 * s, 38 * s, 60 * s, 9, mix(c.ground, '#6f9f6a', 0.6));
    g.fillStyle = dim(wet ? '#3f8fa8' : mix(c.ground, '#5f8f45', 0.65)); g.fillRect(0, y0 + 24 * s, w, hgt * 3);
    if (wet) { g.strokeStyle = dim('#a9dbe2'); g.lineWidth = u; for (let i = 0; i < 26; i++) { const y = y0 + 34 * s + i * i * 0.5 * s; const x = ((o() * w + t * 9) % w); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (30 + i * 4) * s, y); g.stroke(); } }
    const shape = { tube: 'tower', bell: 'dome', plate: 'dome', fin: 'sail', pod: 'dome', mound: 'cone', pad: 'cap', cap: 'cap', step: 'step', nest: 'sail', lodge: 'gable', comb: 'tower', chip: 'step', bowl: 'dome', scute: 'dome', igloo: 'dome', raft: 'gable', deck: 'cap', burrow: 'cone', crown: 'tree', cell: 'tree', vat: 'tower', whorl: 'spire', horn: 'spire' }[look(clade).roof] ?? 'dome';
    const list = Array.from({ length: 74 }, () => { const d = o(); return { d, x: (o() * 1.8 - 0.4) * w, tall: 0.5 + o() * 1.1, k: o() }; }).sort((a, b) => a.d - b.d);
    for (const { d, x: x0, tall, k } of list) {
      const x = x0 + pan * (0.7 + d);
      const y = y0 + (30 + 230 * d * d) * s;
      const b = (15 + 62 * d) * s;
      const hh = b * (1 + tall * 1.7);
      const r = c.roofs[k > 0.5 ? 1 : 0];
      const [m, l, hi] = [dim(r.mid), dim(r.lo), dim(r.hi)];
      const body = () => {
        g.beginPath();
        if (shape === 'dome') { g.ellipse(x, y, b, hh * 0.62, 0, Math.PI, TAU); } else if (shape === 'cone') { g.moveTo(x - b, y); g.quadraticCurveTo(x - b * 0.3, y - hh * 0.7, x - b * 0.12, y - hh); g.lineTo(x + b * 0.12, y - hh); g.quadraticCurveTo(x + b * 0.3, y - hh * 0.7, x + b, y); } else if (shape === 'tower') { g.roundRect(x - b * 0.42, y - hh * 1.35, b * 0.84, hh * 1.35, [b * 0.4, b * 0.4, 0, 0]); } else if (shape === 'step') { for (let q = 0; q < 4; q++) g.rect(x - b * (1 - q * 0.22), y - (hh * (q + 1)) / 4, b * 2 * (1 - q * 0.22), hh / 4 + 1); } else if (shape === 'gable') { g.moveTo(x - b, y); g.lineTo(x - b, y - hh * 0.42); g.lineTo(x, y - hh * 0.85); g.lineTo(x + b, y - hh * 0.42); g.lineTo(x + b, y); } else if (shape === 'sail') { g.moveTo(x - b * 0.7, y); g.quadraticCurveTo(x - b * 0.5, y - hh, x + b * 0.5, y - hh * 1.4); g.quadraticCurveTo(x + b * 0.2, y - hh * 0.5, x + b * 0.7, y); } else if (shape === 'spire') { g.moveTo(x - b * 0.7, y); g.bezierCurveTo(x - b, y - hh * 0.8, x + b * 0.7, y - hh * 0.7, x + b * 0.1, y - hh * 1.5); g.bezierCurveTo(x + b * 1.1, y - hh, x + b * 0.4, y - hh * 0.5, x + b * 0.7, y); } else if (shape === 'cap' || shape === 'tree') { g.rect(x - b * 0.16, y - hh * 0.8, b * 0.32, hh * 0.8); g.ellipse(x, y - hh * 0.78, b * 0.95, hh * (shape === 'tree' ? 0.5 : 0.32), 0, shape === 'tree' ? 0 : Math.PI, TAU); }
        g.closePath();
      };
      g.fillStyle = m; body(); g.fill();
      g.save(); body(); g.clip(); g.fillStyle = l; g.globalAlpha = 0.75; g.fillRect(x + b * 0.15, y - hh * 2, b * 2, hh * 2); g.globalAlpha = 0.6; g.fillStyle = hi; g.fillRect(x - b, y - hh * 2, b * 0.35, hh * 2); g.globalAlpha = 1;
      g.fillStyle = dark > 0.3 ? c.lamp : dim('#3a4a5a'); for (let q = 0; q < 9; q++) if ((q * 7 + ((k * 90) | 0)) % 3) g.fillRect(x - b * 0.6 + (q % 3) * b * 0.45, y - hh * (0.2 + 0.24 * ((q / 3) | 0)), b * 0.16, b * 0.2);
      g.restore();
    }
    const foot = g.createLinearGradient(0, y0 + hgt * 0.1, 0, Math.max(y0 + hgt * 0.4, hgt)); foot.addColorStop(0, '#00000000'); foot.addColorStop(1, '#00000070'); g.fillStyle = foot; g.fillRect(0, y0, w, hgt * 3);
  }
}
