// The ring round the planet. Stations leave their orbits, fly into place over the equator and are tied to one another;
// then the ring is given a floor, and cities; and at last two more cross it. How it is all done is each kind's own way:
// see `RINGS` in culture.js.

import { townSprite } from './cities.js';
import { TAU, colours, dice, disc, mix, ringStyle } from './culture.js';
import { stationPicture } from './hulls.js';

const N = 288; // steps round the ring
const SLOTS = 36; // stations in it
const EACH = N / SLOTS;
export const HIGH = 0.4; // over the ground, in radii
const WIDE = 0.11;
const RAD = Math.PI / 180;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };

/** In what order the stations of `n` come in, 0 to 1. */
const ORDER = {
  march: (i, n) => i / n,
  pairs: (i, n) => (Math.min(i, n - i) * 2) / n,
  shoal: (i, n) => (i / n) * 0.7 + 0.3 * ((i % 4) / 4),
  grow: (i, n) => { const part = n / 4; return Math.abs((i % part) - part / 2) / (part / 2); },
  leap: (i, n) => ((i * 5) % n) / n,
  web: (i, n) => ((i % 6) / 6) * 0.9 + (i / n) * 0.1,
  coil: (i, n) => i / n,
  uncoil: (i, n) => 1 - (i + 1) / n,
  flock: (i, n) => Math.floor(i / 9) / (n / 9) + Math.abs((i % 9) - 4) * 0.02,
};
const scatter = (i, n) => { const r = dice(i * 7 + 3); r(); return (r() * n) / n; };
export const order = (style, i, n) => Math.min(1, (ORDER[style] ?? scatter)(i, n));
/** Where a station is on its way in, `r` of the way still to go: degrees east, degrees north, and radii up. */
function path(style, i, r, t) {
  const side = i % 2 ? 1 : -1;
  const own = dice(i * 13 + 5);
  const [a, b, c] = [own(), own(), own()];
  switch (style) {
    case 'march': return [-r * (30 + i * 9), 0, r * 0.05];
    case 'pairs': return [(i > SLOTS / 2 ? 1 : -1) * r * 120, side * r * 14, r * 0.08];
    case 'shoal': return [-r * 150, r * (26 * Math.sin(t * 0.5 + i * 0.5) + 10), r * 0.12 * Math.sin(t * 0.4 + i)];
    case 'swarm': return [r * (a - 0.5) * 240 + r * 5 * Math.sin(t * 2 + i * 2), r * (b - 0.5) * 120 + r * 6 * Math.sin(t * 2.3 + i), r * c * 0.35];
    case 'drift': return [r * 26 * (a - 0.5), -r * 62, r * (0.1 + 0.05 * Math.sin(t * 1.4 + i * 0.6))];
    case 'reach': return [side * r * 60, side * r * 58, r * 0.2 * Math.sin(r * 5)];
    case 'leap': return [-r * 100, side * 8 * r, 0.32 * Math.abs(Math.sin(r * Math.PI * 3)) * Math.sqrt(r)];
    case 'grow': return [(i % (SLOTS / 4) < SLOTS / 8 ? 1 : -1) * r * (360 / SLOTS), 0, 0];
    case 'flock': return [-r * 190, r * (((i % 9) - 4) * 9 + 18), r * 0.15];
    case 'web': return [0, side * r * 10, r * 0.75];
    case 'freeze': return [r * 40, side * r * 78, r * 0.06];
    case 'coil': return [r * 420, r * 60 * Math.cos(r * 7), r * 0.2];
    case 'uncoil': return [-r * 420, -r * 60 * Math.cos(r * 7), r * 0.2];
    default: return [0, side * r * 3, -r * (HIGH - 0.03)]; // up from the ground
  }
}
const COMES = 0.26; // how much of the work one arrival takes
const TIES = 0.1;
/** For stations round a ring `p` of the way to being closed: how far each has come, and how far its tie to the next has. */
export function muster(style, n, p) {
  const span = 1 - COMES - TIES - 0.02;
  const due = Array.from({ length: n }, (_, i) => order(style, i, n) * span);
  return due.map((s, i) => ({ here: ease((p - s) / COMES), tie: clamp((p - Math.max(s, due[(i + 1) % n]) - COMES) / TIES) }));
}

