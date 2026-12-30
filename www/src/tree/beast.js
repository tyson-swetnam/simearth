// Draws a living thing from a few words: a plan such as `quad`, traits such as `trunk` or `leg1.4`, and an ink such as
// `@clay`. Every kind in the trees gets a picture of its own this way, the real ones and those that evolve during a game.
import { mix } from '../culture.js';

const INK = { night: '#0f1a2b', deep: '#16324a', sea: '#2a6178', shoal: '#5fa39b', foam: '#d9e8df', sky: '#8fb7c4', ice: '#b9d3dc', snow: '#f3f1e6', dusk: '#e2a58a', petal: '#c7788f', plum: '#6a4270', ember: '#c8412b', flame: '#ee8a3c', glow: '#f9d27a', brass: '#dcb35c', soot: '#35343a', ash: '#77727c', smoke: '#9a939a', umber: '#6b4a38', clay: '#a5674a', ochre: '#c98d45', sand: '#d5a465', bone: '#efe0bf', moss: '#4f7350', leaf: '#5d8a45', sprout: '#a9bf5e' };
const n = (v) => Math.round(v * 10) / 10;
const E = (x, y, rx, ry, fill, more = '') => `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${fill}" ${more}/>`;
const P = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
const L = (d, ink, w = 4, more = '') => `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${n(w)}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
const T = (s, x = 0, y = 0, turn = 0, size = 1, flat = size) => `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(turn)}) scale(${n(size * 100) / 100} ${n(flat * 100) / 100})">${s}</g>`;
const many = (k, f) => Array.from({ length: k }, (_, i) => f(i, k > 1 ? i / (k - 1) : 0)).join('');
const eye = (x, y, r = 3.4) => E(x, y, r, r, '#14151a') + E(x - r * 0.3, y - r * 0.35, r * 0.34, r * 0.34, '#fff');
const GROUND = 200;

/** The words of a look, read: { plan, ink, has(word), v(word, default) }. */
function read(look) {
  const words = look.split(' ');
  const map = new Map();
  let ink = 'clay';
  for (const w of words.slice(1)) {
    if (w[0] === '@') { ink = w.slice(1); continue; }
    const [, name, num] = /^([a-z]+?)([\d.]*)$/.exec(w) ?? [0, w, ''];
    map.set(name, num ? +num : 1);
  }
  return { plan: words[0], ink, has: (w) => map.has(w), v: (w, d = 0) => map.get(w) ?? d };
}
function shades(ink) {
  const b = INK[ink] ?? INK.clay;
  return { b, lit: mix(b, '#fff6e2', 0.3), dim: mix(b, '#10131f', 0.34), deep: mix(b, '#10131f', 0.58), belly: mix(b, '#f3e8cf', 0.48), rim: mix(b, '#fff6e2', 0.55), g: 'url(#g)' };
}

// ---------- four legs ----------
function quad(k, c) {
  const { has, v } = k;
  const low = has('low');
  const stout = has('stout') || has('bear');
  const cat = has('cat');
  const dog = has('dog');
  const leg = (low ? 25 : stout ? 42 : 54) * v('leg', 1);
  const bh = stout ? (low ? 52 : 64) : low ? 40 : cat || dog ? 38 : 44;
  const bl = stout ? 104 : low ? 90 : 88;
  const neck = has('trunk') ? 0.5 : cat || has('bear') || low ? 0.45 : stout ? 0.5 : 1;
  const nk = 30 * neck * (v('neck', 1) ** 1.12);
  const total = leg + bh + nk * 0.8 + 34;
  const s = Math.min(1.12, 172 / total, has('tail') ? 1 : 1.12) * (has('big') ? 1.08 : has('small') ? 0.86 : 1);
  const y1 = GROUND - leg; // belly
  const y0 = y1 - bh; // back
  const x0 = 120 - bl / 2 - (nk > 34 ? 6 : 2);
  const x1 = x0 + bl;
  const hump = has('hump') ? 18 : has('trunk') ? 4 : 0;
  const slope = has('hyena') || has('knob') ? 10 : has('bear') ? 3 : 0;
  const rear = y0 + slope;
  const body = `M${n(x0)} ${n(rear + bh * 0.42)}C${n(x0 - 2)} ${n(rear + 4)} ${n(x0 + 12)} ${n(rear - 2)} ${n(x0 + 28)} ${n(rear - 1)}C${n(x0 + bl * 0.5)} ${n(y0 + 3)} ${n(x1 - 34)} ${n(y0 - hump)} ${n(x1 - 16)} ${n(y0 - hump * 0.8)}C${n(x1 + 6)} ${n(y0)} ${n(x1 + 9)} ${n(y0 + bh * 0.5)} ${n(x1 + 2)} ${n(y0 + bh * 0.8)}C${n(x1 - 8)} ${n(y1 + 6)} ${n(x1 - 24)} ${n(y1 + 2)} ${n(x0 + bl * 0.5)} ${n(y1 + (stout ? 4 : -2))}C${n(x0 + 20)} ${n(y1 - 3)} ${n(x0 + 2)} ${n(y1 + 6)} ${n(x0)} ${n(rear + bh * 0.42)}Z`;
  const lw = (stout ? 21 : low ? 12 : 11) * (has('leg') && v('leg') > 1.3 ? 0.85 : 1);
  const hoof = !(cat || dog || low || has('bear') || has('shag') && has('sloth'));
  const limb = (x, front, ink) => {
    const bend = front ? -3 : 6;
    return L(`M${n(x)} ${n(y1 - 8)}Q${n(x + bend)} ${n(y1 + leg * 0.45)} ${n(x)} ${n(GROUND - 5)}`, ink, lw)
      + (hoof ? P(`M${n(x - lw / 2)} ${GROUND - 7}h${n(lw)}l2 7h-${n(lw + 3)}Z`, has('trunk') ? c.dim : '#2a2527') : E(x + 3, GROUND - 3, lw * 0.75, 4.5, ink));
  };
  // Head and what grows on it.
  const steep = nk > 20 ? 0.82 : 0.35;
  const sx = x1 - 12;
  const sy = y0 + bh * 0.3 - hump * 0.3;
  const hx = sx + nk * (nk > 60 ? 0.42 : 0.62) + (nk > 20 ? 6 : 20);
  const hy = sy - nk * steep - (low ? 0 : 6);
  const hr = has('smallhead') ? 10 : has('trunk') ? 23 : stout ? 18 : cat || has('bear') ? 16.5 : low ? 13.5 : 13;
  const short = cat || has('bigeye') || has('bear');
  const snout = has('smallhead') ? 9 : short ? 9 : has('pig') || has('hippo') ? 24 : has('thinsnout') ? 30 : has('snout') || dog ? 20 : has('trunk') ? 4 : 17;
  const hw = has('hippo') ? 12 : has('pig') ? 9 : has('thinsnout') ? 4 : cat || has('bear') ? 9 : hr * 0.56;
  const white = has('panda') || has('whitehead');
  const face = white ? INK.snow : c.g;
  let o = '';
  // Tail, behind everything.
  const tx = x0 + 5;
  const ty = rear + bh * 0.25;
  if (has('bushtail')) o += P(`M${tx} ${ty}C${tx - 34} ${ty - 6} ${tx - 46} ${ty + 24} ${tx - 40} ${ty + 44}C${tx - 22} ${ty + 48} ${tx - 14} ${ty + 26} ${tx + 6} ${ty + 14}Z`, c.b) + P(`M${tx - 42} ${ty + 30}C${tx - 42} ${ty + 40} ${tx - 40} ${ty + 44} ${tx - 40} ${ty + 44}C${tx - 32} ${ty + 46} ${tx - 28} ${ty + 40} ${tx - 26} ${ty + 34}Z`, INK.snow, 'opacity=".75"');
  else if (has('flattail')) o += E(tx - 22, ty + 22, 27, 11, c.dim, `transform="rotate(-18 ${tx - 22} ${ty + 22})"`) + L(`M${tx - 40} ${ty + 24}l30 -8M${tx - 36} ${ty + 32}l30 -9`, c.deep, 1.5);
  else if (has('thintail')) o += L(`M${tx} ${ty + 10}C${tx - 22} ${ty + 34} ${tx - 40} ${ty + 24} ${tx - 58} ${ty + 34}`, mix(c.b, INK.dusk, 0.5), 4.5);
  else if (has('bobtail')) o += E(tx - 3, ty + 1, 9, 8, has('ear') ? INK.snow : c.b);
  else if (has('notail')) o += '';
  else if (has('longtail')) o += L(`M${tx + 2} ${ty + 4}C${tx - 24} ${ty + 4} ${tx - 34} ${ty + 36} ${tx - 56} ${ty + 22}`, c.b, cat ? 8 : 9) + (cat && !has('spots') ? L(`M${tx - 52} ${ty + 24}l-6 -3`, c.deep, 8) : '');
  else if (has('club')) o += L(`M${tx + 4} ${ty + 12}Q${tx - 24} ${ty + 26} ${tx - 44} ${ty + 24}`, c.dim, 13) + E(tx - 48, ty + 23, 14, 11, c.deep);
  else o += L(`M${tx} ${ty + 2}Q${tx - 13} ${ty + 12} ${tx - 9} ${ty + 34}`, c.dim, stout ? 5 : 4) + E(tx - 9, ty + 38, 4, 7, c.deep);
  // Far legs.
  if (!has('sloth')) o += limb(x0 + 27, false, c.deep) + limb(x1 - 27, true, c.deep);
  if (has('plates')) o += many(9, (i) => { const x = x0 + 6 + i * 11; const h = 15 + 17 * Math.sin((i + 1) / 10 * Math.PI); return P(`M${x - 8} ${rear + 7}L${x} ${n(rear - h)}L${x + 9} ${rear + 5}Z`, i % 2 ? INK.ember : INK.flame); });
  if (has('quill')) o += many(17, (i, f) => L(`M${n(x0 + 4 + f * (bl - 18))} ${n(y0 + 12 - 9 * Math.sin(f * Math.PI))}l${n(-14 + f * 6)} ${n(-16 - 8 * Math.sin(f * Math.PI))}`, i % 2 ? INK.bone : c.deep, 3));
  o += P(body, c.g);
  const marks = [];
  if (has('stripe')) marks.push(many(low ? 3 : 9, (i) => (low ? L(`M${x0} ${y0 + 9 + i * 9}H${x1 + 8}`, i === 1 ? INK.snow : c.deep, 4) : L(`M${n(x0 + 8 + i * 10)} ${y0 - 8}q${i % 2 ? 5 : -4} ${bh * 0.5} 1 ${bh * 0.78}`, c.deep, 4.2))));
  if (has('spots')) marks.push(many(26, (i) => E(x0 + 6 + (i * 37) % (bl - 4), y0 + 6 + ((i * 23) % (bh - 10)), 3.6, 3.1, i % 3 ? c.deep : c.dim)));
  if (has('patch')) marks.push(many(20, (i) => P(`M${x0 + (i * 29) % bl} ${y0 + ((i * 17) % bh)}l10 -4l8 7l-3 9l-12 1Z`, INK.clay)));
  if (has('scale') || has('armour')) marks.push(many(9, (i) => L(`M${n(x0 + 2 + i * 11)} ${y0 - 6}q9 ${bh * 0.42} 0 ${bh * 0.86}`, c.dim, 2.5)) + (has('scale') ? many(3, (i) => L(`M${x0} ${y0 + 10 + i * 12}q${bl / 2} -8 ${bl} 0`, c.dim, 2)) : ''));
  if (has('panda')) marks.push(E(x1 - 14, y0 + 20, 17, 40, INK.soot));
  if (has('seam')) marks.push(L(`M${x0 + 34} ${y0 - 6}q12 ${bh * 0.5} 0 ${bh}M${x1 - 36} ${y0 - 6}q-9 ${bh * 0.5} 2 ${bh}`, INK.bone, 2.4, 'stroke-dasharray="1 6"'));
  if (has('stout') === false && !has('armour') && !has('panda')) marks.push(E(x0 + bl / 2, y1 + 3, bl * 0.42, 11, c.belly, 'opacity=".55"'));
  o += `<clipPath id="b"><path d="${body}"/></clipPath><g clip-path="url(#b)">${marks.join('')}</g>`;
  if (has('armour') && !has('scale')) o += P(`M${x0 - 3} ${rear + bh * 0.7}C${x0 - 6} ${rear - 16} ${x1 - 10} ${y0 - 20} ${x1 + 3} ${y0 + bh * 0.6}Z`, c.g) + `<clipPath id="a"><path d="M${x0 - 3} ${rear + bh * 0.7}C${x0 - 6} ${rear - 16} ${x1 - 10} ${y0 - 20} ${x1 + 3} ${y0 + bh * 0.6}Z"/></clipPath><g clip-path="url(#a)">${many(9, (i) => L(`M${x0 + 4 + i * 11} ${y0 - 22}q5 40 -1 70`, c.dim, 2.6))}${L(`M${x0} ${y0 + 8}q${bl / 2} -10 ${bl} 4`, c.dim, 2)}</g>`;
  // Neck.
  const nw = Math.max(13, (stout ? 34 : low ? 27 : 23) - (nk > 60 ? 6 : 0));
  const neckLine = `M${n(sx - 4)} ${n(sy + 8)}Q${n(sx + (hx - sx) * 0.5)} ${n(sy - (sy - hy) * 0.35)} ${n(hx - 2)} ${n(hy + 3)}`;
  if (has('mane') && !cat) o += L(`M${n(sx - 12)} ${n(sy - 8)}Q${n(sx + (hx - sx) * 0.3)} ${n(hy + (sy - hy) * 0.45)} ${n(hx - 9)} ${n(hy - 9)}`, c.deep, 9);
  o += L(neckLine, c.b, nw) + (nk > 50 ? L(`M${n(sx + 2)} ${n(sy + 18)}Q${n(sx + (hx - sx) * 0.6)} ${n(sy - (sy - hy) * 0.3)} ${n(hx + 1)} ${n(hy + 8)}`, c.lit, 4, 'opacity=".35"') : '');
  if (has('patch')) o += many(6, (i, f) => E(sx + (hx - sx) * f * 0.9, sy + (hy - sy) * f * 0.85, 5, 6, INK.clay));
  if (has('stripe') && nk > 16) o += many(4, (i, f) => L(`M${n(sx - 6 + (hx - sx) * f * 0.9)} ${n(sy - 10 + (hy - sy) * f * 0.8)}l12 12`, c.deep, 3.4));
  if (cat && has('mane')) o += many(15, (i) => { const a = i / 15 * 6.283; return E(hx - 5 + Math.cos(a) * 20, hy + 2 + Math.sin(a) * 20, 11, 11, i % 2 ? INK.umber : c.dim); });
  if (has('hump') && !has('trunk') && !has('shag')) o += P(`M${x0 + 26} ${rear + 6}Q${x0 + 44} ${rear - 34} ${x0 + 62} ${y0 + 6}Z`, c.g);
  if (has('shag')) o += many(15, (i, f) => P(`M${n(x0 + f * bl - 6)} ${n(y1 - 12)}l3 ${n(23 + (i % 3) * 5)}l9 ${n(-22 - (i % 3) * 5)}Z`, i % 2 ? c.dim : c.b)) + many(12, (i, f) => L(`M${n(x0 + 10 + f * (bl - 22))} ${n(y0 + 8 - (f > 0.55 ? hump * 0.7 : 0))}q-2 14 -7 22`, i % 2 ? c.lit : c.dim, 2.2));
  // Near legs.
  if (has('sloth')) {
    const claw = (x, y, up) => many(3, (i) => L(`M${x + i * 5} ${y}q8 ${up ? -6 : 6} 4 ${up ? -16 : 14}`, INK.bone, 3));
    o += L(`M${x0 + 18} ${y1 - 12}Q${x0 + 8} ${y1 + 14} ${x0 + 22} ${GROUND - 4}`, c.b, 19) + claw(x0 + 18, GROUND - 5) + L(`M${x1 - 18} ${y1 - 16}Q${x1 + 16} ${y1} ${x1 + 12} ${GROUND - 22}`, c.b, 16) + claw(x1 + 8, GROUND - 22);
  } else o += limb(x0 + 13, false, has('panda') ? INK.soot : c.b) + limb(x1 - 13, true, has('panda') ? INK.soot : c.b);
  if (has('mole')) o += E(x1 - 2, GROUND - 7, 12, 7, INK.dusk) + many(3, (i) => L(`M${x1 + 4 + i * 4} ${GROUND - 6}l6 4`, INK.bone, 2.6));
  // Ears, far.
  const er = v('ear', 1);
  const big = has('bigear') ? v('bigear') : 0;
  if (!has('mole') && !has('armour') && !big && !has('quill')) o += P(`M${hx - 8} ${hy - 6}Q${n(hx - 10 - 3 * er)} ${n(hy - 12 - 13 * er)} ${n(hx - 4)} ${n(hy - 9 - 12 * er)}Q${n(hx + 1)} ${n(hy - 14)} ${hx + 1} ${hy - 8}Z`, c.dim);
  const hornInk = INK.bone;
  const top = hy - hr + 3;
  const horns = {
    horn: () => L(`M${hx - 3} ${top}Q${hx - 12} ${top - 24} ${hx + 3} ${top - 31}`, hornInk, 5) + L(`M${hx + 4} ${top}Q${hx - 2} ${top - 20} ${hx + 11} ${top - 25}`, mix(hornInk, INK.umber, 0.35), 4.5),
    spear: () => L(`M${hx - 3} ${top}L${hx - 26} ${top - 48}M${hx + 2} ${top}L${hx - 17} ${top - 50}`, INK.soot, 4),
    spiral: () => L(`M${hx - 3} ${top}q-14 -10 -3 -19t-2 -18t1 -14`, INK.umber, 5) + L(`M${hx + 3} ${top}q-10 -10 1 -19t1 -18`, hornInk, 4),
    ram: () => L(`M${hx + 1} ${top + 2}C${hx - 10} ${top - 22} ${hx - 38} ${top - 10} ${hx - 28} ${top + 14}C${hx - 23} ${top + 24} ${hx - 8} ${top + 18} ${hx - 11} ${top + 10}`, hornInk, 8.5) + L(`M${hx - 3} ${top - 9}l-3 7M${hx - 17} ${top - 14}l0 8M${hx - 30} ${top - 1}l8 1`, INK.umber, 1.8),
    ramdown: () => L(`M${hx - 6} ${top + 1}Q${hx - 20} ${top + 14} ${hx - 10} ${top + 26}Q${hx - 4} ${top + 30} ${hx + 1} ${top + 22}`, hornInk, 7),
    antler: () => L(`M${hx - 4} ${top}C${hx - 18} ${top - 18} ${hx - 18} ${top - 34} ${hx - 6} ${top - 47}M${hx - 14} ${top - 18}l17 -9M${hx - 16} ${top - 30}l18 -7`, hornInk, 4) + L(`M${hx - 6} ${top}C${hx - 30} ${top - 12} ${hx - 38} ${top - 28} ${hx - 34} ${top - 44}M${hx - 32} ${top - 22}l-14 -8`, mix(hornInk, INK.umber, 0.4), 3.6),
    antlerbig: () => P(`M${hx - 5} ${top}C${hx - 26} ${top - 16} ${hx - 52} ${top - 24} ${hx - 60} ${top - 52}L${hx - 48} ${top - 44}L${hx - 46} ${top - 62}L${hx - 33} ${top - 44}L${hx - 24} ${top - 60}L${hx - 19} ${top - 36}L${hx - 6} ${top - 44}Z`, hornInk) + P(`M${hx + 1} ${top}C${hx + 12} ${top - 14} ${hx + 26} ${top - 20} ${hx + 32} ${top - 44}L${hx + 22} ${top - 38}L${hx + 16} ${top - 54}L${hx + 9} ${top - 36}L${hx - 1} ${top - 44}Z`, mix(hornInk, INK.umber, 0.3)),
    palmate: () => P(`M${hx - 5} ${top}Q${hx - 26} ${top - 6} ${hx - 40} ${top - 30}L${hx - 29} ${top - 26}L${hx - 27} ${top - 41}L${hx - 17} ${top - 27}L${hx - 9} ${top - 38}L${hx - 5} ${top - 14}Z`, hornInk) + P(`M${hx} ${top}Q${hx + 14} ${top - 8} ${hx + 20} ${top - 28}L${hx + 11} ${top - 24}L${hx + 5} ${top - 36}L${hx} ${top - 14}Z`, mix(hornInk, INK.umber, 0.35)),
    knob: () => L(`M${hx - 3} ${top + 1}l-3 -12M${hx + 4} ${top + 1}l0 -12`, INK.umber, 4) + E(hx - 6, top - 12, 3.4, 3.4, INK.soot) + E(hx + 4, top - 12, 3.4, 3.4, INK.soot),
  };
  if (has('horn') && v('horn') === 1) o += horns.horn();
  for (const w of ['spear', 'spiral', 'ram', 'ramdown', 'antler', 'antlerbig', 'palmate', 'knob']) if (has(w)) o += horns[w]();
  if (has('frill')) o += P(`M${hx + 2} ${hy + 14}Q${hx - 42} ${hy + 16} ${hx - 36} ${hy - 22}Q${hx - 26} ${hy - 44} ${hx + 2} ${hy - 18}Z`, c.dim) + many(6, (i) => E(hx - 36 + i * 5.5, hy + 8 - Math.sin(i / 5 * 2.6) * 38, 4, 4, INK.bone));
  // Head.
  const drop = has('trunk') || cat || has('bear') ? 2 : 7;
  const head = E(hx, hy, hr, hr * (has('trunk') ? 1.08 : 0.92), face) + P(`M${n(hx - 2)} ${n(hy - hr * 0.72)}Q${n(hx + snout * 0.8)} ${n(hy - hr * 0.45)} ${n(hx + hr * 0.5 + snout)} ${n(hy + drop - hw * 0.4)}Q${n(hx + hr * 0.6 + snout + 4)} ${n(hy + drop + hw * 0.5)} ${n(hx + hr * 0.4 + snout)} ${n(hy + drop + hw)}Q${n(hx + snout * 0.4)} ${n(hy + hr * 0.98)} ${n(hx - 4)} ${n(hy + hr * 0.85)}Z`, face);
  o += head;
  const nx = hx + hr * 0.5 + snout;
  if (has('trunk')) {
    const curl = `M${hx + 15} ${hy + 4}C${hx + 38} ${hy + 14} ${hx + 26} ${hy + 46} ${hx + 32} ${Math.min(GROUND - 14, hy + 78)}q4 10 13 3`;
    o += L(curl, c.b, 12.5) + L(curl, c.lit, 2.5, 'opacity=".4" transform="translate(3 0)"') + many(5, (i) => L(`M${hx + 22 + i * 1.6} ${hy + 22 + i * 9}l10 1`, c.dim, 1.6));
    const tusk = has('tuskbig') ? `M${hx + 12} ${hy + 17}C${hx + 22} ${hy + 62} ${hx + 66} ${hy + 56} ${hx + 58} ${hy + 10}` : has('tuskdown') ? `M${hx + 10} ${hy + 18}Q${hx + 20} ${hy + 40} ${hx + 9} ${hy + 60}` : `M${hx + 12} ${hy + 17}Q${hx + 30} ${hy + 46} ${hx + 54} ${hy + 32}`;
    o += L(tusk, INK.bone, has('tuskbig') ? 7 : 5.5) + (v('tusk') === 4 ? L(`M${hx + 9} ${hy + 21}Q${hx + 24} ${hy + 42} ${hx + 44} ${hy + 44}`, INK.bone, 4) : '') + (has('shovel') ? P(`M${hx + 6} ${hy + 18}L${hx + 44} ${hy + 38}l-4 9L${hx + 2} ${hy + 27}Z`, INK.bone) : '');
    if (has('shag')) o += P(`M${hx - 15} ${hy - 16}Q${hx - 4} ${hy - 40} ${hx + 13} ${hy - 17}Z`, c.dim);
  } else if (has('trunkshort')) o += L(`M${nx - 4} ${hy + 6}q9 4 6 14`, c.b, 10);
  if (has('tusk') && !has('trunk')) o += L(`M${nx - 7} ${hy + drop + hw - 2}q9 3 9 -10`, INK.bone, 4);
  if (has('sabre')) o += P(`M${nx - 7} ${hy + drop + 3}l2 24l6 -23Z`, INK.snow) + P(`M${nx - 15} ${hy + drop + 5}l2 17l5 -16Z`, INK.bone);
  if (has('nose')) o += v('nose') >= 1 ? P(`M${nx - 9} ${hy + 1}Q${nx + 4} ${hy - 12} ${nx + 7} ${hy - 30}Q${nx + 12} ${hy - 8} ${nx + 4} ${hy + 5}Z`, INK.bone) + (v('nose') === 2 ? P(`M${nx - 22} ${hy - 7}Q${nx - 14} ${hy - 12} ${nx - 13} ${hy - 23}Q${nx - 8} ${hy - 9} ${nx - 11} ${hy - 3}Z`, INK.bone) : '') : '';
  if (has('horny')) o += P(`M${nx - 4} ${hy + 2}l2 -24l7 2l-2 24Z`, c.dim);
  if (v('horn') === 3) o += L(`M${hx + 2} ${hy - 12}Q${hx + 12} ${hy - 30} ${hx + 34} ${hy - 34}`, INK.bone, 6) + P(`M${nx - 6} ${hy + 1}l5 -15l5 15Z`, INK.bone);
  if (has('beak')) o += P(`M${nx - 6} ${hy + 1}Q${nx + 8} ${hy + 6} ${nx + 1} ${hy + 18}L${nx - 10} ${hy + 13}Z`, INK.umber);
  if (has('bill')) o += P(`M${hx + 7} ${hy + 1}Q${hx + 32} ${hy + 1} ${hx + 40} ${hy + 8}Q${hx + 34} ${hy + 15} ${hx + 7} ${hy + 12}Z`, INK.soot);
  if (big) o += P(`M${hx - 2} ${hy - 13}C${n(hx - 16 - 13 * big)} ${n(hy - 20 - 6 * big)} ${n(hx - 22 - 14 * big)} ${n(hy + 14 + 11 * big)} ${n(hx - 9 - 3 * big)} ${n(hy + 22 + 7 * big)}Q${hx - 1} ${hy + 14} ${hx - 2} ${hy - 13}Z`, c.dim) + P(`M${hx - 6} ${hy - 7}C${n(hx - 16 - 8 * big)} ${n(hy - 11 - 4 * big)} ${n(hx - 18 - 9 * big)} ${n(hy + 10 + 7 * big)} ${n(hx - 9 - 2 * big)} ${n(hy + 16 + 4 * big)}Z`, mix(c.b, INK.petal, 0.22));
  else if (cat || has('bear')) o += E(hx - 7, hy - hr + 2, 6, 6.5, has('panda') ? INK.soot : c.dim) + E(hx + 6, hy - hr + 1, 5.5, 6, has('panda') ? INK.soot : c.b) + (has('tuft') ? L(`M${hx - 8} ${hy - hr - 3}l-3 -9M${hx + 6} ${hy - hr - 3}l1 -9`, INK.soot, 2.5) : '');
  else if (!has('mole')) o += P(`M${hx - 6} ${hy - hr * 0.5}Q${n(hx - 14 * er)} ${n(hy - hr - 12 * er)} ${n(hx - 6 * er)} ${n(hy - hr - 13 * er)}Q${n(hx + 5)} ${n(hy - hr - 4)} ${hx + 3} ${hy - hr * 0.6}Z`, c.b) + (er > 1.2 ? P(`M${hx - 4} ${hy - hr * 0.6}Q${n(hx - 9 * er)} ${n(hy - hr - 9 * er)} ${n(hx - 5 * er)} ${n(hy - hr - 9 * er)}Q${hx + 1} ${n(hy - hr - 3)} ${hx + 1} ${hy - hr * 0.6}Z`, INK.dusk, 'opacity=".7"') : '');
  if (has('panda')) o += E(hx + 4, hy - 1, 7, 6, INK.soot);
  o += eye(hx + (cat || has('bear') ? 5 : 3), hy - 3, has('bigeye') ? 6.5 : has('trunk') ? 3 : 3.3);
  if (!has('trunk') && !has('bill') && !has('beak')) o += E(nx + 1, hy + drop - 1, has('pig') ? 5 : 3.6, has('pig') ? 6.5 : 3, has('pig') ? INK.dusk : '#1b1a1d');
  if (has('whisk')) o += L(`M${nx - 4} ${hy + drop + 4}l16 -2M${nx - 5} ${hy + drop + 7}l14 5`, INK.bone, 1.2, 'opacity=".8"');
  if (has('pouch')) o += L(`M${x0 + 30} ${y1 - 3}q16 -12 32 0`, c.deep, 2.5);
  return T(o, 120 - 120 * s - (has('trunk') ? 30 : (hx - 176) * 0.35) * s, GROUND - GROUND * s, 0, s);
}

