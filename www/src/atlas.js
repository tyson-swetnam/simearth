// Towns, the roads between them, and what moves along those roads, drawn as vectors over the planet.
// The simulation decides where everything is (crates/web/src/towns.rs); this only decides how it looks.

const LAND = 0;
const SEA = 1;
const AIR = 2;
const RAD = Math.PI / 180;

/** Colours for each age: walls in the light, walls in the shade, roof, trim. */
const PAINT = [
  ['#c99a5e', '#8a5f38', '#e6c78a', '#5a3d26'], // huts of hide, wood and mud
  ['#e2cfa6', '#a98a62', '#c9603a', '#6b4630'], // stone and tile
  ['#d97b52', '#7d3b2f', '#4c4b5a', '#3d2a2a'], // brick and slate
  ['#f3ead6', '#7a6f86', '#4f93b8', '#3a3f55'], // concrete and glass
  ['#fbffff', '#6d9db5', '#35d0c2', '#2b5468'], // whatever comes after
];
const age = (tech) => (tech < 3 ? 0 : tech < 5 ? 1 : tech < 6 ? 2 : tech < 7.4 ? 3 : 4);

/** Where the buildings of a town stand, back row first: across, down, width, height, all in town units. */
function plan(style, size, band) {
  const n = [1, 3, 6, 10, 15][size];
  const out = [];
  const tall = [0.8, 1, 1.25, 2.1, 2.6][band] * (0.8 + size * 0.12);
  for (let i = 0; i < n; i++) {
    // A sunflower spiral, nudged onto the lattice each people likes.
    const r = Math.sqrt((i + 0.35) / n) * (n > 1 ? 1 : 0);
    let a = i * 2.39996;
    if (style === 0) a = Math.round(a / (Math.PI / 3)) * (Math.PI / 3) + 0.26;
    if (style === 2) a = Math.round(a / (Math.PI / 5)) * (Math.PI / 5) - Math.PI / 2;
    let x = Math.cos(a) * r * 0.78;
    let y = Math.sin(a) * r * 0.46;
    if (style === 1) { const k = Math.ceil(Math.sqrt(n)); x = ((i % k) - (k - 1) / 2) * (1.5 / k); y = (Math.floor(i / k) - (Math.ceil(n / k) - 1) / 2) * (0.95 / k); }
    const mid = 1 - Math.hypot(x, y * 1.6);
    const luck = ((i * 7919 + size * 104729) % 97) / 97;
    const w = [0.62, 0.5, 0.4, 0.33, 0.29][size] * (0.85 + 0.3 * luck);
    out.push([x, y, w, w * (0.75 + tall * Math.max(0.1, mid) * (0.35 + 0.65 * luck))]);
  }
  return out.sort((a, b) => a[1] - b[1]);
}

/** One building, standing on (x, y), `w` wide and `h` high. */
function building(g, style, band, x, y, w, h, k) {
  const [light, shade, roof, trim] = PAINT[band];
  const l = x - w / 2;
  const r = x + w / 2;
  const fill = (c, ...p) => { g.fillStyle = c; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
  if (style === 0) {
    const peak = x + w * 0.08;
    fill(light, l, y, peak, y - h * 1.1, peak, y + w * 0.1);
    fill(shade, r, y, peak, y - h * 1.1, peak, y + w * 0.1);
    if (band > 0) { const t = 0.3; fill(roof, peak - (peak - l) * t, y - h * 1.1 * (1 - t), peak, y - h * 1.1, peak + (r - peak) * t, y - h * 1.1 * (1 - t)); }
  } else if (style === 1) {
    const d = w * 0.22;
    fill(light, l, y, x + w * 0.12, y, x + w * 0.12, y - h, l, y - h);
    fill(shade, x + w * 0.12, y, r, y - d * 0.6, r, y - h - d * 0.6, x + w * 0.12, y - h);
    fill(roof, l, y - h, x + w * 0.12, y - h, r, y - h - d * 0.6, x - w * 0.12, y - h - d * 0.6);
  } else if (style === 2) {
    const e = Math.max(h - w * 0.5, h * 0.45);
    fill(light, l, y, x, y, x, y - h, l - w * 0.06, y - e);
    fill(shade, x, y, r, y, r + w * 0.06, y - e, x, y - h);
    fill(roof, l - w * 0.06, y - e, x, y - h, r + w * 0.06, y - e, x, y - h + w * 0.2);
  } else {
    const b = Math.max(0, h - w * 0.62);
    const dome = (c, from, to) => { g.fillStyle = c; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (from ? w / 2 : -w / 2), y); g.lineTo(x + (from ? w / 2 : -w / 2), y - b); g.ellipse(x, y - b, w / 2, w * 0.56, 0, from ? 0 : Math.PI, to, !!from); g.closePath(); g.fill(); };
    dome(light, false, Math.PI * 1.62);
    dome(shade, true, Math.PI * 1.62);
    g.fillStyle = roof;
    g.beginPath(); g.ellipse(x - w * 0.14, y - b - w * 0.3, w * 0.12, w * 0.16, 0.5, 0, 7); g.fill();
  }
  if (band === 2 && k % 3 === 0) { g.fillStyle = trim; g.fillRect(x + w * 0.12, y - h - w * 0.45, w * 0.16, w * 0.6); }
  if (band === 4 && k % 4 === 0) { g.fillStyle = roof; g.fillRect(x - w * 0.03, y - h * 1.12 - w * 0.6, w * 0.06, w * 0.7); }
}

