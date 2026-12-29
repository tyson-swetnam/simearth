// The instruments. Everything is made on the spot: no samples are loaded.
// A voice is a function of one note: { ctx, out, t, f, d, v, rnd } = context, where to play into,
// start time (s), frequency (Hz), length (s), loudness 0..1 and a random source.

const caches = new WeakMap();
function cached(ctx, key, make) {
  let m = caches.get(ctx);
  if (!m) caches.set(ctx, m = new Map());
  if (!m.has(key)) m.set(key, make());
  return m.get(key);
}
/** A repeatable random source, so a theme always renders the same. */
export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const noise = (ctx) => cached(ctx, 'noise', () => {
  const b = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
  const d = b.getChannelData(0);
  const r = random(7);
  for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
  return b;
});
/** The same with more weight in the bass: each octave down is as loud as the last. */
export const pink = (ctx) => cached(ctx, 'pink', () => {
  const b = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate);
  const d = b.getChannelData(0);
  const r = random(9);
  const k = [[0.99765, 0.099046], [0.963, 0.2965164], [0.57, 1.0526913]];
  const z = [0, 0, 0];
  for (let i = 0; i < d.length; i++) {
    const w = r() * 2 - 1;
    let x = w * 0.1848;
    for (let j = 0; j < 3; j++) { z[j] = k[j][0] * z[j] + w * k[j][1]; x += z[j]; }
    d[i] = x * 0.28;
  }
  // Join the end to the beginning, so a loop has no seam.
  const n = Math.round(ctx.sampleRate * 0.25);
  for (let i = 0; i < n; i++) { const m = i / n; d[d.length - n + i] = d[d.length - n + i] * Math.sqrt(1 - m) + d[i] * Math.sqrt(m); }
  b.loopFrom = n / ctx.sampleRate;
  return b;
});
/** A hall: noise that dies away, its top end first. */
export const hall = (ctx, seconds = 4.5, dark = 0.55) => cached(ctx, `hall${seconds}/${dark}`, () => {
  const n = Math.round(ctx.sampleRate * seconds);
  const b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    const r = random(11 + c);
    let low = 0;
    for (let i = 0; i < n; i++) {
      const x = i / n;
      const k = 0.9 * (1 - dark * Math.sqrt(x)) ** 2 + 0.02;
      low += (r() * 2 - 1 - low) * k;
      d[i] = low * Math.exp(-6.2 * x) * Math.min(1, i / (0.012 * ctx.sampleRate)) / Math.sqrt(k);
    }
  }
  return b;
});

const gain = (ctx, v = 0) => { const g = ctx.createGain(); g.gain.value = v; return g; };
const filter = (ctx, type, f, q = 0.7) => { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = Math.min(f, ctx.sampleRate * 0.45); x.Q.value = q; return x; };
const pan = (ctx, p) => { const x = ctx.createStereoPanner(); x.pan.value = p; return x; };
function osc(ctx, type, f, t, end, cents = 0) {
  const o = ctx.createOscillator();
  if (typeof type === 'string') o.type = type; else o.setPeriodicWave(type);
  o.frequency.value = f;
  o.detune.value = cents;
  o.start(t);
  o.stop(end);
  return o;
}
function hiss(ctx, t, end, rnd) {
  const s = ctx.createBufferSource();
  s.buffer = noise(ctx);
  s.loop = true;
  s.start(t, rnd() * 3.5);
  s.stop(end);
  return s;
}
/** Endless noise, white or soft, started and left running. */
export function endless(ctx, soft, from) {
  const s = ctx.createBufferSource();
  s.buffer = soft ? pink(ctx) : noise(ctx);
  s.loop = true;
  if (soft) { s.loopStart = s.buffer.loopFrom; s.loopEnd = s.buffer.duration; }
  s.start(0, from);
  return s;
}
/** Rise, hold, fall. Returns when it is silent. */
function swell(p, t, d, peak, a, r) {
  const top = t + Math.min(a, d * 0.7);
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, top);
  p.setValueAtTime(peak, Math.max(top, t + d));
  p.setTargetAtTime(0, Math.max(top, t + d), r / 4);
  return Math.max(top, t + d) + r * 1.6;
}
const wave = (ctx, key, amps) => cached(ctx, `w${key}`, () => ctx.createPeriodicWave(new Float32Array(amps.length + 1), Float32Array.from([0, ...amps])));
function vibrato(ctx, targets, t, end, hz, cents, wait) {
  const l = osc(ctx, 'sine', hz, t, end);
  const g = gain(ctx);
  g.gain.setValueAtTime(0, t + wait);
  g.gain.linearRampToValueAtTime(cents, t + wait + 0.7);
  l.connect(g);
  for (const o of targets) g.connect(o.detune);
}

