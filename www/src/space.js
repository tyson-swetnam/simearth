// Everything between the ground and the moons: satellites, stations, rockets, towns on the moons, rings, and the arks
// being built and leaving. What each people builds with is in hulls.js and cities.js.

import { townSprite } from './cities.js';
import { TAU, colours, disc, ringStyle } from './culture.js';
import { ARK, arkPicture, rocketPicture, stationPicture } from './hulls.js';
import { HIGH, Ring, muster } from './rings.js';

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

/** Draw a picture with its middle at (x, y), `w` across, turned by `a`. */
function put(g, c, x, y, w, a = 0) {
  const h = (w * c.height) / c.width;
  g.save(); g.translate(x, y); g.rotate(a); g.drawImage(c, -w / 2, -h / 2, w, h); g.restore();
}

/** Who can reach the sky, the furthest along first. */
export function crewOf(stats, nations) {
  const list = [...stats.polities].sort((a, b) => b.tech - a.tech).map((p) => ({ lon: p.lon, lat: p.lat, clade: p.clade, nation: p.id, tech: p.tech, flag: nations[p.id % 12] }));
  return list.length ? { tech: list[0].tech, ark: stats.ark, from: list.filter((p) => p.tech >= 6.2) } : null;
}
/** The ring round the planet, those round its moons, and the one round the sun. */
export const hoopsOf = (stats, nations, here = true) => (stats.hoops ?? []).map(([done, clade, nation, ruin]) => ({ done, clade, nation, ruin, flag: nations[nation % 12], lived: !!stats.polities.length && here }));

/** How long a ring takes to come down, in milliseconds. */
export const FALL = 17000;

export class Sky {
  #ring = new Ring();
  #falling = null;
  #launches = [];
  #next = 0;
  #crew = null; // who is building, remembered after they have gone
  #leaving = 0;
  #clock = 0;
  #last = 0;
  #spots = [];