/** Hoppers with a pocket. */
function hop(k, c) {
  const s = k.has('big') ? 1.05 : 0.92;
  let o = L('M84 158C58 172 44 196 16 196', c.dim, 13) + L('M100 172Q128 168 112 196H140', c.deep, 11);
  o += P('M78 164C70 120 104 90 128 76C146 70 156 88 150 108C146 146 132 172 104 178C90 180 80 176 78 164Z', c.g) + E(126, 138, 15, 26, c.belly, 'opacity=".6" transform="rotate(16 126 138)"');
  o += L('M140 100Q160 110 154 126M132 102Q150 118 142 130', c.dim, 6) + P('M74 160C72 134 112 130 116 156C118 176 98 188 84 182Z', c.b) + L('M96 176Q88 190 104 196H134', c.b, 10);
  o += L('M136 88Q144 66 152 56', c.b, 17) + P('M142 44Q134 14 146 12Q154 22 152 42Z', c.dim) + P('M150 44Q148 12 160 14Q166 26 160 46Z', c.b) + E(156, 54, 13, 11, c.b) + P('M158 45Q180 52 182 60Q176 68 156 64Z', c.b) + E(181, 59, 3.4, 3, '#1b1a1d') + eye(160, 51, 3.2);
  if (k.has('climb')) o = L('M190 18V206', INK.umber, 20) + T(o, 6, 8, 0, 0.9);
  return T(o, 120 - 116 * s, GROUND - GROUND * s, 0, s);
}

function ape(k, c) {
  const { has } = k;
  if (has('upright')) return human(k, c, true);
  const s = has('big') ? 1.04 : has('small') ? 0.8 : 0.92;
  const face = has('pink') ? INK.dusk : has('snout') ? c.belly : mix(c.b, INK.dusk, 0.45);
  const knuckle = has('knuckle') || has('big');
  let o = '';
  if (has('tail')) o += L(has('long') ? 'M78 158C30 170 20 110 52 96C70 90 72 110 60 112' : 'M78 160C40 180 26 150 34 120', has('stripe') ? INK.snow : c.dim, 7) + (has('stripe') ? L('M78 160C40 180 26 150 34 120', INK.soot, 7, 'stroke-dasharray="7 9"') : '');
  o += L('M96 158Q80 176 92 196H108', c.deep, 15) + L(`M138 104Q${has('arm') ? '182 90 186 30' : '172 130 158 196'}`, c.deep, knuckle ? 17 : 11);
  o += P(`M74 168C66 122 92 84 126 76C152 72 160 98 150 124C142 158 120 184 94 184C82 184 76 178 74 168Z`, c.g) + E(126, 128, 15, 28, c.belly, 'opacity=".5" transform="rotate(22 126 128)"');
  o += L('M92 166Q120 146 124 168Q124 186 116 196H134', c.b, 16) + L(`M126 98Q${has('arm') ? '150 74 150 24' : '142 146 152 194'}`, c.b, knuckle ? 18 : 11) + (has('arm') ? L('M138 22H200', INK.umber, 10) : '');
  if (has('shag')) o += many(8, (i) => L(`M${84 + i * 7} ${120 + (i % 3) * 9}q-6 14 -10 26`, i % 2 ? c.lit : c.dim, 3));
  const [hx, hy] = [146, 66];
  o += E(hx - (has('bigear') ? 20 : 17), hy - (has('bigear') ? 12 : 1), has('bigear') ? 14 : 7, has('bigear') ? 16 : 8, c.dim) + E(hx, hy, 24, 23, c.b) + E(hx + 9, hy + 5, 15, 14.5, face);
  if (has('dog') || has('snout')) o += P(`M${hx + 8} ${hy}Q${hx + 38} ${hy + 4} ${hx + 36} ${hy + 14}Q${hx + 24} ${hy + 22} ${hx + 8} ${hy + 18}Z`, face) + E(hx + 35, hy + 7, 4, 3.4, '#1b1a1d');
  else o += E(hx + 15, hy + 11, 11, 8, mix(face, '#fff6e2', 0.18)) + E(hx + 20, hy + 6, 2, 1.6, '#1b1a1d') + L(`M${hx + 9} ${hy + 14}q7 4 14 0`, '#1b1a1d', 1.8);
  o += L(`M${hx + 1} ${hy - 6}q9 -5 19 -1`, c.deep, 4) + eye(hx + 7, hy, has('bigeye') ? 8 : 3.6) + eye(hx + 18, hy, has('bigeye') ? 7 : 3.2);
  return T(o, 120 - 118 * s, GROUND - GROUND * s, 0, s);
}
/** People, and those who nearly were. */
function human(k, c, early = false) {
  const { has } = k;
  const s = has('small') ? 0.78 : has('stout') ? 0.94 : 0.98;
  const w = has('stout') || early ? 1.16 : 1;
  const skin = early ? mix(c.b, INK.dusk, 0.25) : { umber: '#8a5a3e', clay: '#a06a48', dusk: '#d29a78' }[k.ink] ?? '#8a5a3e';
  const hide = early ? c.b : mix(INK.umber, INK.sand, 0.35);
  let o = L('M108 130Q104 166 98 196h-10', mix(skin, '#10131f', 0.35), 15 * w) + L('M100 92Q84 116 92 142', mix(skin, '#10131f', 0.35), 11 * w);
  o += L('M126 130Q132 164 134 196h12', skin, 15.5 * w) + P(`M${98 - 5 * w} 84Q118 74 ${136 + 5 * w} 84L${134 + 3 * w} 146Q116 154 ${98 - 2 * w} 146Z`, early ? c.g : hide);
  if (!early) o += P('M94 130L142 128L146 158L132 152L122 162L110 152L96 160Z', mix(hide, '#10131f', 0.2)) + P('M94 86Q118 70 142 86L138 104Q118 96 98 106Z', mix(hide, '#fff6e2', 0.2));
  o += L(`M134 90Q152 112 ${early ? '148 142' : '164 116'}`, skin, 11.5 * w) + L('M118 82V70', skin, 14) + E(119, 54, 17, 20, skin);
  if (early) o += P('M102 56Q98 28 122 32Q140 36 136 46Q118 42 112 62Z', c.dim) + L('M122 48q9 -4 15 0', c.deep, 5) + E(131, 62, 9, 7, mix(skin, '#fff6e2', 0.15));
  else o += P('M101 62Q92 26 120 30Q142 32 136 48Q122 44 114 52Q112 66 104 76Q98 70 101 62Z', '#241c1b') + P('M136 52l6 8l-6 2Z', skin) + L('M172 64V198', INK.umber, 4.5) + P('M172 40l8 22l-8 10l-8 -10Z', INK.ash) + L('M165 70h14', INK.bone, 3);
  o += eye(127, 54, 2.8) + L('M125 66q5 2 9 0', '#3a1d18', 1.8);
  return T(o, 120 - 120 * s, GROUND - GROUND * s, 0, s);
}

