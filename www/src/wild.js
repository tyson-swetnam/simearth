// Rivers, volcanoes and forest fires, drawn as vectors over the planet and under the towns.
// The simulation says where (crates/web/src/wild.rs); this decides how it looks.

const hash = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

export class Wild {
  #rivers = { at: new Float32Array(), size: [], from: [] };
  #lava = { at: new Float32Array(), from: [], of: [] };
  #peaks = [];
  #fires = [];
  #spots = new Float32Array();
  #flames = new Float32Array();
  #clock = 0;
  #last = 0;

  clear() { this.set({ rivers: [], volcanoes: [], fires: [] }); }
  get volcanoes() { return this.#peaks; }
  get fires() { return this.#fires; }
  get rivers() { return this.#rivers.from.length; }

  set({ rivers, volcanoes, fires }) {
    if (rivers) {
      const at = [];
      const size = [];
      const from = [];
      for (const r of rivers) {
        from.push([size.length, r.length / 3]);
        for (let i = 0; i < r.length; i += 3) { at.push(r[i], r[i + 1]); size.push(r[i + 2]); }
      }
      this.#rivers = { at: new Float32Array(at), size, from };
    }
    if (volcanoes) {
      this.#peaks = volcanoes;
      this.#spots = new Float32Array(volcanoes.flatMap((v) => [v.lon, v.lat]));
      const at = [];
      const from = [];
      volcanoes.forEach((v, i) => v.flows.forEach((l) => { from.push([at.length / 2, l.length / 2, i]); at.push(...l); }));
      this.#lava = { at: new Float32Array(at), from };
    }
    if (fires) {
      this.#fires = fires.map(([lon, lat, near]) => ({ lon, lat, near }));
      this.#flames = new Float32Array(fires.flatMap((f) => [f[0], f[1]]));
    }
  }

  /** @param opts { u: pixels per CSS pixel, still: no movement wanted } */
  draw(g, view, now, { u, still }) {
    const dt = Math.min(0.1, (now - this.#last) / 1000);
    this.#last = now;
    if (!still) this.#clock += dt;
    const zoom = view.zoom();
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    if (this.#rivers.from.length) this.#water(g, view, u, zoom);
    if (this.#peaks.length) this.#fireMountains(g, view, u, zoom);
    if (this.#fires.length) this.#burning(g, view, u, zoom);
    g.restore();
  }

  #water(g, view, u, zoom) {
    const { at, size, from } = this.#rivers;
    const p = view.place(at);
    // Far out only great rivers show; closer in, their feeders.
    const least = zoom < 1.3 ? 5 : zoom < 2.2 ? 4 : zoom < 3.5 ? 3 : 0;
    const paths = new Map();
    const far = Math.max(60, 26 * zoom) * u;
    for (const [a, n] of from) {
      for (let k = a + 1; k < a + n; k++) {
        const s = size[k];
        if (s < least) continue;
        const [x0, y0, x1, y1] = [p[k * 2 - 2], p[k * 2 - 1], p[k * 2], p[k * 2 + 1]];
        if (!Number.isFinite(x0) || !Number.isFinite(x1) || Math.abs(x1 - x0) + Math.abs(y1 - y0) > far) continue;
        let path = paths.get(s);
        if (!path) paths.set(s, (path = new Path2D()));
        path.moveTo(x0, y0);
        path.lineTo(x1, y1);
      }
    }
    const near = Math.min(3.4, zoom ** 0.55);
    for (const [s, path] of [...paths].sort((a, b) => a[0] - b[0])) {
      const w = u * near * (0.35 + 0.15 * s);
      g.globalAlpha = 0.35;
      g.strokeStyle = '#0d2c47';
      g.lineWidth = w * 1.7;
      g.stroke(path);
      g.globalAlpha = 0.95;
      g.strokeStyle = '#4b9ccb';
      g.lineWidth = w;
      g.stroke(path);
    }
    g.globalAlpha = 1;
  }

  #fireMountains(g, view, u, zoom) {
    const near = Math.sqrt(Math.max(0.6, zoom));
    const p = view.place(this.#lava.at);
    const w = u * (0.7 + 0.75 * near);
    for (const [a, n, i] of this.#lava.from) {
      const v = this.#peaks[i];
      if (zoom < 1.5 && v.heat < 2) continue;
      const path = new Path2D();
      let ok = 0;
      for (let k = a; k < a + n; k++) {
        const [x, y] = [p[k * 2], p[k * 2 + 1]];
        if (!Number.isFinite(x) || (ok && Math.abs(x - p[k * 2 - 2]) > 200 * u)) { ok = 0; continue; }
        if (ok++) path.lineTo(x, y); else path.moveTo(x, y);
      }
      g.setLineDash([]);
      g.globalAlpha = v.heat > 1 ? 0.95 : 0.7;
      g.strokeStyle = '#3b302c'; g.lineWidth = w * 2.7; g.stroke(path);
      g.strokeStyle = '#120e10'; g.lineWidth = w * 2.1; g.stroke(path);
      if (v.heat > 1) {
        // The crust hides most of it. What shows is the channel, creeping downhill.
        g.globalAlpha = 0.5 + 0.12 * v.heat;
        g.strokeStyle = '#b8321a'; g.lineWidth = w * 0.75;
        g.setLineDash([w * 3, w * 1.7, w * 1.2, w * 2.2]);
        g.lineDashOffset = -this.#clock * w * 0.9;
        g.stroke(path);
        g.strokeStyle = '#ffb040'; g.lineWidth = w * 0.32; g.stroke(path);
        g.setLineDash([]);
      }
    }
    const at = view.place(this.#spots);
    const dark = view.dark(this.#spots);
    const list = this.#peaks.map((v, i) => [v, at[i * 2], at[i * 2 + 1], dark[i], i]).filter((r) => Number.isFinite(r[1]) && r[1] > -80 && r[2] > -80 && r[1] < g.canvas.width + 80 && r[2] < g.canvas.height + 200);
    list.sort((a, b) => a[2] - b[2]);
    for (const [v, x, y, d, i] of list) {
      if (zoom < 1 && v.heat < 2) continue;
      const s = u * (6.5 + 5 * v.size) * (v.heat > 1 ? 1.35 : 1) * (0.55 + 0.62 * Math.min(near, 4.6)) * (v.heat > 1 || zoom > 1.6 ? 1 : 0.7);
      g.save();
      g.translate(x, y);
      g.scale(s * (v.broad ? 1 : 1.5), s * (v.broad ? 1 : 0.86));
      cone(g, v, d, i);
      if (v.heat) plume(g, v, this.#clock + i * 3.7, d, i);
      g.restore();
    }
    g.globalAlpha = 1;
  }

  #burning(g, view, u, zoom) {
    const p = view.place(this.#flames);
    const dark = view.dark(this.#flames);
    const near = Math.sqrt(Math.max(0.6, zoom));
    const list = [];
    this.#fires.forEach((f, i) => { const [x, y] = [p[i * 2] + (hash(i) - 0.5) * 5 * u * near, p[i * 2 + 1] + (hash(i + 3) - 0.5) * 7 * u * near]; if (Number.isFinite(x) && x > -60 && y > -60 && x < g.canvas.width + 60 && y < g.canvas.height + 140) list.push([f, x, y, dark[i], i]); });
    list.sort((a, b) => a[2] - b[2]);
    const t = this.#clock;
    // Smoke first, all of it drifting one way, so that a great fire makes one great cloud.
    for (const [f, x, y, d, i] of list) {
      if (f.near < 2 && zoom < 1.2) continue;
      const s = u * (2.6 + 0.35 * f.near) * near;
      for (let k = 0; k < 5; k++) {
        const e = (t * 0.16 + k / 5 + hash(i)) % 1;
        g.globalAlpha = (0.34 + 0.02 * f.near) * Math.sin(Math.PI * Math.min(1, e * 1.15)) * (1 - 0.5 * d);
        g.fillStyle = k % 2 ? '#4c4540' : '#81776d';
        g.beginPath();
        g.arc(x + s * (0.4 + e * 4.4 + 0.5 * hash(i + k)), y - s * (1.3 + e * 3.4), s * (0.5 + 1.7 * e), 0, 7);
        g.fill();
      }
    }
    for (const [f, x, y, d, i] of list) {
      // In the heart of a great fire a few tall flames stand for many.
      const deep = f.near > 5;
      if (deep && hash(i + 9) < 0.6) continue;
      const s = u * (2.5 + 0.28 * f.near) * near * (0.75 + 0.5 * hash(i + 5)) * (deep ? 1.5 : 1);
      if (d > 0.05) {
        const r = s * 4.5;
        const glow = g.createRadialGradient(x, y, 0, x, y, r);
        glow.addColorStop(0, '#ff8a2c');
        glow.addColorStop(1, '#ff5a1000');
        g.globalAlpha = 0.55 * d;
        g.fillStyle = glow;
        g.fillRect(x - r, y - r, 2 * r, 2 * r);
      }
      g.globalAlpha = 0.75;
      g.fillStyle = '#1d1512';
      g.beginPath(); g.ellipse(x, y + s * 0.1, s * 1.15, s * 0.42, 0, 0, 7); g.fill();
      g.globalAlpha = 1;
      const tongues = f.near > 3 ? 3 : 2;
      for (let k = 0; k < tongues; k++) {
        const lick = 1 + 0.22 * Math.sin(t * 9 + i * 2.1 + k * 1.9) + 0.12 * Math.sin(t * 17 + i + k);
        const [cx, big] = [x + s * (k - (tongues - 1) / 2) * 0.62, s * [1.45, 1.9, 1.3][k] * lick];
        for (const [c, m] of [['#d8371a', 1], ['#ff8c21', 0.7], ['#ffe07a', 0.38]]) flame(g, cx, y + s * 0.16, s * 0.52 * m, big * m, Math.sin(t * 7 + i + k) * s * 0.14, c);
      }
    }
    g.globalAlpha = 1;
  }
}

function flame(g, x, y, w, h, lean, color) {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x, y);
  g.bezierCurveTo(x - w * 1.35, y - h * 0.12, x - w * 0.8, y - h * 0.55, x + lean, y - h);
  g.bezierCurveTo(x + w * 0.45, y - h * 0.62, x + w * 1.45, y - h * 0.3, x, y);
  g.fill();
}

/** A mountain standing on (0, 0), about two units wide. Light comes from the left, as on the map. */
function cone(g, v, d, seed) {
  const night = 1 - 0.55 * d;
  g.globalAlpha = 1;
  const shade = (r, gg, b) => `rgb(${r * night} ${gg * night} ${(b + 14 * d) * night})`;
  const poly = (color, ...q) => { g.fillStyle = color; g.beginPath(); for (let i = 0; i < q.length; i += 2) g.lineTo(q[i], q[i + 1]); g.closePath(); g.fill(); };
  if (v.broad) {
    // A shield: low, wide and dark, with a lake of lava for a crater.
    g.fillStyle = shade(52, 44, 44);
    g.beginPath(); g.moveTo(-1.7, 0.1); g.quadraticCurveTo(-0.6, -0.62, 0, -0.62); g.quadraticCurveTo(0.6, -0.62, 1.7, 0.1); g.closePath(); g.fill();
    g.fillStyle = shade(84, 72, 68);
    g.beginPath(); g.moveTo(-1.7, 0.1); g.quadraticCurveTo(-0.6, -0.62, -0.1, -0.62); g.quadraticCurveTo(-0.25, -0.2, -0.5, 0.1); g.closePath(); g.fill();
    g.fillStyle = v.heat > 1 ? '#ff7a22' : shade(26, 20, 22);
    g.beginPath(); g.ellipse(0, -0.58, 0.36, 0.1, 0, 0, 7); g.fill();
    return;
  }
  // A stratovolcano: steep, hollow-sided, cut off at the crater, streaked with ash.
  const top = -1.75;
  const side = (s) => { g.lineTo(0.2 * s, top); g.quadraticCurveTo(0.42 * s, -0.75, 1.15 * s, 0.1); };
  g.fillStyle = shade(142, 124, 112);
  g.beginPath(); g.moveTo(0, 0.18); side(-1); g.lineTo(0, 0.18); g.lineTo(-1.15, 0.1); g.quadraticCurveTo(-0.42, -0.75, -0.2, top); g.lineTo(0.05, top); g.lineTo(0.1, 0.18); g.closePath(); g.fill();
  g.fillStyle = shade(78, 66, 68);
  g.beginPath(); g.moveTo(0.05, top); side(1); g.lineTo(0.1, 0.18); g.lineTo(-0.08, -0.5); g.closePath(); g.fill();
  poly(shade(104, 90, 84), -0.12, -1.15, -0.3, -0.3, -0.5, 0.12, -0.2, 0.14, -0.05, -0.5);
  poly(shade(54, 46, 50), 0.22, -1.0, 0.36, -0.35, 0.62, 0.12, 0.4, 0.14, 0.2, -0.4);
  if (v.snow) {
    poly(`rgb(${245 * night} ${248 * night} 255)`, -0.2, top, -0.31, -1.18, -0.2, -1.3, -0.13, -1.02, -0.04, -1.27, 0.05, -1.05, 0.05, top);
    poly(shade(176, 190, 212), 0.05, top, 0.05, -1.05, 0.14, -1.25, 0.22, -1.03, 0.32, -1.18, 0.2, top);
  }
  if (v.heat > 1) {
    // Fresh lava down the near side, black at the edges.
    const bend = 0.14 * (hash(seed) - 0.5);
    g.lineCap = 'round';
    for (const [c, w] of [['#140f10', 0.2], ['#c93a18', 0.09], ['#ffc04a', 0.035]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(-0.02, top + 0.05); g.quadraticCurveTo(-0.2 + bend, -0.9, 0.02 + bend, 0.1); g.stroke(); }
  }
  g.fillStyle = v.heat > 1 ? '#ff8a2a' : shade(38, 30, 34);
  g.beginPath(); g.ellipse(0, top, 0.2, 0.07, 0, 0, 7); g.fill();
}

/** Steam from a sleeper, a column of ash and a fountain of sparks from one that is awake. */
function plume(g, v, t, d, seed) {
  const top = v.broad ? -0.58 : -1.75;
  if (v.heat > 1) {
    const r = 1.1 + 0.25 * v.heat;
    const glow = g.createRadialGradient(0, top, 0, 0, top, r);
    glow.addColorStop(0, '#ff9a3c');
    glow.addColorStop(1, '#ff4a1000');
    g.globalAlpha = 0.22 + 0.5 * d;
    g.fillStyle = glow;
    g.fillRect(-r, top - r, 2 * r, 2 * r);
  }
  const n = v.heat < 2 ? 4 : v.broad ? 5 : 9;
  const high = v.heat < 2 ? 1.1 : v.broad ? 1.6 : 1.5 + 0.75 * v.heat;
  for (let k = 0; k < n; k++) {
    const e = (t * (v.heat < 2 ? 0.14 : 0.2) + k / n) % 1;
    // Ash climbs fast, then spreads with the wind.
    const y = top - high * (1 - (1 - e) ** 1.7);
    const x = 0.55 * high * e * e + 0.09 * Math.sin(k * 2.4 + t);
    g.globalAlpha = (v.heat < 2 ? 0.4 : 0.82) * Math.min(1, e * 9) * (1 - e) ** 0.7 * (1 - 0.45 * d);
    g.fillStyle = v.heat < 2 ? '#e9ecef' : ['#4a4346', '#6b6163', '#3a3438'][k % 3];
    g.beginPath(); g.arc(x, y, 0.13 + (v.heat < 2 ? 0.25 : 0.2 + 0.13 * v.heat) * e, 0, 7); g.fill();
  }
  if (v.heat > 2) {
    for (let k = 0; k < 9; k++) {
      const e = (t * 0.9 + hash(seed + k)) % 1;
      const vx = (hash(k * 3 + seed) - 0.5) * 1.5;
      g.globalAlpha = 1 - e;
      g.fillStyle = k % 2 ? '#ffd36a' : '#ff6a24';
      g.beginPath(); g.arc(vx * e, top - 1.5 * e + 1.9 * e * e, 0.045, 0, 7); g.fill();
    }
  }
  g.globalAlpha = 1;
}
