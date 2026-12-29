// Offline performance of a theme, for audio/render.mjs. Not part of the game.
import { Player } from './score.js';
import { THEMES } from './themes.js';

/** `only` keeps just the named parts, `without` drops them: for weighing a tune against the rest. */
export async function render(key, seconds, { only, without, ...state }) {
  const ctx = new OfflineAudioContext(2, seconds * 44100, 44100);
  const mute = (k) => (only && !only.includes(k)) || without?.includes(k);
  const parts = Object.fromEntries(Object.entries(THEMES[key].parts).map(([k, p]) => [k, mute(k) ? { ...p, gain: 0 } : p]));
  const player = new Player(ctx, ctx.destination, { ...THEMES[key], parts }, () => state, 0.05);
  // Write a little ahead at a time, as the game does.
  player.pump(2);
  for (let t = 1; t < seconds; t++) ctx.suspend(t).then(() => { player.pump(t + 2); ctx.resume(); });
  const began = performance.now();
  const b = await ctx.startRendering();
  b.took = (performance.now() - began) / 1000;
  return b;
}
