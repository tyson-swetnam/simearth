// What peoples build off the ground, drawn as pictures and kept: arks, stations, rockets, and pieces of ring.
// Each kind has a hull of its own, dressed in its own roofs, colours and lamps (culture.js).

import { TAU, colours, disc, look, mix, poly, roof } from './culture.js';

const METAL = { hi: '#eef4f6', mid: '#aebbc4', lo: '#5f6f7e', deep: '#27303c' };
const GREEN = ['#2f6a3a', '#5fa552', '#a5d070'];

/** A tapering body along x from `a` to `b`, `h` high at its thickest, which lies `at` of the way along. */
function spindle(g, a, b, h, at = 0.45) {
  const m = a + (b - a) * at;
  g.beginPath(); g.moveTo(a, 0); g.bezierCurveTo(a, -h * 0.9, m - (m - a) * 0.4, -h, m, -h); g.bezierCurveTo(m + (b - m) * 0.55, -h, b, -h * 0.35, b, 0);
  g.bezierCurveTo(b, h * 0.35, m + (b - m) * 0.55, h, m, h); g.bezierCurveTo(m - (m - a) * 0.4, h, a, h * 0.9, a, 0); g.closePath();
}
const box = (g, x, y, w, h, r = 0.04) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
/** A garden under glass. */
function garden(g, x, y, rx, ry) {
  g.fillStyle = GREEN[0]; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill();
  g.save(); g.clip();
  for (let i = 0; i < 9; i++) { const a = i * 2.4; g.fillStyle = GREEN[1 + (i % 2)]; disc(g, x + Math.cos(a) * rx * 0.62, y + Math.sin(a) * ry * 0.62, Math.min(rx, ry) * 0.34); g.fill(); }
  g.restore();
  g.strokeStyle = '#e9fbff'; g.lineWidth = 0.025; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.stroke();
  g.strokeStyle = '#ffffffb0'; g.lineWidth = 0.03; g.beginPath(); g.ellipse(x, y, rx * 0.75, ry * 0.68, 0, 3.5, 4.7); g.stroke();
}
/** Engines at the stern: a block, three bells and the tanks before them. */
function stern(g, c, x = -1.12, h = 0.3) {
  g.fillStyle = METAL.lo; for (const y of [-0.62, 0, 0.62]) { poly(g, [x, y * h - 0.05, x - 0.17, y * h - 0.1, x - 0.17, y * h + 0.1, x, y * h + 0.05]); g.fill(); }
  g.fillStyle = METAL.mid; box(g, x - 0.02, -h, 0.2, h * 2); g.fill();
  g.fillStyle = c.trim; g.fillRect(x + 0.12, -h, 0.05, h * 2);
}
/** Portholes along a line. */
function ports(g, color, x0, x1, y, n, s = 0.022) {
  g.fillStyle = color;
  for (let i = 0; i < n; i++) g.fillRect(x0 + ((x1 - x0) * i) / Math.max(1, n - 1) - s, y - s, s * 2, s * 2);
}

