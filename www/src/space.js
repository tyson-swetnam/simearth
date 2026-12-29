// Everything between the ground and the moons: satellites, rockets, and the arks being built and leaving.

const LEAVE = 18000; // milliseconds from the first ark's burn to the last one's
const ARKS = 6;
const RAD = Math.PI / 180;

/** A point on a tilted circular orbit, in degrees. */
function orbit(lean, node, phase) {
  const lat = Math.asin(Math.sin(lean) * Math.sin(phase));
  return [node + Math.atan2(Math.cos(lean) * Math.sin(phase), Math.cos(phase)) / RAD, lat / RAD];
}
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);

/** Four ways to build an ark, one for each way of building a town. Drawn about two units across; `done` runs 0 to 1. */
const HULLS = [
  // A long lattice of three-sided cells.
  (g, done) => {
    const n = Math.max(1, Math.round(7 * done));
    for (let i = 0; i < n; i++) {
      const x = -1 + i * 0.29;
      g.fillStyle = i % 2 ? '#c9d3d8' : '#8fa3b0';
      g.beginPath(); g.moveTo(x, i % 2 ? -0.24 : 0.24); g.lineTo(x + 0.29, i % 2 ? 0.24 : -0.24); g.lineTo(x + 0.58, i % 2 ? -0.24 : 0.24); g.closePath(); g.fill();
      if (i % 2) { g.fillStyle = '#6fae52'; g.beginPath(); g.arc(x + 0.29, -0.1, 0.09, 0, 7); g.fill(); }
    }
    g.fillStyle = '#c96f3c'; g.fillRect(-1.12, -0.14, 0.18, 0.28);
  },
  // A wheel that turns to give its people weight.
  (g, done, t) => {
    g.fillStyle = '#7d8c98'; g.fillRect(-0.9, -0.08, 1.8 * done, 0.16);
    g.save(); g.scale(0.42, 1);
    g.lineWidth = 0.24; g.strokeStyle = '#dfe6e8'; g.beginPath(); g.arc(0, 0, 0.78, -1.57, -1.57 + 6.283 * done); g.stroke();
    g.lineWidth = 0.09; g.strokeStyle = '#6fae52'; g.beginPath(); g.arc(0, 0, 0.78, -1.57, -1.57 + 6.283 * done); g.stroke();
    g.lineWidth = 0.07; g.strokeStyle = '#a9b6bd';
    for (let i = 0; i < Math.round(6 * done); i++) { const a = t * 0.5 + (i * Math.PI) / 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 0.72, Math.sin(a) * 0.72); g.stroke(); }
    g.restore();
    g.fillStyle = '#c96f3c'; g.fillRect(-1.1, -0.17, 0.24, 0.34);
  },
  // A seed, ribbed, with a garden down its middle.
  (g, done) => {
    g.save();
    g.beginPath(); g.rect(-1.2, -1, 2.4 * done, 2); g.clip();
    g.fillStyle = '#b98952'; g.beginPath(); g.moveTo(-1, 0); g.quadraticCurveTo(-0.3, -0.72, 1.1, 0); g.quadraticCurveTo(-0.3, 0.72, -1, 0); g.fill();
    g.fillStyle = '#e6c78a'; g.beginPath(); g.moveTo(-0.95, -0.03); g.quadraticCurveTo(-0.3, -0.66, 1.05, -0.02); g.quadraticCurveTo(-0.2, -0.3, -0.95, -0.03); g.fill();
    g.fillStyle = '#6fae52'; g.beginPath(); g.ellipse(-0.05, 0.02, 0.62, 0.11, 0, 0, 7); g.fill();
    g.strokeStyle = '#7a5430'; g.lineWidth = 0.04; for (const x of [-0.6, -0.25, 0.1, 0.45]) { g.beginPath(); g.moveTo(x, -0.34 + Math.abs(x) * 0.2); g.lineTo(x, 0.34 - Math.abs(x) * 0.2); g.stroke(); }
    g.restore();
  },
  // A globe of water in a cage.
  (g, done, t) => {
    g.save();
    g.beginPath(); g.arc(0.1, 0, 0.66, 0, 7); g.fillStyle = '#17394d'; g.fill(); g.clip();
    const level = 0.66 - 1.32 * done;
    g.fillStyle = '#3fa7bd'; g.beginPath(); g.moveTo(-0.7, 0.8);
    for (let x = -0.7; x <= 0.9; x += 0.1) g.lineTo(x, level + Math.sin(x * 9 + t * 1.6) * 0.03);
    g.lineTo(0.9, 0.8); g.closePath(); g.fill();
    g.fillStyle = '#bdeef0'; g.beginPath(); g.ellipse(-0.12, -0.3, 0.16, 0.09, -0.6, 0, 7); g.fill();
    g.restore();
    g.strokeStyle = '#d9e0dd'; g.lineWidth = 0.06; g.beginPath(); g.arc(0.1, 0, 0.68, 0, 7); g.stroke();
    g.beginPath(); g.ellipse(0.1, 0, 0.26, 0.68, 0, 0, 7); g.stroke();
    g.fillStyle = '#c96f3c'; g.fillRect(-0.95, -0.2, 0.36, 0.4);
  },
];