/** What holds two stations together, from (0, 0) along x for `l`, `t` of it done, `w` thick. */
const TIE = {
  rail(g, l, t, w, c) {
    g.strokeStyle = '#c9d3da'; g.lineWidth = w * 0.13; g.beginPath(); g.moveTo(0, -w * 0.3); g.lineTo(l * t, -w * 0.3); g.moveTo(0, w * 0.3); g.lineTo(l * t, w * 0.3);
    for (let x = 0; x < l * t; x += w * 0.5) { g.moveTo(x, -w * 0.3); g.lineTo(x + w * 0.25, w * 0.3); } g.stroke(); g.strokeStyle = c.flag; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * t, 0); g.stroke();
  },
  thread(g, l, t, w, c) {
    for (let k = -2; k <= 2; k++) { g.strokeStyle = k % 2 ? c.lamp : '#f2f6ff'; g.lineWidth = w * 0.07; g.beginPath(); g.moveTo(0, k * w * 0.05); g.quadraticCurveTo((l * t) / 2, k * w * 0.42, l * t, k * w * 0.05 * t); g.stroke(); }
    g.strokeStyle = '#f2f6ff'; g.beginPath(); for (let x = w * 0.4; x < l * t; x += w * 0.45) { const h = w * 0.36 * Math.sin((x / l) * Math.PI); g.moveTo(x, -h); g.lineTo(x, h); } g.globalAlpha *= 0.6; g.stroke();
  },
  root(g, l, t, w, c) {
    const wave = (x, k) => Math.sin((x / l) * 7 + k * 2.1) * w * 0.24;
    for (const [k, col, lw] of [[0, '#5a3a26', 0.3], [1, '#8a6238', 0.2], [2, c.roofs[0].mid, 0.12]]) { g.strokeStyle = col; g.lineWidth = w * lw; g.beginPath(); for (let x = 0; x <= l * t; x += l / 14) g.lineTo(x, wave(x, k)); g.stroke(); }
    g.fillStyle = '#6fb052'; for (let x = l * 0.15; x < l * t; x += l * 0.2) { disc(g, x, wave(x, 0) - w * 0.2, w * 0.13); g.fill(); }
  },
  chain(g, l, t, w, c) { for (let x = 0, i = 0; x < l * t; x += w * 0.34, i++) { g.fillStyle = i % 2 ? c.roofs[0].mid : c.roofs[1].lo; disc(g, x, i % 2 ? w * 0.09 : -w * 0.09, w * 0.22); g.fill(); } },
  plate(g, l, t, w, c) { for (let x = 0, i = 0; x < l * t; x += w * 0.42, i++) { g.fillStyle = i % 2 ? c.roofs[0].mid : c.roofs[0].lo; g.beginPath(); g.ellipse(x, 0, w * 0.36, w * 0.4, 0, -Math.PI / 2, Math.PI / 2); g.fill(); g.strokeStyle = c.roofs[0].hi; g.lineWidth = w * 0.06; g.stroke(); } },
  coral(g, l, t, w, c) { const r = dice(l | 0); for (let x = 0; x < l * t; x += w * 0.2) { g.fillStyle = [c.roofs[0].mid, c.roofs[0].lo, c.roofs[1].mid][(r() * 3) | 0]; disc(g, x, (r() - 0.5) * w * 0.5, w * (0.12 + 0.14 * r())); g.fill(); } },
  ice(g, l, t, w) { g.fillStyle = '#cfe9f6c0'; g.beginPath(); g.moveTo(0, -w * 0.4); for (let i = 1; i <= 6; i++) g.lineTo(((l * t) / 6) * i, -w * (i % 2 ? 0.2 : 0.38)); for (let i = 6; i >= 0; i--) g.lineTo(((l * t) / 6) * i, w * (i % 2 ? 0.36 : 0.22)); g.closePath(); g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = w * 0.05; g.stroke(); },
  spine(g, l, t, w, c) { g.strokeStyle = '#f3ead6'; g.lineWidth = w * 0.16; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * t, 0); g.stroke(); g.strokeStyle = c.roofs[0].mid; g.lineWidth = w * 0.09; g.beginPath(); for (let x = w * 0.2; x < l * t; x += w * 0.3) { const h = w * 0.5 * Math.sin((x / l) * Math.PI) + w * 0.1; g.moveTo(x - w * 0.12, -h); g.quadraticCurveTo(x + w * 0.1, 0, x - w * 0.12, h); } g.stroke(); },
  arm(g, l, t, w, c) { for (const s of [-1, 1]) { g.strokeStyle = c.roofs[s > 0 ? 0 : 1].mid; g.lineWidth = w * 0.2; g.beginPath(); for (let x = 0; x <= l * t; x += l / 14) g.lineTo(x, s * w * 0.2 * Math.cos((x / l) * TAU)); g.stroke(); } g.fillStyle = c.lamp; for (let x = l * 0.1; x < l * t; x += l * 0.13) { disc(g, x, w * 0.2 * Math.cos((x / l) * TAU), w * 0.05); g.fill(); } },
  stalk(g, l, t, w, c) { g.strokeStyle = '#d9cf9a'; g.lineWidth = w * 0.1; g.beginPath(); for (const s of [-1, 1]) { g.moveTo(0, 0); g.lineTo((l * t) / 2, s * w * 0.36); g.lineTo(l * t, 0); } g.stroke(); g.fillStyle = c.lamp; for (const s of [-1, 1]) { disc(g, (l * t) / 2, s * w * 0.36, w * 0.12); g.fill(); } },
  tube(g, l, t, w, c) { g.fillStyle = '#e9f5f7'; g.fillRect(0, -w * 0.27, l * t, w * 0.54); g.fillStyle = c.roofs[0].mid; g.fillRect(0, -w * 0.18, l * t, w * 0.36); g.fillStyle = '#ffffffb0'; g.fillRect(0, -w * 0.15, l * t, w * 0.08); g.fillStyle = '#8f9fa8'; for (let x = 0; x < l * t; x += w * 0.7) g.fillRect(x, -w * 0.31, w * 0.1, w * 0.62); },
};