/** Arks, nose to the right, a little over two units long. `c` holds the nation's colours; `set` puts one of its roofs down. */
const ARKS = {
  reef(g, c, set) {
    stern(g, c);
    [[-0.42, 0.24], [0.42, 0.24], [-0.21, 0.27], [0.21, 0.27], [0, 0.32]].forEach(([y, r], i) => {
      const s = c.roofs[i % 2]; const l = 0.55 + (i === 4 ? 0.45 : (i % 2) * 0.16 + i * 0.03);
      g.fillStyle = s.lo; box(g, -0.95, y - r * 0.55, 0.95 + l, r * 1.1, r * 0.5); g.fill();
      g.fillStyle = s.mid; box(g, -0.95, y - r * 0.55, 0.95 + l - 0.02, r * 0.72, r * 0.36); g.fill();
      g.strokeStyle = s.hi; g.lineWidth = 0.03; g.beginPath(); for (let x = -0.8; x < l - 0.2; x += 0.16) { g.moveTo(x, y - r * 0.5); g.lineTo(x + 0.03, y + r * 0.45); } g.stroke();
      set(l - 0.05, y, r * 0.66, 0, i % 2);
    });
  },
  bell(g, c, set) {
    g.lineCap = 'round';
    for (let i = 0; i < 9; i++) { const y = (i - 4) * 0.14; g.strokeStyle = i % 2 ? c.lamp : c.roofs[1].mid; g.lineWidth = 0.045; g.globalAlpha = 0.8; g.beginPath(); g.moveTo(0.05, y * 0.9); g.bezierCurveTo(-0.4, y * 1.5, -0.7, y * 0.5 + 0.12 * Math.sin(i * 2), -1.35 + (i % 3) * 0.16, y * 1.35); g.stroke(); }
    g.globalAlpha = 1;
    g.fillStyle = c.roofs[0].lo; g.beginPath(); g.moveTo(-0.08, -0.82); g.bezierCurveTo(0.55, -0.85, 1.12, -0.5, 1.12, 0); g.bezierCurveTo(1.12, 0.5, 0.55, 0.85, -0.08, 0.82); g.quadraticCurveTo(0.14, 0.4, 0, 0); g.quadraticCurveTo(0.14, -0.4, -0.08, -0.82); g.fill();
    g.fillStyle = c.roofs[0].mid; g.beginPath(); g.moveTo(0, -0.76); g.bezierCurveTo(0.55, -0.78, 1.04, -0.46, 1.04, -0.04); g.bezierCurveTo(0.8, 0.28, 0.4, 0.36, 0.08, 0.34); g.quadraticCurveTo(0.14, -0.3, 0, -0.76); g.fill();
    g.strokeStyle = c.roofs[0].hi; g.lineWidth = 0.035; for (const k of [-0.6, -0.25, 0.12, 0.5]) { g.beginPath(); g.moveTo(0.06, k); g.quadraticCurveTo(0.7, k * 1.05, 1.02, k * 0.2); g.stroke(); }
    garden(g, 0.52, 0.02, 0.24, 0.3); set(0.16, -0.5, 0.12, 0, 1); set(0.16, 0.5, 0.12, 0, 1);
  },
  plates(g, c, set) {
    stern(g, c, -1.12, 0.36);
    for (let i = 0; i < 7; i++) {
      const x = -0.86 + i * 0.26; const h = 0.62 * Math.sin(0.75 + i * 0.36); const s = c.roofs[i % 2];
      g.fillStyle = s.deep; g.beginPath(); g.ellipse(x + 0.03, 0, 0.3, h + 0.03, 0, -1.7, 1.7); g.closePath(); g.fill();
      g.fillStyle = s.lo; g.beginPath(); g.ellipse(x, 0, 0.29, h, 0, -1.7, 1.7); g.closePath(); g.fill();
      g.fillStyle = s.mid; g.beginPath(); g.ellipse(x - 0.02, -h * 0.14, 0.27, h * 0.8, 0, -1.7, 1.5); g.closePath(); g.fill();
      g.strokeStyle = s.hi; g.lineWidth = 0.03; g.beginPath(); g.ellipse(x, 0, 0.28, h * 0.96, 0, -1.3, -0.2); g.stroke();
    }
    g.strokeStyle = c.roofs[0].mid; g.lineWidth = 0.05; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0.86, s * 0.1); g.quadraticCurveTo(1.15, s * 0.42, 1.32, s * 0.2); g.stroke(); }
    set(0.02, 0, 0.17, 0, 1); set(-0.5, 0, 0.13, 0, 1);
  },
  fish(g, c, set) {
    const [s, v] = c.roofs;
    g.fillStyle = v.mid; g.beginPath(); g.moveTo(-0.55, -0.2); g.bezierCurveTo(-0.35, -0.95, 0.15, -0.95, 0.42, -0.24); g.closePath(); g.fill();
    g.strokeStyle = v.hi; g.lineWidth = 0.03; g.beginPath(); for (let i = 0; i < 6; i++) { g.moveTo(-0.45 + i * 0.15, -0.24); g.lineTo(-0.36 + i * 0.11, -0.68 + Math.abs(i - 2) * 0.05); } g.stroke();
    g.fillStyle = v.lo; poly(g, [-0.85, 0, -1.3, -0.5, -1.14, 0, -1.3, 0.5]); g.fill(); poly(g, [0.1, 0.24, -0.35, 0.66, -0.25, 0.2]); g.fill();
    g.fillStyle = s.lo; spindle(g, -1.05, 1.2, 0.36, 0.55); g.fill();
    g.save(); g.clip(); g.fillStyle = s.mid; g.fillRect(-1.2, -0.4, 2.5, 0.46); g.fillStyle = s.hi; g.beginPath(); g.ellipse(0.15, -0.25, 0.95, 0.12, 0, 0, TAU); g.fill();
    g.strokeStyle = s.deep; g.lineWidth = 0.025; for (let x = -0.7; x < 0.7; x += 0.2) { g.beginPath(); g.arc(x - 0.3, 0, 0.42, -0.9, 0.9); g.stroke(); } g.restore();
    garden(g, 0.12, 0.02, 0.36, 0.1); set(0.72, -0.04, 0.12, 0, 1);
  },
  arms(g, c, set) {
    g.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const s = i < 4 ? -1 : 1; const q = i % 4; const col = c.roofs[q % 2];
      const y = s * (0.1 + q * 0.11); const ey = s * (0.2 + q * 0.24); const ex = -1.1 + q * 0.18;
      for (const [w, k] of [[0.12, col.lo], [0.07, col.mid]]) { g.strokeStyle = k; g.lineWidth = w; g.beginPath(); g.moveTo(0.1, y * 0.8); g.bezierCurveTo(-0.3, y * 1.6, -0.6, ey * 1.5, ex, ey); g.stroke(); }
      set(ex, ey, 0.13, i, (q + 1) % 2);
    }
    const m = c.roofs[0];
    g.fillStyle = m.lo; spindle(g, -0.3, 1.18, 0.5, 0.5); g.fill(); g.fillStyle = m.mid; g.beginPath(); g.ellipse(0.4, -0.08, 0.62, 0.34, 0, 0, TAU); g.fill(); g.fillStyle = m.hi; g.beginPath(); g.ellipse(0.42, -0.22, 0.4, 0.1, -0.08, 0, TAU); g.fill();
    garden(g, 0.36, 0.06, 0.24, 0.16); g.fillStyle = m.deep; for (const x of [0.76, 0.92]) { disc(g, x, 0.03, 0.05); g.fill(); }
  },
  swarm(g, c, set) {
    g.strokeStyle = METAL.mid; g.lineWidth = 0.03;
    const at = []; for (let i = 0; i < 26; i++) { const a = i * 2.4; const r = 0.19 * Math.sqrt(i + 0.3); at.push([Math.cos(a) * r * 1.12, Math.sin(a) * r * 0.74]); }
    g.beginPath(); at.forEach(([x, y], i) => { if (i > 3) { const [p, q] = at[i - (i % 3) - 2]; g.moveTo(x, y); g.lineTo(p, q); } }); g.stroke();
    stern(g, c, -1.16, 0.16); g.fillStyle = METAL.lo; g.fillRect(-1, -0.04, 0.6, 0.08);
    at.forEach(([x, y], i) => set(x, y, 0.13 + (i % 3) * 0.018, i, i % 3 ? 0 : 1));
  },
  pond(g, c, set) {
    stern(g, c, -1.16, 0.3); g.fillStyle = METAL.lo; g.fillRect(-1, -0.12, 0.5, 0.24);
    const w = g.createRadialGradient(0.02, -0.25, 0.1, 0.18, 0, 0.82); w.addColorStop(0, '#9ff0ea'); w.addColorStop(0.5, '#3a9fae'); w.addColorStop(1, '#0f4058');
    g.fillStyle = w; disc(g, 0.18, 0, 0.8); g.fill();
    for (const [x, y, r, a, i] of [[0.0, -0.3, 0.2, 0.4, 0], [0.42, -0.12, 0.23, 2, 1], [-0.12, 0.2, 0.24, 4, 0], [0.34, 0.36, 0.18, 1, 0], [0.62, 0.22, 0.12, 3, 1], [-0.34, -0.08, 0.12, 5, 1], [0.5, -0.48, 0.1, 0, 0]]) set(x, y, r, a, i);
    g.strokeStyle = METAL.hi; g.lineWidth = 0.035; disc(g, 0.18, 0, 0.82); g.stroke(); for (const r of [0.28, 0.6]) { g.beginPath(); g.ellipse(0.18, 0, r, 0.82, 0, 0, TAU); g.globalAlpha = 0.55; g.stroke(); } g.beginPath(); g.moveTo(-0.64, 0); g.lineTo(1, 0); g.stroke(); g.globalAlpha = 1;
  },
  caps(g, c, set) {
    stern(g, c, -1.16, 0.2);
    const [s, v] = c.roofs; g.fillStyle = v.lo; box(g, -1, -0.15, 1.35, 0.3, 0.1); g.fill(); g.fillStyle = v.hi; box(g, -1, -0.13, 1.35, 0.12, 0.06); g.fill();
    for (const [x, h] of [[-0.42, 0.42], [0.42, 0.84]]) {
      g.fillStyle = v.mid; g.beginPath(); g.moveTo(x, -h * 0.94); g.quadraticCurveTo(x - 0.16, 0, x, h * 0.94); g.lineTo(x + 0.1, 0); g.fill();
      g.strokeStyle = v.deep; g.lineWidth = 0.02; for (let k = -5; k <= 5; k++) { g.beginPath(); g.moveTo(x - 0.05, (k / 6) * h * 0.4); g.lineTo(x + 0.02, (k / 6) * h * 1.05); g.stroke(); }
      g.fillStyle = s.lo; g.beginPath(); g.moveTo(x, -h); g.bezierCurveTo(x + h * 0.85, -h * 0.9, x + h * 0.85, h * 0.9, x, h); g.quadraticCurveTo(x + 0.1, 0, x, -h); g.fill();
      g.fillStyle = s.mid; g.beginPath(); g.moveTo(x + 0.02, -h * 0.96); g.bezierCurveTo(x + h * 0.76, -h * 0.85, x + h * 0.78, h * 0.2, x + h * 0.38, h * 0.42); g.quadraticCurveTo(x + 0.14, 0, x + 0.02, -h * 0.96); g.fill();
      g.fillStyle = s.hi; for (const [p, q, r] of [[0.34, -0.42, 0.09], [0.5, 0.04, 0.11], [0.26, 0.42, 0.07], [0.2, -0.7, 0.05], [0.28, 0.02, 0.05]]) { disc(g, x + p * h, q * h, r * h); g.fill(); }
    }
    set(-0.72, 0, 0.13, 0, 0);
  },
  steps(g, c, set) {
    stern(g, c, -1.16, 0.42);
    for (let i = 0; i < 5; i++) { const s = c.roofs[i % 2]; const h = 0.72 - i * 0.13; const x = -0.98 + i * 0.36; g.fillStyle = s.lo; g.fillRect(x, -h, 0.42, h * 2); g.fillStyle = s.mid; g.fillRect(x, -h, 0.38, h * 1.5); g.fillStyle = s.hi; g.fillRect(x, -h, 0.38, 0.05); g.fillRect(x, -h, 0.04, h * 1.5); }
    g.fillStyle = METAL.lo; g.fillRect(0.82, -0.05, 0.3, 0.1);
    g.fillStyle = '#ffe9a8'; g.beginPath(); g.ellipse(1.16, 0, 0.1, 0.62, 0, 0, TAU); g.fill(); g.fillStyle = '#d99a3c'; g.beginPath(); g.ellipse(1.19, 0, 0.05, 0.5, 0, 0, TAU); g.fill();
    set(-0.62, 0, 0.27, 0, 1); set(-0.02, 0, 0.22, 0, 0); garden(g, 0.48, 0, 0.12, 0.17);
  },
  wing(g, c, set) {
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) {
      const a = s * (0.5 + i * 0.2) + (s < 0 ? 0 : 0); const l = 1.12 - i * 0.085; const col = c.roofs[i % 2];
      g.save(); g.translate(0.36 - i * 0.12, s * 0.12); g.rotate(s < 0 ? -(Math.PI - 1.05 + i * 0.13) : Math.PI - 1.05 + i * 0.13);
      g.fillStyle = col.lo; g.beginPath(); g.ellipse(l / 2, 0, l / 2, 0.1, 0, 0, TAU); g.fill(); g.fillStyle = i % 2 ? col.hi : col.mid; g.beginPath(); g.ellipse(l / 2, -0.02 * a, l / 2 - 0.02, 0.062, 0, 0, TAU); g.fill();
      g.strokeStyle = col.deep; g.lineWidth = 0.014; g.beginPath(); g.moveTo(0, 0); g.lineTo(l, 0); g.stroke(); g.restore();
    }
    g.fillStyle = c.roofs[1].lo; spindle(g, -0.95, 1.2, 0.22, 0.6); g.fill(); g.fillStyle = '#f7f3ea'; spindle(g, -0.92, 1.15, 0.16, 0.6); g.fill(); g.fillStyle = '#e09a3c'; poly(g, [1, -0.1, 1.32, 0.02, 1, 0.1]); g.fill();
    garden(g, 0.1, 0, 0.3, 0.08); set(0.62, 0, 0.15, 0, 0);
  },
  wheel(g, c, set) {
    stern(g, c, -1.22, 0.22); g.fillStyle = METAL.lo; g.fillRect(-1.05, -0.07, 2.1, 0.14); g.fillStyle = METAL.hi; g.fillRect(-1.05, -0.06, 2.1, 0.05);
    for (const [x, r] of [[-0.42, 0.88], [0.4, 0.72]]) {
      g.save(); g.translate(x, 0); g.scale(0.38, 1);
      g.strokeStyle = METAL.lo; g.lineWidth = 0.045; g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8 + 0.2; g.moveTo(0, 0); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke();
      for (const [w, k] of [[0.27, c.roofs[0].deep], [0.23, c.roofs[0].mid], [0.09, GREEN[1]]]) { g.strokeStyle = k; g.lineWidth = w; disc(g, 0, 0, r); g.stroke(); }
      g.strokeStyle = c.roofs[0].hi; g.lineWidth = 0.05; g.beginPath(); g.arc(0, 0, r + 0.09, 2.7, 5.2); g.stroke(); g.restore();
      for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8 + 0.6; set(x + Math.cos(a) * r * 0.38, Math.sin(a) * r, 0.085, a + 1.57, i % 2); }
    }
    set(0, 0, 0.2, 0, 1); set(0.95, 0, 0.17, 0, 0);
  },
  comb(g, c, set) {
    stern(g, c, -1.2, 0.34);
    const at = []; for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) { const [x, y] = [i * 0.29 + (j & 1 ? 0.145 : 0), j * 0.25]; if (Math.abs(x) * 0.7 + Math.abs(y) < 0.86) at.push([x, y]); }
    g.fillStyle = c.roofs[0].deep; for (const [x, y] of at) { disc(g, x + 0.03, y + 0.03, 0.18); g.fill(); }
    at.forEach(([x, y], i) => (i % 6 === 2 ? garden(g, x, y, 0.13, 0.13) : set(x, y, 0.162, 0, i % 4 === 1 ? 1 : 0, i)));
    g.fillStyle = c.roofs[1].mid; poly(g, [0.98, -0.16, 1.28, 0, 0.98, 0.16]); g.fill();
  },
  truss(g, c, set) {
    stern(g, c, -1.22, 0.32);
    g.strokeStyle = METAL.mid; g.lineWidth = 0.035; g.beginPath(); g.moveTo(-1.05, -0.12); g.lineTo(1.2, -0.12); g.moveTo(-1.05, 0.12); g.lineTo(1.2, 0.12); for (let x = -1.05; x < 1.1; x += 0.225) { g.moveTo(x, -0.12); g.lineTo(x + 0.225, 0.12); g.moveTo(x, 0.12); g.lineTo(x + 0.225, -0.12); } g.stroke();
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const x = -0.72 + i * 0.4; if (i === 2) { g.fillStyle = '#17395c'; g.fillRect(x - 0.13, s * 0.52 - 0.36, 0.26, 0.72); g.strokeStyle = '#6fb4e6'; g.lineWidth = 0.014; g.beginPath(); for (let k = -3; k <= 3; k++) { g.moveTo(x - 0.13, s * 0.52 + k * 0.1); g.lineTo(x + 0.13, s * 0.52 + k * 0.1); } g.stroke(); } else set(x, s * 0.33, 0.185, 0, (i + (s > 0)) % 2, i); }
    set(1.12, 0, 0.18, 0, 1, 2); g.strokeStyle = c.lamp; g.lineWidth = 0.02; g.beginPath(); g.arc(1.32, 0, 0.16, -1, 1); g.stroke();
  },
  whale(g, c, set) {
    const s = c.roofs[0];
    g.fillStyle = s.lo; g.beginPath(); g.moveTo(-0.8, 0); g.quadraticCurveTo(-1.1, -0.1, -1.34, -0.46); g.quadraticCurveTo(-1.02, -0.42, -0.94, 0); g.quadraticCurveTo(-1.02, 0.42, -1.34, 0.46); g.quadraticCurveTo(-1.1, 0.1, -0.8, 0); g.fill();
    g.beginPath(); g.moveTo(0.25, 0.4); g.quadraticCurveTo(-0.1, 0.92, -0.42, 0.86); g.quadraticCurveTo(-0.2, 0.6, -0.12, 0.36); g.fill();
    g.fillStyle = s.deep; spindle(g, -1.1, 1.24, 0.52, 0.66); g.fill(); g.save(); g.clip();
    g.fillStyle = s.mid; g.fillRect(-1.2, -0.6, 2.6, 0.66); g.fillStyle = '#e6eef0'; g.beginPath(); g.ellipse(0.55, 0.52, 0.85, 0.3, 0, 0, TAU); g.fill(); g.strokeStyle = s.lo; g.lineWidth = 0.02; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(1.1, 0.24 + i * 0.05); g.quadraticCurveTo(0.6, 0.3 + i * 0.06, 0.1, 0.36 + i * 0.05); g.stroke(); }
    g.fillStyle = s.hi; g.globalAlpha = 0.7; g.beginPath(); g.ellipse(0.35, -0.42, 0.75, 0.1, 0.02, 0, TAU); g.fill(); g.globalAlpha = 1; g.restore();
    g.strokeStyle = c.lamp; g.lineWidth = 0.03; for (let i = 1; i < 4; i++) { g.globalAlpha = 0.9 - i * 0.22; g.beginPath(); g.arc(1.05, -0.05, 0.16 + i * 0.13, -0.75, 0.75); g.stroke(); } g.globalAlpha = 1;
    garden(g, 0.12, -0.08, 0.36, 0.14); set(0.7, -0.12, 0.15, 0, 1); set(-0.42, -0.08, 0.13, 0, 1);
  },
  shell(g, c, set) {
    stern(g, c, -1.18, 0.24); const [s, v] = c.roofs;
    g.fillStyle = v.mid; for (const [x, y, a] of [[0.55, -0.62, -0.5], [0.55, 0.62, 0.5], [-0.62, -0.56, -2.4], [-0.62, 0.56, 2.4]]) { g.beginPath(); g.ellipse(x, y, 0.36, 0.13, a, 0, TAU); g.fill(); }
    g.fillStyle = v.hi; g.beginPath(); g.ellipse(1.06, 0, 0.24, 0.17, 0, 0, TAU); g.fill();
    g.fillStyle = s.deep; g.beginPath(); g.ellipse(0, 0, 1, 0.72, 0, 0, TAU); g.fill(); g.fillStyle = s.mid; g.beginPath(); g.ellipse(-0.02, -0.04, 0.94, 0.65, 0, 0, TAU); g.fill();
    g.strokeStyle = s.lo; g.lineWidth = 0.05; for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6; g.beginPath(); g.moveTo(Math.cos(a) * 0.36, Math.sin(a) * 0.28); g.lineTo(Math.cos(a) * 0.92, Math.sin(a) * 0.64); g.stroke(); }
    garden(g, 0, -0.02, 0.33, 0.25); for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6 + 0.52; set(Math.cos(a) * 0.63, Math.sin(a) * 0.43, 0.15, a, i % 2); }
  },
  ice(g, c, set) {
    stern(g, c, -1.18, 0.26); const s = c.roofs[0];
    const top = [-1, -0.22, -0.5, -0.6, 0.1, -0.5, 0.62, -0.4, 1.25, -0.04]; const low = [1.25, -0.04, 0.7, 0.4, 0.16, 0.56, -0.44, 0.5, -1, 0.24];
    g.fillStyle = s.mid; poly(g, [...top, ...low]); g.fill(); g.fillStyle = s.hi; poly(g, [-0.5, -0.6, 0.1, -0.5, -0.12, -0.06, -0.72, -0.1]); g.fill(); poly(g, [0.62, -0.4, 1.25, -0.04, 0.42, 0]); g.fill();
    g.fillStyle = s.lo; poly(g, [-0.72, -0.1, -0.12, -0.06, 0.16, 0.56, -0.44, 0.5, -1, 0.24]); g.fill(); g.fillStyle = mix(s.lo, s.mid, 0.4); poly(g, [0.42, 0, 1.25, -0.04, 0.7, 0.4, 0.16, 0.56]); g.fill();
    const w = g.createRadialGradient(0.05, 0.02, 0.02, 0.05, 0.02, 0.5); w.addColorStop(0, '#ffcf8ae0'); w.addColorStop(1, '#ff9a4a00'); g.fillStyle = w; g.fillRect(-0.5, -0.5, 1.1, 1);
    set(0.05, 0.02, 0.21, 0, 0); set(-0.42, 0.06, 0.15, 0, 1); set(0.5, 0.02, 0.14, 0, 1);
  },
  strider(g, c, set) {
    g.lineCap = 'round';
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const x = [-0.35, 0.05, 0.4][i]; const [kx, ky] = [x + [-0.42, 0, 0.36][i], s * 0.5]; const [fx, fy] = [x + [-0.72, -0.06, 0.66][i], s * 0.86]; g.strokeStyle = METAL.lo; g.lineWidth = 0.055; g.beginPath(); g.moveTo(x, s * 0.1); g.lineTo(kx, ky); g.lineTo(fx, fy); g.stroke(); g.strokeStyle = METAL.hi; g.lineWidth = 0.018; g.stroke(); const w = g.createRadialGradient(fx - 0.04, fy - 0.05, 0.01, fx, fy, 0.16); w.addColorStop(0, '#ffffff'); w.addColorStop(0.4, c.lamp); w.addColorStop(1, mix(c.lamp, '#204050', 0.6)); g.fillStyle = w; disc(g, fx, fy, 0.15); g.fill(); set(kx, ky, 0.09, 0, i % 2); }
    stern(g, c, -1.1, 0.14); g.fillStyle = c.roofs[0].lo; spindle(g, -0.98, 1.16, 0.23, 0.5); g.fill(); g.fillStyle = c.roofs[0].hi; spindle(g, -0.94, 1.08, 0.13, 0.5); g.fill();
    garden(g, 0.05, 0, 0.32, 0.1); set(0.62, 0, 0.13, 0, 1); set(-0.52, 0, 0.13, 0, 1);
  },
  bough(g, c, set) {
    g.lineCap = 'round'; g.strokeStyle = '#5a3a26'; g.lineWidth = 0.15; g.beginPath(); g.moveTo(-1.1, 0.06); g.quadraticCurveTo(-0.1, -0.16, 1.05, 0.05); g.stroke(); g.lineWidth = 0.07; const ends = [[-0.6, -0.55], [-0.15, 0.56], [0.2, -0.62], [0.62, 0.48], [-0.78, 0.46], [0.75, -0.42]];
    for (const [x, y] of ends) { g.beginPath(); g.moveTo(x - 0.2, 0); g.quadraticCurveTo(x - 0.05, y * 0.3, x, y); g.stroke(); }
    g.strokeStyle = '#a8784a'; g.lineWidth = 0.04; g.beginPath(); g.moveTo(-1.1, 0.03); g.quadraticCurveTo(-0.1, -0.19, 1.05, 0.02); g.stroke();
    ends.forEach(([x, y], i) => { g.fillStyle = GREEN[0]; disc(g, x, y, 0.27); g.fill(); set(x, y, 0.21, i, i % 2, i); }); for (const [x, i] of [[-0.42, 0], [0.08, 1], [0.95, 0]]) set(x, -0.04, 0.21, i, i, i + 2);
    stern(g, c, -1.2, 0.18);
  },
  drum(g, c, set) {
    stern(g, c, -1.2, 0.36);
    g.fillStyle = METAL.lo; box(g, -0.95, -0.62, 1.9, 1.24, 0.2); g.fill(); g.save(); box(g, -0.9, -0.57, 1.8, 1.14, 0.16); g.clip(); g.fillStyle = '#4f9aa6'; g.fillRect(-1, -0.6, 2, 1.2); g.fillStyle = c.ground; g.beginPath(); g.moveTo(-1, 0.6); g.lineTo(-1, -0.16); g.bezierCurveTo(-0.5, -0.34, -0.2, 0.34, 0.24, 0.06); g.bezierCurveTo(0.6, -0.2, 0.8, 0.1, 1, -0.1); g.lineTo(1, 0.6); g.fill(); g.strokeStyle = '#c9f0ee'; g.lineWidth = 0.03; g.beginPath(); g.moveTo(-1, -0.18); g.bezierCurveTo(-0.5, -0.36, -0.2, 0.32, 0.24, 0.04); g.bezierCurveTo(0.6, -0.22, 0.8, 0.08, 1, -0.12); g.stroke(); g.restore();
    for (const [x, y, i] of [[-0.62, 0.2, 0], [-0.24, 0.4, 1], [0.2, 0.34, 0], [0.62, 0.24, 1], [0.44, -0.34, 1], [-0.2, -0.34, 0]]) set(x, y, 0.17, i * 2, i);
    g.fillStyle = METAL.mid; for (const x of [-0.98, 0.9]) g.fillRect(x, -0.66, 0.1, 1.32); g.fillStyle = c.roofs[0].mid; g.beginPath(); g.ellipse(1.02, 0, 0.22, 0.42, 0, -1.57, 1.57); g.fill();
  },
  seed(g, c, set) {
    g.lineCap = 'round'; for (let i = 0; i < 9; i++) { g.strokeStyle = i % 2 ? '#7a5230' : '#a9773f'; g.lineWidth = 0.05 - i * 0.003; const y = (i - 4) * 0.12; g.beginPath(); g.moveTo(-0.45, y * 0.5); g.bezierCurveTo(-0.75, y * 0.8, -0.9, y * 2 + 0.1 * Math.sin(i * 3), -1.32 + (i % 3) * 0.14, y * 1.7); g.stroke(); }
    const [s, v] = c.roofs; g.fillStyle = '#6a4426'; spindle(g, -0.62, 0.72, 0.42, 0.42); g.fill(); g.fillStyle = '#b07c46'; g.beginPath(); g.ellipse(-0.02, -0.1, 0.5, 0.23, 0, 0, TAU); g.fill(); g.strokeStyle = '#e0b880'; g.lineWidth = 0.03; for (const y of [-0.26, -0.12, 0.03]) { g.beginPath(); g.moveTo(-0.48, y * 0.8); g.quadraticCurveTo(0, y * 1.3, 0.5, y * 0.7); g.stroke(); }
    for (const [x, y, r, k] of [[0.86, -0.36, 0.3, s.lo], [0.86, 0.36, 0.3, s.lo], [1, 0, 0.36, s.lo], [0.7, -0.12, 0.32, s.lo], [0.78, -0.4, 0.2, s.mid], [0.94, -0.06, 0.26, s.mid], [0.78, 0.3, 0.2, s.mid], [0.9, -0.18, 0.12, s.hi], [0.72, -0.46, 0.09, v.hi]]) { g.fillStyle = k; disc(g, x, y, r); g.fill(); }
    set(-0.05, 0, 0.2, 0, 1); set(0.82, 0.1, 0.14, 1, 1); set(0.98, -0.28, 0.11, 2, 1);
  },
  mat(g, c, set) {
    const [s, v] = c.roofs; const edge = (o) => { g.beginPath(); for (let i = 0; i <= 24; i++) { const x = -1.1 + i * 0.093; g.lineTo(x, -0.56 + 0.14 * Math.sin(i * 0.7 + 1) + o); } for (let i = 24; i >= 0; i--) { const x = -1.1 + i * 0.093; g.lineTo(x, 0.52 + 0.14 * Math.sin(i * 0.7) - o); } g.closePath(); };
    g.fillStyle = s.deep; edge(-0.03); g.fill(); g.fillStyle = s.mid; edge(0.02); g.fill(); g.save(); g.clip(); g.lineWidth = 0.1; for (let i = 0; i < 4; i++) { g.strokeStyle = i % 2 ? v.mid : s.hi; g.globalAlpha = 0.55; g.beginPath(); for (let q = 0; q <= 24; q++) g.lineTo(-1.1 + q * 0.093, -0.4 + i * 0.27 + 0.14 * Math.sin(q * 0.7 + 0.7)); g.stroke(); } g.restore(); g.globalAlpha = 1;
    for (let i = 0; i < 13; i++) { const x = -0.92 + (i % 7) * 0.3 + (i > 6 ? 0.15 : 0); set(x, (i > 6 ? 0.24 : -0.2) + 0.1 * Math.sin(x * 7), 0.125 + (i % 3) * 0.02, i, i % 2, i); }
    g.strokeStyle = '#d98a4a'; g.lineWidth = 0.025; edge(0.05); g.stroke(); g.fillStyle = METAL.lo; g.fillRect(-1.26, -0.2, 0.14, 0.4);
  },
  flasks(g, c, set) {
    stern(g, c, -1.22, 0.36); g.fillStyle = METAL.mid; g.fillRect(-1.05, -0.05, 2.15, 0.1);
    const hues = [c.roofs[0], c.roofs[1], c.roofs[0], c.roofs[1]];
    hues.forEach((s, i) => { const x = -0.76 + i * 0.5; g.fillStyle = '#e9f5f7'; box(g, x - 0.21, -0.6, 0.42, 1.2, 0.2); g.fill(); g.fillStyle = s.lo; box(g, x - 0.17, -0.5 + i * 0.04, 0.34, 1.05 - i * 0.04, 0.16); g.fill(); g.fillStyle = s.mid; box(g, x - 0.17, -0.5 + i * 0.04, 0.24, 1.02 - i * 0.04, 0.12); g.fill(); g.fillStyle = s.hi; for (let k = 0; k < 6; k++) { disc(g, x - 0.06 + ((k * 0.37) % 0.18), -0.34 + k * 0.14, 0.025 + (k % 3) * 0.012); g.fill(); } g.fillStyle = '#ffffffc0'; box(g, x - 0.15, -0.48, 0.05, 0.9, 0.025); g.fill(); g.fillStyle = METAL.lo; g.fillRect(x - 0.15, -0.68, 0.3, 0.1); g.fillRect(x - 0.15, 0.58, 0.3, 0.1); });
    set(1.06, 0, 0.25, 0, 0);
  },
  whorl(g, c, set) {
    stern(g, c, -1.2, 0.2); const [s, v] = c.roofs;
    g.fillStyle = v.mid; g.beginPath(); g.moveTo(0.1, -0.62); g.quadraticCurveTo(1.15, -0.62, 1.32, 0.16); g.quadraticCurveTo(0.8, 0.02, 0.3, 0.5); g.fill(); g.fillStyle = v.deep; g.beginPath(); g.ellipse(1.0, -0.1, 0.12, 0.3, -0.7, 0, TAU); g.fill();
    for (let i = 46; i > 0; i--) { const a = -i * 0.27 - 0.9; const r = 0.0165 * i; const w = 0.1 + r * 0.42; g.fillStyle = i % 5 < 2 ? s.lo : i % 5 < 4 ? s.mid : s.hi; disc(g, -0.16 + Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72, w); g.fill(); }
    g.strokeStyle = '#ffe2a0'; g.lineWidth = 0.03; g.beginPath(); for (let i = 2; i < 48; i++) { const a = -i * 0.27 - 0.9; const r = 0.0165 * i; g.lineTo(-0.16 + Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.02); } g.stroke();
    set(0.56, -0.28, 0.14, 0, 1); set(0.62, 0.02, 0.11, 0, 0);
  },
  horns(g, c, set) {
    stern(g, c, -1.2, 0.3); const [s, v] = c.roofs;
    for (const q of [-1, 1]) { g.fillStyle = q < 0 ? s.mid : s.lo; g.beginPath(); g.moveTo(-0.95, q * 0.1); g.bezierCurveTo(-0.8, q * 1.15, 0.6, q * 1.05, 1.28, q * 0.34); g.bezierCurveTo(0.6, q * 0.66, -0.1, q * 0.7, -0.24, q * 0.1); g.closePath(); g.fill(); g.strokeStyle = s.hi; g.lineWidth = 0.028; for (let i = 0; i < 7; i++) { const x = -0.7 + i * 0.24; g.beginPath(); g.moveTo(x, q * (0.5 + 0.28 * Math.sin((i + 1) * 0.42))); g.lineTo(x + 0.08, q * (0.32 + 0.3 * Math.sin((i + 1) * 0.42))); g.stroke(); } }
    g.fillStyle = v.lo; spindle(g, -0.95, 0.85, 0.3, 0.45); g.fill(); g.fillStyle = v.mid; g.beginPath(); g.ellipse(-0.08, -0.07, 0.7, 0.17, 0, 0, TAU); g.fill(); garden(g, -0.1, 0, 0.3, 0.13); set(0.42, 0, 0.17, 0, 0); set(-0.62, 0, 0.14, 0, 0);
  },
};

