// The sound of being somewhere: weather, landscape and animals around the middle of the view.
// Steady sounds are filtered noise whose loudness is steered; everything else is scattered moment by moment.
import { CALLS, EVERY, PETALS } from './calls.js';
import { Kit } from './kit.js';
import { LEVELS } from './levels.js';
import { ramp } from './sense.js';
import { endless } from './voices.js';

const mm = (f, a, b) => ramp(f.rain, a, b);
/** What its plants and ground add to each landscape, by biome number. */
const GROUND = {
  5: { pebbles: 1 }, 6: { frost: 1 }, 7: { dune: 1, pebbles: 0.3 }, 8: { grass: 0.4, trickle: 0.7 }, 9: { leaves: 0.5, creak: 1 }, 10: { leaves: 0.8, creak: 0.4, trickle: 0.5 },
  11: { grass: 1 }, 12: { rattle: 1, grass: 0.3 }, 13: { grass: 0.8, rattle: 0.3, far: 0.5 }, 14: { leaves: 0.7, drip: 1, creak: 0.3 }, 15: { grass: 0.5, plop: 1, drip: 0.3 },
  16: { pebbles: 0.8, frost: 0.7 }, 17: { grass: 0.8, far: 0.4 }, 18: { leaves: 0.5, rattle: 0.5, creak: 0.3 }, 19: { leaves: 0.8, drip: 0.8, far: 1 }, 20: { leaves: 0.4, drip: 1.2, creak: 0.6, trickle: 0.3 }, 21: { grass: 0.5, trickle: 1, pebbles: 0.2 },
};
/** How loud each voice of the land is, 0 to 1, for what is known about the place. */
export function mixture(f) {
  const air = Math.sqrt(Math.max(0, f.pressure ?? 1));
  const cold = f.temp < 0;
  const g = GROUND[f.biomeId] ?? {};
  const molten = f.biomeId === 0 || f.temp > 600;
  const windy = Math.min(1, ramp(f.wind, 0, 14) * Math.min(1.5, air) + 0.12 * Math.min(1, air));
  const live = 1 - ramp(f.anoxia, 0.4, 0.6);
  const under = f.sea && f.ice < 1 ? ramp(f.close, 0.65, 0.9) : 0;
  const ice = f.ice > 1 ? ramp(f.ice, 1, 60) : 0;
  const wet = f.temp > 0 && f.temp < 90 && !molten;
  return {
    under, molten,
    layers: {
      wind: windy * (1 - under) * (f.sea ? 0.7 : 1), whistle: windy * ramp(-f.temp, 5, 25) * (1 - under), roar: ramp(f.rain, 1800, 3500) * wet * (1 - under),
      rain: wet * mm(f, 200, 2600) * (1 - under), sand: Math.max(ramp(f.dust, 0.05, 0.4), g.dune ? 0.25 * windy : 0) * !f.sea, surf: wet * Math.max(ramp(f.shore, 0.05, 0.7), f.sea ? 0.35 : 0) * (1 - 0.8 * under) * (ice ? 0.2 : 1),
      deep: under, leaves: (g.leaves ?? 0) * windy * 1.3 * (f.flora ?? 0.5), grass: (g.grass ?? 0) * windy * 1.3, lava: molten ? 1 : 0.6 * ramp(f.lava, 0.02, 0.3),
      town: ramp(f.haze, 0.1, 0.6) * (f.people ? 1 : 0.4), heat: ramp(f.temp, 40, 60) * !molten * 0.7, trickle: (g.trickle ?? 0) * wet * 0.8,
    },
    // How many a second.
    grains: {
      drop: wet * mm(f, 200, 2600) * 26 * (1 - under), frost: (cold && f.rain > 100 ? 5 : 0) + (g.frost ?? 0) * 3, bubble: under * (1.2 + 2 * ramp(f.shore, 0.1, 0.6)), reef: under * live * ramp(f.temp, 15, 26) * 14,
      drip: (g.drip ?? 0) * 2.2 + (ice && Math.abs(f.temp) < 3 ? 2.5 : 0), plop: (g.plop ?? 0) * wet * 0.5, pebble: (g.pebbles ?? 0) * windy * 0.35, creak: (g.creak ?? 0) * windy * 0.16, rattle: (g.rattle ?? 0) * windy * 0.9,
      grit: ramp(f.dust, 0.05, 0.4) * 24, icecrack: ice * (0.1 + 0.16 * ramp(f.tide, 0.5, 4)), groan: ice * (0.04 + 0.05 * ramp(f.tide, 0.5, 4)), blob: (molten ? 5 : 2 * ramp(f.lava, 0.02, 0.3)), crust: molten ? 3 : 0,
      thunder: (wet && f.temp > 16 ? 0.035 * mm(f, 1000, 2600) : 0) + 0.02 * (g.far ?? 0) + (f.preset === 3 ? 0.03 : 0), moan: under * live * f.fauna * 0.05, dune: g.dune ? 0.04 * windy : 0, valve: ramp(f.haze, 0.15, 0.6) * 0.3,
    },
  };
}

