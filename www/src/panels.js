// The right-hand drawer: levers, reports, history and the event log.
import { h, short, pct, people, date } from './dom.js';
import { lineChart, table, bars } from './charts.js';
import { SERIES } from './store.js';
import { art, picture, portrait, climateState } from './art.js';

const GROUPS = {
  geosphere: ['Ground', 'The engine under the crust.'],
  atmosphere: ['Air', 'Light in, heat out, water round.'],
  biosphere: ['Life', 'How the living behave.'],
  energy: ['Energy', 'Where peoples put their effort to power themselves.'],
  effort: ['Effort', 'What peoples spend that power on.'],
};

export function levers(cat, get, set, strain) {
  const inputs = [];
  const root = h('div.levers', Object.entries(GROUPS).map(([key, [name, blurb]]) =>
    h('section', h('h3', name), h('p.dim', blurb), cat.levers.map((d, i) => {
      if (d.group !== key) return null;
      const share = key === 'energy' || key === 'effort';
      const out = h('output');
      let held = null; // where it stood when it was taken hold of
      const price = (v) => Math.ceil(Math.abs(v - held) * d.each * strain());
      const show = (v) => { out.textContent = share ? pct(v) : `${d.unit === '×' ? '×' : ''}${short(v)}${d.unit === '×' ? '' : d.unit}`; };
      const input = h('input', { type: 'range', min: d.min, max: d.max, step: (d.max - d.min) / 200, value: get(i) ?? d.def, 'aria-label': d.label });
      input.addEventListener('input', () => {
        held ??= get(i) ?? d.def;
        show(+input.value);
        // What has to be paid for is not moved until it is let go, and says its price until then.
        if (price(+input.value) > 0) out.textContent += `, ${short(price(+input.value))} flux`;
        else if (!d.each) set(i, +input.value, false);
      });
      const settle = (v) => { held ??= get(i) ?? d.def; set(i, v, true, held); held = null; };
      input.addEventListener('change', () => { settle(+input.value); input.blur(); });
      const reset = h('button.reset', { title: `Back to ${short(d.def)}`, 'aria-label': `Reset ${d.label}`, onclick: () => { input.value = d.def; show(d.def); settle(d.def); } }, '↺');
      show(+input.value);
      inputs[i] = (v) => { if (document.activeElement !== input) { input.value = v; show(v); } reset.hidden = Math.abs(v - d.def) < 0.005 * (d.max - d.min); };
      return h('label.lever', { title: d.help }, h('span', d.label), out, reset, input, h('small', d.help));
    }))));
  return { root, update: (s) => s.levers.forEach((v, i) => inputs[i]?.(v)) };
}

/** The five great climates, by the first letter of a class. */
const GREAT = [['A', 'Tropical', '#4aa3e8'], ['B', 'Arid', '#f0a24a'], ['C', 'Temperate', '#7ac85a'], ['D', 'Cold', '#9a86d8'], ['E', 'Polar', '#b9c0c6']];
const facts = (rows) => h('dl.facts', rows.filter(Boolean).map(([k, v, t]) => h('div', { title: t }, h('dt', k), h('dd', v))));
const sect = (name, ...kids) => h('section', h('h3', name), ...kids);
const FLUX = [
  ['Silicate weathering', 'Rain and roots dissolve rock; CO₂ becomes bicarbonate'],
  ['Carbonate weathering', 'Limestone on land dissolves'],
  ['Volcanic degassing', 'CO₂ from volcanoes and ridges'],
  ['Carbonate burial', 'Shells and reefs become limestone'],
  ['Sea organic burial', 'Dead plankton sealed in mud; leaves oxygen behind'],
  ['Land organic burial', 'Peat and coal; leaves oxygen behind'],
  ['Oxidative weathering', 'Old carbon meets oxygen and returns to the air'],
  ['Iron rusted', 'Dissolved iron and rock soaking up oxygen'],
];
/** A fuel store beside the coal Earth starts with (1% of the globe under a great field). */
const fuel = (v) => `×${short(v / 0.01)} Earth's coal`;
const ago = (y) => `${short(Math.max(1, y / 1e6))} million years`;
const SUPPLY = ['Biomass', 'Sun & wind', 'Water & geothermal', 'Fossil fuel', 'Nuclear'];