// ---------- struck and plucked: worked out once every three semitones, then bent to pitch ----------
function sample(kind, make) {
  return (n) => {
    const { ctx, out, t, f, v, rnd } = n;
    const step = Math.round(12 * Math.log2(f / 440) / 3) * 3;
    const root = 440 * 2 ** (step / 12);
    const b = cached(ctx, `${kind}${step}`, () => make(ctx.sampleRate, root, ctx));
    const s = ctx.createBufferSource();
    s.buffer = b;
    s.playbackRate.value = f / root * (1 + (rnd() - 0.5) * 0.0012);
    const g = gain(ctx, v);
    const lp = filter(ctx, 'lowpass', 1200 + 11000 * v ** 0.8);
    s.connect(lp).connect(g).connect(out);
    s.start(t);
    return t + b.duration;
  };
}
/** Bars, bells and glass: a set of ringing modes [ratio, loudness, seconds to die by 60 dB]. */
const struck = (kind, modes, seconds, knock = 0) => sample(kind, (rate, f, ctx) => {
  const n = Math.round(rate * seconds);
  const b = ctx.createBuffer(1, n, rate);
  const d = b.getChannelData(0);
  const slow = Math.min(1.6, Math.max(0.35, (440 / f) ** 0.45));
  for (const [ratio, amp, die] of modes) {
    const w = 2 * Math.PI * f * ratio / rate;
    if (w > 2.7) continue;
    const k = Math.exp(-6.9 / (die * slow * rate));
    let e = amp;
    const c = 2 * Math.cos(w);
    let y1 = 0; let y2 = -Math.sin(w);
    for (let i = 0; i < n; i++) { const y = c * y1 - y2; y2 = y1; y1 = y; d[i] += y * e; e *= k; }
  }
  const r = random(3);
  for (let i = 0; i < rate * 0.02 && knock; i++) d[i] += (r() * 2 - 1) * knock * (1 - i / (rate * 0.02)) ** 3;
  let top = 0;
  for (let i = 0; i < n; i++) { d[i] *= Math.min(1, i / (rate * 0.0015)) * Math.min(1, (n - i) / (rate * 0.2)); top = Math.max(top, Math.abs(d[i])); }
  for (let i = 0; i < n; i++) d[i] *= 0.6 / top;
  return b;
});
/** A plucked string (Karplus and Strong): a burst of noise going round a leaky loop. */
const plucked = (kind, { seconds, bright, loss, at = 0.18 }) => sample(kind, (rate, f, ctx) => {
  const n = Math.round(rate * seconds);
  const b = ctx.createBuffer(1, n, rate);
  const d = b.getChannelData(0);
  const period = rate / f - 0.5;
  const len = Math.floor(period);
  const frac = period - len;
  const r = random(Math.round(f));
  const line = new Float32Array(len + 1);
  let low = 0;
  for (let i = 0; i <= len; i++) { low += (r() * 2 - 1 - low) * bright; line[i] = low; }
  // Plucking part-way along the string leaves out some harmonics.
  const gap = Math.max(1, Math.round(len * at));
  const burst = line.map((x, i) => x - line[(i + len - gap) % len]);
  line.set(burst);
  let mean = 0;
  for (let i = 0; i <= len; i++) mean += line[i] / (len + 1);
  for (let i = 0; i <= len; i++) line[i] -= mean;
  const keep = Math.exp(-6.9 / (loss * Math.min(1.5, (330 / f) ** 0.4) * f));
  let p = 0; let last = 0; let top = 0;
  for (let i = 0; i < n; i++) {
    const a = line[p];
    const q = line[(p + 1) % (len + 1)];
    const x = a + (q - a) * (1 - frac);
    d[i] = x;
    line[p] = keep * 0.5 * (x + last);
    last = x;
    p = (p + 1) % (len + 1);
  }
  for (let i = 0; i < n; i++) { d[i] *= Math.min(1, i / 40) * Math.min(1, (n - i) / (rate * 0.15)); top = Math.max(top, Math.abs(d[i])); }
  for (let i = 0; i < n; i++) d[i] *= 0.6 / (top || 1);
  return b;
});