const GRAINS = {
  drop: (k, at, f) => k.noise({ at, d: 0.002, f: f.sea ? k.any(700, 2200) : k.any(1500, 6000), q: 2.5, a: 0.001, r: k.any(0.008, 0.03), v: k.any(0.01, 0.055), pan: k.any(-0.9, 0.9) }),
  frost: (k, at) => k.tone({ at, d: 0.003, f: k.any(4200, 8800), a: 0.001, r: k.any(0.02, 0.07), v: k.any(0.003, 0.013), pan: k.any(-0.9, 0.9) }),
  bubble: (k, at) => { const f = k.any(260, 900); for (let i = 0, n = 1 + Math.floor(k.rnd() * 4); i < n; i++) k.tone({ at: at + i * k.any(0.05, 0.11), d: 0.05, f: f * (1 + 0.1 * i), to: f * k.any(1.4, 2), a: 0.008, r: 0.03, v: k.any(0.02, 0.06), pan: k.any(-0.6, 0.6) }); },
  reef: (k, at) => k.noise({ at, d: 0.001, f: k.any(2500, 7000), q: 2, a: 0.0005, r: 0.008, v: k.any(0.01, 0.05), pan: k.any(-0.9, 0.9) }),
  drip: (k, at) => { const f = k.any(700, 1700); k.tone({ at, d: 0.025, f, to: f * 1.7, a: 0.002, r: 0.07, v: k.any(0.015, 0.06), pan: k.any(-0.8, 0.8) }); },
  plop: (k, at) => { const f = k.any(180, 340); k.tone({ at, d: 0.07, f, to: f * 2.1, a: 0.006, r: 0.06, v: k.any(0.04, 0.1), pan: k.any(-0.7, 0.7) }); },
  pebble: (k, at) => { let t = at; const s = k.any(-0.6, 0.6); for (let i = 0, n = 3 + Math.floor(k.rnd() * 5); i < n; i++) { k.noise({ at: t, d: 0.003, f: k.any(1100, 2600), q: 5, a: 0.001, r: 0.03, v: 0.07 * (1 - i / n), pan: s }); t += k.any(0.05, 0.22); } },
  creak: (k, at) => { let t = at; const f = k.any(140, 260); const s = k.any(-0.6, 0.6); for (let i = 0; i < 14; i++) { k.tone({ at: t, d: 0.01, f: f * (1 + 0.03 * i), type: 'square', low: 1100, a: 0.002, r: 0.025, v: 0.04, pan: s }); t += 0.05 + 0.05 * Math.sin(i / 3) ** 2; } },
  rattle: (k, at) => { const s = k.any(-0.8, 0.8); for (let i = 0; i < 7; i++) k.noise({ at: at + i * 0.045, d: 0.003, f: 4200, q: 3, a: 0.001, r: 0.02, v: 0.035 * Math.sin((i + 1) / 8 * Math.PI), pan: s }); },
  grit: (k, at) => k.noise({ at, d: 0.001, f: k.any(3500, 9000), type: 'highpass', a: 0.0005, r: 0.006, v: k.any(0.005, 0.03), pan: k.any(-1, 1) }),
  // Ice sheets chirp: high sounds outrun low ones along the plate.
  icecrack: (k, at) => { const s = k.any(-0.8, 0.8); k.tone({ at, d: 0.32, f: k.any(2200, 3800), via: [[0.25, 900], [1, k.any(180, 300)]], a: 0.002, r: 0.2, v: 0.06, pan: s }); k.noise({ at, d: 0.004, f: 2500, q: 1, a: 0.001, r: 0.04, v: 0.05, pan: s }); },
  groan: (k, at) => { const f = k.any(60, 110); const d = k.any(1.6, 3.4); k.tone({ at, d, f, via: [[0.4, f * 1.25], [1, f * 0.7]], type: 'sawtooth', low: 420, a: 0.5, r: 0.8, v: 0.09, wob: [k.any(5, 9), 40] }); },
  blob: (k, at) => { const f = k.any(55, 120); k.tone({ at, d: 0.12, f, to: f * 2.4, type: 'triangle', a: 0.02, r: 0.09, v: k.any(0.08, 0.22), pan: k.any(-0.6, 0.6) }); k.noise({ at: at + 0.1, d: 0.02, f: 420, q: 1, a: 0.004, r: 0.07, v: 0.05 }); },
  crust: (k, at) => k.noise({ at, d: 0.002, f: k.any(1500, 5000), q: 2, a: 0.001, r: k.any(0.01, 0.05), v: k.any(0.03, 0.13), pan: k.any(-0.8, 0.8) }),
  thunder: (k, at) => { const s = k.any(-0.6, 0.6); let t = at; for (let i = 0; i < 4; i++) { const d = k.any(0.5, 1.3); k.noise({ at: t, d, f: k.any(90, 220), type: 'lowpass', a: d * 0.3, r: 1.1, v: 0.16 * k.any(0.4, 1) / (1 + 0.4 * i), pan: s }); t += k.any(0.4, 1.1); } },
  moan: (k, at) => { const f = k.any(120, 260); k.tone({ at, d: 2.8, f, via: [[0.4, f * 1.5], [1, f * 0.9]], a: 0.7, r: 1, v: 0.05, wob: [3.5, 18], pan: k.any(-0.8, 0.8) }); },
  dune: (k, at) => { for (const m of [1, 2, 3]) k.tone({ at, d: 4, f: 90 * m, to: 97 * m, type: 'triangle', a: 1.6, r: 1.6, v: 0.09 / m, wob: [11, 18] }); },
  valve: (k, at) => k.noise({ at, d: k.any(0.08, 0.3), f: k.any(500, 1300), q: 1.4, a: 0.02, r: 0.15, v: 0.05, pan: k.any(-0.8, 0.8) }),
};

