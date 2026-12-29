// Landmarks, tools and the interface. Each effect is a recipe over a Kit; `LEVELS` evens them out.
import { call } from './calls.js';

const thump = (k, at, f, v, d = 0.5) => { k.tone({ at, d: 0.05, f: f * 2.6, to: f, a: 0.003, r: d, v }); k.tone({ at, d: 0.05, f: f * 4, to: f * 2, type: 'triangle', a: 0.003, r: d * 0.5, v: v * 0.4 }); };
const crackle = (k, at, d, n, v, lean = 1) => k.grains(at, d, n, (x) => k.noise({ at: x, d: 0.002, f: k.any(1200, 5500), q: 1.5, a: 0.001, r: k.any(0.01, 0.04), v: v * k.any(0.2, 1), pan: k.any(-0.7, 0.7) }), lean);
const debris = (k, at, d, n, v) => k.grains(at, d, n, (x, u) => k.note('stone', k.any(60, 88), x, 0.1, v * k.any(0.2, 1) * (1 - 0.7 * u)), 1.8);
const glassy = (k, at, d, n, v) => k.grains(at, d, n, (x, u) => k.note('glass', k.any(88, 108), x, 0.1, v * k.any(0.2, 1) * (1 - 0.6 * u)), 1.4);
const knock = (k, at, note, v) => k.note('log', note, at, 0.1, v);
const rush = (k, d, v) => { k.tone({ d, f: 2600, to: 380, a: d * 0.9, r: 0.02, v: v * 0.3 }); k.noise({ d, f: 5000, to: 700, q: 0.8, a: d * 0.95, r: 0.02, v, pan: 0 }); };
const wind = (k, at, d, v) => { k.noise({ at, d, f: 380, via: [[0.3, 620], [0.6, 420], [1, 520]], q: 3, a: d * 0.3, r: 1.5, v, pan: -0.4 }); k.noise({ at, d, f: 900, via: [[0.4, 640], [1, 1100]], q: 4, a: d * 0.4, r: 1.2, v: v * 0.6, pan: 0.4 }); };
const motor = (k) => {
  k.tone({ d: 1.7, f: 36, to: 73.4, type: 'sawtooth', low: 500, a: 0.7, r: 0.8, v: 0.16 });
  k.tone({ d: 1.7, f: 72, to: 147.5, type: 'triangle', a: 0.7, r: 0.8, v: 0.12 });
  k.noise({ at: 1.25, d: 0.12, f: 1800, to: 900, q: 1, a: 0.01, r: 0.2, v: 0.09 });
};
/** What leads each age, for its turning. */
const LEAD = [null, 'bone', 'pipe', 'bell', 'fiddle', 'lowbrass', 'epiano', 'synth', 'strings'];

/** One stroke of the thing itself, for each invention. */
const STROKES = [null,
  (k, at) => crackle(k, at, 0.9, 14, 0.09), // cooking
  (k, at) => k.play('voice', 'D4/1 A4/2', { at, bpm: 160, v: 0.5 }), // song
  (k, at) => { k.noise({ at, d: 0.7, f: 700, to: 1500, q: 0.8, a: 0.3, r: 0.6, v: 0.06 }); crackle(k, at, 1.1, 18, 0.07); }, // burning pasture, or herding
  (k, at) => [0, 0.17, 0.34].forEach((x) => k.noise({ at: at + x, d: 0.07, f: 2600, to: 4800, q: 3, r: 0.05, v: 0.05 })), // needle and thread
  (k, at) => [0, 0.2, 0.4].forEach((x) => { knock(k, at + x, 57, 0.4); k.noise({ at: at + x + 0.08, d: 0.05, f: 900, q: 1, r: 0.05, v: 0.04 }); }), // loom
  (k, at) => { k.noise({ at, d: 0.8, f: 260, to: 420, q: 1, a: 0.3, r: 0.5, v: 0.09 }); k.note('metal', 74, at + 0.7, 0.6, 0.35); }, // furnace
  (k, at) => { let x = at; for (let i = 0; i < 6; i++) { k.noise({ at: x, d: k.any(0.04, 0.11), f: k.any(3000, 4600), q: 2, a: 0.015, r: 0.03, v: 0.045 }); x += k.any(0.1, 0.17); } }, // pen
  (k, at) => [0, 0.36].forEach((x) => { k.note('metal', 69, at + x, 0.5, 0.5); thump(k, at + x, 90, 0.12, 0.1); }), // anvil
  (k, at) => { knock(k, at, 45, 0.7); k.noise({ at: at + 0.12, d: 0.25, f: 1400, to: 800, q: 1, r: 0.1, v: 0.05 }); knock(k, at + 0.5, 48, 0.5); }, // press
  (k, at) => { let x = at; for (const l of [0.05, 0.05, 0.16, 0.05]) { k.tone({ at: x, d: l, f: 880, a: 0.004, r: 0.02, v: 0.07 }); x += l + 0.07; } }, // key
  (k, at) => k.grains(at, 0.7, 12, (x) => k.tone({ at: x, d: 0.03, f: 1000 * 2 ** (Math.floor(k.any(0, 12)) / 6), type: 'square', low: 4000, a: 0.002, r: 0.02, v: 0.03 })), // circuits
  (k, at) => [0, 0.12, 0.24, 0.36].forEach((x, i) => k.play('epiano', ['D5/1', 'A5/1', 'E5/1', 'B5/1'][i], { at: at + x, bpm: 200, v: 0.35 })), // web
  (k, at) => { k.tone({ at, d: 1.2, f: 220, to: 440, a: 0.5, r: 0.8, v: 0.08, fm: [1, 0.5] }); k.play('glass', 'E6/1', { at: at + 1, v: 0.3 }); }, // thinking machines
];

