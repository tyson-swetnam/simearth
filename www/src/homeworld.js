// The player's own planet as the view of the sun shows it: a turning ball painted from the live map, with its rings, its
// moons, whoever lives on them, and what is left of any that broke up. The rings are drawn by the same hands as over the
// planet itself; all they need is something that answers like the renderer's camera, and `#lens` is that.
import { TAU, disc } from './culture.js';
import { Ring, rubble } from './rings.js';
import { Sky, crewOf, hoopsOf } from './space.js';

const RAD = Math.PI / 180;
const MOST = 360; // the ball is worked out no finer than this many pixels across, and stretched
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

export class HomeWorld {
  #map = null; // { data, w, h }
  #ring = new Ring();
  #sky = new Sky();
  #ball = document.createElement('canvas');
  #last = 0;
  paint(data, w) { this.#map = { data, w, h: data.length / 4 / w }; }

  /** What there is to draw, each with how far off it is. */
  things(f, { at, size, name, eye, env, stats, nations }) {
    const { g, see, u, now, t } = f;
    const [x, y, z, k] = see(at, f);
    if (!(z > 0.03)) return [];
    const r = Math.max(2.6 * u, size * k);
    const dt = clamp((now - this.#last) / 1000, 0, 0.1);
    this.#last = now;
    const tilt = (env?.[10] ?? 23.5) * RAD;
    const lens = this.#lens(f, at, size, eye, tilt, t * 0.06, r / (size * k));
    const [hoop, moonHoop] = hoopsOf(stats, nations);
    const crew = crewOf(stats, nations);
    this.#sky.clock = t;
    const ring = this.#ring.prepare(g, lens, now, dt, t, u, hoop);
    const natural = env?.[7] > 0.02 ? rubble(g, lens, u, t * 0.02, clamp(env[7] * 1.4), '#c7ad8a') : null;
    const all = [[z, () => {
      g.save(); g.lineCap = 'round';
      natural?.(false); ring?.(false);
      this.#globe(f, x, y, r, lens, at, env);
      natural?.(true); ring?.(true);
      g.restore();
      if (r > 3 * u) { g.font = `500 ${11.5 * u}px 'Archivo Variable', sans-serif`; g.textAlign = 'center'; g.fillStyle = '#d9e2f0b0'; g.fillText(stats.name || name, x, y + r * (hoop?.done > 0 ? 1.55 : 1) + 15 * u); }
    }]];
    // Every moon it has now, caught or born there, set out as the view of the planet has them.
    for (let i = 0; i < (env?.[12] ?? 0) && i < 4; i++) {
      const [dist, radius, incl, phase] = env.slice(13 + i * 4, 17 + i * 4);
      const d = 1.25 + 0.42 * Math.log(Math.max(1, dist / 2.5));
      const a = phase + t * (0.16 / d);
      const lean = incl * RAD + 0.14 + tilt * 0.3;
      const p = add(at, [Math.cos(a), Math.sin(a) * Math.cos(lean), Math.sin(a) * Math.sin(lean)], d * size);
      const v = see(p, f);
      if (!(v[2] > 0.03)) continue;
      const m = Math.max(1.3 * u, clamp(radius * 0.42, 0.012, 0.3) * size * v[3]);
      all.push([v[2], () => { this.#moon(f, v[0], v[1], m, lens, p, i); g.save(); this.#sky.moon(g, now, u, [v[0], v[1], m, 0], i, crew, moonHoop); g.restore(); }]);
    }
    return all;
  }

  /** Answers for one planet in this view what the renderer's camera answers for the planet on the map. */
  #lens(f, at, size, eye, tilt, spin, grow) {
    const { see } = f;
    const [st, ct] = [Math.sin(tilt), Math.cos(tilt)];
    const [ss, cs] = [Math.sin(spin), Math.cos(spin)];
    /** From the planet's own directions to the sky's, and back. */
    const sky = ([x, y, z]) => { const [a, b] = [x * cs - y * ss, x * ss + y * cs]; return [a, b * ct - z * st, b * st + z * ct]; };
    const own = ([x, y, z]) => { const [b, c] = [y * ct + z * st, z * ct - y * st]; return [x * cs + b * ss, b * cs - x * ss, c]; };
    const back = unit([eye[0] - at[0], eye[1] - at[1], eye[2] - at[2]]);
    const side = unit(cross([0, 0, 1], back));
    const top = cross(back, side);
    const mid = see(at, f);
    // Seen from very far off nothing is drawn smaller than can be made out, the rings along with it.
    const spot = (p) => { const q = sky(p); const v = see(add(at, q, size), f); return [mid[0] + (v[0] - mid[0]) * grow, mid[1] + (v[1] - mid[1]) * grow, dot(q, back) > 0]; };
    const facing = own(back);
    return {
      sky, own, back, side, top,
      projection: () => 0,
      scale: () => 1 / (size * mid[3] * grow),
      center: () => [Math.atan2(facing[1], facing[0]) / RAD, Math.asin(clamp(facing[2], -1, 1)) / RAD],
      aloft(list) {
        const out = new Float32Array((list.length / 3) * 2);
        for (let i = 0; i < list.length / 3; i++) {
          const [lon, lat, h] = [list[i * 3] * RAD, list[i * 3 + 1] * RAD, 1 + list[i * 3 + 2]];
          const [x, y] = spot([Math.cos(lat) * Math.cos(lon) * h, Math.cos(lat) * Math.sin(lon) * h, Math.sin(lat) * h]);
          out[i * 2] = x; out[i * 2 + 1] = y;
        }
        return out;
      },
      hoop(n, from, step, lean, node, high, wide) {
        const [sl, cl, sn, cn] = [Math.sin(lean), Math.cos(lean), Math.sin(node), Math.cos(node)];
        const out = new Float32Array(n * 5);
        for (let i = 0; i < n; i++) {
          const a = from + step * i;
          let near = 0;
          for (const e of [0, 1]) {
            const [x, y, z] = [Math.cos(a) * (1 + high), Math.sin(a) * (1 + high), (e - 0.5) * wide];
            const [b, c] = [y * cl - z * sl, y * sl + z * cl];
            const v = spot([x * cn - b * sn, x * sn + b * cn, c]);
            out[i * 5 + e * 2] = v[0]; out[i * 5 + e * 2 + 1] = v[1]; near += v[2] ? 0.5 : 0;
          }
          out[i * 5 + 4] = near;
        }
        return out;
      },
    };
  }

  #globe({ g, u }, x, y, r, lens, at, env) {
    const sun = unit(at.map((v) => -v));
    const light = [dot(sun, lens.side), dot(sun, lens.top), dot(sun, lens.back)];
    const [p, o2, co2] = [env?.[1] ?? 1, env?.[3] ?? 0.2, env?.[2] ?? 0];
    const air = co2 > 3 ? '235,210,150' : o2 > 0.03 ? '110,175,255' : p < 0.06 ? '205,150,110' : '165,175,205';
    const thick = clamp(p ** 0.35, 0.1, 1.3);
    // Air catches the light on the sunny side.
    const [ax, ay] = [x + light[0] * r * 0.12, y - light[1] * r * 0.12];
    const halo = g.createRadialGradient(ax, ay, r * 0.9, ax, ay, r * 1.2);
    halo.addColorStop(0, `rgba(${air},${0.55 * thick})`); halo.addColorStop(1, `rgba(${air},0)`);
    g.fillStyle = halo; disc(g, ax, ay, r * 1.2); g.fill();
    if (!this.#map) { g.fillStyle = '#4f86b8'; disc(g, x, y, r); g.fill(); return; }
    const n = Math.min(MOST, Math.max(8, Math.ceil(r * 2)));
    const c = this.#ball;
    if (c.width !== n) { c.width = n; c.height = n; }
    const b = c.getContext('2d');
    const img = b.createImageData(n, n);
    const { data, w, h } = this.#map;
    // Each axis of the picture, in the planet's own directions.
    const [sx, tx, bx] = [lens.own(lens.side), lens.own(lens.top), lens.own(lens.back)];
    for (let j = 0, o = 0; j < n; j++) for (let i = 0; i < n; i++, o += 4) {
      const [px, py] = [((i + 0.5) / n) * 2 - 1, 1 - ((j + 0.5) / n) * 2];
      const d = px * px + py * py;
      if (d >= 1) continue;
      const pz = Math.sqrt(1 - d);
      const [vx, vy, vz] = [sx[0] * px + tx[0] * py + bx[0] * pz, sx[1] * px + tx[1] * py + bx[1] * pz, sx[2] * px + tx[2] * py + bx[2] * pz];
      const lon = (Math.atan2(vy, vx) / TAU + 0.5) * w - 0.5;
      const lat = Math.min(h - 1.001, Math.max(0, (0.5 - Math.asin(Math.max(-1, Math.min(1, vz))) / Math.PI) * h - 0.5));
      const [i0, j0] = [Math.floor(lon), Math.floor(lat)];
      const [fx, fy] = [lon - i0, lat - j0];
      const [a0, a1] = [(i0 + w) % w, (i0 + 1) % w];
      const [q0, q1, q2, q3] = [(j0 * w + a0) * 4, (j0 * w + a1) * 4, ((j0 + 1) * w + a0) * 4, ((j0 + 1) * w + a1) * 4];
      const [k0, k1, k2, k3] = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy];
      const lit = light[0] * px + light[1] * py + light[2] * pz;
      const day = smooth(-0.12, 0.3, lit) * (0.62 + 0.45 * Math.max(0, lit));
      const lamps = (data[q0 + 3] * k0 + data[q1 + 3] * k1 + data[q2 + 3] * k2 + data[q3 + 3] * k3) / 255 * (1 - smooth(-0.15, 0.1, lit)) * 1.5;
      const rim = (1 - pz) ** 3 * thick * Math.min(1, day * 1.3) * 90;
      const at4 = (m) => data[q0 + m] * k0 + data[q1 + m] * k1 + data[q2 + m] * k2 + data[q3 + m] * k3;
      img.data[o] = at4(0) * (day + 0.035) + 255 * lamps + rim * 0.5;
      img.data[o + 1] = at4(1) * (day + 0.045) + 190 * lamps + rim * 0.8;
      img.data[o + 2] = at4(2) * (day + 0.075) + 105 * lamps + rim * 1.15;
      img.data[o + 3] = 255 * clamp((1 - Math.sqrt(d)) * n * 0.5);
    }
    b.putImageData(img, 0, 0);
    g.imageSmoothingQuality = 'high';
    g.drawImage(c, x - r, y - r, r * 2, r * 2);
    if (r < 5 * u) { g.strokeStyle = '#ffffff50'; g.lineWidth = u * 0.7; disc(g, x, y, r + 1.5 * u); g.stroke(); }
  }

  #moon({ g }, x, y, r, lens, at, i) {
    const sun = unit(at.map((v) => -v));
    const [lx, ly] = [dot(sun, lens.side), -dot(sun, lens.top)];
    const l = Math.hypot(lx, ly) || 1;
    const [ex, ey] = [(lx / l) * r, (ly / l) * r];
    g.save(); disc(g, x, y, r); g.clip();
    g.fillStyle = ['#b9b4ab', '#b8a08c', '#a9b0b8', '#c2b69a'][i % 4]; g.fillRect(x - r, y - r, r * 2, r * 2);
    g.fillStyle = '#7d7972';
    for (let q = 0; q < 9; q++) { const [a, d] = [q * 2.4 + i, Math.sqrt((q + 0.5) / 9) * 0.85]; g.globalAlpha = 0.22 + 0.2 * (q % 3); g.beginPath(); g.ellipse(x + Math.cos(a) * d * r, y + Math.sin(a) * d * r, r * (0.1 + 0.07 * ((q * 5) % 4)) * Math.sqrt(1 - d * d * 0.7), r * (0.1 + 0.07 * ((q * 5) % 4)), a, 0, TAU); g.fill(); }
    g.globalAlpha = 1;
    // How much of the lit half faces us sets where the shadow begins.
    const turned = clamp(0.5 + 0.5 * dot(sun, lens.back), 0.03, 0.97);
    const s = g.createLinearGradient(x + ex, y + ey, x - ex, y - ey);
    s.addColorStop(0, '#fffbe418'); s.addColorStop(Math.max(0, turned - 0.12), '#00000000'); s.addColorStop(Math.min(1, turned + 0.16), '#03040be0'); s.addColorStop(1, '#03040bf0');
    g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2);
    g.restore();
  }
}
