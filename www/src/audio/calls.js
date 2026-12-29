// How each kind of animal sounds. A call takes a Kit and what is known of the animal: `mass` in kg
// and `temp` in °C. Bigger bodies speak lower, as mass to the power -0.4; cold blood quickens with warmth.

const USUAL = [0, 0.02, 0.1, 0.05, 1, 1, 0.0003, 0.3, 1, 10, 0.3, 20, 0.01, 60, 6000, 60, 8, 0.001, 25, 1, 3e5, 1e4, 30, 0.1, 30];
/** How far a body's voice is moved from the usual size of its kind. */
const size = (k, id) => Math.min(3, Math.max(0.3, ((k.more.mass || USUAL[id]) / USUAL[id]) ** -0.4 || 1));
const warmth = (k) => Math.min(2, Math.max(0.35, 2 ** (((k.more.temp ?? 20) - 20) / 10)));
const click = (k, at, f, v, pan) => k.tone({ at, d: 0.004, f, to: f * 0.6, a: 0.001, r: 0.02, v, pan });
const bubble = (k, at, f, v, pan) => k.tone({ at, d: 0.05, f, to: f * k.any(1.5, 2.2), a: 0.008, r: 0.03, v, pan });

export const CALLS = [
  null,
  function siphonids(k) {
    const s = size(k, 1);
    for (let i = 0; i < 2; i++) {
      k.noise({ at: i * 1.9, d: 1, f: 300 * s, to: 700 * s, q: 1.5, a: 0.5, r: 0.5, v: 0.05 });
      k.grains(i * 1.9 + 0.7, 1.1, 9, (at) => bubble(k, at, k.any(500, 1500) * s, 0.05, k.any(-0.6, 0.6)));
    }
  },
  function medusids(k) {
    const s = size(k, 2);
    k.send.gain.value = 0.8;
    k.tone({ d: 1.1, f: 180 * s, via: [[0.4, 150 * s], [1, 176 * s]], a: 0.35, r: 1.1, v: 0.16 });
    k.tone({ at: 0.08, d: 0.9, f: 361 * s, via: [[0.4, 302 * s], [1, 354 * s]], a: 0.4, r: 0.8, v: 0.06 });
  },
  function carapids(k) {
    const s = size(k, 3);
    let at = 0;
    for (let run = 0; run < 3; run++) {
      const f = k.any(2000, 3600) * s;
      for (let i = 0; i < 5; i++) { click(k, at, f * k.any(0.92, 1.08), k.any(0.07, 0.16), -0.4 + 0.4 * run); at += k.any(0.035, 0.09); }
      at += k.any(0.15, 0.4);
    }
    k.noise({ at, d: 0.05, f: 1500 * s, q: 3, r: 0.06, v: 0.05 });
  },
  function finbacks(k) {
    const s = size(k, 4);
    if ((k.more.mass ?? 1) > 300) {
      k.send.gain.value = 0.9;
      k.tone({ d: 2.6, f: 260 * s, via: [[0.3, 420 * s], [0.7, 330 * s], [1, 190 * s]], a: 0.5, r: 0.8, v: 0.12, wob: [4, 14] });
      k.tone({ d: 2.6, f: 520 * s, via: [[0.3, 840 * s], [0.7, 660 * s], [1, 380 * s]], a: 0.7, r: 0.6, v: 0.03, wob: [4, 14] });
      return;
    }
    const n = 7;
    for (let i = 0; i < n; i++) k.tone({ at: i * 0.075, d: 0.03, f: 190 * s, to: 95 * s, type: 'triangle', a: 0.004, r: 0.05, v: 0.2 * (1 - 0.6 * i / n) });
    k.tone({ at: 0.9, d: 0.28, f: 120 * s, to: 90 * s, type: 'sawtooth', low: 520, a: 0.04, r: 0.12, v: 0.12 });
  },
  function inkwits(k) {
    const s = size(k, 5);
    k.noise({ d: 0.16, f: 500 * s, to: 1400 * s, q: 1.4, a: 0.02, r: 0.14, v: 0.09 });
    bubble(k, 0.2, 420 * s, 0.09);
    const f = k.any(330, 460) * s;
    k.tone({ at: 0.42, d: 0.36, f, via: [[0.35, f * 0.95], [1, f * k.any(1.2, 1.33)]], a: 0.05, r: 0.12, v: 0.13, fm: [2, 0.12] });
    if (k.rnd() < 0.5) k.tone({ at: 0.92, d: 0.16, f: f * 1.5, to: f * 1.68, a: 0.03, r: 0.1, v: 0.08 });
  },
  function skitterlings(k) {
    const s = Math.min(1.6, size(k, 6));
    const w = warmth(k);
    for (const [f, side, wait] of [[4300, -0.5, 0], [4750, 0.5, 0.23 / w]]) {
      for (let c = 0; c < 4; c++) for (let i = 0; i < 3; i++) k.tone({ at: wait + (c * 0.42 + i * 0.055) / w, d: 0.022 / w, f: f * s, a: 0.006, r: 0.02, v: 0.05 * (0.5 + 0.5 * Math.sin(Math.PI * (c + 1) / 5)), pan: side });
    }
  },
  function mudwalkers(k) {
    const s = size(k, 7);
    const w = Math.min(1.4, warmth(k));
    for (const [at, f, side, v] of [[0, 112, -0.45, 1], [0.55 / w, 138, 0.45, 0.7], [1.1 / w, 110, -0.45, 0.8]]) {
      const d = 0.26 / w;
      // A croak is a throat opening: a buzz with a sweeping mouth.
      for (let i = 0; i < 9; i++) k.tone({ at: at + i * d / 9, d: 0.012, f: f * s * (1 + 0.02 * i), type: 'sawtooth', low: 500 + 1100 * Math.sin(Math.PI * i / 9), a: 0.003, r: 0.02, v: 0.22 * v, pan: side });
    }
    k.tone({ at: 1.75 / w, d: 0.07, f: 170 * s, to: 330 * s, a: 0.01, r: 0.05, v: 0.13 });
  },
  function mycelids(k) {
    const s = size(k, 8);
    let at = 0;
    for (let i = 0; i < 13; i++) { k.tone({ at, d: 0.012, f: (210 + 14 * i) * s, type: 'square', low: 900, a: 0.002, r: 0.03, v: 0.07 }); at += 0.12 - 0.006 * i; }
    k.tone({ at: at + 0.25, d: 0.03, f: 360 * s, to: 120 * s, a: 0.003, r: 0.06, v: 0.22 });
    k.noise({ at: at + 0.28, d: 0.5, f: 3200, to: 5200, q: 1.2, a: 0.04, r: 0.7, v: 0.022 });
    k.tone({ d: 2.6, f: 92 * s, type: 'triangle', a: 0.8, r: 0.8, v: 0.04 });
  },
  function scalebacks(k) {
    const s = size(k, 9);
    k.noise({ d: 0.9, f: 2600, to: 3600, q: 0.9, a: 0.12, r: 0.4, v: 0.05 });
    const f = Math.max(28, 52 * s);
    for (let i = 0; i < 22; i++) k.tone({ at: 0.35 + i * 0.062, d: 0.02, f: f * 2.2, to: f, type: 'sawtooth', low: 420, a: 0.004, r: 0.05, v: 0.24 * Math.sin(Math.PI * (i + 1) / 23) });
  },
  function plumewings(k) {
    // The world's five notes, high and quick, each bird with its own order.
    const s = Math.min(1.8, Math.max(0.6, size(k, 10)));
    const notes = [62, 69, 71, 66, 64, 74].map((n) => 440 * 2 ** ((n + 24 + k.shift - 69) / 12));
    let at = 0;
    for (let i = 0, n = 4 + Math.floor(k.rnd() * 4); i < n; i++) {
      const f = notes[Math.floor(k.rnd() * 6)] * (s > 1.3 ? 2 : s < 0.75 ? 0.5 : 1);
      const d = k.any(0.05, 0.13);
      if (k.rnd() < 0.25) for (let j = 0; j < 5; j++) k.tone({ at: at + j * 0.035, d: 0.018, f: f * (j % 2 ? 1.06 : 1), a: 0.005, r: 0.015, v: 0.07 });
      else k.tone({ at, d, f: f * k.any(0.8, 1.25), via: [[0.4, f], [1, f * k.any(0.94, 1.05)]], a: 0.012, r: 0.035, v: 0.1 });
      at += d + k.any(0.04, 0.12);
    }
  },
  function furbearers(k) {
    const s = size(k, 11);
    for (const at of [0, 0.32]) k.noise({ at, d: 0.09, f: 420 * s, to: 260 * s, q: 1.1, a: 0.015, r: 0.1, v: 0.12 });
    const call = (at, v, side) => {
      const f = 330 * s;
      k.tone({ at, d: 1.5, f: f * 0.8, via: [[0.12, f], [0.5, f * 1.02], [0.62, f * 0.75], [1, f * 0.73]], type: 'triangle', low: 1500, a: 0.12, r: 0.5, v, pan: side, wob: [5, 10] });
      k.tone({ at, d: 1.5, f: f * 1.6, via: [[0.12, f * 2], [0.5, f * 2.04], [0.62, f * 1.5], [1, f * 1.46]], a: 0.2, r: 0.4, v: v * 0.3, pan: side, wob: [5, 10] });
    };
    k.send.gain.value = 0.8;
    call(0.9, 0.1, -0.3);
    call(2.9, 0.035, 0.7);
  },
  function loomkin(k) {
    const s = Math.min(1.5, Math.max(0.6, size(k, 12)));
    // The cleverer the hive, the closer it comes to a chord.
    const wit = Math.min(1, (k.more.grade ?? 0) / 5);
    for (let i = 0; i < 9; i++) {
      const want = [0, 7, 12, 16][i % 4];
      const f = 220 * s * 2 ** ((want * wit + (1 - wit) * k.any(-3, 3)) / 12);
      k.tone({ at: k.any(0, 0.5), d: 2.6, f: f * k.any(0.99, 1.01), type: 'sawtooth', low: 1500, a: 1, r: 1.1, v: 0.022, pan: k.any(-0.8, 0.8), wob: [k.any(5, 9), 18] });
    }
  },
  function wrights(k) {
    k.tone({ d: 2.4, f: 60, type: 'triangle', a: 0.3, r: 0.4, v: 0.08, wob: [2.2, 40] });
    let at = 0.2;
    for (let i = 0; i < 4; i++) { const f = k.any(700, 1500); k.tone({ at, d: 0.09, f, to: f * k.any(0.7, 1.5), fm: [1.5, 0.6], a: 0.004, r: 0.03, v: 0.06 }); at += k.any(0.12, 0.24); }
    k.note('metal', 86, at + 0.5, 0.3, 0.16);
    k.note('metal', 86, at + 0.68, 0.2, 0.07);
    k.note('metal', 86, at + 0.78, 0.2, 0.04);
  },
  function deepsingers(k) {
    // A song in rhyme: a long fall, a rising question, the same fall again, far away.
    const s = size(k, 14);
    k.send.gain.value = 1.1;
    const line = (at, v, side) => {
      for (const [h, g] of [[1, 1], [2, 0.35], [3, 0.12]]) {
        k.tone({ at, d: 2.7, f: 196 * s * h, via: [[0.15, 233 * s * h], [0.6, 147 * s * h], [1, 110 * s * h]], a: 0.6, r: 0.9, v: v * g, pan: side, wob: [3.1, 12] });
        k.tone({ at: at + 3.1, d: 1.1, f: 131 * s * h, via: [[0.6, 175 * s * h], [1, 349 * s * h]], a: 0.25, r: 0.4, v: 0.8 * v * g, pan: side });
      }
    };
    line(0, 0.13, -0.2);
    line(5, 0.03, 0.6);
  },
  function tidebacks(k) {
    const s = size(k, 15);
    // Up for air, then the drag of a shell over sand.
    k.noise({ d: 0.8, f: 520 * s, to: 330 * s, q: 1, a: 0.06, r: 0.5, v: 0.1 });
    k.tone({ at: 0.1, d: 0.9, f: 84 * s, to: 66 * s, type: 'sawtooth', low: 340, a: 0.2, r: 0.4, v: 0.14 });
    for (const at of [1.7, 2.6]) k.noise({ at, d: 0.5, f: 1700, to: 900, q: 0.7, a: 0.2, r: 0.2, v: 0.06, pan: 0.2 });
    k.tone({ at: 2.25, d: 0.02, f: 210 * s, to: 130 * s, a: 0.002, r: 0.06, v: 0.12 });
  },
  function floewings(k) {
    // A crowded beach: each brays in its own key, and all of them at once.
    const s = Math.min(1.7, Math.max(0.6, size(k, 16)));
    for (let b = 0; b < 3; b++) {
      const f = 290 * s * [1, 1.12, 0.84][b];
      const from = b * 0.55 + k.any(0, 0.2);
      for (let i = 0; i < 6; i++) {
        const at = from + i * 0.15;
        k.tone({ at, d: 0.09, f: f * (1 + 0.03 * i), to: f * (1.12 + 0.03 * i), type: 'sawtooth', low: 1500, a: 0.012, r: 0.05, v: 0.09 * [1, 0.55, 0.4][b], pan: [-0.1, 0.6, -0.7][b] });
        k.tone({ at, d: 0.09, f: f * 1.06, to: f * 1.2, type: 'sawtooth', low: 1500, a: 0.012, r: 0.05, v: 0.06 * [1, 0.55, 0.4][b], pan: [-0.1, 0.6, -0.7][b] });
      }
      k.tone({ at: from + 0.95, d: 0.5, f: f * 1.35, to: f * 0.9, type: 'sawtooth', low: 1300, a: 0.03, r: 0.15, v: 0.09 * [1, 0.55, 0.4][b], pan: [-0.1, 0.6, -0.7][b] });
    }
  },
  function pondstriders(k) {
    // They talk in ripples: quick trills through the water's skin.
    const s = Math.min(1.6, size(k, 17));
    const w = warmth(k);
    for (const [from, side, up] of [[0, -0.5, 1], [0.8 / w, 0.5, 1.25], [1.5 / w, -0.2, 1.1]]) {
      for (let i = 0; i < 9; i++) k.tone({ at: from + i * 0.045 / w, d: 0.02, f: (900 + 45 * i) * s * up, to: (1250 + 60 * i) * s * up, a: 0.003, r: 0.025, v: 0.09 * Math.sin(Math.PI * (i + 1) / 10), pan: side });
    }
    bubble(k, 2.2 / w, 640 * s, 0.07, 0.3);
  },
  function mantlewalkers(k) {
    const s = size(k, 18);
    // Four feet let go of the bark, one after another; then a soft hoot, and a second thought.
    for (let i = 0; i < 4; i++) { const at = i * 0.27 + k.any(0, 0.05); k.tone({ at, d: 0.025, f: 260 * s * k.any(0.9, 1.1), to: 720 * s, a: 0.002, r: 0.03, v: 0.13, pan: -0.45 + 0.3 * i }); k.noise({ at, d: 0.012, f: 2200, q: 1.2, a: 0.001, r: 0.03, v: 0.04, pan: -0.45 + 0.3 * i }); }
    const f = 215 * s * k.any(0.95, 1.06);
    k.tone({ at: 1.45, d: 0.7, f: f * 0.9, via: [[0.2, f], [0.8, f * 0.98], [1, f * 0.85]], a: 0.12, r: 0.3, v: 0.16, fm: [1, 0.08] });
    k.tone({ at: 2.4, d: 0.35, f: f * 1.2, to: f * 1.5, a: 0.06, r: 0.2, v: 0.1, fm: [1, 0.08] });
  },
  function mudfins(k) {
    const s = size(k, 19);
    for (const at of [0, 0.34, 0.72]) {
      k.noise({ at, d: 0.05, f: 700 * s, to: 260 * s, q: 0.8, a: 0.004, r: 0.09, v: 0.12 });
      bubble(k, at + 0.07, 240 * s * k.any(0.9, 1.2), 0.08, k.any(-0.3, 0.3));
    }
    for (let i = 0; i < 4; i++) k.tone({ at: 1.25 + i * 0.1, d: 0.045, f: 150 * s, to: 230 * s, type: 'triangle', low: 900, a: 0.008, r: 0.04, v: 0.16 * (1 - 0.15 * i) });
  },
  function commonroot(k) {
    // One slow thought crossing a forest: trunk after trunk takes up the note. The cleverer, the truer the chord.
    const s = Math.min(1.6, Math.max(0.6, size(k, 20)));
    const wit = Math.min(1, (k.more.grade ?? 0) / 5);
    k.send.gain.value = 0.8;
    for (let i = 0; i < 6; i++) {
      const f = 73.4 * s * 2 ** (([0, 7, 12, 16, 19, 24][i] + (1 - wit) * k.any(-1.5, 1.5)) / 12);
      k.tone({ at: i * 0.55, d: 1.5, f, type: 'triangle', low: 700, a: 0.45, r: 1.3, v: 0.09 / (1 + 0.2 * i), pan: -0.7 + 0.28 * i });
      k.noise({ at: i * 0.55 + 0.1, d: 0.5, f: 3200, to: 4600, q: 0.8, a: 0.2, r: 0.5, v: 0.016, pan: -0.7 + 0.28 * i });
    }
    let at = 0.4;
    for (let i = 0; i < 8; i++) { k.tone({ at, d: 0.01, f: (140 + 9 * i) * s, type: 'square', low: 700, a: 0.002, r: 0.03, v: 0.045 }); at += 0.13 - 0.008 * i; }
  },
  function bloomweave(k) {
    // Light running through a mat, over and back.
    const s = Math.min(1.6, Math.max(0.6, size(k, 21)));
    k.send.gain.value = 1;
    for (const [from, way] of [[0, 1], [1.5, -1]]) for (let i = 0; i < 8; i++) {
      const f = 330 * s * 2 ** ([0, 2, 5, 7, 9, 12, 14, 17][way > 0 ? i : 7 - i] / 12);
      k.tone({ at: from + i * 0.12, d: 0.12, f, a: 0.05, r: 0.5, v: 0.05, pan: way * (-0.8 + 0.23 * i), fm: [2, 0.04] });
    }
    k.grains(0, 3, 8, (at) => bubble(k, at, k.any(400, 900) * s, 0.018, k.any(-0.8, 0.8)));
  },
  function vatkin(k) {
    // Too even to be born: the same three notes, exactly the same, twice. Then a breath that is quite alive.
    const s = size(k, 22);
    for (const from of [0, 0.75]) for (let i = 0; i < 3; i++) {
      const f = 247 * s * [1, 1.5, 1.25][i];
      k.tone({ at: from + i * 0.15, d: 0.11, f, type: 'triangle', a: 0.008, r: 0.04, v: 0.13 });
      k.tone({ at: from + i * 0.15, d: 0.11, f: 2 * f, a: 0.008, r: 0.04, v: 0.04 });
    }
    k.noise({ at: 1.7, d: 0.35, f: 380 * s, to: 240 * s, q: 1.1, a: 0.06, r: 0.3, v: 0.12 });
    k.tone({ at: 1.75, d: 0.4, f: 92 * s, to: 76 * s, type: 'sawtooth', low: 420, a: 0.08, r: 0.2, v: 0.12, wob: [17, 90] });
  },
  function widdershells(k) {
    // Shell clicks run backwards: each begins as a breath and ends in the snap.
    const s = size(k, 23);
    let at = 0;
    for (let run = 0; run < 3; run++) {
      for (let i = 0; i < 4; i++) {
        const f = k.any(1100, 1900) * s;
        k.tone({ at, d: 0.13, f: f * 0.55, to: f, curve: [[0, 0], [0.7, 0.15], [1, 1]], r: 0.012, v: 0.16, pan: 0.4 - 0.4 * run });
        at += k.any(0.15, 0.2);
      }
      at += k.any(0.2, 0.45);
    }
  },
  function widderkin(k) {
    // A herd call heard in a mirror: it swells out of its own echo and stops dead.
    const s = size(k, 24);
    const call = (at, v, side) => {
      const f = 262 * s;
      for (const [h, g] of [[1, 1], [2, 0.4], [3, 0.15]]) k.tone({ at, d: 1.7, f: f * 0.75 * h, via: [[0.45, f * 0.76 * h], [0.62, f * h], [1, f * 1.12 * h]], type: h === 1 ? 'triangle' : 'sine', curve: [[0, 0], [0.5, 0.2], [0.85, 0.65], [1, 1]], r: 0.03, v: v * g, pan: side, wob: [6, 12] });
      k.noise({ at: at + 1.1, d: 0.6, f: 500 * s, to: 900 * s, q: 1, curve: [[0, 0], [0.8, 0.4], [1, 1]], r: 0.02, v: v * 0.5, pan: side });
    };
    k.send.gain.value = 0.15;
    call(0, 0.13, -0.2);
    call(2.2, 0.05, 0.6);
  },
];
/** The two flowers of Petalworld opening. */
export const PETALS = {
  dark: (k) => k.play('reed', 'F3/1 C4/2', { bpm: 150, v: 0.3, fixed: true }),
  pale: (k) => k.play('celesta', 'F6/1 Bb5/2', { bpm: 150, v: 0.25, fixed: true }),
};
/** Seconds between calls, and where the animal must be heard. */
export const EVERY = [null, [6, 12], [8, 15], [4, 9], [5, 11], [6, 14], [2.4, 4], [3, 7], [10, 20], [7, 14], [2, 8], [8, 18], [3, 4.5], [6, 16],
  [12, 22], [9, 18], [4, 10], [3, 6], [7, 14], [4, 9], [12, 20], [7, 12], [6, 12], [5, 11], [9, 18]];
export const call = (k, id) => CALLS[id]?.(k);
