// Towns, the roads between them, and what moves along those roads, drawn as vectors over the planet.
// The simulation decides where everything is (crates/web/src/towns.rs); this only decides how it looks.

import { townSprite } from './cities.js';
import { disc } from './culture.js';

const LAND = 0;
const SEA = 1;
const AIR = 2;
const RAD = Math.PI / 180;

const age = (tech) => (tech < 3 ? 0 : tech < 5 ? 1 : tech < 6 ? 2 : tech < 7.4 ? 3 : 4);

// ---------- what moves ----------
const BOXES = ['#c8412b', '#3f7fb0', '#dcb35c', '#5d8a45', '#e8e2d2', '#8a5fa0'];
const lens = (g, a, b, h) => { g.beginPath(); g.moveTo(b, 0); g.quadraticCurveTo(b * 0.45, -h * 1.15, a * 0.6, -h); g.quadraticCurveTo(a, -h * 0.8, a, 0); g.quadraticCurveTo(a, h * 0.8, a * 0.6, h); g.quadraticCurveTo(b * 0.45, h * 1.15, b, 0); g.closePath(); };
const wake = (g, a, h) => { g.strokeStyle = '#ffffff90'; g.lineWidth = 0.08; g.beginPath(); for (const s of [-1, 1]) { g.moveTo(a + 0.5, s * h * 0.9); g.quadraticCurveTo(a - 0.5, s * h * 1.1, a - 1.5, s * h * 2.3); } g.stroke(); };
/** Each is seen from straight above, going right, about two units long, at the origin. `flag` is its nation's colour. */
const CRAFT = {
  cart(g, t, seed, flag) {
    g.fillStyle = '#6b4630'; g.fillRect(-0.85, -0.34, 1.05, 0.68); g.fillStyle = '#2a1c14'; for (const x of [-0.65, 0]) { g.fillRect(x - 0.14, -0.46, 0.28, 0.12); g.fillRect(x - 0.14, 0.34, 0.28, 0.12); }
    g.fillStyle = '#efe0b8'; g.fillRect(-0.78, -0.28, 0.88, 0.56); g.fillStyle = flag; g.fillRect(-0.42, -0.28, 0.16, 0.56);
    g.fillStyle = '#8a5f38'; for (const y of [-0.17, 0.17]) { g.beginPath(); g.ellipse(0.62, y, 0.32, 0.13, 0, 0, 7); g.fill(); }
  },
  sail(g, t, seed, flag) {
    wake(g, -0.9, 0.2);
    g.fillStyle = '#4a2c1c'; lens(g, -0.95, 1.05, 0.34); g.fill(); g.fillStyle = '#b98a58'; lens(g, -0.84, 0.88, 0.24); g.fill();
    for (const [x, h, c] of [[-0.35, 0.62, '#f6efdc'], [0.28, 0.74, flag]]) { g.fillStyle = c; g.beginPath(); g.moveTo(x, -h); g.quadraticCurveTo(x + 0.46, 0, x, h); g.quadraticCurveTo(x + 0.16, 0, x, -h); g.fill(); }
  },
  steamer(g, t, seed, flag) {
    wake(g, -1, 0.25); g.fillStyle = '#2b3440'; lens(g, -1.05, 1.15, 0.36); g.fill(); g.fillStyle = '#b08a5a'; lens(g, -0.95, 1, 0.27); g.fill();
    g.fillStyle = '#efe6d0'; g.fillRect(-0.55, -0.2, 0.95, 0.4); g.fillStyle = flag; g.fillRect(-0.55, -0.2, 0.12, 0.4); g.fillStyle = '#c8412b'; disc(g, -0.08, 0, 0.15); g.fill(); g.fillStyle = '#17171b'; disc(g, -0.08, 0, 0.09); g.fill();
    smoke(g, -0.15, 0, t, '#5e5a5c');
  },
  container(g, t, seed, flag) {
    wake(g, -1.5, 0.28); g.fillStyle = '#26415e'; lens(g, -1.6, 1.7, 0.4); g.fill();
    for (let i = 0; i < 8; i++) for (let k = 0; k < 4; k++) { g.fillStyle = BOXES[(i * 5 + k * 3 + seed) % 6]; g.fillRect(-0.95 + i * 0.26, -0.33 + k * 0.165, 0.24, 0.15); }
    g.fillStyle = '#f3efe4'; g.fillRect(-1.34, -0.36, 0.28, 0.72); g.fillStyle = flag; g.fillRect(-1.24, -0.36, 0.08, 0.72);
  },
  train(g, t, seed, flag) {
    for (let i = 0; i < 3; i++) { g.fillStyle = ['#8c3b2a', '#4f6b45', '#7a5a34'][(i + seed) % 3]; g.fillRect(-1.75 + i * 0.75, -0.24, 0.68, 0.48); g.fillStyle = '#00000040'; g.fillRect(-1.68 + i * 0.75, -0.14, 0.54, 0.28); }
    g.fillStyle = '#23262c'; g.fillRect(0.5, -0.25, 0.34, 0.5); g.beginPath(); g.roundRect(0.8, -0.18, 0.66, 0.36, 0.16); g.fill(); g.fillStyle = flag; g.fillRect(0.54, -0.2, 0.14, 0.4); g.fillStyle = '#dcb35c'; disc(g, 1.2, 0, 0.08); g.fill();
    smoke(g, 1.15, 0, t, '#efe9dd');
  },
  electric(g, t, seed, flag) {
    for (let i = 0; i < 4; i++) { g.fillStyle = i === 3 ? '#e8e2d2' : BOXES[(i + seed) % 4]; g.beginPath(); g.roundRect(-1.8 + i * 0.88, -0.24, 0.82, 0.48, 0.07); g.fill(); g.fillStyle = i === 3 ? flag : '#ffffff50'; g.fillRect(-1.68 + i * 0.88, -0.07, 0.56, 0.14); }
  },
  bullet(g, t, seed, flag) {
    g.fillStyle = '#f6fafb'; lens(g, -2.6, 2.9, 0.27); g.fill(); g.fillStyle = flag; g.fillRect(-2.3, -0.06, 4, 0.12); g.fillStyle = '#24465c'; g.beginPath(); g.ellipse(2.1, 0, 0.3, 0.1, 0, 0, 7); g.fill();
    g.strokeStyle = '#9fb4bd'; g.lineWidth = 0.05; g.beginPath(); for (let i = -2; i <= 1; i++) { g.moveTo(i * 0.9, -0.25); g.lineTo(i * 0.9, 0.25); } g.stroke();
  },
  zeppelin(g, t, seed, flag) {
    g.fillStyle = flag; g.beginPath(); g.moveTo(-0.85, 0); g.lineTo(-1.5, -0.58); g.lineTo(-1.3, 0); g.lineTo(-1.5, 0.58); g.closePath(); g.fill();
    g.fillStyle = '#a9b6bd'; g.beginPath(); g.ellipse(0, 0, 1.4, 0.46, 0, 0, 7); g.fill(); g.fillStyle = '#dfe7e9'; g.beginPath(); g.ellipse(-0.04, -0.08, 1.24, 0.32, 0, 0, 7); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(0.1, -0.16, 0.9, 0.11, 0, 0, 7); g.fill();
    g.strokeStyle = '#8b9aa3'; g.lineWidth = 0.035; g.beginPath(); for (const x of [-0.8, -0.35, 0.1, 0.55, 0.95]) { const h = 0.44 * Math.sqrt(1 - (x / 1.4) ** 2); g.moveTo(x, -h); g.quadraticCurveTo(x + 0.08, 0, x, h); } g.stroke(); g.fillStyle = flag; g.fillRect(-0.55, -0.05, 1.1, 0.1);
  },
};
function smoke(g, x, y, t, color) {
  g.save();
  g.fillStyle = color;
  for (let i = 0; i < 4; i++) {
    const f = (t * 0.5 + i / 4) % 1;
    g.globalAlpha = 0.65 * (1 - f);
    g.beginPath(); g.arc(x - f * 1.7, y - f * 0.75, 0.13 + f * 0.27, 0, 7); g.fill();
  }
  g.restore();
}
function craftFor(by, t) {
  if (by === SEA) return t < 5.2 ? 'sail' : t < 6.4 ? 'steamer' : 'container';
  if (by === AIR) return 'zeppelin';
  return t < 5.2 ? 'cart' : t < 5.8 ? 'train' : t < 7.1 ? 'electric' : 'bullet';
}
/** Radians a second, on screen time. */
const PACE = { cart: 0.006, sail: 0.012, steamer: 0.017, container: 0.02, train: 0.022, electric: 0.03, bullet: 0.075, zeppelin: 0.022 };
const SIZE = { cart: 0.8, sail: 1.05, steamer: 1.05, container: 1.2, train: 0.8, electric: 0.75, bullet: 0.72, zeppelin: 1.25 };

