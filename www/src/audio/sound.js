// Everything the game plays: which music, which landmark, which effect, and what gives way to what.
//
//   music ── duck ─┐
//   events ────────┤
//   place ── air ──┼─ limiter ─ master ─ speakers
//   touches ───────┘
import manifest from '../../audio/manifest.json';
import { ACTIONS, STINGS, TOUCHES } from './effects.js';
import { Kit, room } from './kit.js';
import { LEVELS } from './levels.js';
import { Nature, carry } from './nature.js';
import { Player } from './score.js';
import { ramp } from './sense.js';
import { THEMES } from './themes.js';

const byCue = (lists, known) => new Map(lists.flat().filter((x) => known[x.key]).flatMap((x) => (x.cues ?? []).map((c) => [c, x.key])));
const themes = byCue([manifest.music.planets, manifest.music.ages], THEMES);
const stings = byCue([manifest.music.stings], STINGS);
const actions = byCue([manifest.sound.tools], ACTIONS);
// The six great works share an entry; each has its own colour here. Picking up and setting down differ too.
for (const k of ['co2', 'sink', 'o2', 'n2', 'mist', 'grove']) actions.set(`tool.${k}`, k);
const find = (map, cue) => map.get(cue) ?? map.get(cue.replace(/\.[^.]+$/, '.*'));

const AHEAD = 2.5; // seconds of notes written in advance, enough to ride out a busy page
const REST = 20; // quiet between pieces
const SETTLED = 40; // how long a piece plays before a new age may cut in
/** A tool whose own sound already says what the landmark would. */
const SAID = { worst: 'test' };

