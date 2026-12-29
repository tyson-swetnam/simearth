// Towns as seen from straight above: a plan each people likes, filled with its own roofs.

import { TAU, colours, dice, disc, look, mix, roof } from './culture.js';

/**
 * Town plans. Each gives places [x, y, turn] in any unit, best first, and streets as lists of points.
 * `v` is a small whole number that differs between nations of one kind.
 */
const PLANS = {
  clump(n, v) {
    const at = Array.from({ length: n }, (_, i) => { const r = Math.sqrt(i + 0.2); const a = i * 2.39996 + v; return [Math.cos(a) * r, Math.sin(a) * r, a]; });
    const far = Math.sqrt(n);
    return { at, ways: spokes(3 + (v % 3), far, v) };
  },
  cells(n, v) {
    const roll = dice(v + 31);
    const p = PLANS.clump(n, v);
    return { at: p.at.map(([x, y, a]) => [x + roll() * 0.7 - 0.35, y + roll() * 0.7 - 0.35, a]), ways: [] };
  },
  rings(n, v) {
    const at = [[0, 0, v]];
    const ways = [];
    let k = 1;
    while (at.length < n) {
      const m = Math.min(6 * k, n - at.length);
      // A ring that cannot be half filled is not begun.
      if (m < 3 * k) break;
      for (let i = 0; i < m; i++) { const a = ((i + (k % 2) / 2) * TAU) / m; at.push([Math.cos(a) * k, Math.sin(a) * k, a + Math.PI / 2]); }
      if (k > 1) ways.push(arc(0, 0, k - 0.5, 0, TAU));
      k++;
    }
    return { at, ways: [...ways, ...spokes(4 + (v % 3), k - 0.9, v)] };
  },
  grid(n, v) {
    const [bx, by] = [2 + (v % 2), 2];
    const spread = (i, b) => i + Math.floor(i / b) * 0.42;
    const at = [];
    for (let i = -9; i < 9; i++) for (let j = -9; j < 9; j++) at.push([spread(i, bx) + 0.29, spread(j, by) + 0.29, (i + j) & 1 ? 0 : Math.PI / 2]);
    at.sort((a, b) => Math.max(Math.abs(a[0]), Math.abs(a[1])) - Math.max(Math.abs(b[0]), Math.abs(b[1])) || Math.hypot(...a) - Math.hypot(...b));
    at.length = n;
    const far = Math.max(...at.map((p) => Math.abs(p[0]))) + 0.5;
    const ways = [];
    for (let i = -4; i <= 4; i++) { const x = i * (bx + 0.42) - 0.42; const y = i * (by + 0.42) - 0.42; if (Math.abs(x) < far) ways.push([[x, -far], [x, far]]); if (Math.abs(y) < far) ways.push([[-far, y], [far, y]]); }
    return { at, ways };
  },
  diamond(n, v) { return turn(PLANS.grid(n, v), Math.PI / 4); },
  hex(n, v) {
    const at = [];
    for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) at.push([(i + j / 2) * 1, j * 0.866, 0]);
    at.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]) || Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
    at.length = n;
    return turn({ at, ways: [] }, v % 2 ? 0 : Math.PI / 6);
  },
  star(n, v) {
    const m = 5 + (v % 3);
    const at = [];
    for (let i = -11; i <= 11; i++) for (let j = -11; j <= 11; j++) { const [x, y] = [i + (j & 1) / 2, j * 0.866]; at.push([x, y, Math.atan2(y, x)]); }
    const reach = (p) => Math.hypot(p[0], p[1]) * (1 + 0.62 * (0.5 - 0.5 * Math.cos(m * (Math.atan2(p[1], p[0]) + Math.PI / 2))));
    at.sort((a, b) => reach(a) - reach(b));
    at.length = n;
    return { at, ways: spokes(m, Math.max(...at.map((p) => Math.hypot(p[0], p[1]))), -Math.PI / 2) };
  },
  arms(n, v) {
    const m = 4 + (v % 5);
    const way = v % 2 ? 1 : -1;
    const at = [[0, 0, 0]];
    const place = (i, s) => { const a = (i * TAU) / m + way * s * (0.62 - m * 0.04); const r = 0.55 + s * 0.86; return [Math.cos(a) * r, Math.sin(a) * r, a + way * 0.9]; };
    for (let i = 0; at.length < n; i++) at.push(place(i % m, Math.floor(i / m) + 0.5));
    const far = Math.floor((n - 1) / m) + 0.6;
    return { at, ways: Array.from({ length: m }, (_, i) => Array.from({ length: 12 }, (_, q) => place(i, (q * far) / 11))) };
  },
  coil(n, v, left) {
    const way = left || v % 2 ? -1 : 1;
    const at = [];
    const street = [];
    let a = 1.6;
    for (let i = 0; i < n; i++) {
      const r = a * 0.185;
      at.push([Math.cos(way * a) * r, Math.sin(way * a) * r, way * a + Math.PI / 2]);
      street.push([Math.cos(way * a) * (r + 0.56), Math.sin(way * a) * (r + 0.56)]);
      a += 1 / Math.max(0.75, r);
    }
    return { at, ways: [street] };
  },
  fan(n, v) {
    const wide = 1.9 + (v % 3) * 0.35;
    const at = [[0, 0, -Math.PI / 2]];
    const ways = [];
    let k = 2;
    while (at.length < n) {
      const m = Math.min(Math.max(2, Math.round(k * wide)), n - at.length);
      for (let i = 0; i < m; i++) { const a = -Math.PI / 2 + ((i + 0.5) / m - 0.5) * wide; at.push([Math.cos(a) * k, Math.sin(a) * k, a]); }
      if (k > 2) ways.push(arc(0, 0, k - 0.5, -Math.PI / 2 - wide / 2, wide));
      k++;
    }
    for (let i = 0; i <= 4; i++) { const a = -Math.PI / 2 + (i / 4 - 0.5) * wide; ways.push([[0, 0], [Math.cos(a) * (k - 0.5), Math.sin(a) * (k - 0.5)]]); }
    return { at, ways };
  },
  crescent(n, v) {
    const wide = 3.5 + (v % 2) * 0.5;
    const from = [Math.PI * 0.5, 0, Math.PI * 1.2][v % 3];
    const at = [];
    const ways = [];
    let k = 1.6;
    while (at.length < n) {
      const m = Math.min(Math.round(k * wide), n - at.length);
      for (let i = 0; i < m; i++) { const a = from + ((i + 0.5) / m) * wide; at.push([Math.cos(a) * k, Math.sin(a) * k, a + Math.PI]); }
      if (k > 2) ways.push(arc(0, 0, k - 0.5, from, wide));
      k++;
    }
    return { at, ways };
  },
  school(n, v) {
    const at = [];
    for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) at.push([i * 1.12 + (j & 1) * 0.56, j * 0.8, 0]);
    at.sort((a, b) => Math.hypot(a[0] / 1.7, a[1]) - Math.hypot(b[0] / 1.7, b[1]));
    at.length = n;
    return turn({ at, ways: [] }, [-0.45, 0.35, 0.9][v % 3]);
  },
  web(n, v) {
    const m = 6 + (v % 3);
    const at = [[0, 0, 0]];
    const place = (i, k) => { const a = (i * TAU) / m + 0.3; return [Math.cos(a) * k, Math.sin(a) * k, a]; };
    let far = 1;
    for (; at.length < n; far++) {
      // Farther out there is room between the spokes too.
      const wide = far < 2 ? 1 : 2;
      if (at.length > 1 && n - at.length < (m * wide) / 2) break;
      for (let i = 0; i < m * wide && at.length < n; i++) at.push(place(i / wide, far));
    }
    far--;
    const ways = Array.from({ length: m }, (_, i) => [[0, 0], place(i, far)]);
    for (let k = 1; k <= far; k++) ways.push(Array.from({ length: m + 1 }, (_, i) => place(i, k)));
    return { at, ways };
  },
  tree(n, v) {
    const roll = dice(v + 7);
    const at = [[0, 0, 0]];
    const ways = [];
    const tips = Array.from({ length: 3 + (v % 3) }, (_, i) => [0, 0, (i * TAU) / (3 + (v % 3)) + v, 1.5]);
    for (let guard = 0; at.length < n && tips.length && guard < 900; guard++) {
      const [x, y, a, l] = tips.shift();
      const [p, q] = [x + Math.cos(a) * l, y + Math.sin(a) * l];
      if (at.some((o) => Math.hypot(o[0] - p, o[1] - q) < 0.8)) { if (l > 0.9) tips.push([x, y, a + 0.7, l * 0.95]); continue; }
      at.push([p, q, a]);
      ways.push([[x, y], [p, q]]);
      const next = Math.max(1, l * 0.93);
      tips.push([p, q, a + 0.42 + roll() * 0.3, next], [p, q, a - 0.42 - roll() * 0.3, next]);
    }
    return { at, ways };
  },
};
const arc = (x, y, r, from, wide) => Array.from({ length: 33 }, (_, i) => [x + Math.cos(from + (i * wide) / 32) * r, y + Math.sin(from + (i * wide) / 32) * r]);
const spokes = (m, far, from) => Array.from({ length: m }, (_, i) => { const a = from + (i * TAU) / m; return [[0, 0], [Math.cos(a) * far, Math.sin(a) * far]]; });
function turn(p, a) {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const spin = ([x, y, t]) => [x * c - y * s, x * s + y * c, (t ?? 0) + a];
  return { at: p.at.map(spin), ways: p.ways.map((w) => w.map(spin)) };
}