const read = ([lon, lat, clade, size, nation, capital, tech, lit]) => ({ lon, lat, clade, size, nation, capital: !!capital, tech, lit, twist: Math.abs(Math.round(lon * 7 + lat * 13)) % 3, room: 1 });
/** One town on its own, close up: the same plan and roofs as on the map. */
export function townPlan(told, nations) {
  const t = read(told);
  const band = age(t.tech);
  const u = Math.min(2, Math.max(1, Math.round(devicePixelRatio || 1)));
  const s = townSprite({ ...t, size: Math.min(4, Math.floor(t.size)) }, band, t.lit < 0.6 ? 1 : 0, 58 * u, u, nations[t.nation % 12]);
  // The map keeps its copy, so the card gets one of its own.
  const c = document.createElement('canvas');
  c.width = s.width; c.height = s.height;
  c.getContext('2d').drawImage(s, 0, 0);
  return c;
}
export class Atlas {
  towns = [];
  roads = [];
  #at = new Float32Array();
  #spots = new Float32Array();
  #clock = 0;
  #last = 0;

  clear() { this.set({ towns: [], roads: [] }); }
  set({ towns, roads }) {
    this.towns = towns.map(read);
    // How far away the next town is, in radians, so that none is drawn over its neighbour.
    const at = this.towns.map((t) => [Math.cos(t.lat * RAD) * Math.cos(t.lon * RAD), Math.cos(t.lat * RAD) * Math.sin(t.lon * RAD), Math.sin(t.lat * RAD)]);
    at.forEach((p, i) => { let c = -1; at.forEach((q, j) => { if (j !== i) c = Math.max(c, p[0] * q[0] + p[1] * q[1] + p[2] * q[2]); }); this.towns[i].room = Math.acos(Math.min(1, c)); });
    this.#spots = new Float32Array(this.towns.flatMap((t) => [t.lon, t.lat]));
    let from = 0;
    this.roads = roads.map((r, i) => {
      const n = r.p.length / 2;
      const steps = [0];
      for (let k = 1; k < n; k++) {
        const [a, b, c, d] = [r.p[k * 2 - 2] * RAD, r.p[k * 2 - 1] * RAD, r.p[k * 2] * RAD, r.p[k * 2 + 1] * RAD];
        const cos = Math.sin(b) * Math.sin(d) + Math.cos(b) * Math.cos(d) * Math.cos(a - c);
        steps.push(steps[k - 1] + Math.acos(Math.min(1, Math.max(-1, cos))));
      }
      // The same road keeps the same traffic when the map is sent again.
      const seed = Math.abs(Math.round((r.p[0] * 13 + r.p[1] * 7 + r.p[2 * n - 2] * 5 + r.p[2 * n - 1] * 3) * 10)) % 997;
      const road = { by: r.by, grade: r.g, tech: r.t, under: r.u, from, n, steps, long: steps[n - 1], nation: r.n, seed, i };
      from += n;
      return road;
    });
    this.#at = new Float32Array(roads.flatMap((r) => r.p));
  }

