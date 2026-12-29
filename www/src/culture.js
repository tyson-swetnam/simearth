// What each kind of people builds with, seen from straight above. Towns (cities.js), stations, rockets and arks
// (hulls.js) are all made from the same roofs, colours and lamps, so that a people is known by its look anywhere.

export const TAU = Math.PI * 2;
/** Where the light comes from: the upper left. */
const LIGHT = -Math.PI * 0.75;

const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const cache = new Map();
/** `a` with a share `t` of `b` in it. */
export function mix(a, b, t) {
  const key = a + b + ((t * 64) | 0);
  let c = cache.get(key);
  if (!c) {
    const [p, q] = [rgb(a), rgb(b)];
    c = `#${p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
    cache.set(key, c);
  }
  return c;
}
/** The same numbers every time for the same seed. */
export function dice(seed) {
  let s = (seed * 2654435761 + 12345) >>> 0;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
export const disc = (g, x, y, r) => { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU); };
export const poly = (g, p) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); };

/** By clade. `tints` are roofs, one or two to a nation; `plans` are the town plans they like, one to a nation. */
const LOOKS = {
  1: { roof: 'tube', tints: ['#e07a5a', '#f0a07c', '#c75b6e', '#e6b35c'], ground: '#4f7f80', street: '#9fc9bd', lamp: '#8ff5d6', plans: ['clump', 'arms', 'rings', 'crescent'], ark: 'reef' },
  2: { roof: 'bell', tints: ['#b98ad8', '#e59ac0', '#7fb3e6', '#8fd8cf'], ground: '#3d5b7d', street: '#8fb0d8', lamp: '#d9b3ff', plans: ['arms', 'clump', 'web', 'rings'], ark: 'bell' },
  3: { roof: 'plate', tints: ['#d9572f', '#b8433f', '#e08a34', '#8f4a5c'], ground: '#6d6a5c', street: '#c9bd98', lamp: '#ffb45c', plans: ['crescent', 'fan', 'rings', 'star'], ark: 'plates' },
  4: { roof: 'fin', tints: ['#5fa7c9', '#8fc4cf', '#4378ab', '#d9c46a'], ground: '#2f5f73', street: '#8fc0c4', lamp: '#8fe3ff', plans: ['school', 'crescent', 'arms', 'fan'], ark: 'fish' },
  5: { roof: 'pod', tints: ['#c45f92', '#8a5bb0', '#e58a78', '#5d78c4'], ground: '#4a3f63', street: '#b69ad0', lamp: '#ff9ee0', plans: ['arms', 'coil', 'web', 'rings'], ark: 'arms' },
  6: { roof: 'mound', tints: ['#c98a45', '#a8623a', '#d9ab5c', '#8a5a4a'], ground: '#b08a56', street: '#e6cf9a', lamp: '#ffb347', plans: ['tree', 'web', 'clump', 'star'], ark: 'swarm' },
  7: { roof: 'pad', tints: ['#6fa552', '#9ab84f', '#4f8f6a', '#c2a24a'], ground: '#3f7a86', street: '#a8906a', lamp: '#ffd98a', plans: ['clump', 'web', 'crescent', 'school'], ark: 'pond' },
  8: { roof: 'cap', tints: ['#e0c49a', '#c9644a', '#a98bb8', '#e6a54f'], ground: '#5c5a44', street: '#d9d2ae', lamp: '#b8ffa0', plans: ['rings', 'clump', 'tree', 'arms'], ark: 'caps' },
  9: { roof: 'step', tints: ['#dca75a', '#c9743f', '#e6cf96', '#a8874a'], ground: '#cbb078', street: '#8a6a45', lamp: '#ffc25c', plans: ['diamond', 'grid', 'star', 'fan'], ark: 'steps' },
  10: { roof: 'nest', tints: ['#5b8fd0', '#e6a83f', '#d95f4a', '#5fb8a0'], ground: '#b9b49a', street: '#f0ead2', lamp: '#fff0b0', plans: ['fan', 'arms', 'star', 'rings'], ark: 'wing' },
  11: { roof: 'lodge', tints: ['#a8553a', '#6d7f96', '#c98d4a', '#5f7f5a', '#8f4f66'], ground: '#a89a7c', street: '#e2d6b6', lamp: '#ffc56b', plans: ['rings', 'grid', 'crescent', 'web', 'star'], ark: 'wheel' },
  12: { roof: 'comb', tints: ['#e6b03a', '#c9852f', '#f0cf6a', '#a86a3a'], ground: '#8a6a3a', street: '#f3dfa0', lamp: '#ffd84f', plans: ['hex', 'star', 'fan', 'rings'], ark: 'comb' },
  13: { roof: 'chip', tints: ['#7f98a8', '#4f8a88', '#b87a4a', '#6a6f96'], ground: '#3c4a4f', street: '#d99a4f', lamp: '#6ff0ff', plans: ['grid', 'diamond', 'web', 'hex'], ark: 'truss' },
  14: { roof: 'bowl', tints: ['#5f8fc0', '#9fc4d6', '#3f6a9a', '#7f7fc0'], ground: '#254763', street: '#7fa9c4', lamp: '#9fd4ff', plans: ['crescent', 'rings', 'coil', 'school'], ark: 'whale' },
  15: { roof: 'scute', tints: ['#8a9a4a', '#5f8a6a', '#b88a4a', '#c9a86a'], ground: '#dcc796', street: '#f3e8c6', lamp: '#ffcf80', plans: ['crescent', 'clump', 'fan', 'rings'], ark: 'shell' },
  16: { roof: 'igloo', tints: ['#dcebf2', '#a9cbe0', '#f3e6c4', '#b9b4d8'], ground: '#8fb0c6', street: '#f7fbff', lamp: '#ffb870', plans: ['clump', 'coil', 'rings', 'hex'], ark: 'ice' },
  17: { roof: 'raft', tints: ['#c9b05a', '#8fa04a', '#d98f4a', '#7f9f8f'], ground: '#4a8a94', street: '#e0cf8f', lamp: '#fff3a0', plans: ['web', 'hex', 'school', 'arms'], ark: 'strider' },
  18: { roof: 'deck', tints: ['#c9824a', '#e0a25f', '#a85f4a', '#b89a5a'], ground: '#3f6f42', street: '#d9b988', lamp: '#ffd07a', plans: ['tree', 'web', 'arms', 'clump'], ark: 'bough' },
  19: { roof: 'burrow', tints: ['#b87a5f', '#8a7f6a', '#d9a07a', '#6f8a8a'], ground: '#8f7a5f', street: '#5f9aa0', lamp: '#ffbf8a', plans: ['tree', 'school', 'crescent', 'clump'], ark: 'drum' },
  20: { roof: 'crown', tints: ['#4f8f45', '#8aa83f', '#d98a3a', '#3f7f6a'], ground: '#5f5238', street: '#c9a870', lamp: '#ffe07a', plans: ['rings', 'tree', 'web', 'clump'], ark: 'seed' },
  21: { roof: 'cell', tints: ['#5fae5a', '#9fcf5a', '#3f9a8a', '#c9d86a'], ground: '#2f6a55', street: '#a9e08a', lamp: '#c8ff8a', plans: ['cells', 'arms', 'hex', 'coil'], ark: 'mat' },
  22: { roof: 'vat', tints: ['#5fd0c0', '#f07aa0', '#f0c04f', '#8a8af0'], ground: '#d6dcdc', street: '#8f9aa8', lamp: '#a0fff0', plans: ['grid', 'hex', 'web', 'rings'], ark: 'flasks' },
  23: { roof: 'whorl', tints: ['#a86fc9', '#d98fc0', '#6f6fc0', '#c9b0e0'], ground: '#46386a', street: '#c8a8e6', lamp: '#d08fff', plans: ['coil', 'crescent', 'arms', 'clump'], ark: 'whorl' },
  24: { roof: 'horn', tints: ['#9a5f80', '#c98f9a', '#7a4f8a', '#d9b89a'], ground: '#8a7396', street: '#e0c8dc', lamp: '#e08fff', plans: ['coil', 'star', 'rings', 'crescent'], ark: 'horns' },
};
/**
 * How each kind builds a ring (rings.js): the way its stations come together, what they are tied with, how the
 * outside is finished, and whether the inside is mostly water.
 */
const RINGS = {
  1: ['settle', 'coral', 'ribs', 1], 2: ['drift', 'thread', 'scallop', 1], 3: ['march', 'plate', 'plates', 0], 4: ['shoal', 'spine', 'scales', 1],
  5: ['reach', 'arm', 'spots', 1], 6: ['swarm', 'chain', 'grain', 0], 7: ['leap', 'stalk', 'pads', 1], 8: ['grow', 'root', 'gills', 0],
  9: ['march', 'plate', 'steps', 0], 10: ['flock', 'spine', 'feathers', 0], 11: ['pairs', 'rail', 'planks', 0], 12: ['web', 'thread', 'hex', 0],
  13: ['march', 'rail', 'panels', 0], 14: ['shoal', 'arm', 'waves', 1], 15: ['settle', 'plate', 'scutes', 1], 16: ['freeze', 'ice', 'facets', 0],
  17: ['leap', 'stalk', 'hoops', 1], 18: ['grow', 'root', 'planks', 0], 19: ['settle', 'coral', 'scales', 1], 20: ['grow', 'root', 'leaves', 0],
  21: ['drift', 'thread', 'leaves', 1], 22: ['pairs', 'tube', 'tubes', 0], 23: ['coil', 'arm', 'spiral', 1], 24: ['uncoil', 'spine', 'spiral', 0],
};
export const ringStyle = (clade) => { const [gather, tie, hull, wet] = RINGS[clade] ?? RINGS[11]; return { gather, tie, hull, wet: !!wet }; };
const PLAIN = LOOKS[11];
export const look = (clade) => LOOKS[clade] ?? PLAIN;
export const KINDS = Object.keys(LOOKS).map(Number);

/** How the ages change a roof: mud and hide, tile, soot, concrete and glass, whatever comes after, and off the ground. */
const AGES = [['#8a6a48', 0.42], ['#d9b98a', 0.08], ['#5a4a4a', 0.3], ['#dfe4e2', 0.42], ['#f4ffff', 0.36], ['#ffffff', 0.1]];
/** Colours for one nation of a kind in one age. */
export function colours(clade, nation, band) {
  const l = look(clade);
  const [wash, share] = AGES[band];
  const one = (c) => {
    const mid = mix(c, wash, share);
    return { hi: mix(mid, '#fff8e6', 0.45), mid, lo: mix(mid, '#1d1a2c', 0.4), deep: mix(mid, '#120e18', 0.74) };
  };
  const n = l.tints.length;
  const [a, b] = [nation % n, (nation + 1 + (Math.floor(nation / n) % (n - 1))) % n];
  return { roofs: [one(l.tints[a]), one(l.tints[b])], ground: mix(l.ground, wash, share * 0.5), street: mix(l.street, wash, share * 0.6), lamp: l.lamp, trim: band >= 4 ? l.lamp : mix(l.tints[b], '#fff8e6', 0.3) };
}

/**
 * Roofs, one shape to a kind, about one unit in radius. `c` has the four shades, `face(a)` gives the shade of a slope
 * that looks toward `a`, and `band` is the age.
 */
const ROOFS = {
  tube(g, c) {
    g.fillStyle = c.lo; disc(g, 0, 0, 0.95); g.fill();
    g.fillStyle = c.mid; disc(g, -0.06, -0.06, 0.86); g.fill();
    g.strokeStyle = c.hi; g.lineWidth = 0.16; g.beginPath(); g.arc(0, 0, 0.72, 2.6, 5.2); g.stroke();
    g.fillStyle = c.deep; disc(g, 0.03, 0.03, 0.46); g.fill();
  },
  bell(g, c) {
    const lobes = (r) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i * TAU) / 10; g.arc(Math.cos(a) * r * 0.76, Math.sin(a) * r * 0.76, r * 0.27, a - 1.3, a + 1.3); } g.closePath(); };
    g.fillStyle = c.lo; lobes(1); g.fill();
    g.fillStyle = c.mid; disc(g, -0.03, -0.03, 0.78); g.fill();
    g.strokeStyle = c.hi; g.lineWidth = 0.07; g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i * TAU) / 10; g.moveTo(Math.cos(a) * 0.3, Math.sin(a) * 0.3); g.lineTo(Math.cos(a) * 0.84, Math.sin(a) * 0.84); } g.stroke();
    g.fillStyle = c.hi; disc(g, -0.06, -0.06, 0.26); g.fill();
  },
  plate(g, c) {
    for (let j = 0; j < 4; j++) {
      const r = 0.92 - j * 0.15;
      const x = 0.5 - j * 0.36;
      g.fillStyle = c.deep; g.beginPath(); g.ellipse(x + 0.05, 0, r * 0.72, r, 0, -1.6, 1.6); g.closePath(); g.fill();
      g.fillStyle = j % 2 ? c.mid : c.face(0); g.beginPath(); g.ellipse(x - 0.03, 0, r * 0.66, r * 0.92, 0, -1.6, 1.6); g.closePath(); g.fill();
    }
    g.fillStyle = c.hi; disc(g, -0.62, 0, 0.22); g.fill();
  },
  fin(g, c) {
    const half = (s) => { g.fillStyle = c.face((s * Math.PI) / 2); g.beginPath(); g.moveTo(1.05, 0); g.quadraticCurveTo(0.3, s * 0.82, -0.45, s * 0.42); g.lineTo(-1.02, s * 0.6); g.lineTo(-0.78, 0); g.closePath(); g.fill(); };
    half(-1); half(1);
    g.strokeStyle = c.deep; g.lineWidth = 0.1; g.beginPath(); g.moveTo(-0.7, 0); g.lineTo(0.7, 0); g.stroke();
  },
  pod(g, c, k) {
    g.fillStyle = c.lo; disc(g, 0, 0, 0.94); g.fill();
    g.fillStyle = c.mid; disc(g, -0.07, -0.07, 0.82); g.fill();
    g.strokeStyle = c.hi; g.lineWidth = 0.13; g.lineCap = 'round'; g.beginPath();
    for (let i = 0; i < 22; i++) { const a = i * 0.42 + k; const r = 0.08 + i * 0.028; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    g.stroke();
    g.fillStyle = c.deep; for (let i = 0; i < 5; i++) { const a = i * 0.5 + 0.2; disc(g, Math.cos(a) * 0.74, Math.sin(a) * 0.74, 0.07); g.fill(); }
  },
  mound(g, c, k) {
    g.fillStyle = c.lo; g.beginPath(); for (let i = 0; i < 12; i++) { const a = (i * TAU) / 12; const r = 0.88 + 0.1 * Math.sin(i * 2.4 + k); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill();
    g.fillStyle = c.mid; disc(g, -0.09, -0.09, 0.7); g.fill();
    g.fillStyle = c.hi; disc(g, -0.16, -0.16, 0.42); g.fill();
    g.fillStyle = c.deep; for (const [x, y, r] of [[-0.06, -0.06, 0.2], [0.5, 0.2, 0.11], [-0.2, 0.56, 0.11], [0.3, -0.55, 0.1]]) { disc(g, x, y, r); g.fill(); }
  },
  pad(g, c) {
    g.fillStyle = c.lo; g.beginPath(); g.moveTo(0, 0); g.arc(0.04, 0.05, 0.98, 0.32, TAU - 0.32); g.closePath(); g.fill();
    g.fillStyle = c.mid; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 0.92, 0.32, TAU - 0.32); g.closePath(); g.fill();
    g.strokeStyle = c.hi; g.lineWidth = 0.06; g.beginPath(); for (let i = 1; i < 9; i++) { const a = 0.32 + (i * (TAU - 0.64)) / 9; g.moveTo(0, 0); g.lineTo(Math.cos(a) * 0.82, Math.sin(a) * 0.82); } g.stroke();
    g.fillStyle = c.hi; disc(g, -0.2, 0, 0.3); g.fill(); g.fillStyle = c.deep; disc(g, -0.17, 0.03, 0.13); g.fill();
  },
  cap(g, c, k) {
    g.fillStyle = c.deep; disc(g, 0.05, 0.06, 0.96); g.fill();
    g.fillStyle = c.lo; disc(g, 0, 0, 0.92); g.fill();
    g.fillStyle = c.mid; disc(g, -0.07, -0.07, 0.78); g.fill();
    g.fillStyle = c.hi; for (let i = 0; i < 7; i++) { const a = i * 2.4 + k; const r = 0.16 + (i % 4) * 0.15; disc(g, Math.cos(a) * r - 0.05, Math.sin(a) * r - 0.05, 0.09 + (i % 3) * 0.035); g.fill(); }
  },
  step(g, c, k, band) {
    for (const [r, i] of band === 0 ? [[0.86, 0], [0.46, 1]] : [[0.92, 0], [0.66, 1], [0.4, 0]]) {
      for (let s = 0; s < 4; s++) { const a = (s * Math.PI) / 2; g.fillStyle = c.face(a); poly(g, [0, 0, r * (Math.cos(a) - Math.sin(a)), r * (Math.sin(a) + Math.cos(a)), r * (Math.cos(a) + Math.sin(a)), r * (Math.sin(a) - Math.cos(a))]); g.fill(); }
      g.fillStyle = i ? c.hi : c.mid; g.fillRect(-r * 0.8, -r * 0.8, r * 1.6, r * 1.6);
    }
    g.fillStyle = c.deep; g.fillRect(-0.14, -0.14, 0.28, 0.28);
  },
  nest(g, c) {
    for (let i = 0; i < 9; i++) {
      const a = (i * TAU) / 9;
      const tip = [Math.cos(a) * 1.05, Math.sin(a) * 1.05];
      for (const s of [-1, 1]) { g.fillStyle = c.face(a + s * 1.5); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(Math.cos(a + s * 0.42) * 0.8, Math.sin(a + s * 0.42) * 0.8, ...tip); g.closePath(); g.fill(); }
    }
    g.fillStyle = c.deep; disc(g, 0, 0, 0.38); g.fill(); g.fillStyle = c.hi; disc(g, -0.04, -0.04, 0.24); g.fill();
  },
  lodge(g, c, k, band) {
    const [w, h] = band < 3 ? [1, 0.6] : [0.92, 0.74];
    const r = band < 3 ? w - h * 0.85 : 0.4;
    g.fillStyle = c.face(-Math.PI / 2); poly(g, [-w, -h, w, -h, r, 0, -r, 0]); g.fill();
    g.fillStyle = c.face(Math.PI / 2); poly(g, [-w, h, w, h, r, 0, -r, 0]); g.fill();
    g.fillStyle = c.face(0); poly(g, [w, -h, w, h, r, 0]); g.fill();
    g.fillStyle = c.face(Math.PI); poly(g, [-w, -h, -w, h, -r, 0]); g.fill();
    if (band >= 3) { g.fillStyle = c.hi; g.fillRect(-w * 0.62, -h * 0.62, w * 1.24, h * 1.24); g.fillStyle = band === 4 ? '#5f9a58' : c.lo; g.fillRect(-w * 0.36, -h * 0.34, w * 0.72, h * 0.68); }
    else { g.strokeStyle = c.hi; g.lineWidth = 0.09; g.beginPath(); g.moveTo(-r, 0); g.lineTo(r, 0); g.stroke(); g.fillStyle = c.deep; g.fillRect(r * 0.3, -0.36, 0.2, 0.2); }
  },
  comb(g, c, k, band) {
    const hexa = (r) => Array.from({ length: 6 }, (_, i) => [Math.cos((i * TAU) / 6 + TAU / 12) * r, Math.sin((i * TAU) / 6 + TAU / 12) * r]);
    const [o, m] = [hexa(1.04), hexa(0.62)];
    for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; g.fillStyle = c.face((j * TAU) / 6); poly(g, [...o[i], ...o[j], ...m[j], ...m[i]]); g.fill(); }
    g.fillStyle = Math.round(k * 7) % 3 ? c.mid : band >= 3 ? '#fff0b8' : c.deep; poly(g, m.flat()); g.fill();
  },
  chip(g, c, k) {
    g.strokeStyle = c.deep; g.lineWidth = 0.1; g.beginPath(); for (const p of [-0.5, 0, 0.5]) { g.moveTo(p, -1.02); g.lineTo(p, 1.02); g.moveTo(-1.02, p); g.lineTo(1.02, p); } g.stroke();
    g.fillStyle = c.lo; g.fillRect(-0.84, -0.84, 1.68, 1.68); g.fillStyle = c.mid; g.fillRect(-0.84, -0.84, 1.56, 1.56);
    g.fillStyle = c.hi; g.fillRect(-0.5, -0.5, 0.46, 0.92); g.fillStyle = c.deep; g.fillRect(0.12, -0.5, 0.4, 0.4); g.fillStyle = Math.round(k * 5) % 2 ? '#e0a050' : c.lo; g.fillRect(0.12, 0.06, 0.4, 0.36);
  },
  bowl(g, c) {
    g.fillStyle = c.lo; disc(g, 0, 0, 0.96); g.fill();
    g.lineCap = 'butt';
    for (const [r, s] of [[0.8, c.mid], [0.6, c.hi], [0.4, c.mid]]) { g.strokeStyle = s; g.lineWidth = 0.15; g.beginPath(); g.arc(0, 0, r, 0.55, TAU - 0.55); g.stroke(); }
    g.fillStyle = c.hi; disc(g, 0, 0, 0.17); g.fill();
  },
  scute(g, c) {
    g.fillStyle = c.deep; g.beginPath(); g.ellipse(0, 0, 1, 0.86, 0, 0, TAU); g.fill();
    g.fillStyle = c.mid; g.beginPath(); g.ellipse(-0.04, -0.05, 0.9, 0.76, 0, 0, TAU); g.fill();
    g.fillStyle = c.hi; poly(g, Array.from({ length: 6 }, (_, i) => [Math.cos((i * TAU) / 6) * 0.42 - 0.04, Math.sin((i * TAU) / 6) * 0.36 - 0.05]).flat()); g.fill();
    g.strokeStyle = c.lo; g.lineWidth = 0.08; g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6; g.moveTo(Math.cos(a) * 0.42, Math.sin(a) * 0.36); g.lineTo(Math.cos(a) * 0.88, Math.sin(a) * 0.76); } g.stroke();
  },
  igloo(g, c) {
    g.fillStyle = c.lo; g.fillRect(0.5, -0.26, 0.62, 0.52); g.fillStyle = c.deep; g.fillRect(0.98, -0.18, 0.12, 0.36);
    g.fillStyle = c.lo; disc(g, 0, 0, 0.88); g.fill(); g.fillStyle = c.hi; disc(g, -0.07, -0.07, 0.76); g.fill();
    g.strokeStyle = c.mid; g.lineWidth = 0.07; for (const r of [0.28, 0.54]) { disc(g, -0.04, -0.04, r); g.stroke(); }
    g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8; const [p, q] = i % 2 ? [0.28, 0.54] : [0.54, 0.8]; g.moveTo(Math.cos(a) * p, Math.sin(a) * p); g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.stroke();
  },
  raft(g, c) {
    g.strokeStyle = c.deep; g.lineWidth = 0.1; g.beginPath(); for (let i = 0; i < 3; i++) { const a = (i * TAU) / 6 + 0.5; g.moveTo(-Math.cos(a) * 1.05, -Math.sin(a) * 1.05); g.lineTo(Math.cos(a) * 1.05, Math.sin(a) * 1.05); } g.stroke();
    g.fillStyle = c.hi; for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6 + 0.5; disc(g, Math.cos(a), Math.sin(a), 0.15); g.fill(); }
    g.fillStyle = c.lo; g.fillRect(-0.62, -0.62, 1.24, 1.24);
    for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? c.mid : c.hi; g.fillRect(-0.62, -0.62 + i * 0.25, 1.18, 0.2); }
    g.fillStyle = c.deep; disc(g, 0, 0, 0.2); g.fill();
  },
  deck(g, c, k) {
    g.fillStyle = '#23472c'; for (let i = 0; i < 4; i++) { const a = i * 1.6 + k; disc(g, Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0.5); g.fill(); }
    g.fillStyle = c.lo; disc(g, 0, 0, 0.72); g.fill();
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? c.mid : c.hi; g.beginPath(); g.moveTo(0, 0); g.arc(-0.02, -0.02, 0.66, (i * TAU) / 8, ((i + 1) * TAU) / 8); g.closePath(); g.fill(); }
    g.fillStyle = '#6fa552'; for (let i = 0; i < 3; i++) { const a = i * 2.1 + k; disc(g, Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0.27); g.fill(); }
    g.fillStyle = c.deep; disc(g, 0, 0, 0.16); g.fill();
  },
  burrow(g, c) {
    g.lineCap = 'round';
    g.fillStyle = '#6fb0b4'; disc(g, 0.1, 0, 0.5); g.fill();
    for (const [w, s, o] of [[0.56, c.lo, 0.03], [0.42, c.mid, 0], [0.15, c.hi, -0.05]]) { g.strokeStyle = s; g.lineWidth = w; g.beginPath(); g.arc(o, o, 0.68, 0.85, TAU - 0.85); g.stroke(); }
    g.fillStyle = c.deep; for (const a of [1.7, 3.14, 4.6]) { disc(g, Math.cos(a) * 0.68, Math.sin(a) * 0.68, 0.1); g.fill(); }
  },
  crown(g, c, k, band) {
    const puff = (r, s, d) => { g.fillStyle = s; for (let i = 0; i < 7; i++) { const a = (i * TAU) / 7 + k; disc(g, Math.cos(a) * 0.56 + d, Math.sin(a) * 0.56 + d, r); g.fill(); } disc(g, d, d, 0.6); g.fill(); };
    puff(0.42, c.lo, 0.04); puff(0.32, c.mid, -0.05);
    g.fillStyle = c.hi; for (let i = 0; i < 5; i++) { const a = i * 1.26 + k + 0.4; disc(g, Math.cos(a) * 0.46 - 0.14, Math.sin(a) * 0.46 - 0.14, 0.17); g.fill(); }
    g.fillStyle = band >= 2 ? '#ffe9a0' : '#8a6a3a'; disc(g, 0, 0, 0.2); g.fill();
  },
  cell(g, c, k) {
    const blob = (r) => { g.beginPath(); for (let i = 0; i <= 14; i++) { const a = (i * TAU) / 14; const q = r * (1 + 0.13 * Math.sin(a * 3 + k * 5) + 0.07 * Math.cos(a * 5 + k)); g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); };
    g.fillStyle = c.hi; blob(0.96); g.fill(); g.fillStyle = c.mid; blob(0.8); g.fill();
    g.fillStyle = c.lo; disc(g, 0.2, 0.16, 0.34); g.fill(); g.fillStyle = '#fff3a0'; disc(g, 0.16, 0.12, 0.17); g.fill();
    g.fillStyle = c.lo; for (const [x, y] of [[-0.4, 0.1], [-0.2, -0.42], [0.36, -0.36]]) { disc(g, x, y, 0.1); g.fill(); }
  },
  vat(g, c) {
    g.fillStyle = '#74808a'; disc(g, 0.03, 0.03, 0.95); g.fill(); g.fillStyle = '#f7fbfb'; disc(g, 0, 0, 0.88); g.fill();
    g.fillStyle = c.mid; disc(g, 0, 0, 0.68); g.fill(); g.fillStyle = c.lo; g.beginPath(); g.arc(0, 0, 0.68, -0.6, 1.9); g.closePath(); g.fill();
    g.strokeStyle = '#ffffff'; g.lineWidth = 0.13; g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, 0.48, 3.3, 4.6); g.stroke();
    g.fillStyle = c.hi; disc(g, 0.2, 0.22, 0.12); g.fill();
  },
  whorl(g, c) {
    g.fillStyle = c.lo; disc(g, 0, 0, 0.98); g.fill();
    for (let i = 60; i > 6; i -= 3) { const a = -i * 0.21; const r = 0.014 * i; g.fillStyle = i % 2 ? c.mid : c.face(a); disc(g, Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72, r * 0.42 + 0.05); g.fill(); }
    g.strokeStyle = c.hi; g.lineWidth = 0.09; g.beginPath(); for (let i = 4; i < 46; i++) { const a = -i * 0.27; g.lineTo(Math.cos(a) * i * 0.018, Math.sin(a) * i * 0.018); } g.stroke();
  },
  horn(g, c) {
    for (const s of [-1, 1]) {
      g.fillStyle = c.face(s * 1.57); g.beginPath(); g.moveTo(-0.85, s * 0.1); g.quadraticCurveTo(-0.6, s * 1.1, 0.95, s * 0.86); g.quadraticCurveTo(-0.05, s * 0.72, -0.1, s * 0.1); g.closePath(); g.fill();
    }
    g.fillStyle = c.lo; g.fillRect(-0.5, -0.4, 0.86, 0.8); g.fillStyle = c.hi; g.fillRect(-0.42, -0.34, 0.66, 0.62); g.fillStyle = c.deep; disc(g, -0.1, 0, 0.16); g.fill();
  },
};
/** One building of a kind at (x, y), `r` in radius, turned by `a`. */
export function roof(g, clade, shades, x, y, r, a, k, band) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.scale(r, r);
  ROOFS[look(clade).roof](g, { ...shades, face: (n) => mix(shades.lo, shades.hi, (Math.cos(n + a - LIGHT) + 1) / 2) }, k, band);
  g.restore();
}