  /** For another view that has moons to draw: seconds since it began. */
  set clock(t) { this.#clock = t; }
  clear() { this.#launches = []; this.#crew = null; this.#leaving = 0; this.#spots = []; this.#ring.clear(); }
  /** The arks burn their engines now. */
  leave(now) { if (this.#crew) this.#leaving = now; }
  /** The ring comes down: `ring` is what it was. */
  fall(now, ring) { if (ring?.done > 0.05) this.#falling = { at: now, ...ring }; }
  leaving(now) { return this.#leaving > 0 && now - this.#leaving < LEAVE + 4000; }

  draw(g, view, now, { u, stats, playing, nations }) {
    const dt = Math.min(0.1, (now - this.#last) / 1000);
    this.#last = now;
    const left = this.leaving(now);
    if (playing || left) this.#clock += dt;
    if (this.#leaving && !left) this.clear();
    if (stats.polities.length && !left) {
      this.#crew = crewOf(stats, nations);
    } else if (!left) this.#crew = null;
    const crew = this.#crew?.tech >= 6.2 ? this.#crew : null;
    const [ring, moonRing] = hoopsOf(stats, nations, !left);
    if (this.#falling && now - this.#falling.at > FALL) this.#falling = null;
    if (this.#falling) { this.#clock += playing ? 0 : dt; this.#fallen(g, view, now, u); }
    if (!crew && !(ring?.done > 0) && !(moonRing?.done > 0)) return;
    const near = Math.min(2.2, Math.sqrt(Math.max(0.6, view.zoom())));
    g.save();
    g.lineCap = 'round';
    const moons = [...view.moons()];
    const moon = moons.length ? moons.slice(0, 4) : null;
    const hoop = this.#falling && now - this.#falling.at < FALL * 0.75 ? null : this.#ring.prepare(g, view, now, dt, this.#clock, u, ring);
    hoop?.(false);
    for (let i = 0; i < moons.length; i += 4) this.moon(g, now, u, moons.slice(i, i + 4), i / 4, crew, moonRing);
    if (crew) {
      // Once a ring is begun every station is wanted for it.
      this.#satellites(g, view, u * near, crew, !(ring?.done > 0 && ring.ruin === 0 || moonRing?.done > 0 && moonRing.ruin === 0));
      if (!left) this.#rockets(g, view, now, u * near, crew, moon, playing);
    }
    hoop?.(true);
    if (crew?.ark > 0.004) this.#arks(g, view, now, u, near, crew, moon, left);
    g.restore();
  }

  /** The ring breaks, sinks, burns, and strikes all along the equator. */
  #fallen(g, view, now, u) {
    const f = this.#falling;
    const t = (now - f.at) / FALL;
    const n = 54;
    const c = colours(f.clade, f.nation, 5);
    const at = [];
    const own = [];
    for (let i = 0; i < n; i++) {
      // Each piece in its own time, and the lightest ones last.
      const start = 0.05 + ((i * 29) % n) / n * 0.5;
      const k = Math.max(0, Math.min(1, (t - start) / 0.26));
      const lon = (i * 360) / n + (k * 34) + this.#clock * 0.35;
      const lat = Math.sin(i * 2.4) * 8 * k;
      own.push(k);
      for (const back of [0, 0.05, 0.12]) { const q = Math.max(0, k - back); at.push((i * 360) / n + q * 34 + this.#clock * 0.35, Math.sin(i * 2.4) * 8 * q, HIGH * (1 - q * q)); }
      at.push(lon, lat, 0);
    }
    const p = view.aloft(new Float32Array(at));
    const size = (0.075 / view.scale());
    g.save(); g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const [x, y, x1, y1, x2, y2, gx, gy] = p.subarray(i * 8, i * 8 + 8);
      const k = own[i];
      if (k < 1) {
        if (!Number.isFinite(x)) continue;
        if (k > 0.35 && Number.isFinite(x2)) {
          const heat = Math.min(1, (k - 0.35) * 2.5);
          for (const [w, col, a] of [[1.3, '#ff6a2a', 0.45], [0.8, '#ffb24a', 0.8], [0.35, '#fff6d8', 1]]) { g.globalAlpha = a * heat; g.strokeStyle = col; g.lineWidth = size * w; g.beginPath(); g.moveTo(x, y); g.lineTo(x1, y1); g.lineTo(x1 + (x2 - x1) * heat, y1 + (y2 - y1) * heat); g.stroke(); }
          g.globalAlpha = 1;
        }
        g.save(); g.translate(x, y); g.rotate(i + k * 5); g.fillStyle = k > 0.5 ? '#fff0c0' : c.roofs[i % 2].mid; g.fillRect(-size * 0.8, -size * 0.35, size * 1.6, size * 0.7); g.fillStyle = k > 0.5 ? '#ffb24a' : '#2b3542'; g.fillRect(-size * 0.8, size * 0.1, size * 1.6, size * 0.25); g.restore();
      } else if (Number.isFinite(gx)) {
        // Where it struck: a flash, a ring of shock, and a fire that goes on.
        const since = (t - 0.05 - ((i * 29) % n) / n * 0.5 - 0.26) * 9;
        const fade = Math.max(0, 1 - since / 3.2);
        const glow = g.createRadialGradient(gx, gy, 0, gx, gy, size * (2 + 3 * Math.min(1, since)));
        glow.addColorStop(0, `rgba(255,250,225,${fade})`); glow.addColorStop(0.35, `rgba(255,150,60,${0.8 * fade})`); glow.addColorStop(1, 'rgba(160,40,20,0)');
        g.fillStyle = glow; disc(g, gx, gy, size * (2 + 3 * Math.min(1, since))); g.fill();
        if (since < 1.6) { g.globalAlpha = 1 - since / 1.6; g.strokeStyle = '#ffe9c4'; g.lineWidth = u * 2; disc(g, gx, gy, size * 5 * since); g.stroke(); g.globalAlpha = 1; }
      }
    }
    g.restore();
  }

  /** Stations coming together round a moon and being tied in a ring. */
  #gather(g, now, u, r, wide, flat, ring, c, front) {
    const n = 16;
    const m = muster(ringStyle(ring.clade).gather, n, ring.done);
    const at = m.map((s, i) => { const a = (i * TAU) / n + this.#clock * 0.02 + (1 - s.here) * (i % 2 ? 2 : -2); const far = 1 + (1 - s.here) * 0.7; return [Math.cos(a) * wide * far, Math.sin(a) * flat * far - (1 - s.here) * r * (i % 2 ? 0.8 : -0.8), Math.sin(a) >= 0]; });
    const w = Math.max(7 * u, r * 0.5);
    m.forEach((s, i) => {
      const [x, y, near] = at[i];
      if (near !== front || s.here <= 0) return;
      const [p, q] = at[(i + 1) % n];
      if (s.tie > 0) { g.strokeStyle = '#dfe7ec'; g.lineWidth = w * 0.12; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (p - x) * s.tie, y + (q - y) * s.tie); g.stroke(); g.strokeStyle = c.roofs[0].mid; g.lineWidth = w * 0.05; g.stroke(); }
      put(g, stationPicture(ring.clade, ring.nation, w / 3, 1, ring.flag), x, y, w, i);
      if (s.tie > 0 && s.tie < 1 && Math.floor(now / 100 + i) % 3) star(g, x + (p - x) * s.tie, y + (q - y) * s.tie, u * 3, 1);
    });
  }

  /** A moon with people on it: towns on its face, roads between them, and perhaps a ring of its own. */
  moon(g, now, u, [x, y, r, hidden], k, crew, ring) {
    if (hidden || !Number.isFinite(x) || r < 2 * u) return;
    const tilt = -0.32 + k * 0.5;
    const [wide, flat] = [r * 1.72, r * 0.46];
    const arc = (front) => {
      if (!(ring?.done > 0)) return;
      const c = colours(ring.clade, ring.nation, 5);
      g.save();
      g.translate(x, y); g.rotate(tilt);
      if (ring.ruin > 0.6) { g.strokeStyle = '#d9e2e6'; for (const [k, a] of [[0.8, 0.35], [1, 0.6], [1.16, 0.3]]) { g.globalAlpha = a; g.lineWidth = Math.max(u, r * 0.13); g.beginPath(); g.ellipse(0, 0, wide * k, flat * k, 0, front ? 0 : Math.PI, front ? Math.PI : TAU); if (!front && k < 1) g.globalAlpha *= 0.5; g.stroke(); } g.globalAlpha = 1; g.restore(); return; }
      if (ring.ruin > 0) { ring = { ...ring, lived: false }; g.setLineDash([r * (0.9 - ring.ruin), r * ring.ruin * 0.5]); }
      if (ring.done < 1) { this.#gather(g, now, u, r, wide, flat, ring, c, front); g.restore(); return; }
      if (!front) { g.beginPath(); g.rect(-r * 4, -r * 4, r * 8, r * 8); g.arc(0, 0, r, 0, TAU, true); g.clip(); }
      g.lineCap = 'butt';
      const from = front ? 0 : Math.PI;
      const path = (dy) => {
        g.beginPath();
        for (let q = 0; q < 4; q++) { const a = from + (q * Math.PI) / 4; g.moveTo(Math.cos(a) * wide, Math.sin(a) * flat + dy); g.ellipse(0, dy, wide, flat, 0, a, a + Math.PI / 4 + 0.01); }
        g.stroke();
      };
      const w = Math.max(2.2 * u, r * 0.24);
      const line = (color, width, dy) => { g.strokeStyle = color; g.lineWidth = width; path(dy * w); };
      line('#27313d', w * 1.2, 0);
      if (front) { line('#aebbc4', w, 0); line('#e4ebee', w * 0.3, -0.26); line(c.roofs[0].mid, w * 0.22, 0.06); line(ring.flag, w * 0.12, 0.3); } else { line('#4f8a4a', w * 0.95, 0); line('#8fbf5f', w * 0.35, -0.2); line('#4f9ac0', w * 0.2, 0.2); }
      if (ring.lived) { g.setLineDash([w * 0.12, w * 0.4]); line(c.lamp, w * 0.14, front ? -0.02 : 0.02); g.setLineDash([]); }
      if (r > 9 * u) for (let q = 0; q < 6; q++) {
        const a = from + ((q + 0.5) * Math.PI) / 6;
        const s = townSprite({ clade: ring.clade, nation: ring.nation, twist: q % 3, size: 2 }, 4, 0, 20 * Math.ceil(u), u, ring.flag);
        g.save(); g.translate(Math.cos(a) * wide, Math.sin(a) * flat - (front ? w * 0.55 : 0)); g.scale(1, 0.7); g.drawImage(s, -w * 0.75, -w * 0.75, w * 1.5, w * 1.5); g.restore();
      }
      g.restore();
    };
    arc(false);
    // Those with the reach for it, each with a town or two in its own style. Small moons have room for fewer.
    const here = crew ? crew.from.filter((p) => p.tech >= 7.55) : [];
    if (here.length) {
      const n = Math.min(r > 16 * u ? 7 : 3, Math.max(here.length, Math.round(1 + (crew.tech - 7.55) * 13)) + (ring?.done >= 1 && !(ring.ruin > 0) ? 2 : 0));
      const spots = Array.from({ length: n }, (_, i) => { const a = i * 2.4 + 0.7 + k; const d = 0.24 + 0.5 * Math.sqrt(i / Math.max(1, n - 1)) * (n > 1); return [Math.cos(a) * d, Math.sin(a) * d, a, Math.sqrt(1 - d * d)]; });
      g.save();
      g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip();
      g.strokeStyle = '#e9e2cf'; g.lineWidth = Math.max(0.8 * u, r * 0.022); g.globalAlpha = 0.75; g.beginPath();
      spots.forEach(([a, b], i) => { if (i) { const [p, q] = spots[Math.max(0, i - 1 - (i % 2))]; g.moveTo(x + p * r, y + q * r); g.quadraticCurveTo(x + ((p + a) / 2) * r * 1.08, y + ((q + b) / 2) * r * 1.08, x + a * r, y + b * r); } });
      g.stroke(); g.globalAlpha = 1;
      spots.forEach(([a, b, turn, squash], i) => {
        const who = here[i % here.length];
        const w = r * Math.min(0.62, 0.3 + (crew.tech - 7.55) * 0.6) * (i % 2 ? 0.8 : 1);
        const t = { clade: who.clade, nation: who.nation, twist: i % 3, size: 3 };
        g.save(); g.translate(x + a * r, y + b * r); g.rotate(turn); g.scale(squash, 1); g.rotate(-turn);
        for (const [night, alpha] of [[0, 1], [2, 0.55]]) { g.globalAlpha = alpha; const s = townSprite(t, 4, night, Math.max(12, 2 ** (Math.round(Math.log2(w * 1.4) * 3) / 3)) | 0, u, who.flag); g.drawImage(s, -w * 0.75, -w * 0.75, w * 1.5, w * 1.5); }
        g.restore();
      });
      g.restore();
    }
    arc(true);
  }

  #satellites(g, view, u, crew, free) {
    const n = Math.min(12, 2 + Math.floor((crew.tech - 6.2) * 9));
    const at = [];
    for (let i = 0; i < n; i++) at.push(...orbit(0.35 + (i % 5) * 0.27, i * 67, this.#clock * (0.055 + (i % 3) * 0.012) + i * 1.9), 0.09 + (i % 4) * 0.045);
    // Each nation that can has a station, and later two. They grow into towns.
    const homes = crew.from.filter((p) => p.tech >= 6.85);
    const count = !free ? 0 : Math.min(9, homes.length * (crew.tech >= 7.5 ? 2 : 1));
    for (let i = 0; i < count; i++) at.push(...orbit(0.5 + (i % 4) * 0.22, i * 101 + 40, this.#clock * 0.03 + i * 2.6), 0.15 + (i % 3) * 0.06);
    const p = view.aloft(new Float32Array(at));
    for (let i = 0; i < n; i++) {
      const [x, y] = [p[i * 2], p[i * 2 + 1]];
      if (!Number.isFinite(x)) continue;
      const who = crew.from[i % crew.from.length];
      const s = u * 1.7;
      g.save(); g.translate(x, y); g.rotate(i * 0.8);
      g.fillStyle = '#3f78b0'; g.fillRect(-s * 1.95, -s * 0.38, s * 1.3, s * 0.76); g.fillRect(s * 0.65, -s * 0.38, s * 1.3, s * 0.76); g.fillStyle = '#a9d4f5'; g.fillRect(-s * 1.95, -s * 0.38, s * 1.3, s * 0.2); g.fillRect(s * 0.65, -s * 0.38, s * 1.3, s * 0.2);
      g.fillStyle = '#f4efe2'; disc(g, 0, 0, s * 0.55); g.fill(); g.fillStyle = who.flag; disc(g, 0, 0, s * 0.28); g.fill();
      g.restore();
    }
    for (let i = 0; i < count; i++) {
      const [x, y] = [p[(n + i) * 2], p[(n + i) * 2 + 1]];
      if (!Number.isFinite(x)) continue;
      const who = homes[i % homes.length];
      const size = Math.max(0, Math.min(4, Math.floor((who.tech - 6.85) * 4.4) + 1 - (i >= homes.length)));
      const w = u * (15 + size * 5.5);
      put(g, stationPicture(who.clade, who.nation, w / 3, size, who.flag), x, y, w, this.#clock * 0.05 * (i % 2 ? 1 : -1) + i);
    }
  }

  #rockets(g, view, now, u, crew, moon, playing) {
    if (playing && now > this.#next && crew.from.length) {
      // More often as they grow bolder, and hardly a pause while people are boarding.
      this.#next = now + (crew.ark > 0.8 ? 700 : 9000 / (1 + 2 * (crew.tech - 6.2))) * (0.6 + Math.random() * 0.8);
      const { lon, lat, clade, nation, flag } = crew.from[Math.floor(Math.random() * crew.from.length)];
      if (this.#launches.length < 9) this.#launches.push({ lon, lat, clade, nation, flag, at: now, far: crew.tech >= 7.6 && moon && Math.random() < 0.5, turn: Math.random() < 0.8 ? 1 : -1 });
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
        rocket(g, l, p[0], p[1], a, u * 4.2, t < 0.85, now);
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
        rocket(g, l, x, y, Math.atan2(y - y0, x - x0), u * 3 * (1 - 0.4 * f), false, now);
      }
    }
  }

  #arks(g, view, now, u, near, crew, moon, left) {
    const makers = crew.from.filter((p) => p.tech >= 7);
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
      let size = u * 24 * near * k;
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
      // Every people that can builds its own.
      const who = makers[i % makers.length] ?? crew.from[0];
      const pic = arkPicture(who.clade, who.nation, size, done >= 0.85);
      const [w, h] = [ARK.w, ARK.h];
      if (done < 0.85) {
        // A yard: a ghost of what it will be, the hull so far, and a gantry with lamps and sparks.
        const upto = -1.35 + 2.75 * (done / 0.85);
        g.globalAlpha = 0.16; g.drawImage(pic, -w / 2, -h / 2, w, h); g.globalAlpha = 1;
        g.save(); g.beginPath(); g.rect(-w / 2, -h / 2, upto + w / 2, h); g.clip(); g.drawImage(pic, -w / 2, -h / 2, w, h); g.restore();
        for (const s of [-1, 1]) {
          g.strokeStyle = '#8fa0ad'; g.lineWidth = 0.035; g.beginPath(); g.moveTo(-1.3, s * 1.02); g.lineTo(1.35, s * 1.02); g.moveTo(-1.3, s * 0.88); g.lineTo(1.35, s * 0.88);
          for (let q = 0; q < 12; q++) { const a = -1.3 + q * 0.2208; g.moveTo(a, s * (q % 2 ? 0.88 : 1.02)); g.lineTo(a + 0.2208, s * (q % 2 ? 1.02 : 0.88)); }
          g.stroke();
          g.fillStyle = '#e0a94b'; g.fillRect(upto - 0.05, s > 0 ? 0.36 : -0.88, 0.09, 0.52); g.fillStyle = who.flag; g.fillRect(upto - 0.13, s * 0.95 - 0.09, 0.26, 0.18);
          g.fillStyle = '#ffd98a'; for (let q = 0; q < 6; q++) if ((q + Math.floor(now / 500)) % 3) { disc(g, -1.2 + q * 0.5, s * 1.02, 0.03); g.fill(); }
        }
        for (let q = 0; q < 3; q++) if ((Math.floor(now / 90) * 13 + q * 29 + i * 7) % 5 < 2) star(g, upto + ((q * 0.37 + i * 0.21) % 0.2) - 0.1, -0.35 + ((q * 0.61 + i * 0.3) % 0.75), 0.2, 1);
      } else {
        g.drawImage(pic, -w / 2, -h / 2, w, h);
        for (const [q, bx, by] of [[0, -1, -0.34], [1, 1.15, 0]]) if ((Math.floor(now / 450) + q + i) % 3 === 0) { g.fillStyle = q ? '#ffffff' : '#ff6a5a'; disc(g, bx, by, 0.05); g.fill(); }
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
function rocket(g, who, x, y, angle, s, burning, now) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.scale(s, s);
  if (burning) {
    const l = 1.5 + 0.35 * Math.sin(now / 33);
    g.fillStyle = '#ff9a3c'; g.beginPath(); g.moveTo(-0.8, -0.26); g.lineTo(-0.8 - l, 0); g.lineTo(-0.8, 0.26); g.fill();
    g.fillStyle = '#fff3c4'; g.beginPath(); g.moveTo(-0.8, -0.14); g.lineTo(-0.8 - l * 0.55, 0); g.lineTo(-0.8, 0.14); g.fill();
  }
  g.drawImage(rocketPicture(who.clade, who.nation, s, who.flag), -1.4, -0.9, 2.8, 1.8);
  g.restore();
}