/** Light from the upper left, shade below: laid over whatever is already drawn. */
function round(g, w, h) {
  g.save();
  g.globalCompositeOperation = 'source-atop';
  const s = g.createLinearGradient(-w * 0.35, -h * 0.5, w * 0.35, h * 0.5);
  s.addColorStop(0, '#fffbe838'); s.addColorStop(0.42, '#ffffff00'); s.addColorStop(1, '#0a0c2696');
  g.fillStyle = s; g.fillRect(-w / 2, -h / 2, w, h);
  g.restore();
}
const pictures = new Map();
/** A picture made once: `draw` works in units of `px` pixels, on a canvas `w` by `h` units with its origin in the middle. */
function picture(key, px, w, h, draw) {
  let c = pictures.get(key + px);
  if (c) return c;
  if (pictures.size > 260) pictures.clear();
  c = document.createElement('canvas');
  c.width = Math.ceil(px * w); c.height = Math.ceil(px * h);
  const g = c.getContext('2d');
  g.translate(c.width / 2, c.height / 2);
  g.scale(px, px);
  draw(g);
  pictures.set(key + px, c);
  return c;
}
const step = (px) => Math.max(4, 2 ** (Math.round(Math.log2(Math.max(4, px)) * 4) / 4));
const setter = (g, clade, c) => (x, y, r, a = 0, i = 0, k = i * 3 + 1) => { g.fillStyle = '#0a081a66'; disc(g, x + r * 0.14, y + r * 0.16, r); g.fill(); roof(g, clade, c.roofs[i % 2], x, y, r, a, k, 4); };

