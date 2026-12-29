// A workbench for making one sound effect out of noise, tones, scattered grains and played notes.
import { VOICES, hall, noise, pink, random } from './voices.js';
import { hertz, parse } from './score.js';

/** Where effects are played: a dry way out and a shared hall. */
export function room(ctx, out, seconds = 3.2, dark = 0.6) {
  const wet = ctx.createConvolver();
  wet.buffer = hall(ctx, seconds, dark);
  wet.connect(out);
  return { out, wet };
}

export class Kit {
  /** `t` is when the effect begins, `shift` moves its notes into the key of the music, `gain` its loudness, `pan` its place. */
  constructor(ctx, place, t, { seed = Math.random() * 1e9, shift = 0, gain = 1, pan = 0, wet = 0.25, ...more } = {}) {
    Object.assign(this, { ctx, t, shift, more, rnd: random(seed), until: t });
    this.out = ctx.createGain();
    this.out.gain.value = gain;
    const side = ctx.createStereoPanner();
    side.pan.value = pan;
    this.send = ctx.createGain();
    this.send.gain.value = wet;
    this.out.connect(side);
    side.connect(place.out);
    side.connect(this.send).connect(place.wet);
    this.side = side;
  }
  /** Let go of a finished effect. */
  end() { this.out.disconnect(); this.side.disconnect(); this.send.disconnect(); }
  /** A number between a and b, different every time. */
  any(a, b) { return a + (b - a) * this.rnd(); }
  #strip(at, d, { v = 0.1, a = 0.01, r = 0.1, pan, curve }, src, end) {
    const { ctx } = this;
    const g = ctx.createGain();
    if (curve) {
      // Points of [share of the length, loudness].
      g.gain.setValueAtTime(curve[0][0] ? 0 : curve[0][1] * v, at);
      for (const [x, y] of curve) g.gain.linearRampToValueAtTime(y * v, at + Math.max(0.001, x * d));
      g.gain.linearRampToValueAtTime(0, at + d + r);
    } else {
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(v, at + Math.min(a, d));
      g.gain.setValueAtTime(v, at + Math.max(a, d));
      g.gain.setTargetAtTime(0, at + Math.max(a, d), r / 4);
    }
    src.connect(g);
    if (pan === undefined) g.connect(this.out);
    else { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(this.out); }
    this.until = Math.max(this.until, end);
    return g;
  }
  #slide(param, from, to, at, d, via) {
    param.setValueAtTime(from, at);
    if (via) for (const [x, f] of via) param.exponentialRampToValueAtTime(f, at + x * d);
    else if (to) param.exponentialRampToValueAtTime(to, at + d);
  }
  /** Noise through a filter that may slide from f to `to`. Its loudness `v` holds however narrow the filter is. */
  noise({ at = 0, d = 1, f = 1000, to, via, type = 'bandpass', q = 1, soft = false, ...rest }) {
    const { ctx } = this;
    const t = this.t + at;
    const end = t + d + (rest.r ?? 0.1) * 2.5 + 0.05;
    const s = ctx.createBufferSource();
    s.buffer = soft ? pink(ctx) : noise(ctx);
    s.loop = true;
    if (soft) { s.loopStart = s.buffer.loopFrom; s.loopEnd = s.buffer.duration; }
    s.start(t, this.rnd() * 3);
    s.stop(end);
    const x = ctx.createBiquadFilter();
    x.type = type;
    x.Q.value = q;
    this.#slide(x.frequency, f, to, t, d, via);
    const mid = via ? f : Math.sqrt(f * (to ?? f));
    const band = type === 'highpass' ? 22050 - mid : type === 'lowpass' ? mid : mid / q;
    const even = ctx.createGain();
    even.gain.value = Math.min(14, 1 / (soft ? 0.5 : 0.577 * Math.sqrt(Math.min(1, band / 22050))));
    s.connect(x).connect(even);
    this.#strip(t, d, rest, even, end);
  }
  /** A tone that may slide from f to `to`, or through `via`; `wob` is [Hz, cents]; `fm` is [ratio, depth]. */
  tone({ at = 0, d = 1, f = 440, to, via, type = 'sine', wob, fm, low, ...rest }) {
    const { ctx } = this;
    const t = this.t + at;
    const end = t + d + (rest.r ?? 0.1) * 2.5 + 0.05;
    const o = ctx.createOscillator();
    o.type = type;
    this.#slide(o.frequency, f, to, t, d, via);
    o.start(t);
    o.stop(end);
    const mod = (hz, depth, into) => {
      const l = ctx.createOscillator();
      const g = ctx.createGain();
      l.frequency.value = hz;
      g.gain.value = depth;
      l.connect(g).connect(into);
      l.start(t);
      l.stop(end);
    };
    if (wob) mod(wob[0], wob[1], o.detune);
    if (fm) mod(f * fm[0], f * fm[1], o.frequency);
    let last = o;
    if (low) { last = ctx.createBiquadFilter(); last.type = 'lowpass'; last.frequency.value = low; o.connect(last); }
    this.#strip(t, d, rest, last, end);
  }
  /** Scatter `n` small sounds over `d` seconds. `lean` above 1 crowds them to the start, below 1 to the end. */
  grains(at, d, n, make, lean = 1) {
    for (let i = 0; i < n; i++) { const x = this.rnd() ** lean; make(at + d * x, x, i); }
  }
  /** Play written notes; `v` loudness, `bpm` speed. Returns when the line ends, in seconds. */
  play(voice, line, { at = 0, bpm = 120, v = 0.7, oct = 0, hold = 1, fixed = false } = {}) {
    const beat = 60 / bpm;
    const { notes, beats } = parse(line);
    for (const n of notes) for (const key of n.keys) this.note(voice, key + (fixed ? 0 : this.shift) + 12 * oct, at + n.at * beat, n.beats * beat * hold, v);
    return at + beats * beat;
  }
  note(voice, key, at, d, v) {
    VOICES[voice]({ ctx: this.ctx, out: this.out, t: this.t + at, f: hertz(key), d, v, rnd: this.rnd });
    this.until = Math.max(this.until, this.t + at + d + 1.5);
  }
}
