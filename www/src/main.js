import './style.css';
import init, { View, earth_tree, projections } from '../pkg/tellurion_web.js';
import { art, creature, onEarth, pictures, portrait } from './art.js';
import { Atlas, townPlan } from './atlas.js';
import { zoneYear } from './charts.js';
import { Sound } from './audio/sound.js';
import { h, fill, icon, short, pct, people, date, step, clock } from './dom.js';
import { Store } from './store.js';
import { Pins } from './pins.js';
import { Wild } from './wild.js';
import { FALL, Sky } from './space.js';
import { SunView } from './sunview.js';
import { TROUBLES, trouble } from './trouble.js';
import { COMPANY, Voices } from './voices.js';
import { levers, reports, history, log } from './panels.js';
import { guide, road } from './guides.js';
import { Notices } from './notices.js';
import { earth, inside } from './tree/data.js';
import { TreeView } from './tree/view.js';
import { FLOWERS } from './panels.js';

const $ = (id) => document.getElementById(id);
const canvas = $('planet');
const marks = $('marks');
const store = new Store();
const FLOWS = [['No flow lines', 0], ['Winds', 0.045], ['Ocean currents', 0.13], ['Plate motion', 0.05]];
const CARES = [['Calm', 'Nothing goes wrong by itself'], ['Steward', 'The planet needs you now and then'], ['Stern', 'Troubles come often and hit hard']];
const SPEEDS = [['Slow', 1], ['Steady', 3], ['Fast', 10], ['Flat out', Infinity]];
const TOOL_GROUPS = [['look', 'Look'], ['ground', 'Ground'], ['sky', 'Sky'], ['life', 'Life'], ['people', 'Peoples'], ['works', 'Works']];
const AUTOSAVE_MS = 120e3;
const SOME = ['koppen', 'biome']; // maps with so many kinds that the legend lists only those there are

const saved = JSON.parse(localStorage.getItem('tellurion') ?? '{}');
// Day and night became the usual way to see a planet once there were cities to light it.
if ((saved.version ?? 1) < 2) delete saved.night;
const prefs = Object.assign({ care: 1, company: 0, projection: 2, flow: 1, graticule: true, clouds: true, night: true, turning: false, towns: true, wild: true, pinLife: true, pinFolk: true, sound: true, music: 0.7, events: 0.8, place: 0.7, touches: 0.5, labels: true, detail: matchMedia('(pointer: coarse)').matches ? 1024 : 2048, grid: 256, gpu: 'auto', room: 250 }, saved, { version: 2 });
const keep = () => localStorage.setItem('tellurion', JSON.stringify(prefs));

let cat = null;
let view = null;
let stats = null;
let voices = null; // Wick and Cinder
let place = null; // { lon, lat, data }
let tool = 0;
let group = null;
let clade = 1;
let radius = 0.07;
let layer = 0;
let speed = 1;
let playing = false;
const atlas = new Atlas();
const wild = new Wild();
const sky = new Sky();
let tree = null; // the tree of life
let sun = null; // the view of the ring round the sun, once there is one
const pins = new Pins($('pins'), (lon, lat) => { go(lon, lat); choose(0); look(lon, lat); }, (e) => wheel(e));
let hush = 0; // when the arks have gone and time may run again
let grabbed = null; // first end of a relocation
let shown = null; // planet message for what is on screen
let pending = null; // what to do once the next planet arrives
let first = false;
let surveyed = false;
let track = [];
let pings = [];
let pointer = null;
let ratio = 1;
let panel = null;
let lastSave = { at: 0, tick: 0 };
let asks = 0;
const replies = new Map();
const ui = {};
const sound = new Sound(() => stats ?? {});
const VOLUMES = [['music', 'Music'], ['events', 'Landmarks and tools'], ['place', 'Weather and animals'], ['touches', 'Buttons']];
for (const [k] of VOLUMES) sound.level(k, prefs[k]);
sound.on = prefs.sound;

const worker = new Worker(new URL('./sim.worker.js', import.meta.url), { type: 'module' });
const send = (m, move) => worker.postMessage(m, move ?? []);
const ask = (m) => new Promise((done) => { m.id = ++asks; replies.set(m.id, done); send(m); });

// ---------- messages from the simulation ----------
const on = {
  catalogue(m) { cat = m.data; ui.catalogue?.(); },
  planet(m) {
    shown = m;
    first = true;
    names(cat.presets[m.preset].key === 'earth');
    tree?.forget();
    surveyed = m.surveyed;
    view.set_planet(m.width, m.height, prefs.detail, m.seed, m.preset === 6);
    track = [];
    pings = [];
    place = null;
    grabbed = null;
    atlas.clear();
    wild.clear();
    sky.clear();
    hush = 0;
    pins.clear();
    ui.biomes = null;
    $('place').hidden = true;
  },
  async frame(m) {
    try {
      view.upload(m.ground, m.skin, m.env);
      if (sun) sun.env = m.env;
      for (const x of m.moves) view.apply_move(x.rot, x.map);
      if (m.overlay && m.layer === layer) view.upload_overlay(m.overlay, !!cat.layers[layer].classes, 0.85);
      if (m.flow && m.flowKind === prefs.flow) view.set_flow(m.flow, FLOWS[m.flowKind][1]);
    } finally {
      send({ t: 'ack' });
    }
    const rings = stats?.hoops;
    stats = m.stats;
    if (m.towns) atlas.set(m.towns);
    if (m.wild) wild.set(m.wild);
    if (m.pins) pins.life(cat, m.pins, known);
    pins.folk(cat, stats.polities);
    clock.era = stats.era;
    if (first) {
      first = false;
      sound.preview = null;
      const p = pending ?? {};
      pending = null;
      store.startWorld(stats, p.from);
      buildPanels();
      if (p.from) store.history(['temp']).then((rows) => { track = rows.map((r) => ({ tick: r.tick, year: r.year, phase: r.phase, temp: r.v0 })).concat(track); }).catch(() => {});
      lastSave = { at: performance.now(), tick: stats.tick };
      if (cat.presets[stats.preset].real && surveyed) topography(cat.presets[stats.preset].key, !p.from, shown);
    }
    store.record(stats);
    const prev = track.at(-1);
    if (!prev || stats.tick > prev.tick) track.push({ tick: stats.tick, year: stats.year, phase: stats.phase, temp: stats.temp });
    if (track.length > 4000) track = track.filter((_, i) => i % 2 === 0 || i === track.length - 1);
    for (const e of m.events) {
      store.event(e, stats.phase);
      const where = Number.isFinite(e.lon) ? [e.lon, e.lat] : null;
      const far = e.cue.startsWith('civ.sun-') ? () => sun.show(true) : null;
      if (e.level >= 3 || far) toast(e.text, 'big', 9000, face(e), where, far);
      else if (e.level === 2) toast(e.text, '', 6000, face(e), where);
      if (TROUBLES.includes(e.cue) && speed > 1) { speed = 1; ui.drawSpeed(); setPlaying(playing); }
      if (e.cue === 'civ.departure') departure();
      if (e.cue === 'civ.ring-fall') ringfall(rings?.[0]);
      if (e.cue === 'civ.sun-ring') { still(26000); setTimeout(() => sun.show(true, true), 2500); }
      if (Number.isFinite(e.lon) && e.level >= 2) pings.push({ lon: e.lon, lat: e.lat, at: performance.now(), hue: ['#ff9b5e', '#8fd694', '#ffd76e', '#cfe6ff'][e.kind] });
    }
    voices?.heard(m.events);
    sound.events(m.events, (e) => side(e.lon, e.lat));
    ui.tickMs = m.tickMs;
    ui.gpu = m.gpu;
    ui.dirty = true;
    if (playing && performance.now() - lastSave.at > AUTOSAVE_MS && stats.tick > lastSave.tick) save('auto');
  },
  place(m) { replies.get(m.id)?.(m.data); replies.delete(m.id); },
  saved(m) { replies.get(m.id)?.(m); replies.delete(m.id); },
  biomes(m) { ui.biomes = m.data; if (SOME.includes(cat.layers[layer].key)) legend(); if (panel === 'report') drawPanel(true); },
  applied(m) { sound.tool(cat.tools[m.tool].key, { pan: side(m.lon, m.lat), clade, part: 'down' }); pings.push({ lon: m.lon, lat: m.lat, at: performance.now(), hue: '#ffe9b0' }); if (place) look(place.lon, place.lat); },
  face(m) { sun.painted(m.data, m.width); },
  acted(m) { voices.acted(m); },
  balked(m) { voices.balked(m); },
  levered(m) { store.lever(stats.tick, cat.levers[m.i].key, m.v); },
  refused(m) { sound.touch('refused'); toast(m.text, 'bad'); },
  toast(m) { toast(m.text); },
  failed(m) { toast(`That save could not be opened: ${m.text}`, 'bad'); pending = null; },
  crash(m) { setPlaying(false); toast(`Something went wrong in the simulation: ${m.text}`, 'bad', 15000); },
};
worker.onmessage = (e) => on[e.data.t]?.(e.data);
worker.onerror = (e) => on.crash({ text: e.message });