/** The two kinds of bloom on Petalworld: picture, name, and what they do. */
export const FLOWERS = [['petal.dark', 'Dark blooms', 'Soak up light and warm the ground around them'], ['petal.pale', 'Pale blooms', 'Throw light back and cool the ground around them']];
export function reports(cat, s, biomes, go, family) {
  const petals = cat.presets[s.preset].key === 'petalworld';
  const gas = [['Nitrogen', s.n2], ['Oxygen', s.o2], ['Carbon dioxide', s.co2], ['Methane', s.ch4]];
  const bar = (v) => (v >= 0.1 ? `${short(v)} bar` : v >= 1e-5 ? `${short(v * 1e6)} µbar` : v > 0 ? `${short(v * 1e6, 2)} µbar` : 'none');
  const animals = cat.clades.map((c, i) => ({ ...c, i, share: s.clades[i], best: s.best[i] })).filter((c) => c.i && (c.share > 0 || c.best)).sort((a, b) => b.share - a.share);
  const state = climateState(s);
  const zones = cat.layers.find((l) => l.key === 'koppen').classes;
  const great = biomes && GREAT.map(([k, name, color]) => ({ name, color, value: biomes.zones.reduce((a, v, i) => a + (zones[i][0][0] === k ? v : 0), 0) }));
  return h('div.reports',
    h('figure', art(state), h('figcaption', picture(state)?.title)),
    sect('Climate', facts([
      ['Mean temperature', `${s.temp.toFixed(1)} °C`], ['Rainfall', `${short(s.rain)} mm/yr`], ['Cloud cover', pct(s.cloud)],
      ['Ice cover', pct(s.ice)], ['Land', pct(s.land)], ['Sea surface', `${s.seaTemp.toFixed(1)} °C`],
      ['Starlight', `×${s.star.toFixed(3)}`, 'Relative to what Earth receives today'], ['Day length', `${short(s.dayLen)} h`],
    ])),
    sect('Atmosphere', facts([['Surface pressure', `${short(s.pressure)} bar`], ...gas.map(([k, v]) => [k, bar(v), `${pct(v / Math.max(s.pressure, 1e-9), 2)} of the air`]),
      s.steam > 0.001 && ['Ocean boiled off', pct(s.steam)], s.dust > 0.001 && ['Dust veil', short(s.dust)]])),
    s.water > 1 && s.land > 0.995 ? sect('Ocean chemistry', h('p.dim', 'No open sea. The salts lie dry on the old sea floor.')) : s.water > 1 && sect('Ocean chemistry', facts([
      ['Water', `${short(s.water)} m deep`, 'If spread evenly over the globe'], ['pH', s.ph.toFixed(2)],
      ['Carbonate saturation', `Ω ${short(s.omega)}`, 'Below 1, shells dissolve'], ['Waters without oxygen', pct(s.anoxia)],
      ['Dissolved carbon', `${short(s.dic)} mmol/kg`], ['Alkalinity', `${short(s.alk)} mmol/kg`], ['Calcium', `${short(s.ca)} mmol/kg`],
      ['Sulphate', `${short(s.so4)} mmol/kg`], ['Phosphate', `${short(s.po4)} µmol/kg`], ['Nitrate', `${short(s.no3)} µmol/kg`], ['Dissolved iron', `${short(s.fe)} µmol/kg`],
    ])),
    s.chemFlux.some((x) => x > 0) && sect('Carbon, oxygen and rock', h('p.dim', 'Slow fluxes, trillion moles a year.'),
      bars(FLUX.map(([name, title], i) => ({ name, title, value: s.chemFlux[i] })))),
    sect('Crust', facts([
      ['Plates', s.plates], ['Core heat', `×${short(s.coreHeat)}`], ['Volcanism', `×${short(s.volcanic)}`], ['Impacts so far', s.impacts],
      ['Buried organic carbon', `${short(s.corg / 1e6)} M Pg`], ['Limestone carbon', `${short(s.ccarb / 1e6)} M Pg`], ['Axial tilt', `${s.tilt.toFixed(1)}°`],
      s.permafrost > 0.5 && ['Buried ice', `${short(s.permafrost)} m`],
    ])),
    sect('Moons and tides', s.moons.length ? table(['Moon', 'Distance', 'Month', 'Tide'], s.moons.map((m) => [m.name, `${short(m.dist)} radii`, m.period > 48 ? `${short(m.period / 24)} days` : `${short(m.period)} h`, `×${short(m.tide)}`])) : h('p.dim', 'No moon. Tides from the star alone are weak.'),
      s.tidalHeat > 0.03 && h('p.dim', `Tidal kneading warms the interior by ×${short(s.tidalHeat)}.`)),
    great?.some((b) => b.value > 0) && sect('Climate zones', h('p.dim', 'Shares of the land. The Climate zones map layer shows all thirty classes.'), bars(great, (v) => pct(v, v < 0.1 ? 1 : 0))),
    biomes && sect(petals ? 'Meadows and seas' : 'Biomes and fields', bars(biomes.biomes.filter((b) => b.share > 0.002).sort((a, b) => b.share - a.share).map((b) => ({ name: b.name, value: b.share, color: b.color })), (v) => pct(v, v < 0.1 ? 1 : 0))),
    sect('Microbes and fungi', s.guilds ? h('ul.guilds', cat.guilds.map(([n, d], i) => (s.guilds >> i) & 1 ? h('li', art(`life.guild.${i}`), h('span', h('b', n), ' ', d)) : null)) : h('p.dim', 'Nothing lives here yet.')),
    petals && sect('Flowers', FLOWERS.map(([cue, title, does], i) => h('div.who.bloom', art(cue), h('div', h('b', title), h('p.dim', does), h('p', `${pct(i ? 1 - s.darkShare : s.darkShare)} of all blooms`)))), facts([['Cover on land', pct(s.flora)]])),
    !petals && sect('Plants', facts([['Most advanced', cat.floraStages[s.floraStage]], ['Cover on land', pct(s.flora)], ['Land production', `${short(s.nppLand)} Pg C/yr`], ['Sea production', `${short(s.nppSea)} Pg C/yr`]])),
    s.mirror > 0 && sect('Mirror life', facts([['Share of all microbes and plants', pct(s.mirror, 1)], ['Share of land plants', pct(s.mirrorLand, 1)]]), h('p.dim', 'Built the other way round, molecule by molecule. Nothing of one hand can live on the other.')),
    !petals && sect('Creatures', h('button.chip', { onclick: () => family() }, 'Open the tree of life'), animals.length ? h('ul.clades', animals.map((c) => h('li', { title: `${c.blurb}. ${c.from}. ${c.home}, best near ${c.topt} °C. Spreads by: ${c.dispersal.toLowerCase()}.` },
      portrait(c.i, c.best, s.polities.reduce((t, p) => (p.clade === c.i ? Math.max(t, p.tech) : t), 0)), h('b', h('i', { style: { background: c.color } }), c.name), h('span', c.share > 0 ? cat.grades[c.best] : 'extinct'), h('small', c.share > 0 ? pct(c.share, 1) : ''))))
      : h('p.dim', 'None yet. Animals need oxygen: about 0.4% for the first, 10% for the largest.')),
    (s.coal > 1e-4 || s.oil > 1e-4 || s.peat > 1e-4) && sect('Buried sunlight', facts([
      s.peat > 1e-4 && ['Peat', fuel(s.peat)],
      s.coal > 1e-4 && ['Coal', `${fuel(s.coal)}, ${ago(s.year - s.coalYear)} old`],
      s.oil > 1e-4 && ['Oil and gas', `${fuel(s.oil)}, ${ago(s.year - s.oilYear)} old`],
    ]), h('p.dim', 'Swamp forests make coal; plankton in stagnant shallow seas make oil.')),
    s.polities.length > 0 && sect('Peoples', facts([['Population', people(s.people)], ['Leading age', cat.ages[Math.min(8, Math.floor(s.tech))]], s.worked > 0.001 && ['Land they work', pct(s.worked, 1)], s.ark > 0 && ['Arks built', pct(s.ark)], s.qubits > 0 && ['Quantum computing', pct(s.qubits)], s.hoops[0][0] > 0 && ['Ring round the planet', hoop(s.hoops[0], ['closing', 'given ground', 'given cities'])], s.hoops[1][0] > 0 && ['Rings round the moons', hoop(s.hoops[1], ['closing'])], s.hoops[2][0] > 0 && ['Ring round the sun', hoop(s.hoops[2], ['closing'])], s.tech >= 3 && ['Civilization type', s.standing >= 2 ? 'II, stellar' : s.standing.toFixed(2)]]),
      h('ul.polities', [...s.polities].sort((a, b) => b.pop - a.pop).map((p) => h('li', h('button', { onclick: () => go(p.lon, p.lat) },
        portrait(p.clade, 6, p.tech), h('i', { style: { background: cat.nations[p.id % 12] } }), h('b', p.name), h('span', cat.ages[Math.min(8, Math.floor(p.tech))]), h('small', people(p.pop)),
        h('small.kin', [cat.clades[p.clade].name, p.trade > 0.05 && 'trading', p.pact > 0 && 'sworn to peace'].filter(Boolean).join(', ')),
        p.war > 0 && h('em', `${p.purge ? 'set on wiping out' : 'at war with'} the ${s.polities.find((q) => q.id === p.war - 1)?.name ?? 'others'}`), p.want > 0.35 && p.lack && h('em', `short of ${p.lack}`), p.unrest > 0.5 && h('em', 'restless')))))),
    s.demand > 0 && sect('Power', h('p.dim', `Peoples need ${short(s.demand)} units and get ${pct(s.met)} of it.`), bars(SUPPLY.map((name, i) => ({ name, value: s.supply[i] })))));
}