// ---------- wings ----------
function bat(k, c) {
  const { has } = k;
  if (has('ptero')) {
    let o = P('M116 118Q60 40 8 66Q44 78 58 106Q80 104 104 142Z', c.g) + P('M124 116Q170 30 234 44Q200 66 190 98Q160 98 136 140Z', c.dim) + E(118, 128, 14, 26, c.b, 'transform="rotate(28 118 128)"');
    o += L('M130 108Q146 92 152 84', c.b, 11) + P('M144 90Q148 72 162 74L222 92L160 94Z', INK.bone) + (has('crest') ? P('M154 78L104 48L144 86Z', INK.ember) : P('M150 78l-14 -8l6 14Z', INK.ember)) + eye(159, 81, 3) + L('M104 148l-10 26M112 152l-4 26', c.dim, 5);
    return T(o, has('big') ? -8 : 4, has('big') ? 0 : 8, 0, has('big') ? 1.05 : 0.94);
  }
  const glide = has('glide');
  const wing = (m, ink) => T(P('M0 0C10 -34 40 -56 104 -44Q92 -26 98 -2Q82 -14 70 8Q56 -8 44 18Q30 4 10 32Z', ink) + L('M0 0Q28 -34 104 -44M30 -30Q50 -14 44 18M30 -30Q66 -20 70 8M30 -30Q84 -30 98 -2', c.deep, 2.4), 120 + 9 * m, 112, 0, m, 1);
  const er = has('ear') ? 2 : has('leaf') ? 1.4 : 1;
  const wide = has('long') ? 1.05 : 1;
  let o = T(wing(1, c.g) + wing(-1, c.g), 120 - 120 * wide, 0, 0, wide, 1);
  o += E(120, 126, 17, 28, c.b) + E(120, 132, 10, 18, c.belly, 'opacity=".5"') + L('M114 152l-3 14M126 152l3 14', c.dim, 4);
  o += P(`M108 92Q${98 - 4 * er} ${84 - 22 * er} ${112} ${88 - 14 * er}L118 86Z`, c.dim) + P(`M132 92Q${142 + 4 * er} ${84 - 22 * er} 128 ${88 - 14 * er}L122 86Z`, c.dim) + E(120, 96, 15, 14, c.lit);
  o += has('fox') ? E(120, 104, 7, 9, c.b) + E(120, 110, 3.6, 2.8, '#1b1a1d') : E(120, 102, 5, 4, INK.dusk) + (has('leaf') ? P('M120 88l5 10h-10Z', INK.dusk) : '');
  o += eye(113, 95, has('bigeye') || glide ? 5 : 3) + eye(127, 95, has('bigeye') || glide ? 5 : 3);
  if (has('seam')) o += L('M120 112V152M44 84l20 22M196 84l-20 22', INK.bone, 2.4, 'stroke-dasharray="1 6"');
  return o;
}
function bird(k, c) {
  const { has } = k;
  const on = (x, y, s) => (o) => T(o, x, y, 0, s);
  const legs = (x, y, len, ink = INK.ochre, w = 4) => L(`M${x} ${y}V${y + len}h9M${x} ${y + len}l-5 4M${x + 16} ${y - 2}V${y + len}h9M${x + 16} ${y + len}l-5 4`, ink, w);
  const beak = has('hook') ? 'M0 -5Q20 -8 21 8Q16 2 0 5Z' : has('needle') ? 'M0 -2L62 -4L0 3Z' : has('toucan') ? 'M0 -11Q40 -20 50 8Q30 0 0 7Z' : has('duck') ? 'M0 -4Q18 -2 28 3Q18 9 0 5Z' : has('pelican') ? 'M0 -4L62 6Q38 32 2 12Z' : has('stilt') ? 'M0 -4Q18 -4 22 14Q12 8 0 5Z' : has('beak') ? 'M0 -8L21 1L0 8Z' : has('auk') ? 'M0 -11Q22 -8 23 5L0 8Z' : has('kiwi') ? 'M0 -2Q30 6 48 26Q24 12 0 5Z' : has('wise') ? 'M0 -7Q18 -8 19 7Q12 5 0 6Z' : 'M0 -4L17 1L0 5Z';
  const bill = has('toucan') || has('auk') ? INK.flame : has('pelican') ? INK.glow : has('stilt') ? INK.soot : has('wise') || has('kiwi') ? '#3a3833' : INK.ochre;
  const head = (x, y, r, ink = c.b, turn = 0) => T((has('crest') ? P('M-4 -8Q-22 -34 -26 -30Q-20 -14 -14 -4ZM-2 -10Q-8 -38 -14 -36Q-14 -18 -10 -6Z', mix(ink, INK.glow, 0.5)) : '') + T(P(beak, bill) + (has('toothed') ? L('M4 3l2 4M9 3l2 3', INK.snow, 1.6) : ''), r * 0.7, 1, 0, r / 15) + E(0, 0, r, r * 0.95, ink) + eye(r * 0.35, -r * 0.2, Math.max(2.6, r * 0.2)), x, y, turn);
  if (has('owl')) {
    let o = P('M92 192C70 160 76 90 120 82C164 90 170 160 148 192Z', c.g) + many(12, (i) => L(`M${98 + (i % 4) * 14} ${126 + Math.floor(i / 4) * 17}q5 7 10 0`, c.dim, 3)) + E(120, 76, 40, 36, c.b) + P('M84 52L88 28L108 46ZM156 52L152 28L132 46Z', c.dim) + E(103, 76, 19, 20, c.belly) + E(137, 76, 19, 20, c.belly);
    o += E(104, 74, 10, 10, INK.glow) + E(136, 74, 10, 10, INK.glow) + E(104, 74, 5.5, 5.5, '#14151a') + E(136, 74, 5.5, 5.5, '#14151a') + P('M115 82h10l-5 14Z', INK.ochre) + P('M82 116Q66 150 86 184Q98 150 92 116Z', c.dim) + P('M158 116Q174 150 154 184Q142 150 148 116Z', c.dim) + L('M108 192v8M114 192v8M128 192v8M134 192v8', INK.ochre, 4);
    return o;
  }
  if (has('penguin')) {
    const o = P('M88 192C70 150 78 86 112 70C150 66 164 110 156 156C154 178 146 192 134 196Z', c.g) + P('M104 190C94 150 104 106 134 96C158 112 156 160 142 192Z', INK.snow) + P('M100 100Q74 126 74 164Q92 148 106 124Z', c.dim) + E(128, 58, 22, 21, c.b) + P('M146 54L176 60L146 64Z', INK.flame) + E(116, 70, 7, 9, INK.glow) + eye(136, 53, 3.4) + P('M96 196h22l4 6H92ZM128 196h22l4 6h-30Z', INK.flame);
    return on(120 - 122 * (has('small') ? 0.8 : has('big') ? 1.05 : 0.95), 202 - 202 * (has('small') ? 0.8 : has('big') ? 1.05 : 0.95), has('small') ? 0.8 : has('big') ? 1.05 : 0.95)(o);
  }
  if (has('auk')) {
    const o = P('M80 186C66 150 86 98 124 84C152 90 158 140 140 180C130 196 98 200 80 186Z', c.g) + P('M104 188C104 150 116 112 142 104C156 130 150 170 128 190Z', INK.snow) + P('M96 112Q70 146 84 182Q108 152 112 122Z', c.deep) + E(130, 72, 22, 20, c.b) + E(137, 74, 13, 13, INK.snow) + T(P(beak, bill) + L('M8 -9v15', INK.ember, 3), 147, 74) + eye(138, 70, 3.2) + legs(106, 188, 10, INK.flame, 5);
    return has('big') ? o : on(12, 20, 0.9)(o);
  }
  if (has('runner')) {
    const big = has('big') ? 1.02 : 0.95;
    const o = P('M52 122C54 92 98 82 132 96C152 106 146 136 118 144C84 150 54 146 52 122Z', c.g) + many(7, (i) => P(`M${54 + i * 9} ${122 + (i % 2) * 6}q-16 12 -13 26q15 -6 24 -22Z`, i % 2 ? c.dim : c.lit)) + (has('shag') ? many(10, (i) => L(`M${62 + i * 7} 132q-3 14 -7 22`, c.dim, 3.4)) : '') + L('M136 106Q160 86 148 44', mix(c.b, INK.dusk, has('shag') ? 0.1 : 0.55), has('hook') ? 18 : 11) + L('M96 140L112 168L96 200h16', INK.dusk, has('big') ? 11 : 8) + L('M112 140L134 164L128 200h16', INK.dusk, has('big') ? 11 : 8) + head(150, 40, has('hook') ? 19 : 13, mix(c.b, INK.dusk, 0.3));
    return on(120 - 112 * big, 202 - 202 * big, big)(o);
  }
  if (has('kiwi')) return P('M54 150C50 106 100 88 136 106C156 120 150 162 116 172C82 178 58 172 54 150Z', c.g) + many(18, (i) => L(`M${66 + (i * 17) % 72} ${116 + (i * 13) % 40}q-3 9 -8 14`, i % 2 ? c.lit : c.dim, 2.4)) + head(152, 108, 17) + legs(98, 170, 28, INK.dusk, 6);
  if (has('dodo')) return P('M44 134C44 92 96 78 136 104C156 122 146 166 108 174C72 178 46 166 44 134Z', c.g) + P('M48 116q-22 -14 -14 -30q22 6 28 24Z', INK.snow) + P('M84 122q24 -10 40 12q-24 18 -46 6Z', c.dim) + L('M136 116Q160 96 154 74', c.b, 26) + E(156, 66, 21, 19, INK.bone) + P('M166 56Q206 58 200 90Q190 80 166 78Z', INK.ash) + eye(160, 62, 3.6) + legs(96, 172, 24, INK.glow, 8);
  if (has('stilt')) return P('M60 108C62 84 104 78 130 92C146 104 134 126 104 128C76 128 60 122 60 108Z', c.g) + P('M58 106q-22 8 -24 20q22 2 34 -8Z', INK.soot) + L('M130 100C166 92 116 50 146 34', c.b, 9) + head(150, 32, 11) + L('M96 126L104 162L96 200h12M108 126L122 160V200h12', c.ink === 'petal' ? INK.petal : INK.umber, 4.5);
  if (has('pelican')) return P('M52 132C54 104 100 94 130 110C148 124 138 152 104 158C74 160 52 152 52 132Z', c.g) + P('M66 124q30 -18 56 8q-24 26 -62 16Z', c.dim) + P('M54 126q-20 0 -26 14q20 8 34 0Z', INK.soot) + L(has('tall') ? 'M128 118Q150 90 140 56' : 'M126 120C164 112 116 70 142 60', c.b, has('tall') ? 18 : 14) + head(146, 54, has('tall') ? 19 : 15) + (has('tall') ? P('M156 44Q198 46 200 66Q186 78 156 68Z', INK.bone) + eye(152, 50, 4) : '') + legs(92, 156, 40, INK.ochre, 5);
  if (has('duck')) {
    const long = has('neck');
    return P('M36 152C48 124 96 116 136 128C160 138 152 172 118 178C76 182 40 174 36 152Z', c.g) + P('M62 142q36 -18 66 8q-34 22 -72 10Z', c.dim) + P('M86 156h26l-8 10H82Z', INK.sky) + L(long ? 'M136 146C166 120 118 88 144 58' : 'M136 142Q158 126 152 104', c.b, long ? 13 : 19) + head(long ? 148 : 156, long ? 54 : 94, long ? 14 : 18, long ? c.b : mix(c.b, INK.leaf, 0.35)) + (long ? '' : L('M140 118q12 6 20 0', INK.snow, 4)) + P('M10 182Q60 170 120 182T236 180V206H10Z', INK.sea, 'opacity=".8"');
  }
  if (has('fowl')) return (has('fan') ? many(9, (i) => { const a = -2.7 + i * 0.22; return E(66 + Math.cos(a) * 44, 128 + Math.sin(a) * 44, 11, 32, i % 2 ? c.dim : c.lit, `transform="rotate(${n(a * 57.3 + 90)} ${n(66 + Math.cos(a) * 44)} ${n(128 + Math.sin(a) * 44)})"`); }) : P('M66 124C30 108 24 74 44 62C46 86 60 92 78 104ZM62 130C24 128 12 106 20 90C34 108 50 112 70 116Z', INK.moss)) + P('M54 130C54 98 90 104 114 108C140 88 156 116 144 142C132 168 98 176 74 164C60 156 54 146 54 130Z', c.g) + P('M78 124q26 -10 42 12q-22 20 -48 8Z', c.dim) + L('M136 116Q152 98 150 82', c.b, 18) + head(152, 76, 15) + P('M142 64q2 -14 8 -4q4 -12 8 -1q6 -8 6 4l-8 6ZM160 86q8 6 2 14q-8 -2 -6 -12Z', INK.ember) + legs(94, 166, 30);
  if (has('glide')) {
    const o = P('M112 118C84 92 48 70 4 72C36 84 66 108 96 138Z', c.dim) + P('M50 146C70 118 110 110 146 118C164 122 164 138 144 144C112 152 76 154 50 146Z', c.g) + P('M120 122C132 84 172 48 236 36C206 62 176 100 148 134Z', c.g) + P('M236 36C216 50 200 66 190 82L172 74C190 56 212 44 236 36Z', INK.soot) + P('M52 146l-24 -4l8 10l-10 8l28 -4Z', c.dim) + head(158, 122, 13);
    return has('small') ? on(16, 14, 0.86)(o) : o;
  }
  if (has('hook')) return P('M62 178C54 128 86 88 124 84C152 92 152 140 128 172Z', c.g) + P('M84 108C52 134 44 176 52 204C80 180 106 146 112 112Z', c.dim) + many(4, (i) => L(`M${110 + i * 8} ${118 + i * 3}q3 8 -2 14`, c.dim, 3)) + head(134, 70, 22, c.lit) + L('M96 176v14M112 172v18', INK.glow, 9) + L('M88 194h12M104 194h14', '#1b1a1d', 5) + L('M40 200H200', INK.umber, 9);
  if (has('needle')) return P('M116 104C94 60 60 40 20 44C38 70 66 104 104 126Z', c.lit, 'opacity=".85"') + P('M122 104C112 60 122 26 146 10C156 46 150 84 136 116Z', c.dim, 'opacity=".9"') + P('M78 176C84 136 106 108 132 104C146 112 136 140 112 158Z', c.g) + P('M78 176l-18 26l14 -8l4 12l8 -28Z', c.dim) + P('M124 108Q138 116 126 132Q112 128 124 108Z', INK.ember) + head(142, 96, 15);
  const wise = has('wise');
  const o = (has('fan') ? many(7, (i) => L(`M66 134Q${20 + i * 6} ${110 - i * 14} ${26 + i * 12} ${84 - i * 10}`, i % 2 ? c.dim : c.lit, 6)) : has('plume') ? many(6, (i) => L(`M70 140C40 ${130 + i * 6} 26 ${110 + i * 12} 8 ${120 + i * 14}`, i % 2 ? INK.glow : c.lit, 4)) : has('longtail') || wise ? P('M76 146L18 190L30 196L88 164Z', c.dim) : P('M74 144L36 164L44 172L82 160Z', c.dim)) + P('M66 150C66 112 100 92 134 96C156 104 156 138 132 156C108 172 72 172 66 150Z', c.g) + E(130, 134, 17, 22, c.belly, 'opacity=".6"') + P('M78 128C98 108 124 118 124 134C108 152 82 156 56 160C62 146 68 136 78 128Z', c.dim) + L('M74 146q22 -2 40 -14M70 152q20 0 36 -8', c.deep, 2.2) + head(146, 84, wise ? 23 : 20) + legs(106, 162, 30, INK.umber) + L('M44 198H200', INK.umber, 8);
  return on(has('small') ? 10 : 2, has('small') ? 14 : 4, has('small') ? 0.92 : 0.98)(o);
}