/** Earth has real animals, and every other world its own. The simulation tells them apart by number alone. */
function names(real) {
  onEarth(real);
  cat.wild ??= cat.clades.map((c) => [c.name, c.blurb, c.from]);
  cat.clades.forEach((c, i) => { [c.name, c.blurb, c.from] = real ? c.real : cat.wild[i]; });
  const map = cat.layers.find((l) => l.key === 'clade');
  map?.classes?.forEach((c, i) => { c[0] = cat.clades[i]?.name ?? c[0]; });
}
/** What the real tree says of a kind, beside what the simulation does. */
const known = (k) => { if (k && k.node >= 0 && cat.presets[stats.preset].key === 'earth') { const n = earth(earth_tree())[k.node]; k.look = n.look; k.note = n.note; k.also = n.also; } return k; };

async function topography(key, fresh, forPlanet) {
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}planets/${key}.topo`);
    if (!r.ok) throw new Error(r.status);
    const raw = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    if (forPlanet === shown) view.set_topography(raw, fresh);
  } catch (e) {
    toast('The surveyed relief did not load, so fine detail is invented.', '');
    console.warn(e);
  }
}

// ---------- toasts ----------
/** Thinking has a face: that of whoever has begun to think. */
const face = (e) => (e.cue === 'life.dawn' && e.clade ? `clade.${e.clade}.clever` : e.cue);
/** The arks take a while to go, and the next step after them is an age long. Time waits. */
function departure() {
  sky.leave(performance.now());
  view.fly_to(view.center()[0], 12, 0.85);
  still(20000);
}
/** Hold time for so long, so that something can be watched. */
function still(ms) {
  hush = performance.now() + ms;
  send({ t: 'rate', rate: 0 });
}
function ringfall(was) {
  if (!was) return;
  const [done, clade, nation] = was;
  sun.show(false);
  sky.fall(performance.now(), { done, clade, nation });
  view.fly_to(view.center()[0], 14, 0.8);
  still(FALL + 1500);
}
/** Arks or a ring: the choice of what to build at the last age. */
function wishes(label) {
  const s = select(cat.builds.map((b, i) => [i, i ? b : 'Let them choose']), stats?.wish ?? 0, (v) => { send({ t: 'wish', i: +v }); s.blur(); });
  s.setAttribute('aria-label', label);
  s.title = label;
  s.classList.add('wish');
  return s;
}
const notices = new Notices($('notices'), $('trial'), $('toasts'), !!prefs.small, (on) => { prefs.small = on; keep(); });
function toast(text, cls = '', ms = undefined, cue = null, where = null, act = null) {
  notices.add(text, { cls, ms, cue, where, act: act ?? (where && (() => { go(...where); choose(0); look(...where); })) });
}

// ---------- starting, saving, loading ----------
function setPlaying(v) {
  if (playing !== v) sound.touch(v ? 'play' : 'pause');
  playing = v;
  send({ t: 'rate', rate: v && !hush ? SPEEDS[speed][1] : 0 });
  ui.play?.replaceChildren(icon(v ? 'pause' : 'play'));
  ui.play?.setAttribute('aria-label', v ? 'Pause' : 'Play');
}
const wantsGpu = (width) => prefs.gpu === 'on' || (prefs.gpu === 'auto' && width >= 512);
function setLayer(i) {
  layer = i;
  if (!i) view.upload_overlay(new Uint8Array(), false, 0);
  send({ t: 'layer', i });
  if (SOME.includes(cat.layers[i].key) && stats) send({ t: 'biomes' });
  legend();
}
async function begin(preset, seed, width) {
  if (stats && stats.tick > lastSave.tick) await save('auto');
  sound.preview = preset;
  $('dialog').close();
  pending = {};
  send({ t: 'new', preset, seed, width, gpu: wantsGpu(width), care: prefs.care, company: prefs.company });
  send({ t: 'flow', kind: prefs.flow });
  setLayer(preset === 6 || cat.layers[layer].key === 'pale' ? 0 : layer);
  view.fly_to(preset === 2 ? -100 : 10, 18, 1);
  setPlaying(true);
}
async function save(kind, label = '') {
  lastSave = { at: performance.now(), tick: stats?.tick ?? 0 };
  const m = await ask({ t: 'save' });
  if (kind === 'file') {
    download(m.bytes, `${m.stats.name.replace(/[^\w-]+/g, '-')}-${m.stats.tick}.tellurion`);
    return;
  }
  try {
    await store.checkpoint(kind, label, m.bytes, m.stats);
    if (kind === 'manual') { sound.touch('saved'); toast('Saved.'); }
  } catch (e) {
    if (kind === 'manual') toast(`The save failed: ${e.message ?? e}`, 'bad');
    console.warn(e);
  }
}
async function open(bytes, from) {
  if (stats && stats.tick > lastSave.tick) await save('auto');
  pending = { from };
  setPlaying(false);
  send({ t: 'load', bytes, gpu: prefs.gpu === 'on' }, [bytes.buffer]);
  send({ t: 'flow', kind: prefs.flow });
  $('dialog').close();
}
function download(bytes, name) {
  const a = h('a', { href: URL.createObjectURL(new Blob([bytes])), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function pickFile() {
  const f = h('input', { type: 'file', accept: '.tellurion' });
  f.onchange = async () => f.files[0] && open(new Uint8Array(await f.files[0].arrayBuffer()), null);
  f.click();
}

// ---------- dialogs ----------
function dialog(...kids) {
  const d = $('dialog');
  fill(d, ...kids);
  if (!d.open) { d.showModal(); sound.touch('open'); }
  d.scrollTop = 0;
}
$('dialog').addEventListener('cancel', (e) => { if (!stats) e.preventDefault(); });
$('dialog').addEventListener('close', () => { sound.touch('close'); if (stats && !pending) sound.preview = null; });
const closer = () => (stats ? h('button.icon', { 'aria-label': 'Close', onclick: () => $('dialog').close() }, icon('close')) : null);

async function newWorld() {
  let pick = 0;
  const seed = h('input', { type: 'number', min: 1, max: 999999, value: 1 + Math.floor(Math.random() * 99999) });
  const grid = select([[256, '256 × 128 (quick)'], [512, '512 × 256'], [1024, '1024 × 512 (heavy)']], prefs.grid, (v) => { prefs.grid = +v; keep(); });
  const detail = select([1024, 2048, 4096].filter((d) => d <= view.max_detail()).map((d) => [d, `${d} × ${d / 2}`]), prefs.detail, (v) => { prefs.detail = +v; keep(); });
  const care = select(CARES.map(([n, says], i) => [i, `${n}: ${says[0].toLowerCase()}${says.slice(1)}`]), prefs.care, (v) => { prefs.care = +v; keep(); });
  const company = select(COMPANY.map(([n, says], i) => [i, `${n}: ${says}`]), prefs.company, (v) => { prefs.company = +v; keep(); });
  const cards = cat.presets.map((p, i) => h('button.card', { 'aria-pressed': i === pick, onclick: () => { pick = i; sound.preview = i; cards.forEach((c, k) => c.setAttribute('aria-pressed', k === i)); }, ondblclick: () => go() },
    h('img', { src: `${import.meta.env.BASE_URL}worlds/${p.key}.webp`, alt: '' }), h('h3', p.name), h('small', p.tag), h('p', p.blurb), h('p.aim', p.goal)));
  const go = () => begin(pick, Math.max(1, +seed.value || 1), prefs.grid);
  const recent = h('section', { hidden: true });
  dialog(h('header', h('div', h('h2.brand', 'Tellurion'), h('p.dim', 'A planet to raise, from magma to machines.')), closer()),
    recent,
    h('section', h('h3', { style: { 'margin-bottom': '9px' } }, 'Choose a world'), h('div.worlds', cards),
      h('div.options', h('label.field', h('small', 'Seed'), seed), h('label.field', h('small', 'Simulation grid'), grid), h('label.field', h('small', 'Troubles'), care), h('label.field', h('small', 'Company'), company), h('label.field', h('small', 'Surface detail'), detail), h('button.primary', { onclick: go }, 'Begin'))));
  if (stats) return;
  await opened;
  const s = await store.saves().catch(() => []);
  if (!s.length) return;
  const latest = s[0];
  recent.hidden = false;
  recent.append(h('div.row', h('button.primary', { onclick: () => load(latest) }, `Continue ${JSON.parse(latest.summary).name}`),
    h('span.dim', `${date(latest.year, JSON.parse(latest.summary).phase, JSON.parse(latest.summary).era)}, saved ${ago(latest.created)}`), h('button', { onclick: saves }, 'All saves')));
}
const ago = (ms) => {
  const s = (Date.now() - ms) / 1000;
  return s < 90 ? 'just now' : s < 5400 ? `${Math.round(s / 60)} minutes ago` : s < 129600 ? `${Math.round(s / 3600)} hours ago` : `${Math.round(s / 86400)} days ago`;
};
async function load(row) {
  try {
    const r = await store.restore(row.id);
    await open(r.bytes, { world: r.world, tick: r.tick });
  } catch (e) {
    toast(`That save could not be opened: ${e.message ?? e}`, 'bad');
  }
}
const MODES = { lake: 'Saves and history live in a DuckLake inside this browser.', file: '', memory: '', none: '', opening: 'Opening the save lake…' };
async function saves() {
  await opened;
  const list = h('ul.saves');
  const snaps = h('ul');
  const used = h('small');
  const measure = () => store.usage().then((b) => { used.textContent = `${short(b / 1e6, 2)} MB in use`; }, () => {});
  const room = select([[100, '100 MB'], [250, '250 MB'], [500, '500 MB'], [1000, '1 GB']], prefs.room, async (v) => { prefs.room = +v; keep(); await store.setLimit(prefs.room * 1e6).catch((e) => console.warn(e)); draw(); });
  const label = h('input', { type: 'text', placeholder: 'Name this moment', maxLength: 60 });
  const draw = async () => {
    const rows = await store.saves().catch(() => []);
    list.replaceChildren(...(rows.length ? rows.map((r) => {
      const s = JSON.parse(r.summary);
      return h('li', h('div', h('b', r.label || `${s.name}, ${date(r.year, s.phase, s.era)}`), h('br'),
        h('small', [r.label && `${s.name}, ${date(r.year, s.phase, s.era)}`, `${s.temp.toFixed(1)} °C`, s.people > 0 && `${people(s.people)} people`, r.kind === 'auto' && 'autosave', r.parent && `branched at tick ${short(r.fork_tick)}`, ago(r.created), `${short(r.bytes / 1e6, 2)} MB`].filter(Boolean).join(' · '))),
      h('button', { onclick: () => load(r) }, 'Open'), h('button.icon', { 'aria-label': 'Delete this save', onclick: async () => { await store.remove(r.id); draw(); } }, icon('close')));
    }) : [h('li.empty', 'No saves yet.')]));
    const sn = await store.snapshots().catch(() => []);
    snaps.replaceChildren(...sn.map((x) => h('li', h('small', `#${x.snapshot_id} · ${ago(x.at)} · `), x.commit_message ?? '')));
    snaps.parentElement.hidden = !sn.length;
    measure();
  };
  dialog(h('header', h('div', h('h2', 'Saves'), h('p.dim', MODES[store.mode] || store.note)), closer()),
    stats && h('div.row', label, h('button.primary', { onclick: async () => { await save('manual', label.value.trim()); label.value = ''; draw(); } }, 'Save now')),
    h('section', list),
    h('p.dim', { style: { margin: '10px 0' } }, 'Autosaves last until you close the browser. Saves you make here are kept for a week. To keep a planet for longer, export it.'),
    h('div.row', h('label.field', h('small', 'Most space to use'), room), used),
    h('p.dim', { style: { margin: '10px 0' } }, 'Opening a save starts a new branch. The history of the old one stays as it was.'),
    h('section.row', stats && h('button', { onclick: () => save('file') }, 'Export this planet'), h('button', { onclick: pickFile }, 'Import a planet'),
      h('button', { onclick: async () => { try { download(await store.export(), 'tellurion-history.duckdb'); } catch (e) { toast(`Export failed: ${e.message ?? e}`, 'bad'); } } }, 'Export history (DuckDB)')),
    h('details', h('summary', 'Latest DuckLake snapshots'), snaps));
  draw();
}
/** What this world asks for, one step after another, and how to go about it. */
function showRoad() {
  if (!stats) return;
  const p = cat.presets[stats.preset];
  const book = guide(p.name);
  const c = stats.clue;
  dialog(h('header', h('div', h('h2', `The road for ${stats.name}`), h('p.dim', stats.won ? `The goal of this world has been reached: ${p.goal}.` : `The goal of this world: ${p.goal}.`)), closer()),
    c && h('section.next', h('h3', 'What to do now'), h('p', c.say)),
    h('section', road(p.road, stats.aim, stats.done, stats.over)),
    book && h('details', { open: !!c, className: 'book' }, h('summary', `How to terraform ${p.name}`), book));
}
function help() {
  const keys = [['Drag', 'Turn the planet'], ['Scroll, pinch, + −', 'Zoom'], ['Click a pin or a message', 'Fly to where it is'], ['Right-drag', 'Tilt and turn'], ['Shift-drag', 'Turn while a brush is chosen'], ['Space', 'Pause or play'], ['1 to 4', 'Speed'], ['.', 'One step'], ['Esc', 'Put the tool down'], ['P', 'Next projection'], ['S', 'Saves'], ['M', 'Sound on or off']];
  dialog(h('header', h('h2', 'How this works'), closer()),
    h('p', 'You spend Flux, the energy a planet can spare. It refills as the world warms, lives and learns. Tools on the left spend it. Levers on the right move the planet itself, for a price; how peoples share out their work is free. The climate, oceans, rocks and living things all answer to each other, so expect side effects.'),
    h('p', 'A living planet does not look after itself. When something goes wrong a card at the top says what, how long there is, and which tools would help. Leave it, and life or civilization is set back.'),
    stats && h('div.row', h('button', { onclick: showRoad }, 'See the road for this world')),
    stats && h('label.field', h('small', 'Troubles on this planet'), select(CARES.map(([n, says], i) => [i, `${n}: ${says[0].toLowerCase()}${says.slice(1)}`]), stats.trials.care, (v) => send({ t: 'care', care: +v }))),
    h('section', h('h3', 'Controls'), h('div.keys', { style: { 'margin-top': '8px' } }, keys.flatMap(([k, d]) => [h('kbd', k), h('span', d)]))),
    h('section', h('h3', 'Sound'), h('div.volumes', VOLUMES.map(([k, name]) => h('label.field', h('small', name), h('input', { type: 'range', min: 0, max: 1, step: 0.01, value: prefs[k],
      oninput: (e) => { prefs[k] = +e.target.value; keep(); sound.level(k, prefs[k]); if (!prefs.sound) hear(true); } })))),
      h('small', 'The music follows the world and the age of its peoples. Zoom in to hear the weather and the animals.')),
    h('section', h('h3', 'Display'), h('div.row', { style: { 'margin-top': '8px' } },
      h('label.field', h('small', 'Climate on the graphics card'), select([['auto', 'For large grids'], ['on', 'Always'], ['off', 'Never']], prefs.gpu, (v) => { prefs.gpu = v; keep(); if (shown) send({ t: 'gpu', on: wantsGpu(shown.width) }); })),
      h('small', `Drawing with ${view.adapter() || 'WebGPU'}. ${ui.tickMs ? `A step takes ${short(ui.tickMs, 2)} ms, climate on the ${ui.gpu ? 'graphics card' : 'processor'}.` : ''}`))));
}
function hear(on) {
  prefs.sound = on;
  keep();
  sound.on = on;
  ui.sound.replaceChildren(icon(on ? 'sound' : 'mute'));
  ui.sound.setAttribute('aria-label', on ? 'Mute' : 'Turn sound on');
  ui.sound.title = `${on ? 'Mute' : 'Turn sound on'} (M)`;
}
function select(options, value, change) {
  const s = h('select', options.map(([v, l]) => h('option', { value: v }, l)));
  s.value = value;
  s.onchange = () => change(s.value);
  return s;
}