/** The outside of the hull in tiles, five across: 0 seam, 1 dark, 2 plain, 3 bright, 4 the second colour, 5 a lamp. */
const HULL = {
  ribs: (i, r) => (i % 3 === 0 ? 3 : r % 2 ? 1 : 2),
  scallop: (i, r) => (r > 4.2 - 3.4 * Math.abs(Math.sin((i * Math.PI) / 12)) ? 4 : i % 12 === 0 ? 5 : 2),
  plates: (i, r) => (i % 6 === 0 ? 0 : r === 0 ? 3 : (i / 6) % 2 < 1 ? 2 : 1),
  scales: (i, r) => ((i + (r % 2) * 2) % 4 === 0 ? 1 : (i + (r % 2) * 2) % 4 === 1 ? 3 : 2),
  spots: (i, r) => ((i * 7 + r * 11) % 13 < 2 ? 5 : (i * 5 + r * 3) % 9 < 2 ? 4 : 2),
  grain: (i, r) => [1, 2, 3, 2, 4, 2, 1][(i * 31 + r * 17 + ((i * r) % 5)) % 7],
  pads: (i, r) => (Math.hypot((i % 10) - 5, (r - 2) * 1.6) < 3.6 ? (i % 10 === 5 ? 3 : 4) : 1),
  gills: (i, r) => (r === 4 ? 4 : i % 2 ? 1 : 3),
  steps: (i, r) => (r < (i % 10 < 5 ? i % 10 : 9 - (i % 10)) ? 3 : r === (i % 10 < 5 ? i % 10 : 9 - (i % 10)) ? 1 : 2),
  feathers: (i, r) => { const k = (i + r * 2) % 9; return k === 0 ? 0 : k < 3 ? 3 : k < 6 ? 2 : 4; },
  planks: (i, r) => ((i + r * 5) % 13 === 0 ? 0 : r % 2 ? 2 : 1 + (((i + r * 5) / 13) | 0) % 3),
  hex: (i, r) => { const k = (i + (r % 2) * 3) % 6; return k === 0 ? 0 : ((((i + (r % 2) * 3) / 6) | 0) * 7 + r) % 5 === 0 ? 5 : k < 3 ? 3 : 2; },
  panels: (i, r) => (i % 8 === 0 || r === 2 ? (i % 8 === 4 ? 5 : 0) : (((i / 8) | 0) + r) % 3 === 0 ? 4 : 2),
  waves: (i, r) => { const y = 2 + 1.7 * Math.sin((i * TAU) / 24); return Math.abs(r - y) < 0.7 ? 3 : r > y ? 1 : 4; },
  scutes: (i, r) => { const k = i % 12; return k === 0 || (r === 2 && k % 6 < 1) ? 0 : Math.abs(k - 6) + Math.abs(r - 2) * 1.5 < 3 ? 3 : 2; },
  facets: (i, r) => [3, 2, 1, 2, 3, 4][(((i / 4) | 0) * 5 + (r > 1 + (i % 4) * 0.8 ? 3 : 0)) % 6],
  hoops: (i, r) => (i % 9 < 2 ? 3 : r === 2 ? 5 : r % 4 ? 2 : 1),
  leaves: (i, r) => ((i + Math.abs(r - 2) * 2) % 8 < 3 ? 4 : (i + r) % 5 === 0 ? 5 : 2),
  tubes: (i, r) => (i % 14 === 0 ? 0 : [3, 4, 2, 4, 1][r]),
  spiral: (i, r) => { const k = (((i - r * 2.4) % 12) + 12) % 12; return k < 2 ? 3 : k < 5 ? 4 : k < 6 ? 0 : 2; },
};
export const tile = (hull, i, r) => (HULL[hull] ?? HULL.panels)(i, r);
export const shades = (c) => ['#232c38', c.roofs[0].lo, c.roofs[0].mid, c.roofs[0].hi, c.roofs[1].mid, c.lamp];