// ---------- scales and slime ----------
function sprawl(k, c) {
  // Lizards, newts and crocodiles: a long body slung between bent legs.
  const { has, plan } = k;
  const croc = plan === 'croc';
  const newt = plan === 'newt';
  const fat = croc ? 21 : has('broad') ? 24 : newt ? 17 : 18;
  const s = has('big') ? 1.03 : 0.96;
  const y = 152;
  let o = '';
  const leg = (x, d, ink) => (has('paddle') ? P(`M${x} ${y + 6}Q${x + d * 14} ${y + 34} ${x + d * 34} ${y + 42}Q${x + d * 24} ${y + 20} ${x + 12} ${y + 2}Z`, ink) : has('fin') ? P(`M${x} ${y + 6}L${x + d * 6} ${y + 38}L${x + d * 26} ${y + 36}L${x + 12} ${y + 4}Z`, ink) : L(`M${x} ${y + 6}q${d * 22} 6 ${d * 12} 38`, ink, newt ? 8 : 9) + L(`M${x + d * 12} ${y + 44}h${11}M${x + d * 12} ${y + 44}l8 5M${x + d * 12} ${y + 44}l4 6`, ink, 3.5));
  o += leg(84, -1, c.deep) + leg(148, 1, c.deep);
  if (has('sail')) o += P(`M66 ${y - 6}Q80 60 112 58Q146 62 156 ${y - 8}Z`, mix(c.b, INK.ember, 0.4)) + many(8, (i) => L(`M${76 + i * 10} ${y - 6}L${80 + i * 8} ${70 + Math.abs(i - 3.5) * 9}`, c.dim, 2.6));
  o += P(`M10 ${y + (newt ? 6 : 20)}C40 ${y + 24} 56 ${y - 8} 84 ${y - fat}C110 ${y - fat - 6} 140 ${y - fat - 4} 162 ${y - 12}C176 ${y - 4} 172 ${y + 12} 156 ${y + 15}C120 ${y + 22} 90 ${y + 20} 70 ${y + 18}C48 ${y + 24} 30 ${y + 34} 10 ${y + (newt ? 6 : 20)}Z`, c.g) + E(116, y + 12, 44, 7, c.belly, 'opacity=".6"');
  if (croc) o += many(13, (i, f) => P(`M${n(28 + f * 122)} ${n(y + 12 - Math.min(1, f * 2.4) * (fat + 10))}l5 -9l6 10Z`, c.dim));
  if (has('spots')) o += many(13, (i) => E(54 + i * 8.6, y - 6 + (i * 7) % 16 - (i > 3 ? 4 : -6), 5, 4, i % 2 ? INK.glow : INK.flame));
  if (has('crest')) o += many(12, (i, f) => L(`M${58 + f * 100} ${y - 4 - Math.sin(0.4 + f * 2.2) * (fat - 2)}l-5 -12`, c.dim, 4));
  if (has('spike')) o += many(16, (i) => P(`M${46 + (i * 23) % 112} ${y - 14 + (i * 7) % 20}l4 -14l6 13Z`, INK.bone));
  o += leg(72, -1, c.b) + leg(138, 1, c.b);
  if (has('chameleon')) o = L('M20 196H224', INK.umber, 9) + L(`M66 ${y + 8}C30 ${y + 10} 20 ${y - 36} 48 ${y - 40}C66 ${y - 40} 64 ${y - 18} 50 ${y - 20}`, c.b, 9) + P(`M62 ${y + 10}C70 ${y - 40} 120 ${y - 48} 154 ${y - 18}C160 ${y + 6} 128 ${y + 22} 62 ${y + 10}Z`, c.g) + L(`M88 ${y + 12}v32M132 ${y + 10}v34`, c.dim, 8);
  if (has('gills')) o += L(`M160 ${y - 14}l-14 -22M166 ${y - 16}l-4 -24M156 ${y - 6}l-20 -12`, INK.ember, 6);
  const [hx, hy] = [172, y - (has('chameleon') ? 16 : 6)];
  if (croc) {
    const len = has('thin') ? 60 : has('blunt') ? 40 : 50;
    const deep = has('thin') ? 4 : has('blunt') ? 9 : 7;
    o += P(`M158 ${hy - 14}Q176 ${hy - 20} 184 ${hy - 6}L${hx + len} ${hy + 1 - deep / 2}Q${hx + len + 6} ${hy + 4} ${hx + len} ${hy + 7}L160 ${hy + 9}Z`, c.g) + P(`M160 ${hy + 8}L${hx + len - 2} ${hy + 8}Q${hx + len} ${hy + 14} ${hx + len - 8} ${hy + 14}L160 ${hy + 19}Z`, c.dim) + many(7, (i) => P(`M${184 + i * (len - 16) / 7} ${hy + 6}l3 6l3 -6Z`, INK.snow)) + eye(176, hy - 11, 3.4);
  } else {
    o += E(hx, hy, has('broad') ? 30 : 21, has('broad') ? 17 : 14, c.b) + P(`M${hx + 4} ${hy - 12}Q${hx + 34} ${hy - 6} ${hx + (has('broad') ? 42 : 32)} ${hy + 3}Q${hx + 26} ${hy + 14} ${hx} ${hy + 14}Z`, c.b) + L(`M${hx + 6} ${hy + 6}q14 2 ${has('broad') ? 32 : 23} -3`, c.deep, 2) + (has('chameleon') ? P(`M${hx - 12} ${hy - 8}Q${hx - 20} ${hy - 36} ${hx + 6} ${hy - 12}Z`, c.dim) + E(hx + 8, hy - 3, 9, 9, c.lit) : '') + eye(hx + 9, hy - (has('chameleon') ? 3 : 7), has('bigeye') || newt ? 4.6 : 3.4);
  }
  if (has('seam')) o += L(`M100 ${y - 20}v38M126 ${y - 22}v40`, INK.bone, 2.4, 'stroke-dasharray="1 6"');
  return T(o, 120 - 122 * s, GROUND - GROUND * s, 0, s);
}
function snake(k, c) {
  const { has } = k;
  const w = has('big') ? 27 : has('blind') ? 15 : 20;
  const d = has('sea') ? 'M20 126C44 96 66 96 88 124S132 154 154 122S184 96 196 96' : 'M36 184C80 204 150 200 158 176C162 154 70 164 74 138C78 112 164 132 166 100C166 82 160 70 168 58';
  let o = has('sea') ? P('M30 122L4 104Q2 128 10 148Z', c.dim) : '';
  o += L(d, c.dim, w + 3) + L(d, c.b, w) + L(d, c.lit, w * 0.22, 'opacity=".45" transform="translate(-1 -5)"');
  if (has('spots')) o += L(d, c.deep, w * 0.55, 'stroke-dasharray="9 15"');
  if (has('stripe') || has('blind')) o += L(d, has('blind') ? c.dim : INK.soot, w, `stroke-dasharray="${has('blind') ? '2 9' : '8 13'}" style="stroke-linecap:butt"`);
  const [x, y] = has('sea') ? [202, 94] : [172, 50];
  if (has('hood')) o += E(166, 66, 24, 32, c.b) + E(166, 70, 14, 20, c.belly, 'opacity=".5"');
  o += E(x, y, w * 0.86, w * 0.62, c.b) + (has('blind') ? '' : L(`M${x + w * 0.8} ${y + 2}l12 2l7 -4m-7 4l7 5`, INK.ember, 2) + eye(x + 6, y - 4, 3));
  return o;
}
function tortoise(k, c) {
  const s = k.has('big') ? 1.02 : 0.92;
  const o = L('M80 160V192M150 160V192', c.dim, 19) + P('M52 160Q34 158 22 170Q42 174 60 168Z', c.b) + L('M164 146Q184 134 190 116', c.b, 17) + E(196, 108, 17, 14, c.b) + (k.has('beak') ? P('M206 100Q220 106 212 120L202 114Z', INK.umber) : '') + eye(200, 104, 3.2) + L('M204 114q5 1 8 -1', c.deep, 2) + L('M94 162V194M136 162V194', c.b, 20) + P('M44 160C44 92 88 72 116 72C150 74 180 100 178 160Q112 176 44 160Z', 'url(#g2)') + L('M44 158Q112 174 178 158', INK.bone, 6) + L('M92 80L82 118L52 132M82 118L112 134L142 116L132 76M112 134V166M142 116L172 128M82 118L78 162M142 116L148 162', INK.umber, 3, 'opacity=".65"');
  return T(o, 120 - 116 * s, GROUND - GROUND * s, 0, s);
}
function turtle(k, c) {
  const s = k.has('big') ? 1.04 : 0.95;
  const o = P('M96 110Q60 60 22 60Q40 100 78 134Z', c.dim) + P('M50 142q-22 6 -30 22q22 2 40 -10Z', c.dim) + P('M44 128C60 86 124 76 166 104C178 120 172 136 152 144C112 160 60 154 44 128Z', 'url(#g2)') + (k.has('ridge') ? L('M52 124Q110 94 166 110M56 134Q112 112 168 122M66 142Q114 130 162 134', INK.bone, 2.6, 'opacity=".7"') : L('M84 104l14 22l-10 22M98 126h32l14 20M130 126l12 -28', INK.umber, 3, 'opacity=".6"')) + P('M144 132Q150 184 112 206Q106 170 116 140Z', c.b) + L('M164 116Q184 112 190 108', c.b, 17) + E(198, 104, 18, 14, c.b) + P('M208 98q12 6 4 16l-10 -2Z', INK.bone) + eye(202, 100, 3.4);
  return T(o, 120 - 116 * s, 120 - 122 * s, 0, s);
}
function frog(k, c) {
  const s = k.has('big') ? 1.05 : 0.95;
  const o = P('M62 178C22 160 40 116 84 128Z', c.dim) + L('M58 176Q28 190 24 200H64', c.dim, 9) + P('M58 176C62 128 110 96 150 98C178 104 176 140 160 160C132 188 86 194 58 176Z', c.g) + E(142, 160, 30, 18, c.belly) + P('M56 180C46 142 98 130 112 158C116 180 80 194 56 180Z', c.b) + L('M74 188Q60 200 92 200h12', c.b, 10) + L('M146 164V198M146 198h16M146 198l12 5', c.b, 9) + E(150, 96, 13, 14, c.b) + E(168, 100, 10, 12, c.dim) + E(153, 94, 8, 8.5, INK.glow) + E(154, 94, 4.8, 5.4, '#14151a') + L('M136 126Q162 138 178 122', c.deep, 3) + many(5, (i) => E(86 + i * 13, 128 - i * 5, 5, 3.6, c.dim));
  return T(o, 120 - 112 * s, GROUND - GROUND * s, 0, s);
}
function dino(k, c) {
  const { has } = k;
  if (has('tower')) {
    const up = has('tall') ? 26 : has('big') ? 10 : 0;
    const o = L('M58 132C30 130 14 150 4 178', c.dim, 9) + P('M70 116Q34 120 16 160Q52 146 84 146Z', c.b) + L('M84 150V198M132 150V198', c.deep, 17) + P('M56 134C60 98 100 88 134 100C160 112 156 154 126 162C94 168 58 160 56 134Z', c.g) + L(`M138 114C176 ${104 - up / 2} 166 ${66 - up} ${196 - up / 2} ${40 - up / 2}`, c.b, 19) + L(`M140 122C176 ${110 - up / 2} 172 ${70 - up} ${198 - up / 2} ${44 - up / 2}`, c.belly, 4, 'opacity=".5"') + E(204 - up / 2, 36 - up / 2, 16, 10, c.b) + eye(204 - up / 2, 33 - up / 2, 2.8) + L('M72 146V198M120 152V198', c.b, 18);
    return T(o, 0, 8 - (up ? 0 : 6), 0, 0.96);
  }
  if (has('duck')) return L('M86 150Q90 176 80 198h14', c.deep, 15) + P('M4 128Q50 122 80 104C108 88 142 96 146 122C146 150 104 164 78 150C54 146 30 140 4 128Z', c.g) + L('M136 114Q164 100 160 74', c.b, 20) + E(168, 66, 19, 14, c.b) + P('M176 58Q212 62 214 74Q196 80 174 76Z', INK.ochre) + P('M160 58Q134 36 118 34Q136 52 150 68Z', INK.ember) + eye(171, 61, 3.2) + L('M138 132L146 168', c.dim, 8) + L('M104 146Q118 172 106 198h16', c.b, 18);
  const s = has('big') ? 1.02 : 0.94;
  let o = L('M100 142Q92 170 84 198h16', c.deep, 15);
  if (has('sail')) o += P('M62 116Q86 34 120 40Q146 54 146 106Z', INK.ember) + many(6, (i) => L(`M${74 + i * 12} 110L${84 + i * 9} ${58 + Math.abs(i - 2.5) * 8}`, c.dim, 3));
  o += P('M2 122Q48 118 78 100C106 86 140 86 150 104C154 130 118 156 88 146C56 142 28 134 2 122Z', c.g) + E(118, 134, 28, 11, c.belly, 'opacity=".5"');
  if (has('plume')) o += many(12, (i, f) => L(`M${n(16 + f * 120)} ${n(118 - f * 22)}l-12 -13`, i % 2 ? INK.ember : c.dim, 5)) + many(5, (i) => L(`M134 ${118 + i * 4}l-14 ${14 + i * 3}`, INK.ember, 4));
  o += L('M140 100Q160 84 166 64', c.b, has('big') ? 30 : 21) + (P(`M150 62Q152 38 176 40Q212 44 220 58L216 66L166 70Z`, c.b) + P('M160 70L214 68Q210 80 190 82Q168 84 160 70Z', c.dim) + many(7, (i) => P(`M${176 + i * 6} 66l2 7l3 -7Z`, INK.snow))) + eye(178, 52, 3.4) + L('M146 116q14 6 12 16l5 3', c.b, has('big') ? 5 : 7) + L('M104 134Q126 158 112 182L116 198h18', c.b, 18) + L('M104 134Q126 158 114 182', c.lit, 3, 'opacity=".35"');
  return T(o, 120 - 114 * s, GROUND - GROUND * s, 0, s);
}
function plesio(k, c) {
  const long = k.has('long');
  const short = k.has('short');
  return P('M88 142Q60 178 32 190Q46 156 74 132Z', c.dim) + P('M132 142Q134 184 112 204Q104 170 114 142Z', c.dim) + P('M8 124Q40 120 62 108C94 94 132 100 148 118C150 142 116 154 84 150C52 146 28 140 8 124Z', c.g) + E(108, 144, 34, 8, c.belly, 'opacity=".6"') + (short ? P('M140 106Q168 92 184 98L228 118L184 136Q160 144 138 138Z', c.b) + many(7, (i) => P(`M${186 + i * 5} ${117 + i}l2 7l3 -6Z`, INK.snow)) + eye(182, 106, 3.4) : L(long ? 'M140 120C196 124 166 56 204 44' : 'M140 120C180 120 172 78 198 70', c.b, 14) + E(long ? 212 : 206, long ? 40 : 66, 15, 9, c.b) + eye(long ? 214 : 208, long ? 37 : 63, 2.8)) + P('M96 144Q78 178 88 202Q114 178 118 146Z', c.b);
}