// ---------- frame of the interface ----------
function build() {
  ui.name = h('input', { 'aria-label': 'Planet name', maxLength: 40, spellcheck: false, onchange: () => { send({ t: 'name', name: ui.name.value }); ui.name.blur(); } });
  ui.date = h('span.date');
  ui.phase = h('small');
  ui.play = h('button.icon', { onclick: () => setPlaying(!playing) });
  ui.speed = SPEEDS.map(([n], i) => h('button', { onclick: () => { speed = i; setPlaying(true); drawSpeed(); } }, n));
  const drawSpeed = () => ui.speed.forEach((b, i) => b.setAttribute('aria-pressed', i === speed));
  ui.drawSpeed = drawSpeed;
  ui.sound = h('button.icon', { onclick: () => hear(!prefs.sound) });
  hear(prefs.sound);
  ui.flux = h('b');
  ui.income = h('small');
  ui.goal = h('small');
  ui.goalStep = h('small.dim');
  ui.goalBar = h('div');
  ui.aim = h('button.aim', { onclick: showRoad }, h('span', ui.goal, ui.goalStep), h('div.meter', ui.goalBar));
  sun = new SunView(cat, () => stats, () => ui.dirty = true, () => send({ t: 'face' }));
  ui.sun = h('button.chip.sunward', { hidden: true, onclick: () => sun.show(true) }, 'Ring round the sun');
  ui.wish = wishes('What peoples of the last age should build');
  $('top').append(
    h('div.pod.world', ui.name, h('div', ui.date, ui.phase)),
    h('div.pod.clock', ui.play, h('button.icon', { 'aria-label': 'One step', onclick: () => { setPlaying(false); send({ t: 'step', n: 1 }); } }, icon('step')), ui.speed),
    h('div.pod', h('div.flux', { title: 'Energy for tools' }, h('small', 'Flux'), h('span', ui.flux, ' ', ui.income))),
    h('div.pod.goal', ui.aim, ui.wish),
    h('div.pod', h('button.icon', { 'aria-label': 'New world', title: 'New world', onclick: newWorld }, icon('planet')), h('button.icon', { 'aria-label': 'Saves', title: 'Saves', onclick: saves }, icon('save')), ui.sound, h('button.icon', { 'aria-label': 'Help and settings', title: 'Help and settings', onclick: help }, icon('help'))));
  drawSpeed();
  setPlaying(false);

  ui.rail = TOOL_GROUPS.map(([g, name]) => h('button', { onclick: () => (g === 'look' ? choose(0) : flyout(group === g ? null : g)) }, icon(g), name));
  $('rail').append(...ui.rail);

  const panels = [['levers', 'Levers'], ['report', 'Report'], ['history', 'History'], ['log', 'Log'], ['voices', 'Voices']];
  ui.tabs = panels.map(([k, n]) => h('button', { onclick: () => { panel = panel === k ? null : k; sound.touch(panel ? 'open' : 'close'); if (panel && innerWidth < 760) flyout(null); drawPanel(); } }, icon(k), n));
  ui.panelKeys = panels.map((p) => p[0]);
  $('tabs').append(...ui.tabs, h('button', { 'aria-haspopup': 'dialog', title: 'Tree of life', onclick: () => { sound.touch('open'); tree.show(); } }, icon('tree'), 'Tree'));
  tree = new TreeView(cat, () => stats, () => ask({ t: 'kinds' }), earth_tree, (lon, lat) => { go(lon, lat); choose(0); look(lon, lat); });

  const groups = [...new Set(cat.layers.map((l) => l.group))];
  ui.layer = h('select', { 'aria-label': 'Map layer', onchange: () => setLayer(+ui.layer.value) },
    groups.map((g) => h('optgroup', { label: g }, cat.layers.map((l, i) => (l.group === g ? h('option', { value: i }, l.label) : null)))));
  ui.legend = h('div', { style: { display: 'grid', gap: '6px' } });
  const toggle = (key, name) => h('button.chip', { 'aria-pressed': prefs[key], onclick: (e) => { prefs[key] = !prefs[key]; e.currentTarget.setAttribute('aria-pressed', prefs[key]); keep(); options(); } }, name);
  ui.projection = select(projections().map((n, i) => [i, n]), prefs.projection, (v) => { prefs.projection = +v; keep(); view.set_projection(+v); });
  ui.projection.setAttribute('aria-label', 'Projection');
  const flow = select(FLOWS.map(([n], i) => [i, n]), prefs.flow, (v) => { prefs.flow = +v; keep(); view.set_flow(new Float32Array(), 0); send({ t: 'flow', kind: +v }); });
  flow.setAttribute('aria-label', 'Flow lines');
  $('view').append(
    h('div.pod.legend-pod', ui.layer, ui.legend),
    h('div.pod', { style: { 'flex-wrap': 'wrap' } }, ui.projection, flow, toggle('graticule', 'Meridians'), toggle('clouds', 'Clouds'), toggle('night', 'Night'), toggle('turning', 'Turning'), toggle('wild', 'Rivers and fires'), toggle('towns', 'Towns'), toggle('labels', 'Names'), toggle('pinLife', 'Species pins'), toggle('pinFolk', 'People pins'), ui.sun),
    h('div.pod', h('button.icon', { 'aria-label': 'Zoom out', onclick: () => zoom(1 / 1.5) }, icon('minus')), h('button.icon', { 'aria-label': 'Zoom in', onclick: () => zoom(1.5) }, icon('plus')), h('button.icon', { 'aria-label': 'Tilt', title: 'Tilt', onclick: () => view.tilt(view.tilt_now() > 0.9 ? -2 : 0.35) }, icon('tilt'))));
  ui.stripes = h('canvas');
  ui.span = h('div');
  $('ribbon').append(ui.stripes, ui.span);
  ui.stripes.onpointermove = (e) => {
    const r = track[Math.floor(e.offsetX / ui.stripes.clientWidth * track.length)];
    ui.stripes.title = r ? `${date(r.year, r.phase)}: ${r.temp.toFixed(1)} °C` : '';
  };
  ui.trouble = trouble($('trial'), cat, {
    open: () => notices.fold(false),
    use: (i) => { const t = cat.tools[i]; if (t.global) send({ t: 'apply', tool: i, lon: 0, lat: 0, radius, arg: 0 }); else { choose(i); toast(`${t.label} is in hand. Click the planet to use it.`); } },
    go: (lon, lat) => go(lon, lat),
  });
  legend();
  options();
  choose(0);
}
function options() {
  view.set_options(prefs.graticule, prefs.clouds, prefs.night, prefs.turning);
}
function legend() {
  const l = cat.layers[layer];
  ui.layer.value = layer;
  ui.legend.replaceChildren(h('small', l.help));
  if (l.stops) {
    ui.legend.append(h('div.ramp', { style: { background: `linear-gradient(90deg, ${l.stops.join(',')})` } }),
      h('div.scale', h('span', short(l.lo)), h('span', `${l.unit}${l.log ? ', log scale' : ''}`), h('span', short(l.hi))));
  } else if (l.classes?.length) ui.legend.append(h('div.classes', l.classes.filter((_, i) => !SOME.includes(l.key) || !ui.biomes || (l.key === 'koppen' ? ui.biomes.zones[i] : ui.biomes.biomes[i].share) > 0.001).map(([n, c]) => h('span', h('i', { style: { background: c } }), n))));
}