const sprites = new Map();
/** A town as a small picture, `px` pixels across. `night` is 0 for day, 1 for firelight, 2 for electric light. */
function sprite(style, size, band, night, px) {
  const key = (((style * 5 + size) * 5 + band) * 3 + night) * 1000 + px;
  let c = sprites.get(key);
  if (c) return c;
  if (sprites.size > 700) sprites.clear();
  c = document.createElement('canvas');
  c.width = Math.ceil(px * 1.5);
  c.height = Math.ceil(px * 1.9);
  const g = c.getContext('2d');
  g.translate(c.width / 2, px * 1.3);
  const s = px / 2.1;
  g.scale(s, s);
  if (night === 2) {
    const glow = g.createRadialGradient(0, -0.1, 0.05, 0, -0.1, 1.25);
    glow.addColorStop(0, '#ffe3a0f0');
    glow.addColorStop(0.45, '#ffb84d78');
    glow.addColorStop(1, '#ff9a2e00');
    g.fillStyle = glow;
    g.fillRect(-1.6, -1.6, 3.2, 3);
  } else if (night === 1) {
    const glow = g.createRadialGradient(0, 0, 0.02, 0, 0, 0.8);
    glow.addColorStop(0, '#ff9a3c80');
    glow.addColorStop(1, '#ff7a1e00');
    g.fillStyle = glow;
    g.fillRect(-1, -1, 2, 2);
  }
  // The ground a town stands on has its people's shape, seen aslant.
  const rim = 0.5 + 0.12 * size;
  g.beginPath();
  if (style === 3) g.ellipse(0, 0, rim * 1.1, rim * 0.62, 0, 0, 7);
  else {
    const n = [3, 4, 5][style];
    for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n + (n === 4 ? Math.PI / 4 : 0); g.lineTo(Math.cos(a) * rim * 1.3, Math.sin(a) * rim * 0.72 + (n === 3 ? rim * 0.12 : 0)); }
    g.closePath();
  }
  g.fillStyle = night ? '#1b1a22d0' : ['#a98852e0', '#cdb27ce0', '#9b8f82e0', '#8f959ae0', '#a9c9c0e0'][band];
  g.fill();
  g.lineWidth = 0.05;
  g.strokeStyle = night ? '#00000060' : '#2a201890';
  g.stroke();
  plan(style, size, band).forEach(([x, y, w, h], k) => {
    building(g, style, band, x, y, w, h, k);
    if (night) {
      // Dim the building just drawn, then light its windows.
      g.save();
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = '#0d1226b8';
      g.fillRect(x - w * 0.62, y - h * 1.6 - w * 0.5, w * 1.24, h * 1.6 + w * 0.65);
      g.restore();
    }
  });
  if (night) plan(style, size, band).forEach(([x, y, w, h], k) => lights(g, style, x, y, w, h, night, k));
  if (night === 2 && px < 34) {
    // From far off a lit town is a scatter of sparks.
    const n = 5 + size * 5;
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996;
      const r = Math.sqrt((i + 0.3) / n) * rim * 1.15;
      g.fillStyle = i % 4 ? '#ffe39a' : '#ffffff';
      const d = 1.25 / s + 0.03;
      g.fillRect(Math.cos(a) * r - d / 2, Math.sin(a) * r * 0.62 - 0.22 - d / 2, d, d);
    }
  }
  sprites.set(key, c);
  return c;
}
/** The windows alone. */
function lights(g, style, x, y, w, h, night, k) {
  const rows = Math.max(1, Math.min(7, Math.round((h * 0.8) / (w * 0.4))));
  for (let i = 0; i < rows * 2; i++) {
    if (((k + 3) * (i + 5) * 31) % 7 < (night === 1 ? 4 : 2)) continue;
    const row = Math.floor(i / 2);
    const taper = style === 0 ? 1 - (row + 0.5) / (rows + 0.5) : 1;
    g.fillStyle = night === 1 ? '#ffa94f' : k % 5 === 0 ? '#c8ecff' : '#ffe9a8';
    g.fillRect(x + (i % 2 ? 0.16 : -0.3) * w * taper, y - w * 0.2 - row * ((h * 0.74) / rows), w * 0.17, w * 0.17);
  }
}