/** How a ring is getting on, in words. */
function hoop([done, , , ruin], stages) {
  if (ruin >= 1) return 'rubble';
  if (ruin > 0) return `failing, ${pct(ruin)} lost`;
  return done >= stages.length ? 'finished' : `being ${stages[Math.floor(done)].replace('closing', 'closed')}, ${pct(done % 1)}`;
}
const ppm = (v) => (v >= 1e4 ? `${short(v / 1e4)}%` : short(v));
const CHARTS = {
  Climate: [
    { title: 'Mean temperature', unit: '°C', series: [['Temperature', 'temp']] },
    { title: 'Rainfall', unit: 'mm a year', series: [['Rain', 'rain']], zero: true },
    { title: 'Share of the globe', unit: '%', series: [['Land', 'land * 100'], ['Ice', 'ice * 100'], ['Cloud', 'cloud * 100']], zero: true },
    { title: 'Starlight', unit: '× Earth today', series: [['Starlight', 'star']] },
  ],
  Air: [
    { title: 'Carbon dioxide', unit: 'ppm of 1 bar, log scale', series: [['CO₂', 'co2 * 1e6']], log: true, fmt: ppm },
    { title: 'Oxygen', unit: '% of 1 bar', series: [['O₂', 'o2 * 100']], zero: true },
    { title: 'Methane', unit: 'ppm of 1 bar, log scale', series: [['CH₄', 'ch4 * 1e6']], log: true, fmt: ppm },
    { title: 'Surface pressure', unit: 'bar', series: [['Pressure', 'pressure']] },
  ],
  Ocean: [
    { title: 'Acidity', unit: 'pH', series: [['pH', 'ph']] },
    { title: 'Carbonate saturation', unit: 'Ω', series: [['Ω', 'omega']], zero: true },
    { title: 'Carbon and alkalinity', unit: 'mmol/kg', series: [['Dissolved carbon', 'dic'], ['Alkalinity', 'alk']], zero: true },
    { title: 'Phosphate', unit: 'µmol/kg', series: [['PO₄', 'po4']], zero: true },
    { title: 'Nitrate', unit: 'µmol/kg', series: [['NO₃', 'no3']], zero: true },
    { title: 'Waters without oxygen', unit: '%', series: [['Anoxic', 'anoxia * 100']], zero: true },
  ],
  Life: [
    { title: 'Living cover', unit: '% of what could be', series: [['Microbes', 'micro * 100'], ['Plants', 'flora * 100'], ['Animals', 'fauna * 100'], ['Fungi', 'fungi * 100'], ['Mirror life', 'mirror * 100']], zero: true },
    { title: 'Production', unit: 'Pg carbon a year', series: [['Land', 'npp_land'], ['Sea', 'npp_sea']], zero: true },
  ],
  People: [
    { title: 'Population', unit: 'people', series: [['People', 'people * 1e6']], zero: true },
    { title: 'Power', unit: 'units', series: [['Needed', 'demand'], ['Supplied', 'demand * met']], zero: true },
    { title: 'Leading age', unit: '0 to 8', series: [['Age', 'tech']], zero: true },
    { title: 'Land they work', unit: '% of land', series: [['Worked', 'worked * 100']], zero: true },
    { title: 'Carbon burned', unit: 'ppm a year', series: [['Emissions', 'emissions']], zero: true },
  ],
  Planet: [
    { title: 'Core heat', unit: '× today', series: [['Heat', 'core_heat']], zero: true },
    { title: 'Buried carbon', unit: 'million Pg', series: [['Organic', 'corg / 1e6'], ['Limestone', 'ccarb / 1e6']], zero: true },
    { title: 'Buried fuel', unit: '% of the globe under a great field', series: [['Peat', 'peat * 100'], ['Coal', 'coal * 100'], ['Oil and gas', 'oil * 100']], zero: true },
    { title: 'Day length', unit: 'hours', series: [['Day', 'day_len']] },
    { title: 'Water', unit: 'm if spread evenly', series: [['Water', 'water']], zero: true },
  ],
};