// ---------- tools ----------
function choose(i) {
  tool = i;
  grabbed = null;
  const t = cat.tools[i];
  canvas.classList.toggle('aim', i !== 0);
  if (!t.brush) view.set_brush(0, 0, 0);
  flyout(i === 0 ? null : group);
}
/** Every kind of creature with its picture, to choose which one to seed. Stays right under the tool it belongs to. */
function kinds() {
  const about = h('small');
  const pick = (i) => {
    clade = i;
    const c = cat.clades[i];
    about.replaceChildren(h('b', c.name), `. ${c.blurb}. ${c.from}. ${c.home}, best near ${c.topt} °C, needs ${pct(c.o2, 1)} oxygen.`);
    for (const b of box.querySelectorAll('button')) b.setAttribute('aria-pressed', +b.dataset.i === i);
    box.previousElementSibling?.querySelector('.art')?.replaceWith(art(tool && cat.tools[tool].key === 'seed' ? `clade.${i}` : 'tool.settle'));
  };
  const box = h('div.kinds', h('span', 'Which kind? Choose one, then click the planet.'), about,
    ['Sea', "Water's edge", 'Land'].map((home) => [h('small', home), h('div', cat.clades.map((c, i) => (i && c.home === home
      ? h('button', { title: `${c.name}. ${c.blurb}`, 'aria-label': c.name, onclick: () => pick(i) }, art(`clade.${i}`), h('span', c.name)) : null)))]));
  box.querySelectorAll('button').forEach((b) => { b.dataset.i = cat.clades.findIndex((c) => c.name === b.getAttribute('aria-label')); });
  pick(clade);
  return box;
}
function flyout(g) {
  group = g;
  const box = $('flyout');
  box.hidden = !g;
  ui.rail.forEach((b, k) => {
    b.setAttribute('aria-expanded', TOOL_GROUPS[k][0] === g);
    b.setAttribute('aria-pressed', !g && TOOL_GROUPS[k][0] === (tool ? cat.tools[tool].group : 'look'));
  });
  if (!g) return;
  $('place').hidden = true;
  const list = cat.tools.map((t, i) => {
    if (t.group !== g) return null;
    const b = h('button.tool', { 'aria-pressed': i === tool, title: t.help, onclick: () => {
      if (t.global) { send({ t: 'apply', tool: i, lon: 0, lat: 0, radius, arg: 0 }); return; }
      choose(tool === i ? 0 : i);
      flyout(g);
    } }, art(t.key === 'seed' ? `clade.${clade}` : `tool.${t.key}`), h('b', t.label), h('span.cost', short(t.cost)), h('small', t.help));
    b.dataset.cost = t.cost;
    return b;
  });
  const sel = cat.tools[tool];
  const kids = [...list];
  if (sel.group === g && sel.brush) {
    const out = h('span', `${Math.round(radius * 6371)} km`);
    kids.push(h('label.field', h('span', 'Brush radius ', out), h('input', { type: 'range', min: 0.02, max: 0.35, step: 0.005, value: radius, oninput: (e) => { radius = +e.target.value; out.textContent = `${Math.round(radius * 6371)} km`; } })));
  }
  if (sel.group === g && (sel.key === 'seed' || sel.key === 'settle')) kids.splice(kids.indexOf(list[tool]) + 1, 0, kinds());
  if (sel.group === g && sel.key === 'move') kids.push(h('small', 'Click what to move, then where it should go.'));
  box.replaceChildren(...kids.filter(Boolean));
  drawCosts();
}
const drawCosts = () => { for (const b of $('flyout').querySelectorAll('.tool')) b.classList.toggle('poor', stats && +b.dataset.cost > stats.flux); };
function act(lon, lat) {
  const t = cat.tools[tool];
  if (tool === 0) { look(lon, lat); return; }
  if (t.key === 'move') {
    if (!grabbed) { grabbed = [lon, lat]; sound.tool('move', { pan: side(lon, lat) }); toast('Now click where it should go.'); return; }
    send({ t: 'relocate', tool, from: grabbed, to: [lon, lat] });
    grabbed = null;
    return;
  }
  send({ t: 'apply', tool, lon, lat, radius, arg: clade });
}