// ---------- what moves ----------
const BOXES = ['#c8412b', '#3f7fb0', '#dcb35c', '#5d8a45', '#e8e2d2', '#8a5fa0'];
/** Each is drawn pointing right, about two units long, at the origin. `flip` says it is upside down. */
const CRAFT = {
  cart(g) {
    g.fillStyle = '#6b4630'; g.fillRect(-0.7, -0.55, 0.95, 0.4);
    g.fillStyle = '#efe0b8'; g.beginPath(); g.ellipse(-0.23, -0.55, 0.47, 0.4, 0, Math.PI, 0); g.fill();
    g.fillStyle = '#2a1c14'; for (const x of [-0.5, 0.05]) { g.beginPath(); g.arc(x, -0.1, 0.18, 0, 7); g.fill(); }
    g.fillStyle = '#8a5f38'; g.fillRect(0.38, -0.5, 0.45, 0.3); g.fillRect(0.72, -0.72, 0.2, 0.3);
  },
  sail(g) {
    g.fillStyle = '#5a3420'; g.beginPath(); g.moveTo(-0.95, -0.28); g.lineTo(0.95, -0.38); g.quadraticCurveTo(0.7, 0.12, 0.45, 0.12); g.lineTo(-0.65, 0.12); g.closePath(); g.fill();
    g.fillStyle = '#f6efdc'; g.beginPath(); g.moveTo(-0.55, -1.2); g.quadraticCurveTo(0.05, -0.85, -0.5, -0.38); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(0.1, -1.45); g.quadraticCurveTo(0.85, -0.95, 0.12, -0.42); g.closePath(); g.fill();
    g.strokeStyle = '#3a2418'; g.lineWidth = 0.07; g.beginPath(); g.moveTo(-0.55, -1.3); g.lineTo(-0.52, -0.3); g.moveTo(0.1, -1.55); g.lineTo(0.12, -0.32); g.stroke();
  },
  steamer(g, t) {
    smoke(g, 0.05, -1.05, t, '#5e5a5c');
    g.fillStyle = '#2b3440'; g.beginPath(); g.moveTo(-1, -0.35); g.lineTo(1, -0.42); g.lineTo(0.8, 0.12); g.lineTo(-0.85, 0.12); g.closePath(); g.fill();
    g.fillStyle = '#c8412b'; g.fillRect(-0.86, 0.02, 1.68, 0.12);
    g.fillStyle = '#efe6d0'; g.fillRect(-0.5, -0.66, 0.95, 0.32);
    g.fillStyle = '#c8412b'; g.fillRect(-0.1, -1.05, 0.24, 0.42); g.fillStyle = '#1c1c20'; g.fillRect(-0.1, -1.08, 0.24, 0.12);
  },
  container(g, t, seed) {
    g.fillStyle = '#26415e'; g.beginPath(); g.moveTo(-1.5, -0.3); g.lineTo(1.6, -0.36); g.lineTo(1.35, 0.16); g.lineTo(-1.42, 0.16); g.closePath(); g.fill();
    g.fillStyle = '#b13b28'; g.fillRect(-1.4, 0.05, 2.76, 0.12);
    for (let i = 0; i < 8; i++) for (let k = 0; k < (i % 7 ? 3 : 2); k++) { g.fillStyle = BOXES[(i * 5 + k * 3 + seed) % 6]; g.fillRect(-0.95 + i * 0.28, -0.53 - k * 0.2, 0.26, 0.18); }
    g.fillStyle = '#f3efe4'; g.fillRect(-1.36, -1.12, 0.32, 0.82); g.fillStyle = '#26415e'; g.fillRect(-1.36, -1.02, 0.34, 0.1);
  },
  train(g, t, seed) {
    smoke(g, 1.05, -0.85, t, '#efe9dd');
    for (let i = 0; i < 3; i++) { g.fillStyle = ['#8c3b2a', '#4f6b45', '#7a5a34'][(i + seed) % 3]; g.fillRect(-1.75 + i * 0.75, -0.55, 0.66, 0.45); }
    g.fillStyle = '#23262c'; g.fillRect(0.5, -0.5, 0.85, 0.38); g.fillRect(0.5, -0.78, 0.3, 0.4); g.fillRect(1.05, -0.8, 0.14, 0.35);
    g.fillStyle = '#dcb35c'; g.fillRect(0.5, -0.82, 0.32, 0.07); g.fillStyle = '#111'; for (let x = -1.6; x < 1.3; x += 0.36) { g.beginPath(); g.arc(x, -0.05, 0.1, 0, 7); g.fill(); }
  },
  electric(g, t, seed) {
    for (let i = 0; i < 4; i++) { g.fillStyle = i === 3 ? '#e8e2d2' : BOXES[(i + seed) % 4]; g.fillRect(-1.8 + i * 0.85, -0.55, 0.78, 0.46); g.fillStyle = '#1f2a36'; g.fillRect(-1.72 + i * 0.85, -0.46, 0.6, 0.14); }
  },
  bullet(g) {
    g.fillStyle = '#f6fafb'; g.beginPath(); g.moveTo(-2.6, -0.1); g.quadraticCurveTo(-2.4, -0.55, -1.6, -0.55); g.lineTo(1.5, -0.55); g.quadraticCurveTo(2.3, -0.5, 2.9, -0.08); g.lineTo(2.8, 0.02); g.lineTo(-2.5, 0.02); g.closePath(); g.fill();
    g.fillStyle = '#24465c'; g.fillRect(-1.9, -0.42, 3.3, 0.13); g.fillStyle = '#30c3b8'; g.fillRect(-2.4, -0.18, 5, 0.08);
  },
  zeppelin(g, t) {
    const bob = Math.sin(t * 1.3) * 0.05;
    g.translate(0, bob);
    g.fillStyle = '#6d5840'; g.fillRect(-0.35, 0.42, 0.75, 0.2);
    g.fillStyle = '#c0cad0'; g.beginPath(); g.ellipse(0, 0, 1.45, 0.48, 0, 0, 7); g.fill();
    g.fillStyle = '#eff4f4'; g.beginPath(); g.ellipse(0.05, -0.13, 1.25, 0.27, 0, 0, 7); g.fill();
    g.fillStyle = '#c96f3c'; g.beginPath(); g.moveTo(-1.05, 0); g.lineTo(-1.65, -0.5); g.lineTo(-1.45, 0); g.lineTo(-1.65, 0.5); g.closePath(); g.fill();
    g.fillRect(-0.9, -0.03, 2.15, 0.07);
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

export class Atlas {
  towns = [];
  roads = [];
  #at = new Float32Array();
  #spots = new Float32Array();
  #clock = 0;
  #last = 0;

  clear() { this.set({ towns: [], roads: [] }); }
  set({ towns, roads }) {
    this.towns = towns.map(([lon, lat, style, size, nation, capital, tech, lit]) => ({ lon, lat, style, size, nation, capital: !!capital, tech, lit }));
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
      const road = { by: r.by, grade: r.g, tech: r.t, under: r.u, from, n, steps, long: steps[n - 1], seed, i };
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
    this.#ways(g, view, u, near, scale, zoom);
    this.#places(g, view, u, near, nations);
  }

  #ways(g, view, u, near, scale, zoom) {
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
    this.#traffic(g, p, u, near, zoom);
    g.restore();
  }

  /** Under a mountain a railway shows as a pale dashed line between two stone arches. */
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
      for (const k of [a, b]) {
        const [x, y, s] = [p[k * 2], p[k * 2 + 1], w * 2.9];
        g.fillStyle = '#b9ae9a'; g.beginPath(); g.moveTo(x - s, y + s * 0.6); g.lineTo(x - s, y - s * 0.3); g.arc(x, y - s * 0.3, s, Math.PI, 0); g.lineTo(x + s, y + s * 0.6); g.closePath(); g.fill();
        g.fillStyle = '#17120f'; g.beginPath(); g.moveTo(x - s * 0.6, y + s * 0.6); g.lineTo(x - s * 0.6, y - s * 0.2); g.arc(x, y - s * 0.2, s * 0.6, Math.PI, 0); g.lineTo(x + s * 0.6, y + s * 0.6); g.closePath(); g.fill();
      }
    }
  }

  #traffic(g, p, u, near, zoom) {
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
        const dir = Math.sign(x1 - x0 || 1) * (back ? -1 : 1);
        // Trains lean along their line. Ships and airships stay upright.
        const lean = r.by === LAND ? Math.atan2((y1 - y0) * Math.sign(x1 - x0 || 1), Math.abs(x1 - x0)) * 0.85 : 0;
        room--;
        const k2 = s * SIZE[kind];
        if (r.by === AIR) {
          g.globalAlpha = 0.28;
          g.fillStyle = '#000';
          g.beginPath(); g.ellipse(x, y + k2 * 0.4, k2 * 1.1, k2 * 0.28, 0, 0, 7); g.fill();
        }
        g.save();
        g.globalAlpha = 1 - 0.45 * r.dark;
        g.translate(x, y - (r.by === AIR ? k2 * 1.6 : 0));
        g.rotate(lean);
        g.scale(k2 * dir, k2);
        CRAFT[kind](g, this.#clock + r.seed, r.seed);
        g.restore();
        if (r.dark > 0.2) {
          g.globalAlpha = r.dark;
          g.fillStyle = r.tech >= 5.5 ? '#fff2c4' : '#ffab54';
          g.beginPath(); g.arc(x + k2 * dir * (kind === 'bullet' ? 2.4 : 0.9), y - (r.by === AIR ? k2 * 1.4 : k2 * 0.35), 0.17 * k2 + 0.5 * u, 0, 7); g.fill();
        }
      }
    }
    g.globalAlpha = 1;
  }

  #places(g, view, u, near, nations) {
    const p = view.place(this.#spots);
    const dark = view.dark(this.#spots);
    const seen = [];
    this.towns.forEach((t, i) => {
      const x = p[i * 2];
      const y = p[i * 2 + 1];
      if (!Number.isFinite(x) || x < -60 || y < -60 || x > g.canvas.width + 60 || y > g.canvas.height + 60) return;
      seen.push([t, x, y, dark[i]]);
    });
    seen.sort((a, b) => a[2] - b[2]);
    for (const [t, x, y, d] of seen) {
      // Far away a village is a speck, near by it is a place.
      const full = u * (6.5 + 4.4 * t.size) * (0.62 + 0.55 * Math.min(near, 5.2));
      const size = Math.min(4, Math.floor(full < 12 * u ? Math.min(t.size, 1) : full < 22 * u ? Math.min(t.size, 2) : t.size));
      const px = Math.max(8, Math.round(Math.round(Math.log2(full) * 5) === 0 ? full : 2 ** (Math.round(Math.log2(full) * 5) / 5)));
      const band = age(t.tech);
      const put = (night, alpha) => { const s = sprite(t.style, size, band, night, px); g.globalAlpha = alpha; g.drawImage(s, Math.round(x - s.width / 2), Math.round(y - px * 1.3)); };
      put(0, 1);
      if (d > 0.04) put(t.tech >= 5.5 ? 2 : 1, d * (t.tech >= 5.5 ? 0.35 + 0.65 * t.lit : 1));
      if (t.capital && px > 13 * u) {
        const top = y - px * [0.75, 0.8, 0.85, 1.12, 1.22][band];
        g.globalAlpha = 1;
        g.strokeStyle = '#1a1512';
        g.lineWidth = Math.max(1, px * 0.03);
        g.beginPath(); g.moveTo(x, y - px * 0.3); g.lineTo(x, top); g.stroke();
        g.fillStyle = nations[t.nation % 12];
        g.beginPath(); g.moveTo(x, top); g.lineTo(x + px * 0.3, top + px * 0.09); g.lineTo(x, top + px * 0.18); g.closePath(); g.fill();
      }
    }
    g.globalAlpha = 1;
  }
}