const ICE = ['#dfe9ee', '#b9c4c9', '#efe3cc', '#a39a8e', '#cfd9e6'];
/** What is left of a ring, or was never one: a flat band of rubble in the plane of the equator, `u` pixels to the dot. */
export function rubble(g, view, u, turn, much, tint) {
  const strips = 7;
  const n = 144;
  const edge = Array.from({ length: strips + 1 }, (_, k) => view.hoop(n + 1, turn, TAU / n, 0, 0, 0.26 + k * 0.085, 0));
  return (front) => {
    for (let k = 0; k < strips; k++) {
      const [a, b] = [edge[k], edge[k + 1]];
      g.fillStyle = k % 3 === 1 ? mix(ICE[k % 5], tint, 0.35) : ICE[k % 5];
      g.globalAlpha = much * [0.35, 0.62, 0.75, 0.16, 0.66, 0.5, 0.24][k];
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const [o, p] = [i * 5, i * 5 + 5];
        if (!Number.isFinite(a[o] + a[p] + b[o] + b[p]) || (a[o + 4] > 0.5) !== front || Math.hypot(a[p] - a[o], a[p + 1] - a[o + 1]) > g.canvas.width / 4) continue;
        g.moveTo(a[o], a[o + 1]); g.lineTo(a[p], a[p + 1]); g.lineTo(b[p], b[p + 1]); g.lineTo(b[o], b[o + 1]); g.closePath();
      }
      g.fill();
      // Lumps big enough to see.
      g.globalAlpha = much; g.fillStyle = '#ffffff'; g.beginPath();
      for (let i = k; i < n; i += 5) { const o = i * 5; const f = ((i * 37 + k * 11) % 17) / 17; const [x, y] = [a[o] + (b[o] - a[o]) * f, a[o + 1] + (b[o + 1] - a[o + 1]) * f]; if (Number.isFinite(x + y) && (a[o + 4] > 0.5) === front) { const r = u * (0.4 + f * 0.7); g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); } }
      g.fill();
    }
    g.globalAlpha = 1;
  };
}