// ---------- inspecting a place ----------
async function look(lon, lat) {
  if (!place || place.lon !== lon || place.lat !== lat) sound.touch('aim');
  place = { lon, lat, at: performance.now() };
  const data = await ask({ t: 'inspect', lon, lat });
  if (!place || place.lon !== lon || place.lat !== lat) return;
  known(data.kind);
  known(data.beside);
  place.data = data;
  drawPlace();
}
const facts = (rows) => h('dl.facts', rows.filter(Boolean).map(([k, v, t]) => h('div', { title: t }, h('dt', k), h('dd', v))));
const mass = (kg) => (kg >= 1000 ? `${short(kg / 1000)} t` : kg >= 1 ? `${short(kg)} kg` : kg >= 1e-3 ? `${short(kg * 1e3)} g` : `${short(kg * 1e6)} mg`);
const watts = (w) => (w >= 1000 ? `${short(w / 1000)} kW` : w >= 1 ? `${short(w)} W` : w >= 1e-3 ? `${short(w * 1e3)} mW` : `${short(w * 1e6)} µW`);
/** How a nation is getting on: what it lacks, whom it fights, whom it has sworn to live beside. */
function standing(name) {
  const p = stats.polities.find((x) => x.name === name);
  if (!p) return [];
  const others = (test) => stats.polities.filter((q) => q !== p && test(q)).map((q) => q.name).join(', ');
  const [foe, sworn] = [others((q) => p.war === q.id + 1), others((q) => (p.pact >> q.id) & 1)];
  return [p.want > 0.2 && p.lack && ['Short of', p.lack], foe && [p.purge ? 'Set on wiping out' : 'At war with', foe], sworn && ['Sworn to peace with', sworn], p.trade > 0.05 && ['Trade', p.trade > 1.5 ? 'busy' : p.trade > 0.5 ? 'steady' : 'a little']].filter(Boolean);
}
/** A picture and a few words for a kind of animal, and the way to its family. */
function being(d, k, beside = false) {
  if (!k) return h('div.who', portrait(d.cladeId, d.gradeId, d.tech), h('div', h('h3', d.clade), h('p.dim', `${d.cladeBlurb}. ${d.grade}.`)));
  const real = k.look !== undefined;
  // Peoples keep the portrait of their age, except on Earth, where they are the only ones there are.
  const face = !beside && d.nation && !real ? portrait(d.cladeId, d.gradeId, d.tech) : creature(cat, k);
  const words = real ? k.note : `${k.blurb}.`;
  const line = k.line.length ? `From ${inside(k.line[0])}. ` : '';
  return h('div.who', face, h('div', h('h3', k.name), h('p.dim', beside ? 'Still finds room beside them. ' : `${d.clade}. ${d.grade}. `, words, words && ' ', !real && line), h('button.chip', { onclick: () => tree.show({ kin: k.id }) }, 'Family tree')));
}
function drawPlace() {
  const d = place.data;
  const box = $('place');
  if (group) return;
  box.hidden = false;
  // A town first, then fields, then homes between the two, and only then the land as it was.
  const [cue, name] = d.town ? [d.sceneCue, d.scene] : d.farm ? [`farm.${d.farmId}`, d.farm] : d.scene ? [d.sceneCue, d.scene] : d.meadow ? [`meadow.${d.meadowId}`, d.meadow] : [`biome.${d.biomeId}`, d.biome];
  const plan = d.town && townPlan(d.town, cat.nations);
  const deg = (v, a, b) => `${Math.abs(v).toFixed(1)}° ${v >= 0 ? a : b}`;
  fill(box,
    h('div.head', art(cue, 'banner'), plan && h('div.plan', { title: `The town from above, as ${d.nation} build` }, plan)),
    h('header', h('div', h('h3', name), h('small', `${deg(d.lat, 'N', 'S')}, ${deg(d.lon, 'E', 'W')}`)), h('button.icon', { 'aria-label': 'Close', onclick: () => { place = null; box.hidden = true; } }, icon('close'))),
    d.nation && h('section', h('h3', d.nation), facts([['Age', d.age], d.town?.[5] && ['This is', 'the capital'], ['Living here', people(d.people)], ...standing(d.nation)])),
    d.clade && h('section', being(d, d.kind), facts([
      ['Body', mass(d.mass), d.way === 'green' ? 'One body, however many stems or strands it has' : null], d.watts !== undefined && ['Burns', watts(d.watts), 'Metabolic rate rises with the three-quarter power of body mass'], d.watts !== undefined && ['Generation', d.generation < 1 ? `${short(d.generation * 12, 2)} months` : `${short(d.generation, 2)} years`],
      d.watts !== undefined && ['Density', d.density < 1 ? `1 per ${short(1 / Math.max(d.density, 1e-9), 2)} km²` : `${short(d.density, 2)} per km²`],
    ])),
    d.beside && h('section', being(d, d.beside, true)),
    d.blooms && h('section', h('h3', 'Flowers'), FLOWERS.map(([cue, title, does], i) => { const [cover, own, gain] = d.blooms[i]; return h('div.who.bloom', art(cue), h('div', h('b', title), h('p.dim', does), h('p', cover < 0.005 ? 'Only a few seeds here' : `${pct(cover)} of the ground`, `, ${own.toFixed(1)} °C among them. `, h('b', gain > 0.02 ? 'Spreading' : gain < -0.02 ? 'Dying back' : 'Holding')))); })),
    d.zone && h('section', h('h3', `Climate ${d.zone}`), h('p.dim', d.zoneName), zoneYear(d.months, d.rains)),
    h('section', facts([
      [d.sea ? 'Depth' : 'Height', `${short(Math.abs(Math.round(d.elev)))} m`], ['Temperature', `${d.temp.toFixed(1)} °C`], d.sea ? ['Water', `${d.seaTemp.toFixed(1)} °C`] : ['Rain', `${short(Math.round(d.rain))} mm/yr`],
      ['Sunlight', `${Math.round(d.sun)} W/m²`], d.ice > 1 && ['Ice', `${short(Math.round(d.ice))} m thick`],
      name !== d.biome && !d.meadow && [d.farm ? 'Before the plough' : 'Living zone', d.biome], d.crops && ['Grown here', d.crops], ['Rock', d.rock], ['Plate', `${d.plate}, crust ${Math.round(d.thick)} km thick`], d.sea && ['Sea floor age', `${Math.round(d.age)} million yr`],
      !d.sea && d.weath > 0 && ['Weathering', `×${short(d.weath)} Earth's mean`], d.mirror > 0.01 && ['Mirror-handed', pct(d.mirror), 'Share of the microbes and plants here that are built the other way round. Ordinary animals cannot eat them'], d.haze > 0.01 && ['Pollution', pct(Math.min(1, d.haze))], d.worked > 0.01 && ['Worked land', pct(d.worked), 'Kept open by burning, grazing or the plough'],
      d.peat > 0.02 && ['Peat', pct(d.peat), 'Drowned plants, on the way to becoming coal'], d.coal > 0.02 && ['Coal', pct(d.coal), 'Share of a great field: ten metres of seams'],
      d.ooze > 0.02 && ['Black ooze', pct(d.ooze), 'Sunken plankton, on the way to becoming oil'], d.oil > 0.02 && ['Oil and gas', pct(d.oil), 'Share of a great field'],
    ])),
    d.canopyMax !== undefined && h('section', h('h3', 'Plants'), facts([
      ['Cover', pct(d.flora)], ['Canopy', `${short(d.canopy, 2)} m`], ['Tallest it could be', `${short(d.canopyMax, 2)} m`, 'Where sap flow through the xylem, scaling as the fourth power of vessel width, can no longer feed the leaves'],
      ['Held back by', d.limit || 'nothing much'], ['Fungi', pct(d.fungi)],
    ])));
}