export function history(store) {
  let group = 'Climate';
  let recent = false;
  let asTable = false;
  const body = h('div.charts');
  const tabs = h('div.chips', { role: 'group', 'aria-label': 'Chart group' });
  const range = h('button.chip', { onclick: () => { recent = !recent; draw(); } });
  const mode = h('button.chip', { onclick: () => { asTable = !asTable; draw(); } });
  let latest = 0;
  let busy = false;
  let again = false;
  let shown = ''; // what the charts on screen were drawn from
  const note = h('p.dim', { hidden: true });
  const say = (text) => { note.textContent = text; note.hidden = !text; };
  const wanted = () => {
    const defs = CHARTS[group];
    return { key: `${group} ${recent} ${asTable}`, defs, exprs: defs.flatMap((c) => c.series.map((s) => s[1])), from: recent ? Math.max(0, latest - 300) : 0 };
  };
  function show({ key, defs, exprs }, rows) {
    shown = key;
    let n = 0;
    if (asTable) {
      const names = ['Date', ...defs.flatMap((c) => c.series.map((s) => (c.series.length > 1 ? `${c.title}: ${s[0]}` : c.title) + `, ${c.unit}`))];
      const every = Math.max(1, Math.floor(rows.length / 60));
      body.replaceChildren(table(names, rows.filter((_, i) => i % every === 0 || i === rows.length - 1).map((r) => [date(r.year, r.phase), ...exprs.map((_, i) => r[`v${i}`])])));
      return;
    }
    body.replaceChildren(...defs.map((c) => lineChart({ ...c, rows, series: c.series.map(([name]) => ({ name, key: `v${n++}` })) })));
  }
  async function draw() {
    tabs.replaceChildren(...Object.keys(CHARTS).map((k) => h('button.chip', { 'aria-pressed': k === group, onclick: () => { group = k; draw(); } }, k)));
    range.textContent = recent ? 'Last 300 steps' : 'All of time';
    mode.textContent = asTable ? 'Table' : 'Charts';
    // What this visit has seen can be drawn at once; the database, which knows older visits too, replaces it when it answers.
    const w = wanted();
    if (shown !== w.key || !store.ready) show(w, store.recent(w.exprs, w));
    if (!store.ready) { say(store.note); return; }
    if (store.mode === 'opening') say('Opening the saved history…');
    // One question at a time: at speed they would otherwise pile up faster than they are answered.
    if (busy) { again = true; return; }
    busy = true;
    try {
      const rows = await store.history(w.exprs, w);
      if (wanted().key === w.key && store.ready) { show(w, rows.length > 1 ? rows : store.recent(w.exprs, w)); say(''); }
    } catch (e) {
      show(wanted(), store.recent(wanted().exprs, wanted()));
      say(`The saved history could not be read, so this is only what this visit has seen. (${e.message ?? e})`);
    } finally {
      busy = false;
      if (again) { again = false; draw(); }
    }
  }
  const examples = {
    'Warmest and coldest': "SELECT any_value(name) AS world, round(min(temp), 1) AS coldest, round(max(temp), 1) AS warmest\nFROM telemetry JOIN worlds ON id = world GROUP BY world",
    'Great extinctions': 'SELECT tick, round(year / 1e6) AS myr, round(fauna, 3) AS animals,\n  round(fauna - lag(fauna, 5) OVER (PARTITION BY world ORDER BY tick), 3) AS change\nFROM telemetry ORDER BY change LIMIT 10',
    'Loudest events': 'SELECT year, text FROM events WHERE level = 3 ORDER BY year DESC LIMIT 20',
  };
  const box = h('textarea', { rows: 4, spellcheck: false, value: examples['Warmest and coldest'], 'aria-label': 'SQL' });
  const out = h('div');
  const ask = async () => {
    out.replaceChildren(h('p.dim', store.mode === 'opening' ? 'Opening the database first. This can take a few seconds…' : 'Asking…'));
    try {
      const r = await store.sql(box.value);
      out.replaceChildren(r.names.length ? table(r.names, r.rows) : h('p.dim', 'Done.'), r.total > 500 ? h('p.dim', `First 500 of ${short(r.total)} rows.`) : '');
    } catch (e) {
      out.replaceChildren(h('p.empty', String(e.message ?? e)));
    }
  };
  const root = h('div', tabs, h('div.chips', range, mode), note, body,
    h('details.sql', h('summary', 'Ask the history in SQL'),
      h('p.dim', 'Tables: worlds, telemetry, events, levers, checkpoints. Telemetry columns: ', h('code', SERIES.map((x) => x[0]).join(', '))),
      h('div.chips', Object.entries(examples).map(([k, q]) => h('button.chip', { onclick: () => { box.value = q; ask(); } }, k))), box, h('button', { onclick: ask }, 'Run'), out));
  return { root, draw, tick: (t) => { latest = t; } };
}