/** The steady layers: noise colour, filters, loudness when fully on, and how far and fast each wanders. */
const LAYERS = {
  wind: { soft: true, f: 420, q: 1.6, v: 0.3, sway: [260, 760], gust: 0.55 }, whistle: { f: 1700, q: 14, v: 0.06, sway: [1200, 2600], gust: 0.8 }, roar: { soft: true, f: 240, q: 0.6, v: 0.22, gust: 0.35 },
  rain: { f: 4200, q: 0.45, v: 0.05, gust: 0.25 }, sand: { f: 1100, q: 0.8, v: 0.055, sway: [800, 1700], gust: 0.6 }, surf: { soft: true, f: 900, q: 0.4, v: 0.17, waves: true }, deep: { soft: true, f: 130, q: 0.7, v: 0.19, gust: 0.3 },
  leaves: { f: 3600, q: 0.6, v: 0.045, sway: [2800, 4600], gust: 0.8 }, grass: { f: 2300, q: 0.8, v: 0.04, sway: [1700, 3400], gust: 0.8 }, lava: { soft: true, f: 110, q: 0.7, v: 0.24, gust: 0.4 },
  town: { soft: true, f: 190, q: 0.7, v: 0.2, gust: 0.3 }, heat: { f: 5200, q: 30, v: 0.012, sway: [4900, 5600], gust: 0.5 }, trickle: { f: 1900, q: 1.2, v: 0.022, sway: [1500, 2500], gust: 0.4 },
};

/** Sound needs something to travel through: how much gets through this air, and how bright it stays. */
export function carry(pressure = 1, under = 0) {
  const p = Math.max(0, pressure);
  // Nearly nothing on an airless world, open at one bar, close and dark under a crushing sky.
  const bright = p < 1 ? 420 * (18000 / 420) ** Math.sqrt(ramp(p, 0, 1)) : 18000 * p ** -0.42;
  return { gain: 0.08 + 0.92 * ramp(p, 0, 0.35) ** 0.6, bright: Math.max(400, under > 0 ? Math.min(bright, 18000 * (2600 / 18000) ** under) : bright) };
}