// ---------- drawer ----------
function buildPanels() {
  ui.levers = levers(cat, (i) => stats.levers[i], (i, v, done, from) => send({ t: 'lever', i, v, from }), () => stats.trials.strain);
  ui.history = history(store);
  ui.log = log(store, go);
  voices ??= new Voices(cat, () => stats, send, (who) => { prefs.company = who; keep(); send({ t: 'invite', who }); }, go, showRoad);
  voices.forget();
  drawPanel();
}
const go = (lon, lat) => { view.fly_to(lon, lat, Math.max(view.zoom(), 5.5)); pings.push({ lon, lat, at: performance.now(), hue: '#ffe9b0' }); };
function drawPanel(keepScroll = false) {
  const box = $('drawer');
  ui.tabs.forEach((b, i) => b.setAttribute('aria-pressed', ui.panelKeys[i] === panel));
  box.hidden = !panel || !stats;
  document.body.classList.toggle('open', !box.hidden);
  if (box.hidden) return;
  const top = keepScroll ? box.scrollTop : 0;
  if (panel === 'levers') { box.replaceChildren(ui.levers.root); ui.levers.update(stats); }
  if (panel === 'report') { if (!keepScroll) send({ t: 'biomes' }); box.replaceChildren(reports(cat, stats, ui.biomes, go, () => tree.show())); }
  if (panel === 'history') { ui.history.tick(stats.tick); box.replaceChildren(ui.history.root); ui.history.draw(); }
  if (panel === 'voices') box.replaceChildren(voices.root);
  if (panel === 'log') { box.replaceChildren(ui.log.root); ui.log.draw(); }
  box.scrollTop = top;
}

