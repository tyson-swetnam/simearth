// The card that stands at the top while something is wrong with the planet: what it is, how far off things are, how long
// there is left, and which tools would help.
import { art } from './art.js';
import { h, icon, pct, short, step } from './dom.js';
import { emoji } from './notices.js';

export const TROUBLES = ['event.cooling', 'event.warming', 'event.drought', 'event.choking', 'event.blight'];
/** Which engine each of the tools below leaves running. */
const WORKS = { co2: 0, o2: 1, mist: 3, sink: 4 };
const degrees = (v) => `${v.toFixed(1)} °C`;
/** Title, what to aim for, how to write a reading, half the width of the gauge as a share of (or in) the first reading, tools when too low, tools when too high, and what to say in either case. */
const KINDS = [
  ['The planet is cooling', 'Warm it again', degrees, () => 9, ['co2'], ['volcano', 'sink'], 'Carbon in the air holds the warmth in.', 'Too much of a good thing. Bury the carbon.'],
  ['The planet is warming', 'Cool it again', degrees, () => 9, ['co2'], ['volcano', 'sink'], 'Cooled too far. Put some carbon back.', 'Eruptions throw up sulphur that shades the planet. It wears off.'],
  ['The rains are failing', 'Bring back the rain', (v) => `${short(Math.round(v))} mm`, (v) => v * 0.6, ['mist', 'storm', 'comet'], [], 'Mist engines last. Storms and comets bring rain that soon dries up.', ''],
  ['The air is losing its oxygen', 'Give the air its oxygen back', (v) => pct(v, 1), (v) => v * 0.6, ['o2'], [], 'One loom may not keep up with the sea.', ''],
  ['A blight is spreading', 'Burn or clear the ground around it', (v) => `${short(Math.round(v * 6371))} km across`, () => 0.6, [], ['fire', 'cull'], '', 'Everything green inside it is dying, and it grows while you wait.'],
];

export function trouble(box, cat, { use, go, open }) {
  let shown = '';
  let live = {};
  const index = (key) => cat.tools.findIndex((t) => t.key === key);
  const build = (t, keys) => {
    const [title, aim] = KINDS[t.kind - 1];
    live = { now: h('b'), want: h('span'), band: h('i.band'), mark: h('i.mark'), left: h('span'), time: h('div'), says: h('p.dim'), costs: [], runs: {} };
    const tools = keys.map((k) => {
      const i = index(k);
      const b = h('button', { title: cat.tools[i].help, onclick: () => use(i) }, art(`tool.${k}`), h('span', cat.tools[i].label, live.runs[k] = h('small')), h('span.cost', short(cat.tools[i].cost)));
      live.costs.push([b, cat.tools[i].cost]);
      return b;
    });
    if (t.lon !== undefined) tools.unshift(h('button', { onclick: () => go(live.at[0], live.at[1]) }, icon('look'), h('span', 'Go there')));
    // Folded, it is an emoji with the time left draining out of the ring round it.
    live.bead = h('button.bead', { onclick: open }, h('i.emoji', { 'aria-hidden': true }, emoji(TROUBLES[t.kind - 1])), h('span', title, live.beadLeft = h('small')));
    box.replaceChildren(live.bead, art(TROUBLES[t.kind - 1]), h('div.what', h('h3', title), live.says,
      h('div.gauge', { 'aria-hidden': true }, live.band, live.mark), h('div.reads', live.now, live.want),
      h('div.time', live.time), h('small', live.left)), h('div.remedies', h('small', aim), tools));
  };
  return (s) => {
    const t = s.trials;
    box.hidden = !t.kind;
    document.body.classList.toggle('troubled', !!t.kind);
    if (!t.kind) { shown = ''; return; }
    const [, , write, half, low, high, faint, much] = KINDS[t.kind - 1];
    // Too much of a cure is the opposite trouble.
    const keys = t.now < t.lo ? low : t.now > t.hi ? high : t.kind === 1 ? low : t.kind === 2 ? high : low.length ? low : high;
    const id = `${t.kind} ${t.lon} ${keys}`;
    if (id !== shown) { build(t, keys); shown = id; }
    live.at = [t.lon, t.lat];
    const spot = t.kind === 5;
    const [from, to] = spot ? [0, 0.4] : [t.from - half(t.from), t.from + half(t.from)];
    const at = (v) => Math.min(1, Math.max(0, (v - from) / (to - from))) * 100;
    live.band.style.left = `${at(t.lo)}%`;
    live.band.style.width = `${at(t.hi) - at(t.lo)}%`;
    live.mark.style.left = `${at(t.now)}%`;
    live.now.textContent = write(spot ? 2 * t.now : t.now);
    live.want.textContent = spot ? 'until it is gone' : t.kind > 2 ? `needs ${write(t.lo)}` : `needs ${write(t.lo)} to ${write(t.hi)}`;
    const well = t.now >= t.lo && t.now <= t.hi;
    box.classList.toggle('well', well);
    live.says.textContent = t.held > 0 ? `Holding. ${pct(t.held)} of the way to settled.` : well ? 'Not far off yet, but it is moving.' : t.now < t.lo ? faint : much;
    live.time.style.width = `${(t.left / (t.left + t.age)) * 100}%`;
    live.bead.style.setProperty('--left', `${(t.left / (t.left + t.age)) * 100}%`);
    live.beadLeft.textContent = `${step(t.left * s.dt)} left. Click to answer it.`;
    live.left.textContent = `${step(t.left * s.dt)} left`;
    for (const [k, out] of Object.entries(live.runs)) {
      const n = s.works.filter((w) => w.kind === WORKS[k]).length;
      out.textContent = n ? `${n} at work` : '';
    }
    for (const [b, cost] of live.costs) b.classList.toggle('poor', cost > s.flux);
  };
}