export const STINGS = {
  'ocean-of-fire': { d: 8, duck: 0.8, wet: 0.5, make(k) { k.play('sub', 'D2/4', { bpm: 60, v: 0.9 }); k.play('sub', 'A2/4', { at: 3.6, bpm: 60, v: 0.7 }); k.play('iron', 'D3/5', { at: 0.5, bpm: 60, v: 0.6 }); } },
  'first-cell': { d: 12, duck: 0.2, wet: 0.7, make(k) {
    k.play('celesta', 'D5/1 A5/1 B5/1 F#5/1 | E5/4', { bpm: 62, v: 0.75 });
    k.play('warm', 'D3+A3+D4+F#4/5', { at: 3.7, bpm: 62, v: 0.7 });
    k.play('celesta', 'E6/1 A5/3', { at: 6, bpm: 62, v: 0.35 }); } },
  // The tune that greeted the first cell, back to front, every note swelling into silence.
  mirror: { d: 13, duck: 0.15, wet: 0.7, make(k) {
    const up = (key, at, d, v, pan) => { for (const [h, g] of [[1, 1], [2.76, 0.25], [5.4, 0.08]]) k.tone({ at, d, f: 440 * 2 ** ((key + k.shift - 69) / 12) * h, curve: [[0, 0], [0.55, 0.12], [0.85, 0.5], [1, 1]], r: 0.02, v: v * g, pan }); };
    [[76, 0, 2.6], [78, 2.7, 0.95], [83, 3.7, 0.95], [81, 4.7, 0.95], [74, 5.7, 1.6]].forEach(([key, at, d], i) => up(key, at, d, 0.17, i % 2 ? -0.5 : 0.5));
    k.tone({ d: 7.3, f: 73.4 * 2 ** (k.shift / 12), a: 3, r: 0.2, v: 0.035 });
    k.play('celesta', 'D5/1 A5/1 B5/1 F#5/1 | E5/4', { at: 7.9, bpm: 74, v: 0.5 });
    [[66, 7.9], [71, 8.7], [69, 9.5], [62, 10.3]].forEach(([key, at], i) => up(key - 12, at, 0.75, 0.1, i % 2 ? -0.7 : 0.7)); } },
  'two-hands': { d: 11, duck: 0.3, wet: 0.6, make(k) {
    // A line and its inversion, starting on one note and pulling apart until they no longer agree.
    k.play('strings', 'D4/1 E4/1 F#4/1 A4/1 | B4/2 C#5/4', { bpm: 72, v: 0.75 });
    k.play('cello', 'D4/1 C4/1 Bb3/1 G3/1 | F3/2 Eb3/4', { bpm: 72, v: 0.75 });
    k.play('sub', 'D2/8', { at: 3.2, bpm: 72, v: 0.6 }); k.play('gong', 'D3/4', { at: 5, bpm: 72, v: 0.25 }); } },
  'mirror-shore': { d: 6, duck: 0.45, minor: true, wet: 0.5, make(k) {
    k.play('harp', 'D6/.5 A5/.5 G5/.5 F5/.5 D5/.5 C5/.5 Bb4/.5 A4/2', { bpm: 108, v: 0.6 }); k.play('warm', 'D3+F3+Bb3/6', { at: 0.5, bpm: 108, v: 0.45 });
    k.grains(0.4, 3, 18, (at) => k.noise({ at, d: 0.14, f: k.any(2200, 4600), q: 1, curve: [[0, 0], [0.8, 0.4], [1, 1]], r: 0.01, v: 0.018, pan: k.any(-0.8, 0.8) })); } },
  'one-hand': { d: 6, duck: 0.45, minor: true, wet: 0.7, make(k) { k.play('celesta', 'E5/1 F#5/1 B5/1 A5/1 | D5/3', { bpm: 84, v: 0.5 }); k.play('warm', 'D3+A3/4', { at: 2.6, bpm: 84, v: 0.4 }); } },
  loosed: { d: 9, duck: 0.35, wet: 0.45, make(k) {
    // Glass under strain, a crack, a drip; then small quick feet, and that creature's own call.
    k.tone({ d: 1.5, f: 1450, to: 1780, a: 0.8, r: 0.05, v: 0.04 }); k.tone({ d: 1.5, f: 1466, to: 1840, a: 0.9, r: 0.05, v: 0.035 });
    k.note('glass', 86, 1.55, 0.3, 0.9); k.grains(1.56, 0.9, 22, (at) => k.note('glass', k.any(88, 106), at, 0.1, k.any(0.08, 0.3)), 2.2); k.noise({ at: 1.55, d: 0.05, f: 4200, type: 'highpass', a: 0.001, r: 0.12, v: 0.12 });
    k.play('pizz', 'D4/.25 A4/.25 D4/.25 A4/.25 E4/.25 B4/.25 F4/.25 C5/.25 | F#4/1', { at: 3, bpm: 96, v: 0.7 }); k.play('hum', 'D3+Ab3/4', { at: 3, bpm: 96, v: 0.45 });
    const t = k.t; k.t += 5.8; call(k, 22); k.t = t; } },
  town: { d: 6, duck: 0.45, wet: 0.4, make(k) {
    [0, 0.34, 0.68].forEach((x, i) => { knock(k, x, 43 + 3 * i, 0.7); thump(k, x, 80, 0.12, 0.14); });
    k.play('pipe', 'D4/.5 F#4/.5 A4/1 B4/.5 A4/.5 | F#4/2', { at: 1.1, bpm: 92, v: 0.6 }); crackle(k, 1.4, 4, 40, 0.06); k.play('warm', 'D3+A3/5', { at: 1.1, bpm: 92, v: 0.35 }); } },
  wheel: { d: 8, duck: 0.4, wet: 0.4, make(k) {
    // Round and round, each turn quicker than the last, over an axle that wants grease.
    let x = 0.2; for (const bpm of [84, 112, 150]) { k.play('pizz', 'D4/.33 F#4/.33 A4/.33 D5/.33 A4/.33 F#4/.33', { at: x, bpm, v: 0.7 }); k.tone({ at: x, d: 0.35, f: 310, via: [[0.5, 420], [1, 330]], type: 'square', low: 1000, a: 0.05, r: 0.1, v: 0.03 }); x += 120 / bpm; }
    k.noise({ d: 4.4, f: 170, to: 420, type: 'lowpass', a: 2, r: 0.7, v: 0.13 }); k.note('stone', 45, x, 0.2, 0.6); k.play('fiddle', 'D5/3', { at: x, bpm: 84, v: 0.45 }); k.play('warm', 'D3+A3+F#4/3', { at: x, bpm: 84, v: 0.4 }); } },
  roads: { d: 7, duck: 0.45, wet: 0.4, make(k) {
    [0, 0.42, 0.84, 1.26, 1.68, 2.1, 2.52].forEach((x, i) => k.note('stone', 50 + (i * 5) % 7, x, 0.12, 0.6));
    k.play('fiddle', 'A3/.5 B3/.5 D4/.5 E4/.5 F#4/.5 A4/.5 | B4/2', { at: 0.4, bpm: 92, v: 0.6 }); k.play('warm', 'D3+A3/2 G3+B3/3', { at: 0.4, bpm: 92, v: 0.4 }); } },
  metropolis: { d: 8, duck: 0.4, wet: 0.6, make(k) {
    k.grains(0, 5, 16, (at) => k.note('bell', k.any(62, 86), at, 0.4, k.any(0.08, 0.3)), 0.8); k.noise({ d: 5, f: 480, via: [[0.5, 700], [1, 500]], q: 1, a: 1.5, r: 1.5, v: 0.045 });
    k.play('lowbrass', 'D3+A3/2 B3+F#4/2 | D4+A4/3', { at: 0.5, bpm: 88, v: 0.5 }); k.play('strings', 'F#4/2 F#4/2 | F#5/3', { at: 0.5, bpm: 88, v: 0.4 }); } },
  liftoff: { d: 11, duck: 0.25, wet: 0.45, make(k) {
    k.noise({ d: 5.4, f: 90, to: 520, type: 'lowpass', a: 1.4, r: 0.12, v: 0.34 }); k.tone({ d: 5.4, f: 38, to: 74, type: 'sawtooth', low: 260, a: 1.6, r: 0.1, v: 0.17 }); crackle(k, 0.5, 4.8, 90, 0.08);
    k.play('strings', 'D4/1 A4/1 B4/1 F#5/2.4', { at: 0.9, bpm: 72, v: 0.6 });
    // The engine stops. Then a small voice from up there.
    for (const x of [6.5, 8]) { k.tone({ at: x, d: 0.09, f: 1480, a: 0.004, r: 0.04, v: 0.1 }); k.tone({ at: x + 0.17, d: 0.09, f: 1864, a: 0.004, r: 0.05, v: 0.08 }); }
    k.play('glass', 'D5/1 A5/2', { at: 8.6, bpm: 72, v: 0.4 }); } },
  moonbase: { d: 9, duck: 0.35, wet: 0.75, make(k) {
    thump(k, 0, 46, 0.3, 0.6); k.play('glass', 'B4/1 F#5/1 E5/1 | A5/3', { at: 0.9, bpm: 60, v: 0.5 }); k.tone({ at: 0.8, d: 6, f: 146.8, a: 1.5, r: 1.6, v: 0.09 });
    [1.2, 3.8].forEach((x) => { k.noise({ at: x, d: 0.9, f: 900, to: 1500, q: 1.2, a: 0.5, r: 0.3, v: 0.03 }); k.noise({ at: x + 1.3, d: 0.9, f: 1300, to: 700, q: 1.2, a: 0.3, r: 0.5, v: 0.03 }); }); } },
  boarding: { d: 12, duck: 0.25, wet: 0.6, make(k) {
    for (let i = 0; i < 14; i++) { k.noise({ at: i * 0.19, d: 0.004, f: 3400, q: 3, a: 0.001, r: 0.03, v: 0.09, pan: -0.9 + i * 0.13 }); k.tone({ at: i * 0.19, d: 0.25, f: 587 * (i % 3 ? 1 : 1.5), a: 0.005, r: 0.3, v: 0.018, pan: -0.9 + i * 0.13 }); }
    k.play('choir', 'A3/1 D4/1 E4/1 F#4/1 | B4/2 A4/2', { at: 2, bpm: 72, v: 0.55 }); k.play('strings', 'D3+A3/4 G3+D4/4', { at: 2, bpm: 72, v: 0.4 }); k.tone({ at: 1, d: 8, f: 49, to: 98, type: 'sawtooth', low: 300, a: 4, r: 1.4, v: 0.11 }); } },
  second: { d: 9, duck: 0.35, wet: 0.6, make(k) {
    // One fire close by, and then another, a long way off, that nobody here lit.
    k.grains(0, 7, 14, (at) => k.noise({ at, d: 0.006, f: k.any(1200, 3600), q: 2, a: 0.001, r: 0.03, v: k.any(0.03, 0.12), pan: -0.4 }));
    k.play('bone', 'A3/1 D4/1 F#4/2', { at: 0.4, bpm: 76, v: 0.7 }); k.play('flute', 'B3/1 E4/1 A4/3', { at: 3.7, bpm: 76, oct: 1, v: 0.3 }); k.play('warm', 'D3+A3/4 A2+E3/4', { at: 0.4, bpm: 76, v: 0.4 }); } },
  compact: { d: 9, duck: 0.4, wet: 0.55, make(k) {
    k.play('fiddle', 'D4/1 F#4/1 A4/2 | B4/1 A4/1 F#4/2', { at: 0.2, bpm: 84, v: 0.5 }); k.play('pipe', './2 D4/1 E4/1 | G4/1 E4/1 D4/2', { at: 0.2, bpm: 84, v: 0.5 });
    k.play('warm', 'D3+A3/4 G3+B3/2 D3+A3/3', { at: 0.2, bpm: 84, v: 0.45 }); k.note('stone', 48, 0, 0.2, 0.6); k.note('bell', 74, 5.9, 2, 0.35); } },
  purge: { d: 10, duck: 0.1, minor: true, wet: 0.7, make(k) {
    k.play('deepdrum', 'D2/2 D2/2 D2/2 D2/2', { at: 0.2, bpm: 58, v: 0.4 }); k.play('cello', 'D3/2 C3/2 | A2/4', { at: 0.2, bpm: 58, v: 0.6 }); wind(k, 0, 9, 0.07); } },
  silence: { d: 12, duck: 0, minor: true, wet: 0.85, make(k) {
    k.play('voice', 'F#4/2 E4/2 | D4/4', { at: 1.6, bpm: 56, v: 0.6 }); wind(k, 0, 11, 0.05);
    for (const [at, v] of [[0.3, 0.4], [0.75, 0.2], [6.9, 0.3], [7.2, 0.15]]) k.note('log', 46, at, 0.1, v); } },
  trade: { d: 6, duck: 0.45, wet: 0.35, make(k) {
    k.play('lute', 'D4/.5 A4/.5 F#4/.5 B4/.5 | A4/1 D5/1', { at: 0.2, bpm: 104, v: 0.7 }); k.play('pizz', './.5 D3/.5 ./.5 A3/.5 D3/1 A3+D4/1', { at: 0.2, bpm: 104, v: 0.6 });
    k.grains(0, 4, 13, (at) => k.tone({ at, d: 0.03, f: k.any(2600, 4600), a: 0.001, r: 0.13, v: k.any(0.01, 0.035), pan: k.any(-0.7, 0.7) })); k.noise({ d: 4.4, f: 520, via: [[0.4, 760], [1, 560]], q: 1, a: 0.8, r: 1, v: 0.04 }); } },
  rails: { d: 9, duck: 0.35, wet: 0.35, make(k) {
    let x = 0; for (let i = 0; i < 26; i++) { k.noise({ at: x, d: 0.05, f: i % 4 ? 900 : 620, q: 0.8, a: 0.004, r: 0.09, v: i % 4 ? 0.09 : 0.17 }); x += Math.max(0.16, 0.5 - i * 0.03); }
    k.play('fiddle', 'D4/.5 D4/.5 A4/.5 A4/.5 | B4/.5 A4/.5 F#4/1 | E4/.5 F#4/.5 D4/2', { at: 2.1, bpm: 112, v: 0.55 }); k.play('concertina', 'D3+A3/2 G3+B3/2 D3+A3/3', { at: 2.1, bpm: 112, v: 0.4 });
    for (const [at, d] of [[1.1, 0.25], [1.5, 0.6]]) for (const f of [587, 740, 880]) k.tone({ at, d, f, a: 0.04, r: 0.18, v: 0.035, pan: 0.4 }); } },
  airships: { d: 9, duck: 0.35, wet: 0.65, make(k) {
    k.play('strings', 'A4/2 D5/1 E5/1 | F#5/4', { at: 0.4, bpm: 78, v: 0.5 }); k.play('horn', 'D3+A3/4 G3+D4/4', { at: 0.4, bpm: 78, v: 0.5 });
    for (const [f, pan] of [[58, -0.6], [61, 0.6]]) k.tone({ d: 7, f, type: 'triangle', low: 420, a: 1.6, r: 1.6, v: 0.11, pan, wob: [6.5, 3] }); } },
  containers: { d: 8, duck: 0.3, wet: 0.5, make(k) {
    for (const f of [98, 147, 196]) k.tone({ at: 0.1, d: 1.9, f, type: 'sawtooth', low: 640, a: 0.12, r: 0.5, v: 0.09 });
    k.play('lowbrass', 'D2+A2/2 | D3+F#3/3', { at: 2.2, bpm: 74, v: 0.55 }); k.play('strings', 'F#4/2 A4/3', { at: 2.2, bpm: 74, v: 0.35 });
    [2.4, 3.3, 4.1, 4.8, 5.4].forEach((at, i) => k.note('metal', 40 + (i * 3) % 7, at, 0.2, 0.4)); } },
  harvesters: { d: 8, duck: 0.35, wet: 0.35, make(k) {
    let x = 0; for (let i = 0; i < 44; i++) { k.tone({ at: x, d: 0.04, f: 74, to: 52, type: 'triangle', a: 0.004, r: 0.07, v: 0.15, pan: -0.5 + i * 0.022 }); x += Math.max(0.14, 0.42 - i * 0.04); }
    for (let i = 0; i < 15; i++) k.noise({ at: 1.2 + i * 0.36, d: 0.1, f: 2100, to: 3000, q: 1.1, a: 0.05, r: 0.12, v: 0.035, pan: -0.4 + i * 0.05 });
    k.play('fiddle', 'D4/.5 F#4/.5 A4/1 | B4/.5 A4/.5 F#4/1 | D4/2', { at: 1.6, bpm: 100, v: 0.55 }); k.play('concertina', 'D3+A3/2 G3+B3/2 D3+A3/3', { at: 1.6, bpm: 100, v: 0.42 }); } },
  megalopolis: { d: 10, duck: 0.3, wet: 0.6, make(k) {
    k.noise({ d: 8, f: 340, via: [[0.5, 620], [1, 360]], q: 0.5, a: 2, r: 2, v: 0.05 });
    [[1.4, -0.7, 370], [3.6, 0.6, 440], [5.7, -0.3, 330]].forEach(([at, pan, f]) => { for (const m of [1, 1.26]) k.tone({ at, d: 0.16, f: f * m, type: 'triangle', a: 0.02, r: 0.2, v: 0.018, pan }); });
    k.play('epiano', 'A3/1 D4/1 F#4/1 B4/1 | A4/4', { at: 0.6, bpm: 80, v: 0.6 }); k.play('strings', 'D3+A3/4 | D3+A3+F#4/3 G3+D4+B4/2', { at: 0.6, bpm: 80, v: 0.5 });
    k.grains(1, 6, 22, (at) => k.tone({ at, d: 0.02, f: k.any(1800, 3600), a: 0.001, r: 0.16, v: k.any(0.006, 0.02), pan: k.any(-0.9, 0.9) })); } },
  'fast-rail': { d: 6, duck: 0.45, wet: 0.5, make(k) {
    k.noise({ d: 2.6, f: 300, via: [[0.55, 2600], [1, 380]], q: 0.9, curve: [[0, 0], [0.55, 1], [1, 0]], v: 0.05, r: 0.3 });
    k.play('glass', 'D5/.25 E5/.25 F#5/.25 A5/.25 | B5/2', { at: 1.2, bpm: 96, v: 0.55 }); k.play('warm', 'G3+D4/1 D3+A3/3', { at: 1.2, bpm: 96, v: 0.5 }); } },
  quantum: { d: 9, duck: 0.35, wet: 0.7, make(k) {
    // Every note at once, until it is asked; then one.
    k.grains(0, 3.6, 60, (at) => k.note('glass', [62, 64, 66, 69, 71, 74, 76, 78, 81][(k.any(0, 9)) | 0] + 12, at, 0.12, k.any(0.04, 0.2)), 0.7);
    for (const [f, p] of [[293, -0.8], [297, 0.8], [440, -0.5], [446, 0.5]]) k.tone({ d: 3.6, f, a: 1.2, r: 0.04, v: 0.03, pan: p });
    k.note('bell', 86, 4.1, 3, 0.55); k.play('celesta', 'D5/1 A5/1 B5/1 F#5/1 | E5/3', { at: 4.7, bpm: 104, v: 0.55 }); k.play('warm', 'D3+A3+E4/7', { at: 4.1, bpm: 104, v: 0.45 }); } },
  'ring-gather': { d: 10, duck: 0.3, wet: 0.6, make(k) {
    // Engines from all sides, and a radio pip from each as it takes its place.
    for (let i = 0; i < 9; i++) { const p = i % 2 ? 0.9 : -0.9; k.noise({ at: i * 0.7, d: 1.5, f: 260, via: [[0.6, 900], [1, 420]], q: 1, a: 0.8, r: 0.4, v: 0.05, pan: p * (1 - i / 10) }); k.tone({ at: i * 0.7 + 1.5, d: 0.08, f: 587 * [1, 1.5, 1.68, 1.26, 1.12][i % 5], a: 0.004, r: 0.12, v: 0.06, pan: p * (1 - i / 10) }); }
    k.play('strings', 'D3+A3/4 | G3+D4/4 | A3+E4/3', { at: 0.4, bpm: 84, v: 0.45 }); k.play('horn', './2 D4/1 A4/1 | B4/1 F#4/1 E4/2 | E4/3', { at: 0.4, bpm: 84, v: 0.55 }); } },
  'ring-closed': { d: 13, duck: 0.15, wet: 0.65, make(k) {
    k.note('metal', 45, 0, 0.6, 0.6); thump(k, 0.05, 50, 0.4, 0.5); k.tone({ d: 2.2, f: 73, to: 110, type: 'sawtooth', low: 420, a: 1.6, r: 0.3, v: 0.1 });
    // The tune goes round from one ear to the other and back to where it began.
    'D4 A4 B4 F#4 E4 D4'.split(' ').forEach((n, i) => k.play('horn', `${n}/2`, { at: 1.4 + i * 0.62, bpm: 97, v: 0.6 }));
    k.play('strings', 'D3+A3+F#4/4 | G3+B3+D4/2 A3+C#4+E4/2 | D3+A3+D4+F#4/5', { at: 1.4, bpm: 84, v: 0.6 }); k.play('choir', './8 | A4/1 B4/1 D5/4', { at: 1.4, bpm: 84, v: 0.5 }); k.grains(6.5, 3, 24, (at) => k.note('celesta', k.any(80, 100) | 0, at, 0.2, k.any(0.05, 0.2))); } },
  'ring-garden': { d: 11, duck: 0.35, wet: 0.55, make(k) {
    k.noise({ d: 3, f: 300, to: 2400, type: 'lowpass', a: 2, r: 1.2, v: 0.12 });
    k.grains(2.4, 5, 90, (at) => k.noise({ at, d: 0.008, f: k.any(2200, 6000), q: 2, a: 0.001, r: 0.03, v: k.any(0.01, 0.05), pan: k.any(-0.9, 0.9) }));
    k.play('flute', 'D5/1 F#5/1 A5/2 | B5/1 A5/1 F#5/2 | E5/3', { at: 2.6, bpm: 88, v: 0.55 }); k.play('harp', 'D3/.5 A3/.5 D4/.5 F#4/.5 A4/.5 F#4/.5 D4/.5 A3/.5 | G3/.5 B3/.5 D4/.5 G4/.5 B4/.5 G4/.5 D4/.5 B3/.5 | D3+A3+F#4/3', { at: 2.6, bpm: 88, v: 0.5 });
    for (const at of [4.6, 6.9, 7.2]) k.tone({ at, d: 0.16, f: 2600, via: [[0.5, 3500], [1, 2900]], a: 0.02, r: 0.05, v: 0.03, pan: 0.6 }); } },
  'ring-crown': { d: 12, duck: 0.2, wet: 0.65, make(k) {
    k.play('lowbrass', 'D3+A3/2 G3+B3/2 | A3+E4/2 D3+F#4/4', { at: 0.2, bpm: 88, v: 0.6 }); k.play('strings', 'D4/1 A4/1 B4/1 F#5/1 | E5/1 A5/1 D6/4', { at: 0.2, bpm: 88, v: 0.6 }); k.play('aah', './4 | A3+C#4+E4/2 D4+F#4+A4/4', { at: 0.2, bpm: 88, v: 0.5 });
    [0, 1.36, 2.73, 4.1].forEach((x) => k.note('deepdrum', 38, x + 0.2, 1, 0.6)); k.grains(4, 4, 20, (at) => k.note('bell', [74, 78, 81, 86, 90][k.any(0, 5) | 0], at, 1, k.any(0.05, 0.2))); } },
  'moon-ring': { d: 10, duck: 0.35, wet: 0.8, make(k) {
    k.play('glass', 'D5/1 A5/1 B5/1 F#5/1 | E5/1 D5/3', { at: 0.4, bpm: 72, v: 0.55 }); k.play('voice', './2 D4/2 | A4/1 F#4/3', { at: 0.4, bpm: 72, v: 0.4 }); k.play('warm', 'D3+A3/4 | G3+B3/1 D3+A3/4', { at: 0.4, bpm: 72, v: 0.45 }); k.note('bell', 74, 0, 3, 0.3); } },
  'ring-dark': { d: 12, duck: 0, minor: true, wet: 0.9, make(k) {
    // Lamps going out, one street at a time.
    [74, 69, 71, 66, 64, 62].forEach((n, i) => { k.note('celesta', n, 0.4 + i * 1.15 + i * i * 0.05, 0.6, 0.5 - i * 0.07); k.noise({ at: 0.9 + i * 1.15 + i * i * 0.05, d: 0.01, f: 1800, q: 2, a: 0.001, r: 0.03, v: 0.1 }); });
    k.tone({ d: 8.5, f: 110, to: 48, a: 0.6, r: 1.5, v: 0.09, type: 'triangle' }); wind(k, 3, 8, 0.05); } },
  'ring-rubble': { d: 11, duck: 0.1, minor: true, wet: 0.9, make(k) {
    k.grains(0, 9, 110, (at) => k.note('glass', k.any(78, 108), at, 0.08, k.any(0.02, 0.14)), 0.9); for (const at of [0.2, 1.3, 2.9]) k.note('metal', 38 + at * 2, at, 0.9, 0.35);
    k.play('voice', 'D4/2 A4/2 | F4/2 E4/4', { at: 2, bpm: 58, v: 0.5 }); k.play('hum', 'D3+A3/8', { at: 2, bpm: 58, v: 0.4 }); } },
  'ring-fall': { d: 18, duck: 0, minor: true, wet: 0.6, make(k) {
    // It lets go; it burns; and it lands, all the way along.
    for (const [f, t2] of [[180, 40], [260, 52], [95, 30]]) k.tone({ d: 4.5, f, to: t2, type: 'sawtooth', low: 700, a: 0.3, r: 0.5, v: 0.12 });
    k.note('metal', 33, 0, 1.5, 0.8); k.note('metal', 40, 0.7, 1, 0.6); k.noise({ at: 1, d: 5, f: 300, to: 3800, q: 0.7, a: 4, r: 0.4, v: 0.16 });
    for (let i = 0; i < 13; i++) { const at = 4.6 + i * 0.72 + k.any(-0.2, 0.2); const p = -0.95 + (i * 0.6) % 1.9; k.noise({ at, d: 0.5, f: k.any(120, 240), to: 40, type: 'lowpass', a: 0.004, r: 1.6, v: 0.32, pan: p }); k.tone({ at, d: 0.4, f: 62, to: 26, a: 0.004, r: 0.9, v: 0.24 }); }
    k.play('choir', 'D4+F4/4 | C4+E4/4 | Bb3+D4/4 | A3+C#4/6', { at: 2, bpm: 62, v: 0.6 }); k.play('lowbrass', 'D2+A2/4 | C2+G2/4 | Bb1+F2/4 | A1+E2/6', { at: 2, bpm: 62, v: 0.6 }); } },
  'sun-begin': { d: 12, duck: 0.2, wet: 0.7, make(k) {
    k.tone({ d: 8, f: 37, to: 55, type: 'sawtooth', low: 240, a: 4, r: 1.5, v: 0.16 }); for (let i = 0; i < 8; i++) k.note('deepdrum', 35, 0.5 + i * 0.95, 0.8, 0.3 + i * 0.05);
    k.play('horn', 'B3/1 F#4/1 G4/1 D4/1 | C#4/2 F#4/4', { at: 1.4, bpm: 63, v: 0.7 }); k.play('strings', 'B2+F#3/4 | G2+D3/2 F#2+C#3+A#3/4', { at: 1.4, bpm: 63, v: 0.55 }); } },
  'sun-giants': { d: 13, duck: 0.15, minor: true, wet: 0.75, make(k) {
    // Two old lights go out.
    k.play('glass', 'F#6/3 D6/3', { at: 0.3, bpm: 60, v: 0.5 }); k.noise({ at: 2, d: 6, f: 60, to: 210, type: 'lowpass', a: 3, r: 2, v: 0.3 }); for (const at of [2.2, 4.4, 6.3]) k.note('iron', 38, at, 2.5, 0.6);
    k.play('choir', 'B3+D4/3 | A3+C#4/3 | G3+B3/3 | F#3+A#3+C#4/4', { at: 2.2, bpm: 72, v: 0.6 }); k.play('lowbrass', 'B2/3 | A2/3 | G2/3 | F#2/4', { at: 2.2, bpm: 72, v: 0.6 }); } },
  'sun-ring': { d: 24, duck: 0, wet: 0.7, make(k) {
    // The last piece slides in. Silence. Then the tune that has never finished finishes.
    k.tone({ d: 2.6, f: 55, to: 220, type: 'sawtooth', low: 900, a: 2.2, r: 0.05, v: 0.12 }); k.noise({ d: 2.6, f: 200, to: 5200, q: 0.8, a: 2.4, r: 0.05, v: 0.12 }); k.note('metal', 50, 2.65, 1.6, 0.8); thump(k, 2.65, 44, 0.6, 0.7);
    k.play('voice', 'D4/1 A4/1 B4/1 F#4/1 | E4/2', { at: 5, bpm: 72, v: 0.6 });
    const o = { at: 10.2, bpm: 72 };
    k.play('strings', 'D5/1 A5/1 B5/1 F#5/1 | E5/2 A5/2 | D6/6', { ...o, v: 0.75 }); k.play('aah', 'D4+F#4+A4/4 | G4+B4/2 A4+C#5+E5/2 | D4+F#4+A4+D5/6', { ...o, v: 0.6 }); k.play('lowbrass', 'D3+A3/4 | G2+D3/2 A2+E3/2 | D2+A2+D3/6', { ...o, v: 0.7 }); k.play('horn', 'D4/1 A4/1 B4/1 F#4/1 | E4/2 C#4/2 | D4/6', { ...o, v: 0.65 });
    [0, 4, 6, 8, 9, 10].forEach((b) => k.note('deepdrum', 38, 10.2 + (b * 60) / 72, 1.2, 0.65)); k.grains(16.8, 5, 46, (at) => k.note('bell', [74, 78, 81, 86, 90, 93][k.any(0, 6) | 0], at, 1.4, k.any(0.05, 0.22)), 1.3); } },
  heirs: { d: 14, duck: 0.15, wet: 0.6, make(k) {
    // The caretakers' music box finds the tune its makers used to sing, and the rest of the band is still in there.
    k.play('musicbox', 'D5/1 A5/1 B5/1 F#5/1 | E5/3', { bpm: 72, v: 0.7 }); k.tone({ at: 0.2, d: 9, f: 60, type: 'triangle', a: 1.5, r: 1.5, v: 0.05, wob: [2.2, 30] });
    k.play('epiano', 'D4/1 A4/1 B4/1 F#4/1 | E4/2 A4/4', { at: 5.2, bpm: 80, v: 0.55 }); k.play('strings', 'D3+A3+F#4/4 | A2+E3+C#4/2 D3+A3+D4/5', { at: 5.2, bpm: 80, v: 0.6 });
    k.grains(4.4, 0.8, 5, (at) => { const f = k.any(800, 1500); k.tone({ at, d: 0.07, f, to: f * k.any(0.8, 1.5), fm: [1.5, 0.5], a: 0.004, r: 0.03, v: 0.035 }); }); } },
  'blue-sky': { d: 14, duck: 0.15, wet: 0.6, make(k) {
    k.play('strings', 'F4/2 A4/2 C#5/4 | D5/6', { bpm: 66, v: 0.8 });
    k.play('strings', 'F3+A3/4 F3+A3/4 | D3+A3+F#4/6', { bpm: 66, v: 0.6 });
    k.play('warm', './4 G#5/4 | A5/6', { bpm: 66, v: 0.35 });
    k.play('hum', 'D3+F3/4', { bpm: 66, v: 0.7 });
    k.play('harp', 'D5/.25 F#5/.25 A5/.25 D6/.25 F#6/1', { at: 7.3, bpm: 66, v: 0.4 }); } },
  guild: { d: 5, duck: 0.5, minor: true, wet: 0.4, make(k) {
    k.play('marimba', 'A4/.5 B4/.5 E5/2', { bpm: 104, v: 0.8 }); k.play('marimba', './1 D4/2', { bpm: 104, v: 0.5 });
    k.grains(0.7, 1.9, 12, (at) => k.tone({ at, d: 0.05, f: k.any(400, 1300), to: k.any(1400, 2200), a: 0.01, r: 0.03, v: 0.035, pan: k.any(-0.6, 0.6) })); } },
  green: { d: 8, duck: 0.4, wet: 0.5, make(k) {
    k.play('harp', 'D4/.5 F#4/.5 G#4/.5 A4/.5 D5/.5 F#5/.5 G#5/.5 A5/.5 D6/2', { bpm: 108, v: 0.65 });
    k.play('warm', 'D3+A3+F#4/8', { at: 0.6, bpm: 108, v: 0.5 }); k.play('flute', 'D5/4', { at: 2.3, bpm: 84, v: 0.7 });
    k.grains(0.5, 4, 26, (at) => k.noise({ at, d: 0.04, f: k.any(2500, 5000), q: 1, a: 0.02, r: 0.08, v: 0.018, pan: k.any(-0.8, 0.8) })); } },
  'new-clade': { d: 5, duck: 0.45, minor: true, wet: 0.35, make(k) {
    k.play('pizz', 'D4/.5 A4/.5 B4/1', { bpm: 112, v: 0.9 }); k.play('pizz', './1 D3+F#4/1', { bpm: 112, v: 0.6 });
    k.t += 1.7; if (k.more.clade) call(k, k.more.clade); } },
  leap: { d: 3, duck: 0.6, minor: true, wet: 0.4, make(k) { k.play('pizz', 'E4/.5 A4/.5 B4/1', { bpm: 120, v: 0.8 }); k.play('bell', './1 B5/1', { bpm: 120, v: 0.25 }); } },
  stones: { d: 8, duck: 0.3, wet: 0.7, make(k) {
    for (const [at, v] of [[0, 0.9], [0.9, 0.75], [2.1, 0.9], [2.45, 0.5], [3.4, 0.7]]) k.note('stone', 74 + k.any(-1, 1), at, 0.2, v);
    k.play('voice', 'A4/3', { at: 2.6, bpm: 52, v: 0.6 }); k.play('hum', 'D3+A3/3', { at: 2.8, bpm: 52, v: 0.35 }); } },
  sapience: { d: 18, duck: 0, wet: 0.9, make(k) {
    k.play('voice', 'D4/2 A4/2 B4/2 F#4/2 | E4/8', { at: 2, bpm: 58, v: 0.9 });
    k.play('warm', 'A2+E3+A3+C#4/3 D3+A3+D4+F#4/5', { at: 2 + 8 * 60 / 58, bpm: 58, v: 0.8 });
    k.play('glass', './1 A5/1 D6/1 F#6/1 E6/3', { at: 11, bpm: 58, v: 0.25 }); } },
  flame: { d: 9, duck: 0.25, wet: 0.35, make(k) {
    if (k.more.sea) { k.noise({ d: 2.4, f: 900, to: 2600, q: 0.8, a: 0.4, r: 1.6, v: 0.07 }); k.grains(0.3, 5, 40, (at) => k.tone({ at, d: 0.05, f: k.any(200, 700), to: k.any(700, 1200), a: 0.01, r: 0.03, v: 0.05 })); } else {
      for (const at of [0, 0.35, 0.8]) k.note('stone', 84, at, 0.1, 0.8);
      k.noise({ at: 0.85, d: 0.6, f: 500, to: 1500, q: 0.8, a: 0.25, r: 1.4, v: 0.09 }); crackle(k, 0.9, 6.5, 80, 0.11, 0.9); }
    k.play('frame', 'D3/1 ./.5 D3/.5 D3/1 D3/1 D3/1 ./.5 D3/.5 D3/2', { at: 2, bpm: 84, v: 0.5 });
    k.play('bone', 'D4/1 F4/1 A4/3', { at: 2, bpm: 84, oct: 1, v: 0.65 }); k.play('hum', 'D3+A3/6', { at: 2, bpm: 84, v: 0.4 }); } },
  'age-turn': { d: 7, duck: 0.2, wet: 0.5, make(k) {
    const lead = LEAD[k.more.age] ?? 'horn';
    k.play(lead, 'A4/1 B4/1 D5/4', { bpm: 84, v: 0.8 }); k.play('horn', 'D4/1 G4/1 F#4/4', { bpm: 84, v: 0.45 });
    k.play('strings', './2 D3+A3+F#4/4', { bpm: 84, v: 0.8 }); k.play('deepdrum', 'D2/1 D2/1 D2/4', { bpm: 84, v: 0.29 }); k.play('bell', './2 D5/4', { bpm: 84, v: 0.2 }); } },
  invention: { d: 4, duck: 0.45, minor: true, wet: 0.4, make(k) { k.play('bell', 'B4/.5 E5/.5 F#5/2', { bpm: 104, v: 0.4 }); k.play('celesta', 'B5/.5 E6/.5 F#6/2', { bpm: 104, v: 0.3 }); STROKES[k.more.n]?.(k, 1); } },
  coal: { d: 8, duck: 0.25, wet: 0.45, make(k) {
    k.play('lowbrass', 'E3/2 B3/2 C4/4', { bpm: 80, v: 0.8 }); k.play('lowbrass', 'E2/4 A2/4', { bpm: 80, v: 0.6 });
    for (const at of [0.3, 1.05, 1.8, 2.55]) { k.note('stone', 65, at, 0.1, 0.9); k.note('metal', 81, at, 0.2, 0.25); debris(k, at + 0.06, 0.4, 5, 0.3); }
    k.grains(3.4, 3, 26, (at) => k.noise({ at, d: 0.05, f: k.any(1800, 3600), q: 1, a: 0.03, r: 0.12, v: 0.02, pan: k.any(-0.8, 0.8) })); } },
  oil: { d: 8, duck: 0.25, wet: 0.45, make(k) {
    k.noise({ d: 5, f: 300, via: [[0.25, 1100], [1, 700]], q: 0.7, curve: [[0, 0], [0.18, 1], [0.6, 0.6], [1, 0.1]], r: 1.4, v: 0.13 });
    k.tone({ d: 4, f: 46, to: 70, type: 'sawtooth', low: 260, a: 0.6, r: 1.2, v: 0.13 });
    k.play('lowbrass', 'E3/1 B3/1 E4/2 D#4/4', { at: 0.5, bpm: 80, v: 0.85 }); k.play('lowbrass', 'E2/2 B2/2 C3/4', { at: 0.5, bpm: 80, v: 0.6 }); } },
  want: { d: 7, duck: 0.4, minor: true, wet: 0.7, make(k) {
    k.play('reed', 'E4/2 D4/2 B3/4', { bpm: 88, oct: -1, v: 0.75 });
    for (const at of [0.8, 2.6, 4.9, 5.5]) k.tone({ at, d: 0.03, f: 900, to: 1700, a: 0.003, r: 0.09, v: 0.1, pan: k.any(-0.5, 0.5) }); } },
  'no-flame': { d: 10, duck: 0.3, wet: 0.7, make(k) { k.play('celesta', 'B4/2', { bpm: 80, v: 0.7 }); k.play('celesta', 'A4/2', { at: 1.7, bpm: 80, v: 0.6 }); k.play('celesta', 'F4/4', { at: 3.9, bpm: 80, v: 0.5 }); k.play('warm', 'D3+F3/5', { at: 3.6, bpm: 80, v: 0.35 }); wind(k, 0.5, 7, 0.045); } },
  war: { d: 6, duck: 0.3, wet: 0.35, make(k) {
    k.play('lowbrass', 'E3/1 E3/1 F3/2 E3/2', { bpm: 92, v: 0.8 }); k.play('lowbrass', 'E2+B2/2 F2+C3/2 E2+B2/2', { bpm: 92, v: 0.6 });
    k.play('deepdrum', 'E2/.5 E2/.5 E2/1 E2/.5 E2/.25 E2/.25 E2/1 E2/.5 E2/.5 E2/1', { bpm: 92, v: 0.40 }); k.play('frame', './.5 E3/.5 ./.5 E3/.5 ./.5 E3/.5 ./.5 E3/.5 ./1 E3/1', { bpm: 92, v: 0.5 }); } },
  peace: { d: 6, duck: 0.5, minor: true, wet: 0.6, make(k) { k.play('strings', 'D4/1 F#4/1 A4/3', { bpm: 78, v: 0.75 }); k.play('warm', 'D3+A3/5', { bpm: 78, v: 0.6 }); k.play('bell', './2 D5/3', { bpm: 78, v: 0.35 }); } },
  worst: { d: 16, duck: 0, wet: 0.4, make(k) {
    // Hearing gone: a thin ringing, then the ground.
    k.noise({ d: 0.02, f: 6000, type: 'highpass', a: 0.001, r: 0.05, v: 0.12 });
    k.tone({ d: 8, f: 3150, a: 0.01, r: 5, v: 0.028 }); k.tone({ d: 8, f: 3163, a: 0.4, r: 5, v: 0.016 });
    k.noise({ at: 4, d: 9, f: 90, to: 48, type: 'lowpass', curve: [[0, 0], [0.06, 1], [0.2, 0.5], [0.32, 0.8], [1, 0.05]], r: 2, v: 0.2 });
    k.noise({ at: 4.1, d: 8, f: 420, to: 130, q: 0.7, curve: [[0, 0], [0.09, 1], [0.4, 0.4], [1, 0]], r: 1, v: 0.09 });
    k.play('sub', 'F#2/9', { at: 4.2, bpm: 60, v: 0.8, fixed: true }); } },
  plague: { d: 9, duck: 0.25, wet: 0.6, make(k) {
    k.play('strings', 'A4/2 G4/2 F4/2 E4/4', { bpm: 72, v: 0.55 }); k.play('cello', 'F3/2 E3/2 D3/2', { bpm: 72, v: 0.45 }); k.play('hum', 'D3/4', { bpm: 72, v: 0.5 });
    for (const at of [0.1, 3.4, 6.7]) k.play('bell', 'D4/1', { at, bpm: 72, v: 0.3 }); } },
  ending: { d: 16, duck: 0, wet: 0.8, make(k) {
    k.play('flute', 'E4/2 F#4/2 B4/2 A4/2 | D4/8', { at: 0.6, bpm: 66, oct: 1, v: 0.7 }); wind(k, 0, 13, 0.05);
    const t = k.t; for (const at of [9.4, 11.6, 13.2]) { k.t = t + at; call(k, 10); } k.t = t; } },
  departure: { d: 32, duck: 0, wet: 0.6, make(k) {
    const o = { bpm: 66 };
    k.noise({ d: 22, f: 70, to: 160, type: 'lowpass', curve: [[0, 0], [0.3, 1], [0.6, 0.7], [1, 0]], r: 3, v: 0.1 }); k.noise({ at: 2, d: 18, f: 300, to: 1400, q: 0.6, curve: [[0, 0], [0.35, 1], [1, 0]], r: 2, v: 0.04 });
    k.play('strings', 'D3+A3+D4+F#4/4 | A2+E3+A3+C#4/2 E3+B3+G#4/2 | D3+A3+D4+F#4/8', { ...o, v: 0.7 });
    k.play('horn', 'D4/1 A4/1 B4/1 F#4/1 | E4/2 A4/2 | D4/8', { ...o, v: 0.75 });
    const at = 16 * 60 / 66;
    k.play('strings', 'D4/1 A4/1 B4/1 F#5/1 | E5/2 A5/2 | D6/9', { ...o, at, v: 0.85 }); k.play('horn', 'D4/1 A4/1 B4/1 F#5/1 | E5/2 A5/2 | D5/9', { ...o, at, v: 0.7 });
    k.play('aah', 'D4+F#4+A4/4 | C#4+E4+A4/2 E4+G#4+B4/2 | D4+F#4+A4+D5/9', { ...o, at, v: 0.7 }); k.play('lowbrass', 'D3+A3/4 | A2+E3/2 E2+B2/2 | D2+A2+D3/9', { ...o, at, v: 0.7 });
    k.play('deepdrum', 'D2/1 ./1 D2/1 D2/1 | D2/1 D2/1 D2/.5 D2/.5 D2/1 | D2/8', { ...o, at, v: 0.38 }); k.play('harp', 'D4/.5 A4/.5 D5/.5 F#5/.5 A5/.5 D6/.5 F#6/.5 A6/.5', { ...o, at: at + 8 * 60 / 66, v: 0.45 }); k.play('gong', 'D2/8', { ...o, at: at + 8 * 60 / 66, v: 0.4 }); } },
  caretakers: { d: 9, duck: 0.4, wet: 0.5, make(k) { k.play('musicbox', 'D5/.5 ./1 A5/.5 ./1 B5/.5 F#5/2', { bpm: 76, v: 0.75 }); k.tone({ at: 2.5, d: 4, f: 147 * 2 ** (k.shift / 12), a: 1.2, r: 1.6, v: 0.07 }); k.t += 5; k.grains(0, 1.4, 4, (at) => { const f = k.any(800, 1500); k.tone({ at, d: 0.08, f, to: f * k.any(0.7, 1.4), fm: [1.5, 0.5], a: 0.004, r: 0.03, v: 0.035 }); }); } },
  'great-impact': { d: 14, duck: 0, wet: 0.6, make(k) {
    rush(k, 1, 0.02);
    thump(k, 1, 46, 0.6, 1.4); k.noise({ at: 1, d: 6, f: 900, to: 90, type: 'lowpass', curve: [[0, 1], [0.1, 0.55], [1, 0]], r: 1, v: 0.18 });
    k.play('lowbrass', 'D2+D3/2 Eb2+Eb3+Bb3/6', { at: 1, bpm: 60, v: 0.9 }); k.play('gong', 'D2/6', { at: 1, bpm: 60, v: 0.6 }); k.play('deepdrum', 'D2/2 D2/1 D2/1 D2/2', { at: 1, bpm: 60, v: 0.38 });
    k.grains(2.4, 9, 60, (at, u) => k.tone({ at, d: 0.5, f: 4200 * (1 - 0.7 * u) * k.any(0.8, 1.2), to: 600, a: 0.05, r: 0.3, v: 0.009, pan: k.any(-0.9, 0.9) })); debris(k, 1.3, 5, 40, 0.35); } },
  'new-moon': { d: 10, duck: 0.2, wet: 0.8, make(k) { k.play('rim', 'A4/2 E5/2 F#5/4', { bpm: 66, v: 0.8 }); k.play('rim', './2 A4/2 D5/4', { bpm: 66, v: 0.4 }); k.play('sub', 'D2/3 ./1 D2/3', { bpm: 66, v: 0.5 }); k.noise({ at: 1.5, d: 6, f: 420, q: 0.8, curve: [[0, 0], [0.25, 1], [0.5, 0.2], [0.75, 1], [1, 0]], r: 0.5, v: 0.035 }); } },
  // Troubles: each is a short warning that can be told from the others with the eyes shut.
  cooling: { d: 10, duck: 0.3, wet: 0.8, make(k) {
    k.play('glass', 'A5/2 F5/2 D5/2 C#5/6', { bpm: 78, v: 0.6 }); k.play('strings', './4 D3+A3/4 D3+G#3/5', { bpm: 78, v: 0.4 });
    k.noise({ d: 9, f: 620, via: [[0.4, 1100], [0.7, 480], [1, 760]], q: 5, a: 2, r: 3, v: 0.08 }); } },
  warming: { d: 9, duck: 0.3, wet: 0.45, make(k) {
    k.play('lowbrass', 'D3/2 Eb3/2 F3/2 F#3+C4/5', { bpm: 88, v: 0.65 }); k.play('deepdrum', 'D2/2 D2/2 D2/1 D2/1 D2/3', { bpm: 88, v: 0.4 });
    k.noise({ d: 8, f: 2600, to: 5200, soft: true, q: 0.6, a: 5, r: 2, v: 0.07 }); } },
  drought: { d: 10, duck: 0.2, wet: 0.7, make(k) {
    k.play('cello', './1 D3/4 A2/6', { bpm: 66, v: 0.4 });
    ['D5/1', 'A4/1', 'G4/1'].forEach((n, i) => k.play('celesta', n, { at: 0.2 + i * (1.5 + i * 0.6), bpm: 60, v: 0.7 - i * 0.16 }));
    k.noise({ at: 2, d: 7, f: 1500, to: 900, soft: true, q: 0.7, a: 3, r: 3, v: 0.05 }); } },
  choking: { d: 10, duck: 0.25, wet: 0.6, make(k) {
    k.play('hum', 'D3/2 ./1 C3/2 ./1 Bb2/3', { bpm: 62, v: 0.75 }); k.play('sub', 'D2/9', { bpm: 62, v: 0.5 });
    for (let i = 0; i < 14; i++) k.tone({ at: 0.6 + i * 0.52 + (i % 3) * 0.13, d: 0.16, f: 130 + (i * 37) % 90, to: 330 + (i * 53) % 160, a: 0.02, r: 0.09, v: 0.1, pan: ((i * 7) % 11) / 6 - 0.9 }); } },
  blight: { d: 9, duck: 0.25, wet: 0.5, make(k) {
    k.play('cello', 'D3/2 Eb3/1 D3/1 Ab2/6', { bpm: 80, v: 0.6 }); k.play('strings', './4 D4+Eb4/6', { bpm: 80, v: 0.28 });
    for (let i = 0; i < 46; i++) k.noise({ at: 0.3 + 6.6 * Math.sqrt(i / 46), d: 0.012, f: 2400 + (i * 311) % 2600, q: 6, a: 0.002, r: 0.03, v: 0.11, pan: ((i * 5) % 13) / 6.5 - 1 }); } },
  weathered: { d: 9, duck: 0.2, wet: 0.6, make(k) {
    k.play('celesta', 'D5/1 A5/1 B5/1 F#5/1 A5/2', { bpm: 92, v: 0.65 }); k.play('strings', 'D3+A3/2 G3+B3+D4/2 A3+C#4+E4/2 D3+A3+D4+F#4/5', { bpm: 92, v: 0.65 });
    k.play('bell', './6 D5+A5/4', { bpm: 92, v: 0.3 }); } },
  toll: { d: 12, duck: 0.15, wet: 0.75, make(k) {
    k.play('cello', 'D3/3 C3/3 Bb2/3 A2/5', { bpm: 72, v: 0.7 }); k.play('hum', 'D3/6 G2+D3/6', { bpm: 72, v: 0.4 });
    for (const at of [0.1, 2.6, 5.1, 7.6]) k.play('bell', 'D3/2', { at, bpm: 72, v: 0.45 }); } },
  wick: { d: 4, duck: 0.6, wet: 0.6, make(k) {
    k.play('celesta', 'D5/1 F#5/1 A5/3', { bpm: 132, v: 0.7 }); k.play('bell', './2 A5/3', { bpm: 132, v: 0.22 }); } },
  cinder: { d: 4, duck: 0.5, wet: 0.45, make(k) {
    k.play('cello', 'D3/.5 Eb3/.5 G#3/1 A3/2', { bpm: 126, v: 0.6 }); k.play('glass', './1 G#5/1 A5/2', { bpm: 126, v: 0.35 });
    for (let i = 0; i < 22; i++) k.noise({ at: 0.1 + i * 0.13 + (i % 4) * 0.04, d: 0.012, f: 1500 + (i * 413) % 3800, q: 5, a: 0.002, r: 0.03, v: 0.13, pan: ((i * 5) % 11) / 5.5 - 1 }); } },
  truce: { d: 7, duck: 0.4, wet: 0.65, make(k) {
    k.play('strings', 'D3+A3+F#4/2 C#3+A3+E4/2 D3+A3+D4/5', { bpm: 84, v: 0.6 }); k.play('celesta', './3 A5/1 F#5/1 D5/3', { bpm: 84, v: 0.5 }); } },
  waymark: { d: 6, duck: 0.5, wet: 0.6, make(k) {
    k.play('horn', 'D4/1 A4/1 D5/2 E5/4', { bpm: 104, v: 0.6 }); k.play('strings', './2 D3+A3+F#4/2 A3+C#4+E4/4', { bpm: 104, v: 0.45 }); k.play('celesta', './4 A5/1 C#6/1 E6/2', { bpm: 104, v: 0.4 }); } },
  'moon-low': { d: 8, duck: 0.3, wet: 0.75, make(k) {
    k.play('strings', 'D3+A3/3 Eb3+Bb3/1 D3+A3/6', { bpm: 72, v: 0.6 }); k.play('deepdrum', './3 D2/1 ./2 D2/3', { bpm: 72, v: 0.35 });
    k.noise({ at: 1.6, d: 2.4, f: 180, to: 90, q: 6, a: 0.4, r: 1.4, v: 0.14 }); k.noise({ at: 4.2, d: 2.2, f: 260, to: 110, q: 7, a: 0.3, r: 1.4, v: 0.1 }); } },
  goal: { d: 12, duck: 0, wet: 0.5, make(k) {
    k.play('horn', 'D4/.5 F#4/.5 A4/.5 D5/.5 B4/1 A4/1 D5/4', { bpm: 96, v: 0.85 }); k.play('lowbrass', 'D3/1 A3/1 G3/1 A3/1 D3+A3+F#4/4', { bpm: 96, v: 0.6 });
    k.play('strings', './2 G3+B3+D4/1 A3+C#4+E4/1 D3+A3+D4+F#4/5', { bpm: 96, v: 0.7 }); k.play('deepdrum', 'D2/1 D2/1 D2/.5 D2/.5 D2/1 D2/3', { bpm: 96, v: 0.34 }); k.play('bell', './4 D5+A5/4', { bpm: 96, v: 0.25 }); } },
};