// ---------- fins ----------
function fish(k, c) {
  const { has } = k;
  const s = has('big') ? 1.05 : has('small') || has('tiny') ? 0.82 : 0.96;
  let o = '';
  if (has('long')) {
    const d = 'M18 128C46 92 74 92 102 120S158 150 190 112';
    o += P('M26 120L4 104Q6 132 18 146Z', c.dim) + L(d, c.dim, 26) + L(d, c.b, 22) + L(d, c.belly, 5, 'opacity=".5" transform="translate(0 7)"') + L('M44 92Q70 78 98 100', c.dim, 7);
    if (has('spots')) o += L(d, INK.soot, 12, 'stroke-dasharray="1 17"');
    if (has('plated')) o += many(9, (i) => P(`M${36 + i * 16} ${100 + Math.sin(i / 2 + 0.6) * 14}l7 -10l8 10Z`, INK.bone));
    if (has('lobe')) o += P('M84 124q-8 30 -20 34q0 -20 6 -38ZM140 136q0 28 -14 36q-6 -22 0 -40Z', c.dim);
    o += E(196, 106, 19, 14, c.b) + (has('nojaw') ? E(210, 108, 6, 8, INK.ember) + E(210, 108, 3, 4.5, '#1b1a1d') + many(4, (i) => E(160 + i * 8, 128 - i * 5, 2.2, 2.2, c.deep)) : P('M202 104l22 -2l-20 12Z', c.dim)) + eye(200, 101, has('eye') ? 6 : 3.2);
    return T(o, 120 - 118 * s, 120 - 118 * s, 0, s);
  }
  const deep = has('deep') ? 1.3 : has('shark') || has('tuna') || has('sword') ? 0.86 : has('angler') ? 1.45 : has('plated') ? 1.1 : 1;
  const y = (v) => n(120 + v * deep);
  const tail = has('shark') || has('rat') ? 'M44 120L6 64Q14 96 24 118L14 156Z' : has('tuna') || has('sword') ? 'M40 120Q24 84 6 66Q18 100 20 120Q18 140 6 174Q24 156 40 120Z' : has('lobe') ? 'M46 120Q30 78 8 88Q2 120 8 152Q30 162 46 120Z' : 'M44 120L8 80Q20 120 8 160Z';
  o += P(tail, c.dim);
  if (has('shark') && !has('eye')) o += P(`M104 ${y(-28)}L92 ${y(-74)}Q124 ${y(-56)} 134 ${y(-28)}Z`, c.dim) + P('M116 140Q112 176 90 190Q92 160 98 138Z', c.dim);
  else if (has('eye') && has('shark')) o += P(`M104 ${y(-30)}Q104 ${y(-64)} 88 ${y(-70)}Q120 ${y(-60)} 128 ${y(-30)}Z`, c.dim) + P('M130 142Q136 180 112 190Q108 160 112 142Z', c.dim);
  else if (has('lobe') || has('walk')) o += P(`M92 ${y(-28)}q-10 -26 -26 -26q4 22 12 30Z`, c.dim) + L('M100 148q-6 18 -16 24M146 148q0 18 -8 26', c.b, 13) + P('M88 164l-18 24l26 -8ZM142 166l-14 26l24 -10Z', c.dim);
  else o += P(`M78 ${y(-24)}Q90 ${y(-66)} 146 ${y(-50)}L150 ${y(-26)}Z`, c.dim) + P(`M94 ${y(26)}Q92 ${y(54)} 74 ${y(58)}Q80 ${y(38)} 78 ${y(22)}Z`, c.dim);
  const body = has('hammer') ? `M34 120C60 ${y(-34)} 130 ${y(-42)} 180 ${y(-14)}L196 ${y(0)}L180 ${y(14)}C130 ${y(34)} 60 ${y(26)} 34 120Z` : `M34 120C60 ${y(-36)} 140 ${y(-48)} ${has('shark') ? 224 : 208} ${y(has('shark') ? -2 : 0)}C160 ${y(44)} 66 ${y(30)} 34 120Z`;
  o += P(body, c.g) + `<clipPath id="b"><path d="${body}"/></clipPath><g clip-path="url(#b)">` + P(`M20 ${y(10)}Q120 ${y(24)} 230 ${y(4)}V230H20Z`, c.belly, 'opacity=".75"');
  if (has('stripe')) o += L('M92 60V180M136 60V180M176 70V170', INK.snow, 10);
  if (has('spots')) o += many(22, (i) => E(56 + (i * 31) % 130, 94 + (i * 13) % 34, 3.4, 3, INK.snow, 'opacity=".8"'));
  if (has('plated')) o += P(`M118 60Q104 120 124 190H240V60Z`, c.dim) + L('M150 70Q138 120 152 176M120 116H214', c.deep, 3.4) + many(9, (i) => E(128 + (i * 19) % 60, 90 + (i * 11) % 50, 2, 2, c.lit));
  if (!has('shark') && !has('plated') && !has('angler')) o += many(12, (i) => L(`M${64 + (i % 6) * 17} ${106 + Math.floor(i / 6) * 16}q6 6 0 12`, c.dim, 2, 'opacity=".6"'));
  o += '</g>';
  const ex = has('hammer') ? 0 : has('shark') ? 192 : 180;
  if (has('hammer')) o += P('M176 88Q196 92 204 98L206 146Q192 150 176 152Q184 120 176 88Z', c.b) + eye(198, 93, 3.4) + eye(198, 148, 3.4);
  else o += eye(ex, y(has('shark') ? -10 : -9), has('eye') ? 8.5 : has('walk') ? 0.1 : 4.4);
  if (has('walk')) o += E(186, 84, 11, 11, c.b) + eye(189, 82, 5.5) + E(172, 88, 9, 9, c.dim);
  if (has('shark') && !has('eye')) o += L('M150 112q-4 8 0 16M158 110q-4 9 0 18M166 110q-3 8 0 17', c.deep, 2.6) + L(`M176 134q16 3 28 -6`, c.deep, 3) + P('M140 138Q140 172 116 186Q118 158 122 138Z', c.dim);
  else if (has('eye')) o += P('M196 114L236 122L196 128Z', c.b);
  else if (!has('plated')) o += L('M158 102Q150 120 158 138', c.dim, 3) + P('M148 122q-22 4 -30 20q20 6 34 -10Z', c.dim) + L('M196 126q6 1 10 -3', c.deep, 2.6);
  if (has('plated')) o += L('M190 134L212 130', c.deep, 4) + P('M194 130l2 13l6 -12ZM206 128l1 11l5 -10Z', INK.bone);
  if (has('sword')) o += P('M200 114L240 108L202 122Z', c.dim) + P('M76 88Q104 40 150 68L156 92Z', c.dim);
  if (has('angler')) o += L('M150 62Q176 14 204 44', c.dim, 4) + E(206, 48, 17, 17, INK.glow, 'opacity=".35"') + E(206, 48, 8, 8, INK.glow) + P('M212 108Q170 122 168 154Q196 164 216 138Z', '#1b1a1d') + many(6, (i) => P(`M${178 + i * 6} ${125 - i * 3}l2 14l4 -15Z`, INK.snow) + P(`M${174 + i * 7} ${157 - i * 2}l2 -13l4 12Z`, INK.snow));
  if (has('whisk')) o += L('M200 128q8 14 2 28M194 130q0 14 -8 24', c.dim, 3);
  if (has('left')) o = T(o, 240, 0, 0, -1, 1);
  return T(o, 120 - 118 * s, 120 - 120 * s, 0, s);
}
function ray(k, c) {
  const s = k.has('big') ? 1 : 0.88;
  const o = L('M74 150Q38 168 8 206', c.dim, 6) + P('M78 154C40 130 26 78 60 26C86 52 116 60 146 62C166 86 176 116 214 142C164 176 112 178 78 154Z', c.g) + P('M78 154C110 136 128 100 146 62C152 90 138 142 104 168Z', c.lit, 'opacity=".28"') + (k.has('big') ? P('M146 62q18 -14 26 -8q-4 14 -14 26ZM164 92q22 -6 26 4q-10 10 -20 10Z', c.dim) : '') + eye(142, 82, 4) + eye(156, 100, 4) + many(7, (i) => E(84 + (i * 17) % 60, 92 + (i * 13) % 50, 4, 3, c.belly, 'opacity=".6"'));
  return T(o, 120 - 118 * s, 120 - 116 * s, 0, s);
}
function whale(k, c) {
  const { has } = k;
  const s = has('big') ? 1.05 : has('small') ? 0.84 : 0.97;
  let o = '';
  if (has('manatee')) {
    o += has('fluke') ? P('M50 128L10 98Q18 126 8 154Z', c.dim) : E(30, 128, 26, 20, c.dim);
    o += P('M36 124C60 84 132 78 178 98C200 104 210 122 200 140C170 168 80 168 36 124Z', c.g) + E(120, 150, 54, 10, c.belly, 'opacity=".5"') + P('M136 146Q132 180 110 190Q104 164 114 144Z', c.dim) + E(200, 128, 14, 15, c.b) + E(210, 132, 7, 9, mix(c.b, INK.dusk, 0.3)) + eye(186, 110, 3.2) + L('M166 100q8 -2 14 2', c.dim, 2.4) + many(4, (i) => E(210 + (i % 2) * 4, 126 + i * 4, 1.3, 1.3, c.deep));
    return T(o, 120 - 118 * s, 0, 0, s);
  }
  const block = has('block');
  const dolphin = has('dolphin');
  o += P('M36 122C28 96 12 88 2 92Q16 112 22 126Q12 140 6 158Q28 152 42 128Z', c.dim);
  const body = block ? 'M34 124C70 88 130 78 214 80Q230 84 228 110Q226 132 206 138C140 158 74 146 34 124Z' : has('baleen') ? `M34 122C76 ${has('thin') ? 94 : 82} 150 ${has('stout') ? 68 : 86} 232 112C222 142 160 162 118 154C84 150 54 138 34 122Z` : dolphin && !has('orca') || has('thin') ? 'M34 122C74 82 140 78 184 98Q206 108 210 122C164 152 80 150 34 122Z' : 'M34 122C70 78 150 72 196 94Q218 108 210 128C160 160 78 152 34 122Z';
  if (!has('lance') && !has('beluga')) o += dolphin ? P(`M98 92Q100 ${has('orca') ? 26 : 56} 78 ${has('orca') ? 22 : 54}Q118 56 134 90Z`, c.dim) : P('M78 100Q76 82 62 78Q86 80 98 98Z', c.dim);
  o += P(body, c.g) + `<clipPath id="b"><path d="${body}"/></clipPath><g clip-path="url(#b)">` + P(`M20 136Q120 ${has('baleen') ? 132 : 142} 240 ${has('baleen') ? 118 : 116}V220H20Z`, has('orca') ? INK.snow : c.belly, 'opacity=".85"');
  if (has('baleen')) o += many(8, (i) => L(`M${112 + i * 3} ${168 - i * 5}Q170 ${156 - i * 4} 232 ${124 - i}`, c.dim, 1.8, 'opacity=".7"'));
  if (has('spots')) o += many(24, (i) => E(58 + (i * 29) % 140, 92 + (i * 11) % 36, 3.4, 2.4, c.deep, 'opacity=".7"'));
  if (has('orca')) o += E(178, 98, 13, 7, INK.snow) + P('M70 120q18 6 26 26q-24 0 -36 -10Z', INK.snow) + P('M86 96q20 -8 38 -2q-10 10 -30 10Z', INK.ash);
  o += '</g>' + P(has('flip') ? 'M142 140Q146 196 104 214Q112 172 118 146Z' : 'M150 138Q146 170 122 180Q122 156 130 138Z', c.dim);
  if (block) o += L('M168 134Q196 140 218 126', c.deep, 5) + eye(174, 118, 3.4);
  else if (has('baleen')) o += L('M170 122Q206 128 232 112', c.deep, 3) + eye(166, 118, 3.2);
  else o += (dolphin && !has('orca') && !has('small') ? P(`M196 108Q${has('beak') ? 236 : 222} 114 ${has('beak') ? 238 : 224} 122L196 128Z`, c.b) : '') + L('M190 124q12 1 20 -4', c.deep, 2.4) + eye(182, 110, 3.6);
  if (has('lance')) o += L('M206 108L240 72', INK.bone, 5) + L('M212 104l4 2M219 96l5 2M227 87l5 2', INK.umber, 1.8);
  return T(o, 120 - 118 * s, 4, 0, s);
}
function seal(k, c) {
  const { has } = k;
  const s = has('big') ? 1.03 : 0.95;
  let o = P('M50 178Q14 164 10 186Q22 196 12 206Q38 206 62 192Z', c.dim) + P('M42 184C62 142 104 132 130 106C142 78 162 58 186 66C208 78 202 104 182 118C172 156 150 196 108 200C74 202 48 198 42 184Z', c.g) + E(148, 158, 20, 32, c.belly, 'opacity=".45" transform="rotate(26 148 158)"') + P('M146 150Q176 172 178 200Q148 200 128 172Z', c.dim);
  if (has('legs')) o += L('M84 190l-10 14h16M148 180l10 22h14', c.b, 12);
  if (has('spots')) o += many(14, (i) => E(66 + (i * 19) % 90, 150 + (i * 11) % 42, 5, 4, c.dim));
  o += E(190, 84, 20, 18, c.b) + E(204, 90, 12, 10, c.lit) + (has('nose') ? E(212, 92, 11, 13, c.b) : '') + (has('ear') ? P('M176 72q-10 2 -8 10q8 0 12 -4Z', c.dim) : '') + (has('tusk') ? L('M198 98v34M208 98v32', INK.snow, 6) + many(6, (i) => E(198 + (i % 3) * 6, 92 + Math.floor(i / 3) * 5, 1.4, 1.4, c.deep)) : L('M206 94l18 -3M206 97l17 4', INK.bone, 1.3)) + E(213, has('nose') ? 90 : 85, 4, 3.2, '#1b1a1d') + eye(194, 78, 4.4);
  return T(o, 120 - 116 * s, GROUND - GROUND * s, 0, s);
}
const seahorse = (k, c) => L('M118 122C96 160 140 178 128 200C116 214 98 204 106 194', c.b, 14) + P('M108 74C88 100 92 140 118 148C140 136 142 100 134 78Z', c.g) + many(6, (i) => L(`M98 ${92 + i * 9}q20 6 38 0`, c.dim, 2.4)) + P('M100 100q-26 6 -22 28q16 0 24 -10Z', c.dim) + E(126, 58, 22, 18, c.b) + L('M142 62L180 74', c.b, 11) + many(5, (i) => P(`M${106 + i * 7} ${46 - Math.sin(i) * 3}l3 -14l5 13Z`, c.dim)) + eye(130, 55, 4);

// ---------- shells and arms ----------
function squid(k, c) {
  const { has } = k;
  const giant = has('giant');
  const broad = has('broad');
  const w = broad ? 34 : 25;
  let o = many(8, (i) => { const a = 100 + i * 7; return L(`M150 ${106 + i * 4}C${182 + (i % 3) * 8} ${a} ${188 + (i % 4) * 8} ${a + (i % 2 ? 24 : -18)} ${206 + (i % 3) * 10} ${a + (i % 2 ? 16 : -10) + i * 3}`, i % 2 ? c.dim : c.b, 6); });
  if (!has('belem')) o += L('M150 116C190 80 206 150 236 96', c.b, 3.6) + E(236, 95, 5, 8, c.lit);
  o += broad ? E(78, 120, 66, 44, c.dim) : P(`M10 120L54 ${giant ? 64 : 72}L74 120L54 ${giant ? 176 : 168}Z`, c.dim);
  o += P(`M14 120C44 ${120 - w - 8} 110 ${120 - w - 2} 144 ${120 - w * 0.6}Q152 120 144 ${120 + w * 0.6}C110 ${120 + w + 2} 44 ${120 + w + 8} 14 120Z`, c.g);
  if (has('stripe')) o += many(8, (i) => L(`M${40 + i * 13} ${120 - 22}q7 22 0 44`, i % 2 ? INK.snow : c.deep, 4));
  else o += many(14, (i) => E(36 + (i * 23) % 100, 104 + (i * 13) % 32, 2.6, 2.2, c.dim));
  return o + E(150, 120, 18, 17, c.b) + E(152, 115, giant ? 12 : 9, giant ? 12 : 9, INK.glow) + E(153, 115, giant ? 7 : 5, giant ? 7 : 5, '#14151a');
}
function octopus(k, c) {
  const { has } = k;
  if (has('stride')) return many(6, (i) => L(`M${98 + i * 9} 96C${74 + i * 18} 120 ${44 + i * 30} 140 ${40 + i * 32} 200`, i % 2 ? c.dim : c.b, 9)) + E(120, 66, 34, 42, c.g) + many(8, (i) => E(104 + (i * 13) % 34, 38 + (i * 11) % 36, 3, 2.6, c.dim)) + eye(110, 88, 5) + eye(132, 88, 5);
  if (has('swing')) return L('M10 20H230', INK.umber, 12) + many(6, (i) => L(`M${100 + i * 8} 110C${60 + i * 24} 90 ${20 + i * 38} 70 ${38 + i * 32} 22`, i % 2 ? c.dim : c.b, 9)) + L('M108 140q-20 26 -8 50M132 140q24 20 12 46', c.b, 9) + E(120, 140, 32, 40, c.g) + eye(110, 118, 5) + eye(131, 118, 5);
  const s = has('big') ? 1.05 : 0.95;
  const o = many(8, (i) => { const x = 82 + i * 11; const d = i - 3.5; return L(`M${x} 132C${n(x + d * 10)} ${168 + (i % 2) * 14} ${n(x + d * 16 + 10)} 210 ${n(x + d * 22)} ${180 - Math.abs(d) * 7}q${d < 0 ? -4 : 4} -16 ${d < 0 ? 9 : -9} -14`, i % 2 ? c.dim : c.b, 13); }) + (has('ears') ? P('M80 60Q46 44 40 66Q56 88 86 80ZM160 60Q194 44 200 66Q184 88 154 80Z', c.dim) : '') + P('M76 134C58 80 84 30 122 30C160 32 180 82 162 134Q120 150 76 134Z', c.g) + many(9, (i) => E(92 + (i * 17) % 56, 46 + (i * 13) % 50, 4, 3.2, c.dim)) + E(102, 114, 11, 12, INK.glow) + E(138, 114, 11, 12, INK.glow) + P('M95 113h14v4H95ZM131 113h14v4h-14Z', '#14151a') + (has('land') ? L('M20 204H220', INK.moss, 9) : '');
  return T(o, 120 - 120 * s, 118 - 116 * s, 0, s);
}
function ammonite(k, c) {
  const s = k.has('big') ? 1.03 : 0.95;
  const turns = 'M172 116C172 176 118 196 78 176C36 152 40 88 82 74C122 62 152 92 142 126C132 154 94 154 88 128C86 110 106 104 114 116';
  const o = many(8, (i) => L(`M184 ${116 + i * 4}q${22 + (i % 3) * 8} ${-8 + i * 3} ${34 + (i % 2) * 12} ${4 + i * 5}`, i % 2 ? INK.petal : INK.dusk, 5)) + E(110, 124, 70, 66, 'url(#g)') + `<clipPath id="b"><ellipse cx="110" cy="124" rx="70" ry="66"/></clipPath><g clip-path="url(#b)">` + many(20, (i) => { const a = i / 20 * 6.283; return L(`M${n(110 + Math.cos(a) * 34)} ${n(124 + Math.sin(a) * 32)}Q${n(110 + Math.cos(a + 0.2) * 54)} ${n(124 + Math.sin(a + 0.2) * 50)} ${n(110 + Math.cos(a) * 74)} ${n(124 + Math.sin(a) * 70)}`, k.has('stripe') ? INK.clay : c.dim, k.has('stripe') ? 7 : 3.4); }) + '</g>' + L(turns, c.deep, 4.5) + P('M162 92Q196 90 194 132Q186 150 164 146Q176 118 162 92Z', INK.dusk) + E(184, 108, 9, 9, INK.snow) + E(186, 108, 4.4, 4.4, '#14151a');
  return T(o, 120 - 118 * s, 120 - 124 * s, 0, s);
}
const snail = (k, c) => { const o = P('M24 190Q60 176 100 180L186 172Q198 140 200 118Q212 118 212 136Q212 180 190 194Q100 206 24 190Z', INK.dusk) + L('M200 122l-6 -28M210 122l8 -26', INK.dusk, 5) + E(194, 92, 4, 4, '#14151a') + E(218, 94, 4, 4, '#14151a') + P('M56 182C40 120 72 72 118 72C164 76 172 140 148 180Z', c.g) + L('M148 172C160 116 130 88 104 92C74 98 70 142 98 150C122 154 126 122 106 122', c.deep, 6); return k.has('left') ? T(o, 240, 0, 0, -1, 1) : o; };
const shell = (k, c) => P('M120 194C60 190 28 130 44 92C70 56 170 56 196 92C212 130 180 190 120 194Z', c.g) + many(11, (i) => L(`M120 190Q${76 + i * 9} 130 ${46 + i * 15} ${n(94 - Math.sin(i / 10 * 3.14) * 28)}`, c.dim, 3)) + L('M54 128Q120 160 186 128M68 158Q120 180 172 158', c.lit, 3, 'opacity=".6"') + P('M102 190h36l-6 12h-24Z', c.dim);

