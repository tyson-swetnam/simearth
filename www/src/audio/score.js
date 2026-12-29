// Turning written music into sound. A theme is data (see themes.js); a Player performs it,
// listening to the planet as it goes: parts come in, fall silent and change with the world.
import { VOICES, hall, random } from './voices.js';

const NAMES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** "F#4" to a MIDI number. */
export function pitch(s) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(s);
  if (!m) throw new Error(`"${s}" is not a note`);
  return NAMES[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (+m[3] + 1);
}
export const hertz = (midi) => 440 * 2 ** ((midi - 69) / 12);
/** "D4/1 A3+D4/2 ./1 |": pitch/beats, + for together, a dot for a rest, bars for the eye. */
export function parse(line) {
  const out = [];
  let at = 0;
  for (const w of line.split(/\s+/)) {
    if (!w || w === '|' || w === '||') continue;
    const [p, b = '1'] = w.split('/');
    if (p !== '.') out.push({ at, beats: +b, keys: p.split('+').map(pitch) });
    at += +b;
  }
  return { notes: out, beats: at };
}

/** One part of a section, worked out into notes: { at, beats, key, v }, in beats. */
function realise(part, section, length, chords) {
  const out = [];
  const up = 12 * (part.oct ?? 0);
  const add = (at, beats, key, v = 1) => { if (at < length - 1e-6) out.push({ at, beats, key: key + up, v }); };
  if (part.line) {
    const { notes, beats } = parse(part.line);
    for (let from = 0; from < length - 1e-6; from += beats) {
      for (const n of notes) for (const k of n.keys) add(from + n.at, n.beats * (part.hold ?? 1), k);
      if (!part.loop) break;
    }
  }
  if (part.chords) for (const n of chords.notes) for (const k of n.keys) add(n.at, n.beats * (part.hold ?? 1), k);
  if (part.root) for (const n of chords.notes) add(n.at, n.beats, Math.min(...n.keys));
  if (part.arp) {
    // Walk over the chord of the moment; numbers past its end climb into the next octave.
    const rate = part.rate ?? 0.5;
    for (let i = 0; i * rate < length - 1e-6; i++) {
      const step = part.arp[i % part.arp.length];
      if (step === null) continue;
      const at = i * rate;
      const c = chords.notes.findLast((n) => n.at <= at + 1e-6);
      if (!c || at >= c.at + c.beats) continue;
      const keys = [...c.keys].sort((a, b) => a - b);
      add(at, rate * (part.hold ?? 1.5), keys[step % keys.length] + 12 * Math.floor(step / keys.length), i % (part.accent ?? 4) ? 0.78 : 1);
    }
  }
  if (part.beat) {
    // "X..x.o." : X loud, x less, o soft, one character every `rate` beats.
    const pat = part.beat.replace(/[\s|]/g, '');
    const rate = part.rate ?? 0.5;
    for (let i = 0; i * rate < length - 1e-6; i++) {
      const v = { X: 1, x: 0.65, o: 0.38 }[pat[i % pat.length]];
      if (v) add(i * rate, rate, pitch(part.key) + (part.high && pat[i % pat.length] !== 'X' ? part.high : 0), v);
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

export function compile(theme) {
  const sections = {};
  for (const [name, s] of Object.entries(theme.sections)) {
    const length = s.bars * theme.bar;
    const chords = parse(s.chords ?? '');
    if (s.chords && Math.abs(chords.beats - length) > 1e-6) throw new Error(`${name}: chords last ${chords.beats} beats, not ${length}`);
    const parts = Object.entries(s.parts).map(([key, p]) => {
      const strip = theme.parts[key];
      if (!strip) throw new Error(`${name}: no part called ${key}`);
      if (p.line && !p.loop && parse(p.line).beats > length + 1e-6) throw new Error(`${name}/${key}: ${parse(p.line).beats} beats in ${length}`);
      return { key, v: p.v ?? 1, voice: p.voice ?? strip.voice, notes: realise(p, s, length, chords) };
    });
    sections[name] = { length, parts };
  }
  return { ...theme, sections };
}

/** How a theme sounds under water: glass for strings, long glides for pipes, shells for drums. */
const SUNKEN = {
  strings: 'rim', warm: 'rim', cello: 'whale', muted: 'whale', fiddle: 'whale', flute: 'whale', bone: 'whale', pipe: 'whale', reed: 'whale', horn: 'whale', concertina: 'rim', voice: 'whale',
  harp: 'glass', lute: 'glass', pizz: 'glass', hammered: 'glass', psaltery: 'glass', epiano: 'glass', bell: 'glass', drum: 'log', frame: 'shell', clap: 'shell', seeds: 'shell', stone: 'shell', steam: 'shell', tick: 'shell', piston: 'log',
};

/** Performs one theme into `out` from time `start`. Call pump() now and then to write notes ahead. */
export class Player {
  constructor(ctx, out, theme, state, start, { fade = 0.05, seed = 5, laps = Infinity, sea = false } = {}) {
    this.theme = compile(theme);
    this.ctx = ctx;
    this.state = state;
    this.rnd = random(seed);
    this.start = start;
    this.at = start; // when the present section began
    this.beat = 60 / (theme.tempo?.(state()) ?? theme.bpm);
    this.lap = 0;
    this.laps = laps; // times through before it ends by itself
    this.sea = sea;
    this.fade = fade;
    this.last = Infinity; // when it stops
    this.queue = [];
    this.out = ctx.createGain();
    this.out.gain.setValueAtTime(0, start);
    this.out.gain.linearRampToValueAtTime(theme.gain ?? 1, start + fade);
    if (sea) {
      const deep = ctx.createBiquadFilter();
      deep.type = 'lowpass';
      deep.frequency.value = 4000;
      this.out.connect(deep).connect(out);
      this.tail = deep;
    } else this.out.connect(out);
    this.wet = ctx.createConvolver();
    this.wet.buffer = sea ? hall(ctx, 6, 0.75) : hall(ctx, theme.hall?.[0], theme.hall?.[1]);
    this.wet.connect(this.out);
    this.strips = {};
    for (const [key, p] of Object.entries(this.theme.parts)) {
      const g = ctx.createGain();
      g.gain.value = this.#level(p);
      const pan = ctx.createStereoPanner();
      pan.pan.value = p.pan ?? 0;
      const send = ctx.createGain();
      send.gain.value = (p.wet ?? 0.4) * (sea ? 1.6 : 1);
      g.connect(pan);
      pan.connect(this.out);
      pan.connect(send).connect(this.wet);
      this.strips[key] = g;
    }
    this.#enter();
  }
  #level(p) { return (p.gain ?? 1) * (p.level ? Math.min(1, Math.max(0, p.level(this.state()) || 0)) : 1); }
  #enter() {
    if (!this.queue.length) {
      if (this.lap >= this.laps) { this.last = this.at + 6; this.section = null; return; }
      this.queue = [...this.theme.order(this.state(), this.lap++)];
    }
    this.section = this.theme.sections[this.queue.shift()];
    this.done = this.section.parts.map(() => 0);
  }
  /** Write every note that starts before `until`. */
  pump(until) {
    if (!this.section) return;
    until = Math.min(until, this.last);
    const now = this.ctx.currentTime;
    for (const [key, p] of Object.entries(this.theme.parts)) {
      if (p.level) this.strips[key].gain.setTargetAtTime(this.#level(p), Math.max(now, this.start), 1.2);
    }
    for (;;) {
      this.section.parts.forEach((part, k) => {
        const strip = this.theme.parts[part.key];
        const heard = this.#level(strip) > 0.004;
        const skew = strip.skew?.(this.state()) ?? 0;
        while (this.done[k] < part.notes.length) {
          const n = part.notes[this.done[k]];
          const t = this.at + (n.at + skew) * this.beat + (this.rnd() - 0.5) * (strip.loose ?? 0.012);
          if (t >= until) break;
          this.done[k]++;
          if (!heard || t < now) continue;
          VOICES[(this.sea && SUNKEN[part.voice]) || part.voice]({ ctx: this.ctx, out: this.strips[part.key], t: Math.max(t, 0.001), f: hertz(n.key), d: n.beats * this.beat, v: n.v * part.v * (0.92 + 0.16 * this.rnd()) * 0.8, rnd: this.rnd });
        }
      });
      const end = this.at + this.section.length * this.beat;
      if (end >= until) break;
      this.at = end;
      this.beat = 60 / (this.theme.tempo?.(this.state()) ?? this.theme.bpm);
      this.#enter();
      if (!this.section) return;
    }
  }
  /** Fade away from time `at`. */
  stop(at, fade) {
    const g = this.out.gain;
    g.cancelScheduledValues(at);
    g.setValueAtTime((this.theme.gain ?? 1) * Math.min(1, Math.max(0, (at - this.start) / this.fade)), at);
    g.linearRampToValueAtTime(0, at + fade);
    this.last = at + fade;
  }
  /** The next bar line after `t`. */
  bar(t) { const b = this.theme.bar * this.beat; return this.at + Math.ceil((t - this.at) / b - 1e-6) * b; }
  drop() { this.out.disconnect(); this.tail?.disconnect(); }
  get over() { return this.ctx.currentTime > this.last + 0.2; }
}