const asteroid = (k, icy) => {
  rush(k, 0.75, 0.05);
  k.noise({ at: 0.78, d: 0.004, f: 3000, type: 'highpass', a: 0.001, r: 0.03, v: 0.2 }); thump(k, 0.79, 45, 0.55, 0.9); k.noise({ at: 0.79, d: 1.4, f: 1300, to: 110, type: 'lowpass', curve: [[0, 1], [0.15, 0.5], [1, 0]], r: 0.4, v: 0.16 });
  debris(k, 0.95, 2.2, 26, 0.35);
  if (icy) { glassy(k, 0.9, 2.6, 34, 0.22); k.noise({ at: 1.1, d: 3.4, f: 3400, to: 5200, q: 0.7, curve: [[0, 0], [0.12, 1], [0.5, 0.5], [1, 0]], r: 0.6, v: 0.05 }); }
};
const works = (make) => ({ d: 3.4, every: 0.5, make(k) { motor(k); make(k); } });

export const ACTIONS = {
  raise: { d: 1.2, every: 0.8, make(k) { k.noise({ d: 1, f: 90, to: 135, q: 2, a: 0.25, r: 0.4, v: 0.2 }); k.noise({ d: 1, f: 330, to: 500, q: 2.5, a: 0.25, r: 0.35, v: 0.07 }); k.grains(0, 1, 16, (at) => k.noise({ at, d: 0.004, f: k.any(500, 1900), q: 2, a: 0.001, r: 0.03, v: k.any(0.03, 0.12), pan: k.any(-0.5, 0.5) })); } },
  lower: { d: 1.4, every: 0.8, make(k) { k.noise({ d: 1, f: 135, to: 88, q: 2, a: 0.12, r: 0.8, v: 0.2 }); k.noise({ d: 1, f: 520, to: 300, q: 2, a: 0.12, r: 0.8, v: 0.06 }); k.grains(0, 1.2, 9, (at) => k.noise({ at, d: 0.004, f: k.any(300, 1100), q: 2, a: 0.001, r: 0.04, v: k.any(0.03, 0.1), pan: k.any(-0.5, 0.5) }), 1.6); } },
  volcano: { d: 5, make(k) {
    k.noise({ d: 0.03, f: 700, type: 'lowpass', a: 0.002, r: 0.2, v: 0.35 }); thump(k, 0, 50, 0.4, 0.6);
    k.tone({ d: 3, f: 42, type: 'sawtooth', low: 380, wob: [3.1, 120], curve: [[0, 0.3], [0.12, 1], [0.6, 0.6], [1, 0]], v: 0.22, r: 0.3 }); k.noise({ d: 3.6, f: 500, via: [[0.15, 900], [1, 220]], q: 0.6, curve: [[0, 0.5], [0.12, 1], [0.5, 0.6], [1, 0]], r: 0.5, v: 0.17 });
    debris(k, 0.4, 2.4, 22, 0.3); k.noise({ at: 1.6, d: 2.8, f: 5200, q: 0.8, a: 1.2, r: 1, v: 0.025 }); } },
  quake: { d: 4, make(k) {
    for (const [at, v] of [[0, 0.7], [1, 1], [2.2, 0.6]]) { k.noise({ at, d: 0.9, f: 58, to: 40, type: 'lowpass', a: 0.35, r: 0.6, v: 0.24 * v }); k.noise({ at, d: 0.9, f: 170, to: 110, q: 1, a: 0.35, r: 0.6, v: 0.15 * v }); }
    k.grains(0.3, 3, 34, (at) => knock(k, at, k.any(50, 76), k.any(0.06, 0.35))); } },
  wave: { d: 6, make(k) { k.noise({ d: 1.3, f: 2600, to: 4200, q: 0.9, a: 0.3, r: 0.3, v: 0.05 }); k.grains(0.1, 1.2, 24, (at) => k.note('stone', k.any(80, 98), at, 0.1, k.any(0.03, 0.14))); k.noise({ at: 2.1, d: 3.2, f: 2800, to: 260, type: 'lowpass', q: 0.5, curve: [[0, 0], [0.32, 1], [0.6, 0.6], [1, 0.08]], r: 0.8, v: 0.24 }); k.noise({ at: 2.6, d: 2, f: 80, type: 'lowpass', a: 0.6, r: 0.8, v: 0.18 }); } },
  storm: { d: 5, make(k) {
    for (const [side, f, wait] of [[-0.7, 480, 0], [0.7, 640, 0.9]]) k.noise({ at: wait, d: 3.6, f, via: [[0.3, f * 1.7], [0.6, f * 1.1], [1, f * 1.5]], q: 4, a: 1, r: 0.9, v: 0.1, pan: side });
    k.noise({ d: 4.4, f: 1700, soft: true, q: 0.5, a: 1.2, r: 0.8, v: 0.06 }); k.noise({ at: 1.9, d: 2.4, f: 130, type: 'lowpass', curve: [[0, 0], [0.08, 1], [0.3, 0.35], [0.45, 0.7], [1, 0]], r: 0.3, v: 0.2 }); } },
  asteroid: { d: 3.5, make: (k) => asteroid(k) },
  comet: { d: 5, make: (k) => asteroid(k, true) },
  // An asteroid, and what crawls out of it: the same arrival heard backwards.
  mirror: { d: 5, wet: 0.5, make(k) {
    rush(k, 0.75, 0.04); thump(k, 0.79, 60, 0.4, 0.6); k.noise({ at: 0.79, d: 0.9, f: 900, to: 160, type: 'lowpass', curve: [[0, 1], [0.2, 0.4], [1, 0]], r: 0.3, v: 0.12 });
    [74, 81, 80, 86].forEach((key, i) => k.tone({ at: 1.5 + i * 0.5, d: 0.62, f: 440 * 2 ** ((key + k.shift - 69) / 12), curve: [[0, 0], [0.6, 0.15], [1, 1]], r: 0.02, v: 0.1, pan: i % 2 ? -0.6 : 0.6 }));
    k.noise({ at: 1.4, d: 2.3, f: 5200, to: 1800, q: 0.8, curve: [[0, 0], [0.7, 0.3], [1, 1]], r: 0.03, v: 0.035 }); } },
  'moon-catch': { d: 4, wet: 0.6, make(k) { k.tone({ d: 2.6, f: 200, to: 55, a: 0.5, r: 1.2, v: 0.2 }); k.tone({ d: 2.6, f: 402, to: 111.5, type: 'triangle', a: 0.5, r: 1.2, v: 0.12 }); k.tone({ d: 2.6, f: 600, to: 164, a: 0.6, r: 1, v: 0.05 }); } },
  'moon-sling': { d: 3, wet: 0.7, make(k) { k.tone({ d: 1.9, f: 55, to: 220, a: 0.2, r: 0.8, v: 0.18 }); k.tone({ d: 1.9, f: 111, to: 450, type: 'triangle', a: 0.2, r: 0.8, v: 0.1 }); k.noise({ at: 1, d: 1, f: 1500, to: 5000, q: 1.5, a: 0.5, r: 0.8, v: 0.02 }); } },
  seed: { d: 3, make(k) { k.tone({ d: 0.06, f: 480, to: 1250, a: 0.006, r: 0.07, v: 0.2 }); k.tone({ at: 0.13, d: 0.04, f: 800, to: 1600, a: 0.004, r: 0.05, v: 0.09 }); k.t += 0.55; call(k, k.more.clade); } },
  spores: { d: 0.8, every: 0.5, make(k) { k.noise({ d: 0.3, f: 2800, to: 5200, q: 0.8, a: 0.1, r: 0.4, v: 0.05 }); k.grains(0.05, 0.6, 7, (at) => k.tone({ at, d: 0.02, f: k.any(2600, 5200), a: 0.003, r: 0.06, v: 0.02, pan: k.any(-0.7, 0.7) })); } },
  spark: { d: 2.5, wet: 0.7, make(k) { k.play('glass', 'A5/1', { v: 0.9 }); [1, 2, 3, 4, 5, 6].forEach((h, i) => k.tone({ at: 0.08 * i, d: 0.3, f: 880 * 2 ** (k.shift / 12) * (1 + i / 2), a: 0.05, r: 0.7, v: 0.035 / (1 + i * 0.4), pan: k.any(-0.6, 0.6) })); } },
  cull: { d: 0.9, every: 0.6, make(k) { k.noise({ d: 0.7, f: 4000, to: 180, type: 'lowpass', soft: true, a: 0.06, r: 0.25, v: 0.1 }); } },
  wildfire: { d: 5, make(k) { crackle(k, 0, 4.4, 130, 0.16, 0.75); k.noise({ d: 4, f: 260, to: 520, q: 0.6, curve: [[0, 0], [0.6, 1], [1, 0]], r: 0.7, v: 0.12 }); k.noise({ d: 4, f: 1100, to: 1900, q: 0.7, curve: [[0, 0], [0.7, 1], [1, 0]], r: 0.7, v: 0.05 }); } },
  sickness: { d: 2.5, make(k) { k.noise({ d: 0.12, f: 700, to: 380, q: 1, a: 0.02, r: 0.12, v: 0.12 }); for (const [r, a] of [[1, 1], [1.19, 0.6], [1.48, 0.4], [2.03, 0.35]]) k.tone({ at: 0.28, d: 1.8, f: 233 * r, to: 214 * r, curve: [[0, 1], [0.3, 0.45], [1, 0]], r: 0.1, v: 0.12 * a }); } },
  lift: { d: 0.6, make(k) { k.noise({ d: 0.4, f: 900, to: 2200, q: 3, a: 0.2, r: 0.2, v: 0.07 }); k.tone({ d: 0.4, f: 440, to: 587, a: 0.15, r: 0.2, v: 0.06 }); } },
  drop: { d: 0.6, make(k) { k.noise({ d: 0.3, f: 2000, to: 800, q: 3, a: 0.08, r: 0.2, v: 0.06 }); k.tone({ d: 0.3, f: 587, to: 440, a: 0.05, r: 0.2, v: 0.06 }); knock(k, 0.34, 52, 0.35); } },
  settle: { d: 2, make(k) { knock(k, 0, 57, 0.8); knock(k, 0.33, 58, 0.9); knock(k, 0.66, 57, 1); k.noise({ at: 0.95, d: 0.35, f: 1600, to: 2600, q: 0.8, a: 0.12, r: 0.25, v: 0.05 }); crackle(k, 1.35, 1.2, 16, 0.12); } },
  test: { d: 9, duck: 0.1, make(k) { k.noise({ d: 0.006, f: 5000, type: 'highpass', a: 0.001, r: 0.03, v: 0.15 }); k.tone({ d: 3, f: 3150, a: 0.05, r: 2.4, v: 0.02 }); k.noise({ at: 3, d: 5, f: 75, to: 42, type: 'lowpass', curve: [[0, 0], [0.07, 1], [0.3, 0.5], [0.4, 0.7], [1, 0]], r: 0.8, v: 0.25 }); k.noise({ at: 3, d: 4.4, f: 330, to: 120, q: 0.8, curve: [[0, 0], [0.08, 1], [1, 0]], r: 0.5, v: 0.12 }); } },
  smog: { d: 1, every: 0.7, make(k) { k.noise({ d: 0.7, f: 420, to: 260, q: 0.6, a: 0.05, r: 0.35, v: 0.13 }); for (let i = 0; i < 9; i++) k.noise({ at: 0.05 + i * 0.07, d: 0.008, f: 1900, q: 5, a: 0.002, r: 0.03, v: 0.06 }); } },
  co2: works((k) => k.noise({ at: 1.3, d: 1.5, f: 380, to: 560, q: 0.6, a: 0.4, r: 0.7, v: 0.11 })),
  sink: works((k) => k.noise({ at: 1.2, d: 1.5, f: 2400, to: 260, q: 1.2, a: 1.2, r: 0.2, v: 0.09 })),
  o2: works((k) => { for (let i = 0; i < 5; i++) k.play('shimmer', ['D5/1', 'A5/1', 'E6/1', 'F#5/1', 'B5/1'][i], { at: 1.1 + 0.14 * i, bpm: 50, v: 0.5 }); }),
  n2: works((k) => { for (const at of [1.3, 1.9, 2.5]) { thump(k, at, 62, 0.35, 0.25); k.note('log', 45, at, 0.2, 0.5); } }),
  mist: works((k) => k.noise({ at: 1.1, d: 1.7, f: 4200, to: 6000, q: 0.6, a: 0.3, r: 0.7, v: 0.05 })),
  grove: works((k) => k.grains(1.1, 1.9, 34, (at) => k.noise({ at, d: 0.04, f: k.any(2200, 5000), q: 1, a: 0.02, r: 0.08, v: 0.035, pan: k.any(-0.8, 0.8) }))),
};