// ---------- bowed, blown and sung ----------
function strings({ ctx, out, t, f, d, v, rnd }, { attack = 0.7, release = 1.6, open = 4.5 } = {}) {
  const end = Math.max(t + d, t + Math.min(attack, d * 0.7)) + release * 1.7;
  const lp = filter(ctx, 'lowpass', Math.min(5200, 500 + f * open * (0.6 + 0.6 * v)), 0.4);
  const g = gain(ctx);
  swell(g.gain, t, d, v * 0.16, attack, release);
  lp.connect(g).connect(out);
  // Three players a little out of tune with one another: the beating between them is the warmth.
  for (const k of [-1, 0, 1]) {
    const o = osc(ctx, 'sawtooth', f, t, end, k * 8 + (rnd() - 0.5) * 5);
    if (k) o.connect(pan(ctx, k * 0.6)).connect(lp); else o.connect(lp);
  }
}
function bowed({ ctx, out, t, f, d, v, rnd }, { attack = 0.16, tone = 1, cents = 13 } = {}) {
  const end = t + d + 0.8;
  const w = wave(ctx, 'bow', [1, 0.75, 0.62, 0.5, 0.36, 0.3, 0.2, 0.17, 0.12, 0.09, 0.07, 0.05, 0.04, 0.03]);
  const o = osc(ctx, w, f, t, end);
  const g = gain(ctx);
  swell(g.gain, t, d, v * (d < 0.4 ? 0.5 : 0.3), Math.min(attack, d * 0.3), Math.min(0.5, d));
  const lp = filter(ctx, 'lowpass', (900 + 2600 * v) * tone, 0.5);
  o.connect(lp);
  g.connect(out);
  // A short stroke is over before the bow and the body can be heard.
  if (d < 0.4) { lp.connect(g); return; }
  const o2 = osc(ctx, w, f, t, end, 4);
  o2.connect(lp);
  // The wooden body: a few broad resonances over a soft top.
  const body = [[240, 3], [480, 2.5], [1100, 2]].map(([hz, db]) => { const x = filter(ctx, 'peaking', hz * tone, 1.6); x.gain.value = db; return x; });
  lp.connect(body[0]).connect(body[1]).connect(body[2]).connect(g);
  vibrato(ctx, [o, o2], t, end, 5.1 + rnd() * 0.5, cents, 0.25);
  const h = hiss(ctx, t, end, rnd);
  const hg = gain(ctx);
  swell(hg.gain, t, d, v * 0.012, attack, 0.3);
  h.connect(filter(ctx, 'bandpass', Math.min(f * 6, 5000), 1.2)).connect(hg).connect(out);
}
function blown({ ctx, out, t, f, d, v, rnd }, { amps = [1, 0.32, 0.16, 0.05, 0.03], key = 'flute', breath = 0.05, attack = 0.07, cents = 11, loud = 0.36, release = 0.32 } = {}) {
  const end = t + d + 0.9;
  const o = osc(ctx, wave(ctx, key, amps), f, t, end);
  // The note is found from just below.
  o.frequency.setValueAtTime(f * 0.985, t);
  o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
  const g = gain(ctx);
  swell(g.gain, t, d, v * loud, attack, release);
  o.connect(g).connect(out);
  vibrato(ctx, [o], t, end, 5 + rnd() * 0.4, cents, Math.min(0.5, d * 0.4));
  if (!breath) return;
  const h = hiss(ctx, t, end, rnd);
  const hg = gain(ctx);
  hg.gain.setValueAtTime(0, t);
  hg.gain.linearRampToValueAtTime(v * breath * 2, t + 0.03);
  hg.gain.setTargetAtTime(v * breath * 0.5, t + 0.05, 0.08);
  hg.gain.setTargetAtTime(0, t + d, 0.08);
  h.connect(filter(ctx, 'bandpass', f * 2, 2)).connect(hg).connect(out);
}
function brass({ ctx, out, t, f, d, v, rnd }, { attack = 0.18, open = 6, release = 0.5 } = {}) {
  const end = t + d + release * 2 + 0.2;
  const lp = filter(ctx, 'lowpass', f * 1.2, 0.8);
  // Louder brass is brighter brass.
  lp.frequency.setValueAtTime(f * 1.1, t);
  lp.frequency.linearRampToValueAtTime(Math.min(6000, f * (1.5 + open * v)), t + attack * 1.4);
  lp.frequency.setTargetAtTime(f * 1.4, t + d * 0.8, 0.4);
  const g = gain(ctx);
  swell(g.gain, t, d, v * 0.26, attack, release);
  const os = [-4, 4].map((c) => { const o = osc(ctx, 'sawtooth', f, t, end, c + (rnd() - 0.5) * 3); o.connect(lp); return o; });
  vibrato(ctx, os, t, end, 4.4, 4, 0.6);
  lp.connect(g).connect(out);
}
const VOWELS = { mm: [[280, 1], [900, 0.12], [2200, 0.03]], oo: [[330, 1], [750, 0.4], [2400, 0.05]], ah: [[680, 1], [1100, 0.55], [2600, 0.16]] };
function choir({ ctx, out, t, f, d, v, rnd }, { vowel = 'oo', attack = 0.9, release = 1.4, singers = 3 } = {}) {
  const end = Math.max(t + d, t + Math.min(attack, d * 0.7)) + release * 1.7;
  const g = gain(ctx);
  swell(g.gain, t, d, v * 0.5, attack, release);
  const mix = gain(ctx, 1 / Math.sqrt(singers));
  const os = [];
  for (let i = 0; i < singers; i++) {
    const o = osc(ctx, 'sawtooth', f, t, end, (rnd() - 0.5) * 24);
    o.connect(pan(ctx, singers > 1 ? (i / (singers - 1) - 0.5) * 1.4 : 0)).connect(mix);
    os.push(o);
  }
  vibrato(ctx, os.slice(0, 2), t, end, 4.5 + rnd(), 14, rnd() * 0.6);
  // Vowels are resonances; keep some of the fundamental under them.
  for (const [hz, a] of VOWELS[vowel]) { const b = filter(ctx, 'bandpass', Math.max(hz, f), 5); const a1 = gain(ctx, a); mix.connect(b).connect(a1).connect(g); }
  const base = gain(ctx, 0.25);
  mix.connect(filter(ctx, 'lowpass', f * 1.5, 0.5)).connect(base).connect(g);
  g.connect(out);
}
/** A thing of iron, bowed: its modes do not agree with one another. */
function iron({ ctx, out, t, f, d, v, rnd }) {
  const end = t + d + 5;
  for (const [ratio, a] of [[1, 1], [2.02, 0.35], [2.76, 0.22], [4.07, 0.1], [5.4, 0.07]]) {
    const o = osc(ctx, 'sine', f * ratio, t, end, (rnd() - 0.5) * 8);
    const g = gain(ctx);
    swell(g.gain, t + rnd() * 0.4, d, v * 0.22 * a, d * (0.35 + 0.3 * rnd()), 2.6);
    const trem = osc(ctx, 'sine', 0.15 + rnd() * 0.5, t, end);
    const tg = gain(ctx, v * 0.05 * a);
    trem.connect(tg).connect(g.gain);
    o.connect(g).connect(pan(ctx, (rnd() - 0.5) * 1.2)).connect(out);
  }
}
/** A low tone with a slow beat in it. Its overtones let small speakers suggest a note they cannot reach. */
function sub({ ctx, out, t, f, d, v }) {
  const end = t + d + 3;
  const g = gain(ctx);
  swell(g.gain, t, d, v * 0.17, Math.min(2.5, d * 0.35), 2.2);
  const w = wave(ctx, 'sub', [1, 0.7, 0.42, 0.2, 0.1, 0.05]);
  osc(ctx, w, f, t, end, -3).connect(g);
  osc(ctx, w, f, t, end, 4).connect(g);
  g.connect(out);
}
/** Something huge shifting: a low tone that sinks as it speaks. */
function groan({ ctx, out, t, f, d, v, rnd }) {
  const end = t + d + 1.5;
  const o = osc(ctx, wave(ctx, 'groan', [1, 0.5, 0.35, 0.2, 0.12, 0.06]), f, t, end);
  o.frequency.setValueAtTime(f * 1.18, t);
  o.frequency.exponentialRampToValueAtTime(f * (0.8 + 0.1 * rnd()), t + d);
  const g = gain(ctx);
  swell(g.gain, t, d, v * 0.4, d * 0.4, 1);
  o.connect(filter(ctx, 'lowpass', 260, 1.5)).connect(g).connect(out);
}
function shimmer({ ctx, out, t, f, d, v, rnd }) {
  const end = t + d + 3;
  for (let i = 0; i < 4; i++) {
    const o = osc(ctx, 'sine', f, t, end, (i - 1.5) * 11 + rnd() * 5);
    const g = gain(ctx);
    swell(g.gain, t, d, v * 0.06, d * 0.45, 2.2);
    o.connect(g).connect(pan(ctx, i * 0.5 - 0.75)).connect(out);
  }
}
function epiano({ ctx, out, t, f, d, v }) {
  const end = t + d + 1.4;
  const c = osc(ctx, 'sine', f, t, end);
  const m = osc(ctx, 'sine', f, t, end);
  const mg = gain(ctx);
  mg.gain.setValueAtTime(f * 1.6 * v, t);
  mg.gain.exponentialRampToValueAtTime(f * 0.1, t + 0.9);
  m.connect(mg).connect(c.frequency);
  const g = gain(ctx);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v * 0.34, t + 0.004);
  g.gain.setTargetAtTime(v * 0.1, t + 0.01, 0.5);
  g.gain.setTargetAtTime(0, t + d, 0.16);
  c.connect(g).connect(out);
}
function synth({ ctx, out, t, f, d, v }) {
  const end = t + d + 0.8;
  const lp = filter(ctx, 'lowpass', f * 2, 3);
  lp.frequency.setValueAtTime(Math.min(7000, f * 7), t);
  lp.frequency.setTargetAtTime(f * 1.6, t, 0.12);
  const g = gain(ctx);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v * 0.2, t + 0.006);
  g.gain.setTargetAtTime(0, t + d * 0.7, 0.12);
  osc(ctx, 'sawtooth', f, t, end, -5).connect(lp);
  osc(ctx, 'square', f, t, end, 5).connect(lp);
  lp.connect(g).connect(out);
}