// ---------- slow refresh of words and numbers ----------
let beat = 0;
setInterval(() => {
  if (!stats || !ui.dirty) return;
  ui.dirty = false;
  beat++;
  if (document.activeElement !== ui.name) ui.name.value = stats.name;
  ui.date.textContent = date(stats.year, stats.phase);
  ui.phase.textContent = `${cat.phases[stats.phase]} age, ${step(stats.dt)} a step`;
  ui.flux.textContent = short(Math.floor(stats.flux));
  ui.income.textContent = `+${short(stats.income, 2)}`;
  ui.goal.textContent = stats.standing >= 2 ? 'Type II: a stellar civilization' : stats.over ? `Done: ${stats.goal}` : stats.goal;
  // Up to this world's own goal at first, and from there to the end of the road.
  const { road: all, crown } = cat.presets[stats.preset];
  const steps = stats.aim > crown ? all.length : crown + 1;
  ui.goalStep.textContent = stats.over ? '' : `${stats.aim + 1} of ${steps}`;
  ui.goalBar.style.width = `${Math.min(1, stats.over ? 1 : stats.done) * 100}%`;
  ui.aim.title = stats.over ? 'See the whole road' : `${stats.how} Click to see the whole road.`;
  if (ui.aimed?.[0] === stats.seed && stats.aim > ui.aimed[1]) { ui.aim.classList.remove('done'); void ui.aim.offsetWidth; ui.aim.classList.add('done'); }
  ui.aimed = [stats.seed, stats.aim];
  // From the Current age on, a world can be told what to build when it is able to.
  ui.wish.hidden = !(stats.tech >= 7 && stats.polities.length);
  // What a people cannot imagine it cannot be asked for. Sparks widen that.
  // The list is left alone while it is open, and otherwise written only when it changes: a browser rebuilds an open list
  // each time one of its lines is touched.
  if (document.activeElement !== ui.wish) {
    [...ui.wish.options].forEach((o, i) => {
      const short = Math.max(0, cat.asks[i] - stats.reach);
      const says = (i ? cat.builds[i] : 'Let them choose') + (short ? ` (${short} more ${short > 1 ? 'sparks' : 'spark'})` : '');
      if (o.textContent !== says) o.textContent = says;
      if (o.disabled !== short > 0) o.disabled = short > 0;
    });
    if (+ui.wish.value !== stats.wish) ui.wish.value = stats.wish;
  }
  ui.sun.hidden = !(stats.hoops[2][0] > 0);
  ui.trouble(stats);
  notices.update();
  voices?.update(playing && !hush);
  drawCosts();
  ribbon();
  if (panel === 'levers') ui.levers.update(stats);
  if (beat % 4 === 0 && panel === 'report' && !$('drawer').matches(':focus-within')) { send({ t: 'biomes' }); }
  if (beat % 12 === 0 && playing && !$('drawer').querySelector('.tip:not([hidden]), textarea:focus')) {
    if (panel === 'history') { ui.history.tick(stats.tick); ui.history.draw(); }
    if (panel === 'log') ui.log.draw();
  }
  if (place && !$('place').hidden && performance.now() - place.at > 900) look(place.lon, place.lat);
}, 250);

const rgb = (s) => s.match(/\d+/g).map(Number);
function ribbon() {
  const c = ui.stripes;
  const w = (c.width = Math.max(1, Math.round(c.clientWidth * ratio)));
  const hgt = (c.height = Math.round(26 * ratio));
  const g = c.getContext('2d');
  if (!track.length) return;
  const cool = track.filter((t) => t.temp < 200);
  const temps = (cool.length ? cool : track).map((t) => t.temp);
  const lo = Math.min(...temps);
  const hi = Math.max(...temps);
  const mid = (lo + hi) / 2;
  const half = Math.max(1.5, (hi - lo) / 2);
  const stops = cat.layers[7].stops.map(rgb);
  for (let x = 0; x < w; x++) {
    const t = track[Math.floor((x / w) * track.length)];
    const f = Math.min(0.9999, Math.max(0, (t.temp - mid) / half / 2 + 0.5)) * (stops.length - 1);
    const [a, b] = [stops[Math.floor(f)], stops[Math.floor(f) + 1]];
    g.fillStyle = `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * (f % 1))).join(' ')})`;
    g.fillRect(x, 0, 1, hgt);
  }
  g.fillStyle = '#101216';
  for (let i = 1; i < track.length; i++) if (track[i].phase !== track[i - 1].phase) g.fillRect((i / track.length) * w - ratio, 0, 2 * ratio, hgt);
  ui.span.replaceChildren(h('span', date(track[0].year, track[0].phase)), h('span', `Mean temperature through time, ${lo.toFixed(1)} to ${hi.toFixed(1)} °C`), h('span', date(stats.year, stats.phase)));
}

// ---------- names, works and pings over the planet ----------
const WORK = ['Carbon stack', 'Oxygen loom', 'Nitrogen kiln', 'Mist engine', 'Carbon sink', 'Grove engine'];
function overlay(now) {
  const g = marks.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, marks.width, marks.height);
  if (!stats) return;
  const u = ratio;
  const put = (items) => { const p = view.place(new Float32Array(items.flatMap((i) => [i.lon, i.lat]))); return items.map((i, k) => [i, p[k * 2], p[k * 2 + 1]]).filter((r) => Number.isFinite(r[1])); };
  if (hush && now > hush) { hush = 0; if (playing) send({ t: 'rate', rate: SPEEDS[speed][1] }); }
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefs.wild) wild.draw(g, view, now, { u, still });
  if (prefs.towns) {
    atlas.draw(g, view, now, { u, playing, still, nations: cat.nations });
    sky.draw(g, view, now, { u, stats, playing, nations: cat.nations });
  }
  pins.draw(view, ratio, { life: prefs.pinLife, folk: prefs.pinFolk });
  g.lineJoin = 'round';
  g.textAlign = 'center';
  if (prefs.labels) {
    const taken = [];
    const list = prefs.pinFolk ? [] : stats.polities.filter((p) => p.cells > 0 || stats.tick === 0).sort((a, b) => b.pop - a.pop).slice(0, 40);
    for (const [p, x, y] of put(list)) {
      const size = Math.min(17, 11.5 + Math.sqrt(p.cells) * 0.35) * u;
      g.font = `600 ${size}px 'Archivo Variable', sans-serif`;
      const w = g.measureText(p.name).width / 2 + 4 * u;
      const box = [x - w, y - size * 1.7, x + w, y + 5 * u];
      if (taken.some((b) => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1])) continue;
      taken.push(box);
      g.beginPath();
      g.arc(x, y, 3.2 * u, 0, 7);
      g.fillStyle = cat.nations[p.id % 12];
      g.fill();
      g.lineWidth = 1.5 * u;
      g.strokeStyle = '#fff';
      g.stroke();
      g.lineWidth = 3.5 * u;
      g.strokeStyle = '#0c0f14d9';
      g.strokeText(p.name, x, y - 8 * u);
      g.fillStyle = p.war > 0 ? '#ffb1a3' : '#fbf6e9';
      g.fillText(p.name, x, y - 8 * u);
    }
    g.font = `500 ${11 * u}px 'Archivo Variable', sans-serif`;
    for (const [k, x, y] of put(stats.works)) {
      g.fillStyle = '#dcb35c';
      g.fillRect(x - 3.5 * u, y - 3.5 * u, 7 * u, 7 * u);
      g.lineWidth = 3 * u;
      g.strokeStyle = '#0c0f14d9';
      g.strokeText(WORK[k.kind] ?? 'Engine', x, y + 15 * u);
      g.fillStyle = '#f3e2b8';
      g.fillText(WORK[k.kind] ?? 'Engine', x, y + 15 * u);
    }
  }
  pings = pings.filter((p) => now - p.at < 2600).slice(-40);
  for (const [p, x, y] of put(pings)) {
    const f = Math.max(0, now - p.at) / 2600;
    g.globalAlpha = 1 - f;
    g.beginPath();
    g.arc(x, y, (4 + 26 * Math.sqrt(f)) * u, 0, 7);
    g.lineWidth = 2.5 * u;
    g.strokeStyle = p.hue;
    g.stroke();
  }
  g.globalAlpha = 1;
  const spots = [place && !$('place').hidden && place, grabbed && { lon: grabbed[0], lat: grabbed[1] }].filter(Boolean);
  for (const [, x, y] of put(spots)) {
    g.beginPath();
    g.arc(x, y, 8 * u, 0, 7);
    g.lineWidth = 4 * u;
    g.strokeStyle = '#0c0f14b0';
    g.stroke();
    g.lineWidth = 2 * u;
    g.strokeStyle = '#dcb35c';
    g.stroke();
  }
}

