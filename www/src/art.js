// Pictures, found by the cue an event, tool, animal, biome or climate carries.
import manifest from '../art/manifest.json';
import { h } from './dom.js';

const byCue = new Map();
for (const s of manifest.sets) for (const x of s.items) for (const c of x.cues) byCue.set(c, { src: `${import.meta.env.BASE_URL}art/${s.key}/${x.key}.svg`, title: x.title });

// Worlds have portraits already, on the cards of the opening screen. First Light opens on its accretion instead.
['earth', 'mars', 'venus', 'sirocco', 'rime', 'petalworld'].forEach((k, i) => byCue.set(`world.${i + 1}`, { src: `${import.meta.env.BASE_URL}worlds/${k}.webp`, title: k }));

export const picture = (cue) => (cue && byCue.get(cue)) || null;
/** An image for a cue, or null. Words beside it say the same thing, so it needs no alt text. */
export function art(cue, cls = '') {
  const p = picture(cue);
  return p && h('img', { className: `art ${cls}`, src: p.src, alt: '', loading: 'lazy', decoding: 'async', draggable: false });
}

/** A creature's face: as it is in the wild, once it is clever, with fire in its hands, and among machines. */
export function portrait(clade, grade = 0, tech = 0, cls = '') {
  const stage = grade >= 6 ? (tech >= 6 ? 'starward' : 'sapient') : grade === 5 ? 'clever' : null;
  return (stage && art(`clade.${clade}.${stage}`, cls)) || art(`clade.${clade}`, cls);
}

/** The state the whole planet is in, worst news first. */
export function climateState(s) {
  const rules = [
    ['molten', s.magma > 0.05 || s.temp > 600],
    ['scorched', s.temp > 80],
    ['airless', s.pressure < 0.05],
    ['snowball', s.ice > 0.75],
    ['dust', s.dust > 0.2],
    ['smog', s.haze > 0.15],
    ['dead-sea', s.water > 200 && s.anoxia > 0.5 && s.o2 > 0.01],
    ['acid-sea', s.water > 200 && s.omega < 1 && s.micro > 0.05],
    ['hothouse', s.temp > 24 && s.ice < 0.02],
    ['icehouse', s.ice > 0.2 || s.temp < 8],
  ];
  return `climate.${rules.find((r) => r[1])?.[0] ?? 'temperate'}`;
}
/** Where every cue leads, for tests. */
export const pictures = Object.fromEntries([...byCue].map(([c, p]) => [c, p.src]));