export class Sound {
  #on = true;
  #levels = { music: 0.7, events: 0.8, place: 0.7, touches: 0.5 };
  /** `state` returns the latest readings of the planet. */
  constructor(state) {
    this.state = state;
    this.players = [];
    this.playing = null;
    this.preview = null; // a world being looked at but not yet begun
    this.last = {}; // when each effect was last heard
    this.live = []; // effects still sounding
    this.sting = { until: 0, level: 0 };
    // Browsers allow sound only once the player has touched the page.
    for (const e of ['pointerup', 'keydown', 'click']) addEventListener(e, () => this.#wake(), { capture: true });
    document.addEventListener('visibilitychange', () => (document.hidden ? this.ctx?.suspend() : this.#wake(false)));
  }
  get on() { return this.#on; }
  set on(v) {
    this.#on = v;
    clearTimeout(this.hush);
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(v ? 1 : 0, this.ctx.currentTime, 0.08);
    if (v) this.#wake(); else this.hush = setTimeout(() => this.ctx.suspend(), 600);
  }
  /** Set the loudness of music, events, place or touches, 0 to 1. */
  level(bus, v) {
    this.#levels[bus] = v;
    // Loudness is heard as a ratio, so the slider is bent to match.
    if (this.ctx) this.bus[bus].gain.setTargetAtTime(v ** 1.6, this.ctx.currentTime, 0.08);
  }
  #wake(touched = true) {
    if (!this.#on || document.hidden || (!this.ctx && !touched)) return;
    if (!this.ctx) this.#build();
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    this.#tick();
  }
  #build() {
    const ctx = (this.ctx = new AudioContext({ latencyHint: 'balanced' }));
    const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
    this.master = gain(1, ctx.destination);
    // Only for when everything happens at once. The limiter turns itself up by about 2 dB, so come in lower.
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -3; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.002; limit.release.value = 0.15;
    limit.connect(this.master);
    const mix = gain(0.82, limit);
    this.bus = Object.fromEntries(Object.entries(this.#levels).map(([k, v]) => [k, gain(v ** 1.6, mix)]));
    this.duck = gain(1, this.bus.music);
    this.air = ctx.createBiquadFilter();
    this.air.type = 'lowpass';
    this.air.frequency.value = 18000;
    this.air.connect(this.bus.place);
    this.height = gain(0, this.air);
    this.beasts = gain(0, this.air);
    this.rooms = { events: room(ctx, this.bus.events), touches: room(ctx, this.bus.touches, 1.2, 0.5) };
    this.nature = new Nature(ctx, room(ctx, this.height, 2.4, 0.6), room(ctx, this.beasts, 3.6, 0.6));
    ctx.onstatechange = () => this.#tick();
    setInterval(() => this.#tick(), 600);
  }
  #tick() {
    if (this.ctx?.state !== 'running') return;
    this.#choose();
    const now = this.ctx.currentTime;
    for (const p of this.players) p.pump(now + AHEAD);
    this.players = this.players.filter((p) => { if (p.over) { p.drop(); this.ended = now; } return !p.over; });
    this.nature.pump(now + 1.4);
    this.live = this.live.filter((k) => { if (k.until + 1 < now) k.end(); return k.until + 1 >= now; });
  }

  // ---------- music ----------
  /** The pieces that belong to this moment: that of the people or the phase first, then that of the world. */
  #repertoire() {
    const s = this.state();
    const world = this.preview ?? s.preset;
    if (world === undefined) return null;
    const home = themes.get(`world.${world}`);
    if (this.preview !== null) return { world, home, age: null, sea: false };
    const people = s.nations > 0;
    const age = people ? themes.get(`civ.age.${Math.min(8, Math.max(1, Math.floor(s.tech)))}`) : world === 0 ? themes.get(`phase.${Math.min(3, s.phase)}`) : null;
    // Rings have music of their own, and the one round the sun most of all.
    const [ring, , sun] = (s.hoops ?? []).map(([done, , , ruin]) => (ruin ? 0 : done));
    const lofty = !people ? null : sun >= 1 ? 'ring.sun' : sun > 0 ? 'ring.harvest' : ring >= 1 ? 'ring.folk' : null;
    return { world, home, age: lofty ? themes.get(lofty) : age, sea: people && s.civSea, atOnce: lofty === 'ring.sun' };
  }
  #choose() {
    const r = this.#repertoire();
    if (!r) return;
    const now = this.ctx.currentTime;
    const old = this.players.at(-1);
    const sounding = old && old.last === Infinity;
    if (r.world !== this.world) {
      // Another planet: a hard cut in the story, so the music turns at once.
      this.world = r.world;
      this.age = r.age;
      if (this.playing !== r.home || !old) this.#start(r.home, now + 0.15, false);
      return;
    }
    if (r.age !== this.age) { this.age = r.age; this.turned = r.age ? now : 0; }
    // A new age waits for its fanfare to finish and for the piece now playing to have had its say.
    if (this.turned && now > this.turned + (r.atOnce ? 20 : 5) && (!sounding || r.atOnce || now > this.began + SETTLED)) {
      this.turned = 0;
      if (this.playing !== r.age) this.#start(r.age, sounding ? old.bar(now + 0.2) : now + 0.15, r.sea);
      return;
    }
    if (!this.players.length && now > (this.ended ?? 0) + REST && !this.turned) this.#start(r.age && this.playing !== r.age ? r.age : r.home, now + 0.15, r.sea);
  }
  #start(key, at, sea) {
    const old = this.players.at(-1);
    const cross = old && old.last === Infinity ? 4 * old.beat : 0;
    if (cross) old.stop(at, cross);
    const underwater = sea && manifest.music.ages.some((x) => x.key === key);
    this.players.push(new Player(this.ctx, this.duck, THEMES[key], this.state, at + cross * 0.5, { fade: cross ? cross * 0.5 : 0.4, laps: 2, sea: underwater, seed: Math.random() * 1e9 }));
    this.playing = key;
    this.began = at;
    this.nature.shift = THEMES[key].key ?? 0;
  }
  /** Bring the music down to `to` for a while. */
  #lower(to, seconds) {
    const now = this.ctx.currentTime;
    const g = this.duck.gain;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(to, now, 0.12);
    g.setTargetAtTime(1, now + seconds, 1.1);
  }

  // ---------- effects ----------
  #fire(set, group, key, bus, more = {}) {
    const e = set[key];
    if (!e || this.ctx?.state !== 'running') return null;
    const now = this.ctx.currentTime;
    const id = `${group}/${key}`;
    if (now - (this.last[id] ?? -99) < (more.every ?? e.every ?? 1.5)) return null;
    if (group === 'actions' && this.live.filter((k) => k.group === group).length >= 4) return null;
    this.last[id] = now;
    const k = new Kit(this.ctx, this.rooms[bus], now + 0.02, { wet: e.wet, ...more, gain: (LEVELS[id] ?? 1) * (more.gain ?? 1), group });
    k.group = group;
    e.make(k);
    if (e.duck !== undefined) this.#lower(e.duck, e.d * 0.8);
    this.live.push(k);
    return k;
  }
  #quiet(k, over = 0.3) {
    const now = this.ctx.currentTime;
    k.out.gain.cancelScheduledValues(now);
    k.out.gain.setTargetAtTime(0, now, over / 3);
    k.until = Math.min(k.until, now + over);
  }
  /** The player used a tool. `arg` is the kind of animal chosen, `part` tells the two halves of a move apart. */
  tool(key, { pan = 0, clade, part } = {}) {
    const name = key === 'move' ? (part === 'down' ? 'drop' : 'lift') : find(actions, `tool.${key}`);
    if (name) this.#fire(ACTIONS, 'actions', name, 'events', { pan, clade });
  }
  /** Things that happened, as the simulation reports them: { cue, level }. At most one landmark and one effect at a time. */
  events(list, where = () => 0) {
    if (this.ctx?.state !== 'running') return;
    const now = this.ctx.currentTime;
    const ranked = [...list].sort((a, b) => b.level - a.level);
    for (const e of ranked) {
      const key = !e.cue.startsWith('world.') && find(actions, e.cue);
      if (key) { this.#fire(ACTIONS, 'actions', key, 'events', { every: 4, pan: where(e), gain: e.level > 1 ? 0.9 : 0.55 }); break; }
    }
    for (const e of ranked) {
      const key = find(stings, e.cue);
      if (!key) continue;
      if (now - (this.last[`actions/${SAID[key]}`] ?? -99) < 5) continue;
      // Small ones must not chatter when centuries fly past; great ones only give way to greater.
      const since = now - this.sting.until;
      if (since < (e.level >= 3 ? 0 : e.level === 2 ? 7 : 20) && !(since < 0 && e.level > this.sting.level)) continue;
      const n = +e.cue.split('.').pop();
      const k = this.#fire(STINGS, 'stings', key, 'events', { every: 0, shift: THEMES[this.playing]?.key ?? 0, sea: e.cue.startsWith('sea.'), age: n, n, clade: n });
      if (!k) continue;
      for (const x of this.live) if (x !== k && (x.group === 'stings' || (key === 'great-impact' && x.group === 'actions'))) this.#quiet(x);
      this.sting = { until: now + STINGS[key].d, level: e.level };
      break;
    }
  }
  /** Buttons, panels and levers. `at` is how far along a lever is. */
  touch(key, at) { this.#fire(TOUCHES, 'touches', key, 'touches', { at }); }

  // ---------- being there ----------
  /** What is around the middle of the view (see Sim::surroundings), and how close the view is, 0 to 1. */
  surround(here, close) {
    if (this.ctx?.state !== 'running') return;
    const s = this.state();
    const f = { ...s, ...here, close, fauna: s.fauna, flora: here.flora ?? 0, people: here.people ?? 0 };
    this.nature.hear(f);
    const now = this.ctx.currentTime;
    const { gain, bright } = carry(f.pressure, this.nature.mix.under);
    this.air.frequency.setTargetAtTime(bright, now, 0.8);
    // A whisper from orbit, close at hand near the ground.
    this.height.gain.setTargetAtTime(gain * (0.1 + 0.5 * close), now, 0.8);
    this.beasts.gain.setTargetAtTime(gain * 0.9 * ramp(close, 0.2, 0.8), now, 0.8);
  }
}
