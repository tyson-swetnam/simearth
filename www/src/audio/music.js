// The music of the game: which theme plays, when it changes, and how loud.
import manifest from '../../audio/manifest.json';
import { Player } from './score.js';
import { THEMES } from './themes.js';

const byCue = new Map();
for (const set of Object.values(manifest.music)) for (const x of set) for (const c of x.cues ?? []) if (THEMES[x.key]) byCue.set(c, x.key);

const AHEAD = 2.5; // seconds of notes written in advance, enough to ride out a busy page
const REST = 25;

export class Music {
  #volume = 0.7;
  constructor(state) {
    this.state = state;
    this.players = [];
    this.wanted = null;
    this.playing = null;
    // Browsers allow sound only once the player has touched the page.
    const wake = () => this.#wake();
    for (const e of ['pointerup', 'keydown', 'click']) addEventListener(e, wake, { capture: true });
    document.addEventListener('visibilitychange', () => (document.hidden ? this.ctx?.suspend() : this.#wake(false)));
  }
  /** Play the theme a cue stands for. Asking again for the one already playing does nothing. */
  play(cue) {
    const key = byCue.get(cue);
    if (key) this.wanted = key;
    this.#turn();
  }
  get volume() { return this.#volume; }
  set volume(v) {
    this.#volume = v;
    if (!this.ctx) return;
    // Loudness is heard as a ratio, so the slider is bent to match.
    this.master.gain.setTargetAtTime(v ** 1.6, this.ctx.currentTime, 0.08);
    clearTimeout(this.hush);
    if (v) this.#wake(); else this.hush = setTimeout(() => this.ctx.suspend(), 600);
  }
  #wake(touched = true) {
    if (!this.#volume || document.hidden || (!this.ctx && !touched)) return;
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: 'playback' });
      this.master = this.ctx.createGain();
      this.master.gain.value = this.#volume ** 1.6;
      this.master.connect(this.ctx.destination);
      this.ctx.onstatechange = () => this.#turn();
      setInterval(() => this.#pump(), 600);
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    this.#turn();
  }
  #turn() {
    if (this.ctx?.state !== 'running' || !this.wanted || this.wanted === this.playing) return;
    const now = this.ctx.currentTime + 0.15;
    const old = this.players.at(-1);
    const cross = old ? 4 * old.beat : 0;
    old?.stop(now, cross);
    const theme = THEMES[this.wanted];
    this.players.push(new Player(this.ctx, this.master, theme, this.state, now + cross * 0.5, { fade: old ? cross * 0.5 : 0.4, rest: REST, seed: Math.random() * 1e9 }));
    this.playing = this.wanted;
    this.#pump();
  }
  #pump() {
    if (this.ctx.state !== 'running') return;
    for (const p of this.players) p.pump(this.ctx.currentTime + AHEAD);
    this.players = this.players.filter((p) => { if (p.over) p.out.disconnect(); return !p.over; });
  }
}