const plans = new Map();
/** A plan fitted into a circle of radius 1, with room for each building. */
function layout(clade, nation, twist, n) {
  const key = `${clade} ${nation} ${twist} ${n}`;
  let p = plans.get(key);
  if (p) return p;
  if (plans.size > 400) plans.clear();
  const { plans: likes } = look(clade);
  p = PLANS[likes[nation % likes.length]](n, nation + twist, clade >= 23);
  if (twist) p = turn(p, twist * 2.1);
  const xs = p.at.map((q) => q[0]);
  const ys = p.at.map((q) => q[1]);
  const [cx, cy] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  const far = Math.max(...p.at.map((q) => Math.hypot(q[0] - cx, q[1] - cy))) + 0.62;
  const at = p.at.map(([x, y, a]) => ({ x: (x - cx) / far, y: (y - cy) / far, a, r: 0 }));
  for (const q of at) q.r = Math.min(0.42, ...at.map((o) => (o === q ? 9 : Math.hypot(o.x - q.x, o.y - q.y) * 0.5)));
  const mid = at.map((q) => q.r).sort((a, b) => a - b)[at.length >> 1];
  for (const q of at) q.r = Math.min(q.r, mid * 1.3) * 0.94;
  p = { at, mid, ways: p.ways.map((w) => w.map(([x, y]) => [(x - cx) / far, (y - cy) / far])) };
  plans.set(key, p);
  return p;
}