const KINDS = ['Ground', 'Life', 'Peoples', 'You'];
export function log(store, go) {
  let level = 1;
  let kind = null;
  const list = h('ol.log');
  const chips = h('div.chips');
  async function draw() {
    chips.replaceChildren(
      h('button.chip', { 'aria-pressed': level > 1, onclick: () => { level = level > 1 ? 1 : 2; draw(); } }, 'Only the notable'),
      ...KINDS.map((k, i) => h('button.chip', { 'aria-pressed': kind === i, onclick: () => { kind = kind === i ? null : i; draw(); } }, k)));
    if (!list.children.length) list.replaceChildren(h('li.empty', store.mode === 'opening' ? 'Opening the saved log…' : 'Reading the log…'));
    let rows;
    try {
      if (!store.ready) throw new Error(store.note);
      rows = await store.log({ level, kind });
    } catch (e) {
      list.replaceChildren(h('li.empty', `The log could not be read. (${e.message ?? e})`));
      return;
    }
    list.replaceChildren(...(rows.length ? rows.map((e) => h('li', { className: `lv${e.level} k${e.kind}` }, h('time', date(e.year, e.phase)),
      art(e.cue) ?? h('i'), Number.isFinite(e.lon) ? h('button', { onclick: () => go(e.lon, e.lat) }, e.text) : h('span', e.text))) : [h('li.empty', 'Nothing yet.')]));
  }
  return { root: h('div', chips, list), draw };
}