export const TOUCHES = {
  press: { d: 0.05, every: 0.04, make(k) { for (const at of [0, 0.028]) k.tone({ at, d: 0.003, f: at ? 1700 : 2200, a: 0.001, r: 0.014, v: 0.12 }); } },
  open: { d: 0.18, every: 0.1, make(k) { k.noise({ d: 0.13, f: 900, to: 1900, q: 1.4, a: 0.05, r: 0.05, v: 0.05 }); knock(k, 0.14, 74, 0.12); } },
  close: { d: 0.15, every: 0.1, make(k) { k.noise({ d: 0.11, f: 1500, to: 650, q: 1.4, a: 0.02, r: 0.05, v: 0.05 }); knock(k, 0.11, 69, 0.14); } },
  lever: { d: 0.03, every: 0.05, make(k) { const f = 900 + 1500 * (k.more.at ?? 0.5); k.tone({ d: 0.003, f, to: f * 0.7, type: 'triangle', a: 0.001, r: 0.016, v: 0.12 }); } },
  play: { d: 0.5, every: 0.1, make(k) { for (const [at, f] of [[0, 1300], [0.17, 1500], [0.28, 1750]]) k.tone({ at, d: 0.004, f, a: 0.001, r: 0.03, v: 0.13 }); } },
  pause: { d: 0.5, every: 0.1, make(k) { for (const [at, f] of [[0, 1600], [0.13, 1350], [0.32, 1100]]) k.tone({ at, d: 0.004, f, a: 0.001, r: 0.03, v: 0.12 }); } },
  refused: { d: 0.2, every: 0.2, make(k) { knock(k, 0, 45, 0.6); knock(k, 0.1, 43, 0.4); } },
  saved: { d: 0.4, every: 0.3, wet: 0.4, make(k) { k.noise({ d: 0.12, f: 2600, to: 1500, q: 0.8, a: 0.04, r: 0.08, v: 0.05 }); k.play('celesta', 'D6/1', { at: 0.16, v: 0.25 }); } },
  aim: { d: 0.1, every: 0.08, make(k) { knock(k, 0, 81, 0.2); k.tone({ d: 0.003, f: 2600, a: 0.001, r: 0.012, v: 0.05 }); } },
};