/** What a nation puts round its towns: bare earth, a wall, a double wall, water, or hedges. */
const EDGES = [null, ['#e9dcc0'], ['#5a4a42', '#e2cfa6'], ['#4d9ac0'], ['#5f8f45'], ['#8f8a86']];

const sprites = new Map();
let held = 0;
/** Draw a town of radius 1 at the origin. `night` is 0 for day, 1 for firelight, 2 for electric light. */
export function drawTown(g, { clade, nation, twist = 0, n, band, night = 0, capital = false, flag = '#ffffff', fine = true }) {
  const { at, mid, ways } = layout(clade, nation, twist, n);
  const c = colours(clade, nation, band);
  const roll = dice(clade * 97 + nation * 13 + twist);
  const blot = (grow) => { g.beginPath(); for (const q of at) { g.moveTo(q.x + q.r * 1.35 + grow, q.y); g.arc(q.x, q.y, q.r * 1.35 + grow, 0, TAU); } g.fill(); };
  if (night) {
    const glow = g.createRadialGradient(0, 0, 0.05, 0, 0, night === 2 ? 1.45 : 1.05);
    glow.addColorStop(0, `${mix(c.lamp, '#ffd890', 0.4)}${night === 2 ? 'e0' : '70'}`);
    glow.addColorStop(0.5, `${mix(c.lamp, '#ffa040', 0.45)}${night === 2 ? '60' : '30'}`);
    glow.addColorStop(1, `${c.lamp}00`);
    g.fillStyle = glow;
    g.fillRect(-1.5, -1.5, 3, 3);
  }
  // The ground takes the shape of the plan, so a people's towns can be told apart from far away.
  g.fillStyle = '#0c0a1055';
  g.save(); g.translate(0.035, 0.045); blot(0.05); g.restore();
  g.fillStyle = mix(c.ground, '#15101c', 0.62); blot(0.045);
  const edge = band >= 3 ? [flag] : capital && band > 0 ? [flag] : EDGES[(nation * 5 + clade) % EDGES.length];
  if (edge && band > 0) edge.forEach((e, i) => { g.fillStyle = e; blot(0.032 - i * 0.022); });
  g.fillStyle = c.ground; blot(edge && band > 0 ? -0.012 : 0.03);
  const streets = (color, width) => {
    g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); for (const w of ways) w.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
  };
  const lane = Math.max(0.014, mid * [0.2, 0.3, 0.36, 0.42, 0.42][band]);
  if (band >= 3) streets(mix(c.street, '#26262e', 0.6), lane * 1.6);
  streets(c.street, lane);
  // Later towns are taller toward the middle, and shadows are all that shows of height from here.
  const tall = [0.35, 0.5, 0.62, 1.15, 1.45][band];
  const homes = at.map((q, i) => {
    const luck = roll();
    const heart = 1 - Math.hypot(q.x, q.y);
    const great = i === 0 && n > 5;
    const park = !great && band >= 2 && luck > (band === 2 ? 0.94 : 0.87);
    return { ...q, k: luck * 6, great, park, r: q.r * (great ? 1.28 : 0.86 + luck * 0.16), h: park ? 0 : tall * (0.35 + 0.9 * heart * heart + luck * 0.3) * (great ? 1.4 : 1) };
  });
  g.strokeStyle = night ? '#00000030' : '#0d081a66';
  g.lineCap = 'round';
  for (const pass of [0, 1]) {
    g.lineWidth = mid * 1.62;
    g.beginPath();
    for (const q of homes) if (q.h > 0 && (q.h > tall * 0.8) === !!pass) { const l = q.r * q.h * 0.72; g.moveTo(q.x + 0.01, q.y + 0.01); g.lineTo(q.x + l, q.y + l * 1.1); }
    g.stroke();
  }
  homes.forEach((q, i) => {
    if (q.park) {
      g.fillStyle = mix('#4f8f45', c.ground, 0.2); disc(g, q.x, q.y, q.r); g.fill();
      g.fillStyle = '#7fb85a'; disc(g, q.x - q.r * 0.2, q.y - q.r * 0.25, q.r * 0.5); g.fill();
      if (band === 4) { g.strokeStyle = '#eafcff'; g.lineWidth = q.r * 0.16; disc(g, q.x, q.y, q.r * 0.95); g.stroke(); }
      return;
    }
    const shades = c.roofs[q.great || q.k > 4.4 ? 1 : 0];
    if (q.great) {
      // The great house of the town, on its square.
      g.fillStyle = mix(c.street, '#fff8e6', 0.35); disc(g, q.x, q.y, q.r * 1.12); g.fill();
      g.strokeStyle = flag; g.lineWidth = q.r * 0.16; disc(g, q.x, q.y, q.r * 1.12); g.stroke();
    }
    roof(g, clade, shades, q.x, q.y, q.r, q.a, q.k, band);
    if (!fine) return;
    if (band >= 3 && q.h > tall * 0.85) roof(g, clade, { hi: '#ffffff', mid: shades.hi, lo: shades.mid, deep: shades.lo }, q.x - q.r * 0.1, q.y - q.r * 0.1, q.r * 0.56, q.a, q.k, band);
    if (band === 4 && i % 5 === 1) { g.strokeStyle = c.trim; g.lineWidth = q.r * 0.13; disc(g, q.x, q.y, q.r * 0.98); g.stroke(); }
  });
  if (band === 2 && fine) homes.forEach((q, i) => {
    if (i % 4 !== 1 || q.park) return;
    for (let s = 0; s < 4; s++) { g.fillStyle = night ? '#6a5a5a40' : `#4a4448${['70', '55', '3c', '20'][s]}`; disc(g, q.x + q.r * (0.3 + s * 0.55), q.y - q.r * (0.3 + s * 0.42), q.r * (0.3 + s * 0.17)); g.fill(); }
    g.fillStyle = '#17131a'; disc(g, q.x + q.r * 0.3, q.y - q.r * 0.3, q.r * 0.2); g.fill();
  });
  if (!night) return;
  // Dusk over everything but the glow, then the lamps.
  g.save();
  g.fillStyle = '#0b0f24c4';
  blot(0.05);
  g.restore();
  if (night === 2) { g.globalAlpha = 0.3; streets(c.lamp, lane * 2.2); g.globalAlpha = 0.9; streets(mix(c.lamp, '#fff2cc', 0.45), lane * 0.42); g.globalAlpha = 1; }
  const warm = night === 1 ? '#ff9d45' : mix(c.lamp, '#fff0c0', 0.35);
  homes.forEach((q, i) => {
    if (q.park) return;
    const m = night === 1 ? 1 : fine ? 5 : 2;
    for (let s = 0; s < m; s++) {
      if (night === 1 && i % 3 === 2) continue;
      const a = q.a + s * 2.4 + q.k;
      const r = m === 1 ? 0 : q.r * (0.2 + 0.16 * s);
      const d = m === 1 ? q.r * 0.3 : Math.max(0.011, q.r * 0.13);
      g.fillStyle = (i + s) % 4 === 3 ? '#ffffff' : warm;
      g.fillRect(q.x + Math.cos(a) * r - d, q.y + Math.sin(a) * r - d, d * 2, d * 2);
    }
    if (q.great) { g.strokeStyle = c.lamp; g.lineWidth = q.r * 0.14; disc(g, q.x, q.y, q.r * 1.1); g.stroke(); }
  });
}
/** How many buildings a town shows: more in bigger towns and later ages, and never smaller than the eye can use. */
export function houses(size, band, px, ratio) {
  const n = Math.round([3, 7, 15, 27, 42][size] * [0.7, 1, 1.15, 1.4, 1.5][band]);
  return Math.max(3, Math.min(n, Math.floor((px / (5.2 * ratio)) ** 2)));
}
/** A town as a picture `px` pixels across, on a canvas half as wide again. */
export function townSprite(t, band, night, px, ratio, flag) {
  const n = houses(t.size, band, px, ratio);
  const key = `${t.clade} ${t.nation} ${t.twist} ${n} ${band} ${night} ${px} ${t.capital}`;
  let c = sprites.get(key);
  if (c) return c;
  if (held > 24e6) { sprites.clear(); held = 0; }
  c = document.createElement('canvas');
  c.width = c.height = Math.ceil(px * 1.5);
  held += c.width * c.height;
  const g = c.getContext('2d');
  g.translate(c.width / 2, c.height / 2);
  g.scale(px / 2, px / 2);
  drawTown(g, { clade: t.clade, nation: t.nation, twist: t.twist, n, band, night, capital: t.capital, flag, fine: px > 26 * ratio });
  sprites.set(key, c);
  return c;
}