// ---------- jointed legs ----------
function trilobite(k, c) {
  const s = k.has('big') ? 1.05 : 0.95;
  const o = many(11, (i) => L(`M${82 - i} ${94 + i * 8}q-26 4 -34 16M${158 + i} ${94 + i * 8}q26 4 34 16`, c.dim, 3.4)) + P('M120 28C70 30 48 66 52 92Q120 104 188 92C192 66 170 30 120 28Z', c.g) + P('M60 92Q120 106 180 92C184 140 160 196 120 212C80 196 56 140 60 92Z', c.dim) + many(12, (i) => { const y = 98 + i * 8.4; const w = 58 - i * i * 0.36; return L(`M${n(120 - w)} ${n(y + 6)}Q${n(120 - w * 0.55)} ${n(y - 2)} ${104 + i * 0.6} ${n(y + 4)}Q120 ${n(y - 3)} ${136 - i * 0.6} ${n(y + 4)}Q${n(120 + w * 0.55)} ${n(y - 2)} ${n(120 + w)} ${n(y + 6)}`, c.lit, 4.4); }) + L('M104 100Q110 160 118 204M136 100Q130 160 122 204', c.deep, 3) + E(120, 64, 21, 27, c.lit) + E(86, 68, k.has('eye') ? 14 : 9, k.has('eye') ? 16 : 11, c.deep) + E(154, 68, k.has('eye') ? 14 : 9, k.has('eye') ? 16 : 11, c.deep) + E(84, 65, 3, 4, INK.snow) + E(152, 65, 3, 4, INK.snow);
  return T(o, 120 - 120 * s, 120 - 118 * s, 0, s);
}
function crab(k, c) {
  const { has, plan } = k;
  if (plan === 'lobster') return many(4, (i) => L(`M${112 + i * 14} 140l${6 + i * 3} 34l12 10`, c.dim, 5)) + P('M16 154Q34 128 60 124L64 150Q42 164 30 180Z', c.dim) + many(5, (i) => E(60 + i * 14, 134 - i * 2, 13, 17, i % 2 ? c.b : c.dim)) + P('M116 108Q160 98 188 122Q176 148 124 146Z', c.g) + L('M184 116Q214 84 236 90M184 120Q214 110 236 124', c.lit, 3) + L('M168 138Q188 152 194 144', c.b, 9) + P('M188 146Q196 116 224 126L208 140L230 142Q216 164 188 146Z', c.b) + eye(180, 112, 4);
  const wide = has('spider') ? 0.72 : has('big') ? 1.06 : 0.95;
  const long = has('spider') ? 1.5 : 1;
  const metal = has('metal');
  const claw = (m) => T(L('M52 6Q78 -4 84 -30', c.b, 13) + P('M74 -30C60 -56 72 -84 98 -84L88 -58L112 -72C120 -50 104 -26 74 -30Z', c.b) + P('M74 -30C66 -44 70 -62 78 -72Q76 -52 86 -34Z', c.lit, 'opacity=".5"'), 120, 128, 0, m, 1);
  let o = [1, -1].map((m) => many(4, (i) => T(L(`M${46 - i * 4} ${12 + i * 8}Q${n((80 + i * 2) * long)} ${n(0 + i * 14)} ${n((92 - i * 8) * long)} ${n(38 + i * 12)}`, i % 2 ? c.dim : c.b, 7), 120, 126, 0, m, 1))).join('');
  o += claw(has('left') ? -1.15 : -0.9) + claw(has('left') ? 0.75 : 0.9);
  o += L('M106 104V88M134 104V88', c.dim, 5) + E(106, 84, 7, 7, '#14151a') + E(134, 84, 7, 7, '#14151a') + E(104, 82, 2.2, 2.2, '#fff') + E(132, 82, 2.2, 2.2, '#fff') + P('M62 130C62 100 90 96 120 96C150 96 178 100 178 130C172 164 146 172 120 172C94 172 68 164 62 130Z', c.g) + (metal ? L('M76 122H164M88 150H152M120 98V170', c.deep, 3) + many(6, (i) => E(82 + i * 15, 112, 2.4, 2.4, c.deep)) + E(120, 136, 11, 11, INK.shoal) : L('M96 122q8 10 0 20M144 122q-8 10 0 20M106 154q14 7 28 0', c.dim, 4));
  return T(o, 120 - 120 * wide, 124 - 124 * wide + 4, 0, wide);
}
function shrimp(k, c) {
  const { has } = k;
  if (has('anomalo')) return P('M14 128Q50 80 130 84Q196 88 206 118Q190 148 120 150Q52 152 14 128Z', c.g) + many(9, (i) => P(`M${40 + i * 16} ${138 + Math.sin(i / 3) * 6}q-4 24 -20 30q-2 -20 4 -32Z`, i % 2 ? c.b : c.dim)) + L('M200 122Q236 130 226 164Q214 174 208 160M192 130Q218 146 206 176Q194 182 190 168', c.dim, 9) + E(178, 92, 12, 12, c.dim) + E(178, 90, 8, 8, '#14151a') + P('M20 124L2 96L30 106L6 82L44 98Z', c.dim);
  const s = has('tiny') ? 0.75 : 0.95;
  const o = L('M180 82Q216 60 236 70M182 88Q220 90 234 112', c.dim, 2.8) + many(6, (i) => L(`M${152 - i * 15} ${124 + i * 4}q4 22 -8 34`, c.dim, 4)) + P('M190 88C166 62 122 70 92 96C66 120 50 150 28 162L38 180Q80 172 108 142C134 128 170 134 190 108Z', c.g, 'opacity=".92"') + many(6, (i) => L(`M${n(140 - i * 17)} ${n(82 + i * 13)}q12 18 ${8 - i} 40`, c.dim, 3, 'opacity=".7"')) + P('M34 160L4 158L18 172L8 190L42 180Z', c.dim) + E(100, 118, 34, 9, INK.ember, 'opacity=".3" transform="rotate(-38 100 118)"') + eye(182, 86, 6.5);
  return T(o, 120 - 120 * s, 120 - 124 * s, 0, s);
}
function scorpion(k, c) {
  const paddle = k.has('paddle');
  return many(4, (i) => L(`M${112 + i * 12} 146l${-8 + i * 7} 34l${i * 4} 14`, c.dim, 6)) + (paddle ? P('M112 146Q92 176 66 186Q70 166 92 146Z', c.b) + P('M14 122Q44 106 74 118L76 142Q44 146 14 122ZM16 122L-2 108V136Z', c.dim) : L('M70 134C28 140 14 96 40 72C58 58 82 66 80 84', c.b, 12) + P('M72 82q18 -2 14 20q-12 -4 -14 -20Z', INK.ember)) + many(6, (i) => E(72 + i * 13, 134, 12, 14 + i * 1.3, i % 2 ? c.b : c.dim)) + E(156, 134, 22, 19, c.g) + L('M170 126Q196 118 200 98M172 142Q200 148 210 132', c.b, 8) + P('M194 102C180 78 194 62 212 62L206 84L222 74C226 92 214 106 194 102Z', c.b) + P('M204 136C196 118 208 106 222 110L216 122L232 120C230 134 220 142 204 136Z', c.dim) + eye(162, 126, 4);
}
const horseshoe = (k, c) => L('M46 148L4 176', c.deep, 6) + P('M92 100L40 128L48 160L92 158Z', c.dim) + many(5, (i) => L(`M${52 + i * 8} ${150 + i}l-8 10`, c.deep, 3)) + P('M84 160C76 96 130 62 180 82C224 100 228 140 212 164Q150 176 84 160Z', c.g) + L('M110 150C112 116 146 96 178 104', c.dim, 4) + eye(150, 112, 4.4) + many(4, (i) => L(`M${120 + i * 20} 168l-4 24`, c.dim, 5));
function barnacle(k, c) {
  if (k.has('goose')) return L('M70 20Q90 60 80 104M150 18Q140 50 150 96M112 14V70', INK.umber, 15) + [[80, 112, 0], [150, 104, 6], [112, 82, -4]].map(([x, y, r]) => T(P('M0 -14C-26 0 -26 44 4 70C28 44 26 4 0 -14Z', INK.bone) + L('M0 -10V64M-16 14Q0 26 16 14', INK.soot, 3) + L('M4 66q-6 14 -14 16M4 66q0 14 -2 20M4 66q8 12 14 14', c.dim, 3), x, y, r)).join('');
  return [[70, 196, 0.9], [176, 198, 0.8], [122, 200, 1.35]].map(([x, y, z]) => T(many(6, (i) => L(`M${-12 + i * 5} -76Q${-26 + i * 10} -104 ${-34 + i * 14} -98`, INK.dusk, 2.6)) + P('M-42 0L-20 -72L0 -80L20 -72L42 0Z', c.g) + L('M-20 0L-10 -72M20 0L10 -72M0 0V-60', c.dim, 3) + P('M-18 -70L0 -80L18 -70L0 -58Z', c.deep), x, y, 0, z)).join('');
}
function bug(k, c) {
  const { has } = k;
  const wasp = has('wasp') || has('bee');
  if (has('stick')) return L('M30 176L196 74', c.b, 8) + L('M70 152l-30 -40M70 152l20 44M112 126l-26 -52M112 126l30 48M154 100l-14 -58M154 100l46 28M196 74l30 -30M196 74l34 -8', c.dim, 4) + eye(192, 74, 3);
  if (has('skate')) return P('M10 178Q120 158 230 178V206H10Z', INK.sea) + L('M112 122Q60 92 20 172M124 122Q90 160 74 176M130 122Q180 92 224 172M126 124Q158 158 170 176', c.dim, 4.5) + E(120, 122, 40, 9, c.g) + E(162, 118, 11, 9, c.b) + eye(166, 115, 4) + many(4, (i) => E([20, 74, 170, 224][i], 175, 14, 3, INK.ice, 'opacity=".7"'));
  if (has('tiny')) return L('M60 150Q30 170 26 200M66 154Q50 176 56 200', c.dim, 5) + many(3, (i) => L(`M${112 + i * 20} 152l${i * 4} 40`, c.dim, 6)) + E(86, 134, 42, 34, c.g) + E(140, 122, 30, 28, c.b) + E(172, 108, 24, 22, c.b) + L('M184 94Q204 64 224 74M178 90Q188 56 206 50', c.dim, 5) + eye(178, 104, 5.5) + many(4, (i) => L(`M${60 + i * 16} 104q4 -10 0 -16`, c.dim, 3));
  const waist = wasp || has('ant');
  let o = many(3, (i) => L(`M${120 + i * 12} 142q${-20 + i * 18} 16 ${-26 + i * 22} 54M${126 + i * 11} 142q${-6 + i * 14} 18 ${-6 + i * 18} 52`, i % 2 ? c.dim : c.deep, 5));
  o += E(waist ? 68 : 78, waist ? 140 : 132, has('ant') && has('big') ? 46 : waist ? 36 : 46, has('ant') && has('big') ? 40 : 25, c.g, 'transform="rotate(-14 70 138)"');
  if (wasp) o += L('M52 122l10 40M68 116l10 42M86 114l6 34', INK.soot, 7) + (has('bee') ? '' : P('M34 150L16 160L36 158Z', INK.soot));
  if (has('pale')) o += many(5, (i) => L(`M${50 + i * 13} ${116 - i}q6 16 0 32`, c.dim, 3));
  o += (waist ? L('M100 134L116 128', c.dim, 7) : '') + E(134, 122, 26, 20, wasp ? (has('bee') ? INK.umber : c.dim) : c.b) + (has('shag') ? many(12, (i) => L(`M${114 + i * 4} ${106 + Math.abs(i - 6)}l-2 -10`, INK.glow, 4)) : '');
  if (wasp) o += P('M126 108Q74 28 40 50Q50 92 118 116Z', INK.foam, 'opacity=".75"') + P('M132 106Q116 34 86 26Q84 74 124 112Z', INK.ice, 'opacity=".7"');
  o += E(174, 114, 21, 19, c.b) + L('M184 100Q200 72 220 78M178 98Q186 66 204 58', c.dim, 4) + P(`M190 118q${has('ant') || has('pale') ? 24 : 12} 2 ${has('ant') || has('pale') ? 20 : 10} 14q-14 0 -20 -6Z`, INK.umber) + E(181, 110, 6.5, 8, '#14151a') + E(179, 107, 2, 2.4, '#fff');
  return o;
}
function beetle(k, c) {
  const { has } = k;
  if (has('roll')) return many(7, (i) => L(`M${62 + i * 18} 160l-4 26`, c.dim, 5)) + P('M36 164C40 100 92 80 130 84C178 90 206 122 206 162Q120 178 36 164Z', c.g) + many(7, (i) => L(`M${62 + i * 20} ${n(98 - Math.sin(i / 6 * 3.14) * 12)}q14 34 4 70`, c.dim, 4)) + L('M198 142Q222 130 232 142', c.dim, 4) + eye(194, 146, 3.6);
  const oar = has('oar') || has('dive');
  let o = (oar ? L('M96 150Q60 186 36 178M140 152Q150 192 126 206', c.dim, 9) : '') + many(3, (i) => L(`M${82 + i * 34} 148l${-16 + i * 14} 32l${-6 + i * 8} 18`, c.deep, 7));
  if (has('snout')) o += L('M186 128Q214 134 222 158', c.dim, 9);
  o += E(182, 128, 21, 18, c.dim) + P('M146 92Q178 96 180 130Q176 150 146 152Z', c.b) + P('M30 146C32 96 92 74 152 88Q160 120 152 154C104 166 52 164 30 146Z', c.g) + L('M34 140Q90 116 156 122', c.deep, 3) + L('M56 104Q90 84 130 86', c.rim, 5, 'opacity=".55"');
  if (has('spots')) o += [[68, 116], [104, 104], [138, 106], [80, 144], [122, 140]].map(([x, y]) => E(x, y, 10, 8, INK.soot)).join('');
  if (has('horn')) o += v2(k) ? L('M196 120Q236 92 226 64M200 126Q240 122 238 92M216 98l14 6', INK.umber, 7) : L('M192 116Q208 84 192 62', INK.umber, 8);
  if (has('glow')) o += E(34, 146, 24, 20, INK.glow, 'opacity=".45"') + E(38, 146, 13, 11, INK.glow);
  if (has('point')) o += P('M120 90L146 60L160 100Z', c.dim);
  o += L('M192 116Q208 98 224 102', c.dim, 3.5) + eye(188, 124, 4.6);
  return has('dive') ? T(o, 0, -10) + E(24, 160, 8, 8, INK.ice, 'opacity=".7"') + E(12, 138, 5, 5, INK.ice, 'opacity=".7"') : o;
}
const v2 = (k) => k.v('horn') === 2;
function dragonfly(k, c) {
  const s = k.has('big') ? 1.05 : 0.95;
  const wing = (d) => P(d, INK.ice, 'opacity=".72"') + L(d, c.dim, 2);
  const o = wing('M146 112Q110 30 46 26Q60 78 134 122Z') + wing('M154 108Q160 28 206 10Q214 64 166 114Z') + wing('M142 120Q86 78 22 88Q56 124 132 130Z') + wing('M162 116Q196 66 236 62Q224 104 170 124Z') + L('M144 126L22 200', c.b, 9) + many(7, (i) => L(`M${n(122 - i * 15)} ${n(134 + i * 9)}l5 8`, c.deep, 3)) + E(156, 118, 19, 15, c.g, 'transform="rotate(-30 156 118)"') + E(178, 100, 15, 14, c.dim) + E(184, 92, 9, 10, INK.ember) + E(188, 106, 8, 9, INK.ember) + L('M160 130l8 24M152 132l0 24M168 126l16 18', c.deep, 3.4);
  return T(o, 120 - 120 * s, 120 - 118 * s, 0, s);
}
function hopper(k, c) {
  const { has } = k;
  if (has('mantis')) return L('M96 166l-20 34M112 164l0 36M80 168l-34 28', c.dim, 5) + P('M26 190C40 150 84 130 118 140L112 166Q70 178 26 190Z', c.g) + L('M112 150Q144 122 150 84', c.b, 13) + L('M146 92Q188 92 184 122Q180 138 160 124M142 100Q170 118 156 142', c.b, 8) + P('M132 66L182 58L160 90Z', c.b) + E(138, 66, 9, 10, INK.glow) + E(176, 62, 9, 10, INK.glow) + L('M152 60Q150 30 128 22M160 58Q176 30 198 28', c.dim, 3);
  return L('M150 148l6 48M170 146l18 48M130 150l-8 46', c.dim, 6) + P('M20 156C52 126 116 112 168 116C190 124 188 148 164 156C120 164 60 164 20 156Z', c.g) + P('M36 142C76 108 130 104 160 118C130 140 80 148 36 142Z', c.dim) + L('M112 148L64 74', c.b, 15) + L('M64 74L36 194h18', c.b, 7) + E(182, 122, 20, 24, c.b) + L('M190 102Q214 70 236 76M184 100Q198 58 222 50', c.dim, 3) + eye(188, 114, 6) + L('M186 138q8 2 12 -2', c.deep, 2.4);
}
const fly = (k, c) => many(3, (i) => L(`M${112 + i * 14} 148q${-14 + i * 14} 16 ${-20 + i * 20} 48`, c.deep, k.has('thin') ? 3 : 5)) + E(84, 136, k.has('thin') ? 44 : 40, k.has('thin') ? 9 : 26, c.g, 'transform="rotate(-12 84 136)"') + P('M124 118Q70 50 26 72Q40 118 116 130Z', INK.foam, 'opacity=".72"') + P('M130 114Q110 40 70 36Q72 88 120 122Z', INK.ice, 'opacity=".6"') + E(134, 126, 26, 23, c.b) + E(170, 122, 22, 21, c.dim) + E(177, 116, 14, 15, INK.ember) + E(173, 111, 4, 5, INK.dusk) + (k.has('thin') ? L('M186 132L222 166', c.deep, 3) : L('M182 138l6 16', c.dim, 6));
function butterfly(k, c) {
  const s = k.has('big') ? 1.04 : k.has('thick') ? 0.9 : 0.96;
  const half = (m) => T(P('M4 0C30 -76 92 -92 108 -66C116 -34 70 6 8 14Z', c.g) + P('M6 12C60 6 94 26 84 58C68 86 26 74 6 28Z', c.lit) + L('M6 4Q56 -34 96 -64M8 8Q60 -12 104 -38M10 22Q46 32 74 60', c.deep, 2.6) + L('M22 -46C46 -82 92 -92 108 -66C114 -44 98 -22 76 -8', c.deep, 7) + E(92, -58, 6, 6, INK.snow) + E(76, -72, 4, 4, INK.snow) + E(64, 46, 9, 9, c.deep) + E(64, 46, 4, 4, INK.glow), 120, 116, 0, m, 1);
  return T(half(1) + half(-1) + E(120, 124, k.has('thick') ? 13 : 7, 40, INK.umber) + E(120, 82, 9, 9, INK.umber) + L(k.has('thick') ? 'M116 76Q92 44 74 54M124 76Q148 44 166 54' : 'M116 76Q100 40 82 36M124 76Q140 40 158 36', INK.umber, k.has('thick') ? 6 : 3) + (k.has('thick') ? '' : E(82, 36, 4, 4, INK.umber) + E(158, 36, 4, 4, INK.umber)), 120 - 120 * s, 120 - 116 * s, 0, s);
}
function spider(k, c) {
  const s = k.has('big') ? 1.04 : k.has('tick') ? 0.85 : 0.96;
  const o = [1, -1].map((m) => many(4, (i) => T(L(`M10 ${-6 + i * 9}Q${50 + i * 4} ${-70 + i * 30} ${96 - Math.abs(i - 1.5) * 8} ${-34 + i * 34}l6 ${14 + i * 4}`, i % 2 ? c.b : c.dim, 6.5), 120, 118, 0, m, 1))).join('') + E(120, 156, 36, 40, c.g) + (k.has('stripe') ? L('M106 130Q120 160 106 188M134 130Q120 160 134 188', c.deep, 4) : P('M120 128l10 18l-10 14l-10 -14ZM120 164l8 12l-8 12l-8 -12Z', c.lit)) + E(120, 108, 25, 23, c.b) + (k.has('bigeye') ? E(110, 98, 9, 9, '#14151a') + E(130, 98, 9, 9, '#14151a') + E(107, 95, 3, 3, '#fff') + E(127, 95, 3, 3, '#fff') : many(6, (i) => E(106 + (i % 3) * 14, 98 + Math.floor(i / 3) * 9, 3.6, 3.6, '#14151a'))) + L('M112 86l-4 -14M128 86l4 -14', c.dim, 6);
  return T(o, 120 - 120 * s, 120 - 124 * s, 0, s);
}
function worm(k, c) {
  const { has } = k;
  const d = 'M22 170C50 110 86 110 108 142S172 176 188 114Q194 88 212 82';
  if (has('flat')) return P('M20 150C40 96 90 128 124 108C160 86 206 96 222 126C206 170 160 140 122 160C82 182 34 188 20 150Z', c.g) + L('M36 150Q80 146 124 134T206 122', c.lit, 5, 'opacity=".6"') + eye(202, 116, 4) + eye(212, 124, 4);
  if (has('fat')) return P('M26 160C26 118 70 104 124 106C182 108 214 128 212 156C206 188 60 200 26 160Z', c.g) + many(14, (i) => P(`M${42 + (i * 37) % 150} ${116 + (i * 13) % 34}l5 -13l7 12Z`, c.dim)) + many(6, (i) => L(`M208 ${140 + i * 4}q16 ${-14 + i * 6} 22 ${-8 + i * 7}`, INK.dusk, 4));
  const w = has('big') ? 34 : 25;
  return (has('legs') ? many(17, (i, f) => { const x = 26 + f * 172; const y = 142 + Math.sin(f * 6.6 + 3.5) * 26; return L(`M${n(x)} ${n(y)}l${i % 2 ? 7 : -4} ${w - 1}`, c.deep, 4); }) : '') + L(d, c.dim, w + 3) + L(d, c.b, w) + L(d, c.dim, w, 'stroke-dasharray="2 10" style="stroke-linecap:butt" opacity=".7"') + E(214, 80, w * 0.62, w * 0.56, c.b) + eye(218, 76, 3.4) + (has('legs') ? L('M220 70Q232 50 238 54', c.dim, 4) : '');
}
const star = (k, c) => P(many(5, (i) => { const p = (a, r) => `${n(120 + Math.cos(a) * r)} ${n(124 + Math.sin(a) * r)}`; const a = -1.571 + i * 1.2566; return `${i ? 'L' : 'M'}${p(a - 0.16, 88)}Q${p(a, 104)} ${p(a + 0.16, 88)}L${p(a + 0.628, 36)}`; }) + 'Z', c.g, `stroke="${c.b}" stroke-width="8" stroke-linejoin="round"`) + many(5, (i) => { const a = -1.571 + i * 1.2566; return many(6, (j) => E(120 + Math.cos(a) * (14 + j * 13), 124 + Math.sin(a) * (14 + j * 13), 4.4 - j * 0.4, 4.4 - j * 0.4, c.rim)); });
const urchin = (k, c) => many(34, (i) => { const a = i / 34 * 6.283; return L(`M${n(120 + Math.cos(a) * 46)} ${n(130 + Math.sin(a) * 40)}L${n(120 + Math.cos(a) * (84 + (i % 3) * 9))} ${n(130 + Math.sin(a) * (74 + (i % 3) * 8))}`, i % 2 ? c.dim : c.b, 5); }) + E(120, 130, 54, 47, c.g) + many(5, (i) => L(`M120 ${88}Q${80 + i * 20} 130 120 174`, c.rim, 2.6, 'opacity=".5"'));