export const ARK = { w: 3, h: 2.2 };
/** An ark `px` pixels to the unit. `lit` adds the lamps. */
export function arkPicture(clade, nation, px, lit) {
  px = step(px);
  return picture(`ark ${clade} ${nation} ${lit} `, px, ARK.w, ARK.h, (g) => {
    const c = colours(clade, nation, 5);
    ARKS[look(clade).ark](g, c, setter(g, clade, c));
    round(g, ARK.w, ARK.h);
    if (!lit) return;
    g.globalCompositeOperation = 'source-atop';
    for (const [y, n, o] of [[-0.31, 9, 0], [0.02, 13, 0.05], [0.33, 9, 0.02]]) ports(g, y === 0.02 ? '#ffffff' : c.lamp, -0.82 + o, 0.86, y, n, 0.019);
  });
}
/** Stations: a hub, and arms with this people's houses on them. It grows from one house to a town with `size`. */
export function stationPicture(clade, nation, px, size, flag) {
  px = step(px);
  const m = [2, 3, 4, 6, 8][size];
  return picture(`station ${clade} ${nation} ${size} `, px, 3, 3, (g) => {
    const c = colours(clade, nation, 5);
    const set = setter(g, clade, c);
    const spin = (nation * 0.7) % 1;
    g.save(); g.rotate(-0.35);
    for (const s of [-1, 1]) {
      g.fillStyle = METAL.mid; g.fillRect(-0.03, s > 0 ? 0.2 : -1.35, 0.06, 1.15);
      for (const x of [-0.34, 0.06]) { g.fillStyle = '#1b3f66'; g.fillRect(x, s > 0 ? 0.82 : -1.4, 0.28, 0.58); g.strokeStyle = '#7fc0ee'; g.lineWidth = 0.02; g.beginPath(); for (let k = 0; k < 5; k++) { g.moveTo(x, (s > 0 ? 0.88 : -1.34) + k * 0.115); g.lineTo(x + 0.28, (s > 0 ? 0.88 : -1.34) + k * 0.115); } g.stroke(); }
    }
    g.restore();
    if (size >= 3) { g.strokeStyle = METAL.lo; g.lineWidth = 0.14; disc(g, 0, 0, 0.78); g.stroke(); g.strokeStyle = METAL.hi; g.lineWidth = 0.09; g.stroke(); g.strokeStyle = flag; g.lineWidth = 0.03; g.stroke(); }
    for (let i = 0; i < m; i++) { const a = spin + (i * TAU) / m; const r = size < 2 ? 0.56 : 0.78; g.strokeStyle = METAL.lo; g.lineWidth = 0.1; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.stroke(); g.strokeStyle = METAL.hi; g.lineWidth = 0.04; g.stroke(); }
    for (let i = 0; i < m; i++) { const a = spin + (i * TAU) / m; const r = size < 2 ? 0.56 : 0.78; if (i % 4 === 2) garden(g, Math.cos(a) * r, Math.sin(a) * r, 0.2, 0.2); else set(Math.cos(a) * r, Math.sin(a) * r, m > 6 ? 0.23 : 0.27, a, i % 2, i); }
    g.fillStyle = flag; disc(g, 0, 0, 0.35); g.fill(); set(0, 0, 0.3, 0, 1);
    round(g, 3, 3);
    g.fillStyle = c.lamp; for (let i = 0; i < m * 2; i++) { const a = spin + ((i + 0.5) * TAU) / (m * 2); disc(g, Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.03); g.fill(); }
  });
}
/** Rockets, nose to the right. There are four makes of them, in a kind's colours, with the nation's on the fins. */
export function rocketPicture(clade, nation, px, flag) {
  px = step(px);
  return picture(`rocket ${clade} ${nation} `, px, 2.8, 1.8, (g) => {
    const c = colours(clade, nation, 5);
    const [s, v] = c.roofs;
    const make = (clade + nation) % 4;
    const body = (h, d) => { g.fillStyle = v.deep; d(h * 1.12); g.fill(); g.fillStyle = '#f4f1e8'; d(h); g.fill(); };
    if (make === 0) { g.fillStyle = flag; poly(g, [-0.35, 0, -1.02, -0.6, -0.85, 0, -1.02, 0.6]); g.fill(); body(0.27, (h) => spindle(g, -0.95, 1.2, h, 0.4)); g.fillStyle = s.mid; g.save(); spindle(g, -0.95, 1.2, 0.27, 0.4); g.clip(); g.fillRect(0.55, -0.3, 0.7, 0.6); g.fillRect(-0.45, -0.3, 0.14, 0.6); g.restore(); }
    else if (make === 1) { for (const y of [-0.33, 0.33]) { g.fillStyle = s.lo; spindle(g, -0.95, 0.4, 0.15, 0.6); g.save(); g.translate(0, y); spindle(g, -0.95, 0.4, 0.15, 0.6); g.fill(); g.fillStyle = flag; g.fillRect(-0.62, -0.12, 0.12, 0.24); g.restore(); } body(0.2, (h) => spindle(g, -0.95, 1.25, h, 0.35)); g.fillStyle = s.mid; poly(g, [0.75, -0.14, 1.24, 0, 0.75, 0.14]); g.fill(); }
    else if (make === 2) { g.fillStyle = flag; g.beginPath(); g.moveTo(0.35, 0); g.quadraticCurveTo(-0.5, -0.24, -0.95, -0.78); g.lineTo(-0.8, 0); g.lineTo(-0.95, 0.78); g.quadraticCurveTo(-0.5, 0.24, 0.35, 0); g.fill(); body(0.22, (h) => spindle(g, -0.9, 1.15, h, 0.5)); g.fillStyle = s.deep; g.beginPath(); g.ellipse(0.62, -0.03, 0.2, 0.1, 0, 0, TAU); g.fill(); }
    else { body(0.34, (h) => { g.beginPath(); g.moveTo(-0.9, -h * 1.3); g.quadraticCurveTo(0.1, -h * 1.15, 0.95, 0); g.quadraticCurveTo(0.1, h * 1.15, -0.9, h * 1.3); g.quadraticCurveTo(-0.72, 0, -0.9, -h * 1.3); g.closePath(); }); g.fillStyle = flag; g.fillRect(-0.7, -0.4, 0.13, 0.8); g.fillStyle = s.mid; g.fillRect(-0.45, -0.36, 0.1, 0.72); }
    roof(g, clade, s, 0.12, 0, 0.19, 0, 1, 4);
    round(g, 2.8, 1.8);
  });
}

/** For test/looks.html: every kind side by side. */
export function gallery(sheet, g, cell, flags, part) {
  const show = (c, x, y, w) => g.drawImage(c, x - w / 2, y - (w * c.height) / c.width / 2, w, (w * c.height) / c.width);
  const kinds = Object.keys(ARKS).length;
  if (part === 'arks') sheet(8, Math.ceil(kinds / 8), (x, y) => { g.fillStyle = '#0b0f1c'; g.fillRect(-cell / 2, -cell / 2, cell, cell); show(arkPicture(y * 8 + x + 1, x % 4, cell * 0.6, true), 0, 0, cell * 0.98); });
  if (part === 'stations') sheet(12, 4, (x, y) => { g.fillStyle = '#0b0f1c'; g.fillRect(-cell / 2, -cell / 2, cell, cell); const k = (y % 2) * 12 + x + 1; if (y < 2) show(stationPicture(k, x, cell * 0.6, (x % 4) + 1, flags[x]), 0, 0, cell * 0.95); else show(rocketPicture(k, x, cell * 0.6, flags[x]), 0, 0, cell * 0.7); });
}