// ---------- pointer and keys ----------
const down = new Map();
let moved = 0;
let painted = null;
const at = (e) => [e.clientX * ratio, e.clientY * ratio];
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  down.set(e.pointerId, at(e));
  moved = 0;
  painted = null;
});
canvas.addEventListener('pointermove', (e) => {
  const p = at(e);
  pointer = p;
  const was = down.get(e.pointerId);
  if (!was) return;
  if (down.size === 2) {
    const other = [...down.entries()].find(([id]) => id !== e.pointerId)[1];
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const mid = [(p[0] + other[0]) / 2, (p[1] + other[1]) / 2];
    view.zoom_at(d(p, other) / Math.max(1, d(was, other)), ...mid);
    view.drag((was[0] + other[0]) / 2, (was[1] + other[1]) / 2, ...mid);
    moved = 99;
  } else {
    moved += Math.hypot(p[0] - was[0], p[1] - was[1]) / ratio;
    if (cat.tools[tool].brush && !e.shiftKey && e.buttons === 1) paint(p);
    else if (moved > 4 && e.buttons & 2) { view.tilt((was[1] - p[1]) / ratio * 0.006); view.drag(was[0], p[1], p[0], p[1]); }
    else if (moved > 4) view.drag(...was, ...p);
  }
  down.set(e.pointerId, p);
});
function paint(p) {
  const w = view.pick(...p);
  if (!w || !stats) return;
  const far = !painted || Math.hypot((w[0] - painted[0]) * Math.cos(w[1] / 57.3), w[1] - painted[1]) / 57.3 > radius * 0.6;
  if (!far) return;
  painted = w;
  act(...w);
}
canvas.addEventListener('pointerup', (e) => {
  const was = down.size;
  down.delete(e.pointerId);
  if (was !== 1 || e.button !== 0 || !stats) return;
  if (cat.tools[tool].brush && !e.shiftKey) { if (!painted) paint(at(e)); return; }
  if (moved > 5) return;
  const w = view.pick(...at(e));
  if (w) act(...w);
});
canvas.addEventListener('pointercancel', (e) => down.delete(e.pointerId));
canvas.addEventListener('pointerleave', () => { pointer = null; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
function wheel(e) { e.preventDefault(); view.zoom_at(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0016)), ...at(e)); }
canvas.addEventListener('wheel', wheel, { passive: false });
const zoom = (by) => view.zoom_at(by, canvas.width / 2, canvas.height / 2);
addEventListener('keydown', (e) => {
  if (e.target.matches('input:not([type=range]), textarea, select') || $('dialog').open || e.ctrlKey || e.metaKey || !stats) return;
  const pan = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
  if (pan && !e.target.matches('input')) view.drag(0, 0, pan[0] * 60 * ratio, pan[1] * 60 * ratio);
  else if (e.key === ' ' && !e.target.matches('button')) setPlaying(!playing);
  else if (e.key === '+' || e.key === '=') zoom(1.3);
  else if (e.key === '-') zoom(1 / 1.3);
  else if (e.key >= '1' && e.key <= '4') { speed = +e.key - 1; setPlaying(true); ui.drawSpeed(); }
  else if (e.key === '.') { setPlaying(false); send({ t: 'step', n: 1 }); }
  else if (e.key === 'Escape') choose(0);
  else if (e.key === 'p') { ui.projection.selectedIndex = (ui.projection.selectedIndex + 1) % ui.projection.options.length; ui.projection.onchange(); }
  else if (e.key === 's') saves();
  else if (e.key === 'm') hear(!prefs.sound);
  else return;
  e.preventDefault();
});

function resize() {
  ratio = Math.min(devicePixelRatio || 1, 2);
  const [w, hgt] = [Math.round(innerWidth * ratio), Math.round(innerHeight * ratio)];
  if (canvas.width === w && canvas.height === hgt) return;
  for (const c of [canvas, marks]) [c.width, c.height] = [w, hgt];
  view?.resize(w, hgt, ratio);
  if (stats) ribbon();
}
let drawn = 0;
// ---------- sound ----------
/** Which side of the screen a place is on, -0.7 to 0.7, for the ears. */
function side(lon, lat) {
  if (!Number.isFinite(lon)) return 0;
  const p = view.place(new Float32Array([lon, lat]));
  return Number.isFinite(p[0]) ? Math.max(-0.7, Math.min(0.7, (p[0] / canvas.width * 2 - 1) * 0.8)) : 0;
}
/** Every so often, find out what can be heard from here. */
setInterval(async () => {
  if (!stats || first || pending || !prefs.sound || document.hidden || sound.ctx?.state !== 'running') return;
  const [lon, lat] = view.center();
  sound.surround(await ask({ t: 'listen', lon, lat }), Math.min(1, Math.max(0, Math.log2(view.zoom()) / 4)));
}, 1100);
addEventListener('click', (e) => { if (e.target.closest?.('button, summary') && !ui.play?.contains(e.target)) sound.touch('press'); }, true);
addEventListener('input', (e) => { const i = e.target; if (i.type === 'range') sound.touch('lever', (i.value - i.min) / (i.max - i.min)); }, true);

function frame(now) {
  requestAnimationFrame(frame);
  if (!stats) return;
  // Tests on a software renderer ask for fewer frames.
  if (import.meta.env.DEV && window.calm && now - drawn < window.calm) return;
  drawn = now;
  if (sun?.open) { sun.draw(now, ratio); if (hush && now > hush) { hush = 0; if (playing) send({ t: 'rate', rate: SPEEDS[speed][1] }); } return; }
  const t = cat.tools[tool];
  const w = t.brush && pointer ? view.pick(...pointer) : null;
  view.set_brush(w?.[0] ?? 0, w?.[1] ?? 0, w ? radius : 0);
  view.render(now);
  overlay(now);
}

// ---------- start ----------
const sorry = (title, text) => dialog(h('header', h('h2', title)), h('p', text));
store.limit = prefs.room * 1e6;
const opened = store.open().catch((e) => { store.mode = 'none'; store.note = `Nothing can be saved in this browser. (${e.message ?? e})`; });
(async () => {
  resize();
  if (!navigator.gpu) {
    sorry('This browser cannot draw the planet', 'Tellurion needs WebGPU. Current versions of Chrome, Edge, Safari and Firefox have it on most computers. If yours does too, check that graphics acceleration is switched on.');
    return;
  }
  try {
    await init();
    view = await View.create(canvas);
  } catch (e) {
    sorry('The planet could not be drawn', `Your graphics card or its driver refused WebGPU. ${e.message ?? e}`);
    return;
  }
  resize();
  view.resize(canvas.width, canvas.height, ratio);
  if (!cat) await new Promise((r) => { ui.catalogue = r; });
  build();
  view.set_projection(prefs.projection);
  addEventListener('resize', resize);
  requestAnimationFrame(frame);
  if (import.meta.env.DEV) window.game = { get tree() { return tree; }, cat, on, look, sun, view, store, send, open, atlas, wild, sky, pins, prefs, begin, pictures, sound, get stats() { return stats; }, get voices() { return voices; }, notices, get ui() { return ui; } };
  newWorld();
  opened.then(() => { if (store.mode === 'memory' || store.mode === 'none') toast(store.note, '', 9000); });
})();
