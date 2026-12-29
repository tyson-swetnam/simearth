// Does everything that happens in the game have a picture and a sound? Do the notes make sense?
//   node audio/check.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { compile } from '../src/audio/score.js';
import { THEMES } from '../src/audio/themes.js';
import { VOICES } from '../src/audio/voices.js';
import { ACTIONS, STINGS, TOUCHES } from '../src/audio/effects.js';
import { CALLS } from '../src/audio/calls.js';
import { LEVELS } from '../src/audio/levels.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const art = JSON.parse(read('../art/manifest.json'));
const audio = JSON.parse(read('manifest.json'));
const rust = readdirSync(new URL('../../crates/core/src/', import.meta.url)).map((f) => read(`../../crates/core/src/${f}`)).join('\n');
const span = (a, b, f) => Array.from({ length: b - a + 1 }, (_, i) => f(i + a));

// Cues the simulation writes out in full, and the numbered ones it builds.
const cues = new Set(rust.match(/"(?:life|civ|sea|event|play)\.[a-z-]+"/g).map((s) => s.slice(1, -1)));
for (const c of [
  ...span(0, 7, (i) => `life.guild.${i}`), ...span(1, 4, (i) => `life.flora.${i}`), ...span(1, 24, (i) => `clade.${i}`),
  ...['civ', 'sea'].flatMap((r) => [...span(2, 8, (i) => `${r}.age.${i}`), ...span(1, 13, (i) => `${r}.mark.${i}`)]),
  ...span(0, 21, (i) => `biome.${i}`),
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
// The scores: every part plays a known instrument, the beats add up and bar lines fall on bars.
for (const [key, t] of Object.entries(THEMES)) {
  if (!Object.values(audio.music).flat().some((x) => x.key === key)) no(`${key} is not in the manifest`);
  for (const [name, s] of Object.entries(t.sections)) {
    try {
      for (const p of compile({ ...t, sections: { [name]: s } }).sections[name].parts) if (!VOICES[p.voice]) no(`${key}/${name}: no instrument called ${p.voice}`);
    } catch (e) { no(`${key}: ${e.message}`); }
    for (const line of [s.chords, ...Object.values(s.parts).map((p) => p.line)]) {
      let at = 0;
      for (const w of line?.split(/\s+/) ?? []) {
        if (w !== '|') at += +(w.split('/')[1] ?? 1);
        else if (Math.abs(at / t.bar - Math.round(at / t.bar)) > 1e-6) no(`${key}/${name}: a bar line at beat ${at}`);
      }
    }
  }
  for (const state of [{}, { temp: 15, ice: 0 }]) for (const lap of [0, 1]) for (const n of t.order(state, lap)) if (!t.sections[n]) no(`${key}: no section called ${n}`);
}
// Everything planned is built. (Weather, landscapes, the works' colours and the two flowers are made in nature.js, effects.js and calls.js by other names.)
const built = { stings: STINGS, tools: ACTIONS, ui: TOUCHES, animals: Object.fromEntries(CALLS.filter(Boolean).map((f) => [f.name, f])) };
for (const [g, made] of Object.entries(built)) for (const x of groups[g]) if (!made[x.key] && !['works-start', 'zoom', 'petals'].includes(x.key)) no(`${g}/${x.key} is planned but not built`);
for (const x of [...audio.music.planets, ...audio.music.ages]) if (!THEMES[x.key] && x.key !== 'deep-sea-people') no(`${x.key} is planned but not built`);
for (const [g, set] of [['stings', STINGS], ['actions', ACTIONS], ['touches', TOUCHES], ['calls', built.animals]]) for (const k of Object.keys(set)) if (!LEVELS[`${g}/${k}`]) no(`${g}/${k} has no level`);
console.log(bad ? `${bad} gaps` : `${cues.size} cues, each with a picture and a sound; ${Object.keys(THEMES).length} themes in good order`);
process.exitCode = bad ? 1 : 0;