// ---------- soft things ----------
function jelly(k, c) {
  const { has } = k;
  if (has('comb')) return P('M120 24C74 34 58 110 78 168Q120 202 162 168C182 110 166 34 120 24Z', c.g, 'opacity=".8"') + many(6, (i) => L(`M120 30Q${66 + i * 22} 100 ${88 + i * 13} 176`, [INK.petal, INK.glow, INK.shoal, INK.ice, INK.flame, INK.petal][i], 4.4, 'stroke-dasharray="3 6"')) + L('M100 178Q70 200 78 230M140 178Q168 200 158 230', c.dim, 3);
  if (has('float')) return many(9, (i) => L(`M${78 + i * 11} 126q${i % 2 ? 14 : -14} 34 0 60t${i % 2 ? -6 : 6} 44`, i % 2 ? c.dim : INK.sky, 4)) + many(6, (i) => E(84 + i * 15, 134, 10, 13, c.dim)) + P('M40 122C52 70 128 34 184 62Q196 92 204 122Q120 140 40 122Z', c.g) + L('M62 104C84 72 136 54 178 70', c.rim, 6, 'opacity=".7"') + P('M0 122Q60 114 120 122T240 122V132Q180 128 120 134T0 132Z', INK.foam, 'opacity=".55"');
  const s = has('big') ? 1.05 : 0.95;
  const bell = has('box') ? 'M70 118C62 60 88 34 120 34C152 34 178 60 170 118Z' : 'M46 112C46 58 82 30 120 30C158 30 194 58 194 112Q184 126 170 112Q158 128 146 114Q134 130 120 114Q106 130 94 114Q82 128 70 112Q56 126 46 112Z';
  const o = many(has('box') ? 4 : 11, (i) => { const x = has('box') ? 74 + i * 31 : 62 + i * 11.6; return L(`M${n(x)} 112C${n(x + (i % 2 ? 14 : -14))} 146 ${n(x + (i % 2 ? -12 : 12))} 176 ${n(x + (i % 3) * 5 - 5)} ${206 + (i % 3) * 8}`, i % 2 ? c.dim : c.lit, has('box') ? 5 : 3); }) + many(3, (i) => L(`M${106 + i * 14} 112q${i % 2 ? 12 : -10} 30 0 62`, c.lit, 9, 'opacity=".75"')) + P(bell, c.g, 'opacity=".93"') + E(98, 62, 18, 12, '#fff', 'opacity=".28" transform="rotate(-24 98 62)"') + many(5, (i) => L(`M120 42Q${84 + i * 18} 70 ${64 + i * 28} 108`, c.lit, 2.4, 'opacity=".5"'));
  return has('left') ? T(o, 240 - 6, 4, 0, -s, s) : T(o, 120 - 120 * s, 120 - 118 * s, 0, s);
}
function coral(k, c) {
  if (k.has('brain')) return P('M24 200C14 130 60 76 122 76C186 78 226 132 216 200Z', c.g) + many(7, (i) => L(`M${40 + i * 6} ${190 - i * 17}q14 -13 28 0t28 0t28 0t28 0t${28 - i * 6} 0`, c.dim, 6));
  if (k.has('soft')) return P('M80 200C76 160 84 128 92 116H148C158 128 164 160 160 200Z', c.dim) + many(17, (i) => { const a = -3.0 + i * 0.178; return L(`M${n(120 + Math.cos(a) * 28)} 116Q${n(120 + Math.cos(a) * 60)} ${n(94 + Math.sin(a) * 30)} ${n(120 + Math.cos(a) * 82)} ${n(104 + Math.sin(a) * 70)}`, i % 2 ? c.b : c.lit, 9); }) + E(120, 116, 30, 11, c.deep);
  const twig = (x, y, a, len, w) => { if (w < 5) return ''; const [x1, y1] = [x + Math.cos(a) * len, y + Math.sin(a) * len]; return L(`M${n(x)} ${n(y)}L${n(x1)} ${n(y1)}`, w > 11 ? c.dim : c.b, w) + E(x1, y1, w * 0.62, w * 0.62, c.lit) + twig(x1, y1, a - 0.45, len * 0.76, w * 0.74) + twig(x1, y1, a + 0.42, len * 0.72, w * 0.74); };
  return twig(120, 204, -1.57, 46, 21) + twig(112, 200, -2.35, 40, 15) + twig(128, 200, -0.8, 40, 15);
}
function sponge(k, c) {
  const { has } = k;
  if (has('glass')) return P('M84 204C96 150 66 90 86 40Q120 24 154 40C174 90 144 150 156 204Z', mix(c.b, '#fff', 0.3), 'opacity=".5"') + many(8, (i) => L(`M${88 + i * 9.5} 38Q${76 + i * 13} 110 ${88 + i * 9} 202`, '#fff', 1.8, 'opacity=".85"')) + many(12, (i) => L(`M84 ${50 + i * 13}q36 12 72 0`, '#fff', 1.6, 'opacity=".7"')) + E(120, 38, 34, 9, c.dim) + many(6, (i) => L(`M${96 + i * 9} 202q-4 10 -8 16`, INK.snow, 2));
  const cup = (x, y, w, t) => P(`M${x - w * 0.5} ${y}C${x - w * 1.05} ${y - t * 0.5} ${x - w} ${y - t * 0.8} ${x - w * 0.8} ${y - t}H${x + w * 0.8}C${x + w} ${y - t * 0.8} ${x + w * 1.05} ${y - t * 0.5} ${x + w * 0.5} ${y}Z`, c.g) + E(x, y - t, w * 0.8, w * 0.24, c.deep) + many(12, (i) => E(x - w * 0.6 + (i * 17) % (w * 1.2), y - 12 - (i * 29) % (t - 24), 3.4, 4, c.dim)) + (has('reef') ? many(5, (i) => L(`M${n(x - w * 0.55 + i * w * 0.27)} ${y - t + 6}L${n(x - w * 0.36 + i * w * 0.18)} ${y - 4}`, c.dim, 3)) : '');
  return has('big') ? cup(120, 204, 72, 150) : cup(66, 204, 28, 84) + cup(180, 204, 26, 70) + cup(122, 206, 38, 148);
}
function cell(k, c) {
  const { has } = k;
  let o = '';
  if (has('arms')) o += many(11, (i) => { const a = i / 11 * 6.283; return L(`M${n(120 + Math.cos(a) * 44)} ${n(120 + Math.sin(a) * 40)}Q${n(120 + Math.cos(a + 0.4) * 78)} ${n(120 + Math.sin(a + 0.4) * 74)} ${n(120 + Math.cos(a) * 104)} ${n(120 + Math.sin(a) * 96)}`, c.b, 9); });
  if (has('spike')) o += many(20, (i) => { const a = i / 20 * 6.283; return L(`M${n(120 + Math.cos(a) * 60)} ${n(120 + Math.sin(a) * 56)}L${n(120 + Math.cos(a) * 92)} ${n(120 + Math.sin(a) * 86)}`, c.dim, 4); });
  o += has('glass') ? E(120, 120, 80, 80, c.g) + many(18, (i) => L(`M120 120L${n(120 + Math.cos(i * 0.349) * 74)} ${n(120 + Math.sin(i * 0.349) * 74)}`, c.rim, 2.4)) + E(120, 120, 50, 50, 'none', `stroke="${c.rim}" stroke-width="4"`) + E(120, 120, 76, 76, 'none', `stroke="${INK.snow}" stroke-width="5"`) : P('M120 42C172 38 206 78 198 128C194 176 150 204 108 196C60 190 34 150 42 108C50 66 82 44 120 42Z', c.g, `stroke="${c.lit}" stroke-width="6"`) + E(136, 112, has('nested') ? 30 : 22, has('nested') ? 27 : 18, c.deep) + E(142, 106, 9, 8, c.lit) + many(has('nested') ? 5 : 12, (i) => (has('nested') ? E([80, 96, 160, 126, 76][i], [100, 156, 158, 172, 136][i], 15, 8, INK.ember, `transform="rotate(${i * 37} ${[80, 96, 160, 126, 76][i]} ${[100, 156, 158, 172, 136][i]})"`) : E(66 + (i * 37) % 104, 74 + (i * 29) % 100, 4, 4, c.rim)));
  return o;
}
const rod = (k, c) => (k.has('curl') ? L('M16 150C36 60 60 200 84 120S132 180 156 100S200 160 226 70', c.dim, 17) + L('M16 150C36 60 60 200 84 120S132 180 156 100S200 160 226 70', c.b, 13) : [[88, 86, -24], [160, 150, 30], [74, 176, 12]].map(([x, y, r], i) => T(L('M-40 6q-24 10 -34 -4t-26 6', c.dim, 3) + `<rect x="-44" y="-20" width="88" height="40" rx="20" fill="url(#g)" stroke="${c.lit}" stroke-width="4"/>` + L('M-22 0q10 -10 20 0t20 0', c.deep, 4) + E(28, -4, 5, 5, c.rim), x, y, r, 1 - i * 0.12)).join(''));
function mat(k, c) {
  const base = P('M8 176C40 150 80 166 118 154C160 142 200 162 232 150V206H8Z', c.dim) + P('M8 188C60 170 120 184 232 170V208H8Z', c.b);
  if (k.has('veil')) return base + many(6, (i) => P(`M${28 + i * 34} 186C${10 + i * 34} 130 ${46 + i * 34} 110 ${26 + i * 34} ${62 + (i % 3) * 16}C${64 + i * 34} 84 ${50 + i * 34} 140 ${52 + i * 34} 186Z`, i % 2 ? c.b : c.lit, 'opacity=".88"'));
  return base + many(24, (i) => { const x = 14 + i * 9.2; const t = 58 + (i * 31) % 50; return L(`M${n(x)} 184q${i % 2 ? 11 : -11} ${-t / 2} ${(i % 3) * 5 - 5} ${-t}`, i % 3 ? c.b : c.lit, 5.5); }) + (k.has('glow') ? many(14, (i) => E(22 + (i * 47) % 200, 96 + (i * 23) % 70, 11, 11, INK.glow, 'opacity=".22"') + E(22 + (i * 47) % 200, 96 + (i * 23) % 70, 3.6, 3.6, INK.glow)) : '');
}
function fungus(k, c) {
  const { has } = k;
  if (has('tower')) return P('M92 204C100 140 88 70 104 34Q120 18 136 34C152 70 140 140 148 204Z', c.g) + many(6, (i) => L(`M${100 + i * 8} ${44 + (i % 2) * 8}Q${98 + i * 8} 120 ${100 + i * 8} 198`, c.dim, 3));
  if (has('shelf')) return P('M150 0H232V206H158Q140 100 150 0Z', INK.umber) + L('M176 10Q166 100 180 200M206 10Q200 100 208 200', '#4b3328', 4) + [[56, 1], [104, 1.25], [156, 1.05]].map(([y, z]) => T(P('M0 0C-66 -34 -104 -18 -104 6Q-60 24 0 20Z', c.g) + L('M-96 8Q-56 22 -4 17', INK.bone, 6), 158, y, 0, z * 0.9)).join('');
  if (has('crawl')) return many(9, (i) => { const a = -3.1 + i * 0.39; return L(`M120 170C${n(120 + Math.cos(a) * 40)} ${n(168 + Math.sin(a) * 40)} ${n(120 + Math.cos(a) * 66)} ${n(176 + Math.sin(a) * 80)} ${n(120 + Math.cos(a) * 104)} ${n(180 + Math.sin(a) * 118)}`, i % 2 ? c.b : c.dim, 9) + E(120 + Math.cos(a) * 104, 180 + Math.sin(a) * 118, 10, 8, c.lit) + L(`M${n(120 + Math.cos(a) * 60)} ${n(174 + Math.sin(a) * 70)}l${n(Math.cos(a + 0.7) * 34)} ${n(Math.sin(a + 0.7) * 34)}`, c.b, 6); }) + P('M60 184C64 146 176 144 182 184Q120 204 60 184Z', c.g);
  const cap = (x, y, s, puff) => T(L('M0 0Q-6 -40 0 -84', INK.bone, 17) + (puff ? E(0, -100, 48, 42, c.g) + many(8, (i) => E(-28 + (i * 17) % 58, -122 + (i * 13) % 40, 4, 4, c.dim)) : P('M-58 -76C-54 -126 -20 -140 2 -140C30 -138 58 -120 60 -76Q0 -60 -58 -76Z', c.g) + L('M-46 -76Q0 -64 48 -76', c.dim, 4) + E(-20, -110, 9, 6, INK.snow, 'opacity=".75"') + E(18, -118, 7, 5, INK.snow, 'opacity=".75"') + E(34, -92, 6, 4, INK.snow, 'opacity=".75"')), x, y, 0, s);
  return (has('glow') ? E(120, 96, 104, 88, INK.glow, 'opacity=".2"') : '') + cap(180, 204, 0.62, has('puff')) + cap(56, 206, 0.52, has('puff')) + cap(118, 208, 1.12, has('puff'));
}