// ---------- drums and textures ----------
function drum({ ctx, out, t, f, v, rnd }, { drop = 1.7, die = 0.32, skin = 0.25, tone = 900 } = {}) {
  const end = t + die * 6;
  const o = osc(ctx, 'sine', f, t, end);
  o.frequency.setValueAtTime(f * drop, t);
  o.frequency.exponentialRampToValueAtTime(f, t + 0.07);
  const g = gain(ctx);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v * 0.8, t + 0.003);
  g.gain.setTargetAtTime(0, t + 0.01, die);
  o.connect(g).connect(out);
  const h = hiss(ctx, t, t + 0.2, rnd);
  const hg = gain(ctx);
  hg.gain.setValueAtTime(v * skin, t);
  hg.gain.setTargetAtTime(0, t, 0.018);
  h.connect(filter(ctx, 'lowpass', tone)).connect(hg).connect(out);
}
function shaker({ ctx, out, t, f, v, d, rnd }, { attack = 0.03, die = 0.035, q = 1.1 } = {}) {
  const h = hiss(ctx, t, t + attack + die * 8 + d * 0.1, rnd);
  const g = gain(ctx);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v * 0.3, t + attack);
  g.gain.setTargetAtTime(0, t + attack, die);
  h.connect(filter(ctx, 'bandpass', f, q)).connect(g).connect(out);
}
/** Falling dust: a scatter of tiny ticks through the length of the note. */
function dust({ ctx, out, t, f, d, v, rnd }) {
  const n = Math.round(d * 5);
  for (let i = 0; i < n; i++) {
    const at = t + rnd() * d;
    const o = osc(ctx, 'sine', f * (1 + rnd() * 3), at, at + 0.09);
    const g = gain(ctx);
    g.gain.setValueAtTime(v * 0.12 * rnd() ** 2, at);
    g.gain.exponentialRampToValueAtTime(1e-4, at + 0.02 + rnd() * 0.06);
    o.connect(g).connect(pan(ctx, rnd() * 2 - 1)).connect(out);
  }
}
/** Far thunder, or rock moving: low noise in uneven humps. */
function rumble({ ctx, out, t, f, d, v, rnd }) {
  const h = hiss(ctx, t, t + d + 1, rnd);
  const g = gain(ctx);
  g.gain.setValueAtTime(0, t);
  const humps = 3 + Math.floor(rnd() * 3);
  for (let i = 0; i < humps; i++) {
    g.gain.linearRampToValueAtTime(v * (1 - i / humps) * (0.5 + 0.5 * rnd()) * 1.6, t + d * (i + 0.4) / humps);
    g.gain.linearRampToValueAtTime(v * 0.25, t + d * (i + 0.95) / humps);
  }
  g.gain.linearRampToValueAtTime(0, t + d + 0.8);
  h.connect(filter(ctx, 'highpass', 45)).connect(filter(ctx, 'lowpass', f * 2, 0.6)).connect(g).connect(out);
}