  /** @param opts { u: pixels per CSS pixel, night, playing, still: no movement wanted } */
  draw(g, view, now, { u, playing, still, nations }) {
    const dt = Math.min(0.1, (now - this.#last) / 1000);
    this.#last = now;
    if (playing && !still) this.#clock += dt;
    if (!this.towns.length) return;
    const zoom = view.zoom();
    const scale = view.scale();
    const near = Math.sqrt(Math.max(0.6, zoom));
    this.#ways(g, view, u, near, scale, zoom, nations);
    this.#places(g, view, u, near, scale, nations);
  }

  #ways(g, view, u, near, scale, zoom, nations) {
    if (!this.roads.length) return;
    const p = view.place(this.#at);
    // One sample in the middle says whether a road is in the dark.
    const mids = new Float32Array(this.roads.flatMap((r) => { const k = (r.from + (r.n >> 1)) * 2; return [this.#at[k], this.#at[k + 1]]; }));
    const dark = view.dark(mids);
    const groups = new Map();
    for (const r of this.roads) {
      r.dark = dark[r.i];
      const key = `${r.by} ${r.grade} ${Math.round(r.dark * 3)}`;
      let path = groups.get(key);
      if (!path) groups.set(key, (path = { path: new Path2D(), by: r.by, grade: r.grade, dark: Math.round(r.dark * 3) / 3 }));
      let pen = false;
      r.seen = 0;
      for (let k = 0; k < r.n; k++) {
        const x = p[(r.from + k) * 2];
        const y = p[(r.from + k) * 2 + 1];
        if (!Number.isFinite(x)) { pen = false; continue; }
        if (pen) {
          // A line that leaves one edge of a flat map comes back on the other.
          const far = ((r.steps[k] - r.steps[k - 1]) / scale) * 5 + 30;
          const [px, py] = [p[(r.from + k) * 2 - 2], p[(r.from + k) * 2 - 1]];
          const d = Math.hypot(x - px, y - py);
          if (d > far) pen = false; else r.seen += d;
        }
        if (pen) path.path.lineTo(x, y); else path.path.moveTo(x, y);
        pen = true;
      }
    }
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const w = u * (0.55 + 0.42 * near);
    const line = (path, color, width, dash = [], alpha = 1) => { g.globalAlpha = alpha; g.setLineDash(dash); g.lineWidth = width; g.strokeStyle = color; g.stroke(path); };
    for (const { path, by, grade, dark: d } of [...groups.values()].sort((a, b) => b.by - a.by || a.grade - b.grade)) {
      const day = 1 - 0.55 * d;
      if (by === SEA) line(path, '#dff1ff', w * 0.62, [w * 0.2, w * 3], 0.62 * day);
      else if (by === AIR) line(path, '#ffffff', w * 0.4, [w * 3.5, w * 4], 0.32 * day);
      else if (grade === 0) line(path, '#f0d49a', w * 0.8, [w * 0.1, w * 1.9], 0.95 * day);
      else if (grade === 1) { line(path, '#4a2f1c', w * 1.6, [], 0.6 * day); line(path, '#dcae6b', w * 0.85, [w * 3, w * 1.4], day); }
      else if (grade === 2) { line(path, '#3a2a20', w * 2.1, [], 0.75 * day); line(path, '#f1e2bd', w * 1.15, [], day); }
      else if (grade <= 4 && near < 1.5) { line(path, '#26201f', w * 1.9, [], 0.85 * day); line(path, '#e9c9a0', w * 0.6, [], day); }
      else if (grade <= 4) { line(path, '#26201f', w * 2.2, [], 0.9 * day); g.lineCap = 'butt'; line(path, grade === 3 ? '#e9dcc3' : '#f4f0e6', w * 1.3, [w * 1.5, w * 1.5], day); g.lineCap = 'round'; }
      else { line(path, '#0f2d3a', w * 2.7, [], 0.85 * day); line(path, '#f7fdff', w * 1.6, [], day); line(path, '#2fb9b0', w * 0.55, [], day); }
      if (d > 0.1 && by === LAND) {
        if (grade >= 4) { line(path, grade === 5 ? '#8fe9ff' : '#ffc860', w * 5, [], 0.16 * d); line(path, grade === 5 ? '#e8fbff' : '#ffe2a0', w * 0.9, grade === 5 ? [] : [w * 0.6, w * 1.9], 0.95 * d); }
      }
    }
    this.#tunnels(g, p, w);
    g.setLineDash([]);
    this.#traffic(g, p, u, near, zoom, nations);
    g.restore();
  }

  /** Under a mountain a railway shows as a pale dashed line between two stone portals. */
  #tunnels(g, p, w) {
    for (const r of this.roads) for (let i = 0; i < r.under.length; i += 2) {
      const [a, b] = [r.from + r.under[i], r.from + r.under[i + 1]];
      if (!Number.isFinite(p[a * 2]) || !Number.isFinite(p[b * 2]) || Math.hypot(p[b * 2] - p[a * 2], p[b * 2 + 1] - p[a * 2 + 1]) > 1500) continue;
      const path = new Path2D();
      for (let k = a; k <= b; k++) if (Number.isFinite(p[k * 2])) path.lineTo(p[k * 2], p[k * 2 + 1]);
      g.lineCap = 'butt';
      g.globalAlpha = 1;
      g.setLineDash([]);
      g.strokeStyle = '#6f6a63'; g.lineWidth = w * 3.4; g.stroke(path);
      g.setLineDash([w * 1.2, w * 1.6]);
      g.strokeStyle = '#d8d2c4'; g.lineWidth = w * 1; g.stroke(path);
      g.setLineDash([]);
      for (const [k, to] of [[a, a + 1], [b, b - 1]]) {
        if (!Number.isFinite(p[to * 2])) continue;
        const s = w * 2.6;
        g.save();
        g.translate(p[k * 2], p[k * 2 + 1]);
        g.rotate(Math.atan2(p[to * 2 + 1] - p[k * 2 + 1], p[to * 2] - p[k * 2]));
        g.fillStyle = '#17120f'; g.fillRect(-s * 0.35, -s * 0.45, s * 0.5, s * 0.9);
        g.fillStyle = '#c9bea8'; g.fillRect(0, -s, s * 0.45, s * 2); g.fillStyle = '#8f8674'; g.fillRect(s * 0.3, -s, s * 0.15, s * 2);
        g.restore();
      }
    }
  }

  #traffic(g, p, u, near, zoom, nations) {
    const s = u * Math.min(16, 2.6 + 2.7 * near);
    const busy = this.roads.filter((r) => (r.by !== LAND || r.grade >= 1) && r.seen > (r.by === LAND ? 34 : 60) * u).sort((a, b) => b.by - a.by || a.seed - b.seed);
    let room = zoom < 1.6 ? 46 : 110;
    for (const r of busy) {
      const kind = craftFor(r.by, r.tech);
      const pace = PACE[kind] / Math.max(1, zoom ** 0.55);
      const count = r.by === LAND ? 1 + (r.seen > 420 * u) : 1 + (r.seen > 500 * u);
      for (let c = 0; c < count && room > 0; c++) {
        // There and back, with a wait at either end.
        const lap = (this.#clock * pace) / Math.max(0.03, r.long) + r.seed / 97 + c * 0.93;
        const f = lap % 2;
        const back = f > 1;
        const at = Math.min(1, Math.max(0, ((back ? 2 - f : f) - 0.04) / 0.92)) * r.long;
        let k = 1;
        while (k < r.n - 1 && r.steps[k] < at) k++;
        const i = (r.from + k) * 2;
        const [x0, y0, x1, y1] = [p[i - 2], p[i - 1], p[i], p[i + 1]];
        if (!Number.isFinite(x0) || !Number.isFinite(x1) || Math.hypot(x1 - x0, y1 - y0) > 900 * u) continue;
        const e = (at - r.steps[k - 1]) / Math.max(1e-6, r.steps[k] - r.steps[k - 1]);
        const [x, y] = [x0 + (x1 - x0) * e, y0 + (y1 - y0) * e];
        if (x < -50 || y < -50 || x > g.canvas.width + 50 || y > g.canvas.height + 50) continue;
        const head = Math.atan2(y1 - y0, x1 - x0) + (back ? Math.PI : 0);
        room--;
        const k2 = s * SIZE[kind];
        const paint = (x, y) => { g.save(); g.translate(x, y); g.rotate(head); g.scale(k2, k2); CRAFT[kind](g, this.#clock + r.seed, r.seed, nations[r.nation % 12]); g.restore(); };
        if (r.by === AIR) {
          g.save(); g.globalAlpha = 0.3; g.translate(x + k2 * 0.6, y + k2 * 0.75); g.rotate(head); g.fillStyle = '#000'; g.beginPath(); g.ellipse(0, 0, k2 * 1.3, k2 * 0.42, 0, 0, 7); g.fill(); g.restore();
        }
        g.globalAlpha = 1 - 0.45 * r.dark;
        paint(x, y);
        if (r.dark > 0.2) {
          const nose = k2 * (kind === 'bullet' ? 2.8 : kind === 'container' ? 1.6 : 1.2);
          g.globalAlpha = r.dark;
          g.fillStyle = r.tech >= 5.5 ? '#fff2c4' : '#ffab54';
          disc(g, x + Math.cos(head) * nose, y + Math.sin(head) * nose, 0.17 * k2 + 0.5 * u); g.fill();
        }
      }
    }
    g.globalAlpha = 1;
  }

  /** Towns lie flat on the ground, so they turn and narrow with it toward the edge of the globe. */
  #places(g, view, u, near, scale, nations) {
    const n = this.towns.length;
    const p = view.place(this.#spots);
    const dark = view.dark(this.#spots);
    // A step to the east and one to the north of each town say how the ground lies on the screen there.
    const D = 0.6;
    const by = new Float32Array(n * 4);
    this.towns.forEach((t, i) => { by.set([t.lon + D / Math.max(0.15, Math.cos(t.lat * RAD)), t.lat, t.lon, t.lat + (t.lat > 85 ? -D : D)], i * 4); });
    const q = view.place(by);
    const unit = (D * RAD) / scale;
    for (let i = 0; i < n; i++) {
      const t = this.towns[i];
      const [x, y] = [p[i * 2], p[i * 2 + 1]];
      if (!Number.isFinite(x) || x < -90 || y < -90 || x > g.canvas.width + 90 || y > g.canvas.height + 90) continue;
      let m = [(q[i * 4] - x) / unit, (q[i * 4 + 1] - y) / unit, (q[i * 4 + 2] - x) / unit, (q[i * 4 + 3] - y) / unit];
      const long = Math.max(Math.hypot(m[0], m[1]), Math.hypot(m[2], m[3]));
      if (!(long > 0.2 && long < 6)) m = [1, 0, 0, -1];
      else if (long > 1.15) m = m.map((v) => (v / long) * 1.15);
      // Far away a village is a speck, near by it is a place.
      const full = Math.min(u * (8 + 5.2 * t.size) * (0.7 + 0.6 * Math.min(near, 6.5)), Math.max(u * (7 + 1.6 * t.size), (t.room * 0.92) / scale));
      const px = Math.max(7, Math.round(2 ** (Math.round(Math.log2(full) * 5) / 5)));
      const band = age(t.tech);
      const flag = nations[t.nation % 12];
      const size = Math.min(4, Math.floor(t.size));
      const put = (night, alpha) => { const s = townSprite({ ...t, size }, band, night, px, u, flag); g.globalAlpha = alpha; g.drawImage(s, (-s.width / 2) * (full / px), (-s.height / 2) * (full / px), s.width * (full / px), s.height * (full / px)); };
      g.setTransform(m[0], m[1], -m[2], -m[3], x, y);
      put(0, 1);
      const d = dark[i];
      if (d > 0.04) put(t.tech >= 5.5 ? 2 : 1, d * (t.tech >= 5.5 ? 0.35 + 0.65 * t.lit : 1));
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
  }
}