export class Sky {
  #launches = [];
  #next = 0;
  #crew = null; // who is building, remembered after they have gone
  #leaving = 0;
  #clock = 0;
  #last = 0;
  #spots = [];

  clear() { this.#launches = []; this.#crew = null; this.#leaving = 0; this.#spots = []; }
  /** The arks burn their engines now. */
  leave(now) { if (this.#crew) this.#leaving = now; }
  leaving(now) { return this.#leaving > 0 && now - this.#leaving < LEAVE + 4000; }

  draw(g, view, now, { u, stats, playing }) {
    const dt = Math.min(0.1, (now - this.#last) / 1000);
    this.#last = now;
    const left = this.leaving(now);
    if (playing || left) this.#clock += dt;
    if (this.#leaving && !left) this.clear();
    if (stats.polities.length && !left) {
      const best = stats.polities.reduce((a, b) => (b.tech > a.tech ? b : a));
      this.#crew = { style: best.style, tech: best.tech, ark: stats.ark, from: stats.polities.filter((p) => p.tech >= 6.2).map((p) => [p.lon, p.lat, p.style]) };
    } else if (!left) this.#crew = null;
    const crew = this.#crew;
    if (!crew || crew.tech < 6.2) return;
    const near = Math.min(2.2, Math.sqrt(Math.max(0.6, view.zoom())));
    g.save();
    g.lineCap = 'round';
    const moons = [...view.moons()];
    const moon = moons.length ? moons.slice(0, 4) : null;
    this.#satellites(g, view, u * near, crew.tech);
    if (!left) this.#rockets(g, view, now, u * near, crew, moon, playing);
    if (crew.ark > 0.004) this.#arks(g, view, now, u, near, crew, moon, left);
    g.restore();
  }

  #satellites(g, view, u, tech) {
    const n = Math.min(16, 2 + Math.floor((tech - 6.2) * 11));
    const at = [];
    for (let i = 0; i < n; i++) at.push(...orbit(0.35 + (i % 5) * 0.27, i * 67, this.#clock * (0.055 + (i % 3) * 0.012) + i * 1.9), 0.09 + (i % 4) * 0.045);
    const p = view.aloft(new Float32Array(at));
    for (let i = 0; i < n; i++) {
      const [x, y] = [p[i * 2], p[i * 2 + 1]];
      if (!Number.isFinite(x)) continue;
      const s = u * (i === 0 && tech >= 6.9 ? 3.8 : 1.9);
      g.fillStyle = '#5b93c9'; g.fillRect(x - s * 1.9, y - s * 0.35, s * 1.3, s * 0.7); g.fillRect(x + s * 0.6, y - s * 0.35, s * 1.3, s * 0.7);
      g.fillStyle = '#f4efe2'; g.fillRect(x - s * 0.5, y - s * 0.5, s, s);
      if (i === 0 && tech >= 6.9) { g.strokeStyle = '#dfe6e8'; g.lineWidth = s * 0.25; g.beginPath(); g.ellipse(x, y, s * 0.9, s * 1.5, 0, 0, 7); g.stroke(); }
    }
  }

  #rockets(g, view, now, u, crew, moon, playing) {
    if (playing && now > this.#next && crew.from.length) {
      // More often as they grow bolder, and hardly a pause while people are boarding.
      this.#next = now + (crew.ark > 0.8 ? 700 : 9000 / (1 + 2 * (crew.tech - 6.2))) * (0.6 + Math.random() * 0.8);
      const [lon, lat, style] = crew.from[Math.floor(Math.random() * crew.from.length)];
      if (this.#launches.length < 9) this.#launches.push({ lon, lat, style, at: now, far: crew.tech >= 7.6 && moon && Math.random() < 0.5, turn: Math.random() < 0.8 ? 1 : -1 });
    }
    this.#launches = this.#launches.filter((l) => now - l.at < (l.far ? 17000 : 9000));
    for (const l of this.#launches) {
      const t = (now - l.at) / 9000;
      const path = (s) => { const f = Math.max(0, Math.min(1, s)); return [l.lon + (l.turn * 34 * f * f) / Math.max(0.35, Math.cos(l.lat * RAD)), l.lat, 0.3 * f ** 1.5]; };
      const steps = 26;
      const at = [];
      for (let i = 0; i <= steps; i++) at.push(...path(t - i * 0.012));
      const p = view.aloft(new Float32Array(at));
      // Smoke hangs where the rocket has been and thins out.
      for (let i = steps; i > 0; i--) {
        if (t - i * 0.012 < 0 || t > 1.1 || !Number.isFinite(p[i * 2])) continue;
        g.globalAlpha = 0.55 * (1 - i / steps) * Math.max(0, 1 - t * 0.8);
        g.fillStyle = i < 4 ? '#ffd9a0' : '#e9e4da';
        g.beginPath(); g.arc(p[i * 2], p[i * 2 + 1], u * (0.9 + i * 0.16), 0, 7); g.fill();
      }
      g.globalAlpha = 1;
      if (!Number.isFinite(p[0])) continue;
      if (t < 1) {
        const i = Number.isFinite(p[4]) ? 4 : 0;
        const a = Math.hypot(p[0] - p[i], p[1] - p[i + 1]) > 0.3 ? Math.atan2(p[1] - p[i + 1], p[0] - p[i]) : -Math.PI / 2;
        rocket(g, p[0], p[1], a, u * 3.4, t < 0.85, now);
        if (t < 0.12) { g.globalAlpha = 1 - t / 0.12; g.fillStyle = '#ffc46b'; g.beginPath(); g.arc(p[0], p[1], u * 9 * (0.4 + t * 6), 0, 7); g.globalAlpha *= 0.35; g.fill(); g.globalAlpha = 1; }
      } else if (l.far && moon) {
        const f = ease(Math.min(1, (now - l.at - 9000) / 8000));
        const [mx, my] = moon;
        if (!Number.isFinite(mx) || (moon[3] && f > 0.8)) continue;
        const [bx, by] = [(p[0] + mx) / 2, (p[1] + my) / 2 - Math.hypot(mx - p[0], my - p[1]) * 0.18];
        const spot = (s) => [mix(mix(p[0], bx, s), mix(bx, mx, s), s), mix(mix(p[1], by, s), mix(by, my, s), s)];
        const [x, y] = spot(f);
        const [x0, y0] = spot(Math.max(0, f - 0.05));
        g.strokeStyle = '#bfe3ff'; g.globalAlpha = 0.5; g.lineWidth = u * 0.6; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x, y); g.stroke(); g.globalAlpha = 1;
        rocket(g, x, y, Math.atan2(y - y0, x - x0), u * 2.4 * (1 - 0.4 * f), false, now);
      }
    }
  }

  #arks(g, view, now, u, near, crew, moon, left) {
    const spots = [];
    const drift = this.#clock * 0.012;
    const high = [];
    for (let i = 0; i < ARKS; i++) high.push(...orbit(0.3, 20, drift + (i * 2 * Math.PI) / ARKS), 0.36);
    const p = view.aloft(new Float32Array(high));
    for (let i = 0; i < ARKS; i++) {
      // Two of the six yards are at the moon, if there is one.
      if (moon && i >= 4 && Number.isFinite(moon[0])) {
        const side = i === 4 ? 1 : -1;
        spots.push(moon[3] ? null : [moon[0] + side * moon[2] * 1.5, moon[1] - moon[2] * 0.75 + (i - 4) * moon[2] * 1.2, 0.75]);
      } else spots.push(Number.isFinite(p[i * 2]) ? [p[i * 2], p[i * 2 + 1], 1] : null);
    }
    const [cx, cy] = [g.canvas.width / 2, g.canvas.height / 2];
    const gone = left ? now - this.#leaving : 0;
    for (let i = 0; i < ARKS; i++) {
      // The place an ark left from is kept, so that one passing behind the planet still gets its turn.
      const spot = spots[i] ?? (left ? this.#spots[i] : null);
      if (spots[i]) this.#spots[i] = spots[i];
      if (!spot) continue;
      const done = left ? 1 : Math.max(0, Math.min(1, crew.ark * 1.2 - (i % 3) * 0.06));
      if (done <= 0) continue;
      let [x, y, k] = spot;
      let size = u * 21 * near * k;
      let burn = 0;
      if (left) {
        const f = (gone - i * (LEAVE * 0.5) / ARKS) / (LEAVE * 0.5);
        if (f > 1) {
          // The last anyone sees of them is a star that was not there before.
          const twinkle = Math.max(0, 1 - (f - 1) * 1.6);
          const [ex, ey] = away(x, y, cx, cy, u, 1);
          star(g, ex, ey, u * (2 + 9 * twinkle), twinkle);
          continue;
        }
        if (f > 0) {
          burn = Math.min(1, f * 5);
          const e = f ** 2.6;
          const [ex, ey] = away(x, y, cx, cy, u, e);
          g.globalAlpha = 0.6 * burn;
          const trail = g.createLinearGradient(ex, ey, x, y);
          trail.addColorStop(0, '#d8f4ff'); trail.addColorStop(1, '#5fb8ff00');
          g.strokeStyle = trail; g.lineWidth = u * 2.6 * (1 - 0.6 * e); g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke();
          g.globalAlpha = 1;
          [x, y] = [ex, ey];
          size *= 1 - 0.86 * e;
        }
      }
      g.save();
      g.translate(x, y);
      // Nose to the sky once the engines are lit.
      const out = Math.atan2(spot[1] - cy, spot[0] - cx || 1);
      g.rotate(burn ? out * ease(burn) - 0.18 * (1 - burn) : -0.18);
      g.scale(size, size);
      if (burn) {
        const flame = g.createRadialGradient(-1.15, 0, 0.05, -1.15, 0, 1.3);
        flame.addColorStop(0, '#ffffff'); flame.addColorStop(0.2, '#a9e4ff'); flame.addColorStop(1, '#3f9bff00');
        g.globalAlpha = burn; g.fillStyle = flame; g.beginPath(); g.ellipse(-1.5, 0, 1.2 + 0.15 * Math.sin(now / 40), 0.45, 0, 0, 7); g.fill(); g.globalAlpha = 1;
      }
      HULLS[(crew.style + (i % 2 ? 0 : i / 2)) % 4](g, done, this.#clock);
      if (done >= 0.85) {
        g.fillStyle = '#ffe9a8';
        for (let q = 0; q < 7; q++) if ((q * 5 + Math.floor(now / 700) + i) % 6) g.fillRect(-0.62 + q * 0.2, 0.02 + (q % 2) * 0.1, 0.06, 0.06);
      } else {
        // A yard is mostly scaffolding and sparks.
        g.strokeStyle = '#e0a94b'; g.lineWidth = 0.045; g.globalAlpha = 0.9;
        g.beginPath();
        for (let q = 0; q <= 5; q++) { const a = -1.15 + q * 0.46; g.moveTo(a, -0.8); g.lineTo(a, 0.8); if (q < 5) { g.moveTo(a, -0.8); g.lineTo(a + 0.46, -0.35); g.moveTo(a, 0.8); g.lineTo(a + 0.46, 0.35); } }
        g.moveTo(-1.15, -0.8); g.lineTo(1.15, -0.8); g.moveTo(-1.15, 0.8); g.lineTo(1.15, 0.8);
        g.stroke();
        g.globalAlpha = 1;
        for (let q = 0; q < 3; q++) {
          if ((Math.floor(now / 90) * 13 + q * 29 + i * 7) % 5 > 1) continue;
          star(g, -1 + 2 * done + ((q * 0.37 + i * 0.21) % 0.4), -0.4 + ((q * 0.61 + i * 0.3) % 0.9), 0.24, 1);
        }
      }
      g.restore();
    }
  }
}
/** Where an ark has got to, `e` of the way out of the picture. */
function away(x, y, cx, cy, u, e) {
  const d = Math.hypot(x - cx, y - cy) || 1;
  const reach = Math.hypot(cx, cy) * 0.72;
  return [x + ((x - cx) / d) * reach * e, y + ((y - cy) / d) * reach * e - 60 * u * e];
}
function star(g, x, y, r, alpha) {
  g.save();
  g.globalAlpha = alpha;
  g.fillStyle = '#eaf8ff';
  g.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; const l = i % 2 ? r * 0.16 : r; g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); }
  g.closePath();
  g.fill();
  g.restore();
}
function rocket(g, x, y, angle, s, burning, now) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.scale(s, s);
  if (burning) {
    const l = 1.5 + 0.35 * Math.sin(now / 33);
    g.fillStyle = '#ff9a3c'; g.beginPath(); g.moveTo(-0.8, -0.26); g.lineTo(-0.8 - l, 0); g.lineTo(-0.8, 0.26); g.fill();
    g.fillStyle = '#fff3c4'; g.beginPath(); g.moveTo(-0.8, -0.14); g.lineTo(-0.8 - l * 0.55, 0); g.lineTo(-0.8, 0.14); g.fill();
  }
  g.fillStyle = '#c8412b'; g.beginPath(); g.moveTo(-0.35, 0); g.lineTo(-0.95, -0.52); g.lineTo(-0.8, 0); g.lineTo(-0.95, 0.52); g.closePath(); g.fill();
  g.fillStyle = '#f7f3ea'; g.beginPath(); g.moveTo(-0.85, -0.26); g.lineTo(0.45, -0.26); g.quadraticCurveTo(0.95, -0.18, 1.15, 0); g.quadraticCurveTo(0.95, 0.18, 0.45, 0.26); g.lineTo(-0.85, 0.26); g.closePath(); g.fill();
  g.fillStyle = '#9aa7b0'; g.fillRect(-0.85, 0.06, 1.35, 0.2);
  g.fillStyle = '#24465c'; g.beginPath(); g.arc(0.42, -0.05, 0.11, 0, 7); g.fill();
  g.restore();
}