/** Two notes at once from a rubbed glass rim. */
function rim({ ctx, out, t, f, d, v, rnd }) {
  const end = t + d + 3;
  const g = gain(ctx);
  swell(g.gain, t, d, v * 0.3, Math.min(0.9, d * 0.4), 2);
  const os = [[1, 1], [2.01, 0.12], [3.02, 0.05]].map(([k, a]) => { const o = osc(ctx, 'sine', f * k, t, end); o.connect(gain(ctx, a)).connect(g); return o; });
  vibrato(ctx, os, t, end, 3.4 + rnd(), 6, 0.3);
  g.connect(out);
}

export const VOICES = {
  rim,
  strings, choir, iron, sub, groan, shimmer, epiano, synth, drum, shaker, dust, rumble,
  warm: (n) => strings(n, { attack: 1.1, release: 2.2, open: 3 }),
  cello: (n) => bowed(n),
  fiddle: (n) => bowed(n, { attack: 0.07, tone: 1.7, cents: 15 }),
  muted: (n) => bowed(n, { attack: 0.24, tone: 0.62, cents: 9 }),
  flute: (n) => blown(n),
  bone: (n) => blown(n, { amps: [1, 0.14, 0.24, 0.04], key: 'bone', breath: 0.1, attack: 0.05, cents: 17 }),
  reed: (n) => blown(n, { amps: [1, 0.06, 0.62, 0.05, 0.36, 0.05, 0.2, 0.03, 0.1], key: 'reed', breath: 0.012, attack: 0.06, cents: 5, loud: 0.3 }),
  pipe: (n) => blown(n, { amps: [0.8, 0.7, 0.6, 0.45, 0.34, 0.25, 0.16, 0.1, 0.06], key: 'pipe', breath: 0.02, attack: 0.03, cents: 12, loud: 0.2 }),
  horn: (n) => brass(n),
  lowbrass: (n) => brass(n, { attack: 0.5, open: 8, release: 1.4 }),
  hum: (n) => choir(n, { vowel: 'mm' }),
  voice: (n) => choir(n, { vowel: 'oo', singers: 1, attack: 0.25, release: 0.7 }),
  aah: (n) => choir(n, { vowel: 'ah' }),
  harp: plucked('harp', { seconds: 3.2, bright: 0.5, loss: 2.6 }),
  lute: plucked('lute', { seconds: 2, bright: 0.75, loss: 1.3, at: 0.1 }),
  psaltery: plucked('psaltery', { seconds: 3, bright: 0.95, loss: 2.8, at: 0.07 }),
  pizz: plucked('pizz', { seconds: 0.8, bright: 0.4, loss: 0.4, at: 0.3 }),
  glass: struck('glass', [[1, 1, 3.4], [2.32, 0.3, 1.8], [4.25, 0.18, 1], [6.63, 0.08, 0.5]], 4),
  celesta: struck('celesta', [[1, 1, 1.9], [2, 0.12, 1.1], [4, 0.3, 0.7], [9.1, 0.05, 0.15]], 2.4, 0.04),
  musicbox: struck('box', [[1, 1, 1.4], [2, 0.2, 0.9], [5.9, 0.16, 0.35], [11.5, 0.05, 0.1]], 1.8, 0.06),
  marimba: struck('marimba', [[1, 1, 0.75], [3.93, 0.22, 0.24], [9.6, 0.07, 0.09]], 1.2, 0.05),
  log: struck('log', [[1, 1, 0.36], [1.52, 0.4, 0.22], [2.6, 0.25, 0.12], [4.3, 0.1, 0.06]], 0.7, 0.25),
  stone: struck('stone', [[1, 1, 0.16], [2.4, 0.6, 0.1], [4.1, 0.4, 0.06]], 0.35, 0.5),
  metal: struck('metal', [[1, 1, 1.4], [2.76, 0.6, 0.9], [5.4, 0.35, 0.5], [8.9, 0.2, 0.3]], 2, 0.15),
  bell: struck('bell', [[0.5, 0.5, 5], [1, 1, 4], [1.19, 0.5, 3], [1.5, 0.35, 2.4], [2, 0.6, 2], [2.52, 0.2, 1.4], [3.01, 0.2, 1], [4.1, 0.12, 0.7]], 5, 0.05),
  gong: struck('gong', [[1, 1, 7], [1.34, 0.6, 6], [1.71, 0.7, 5], [2.15, 0.6, 4.5], [2.73, 0.5, 4], [3.42, 0.45, 3], [4.38, 0.35, 2.4], [5.6, 0.25, 1.8], [7.3, 0.15, 1.2]], 7),
  deepdrum: (n) => drum(n, { drop: 1.35, die: 0.5, skin: 0.12, tone: 400 }),
  // For peoples of the sea: long glides for pipes, shells for drums.
  whale: ({ ctx, out, t, f, d, v, rnd }) => {
    const end = t + d + 2.4;
    const g = gain(ctx);
    swell(g.gain, t, d, v * 0.3, Math.min(0.5, d * 0.4), 1.5);
    const os = [[1, 1], [2, 0.22], [3, 0.06]].map(([k, a]) => {
      const o = osc(ctx, 'sine', f * k, t, end);
      o.frequency.setValueAtTime(f * k * (rnd() < 0.5 ? 0.84 : 1.12), t);
      o.frequency.exponentialRampToValueAtTime(f * k, t + Math.min(0.45, d * 0.5));
      o.frequency.setValueAtTime(f * k, t + d);
      o.frequency.exponentialRampToValueAtTime(f * k * 0.92, t + d + 1.4);
      o.connect(gain(ctx, a)).connect(g);
      return o;
    });
    vibrato(ctx, os, t, end, 3.8, 16, 0.4);
    g.connect(out);
  },
  shell: struck('shell', [[1, 1, 0.09], [1.83, 0.7, 0.07], [3.1, 0.5, 0.04]], 0.22, 0.6),
  piston: (n) => { drum(n, { drop: 1.25, die: 0.09, skin: 0.5, tone: 1500 }); shaker({ ...n, f: 2400, v: n.v * 0.3 }, { attack: 0.01, die: 0.05 }); },
  steam: (n) => shaker(n, { attack: 0.02, die: 0.13, q: 0.7 }),
  clap: ({ ctx, out, t, v, rnd }) => { for (const at of [0, 0.011, 0.023]) shaker({ ctx, out, t: t + at + rnd() * 0.004, f: 1500, v: v * 1.5, d: 0.05, rnd }, { attack: 0.001, die: at ? 0.03 : 0.006, q: 1.4 }); },
  tick: ({ ctx, out, t, f, v, rnd }) => shaker({ ctx, out, t, f: Math.min(9000, f * 2), v: v * 0.8, d: 0.02, rnd }, { attack: 0.001, die: 0.006, q: 4 }),
  hammered: struck('hammered', [[1, 1, 1.1], [2.005, 0.55, 0.8], [3.02, 0.4, 0.55], [4.04, 0.22, 0.4], [5.08, 0.14, 0.3], [6.1, 0.08, 0.2]], 1.6, 0.16),
  concertina: (n) => blown(n, { amps: [0.7, 0.5, 0.6, 0.3, 0.4, 0.2, 0.25, 0.12, 0.1, 0.06], key: 'concertina', breath: 0.01, attack: 0.09, cents: 3, loud: 0.17 }),
  frame: (n) => drum(n, { drop: 1.5, die: 0.2, skin: 0.35, tone: 2200 }),
  sand: (n) => shaker(n, { attack: 0.09, die: 0.07, q: 0.8 }),
  seeds: (n) => shaker(n, { attack: 0.008, die: 0.03 }),
};