// ---------- green ----------
function tree(k, c) {
  const { has } = k;
  const trunk = (w, ink = INK.umber) => P(`M${120 - w} 206C${120 - w * 0.6} 160 ${120 - w * 0.6} 130 ${120 - w * 0.4} 96H${120 + w * 0.4}C${120 + w * 0.6} 130 ${120 + w * 0.6} 160 ${120 + w} 206Z`, ink);
  if (has('conifer')) return trunk(9, k.ink === 'clay' ? INK.clay : INK.umber) + many(5, (i) => P(`M120 ${14 + i * 30}L${88 - i * 9} ${74 + i * 30}Q120 ${64 + i * 30} ${152 + i * 9} ${74 + i * 30}Z`, i % 2 ? mix(INK.moss, '#10131f', 0.15) : INK.moss)) + L('M112 38L96 66M106 74l-22 26M100 110l-26 24', INK.sprout, 3, 'opacity=".45"');
  if (has('palm')) return L('M116 206Q108 140 124 80', INK.umber, 15) + many(9, (i) => { const a = -3.3 + i * 0.44; return P(`M124 78Q${n(124 + Math.cos(a) * 50)} ${n(56 + Math.sin(a) * 50)} ${n(124 + Math.cos(a) * 100)} ${n(96 + Math.sin(a) * 66)}Q${n(124 + Math.cos(a) * 48)} ${n(78 + Math.sin(a) * 34)} 124 78Z`, i % 2 ? c.b : c.dim); }) + E(118, 84, 7, 7, INK.umber) + E(130, 86, 7, 7, INK.umber);
  if (has('scale')) return L('M120 206V90M120 110Q112 84 80 66M120 110Q130 84 162 64M120 92V56', c.dim, 15) + many(14, (i) => L(`M112 ${200 - i * 8}l16 -8M128 ${200 - i * 8}l-16 -8`, c.deep, 2)) + [[78, 58], [164, 56], [120, 46]].map(([x, y]) => many(9, (i) => L(`M${x} ${y}q${-34 + i * 8} -14 ${-40 + i * 10} ${8 - Math.abs(i - 4) * -4}`, i % 2 ? c.b : INK.sprout, 4))).join('');
  if (has('gnarl')) return L('M120 206C100 160 140 140 112 104C100 84 130 70 124 40M116 130Q84 118 62 128M120 100Q160 92 176 62M112 84Q90 70 84 46', INK.clay, 17) + L('M118 200C102 160 136 138 112 104', INK.bone, 4, 'opacity=".6"') + [[60, 122], [178, 56], [82, 40], [126, 32]].map(([x, y]) => E(x, y, 27, 15, INK.moss)).join('');
  const birch = has('birch');
  const many3 = [[64, 0.8], [176, 0.86], [120, 1]];
  if (birch) return many3.map(([x, s]) => T(L('M0 0V-150', INK.snow, 13) + many(7, (i) => L(`M-5 ${-14 - i * 19}h7`, INK.soot, 3)) + many(7, (i) => E(-24 + (i * 19) % 50, -168 + (i * 23) % 70, 23, 19, i % 2 ? INK.glow : INK.flame)), x, 206, 0, s)).join('') + L('M20 206Q120 226 220 206', INK.umber, 5);
  if (has('fig')) return many(8, (i) => L(`M${72 + i * 14} 206Q${100 + i * 5} 150 ${106 + i * 4} 90`, i % 2 ? INK.umber : INK.clay, 8)) + many(9, (i) => E(48 + (i * 41) % 150, 44 + (i * 19) % 52, 36, 27, i % 2 ? c.b : c.dim)) + many(8, (i) => E(50 + (i * 47) % 146, 48 + (i * 23) % 56, 5, 5, INK.plum));
  if (has('acacia')) return L('M118 206Q124 150 116 116M118 140Q90 110 62 96M118 132Q150 108 182 92', INK.umber, 11) + E(74, 82, 58, 17, c.b) + E(164, 78, 58, 18, c.dim) + E(118, 62, 66, 18, c.lit);
  return trunk(13) + many(9, (i) => E(54 + (i * 43) % 134, 46 + (i * 29) % 70, 38, 32, has('fan') ? (i % 2 ? INK.glow : INK.ochre) : i % 3 ? c.b : c.dim)) + many(6, (i) => E(60 + (i * 53) % 110, 40 + (i * 19) % 50, 14, 9, c.lit, 'opacity=".5"'));
}
const fern = (k, c) => many(7, (i) => { const a = -2.75 + i * 0.4; const [x, y] = [120 + Math.cos(a) * 108, 200 + Math.sin(a) * 160]; const cx = 120 + Math.cos(a) * 40; const cy = 200 + Math.sin(a) * 130; return L(`M120 204Q${n(cx)} ${n(cy)} ${n(x)} ${n(y)}`, c.dim, 4) + many(9, (j) => { const t = 0.16 + j * 0.09; const u = 1 - t; const px = u * u * 120 + 2 * u * t * cx + t * t * x; const py = u * u * 204 + 2 * u * t * cy + t * t * y; const w = 20 * (1.1 - t); return E(px, py, w, 5, j % 2 ? c.b : c.lit, `transform="rotate(${n(a * 57.3 + 60)} ${n(px)} ${n(py)})"`) + E(px, py, w, 5, c.b, `transform="rotate(${n(a * 57.3 - 60)} ${n(px)} ${n(py)})"`); }); });
const moss = (k, c) => P('M16 206C16 150 70 130 120 132C174 134 224 152 224 206Z', c.g) + many(24, (i) => L(`M${24 + i * 8.4} ${n(188 - Math.sin(i / 23 * 3.14) * 50)}q${i % 2 ? 4 : -4} -14 0 -24`, i % 2 ? c.b : c.lit, 6)) + many(7, (i) => L(`M${46 + i * 25} ${n(168 - Math.sin(i / 6 * 3.14) * 32)}q5 -34 -2 -56`, INK.ember, 3) + E(44 + i * 25, n(110 - Math.sin(i / 6 * 3.14) * 32), 5, 9, INK.clay));
function flower(k, c) {
  const { has } = k;
  const petals = has('daisy') ? 18 : has('lily') ? 13 : has('orchid') ? 5 : 8;
  const r = has('daisy') ? 62 : 58;
  const bloom = many(petals, (i) => { const a = i * 360 / petals; return `<path transform="translate(120 90) rotate(${n(a)})" d="M0 0C${has('daisy') ? -10 : -26} -20 ${has('daisy') ? -9 : -20} -${r} 0 -${r}C${has('daisy') ? 9 : 20} -${r} ${has('daisy') ? 10 : 26} -20 0 0Z" fill="${i % 2 ? c.b : c.lit}"/>`; }) + (has('lily') ? many(8, (i) => `<path transform="translate(120 90) rotate(${i * 45})" d="M0 0C-12 -14 -9 -34 0 -36C9 -34 12 -14 0 0Z" fill="${INK.snow}"/>`) : '') + (has('orchid') ? P('M104 92Q120 78 136 92Q144 128 120 136Q96 128 104 92Z', INK.snow) + E(120, 104, 9, 12, INK.ember) : E(120, 90, has('daisy') ? 22 : 13, has('daisy') ? 20 : 12, has('daisy') ? INK.umber : INK.glow));
  return (has('lily') && k.ink === 'petal' ? P('M0 176H240V240H0Z', INK.sea) + E(70, 184, 58, 14, INK.leaf) + E(184, 190, 46, 12, INK.moss) + T(bloom, 0, 34, 0, 1, 0.9) : L('M120 96Q112 150 120 206', INK.moss, 8) + P('M118 170Q74 158 60 126Q104 128 118 170ZM120 182Q164 172 180 140Q136 142 120 182Z', INK.leaf) + bloom);
}
const grass = (k, c) => many(19, (i) => { const x = 24 + i * 10.6; const t = 90 + (i * 37) % 80; return L(`M${n(x)} 206Q${n(x + (i % 2 ? 6 : -6))} ${206 - t * 0.6} ${n(x + (i % 3 - 1) * 26)} ${206 - t}`, i % 3 ? c.dim : c.b, 5) + (i % 3 === 0 ? (k.has('ear') ? many(7, (j) => E(x - 26 + j * 0.6 + (j % 2 ? 6 : -4), 206 - t + j * 6, 6, 4, INK.glow, `transform="rotate(${j % 2 ? 40 : -40} ${n(x - 24)} ${n(206 - t + j * 6)})"`)) : E(x - 26, 206 - t, 5, 14, c.lit)) : ''); });
const cactus = (k, c) => L('M120 206V48', c.b, 48) + L('M120 150H70Q60 150 60 138V104M120 128H168Q180 128 180 114V80', c.b, 28) + L('M108 200V50M120 204V40M132 200V50M60 138V104M180 114V80', c.dim, 3) + many(18, (i) => L(`M${98 + (i % 3) * 22} ${54 + i * 8}l-5 -4m5 4l5 -4`, INK.bone, 1.8)) + E(120, 26, 15, 9, INK.petal) + E(180, 64, 10, 7, INK.petal);
const kelp = (k, c) => many(5, (i) => { const x = 36 + i * 42; return L(`M${x} 212C${x - 22} 160 ${x + 24} 130 ${x} 84S${x + 14} 40 ${x - 6} 16`, c.dim, 5) + many(8, (j) => P(`M${x + (j % 2 ? 6 : -4)} ${198 - j * 23}q${j % 2 ? 34 : -34} -22 ${j % 2 ? 40 : -40} -44q${j % 2 ? -26 : 26} 4 ${j % 2 ? -40 : 40} 34Z`, (i + j) % 2 ? c.b : c.lit)); });

// ---------- built ----------
function rover(k, c) {
  const { has } = k;
  const wheel = (x) => E(x, 182, 20, 20, INK.soot) + E(x, 182, 9, 9, INK.smoke) + many(6, (i) => L(`M${x} 182L${n(x + Math.cos(i * 1.047) * 17)} ${n(182 + Math.sin(i * 1.047) * 17)}`, INK.ash, 2.4));
  let o = has('sail') ? P('M10 40L118 22L230 44L120 96Z', INK.deep) + L('M46 34L120 90M82 28L158 80M118 22L196 62M40 56L152 28M80 76L196 38', INK.sky, 2) + L('M10 40L118 22L230 44L120 96Z', c.b, 4) + L('M120 92V132', INK.ash, 9) : '';
  if (has('haul')) o += P('M30 96H150L140 140H42Z', INK.umber) + E(64, 94, 18, 13, INK.ash) + E(92, 88, 22, 16, INK.smoke) + E(122, 94, 18, 13, INK.ash);
  if (has('drill')) o += P('M176 128L238 150L176 170Z', INK.smoke) + L('M186 134l4 32M200 139l3 24M214 144l2 14', INK.soot, 3);
  if (has('arm')) o += L('M84 120L62 66L112 40', INK.smoke, 10) + E(62, 66, 8, 8, c.dim) + L('M112 40l18 -10M112 40l20 6', INK.smoke, 6);
  o += `<rect x="38" y="124" width="150" height="42" rx="11" fill="url(#g)"/>` + L('M54 146H120', c.deep, 4) + many(4, (i) => E(136 + i * 11, 146, 3.2, 3.2, i ? c.deep : INK.ember)) + L('M168 124V94', INK.ash, 7) + `<rect x="146" y="70" width="48" height="28" rx="9" fill="${c.dim}"/>` + E(178, 84, 9, 9, INK.shoal) + E(176, 81, 3, 3, '#fff') + E(158, 84, 6, 6, INK.glow);
  return o + wheel(58) + wheel(114) + wheel(170);
}
const walker = (k, c) => L('M90 110L40 84L22 200M106 118L74 100L72 200M134 118L166 100L168 200M150 110L200 84L218 200', INK.smoke, 8) + many(4, (i) => E([40, 74, 166, 200][i], [84, 100, 100, 84][i], 8, 8, c.b)) + P('M80 104Q84 66 120 64Q156 66 160 104Q140 132 120 132Q100 132 80 104Z', c.g) + E(120, 96, 17, 17, INK.shoal) + E(115, 91, 5, 5, '#fff') + L('M120 64V40', INK.ash, 4) + E(120, 38, 5, 5, INK.ember);
const drone = (k, c) => L('M56 82L184 142M184 82L56 142', INK.ash, 8) + many(4, (i) => E([52, 188, 52, 188][i], [76, 76, 140, 140][i], 40, 9, INK.ice, 'opacity=".55"') + E([52, 188, 52, 188][i], [79, 79, 143, 143][i], 7, 6, INK.soot)) + E(120, 112, 38, 27, c.g) + E(120, 116, 14, 14, INK.shoal) + E(115, 111, 4, 4, '#fff') + L('M104 138l-8 26h16M136 138l8 26h-16', INK.ash, 4) + E(150, 100, 4, 4, INK.ember);
const swarm = (k, c) => many(54, (i) => { const a = i * 2.39996; const r = 11 * Math.sqrt(i); const [x, y] = [120 + Math.cos(a) * r * 1.2, 118 + Math.sin(a) * r]; const s = 2.6 + (i % 5) * 0.8; return P(`M${n(x)} ${n(y - s * 1.6)}l${n(s * 1.4)} ${n(s * 0.8)}v${n(s * 1.6)}l${n(-s * 1.4)} ${n(s * 0.8)}l${n(-s * 1.4)} ${n(-s * 0.8)}v${n(-s * 1.6)}Z`, i % 4 ? c.b : INK.shoal); }) + E(120, 118, 26, 24, INK.glow, 'opacity=".25"');

const PLANS = { quad, hop, ape, human, bat, bird, lizard: sprawl, newt: sprawl, croc: sprawl, snake, tortoise, turtle, frog, dino, plesio, fish, ray, whale, seal, seahorse, squid, octopus, ammonite, snail, shell, trilobite, crab, lobster: crab, shrimp, scorpion, horseshoe, barnacle, bug, beetle, dragonfly, hopper, fly, butterfly, spider, worm, star, urchin, jelly, coral, sponge, cell, rod, mat, fungus, tree, fern, moss, flower, grass, cactus, kelp, rover, walker, drone, swarm };
export const plans = Object.keys(PLANS);

const WET = new Set(['fish', 'ray', 'whale', 'seahorse', 'squid', 'ammonite', 'shell', 'trilobite', 'crab', 'lobster', 'shrimp', 'horseshoe', 'barnacle', 'star', 'urchin', 'jelly', 'coral', 'sponge', 'mat', 'kelp', 'plesio', 'turtle', 'cell', 'rod']);
const watery = (k) => WET.has(k.plan) || k.has('sea') || k.has('paddle') || k.plan === 'octopus' && !['land', 'stride', 'swing'].some(k.has);
/** Sky, sea or lamp-black behind it. Cold country is pale, dry country warm. */
function ground(k, t, wet) {
  if (['rover', 'walker', 'drone', 'swarm'].includes(k.plan)) return ['#2c3341', '#5a4f52'];
  if (k.has('angler') || k.has('giant') || k.has('glass') && k.plan === 'sponge') return ['#0f1a2b', '#16324a'];
  if (watery(k)) return t < 6 ? ['#5d8b9c', '#1b3f58'] : ['#4f98a0', '#1a4660'];
  if (t < 0) return ['#8fb0bf', '#dfe6e4'];
  if (wet && wet < 420) return ['#a9bcb6', '#d9b06f'];
  return t > 21 ? ['#8fb7a4', '#6d8f55'] : ['#9dbcc2', '#7f9468'];
}

/** A picture as SVG text. `t` and `wet` are the climate it is used to, for the background and the coat. */
export function drawing(look, { t = 14, wet = 700 } = {}) {
  const k = read(look);
  const c = shades(k.ink);
  c.ink = k.ink;
  const [sky, low] = ground(k, t, wet);
  const turned = k.has('left') && !['fish', 'jelly', 'snail', 'crab'].includes(k.plan);
  const body = (PLANS[k.plan] ?? cell)(k, c);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><defs><linearGradient id="g" x1=".2" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="${c.lit}"/><stop offset=".5" stop-color="${c.b}"/><stop offset="1" stop-color="${c.dim}"/></linearGradient><linearGradient id="g2" x1=".2" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="${mix(INK.ochre, c.b, 0.4)}"/><stop offset="1" stop-color="${mix(INK.umber, c.dim, 0.5)}"/></linearGradient><linearGradient id="s" x2="0" y2="1"><stop offset="0" stop-color="${sky}"/><stop offset="1" stop-color="${low}"/></linearGradient></defs><rect width="240" height="240" fill="url(#s)"/>${watery(k) || k.has('giant') && k.plan === 'squid' ? '' : `<path d="M0 198Q70 188 130 196T240 192V240H0Z" fill="${mix(low, '#2c2a22', 0.35)}"/>`}${turned ? `<g transform="translate(240 0) scale(-1 1)">${body}</g>` : body}</svg>`;
}
const kept = new Map();
/** The same as an address for an image. */
export function beast(look, climate) {
  const key = `${look}|${Math.round((climate?.t ?? 14) / 6)}|${(climate?.wet ?? 700) < 420}`;
  if (!kept.has(key)) kept.set(key, `data:image/svg+xml,${encodeURIComponent(drawing(look, climate))}`);
  return kept.get(key);
}