export class Ring {
  #shown = null; // what is on the screen catches up with what is so
  #turn = 0;
  clear() { this.#shown = null; }
  /** Call `draw(false)` for what is behind and `draw(true)` for what is before. Returns null when there is nothing. */
  prepare(g, view, now, dt, clock, u, ring) {
    if (!(ring?.done > 0)) { this.#shown = null; return null; }
    if (this.#shown === null || Math.abs(ring.done - this.#shown) > 0.4) this.#shown = ring.done;
    this.#shown += clamp(ring.done - this.#shown, -1, dt * 0.25);
    this.#turn = clock * 0.006;
    const done = this.#shown;
    const dust = ring.ruin > 0.15 ? rubble(g, view, u, this.#turn, clamp((ring.ruin - 0.15) / 0.85) * (0.35 + 0.65 * clamp(ring.done)), colours(ring.clade, ring.nation, 5).roofs[0].mid) : null;
    if (ring.ruin >= 1) return dust;
    const style = ringStyle(ring.clade);
    const c = { ...colours(ring.clade, ring.nation, 5), flag: ring.flag };
    const band = (lean, node, high, wide, turn) => view.hoop(N + 1, turn, TAU / N, lean, node, high, wide);
    const floor = done > 1 ? band(0, 0, HIGH, WIDE, this.#turn) : null;
    const crown = done > 2 ? [band(0.5, 0.6, HIGH + 0.13, WIDE * 0.42, -this.#turn * 2), band(-0.5, 0.6, HIGH + 0.2, WIDE * 0.42, this.#turn * 3)] : [];
    // A ring with nobody on it is dark, and loses a little more of itself every year.
    if (ring.ruin > 0) { ring = { ...ring, lived: false }; const old = (x) => mix(x, '#4a4a50', 0.35 + 0.4 * ring.ruin); c.lamp = '#3a3d44'; c.roofs = c.roofs.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'string' ? old(v) : v]))); }
    const it = { g, view, now, u, clock, ring, done, style, c, floor, crown, pace: (HIGH + 1) * (TAU / SLOTS) / view.scale(), stations: this.#stations(view, clock, done, style) };
    return (front) => {
      dust?.(front);
      for (const [k, p] of crown.entries()) this.#thin(it, p, k, front);
      if (floor) this.#floor(it, front);
      this.#ties(it, front);
      if (front && done >= 1 && ring.ruin < 0.3) this.#lifts(it);
    };
  }
  #stations(view, clock, done, style) {
    const m = muster(style.gather, SLOTS, done);
    const [lon0, lat0] = view.center();
    const [s0, c0] = [Math.sin(lat0 * RAD), Math.cos(lat0 * RAD)];
    const at = [];
    for (let i = 0; i < SLOTS; i++) {
      const [e, n, h] = path(style.gather, i, 1 - m[i].here, clock);
      at.push(((i + 0.5) * 360) / SLOTS + this.#turn / RAD + e, clamp(n, -89, 89), HIGH + h);
    }
    const p = view.aloft(new Float32Array(at));
    return m.map((s, i) => {
      const [lon, lat] = [at[i * 3], at[i * 3 + 1]];
      const near = s0 * Math.sin(lat * RAD) + c0 * Math.cos(lat * RAD) * Math.cos((lon - lon0) * RAD);
      return { ...s, i, x: p[i * 2], y: p[i * 2 + 1], near, front: view.projection() !== 0 || near > 0 };
    });
  }

  /** Stations, and what ties each to the next. */
  #ties({ g, u, now, ring, done, style, c, stations, pace }, front) {
    const grown = clamp(done - 1);
    const size = Math.min(150 * u, pace * (0.78 - 0.34 * grown));
    if (done < 2) for (const a of stations) {
      if (!(a.tie > 0) || a.front !== front || (a.i * 23 + 7) % 36 < ring.ruin * 60 - 2) continue;
      const b = stations[(a.i + 1) % SLOTS];
      const [dx, dy] = [b.x - a.x, b.y - a.y];
      const l = Math.hypot(dx, dy);
      if (!Number.isFinite(l) || l > pace * 1.8 || l < 1) continue;
      g.save(); g.translate(a.x, a.y); g.rotate(Math.atan2(dy, dx)); g.lineCap = 'round'; g.lineJoin = 'round';
      TIE[style.tie](g, l, a.tie, size * (0.5 - 0.2 * grown), c);
      if (a.tie < 1) { g.fillStyle = '#ffffff'; const f = (Math.floor(now / 90) + a.i) % 3; for (let k = 0; k < 3; k++) if (k !== f) { disc(g, l * a.tie + Math.sin(now / 40 + k * 2) * size * 0.12, Math.cos(now / 47 + k * 2.4) * size * 0.14, u * 1.3); g.fill(); } }
      g.restore();
    }
    for (const s of stations) {
      if (!Number.isFinite(s.x) || s.front !== front || (s.i * 17 + 5) % 36 < ring.ruin * 40 - 4) continue;
      const grow = style.gather === 'grow' ? 0.25 + 0.75 * s.here : 0.72 + 0.28 * s.here;
      // Before its turn comes a station is only a far light, so the sky is not full of them from the start.
      if (s.here <= 0 && done < 1) { if ((s.i + 1) % 3 === 0) { g.globalAlpha = 0.8; g.fillStyle = c.lamp; disc(g, s.x, s.y, u * 1.6); g.fill(); g.globalAlpha = 1; } continue; }
      const w = size * 1.5 * grow * (0.86 + 0.14 * s.near);
      const pic = stationPicture(ring.clade, ring.nation, w / 3, done < 1 ? 1 + (s.i % 3 === 0) : 2 + (s.i % 2), ring.flag);
      if (s.here < 0.97) { g.strokeStyle = c.lamp; g.globalAlpha = 0.5; g.lineWidth = u; disc(g, s.x, s.y, w * (0.36 + 0.05 * Math.sin(now / 200 + s.i))); g.stroke(); g.globalAlpha = 1; }
      g.save(); g.translate(s.x, s.y); g.rotate(s.i * 0.4 + (1 - s.here) * 3); g.drawImage(pic, -w / 2, -w / 2, w, w); g.restore();
    }
  }

  /** Ground to stand on: fields, lakes and towns on the inside, this people's own plating on the outside. */
  #floor({ g, u, ring, done, style, c, floor: p }, front) {
    const grown = clamp((done - 1) / 0.98);
    // It is laid from every station outward until the pieces meet.
    const built = (i) => Math.abs(((i % EACH) + 0.5) / EACH - 0.5) * 2 <= grown * 1.02 + (grown >= 1) && ((((i / 3) | 0) * 29 + 11) % 96) / 96 >= ring.ruin * 1.15 - 0.05;
    const at = (i) => p.subarray(i * 5, i * 5 + 5);
    const list = [];
    for (let i = 0; i < N; i++) {
      const [a, b] = [at(i), at(i + 1)];
      if (Number.isFinite(a[0] + a[2] + b[0] + b[2]) && (a[4] > 0.5) === front && Math.hypot(b[0] - a[0], b[1] - a[1]) < g.canvas.width / 4 && built(i)) list.push([i, a, b]);
    }
    const quad = ([, a, b], lo, hi) => {
      const f = (q, t) => [q[0] + (q[2] - q[0]) * t, q[1] + (q[3] - q[1]) * t];
      g.moveTo(...f(a, lo)); g.lineTo(...f(b, lo)); g.lineTo(...f(b, hi)); g.lineTo(...f(a, hi)); g.closePath();
    };
    const band = (color, lo, hi, which) => { g.fillStyle = color; g.beginPath(); for (const q of list) if (!which || which(q[0])) quad(q, lo, hi); g.fill(); };
    if (front) {
      band('#1f2833', -0.12, 1.12);
      const paint = shades(c);
      for (let k = 1; k < 6; k++) { g.fillStyle = paint[k]; g.beginPath(); for (const q of list) for (let r = 0; r < 5; r++) if (tile(style.hull, q[0], r) === k) quad(q, r * 0.2, r * 0.2 + 0.2); g.fill(); }
      band(c.flag, -0.13, -0.03); band('#e4ebee', 1.03, 1.11);
      return;
    }
    const spot = (i) => (((i * 37) % 64) + ((i >> 2) * 29) % 64) % 11;
    const [land, wet] = [mix(c.ground, '#4f9145', 0.55), '#3f8fb4'];
    band('#33404d', -0.14, 1.14); band(style.wet ? wet : land, 0, 1);
    if (style.wet) { band('#63b7c4', 0.1, 0.4, (i) => spot(i) < 4); band(land, 0.3, 0.75, (i) => (i >> 3) % 4 === 1 || spot(i) === 9); band('#8fbf5f', 0.4, 0.62, (i) => (i >> 3) % 4 === 1 && i % 8 > 1); } else { band('#7fae52', 0.1, 0.55, (i) => spot(i) < 4); band('#d0b45c', 0.5, 0.95, (i) => spot(i) > 7); band(wet, 0.2, 0.75, (i) => (i >> 3) % 5 === 2); band('#2c5f39', 0.62, 1, (i) => spot(i) === 5 || spot(i) === 2); }
    band('#e9f8ff', -0.12, -0.02); band('#e9f8ff', 1.02, 1.12);
    const city = clamp(done - 1.9);
    for (const [i, a, b] of list) {
      if (i % (city > 0.5 ? 6 : 12) !== 3) continue;
      const [ex, ey, wx, wy] = [b[0] - a[0], b[1] - a[1], a[2] - a[0], a[3] - a[1]];
      if (Math.hypot(ex, ey) * 5 < u * 3) continue;
      const s = townSprite({ clade: ring.clade, nation: ring.nation, twist: i % 3, size: 3 }, 4, ring.lived ? 0 : 1, 34 * Math.ceil(u), u, ring.flag);
      g.save(); g.transform((ex * 7.5) / s.width, (ey * 7.5) / s.width, (wx * 1.5) / s.height, (wy * 1.5) / s.height, (a[0] + a[2]) / 2, (a[1] + a[3]) / 2); g.drawImage(s, -s.width / 2, -s.height / 2); g.restore();
    }
    if (ring.lived) band(c.lamp, 0.46, 0.52, (i) => i % 3 === 0);
  }

  /** In the age of cities two lighter rings cross the first, with cars running round them, and towers rise from its rims. */
  #thin({ g, u, clock, ring, done, style, c, floor }, p, k, front) {
    const upto = clamp((done - 2) * 1.15 - k * 0.15) * N;
    const paint = shades(c);
    const at = (i) => p.subarray(i * 5, i * 5 + 5);
    const here = (i) => { const [a, b] = [at(i), at(i + 1)]; return i < upto && ((((i / 4) | 0) * 31 + k * 9) % 72) / 72 >= ring.ruin * 1.6 - 0.05 && Number.isFinite(a[0] + a[2] + b[0] + b[2]) && (a[4] > 0.5) === front && Math.hypot(b[0] - a[0], b[1] - a[1]) < g.canvas.width / 4; };
    for (let q = 0; q < 6; q++) {
      g.fillStyle = q ? paint[q] : '#2a3542';
      g.beginPath();
      for (let i = 0; i < N; i++) {
        if (!here(i) || (q && tile(style.hull, i, 1 + k) !== q)) continue;
        const [a, b] = [at(i), at(i + 1)];
        const m = q ? 0 : 0.18;
        const f = (z, t) => [z[0] + (z[2] - z[0]) * t, z[1] + (z[3] - z[1]) * t];
        g.moveTo(...f(a, -m)); g.lineTo(...f(b, -m)); g.lineTo(...f(b, 1 + m)); g.lineTo(...f(a, 1 + m)); g.closePath();
      }
      g.fill();
    }
    if (ring.lived) for (let q = 0; q < 10; q++) { const i = Math.floor(((clock * (k ? 0.02 : -0.026) + q / 10) % 1 + 1) % 1 * N); if (here(i)) { g.fillStyle = q % 3 ? '#ffffff' : ring.flag; disc(g, (at(i)[0] + at(i)[2]) / 2, (at(i)[1] + at(i)[3]) / 2, u * 1.8); g.fill(); } }
    if (k || !floor) return;
    const tall = clamp(done - 2);
    for (let i = 2; i < N; i += 6) {
      const a = floor.subarray(i * 5, i * 5 + 5);
      if (!Number.isFinite(a[0] + a[2]) || (a[4] > 0.5) !== front) continue;
      const h = tall * (0.45 + ((i * 7) % 5) * 0.16);
      for (const [x, y, s] of [[a[0], a[1], -1], [a[2], a[3], 1]]) {
        const [tx, ty] = [x + (a[2] - a[0]) * h * s, y + (a[3] - a[1]) * h * s];
        g.strokeStyle = i % 4 ? c.roofs[0].hi : c.roofs[1].mid; g.lineWidth = u * 1.7; g.beginPath(); g.moveTo(x, y); g.lineTo(tx, ty); g.stroke();
        g.fillStyle = c.lamp; disc(g, tx, ty, u * 1.3); g.fill();
      }
    }
  }

  /** Cables to the ground, with cars on them. */
  #lifts({ g, view, u, clock, ring, c }) {
    const six = [];
    for (let k = 0; k < 6; k++) for (const h of [0, HIGH]) six.push(((k * SLOTS) / 6 + 0.5) * (360 / SLOTS) + this.#turn / RAD, 0, h);
    const q = view.aloft(new Float32Array(six));
    for (let k = 0; k < 6; k++) {
      const [x0, y0, x1, y1] = q.subarray(k * 4, k * 4 + 4);
      if (!Number.isFinite(x0 + x1)) continue;
      g.strokeStyle = '#eef6fa'; g.lineWidth = u * 1.1; g.globalAlpha = 0.8; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.globalAlpha = 1;
      if (ring.lived) for (let s = 0; s < 3; s++) { const f = (clock * 0.05 + s / 3 + k * 0.17) % 1; g.fillStyle = s ? ring.flag : c.lamp; disc(g, x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, u * 1.7); g.fill(); }
    }
  }
}
