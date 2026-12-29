// Does everything that happens in the game have a picture and a sound? Do the notes make sense?
//   node audio/check.mjs
import { readFileSync, readdirSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const art = JSON.parse(read('../art/manifest.json'));
const audio = JSON.parse(read('manifest.json'));
const rust = readdirSync(new URL('../../crates/core/src/', import.meta.url)).map((f) => read(`../../crates/core/src/${f}`)).join('\n');
const span = (a, b, f) => Array.from({ length: b - a + 1 }, (_, i) => f(i + a));

// Cues the simulation writes out in full, and the numbered ones it builds.
const cues = new Set(rust.match(/"(?:life|civ|sea|event|play)\.[a-z-]+"/g).map((s) => s.slice(1, -1)));
for (const c of [
  ...span(0, 7, (i) => `life.guild.${i}`), ...span(1, 4, (i) => `life.flora.${i}`), ...span(1, 13, (i) => `clade.${i}`),
  ...['civ', 'sea'].flatMap((r) => [...span(2, 8, (i) => `${r}.age.${i}`), ...span(1, 13, (i) => `${r}.mark.${i}`)]),
  ...span(0, 15, (i) => `biome.${i}`),
  ...[...rust.matchAll(/^    t\("([a-z0-9]+)"/gm)].map((m) => `tool.${m[1]}`).filter((c) => c !== 'tool.inspect'),
]) cues.add(c);

const groups = { ...audio.music, ...audio.sound };
const covers = (list) => { const s = new Set(list); return (c) => s.has(c) || s.has(c.replace(/\.[^.]+$/, '.*')); };
const seen = covers(art.sets.flatMap((s) => s.items.flatMap((x) => x.cues)));
const heard = covers(Object.values(groups).flatMap((g) => g.flatMap((x) => x.cues)));
let bad = 0;
const no = (why) => { bad++; console.log(why); };
for (const c of cues) {
  if (!seen(c)) no(`no picture for ${c}`);
  if (!heard(c)) no(`no sound for ${c}`);
}
for (const s of art.sets) for (const x of s.items) for (const c of x.cues) if (/^(climate|petal)\./.test(c) && !heard(c)) no(`no sound for ${c}`);
for (const [g, list] of Object.entries(groups)) {
  const keys = new Set();
  for (const x of list) {
    if (keys.has(x.key)) no(`${g}/${x.key} is listed twice`);
    keys.add(x.key);
    for (const n of x.motif?.startsWith('As ') ? [] : x.motif?.split(/\s+/) ?? []) {
      if (!/^([A-G][#b]?[1-7]\/(\d+|\d*\.\d+)|\||\|\||\.)$/.test(n)) no(`${g}/${x.key}: "${n}" is not a note`);
    }
  }
}
console.log(bad ? `${bad} gaps` : `${cues.size} cues, each with a picture and a sound`);
process.exitCode = bad ? 1 : 0;
