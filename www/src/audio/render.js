// Offline performance of a theme or an effect, for audio/render.mjs. Not part of the game.
import { Player } from './score.js';
import { THEMES } from './themes.js';
import { Kit, room } from './kit.js';
import { ACTIONS, STINGS, TOUCHES } from './effects.js';
import { LEVELS } from './levels.js';
import { CALLS } from './calls.js';
import { Nature, carry } from './nature.js';
import { random } from './voices.js';

const EFFECTS = { stings: STINGS, actions: ACTIONS, touches: TOUCHES, calls: Object.fromEntries(CALLS.map((make, i) => make && [make.name, { d: 5, id: i, make }]).filter(Boolean)) };
// Places to stand, for trying out weather and landscapes.
const place = (biomeId, temp, rain, more = {}) => ({ biomeId, temp, rain, wind: 5, pressure: 1, sea: false, ice: 0, close: 1, shore: 0, flora: 0.7, fauna: 0.2, anoxia: 0, dust: 0, haze: 0, lava: 0, tide: 1, preset: 1, darkShare: 0.5, animals: [], ...more });
const PLACES = {
  rainforest: place(14, 26, 2600, { animals: [[10, 0.4, 0.3, 2], [7, 0.3, 0.3, 2], [6, 0.3, 0.0003, 2]] }), woodland: place(10, 13, 800, { animals: [[10, 0.4, 0.3, 2]] }), boreal: place(9, 1, 500, { wind: 8, animals: [[11, 0.3, 60, 2]] }),
  grassland: place(11, 16, 450, { wind: 7, animals: [[6, 0.4, 0.0003, 2], [11, 0.2, 200, 2]] }), savanna: place(13, 25, 900, { animals: [[6, 0.5, 0.0003, 2], [9, 0.3, 900, 2]] }), desert: place(7, 34, 40, { wind: 9, flora: 0 }), scrub: place(12, 22, 280), tundra: place(8, -4, 260, { wind: 8 }),
  wetland: place(15, 20, 1300, { animals: [[7, 0.5, 0.3, 2]] }), icesheet: place(4, -30, 120, { ice: 1500, wind: 10, flora: 0 }), rock: place(5, 5, 100, { wind: 9, flora: 0 }), shore: place(11, 18, 600, { shore: 0.9 }), openocean: place(1, 16, 900, { sea: true, close: 0.4 }),
  reef: place(2, 25, 900, { sea: true, shore: 0.6, animals: [[1, 0.5, 0.02, 2], [3, 0.4, 0.05, 2], [4, 0.4, 3, 2]] }), seaice: place(3, -8, 150, { sea: true, ice: 3, shore: 0.2 }), lava: place(0, 900, 0, { lava: 0.8, flora: 0 }), duststorm: place(7, 30, 10, { dust: 0.5, wind: 13, flora: 0 }),
  venus: place(5, 460, 0, { pressure: 90, wind: 2, preset: 3, flora: 0 }), mars: place(7, -60, 0, { pressure: 0.006, wind: 12, dust: 0.1, preset: 2, flora: 0 }), city: place(10, 15, 700, { haze: 0.5, people: 5 }), petals: place(11, 22, 500, { preset: 6 }),
};
function scene(key, seconds) {
  const ctx = new OfflineAudioContext(2, seconds * 44100, 44100);
  const f = PLACES[key];
  const { gain, bright } = carry(f.pressure, f.sea && !f.ice && f.close > 0.8 ? 1 : 0);
  const air = ctx.createBiquadFilter();
  air.type = 'lowpass'; air.frequency.value = bright;
  const out = ctx.createGain();
  out.gain.value = gain;
  air.connect(out).connect(ctx.destination);
  const nature = new Nature(ctx, room(ctx, air), room(ctx, air), random(4));
  nature.hear(f);
  nature.pump(1.5);
  for (let t = 1; t < seconds; t++) ctx.suspend(t).then(() => { nature.pump(t + 1.5); ctx.resume(); });
  return ctx;
}
export const everything = () => [...Object.keys(THEMES), ...Object.entries(EFFECTS).flatMap(([g, m]) => Object.keys(m).map((k) => `${g}/${k}`)), ...Object.keys(PLACES).map((k) => `places/${k}`)];

/** `only` keeps just the named parts of a theme, `without` drops them: for weighing a tune against the rest. */
function theme(key, seconds, { only, without, ...state }) {
  const ctx = new OfflineAudioContext(2, seconds * 44100, 44100);
  const mute = (k) => (only && !only.includes(k)) || without?.includes(k);
  const parts = Object.fromEntries(Object.entries(THEMES[key].parts).map(([k, p]) => [k, mute(k) ? { ...p, gain: 0 } : p]));
  const player = new Player(ctx, ctx.destination, { ...THEMES[key], parts }, () => state, 0.05);
  // Write a little ahead at a time, as the game does.
  player.pump(2);
  for (let t = 1; t < seconds; t++) ctx.suspend(t).then(() => { player.pump(t + 2); ctx.resume(); });
  return ctx;
}
function effect(group, key, { raw, ...more }) {
  const e = EFFECTS[group][key];
  const ctx = new OfflineAudioContext(2, (e.d + 1.5) * 44100, 44100);
  e.make(new Kit(ctx, room(ctx, ctx.destination), 0.05, { seed: 3, wet: e.wet, gain: raw ? 1 : LEVELS[`${group}/${key}`] ?? 1, ...more }));
  return ctx;
}
export async function render(name, seconds, state) {
  const [group, key] = name.split('/');
  const ctx = group === 'places' ? scene(key, seconds) : key ? effect(group, key, state) : theme(name, seconds, state);
  const began = performance.now();
  const b = await ctx.startRendering();
  b.took = (performance.now() - began) / 1000;
  return b;
}