export class Nature {
  /** `land` and `animals` are rooms (see kit.js) to play into. `rnd` can be fixed for a repeatable performance. */
  constructor(ctx, land, animals, rnd = Math.random) {
    Object.assign(this, { ctx, land, animals, rnd, layers: {}, facts: null, next: {}, from: 0, wave: 0 });
  }
  hear(facts) { this.facts = facts; if (facts) this.mix = mixture(facts); }
  #any(a, b) { return a + (b - a) * this.rnd(); }
  #layer(key) {
    if (this.layers[key]) return this.layers[key];
    const { ctx } = this;
    const l = LAYERS[key];
    const gain = ctx.createGain();
    gain.gain.value = 0;
    // Two copies, left and right, so it surrounds.
    const sides = [-0.7, 0.7].map((x) => {
      const s = endless(ctx, l.soft, this.rnd() * 3);
      const b = ctx.createBiquadFilter();
      b.type = 'bandpass'; b.frequency.value = l.f; b.Q.value = l.q;
      const g = ctx.createGain();
      const p = ctx.createStereoPanner();
      p.pan.value = x;
      s.connect(b).connect(g).connect(p).connect(gain);
      return { s, b, g };
    });
    gain.connect(this.land.out);
    // Narrow filters let little through; make up for it as Kit does.
    const even = 1 / (l.soft ? 0.35 : 0.577 * Math.sqrt(Math.min(1, l.f / l.q / 22050)));
    return (this.layers[key] = { ...l, gain, sides, even: Math.min(14, even), at: 0 });
  }
  /** Carry on until `until`; call every so often. */
  pump(until) {
    const now = this.ctx.currentTime;
    const from = Math.max(now, this.from);
    if (!this.facts || until <= from) return;
    this.from = until;
    const { layers, grains } = this.mix;
    for (const key of Object.keys(LAYERS)) {
      const want = layers[key] ?? 0;
      const had = this.layers[key];
      if (want < 0.004 && !had) continue;
      const l = this.#layer(key);
      l.gain.gain.setTargetAtTime(want * l.v * l.even, from, 0.9);
      if (want < 0.004) {
        l.idle = (l.idle ?? 0) + 1;
        if (l.idle > 12) { for (const x of l.sides) x.s.stop(); l.gain.disconnect(); delete this.layers[key]; }
        continue;
      }
      l.idle = 0;
      while (l.at < until) {
        const at = Math.max(l.at, from);
        if (l.waves) {
          // Each wave rises, breaks and drags back; heavier tides make them bigger and slower.
          const tide = ramp(this.facts.tide, 0, 4);
          const every = this.#any(6, 8.5) + 3 * tide;
          for (const x of l.sides) {
            const t = at + this.rnd() * 0.8;
            const big = this.#any(0.5, 0.8) + 0.3 * tide;
            x.g.gain.cancelScheduledValues(t);
            x.g.gain.setTargetAtTime(big, t, every * 0.13); x.g.gain.setTargetAtTime(0.1, t + every * 0.4, every * 0.16);
            x.b.frequency.setTargetAtTime(1500, t, every * 0.12); x.b.frequency.setTargetAtTime(3000, t + every * 0.42, every * 0.2); x.b.frequency.setTargetAtTime(600, t + every * 0.85, 0.5);
          }
          l.at = at + every;
        } else {
          for (const x of l.sides) {
            x.g.gain.setTargetAtTime(1 - l.gust * this.rnd(), at, 0.8);
            if (l.sway) x.b.frequency.setTargetAtTime(this.#any(...l.sway), at, 1.1);
          }
          l.at = at + this.#any(0.9, 2.6);
        }
      }
    }
    // Chance events: as many as the rate allows in this stretch of time.
    let kit = null;
    for (const [key, rate] of Object.entries(grains)) {
      if (!(rate > 0)) continue;
      for (let t = from - Math.log(1 - this.rnd()) / rate; t < until; t -= Math.log(1 - this.rnd()) / rate) {
        kit ??= new Kit(this.ctx, this.land, from, { seed: this.rnd() * 1e9, wet: 0.3 });
        GRAINS[key](kit, t - from, this.facts);
      }
    }
    this.#speak(from, until);
    if (kit) this.#tidy(kit);
  }
  #speak(from, until) {
    const f = this.facts;
    if (!(f.close > 0.2)) return;
    if (f.preset === 6) {
      for (const [key, share] of [['dark', f.darkShare], ['pale', 1 - f.darkShare]]) this.#turn(key, 9 / Math.max(0.15, share), from, until, (k) => PETALS[key](k), 0.5);
      return;
    }
    for (const [id, share, mass, grade] of f.animals ?? []) {
      const [a, b] = EVERY[id];
      const many = 0.6 + 0.9 * (1 - ramp(share, 0, 0.5));
      this.#turn(id, this.#any(a, b) * many, from, until, (k) => CALLS[id](k), LEVELS[`calls/${CALLS[id].name}`] * (0.45 + 0.55 * ramp(share, 0, 0.4)), { mass, grade, temp: f.temp });
    }
  }
  #turn(key, wait, from, until, make, gain, more) {
    const due = this.next[key] ?? from + this.rnd() * Math.min(4, wait);
    if (due < from - 5) { this.next[key] = from + this.rnd() * wait; return; }
    if (due >= until) { this.next[key] = due; return; }
    const k = new Kit(this.ctx, this.animals, Math.max(from, due), { seed: this.rnd() * 1e9, gain, pan: this.#any(-0.7, 0.7), wet: 0.5, shift: this.shift ?? 0, ...more });
    make(k);
    this.#tidy(k);
    this.next[key] = Math.max(from, due) + wait;
  }
  #tidy(kit) { if (this.ctx.close) setTimeout(() => kit.end(), Math.max(0, kit.until - this.ctx.currentTime + 1) * 1000); }
}
