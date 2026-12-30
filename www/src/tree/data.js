// The trees as data: Earth's real one, read from text, with whatever the game has added to it, and the simulated one of
// every other world. Both come out as the same kind of branches, so the page draws them alike.

/** Why a kind parted from its parent, in the order of `how` in crates/core/src/kin.rs. */
const HOW = [
  null, 'cut off by the sea', 'cut off by land', 'parted by mountains', 'parted by ice', 'parted by desert', 'parted by the ground of others',
  'shaped by the cold', 'shaped by the heat', 'shaped by drought', 'shaped by the rain', 'took up a new way of life', 'changed in size',
  'built, not born', 'grown in vats', 'woken from the green', 'made of mirror-handed molecules',
];
/** What finished it, in the order of `fate`. */
const FATE = [
  null, 'Pushed out', 'Drowned as the sea rose', 'Left dry as the sea fell', 'Buried by ice', 'Killed by heat', 'Killed by cold', 'Killed by drought',
  'Starved', 'Smothered: too little oxygen', 'Killed off by people', 'Gone long before the game opens',
];
/** Lines that are not animals, by form: a look, and what they are. */
const PLAIN = [
  ['rod @ochre', 'Live on hydrogen and carbon dioxide, and breathe out methane'], ['mat @clay', 'Harvest light with dissolved iron, and lay down rust'],
  ['mat @shoal', 'Split water with sunlight and release oxygen'], ['rod @leaf', 'Turn inert nitrogen into food for the whole sea'],
  ['rod curl @plum', 'Breathe sulphate and bury pyrite where oxygen is scarce'], ['cell glass @leaf', 'Carry captured cyanobacteria inside them'],
  ['fungus @bone', 'Dissolve rock for nutrients and digest the dead'], ['fungus shelf @clay', 'Can digest wood, so coal swamps dwindle'], null,
  ['moss @leaf', 'The first green on bare rock'], ['fern @leaf', 'Veins, roots, and the first shade'], ['tree conifer @moss', 'Seeds that can wait for rain'], ['flower @petal', 'Hire animals to carry their pollen'],
];
PLAIN[20] = ['cell nested @sky', 'One cell swallowed another and did not digest it. Everything large is built from these'];
PLAIN[21] = ['cell left spike @petal', 'The same life seen in a mirror: nothing of one hand can eat the other'];
PLAIN[22] = ['cell @ash', 'Where this world’s life begins'];

// ---------- looks ----------
/** What the words in a name do to a picture: an ink for some, a trait for others. The order is that of `WORDS` in kin.rs. */
const TINT = [
  ['sea', 'shoal', 'ash', 'bone', 'smoke', 'deep'], ['umber', 'ash', 'smoke', 'clay', 'moss', 'ice'], ['ice', 'snow', 'smoke', 'snow', 'snow', 'moss'],
  ['glow', 'flame', 'brass', 'ember', 'ochre', 'ember'], ['sand', 'sand', 'bone', 'clay', 'sand', 'ochre'], ['shoal', 'moss', 'smoke', 'sky', 'leaf', 'sea'],
  [null, null, null, null, null, null], [null, null, null, 'ash', null, null],
  [null, 'glow', 'smoke', null, null, null], [null, null, null, null, null, null], [null, null, 'sky', 'ember', 'soot', 'bone'], [null, null, 'flame', 'ash', null, null],
].flat();
const TRAIT = { 37: 'big', 38: 'big', 39: 'big', 40: 'small', 41: 'small', 42: 'small', 43: 'small', 44: 'big', 45: 'stripe', 47: 'spots', 48: 'stripe', 49: 'stripe', 52: 'crest', 56: 'spots', 57: 'stripe', 67: 'spots', 68: 'shag', 72: 'spots' };
const INKS = ['clay', 'umber', 'ochre', 'ash', 'moss', 'sand', 'dusk', 'smoke'];
/** The look of a kind: that of its way of life, changed by its name, its climate and its weight. */
export function variant(look, k) {
  let words = look;
  const add = (w) => { if (!words.split(' ').includes(w)) words = words.replace(' @', ` ${w} @`); };
  if (k.tag === 9999) { add('shag'); return words; }
  const four = /^(quad|ape|hop)/.test(look);
  if (four && k.t < -7) add('shag');
  if (!k.tag) return words;
  const parts = [k.tag % 100, Math.floor(k.tag / 100)].filter(Boolean);
  let ink = null;
  for (const p of parts) {
    ink ??= TINT[p - 1];
    if (TRAIT[p]) add(TRAIT[p]);
  }
  // A word that says nothing of colour still gives the kind a coat of its own.
  if (!ink && !parts.some((p) => TRAIT[p])) ink = INKS[k.tag * 7 % INKS.length];
  return ink ? words.replace(/@\w+/, `@${ink}`) : words;
}

// ---------- the real tree ----------
let earthNodes = null;
/** Every branch of the real tree: { name, also, from, to, look, note, parent, home }. Dates in millions of years before the game opens. */
export function earth(text) {
  if (earthNodes) return earthNodes;
  const path = [];
  const out = [];
  for (const line of text.split('\n')) {
    if (!line || line[0] === '#') continue;
    const depth = line.length - line.trimStart().length;
    const [name, also, dates, look, note, home] = line.trimStart().split('|');
    const [from, to] = dates.split('-').map(Number);
    path.length = depth;
    const parent = path.at(-1) ?? -1;
    const at = home?.startsWith('@') && home.slice(1).split(' ');
    path.push(out.length);
    out.push({ name, also, from, to: to ?? 0, look: look || out[parent].look, note: note || '', parent, home: at ? { kg: +at[0], t: +at[1], wet: +at[2], places: at.slice(3).map((p) => p.split(',').map(Number)) } : null });
  }
  earthNodes = out;
  return out;
}

const FIELDS = ['parent', 'name', 'clade', 'form', 'tag', 'born', 'gone', 'lon', 'lat', 't', 'wet', 'mass', 'now', 'peak', 'how', 'fate', 'heir', 'grade', 'node', 'real'];
const formOf = (cat, clade, form) => cat.forms[cat.forms.findIndex((f) => f.clade === clade) + form];
const PROPER = /^(Afric|Americ|Antarctic|Arctic|Asia|Asgard|Atlantic|Austral|Barbary|Columbia|Darwin|Euras|Europ|Galápagos|Goliath|Greenland|Haast|Homo|Humboldt|Irish|Japan|Komodo|Nile|Old World|Pacific|Portuguese|Rocky|Shasta|South|Tasmania|Venus|Weddell|Mediterranean|Neanderthal|Denisova|Steller)|^[A-Z]\w+(saurus|ceras|therium|pithecus|odon)\b/;
/** A name in the middle of a sentence. */
export const inside = (s) => (PROPER.test(s) ? s : s[0].toLowerCase() + s.slice(1));
const capital = (s) => s[0].toUpperCase() + s.slice(1);

/**
 * The tree of a world: { nodes, roots, year, earth }. A node has { id, name, also, look, note, from, to, born, gone, up, kids,
 * state: 'living' | 'gone' | 'past', fresh, made, how, fate, … }. `from` and `to` count millions of years back from now.
 * @param rows what `kinds` in crates/web/src/sim.rs gives
 */
export function grow(cat, stats, rows, text) {
  const isEarth = cat.presets[stats.preset].key === 'earth';
  const { year } = stats;
  const back = (y) => Math.max(0, (year - y) / 1e6);
  const kinds = rows.map((r, i) => Object.assign(Object.fromEntries(FIELDS.map((f, j) => [f, r[j]])), { i }));
  const nodes = [];
  const byKin = new Map(); // which node stands for each kind
  if (isEarth) {
    // The game opens at 4.54 billion years; whatever has passed since then makes all the past that much older.
    const since = back(4.54e9);
    for (const [i, n] of earth(text).entries()) nodes.push({ id: `e${i}`, name: n.name, also: n.also, look: n.look, note: n.note, from: n.from + since, to: n.to ? n.to + since : 0, parent: n.parent, state: n.to ? 'past' : 'living', climate: n.home, places: n.home?.places, kg: n.home?.kg });
  }
  const base = nodes.length;
  const facts = (k) => ({
    kin: k.i, clade: k.clade, how: HOW[k.how], fate: k.gone === null ? null : FATE[k.fate], place: [k.lon, k.lat], climate: { t: k.t, wet: k.wet }, kg: k.clade ? 10 ** k.mass : null,
    share: k.now, peak: k.peak, grade: k.grade, born: k.born, gone: k.gone, heir: k.fate === 1 ? k.heir : null,
  });
  for (const k of kinds) {
    // On Earth the microbes and plants are on the real tree already, and so are the animals the game opened with.
    if (isEarth && k.node >= 0 && k.tag === 0) {
      byKin.set(k.i, k.node);
      const n = nodes[k.node];
      if (k.real) Object.assign(n, facts(k), { how: null, state: k.gone === null ? 'living' : 'gone', to: k.gone === null ? 0 : back(k.gone) });
      continue;
    }
    if (isEarth && k.clade === 0 && k.form !== 21) { byKin.set(k.i, 0); continue; }
    const f = k.clade ? formOf(cat, k.clade, k.form) : null;
    const plain = PLAIN[k.form] ?? PLAIN[22];
    const made = k.how === 13 || k.how === 14;
    byKin.set(k.i, nodes.length);
    const look = f ? variant(isEarth && k.node >= 0 ? nodes[k.node].look : f.look, k) : plain[0];
    nodes.push({
      id: `k${k.i}`, name: k.name, also: f ? (isEarth && k.node >= 0 ? '' : k.tag ? `A kind of ${f.name}` : cat.clades[k.clade].name) : '', look, note: f ? (isEarth && k.real ? '' : `${f.blurb}.`) : `${plain[1]}.`,
      from: back(k.born), to: k.gone === null ? 0 : back(k.gone), state: k.gone === null ? 'living' : k.fate === 11 ? 'past' : 'gone', fresh: isEarth, made, ...facts(k),
      up: k.i && !(k.clade === 0 && k.form === 21) ? k.parent : null, own: true,
    });
  }
  for (const n of nodes) n.kids = [];
  const roots = [];
  nodes.forEach((n, i) => {
    const up = n.own ? (n.up === null ? -1 : byKin.get(n.up) ?? -1) : n.parent;
    n.up = up >= 0 && up !== i ? nodes[up] : null;
    if (n.up) n.up.kids.push(n); else roots.push(n);
  });
  for (const n of nodes) {
    if (n.heir) n.heir = nodes[byKin.get(n.heir)] ?? null;
    n.name = capital(n.name);
    delete n.parent; delete n.own;
  }
  if (isEarth) for (const n of nodes.slice(0, base).reverse()) {
    // Ice age beasts are extinct today, and alive when the game opens.
    if (n.state === 'past' && n.kids.some((k) => k.state === 'living')) { n.state = 'living'; n.to = 0; }
    // A group lives as long as anything in it does, and is gone when the last is.
    if (n.kin === undefined && n.state === 'living' && n.kids.length) {
      const all = n.kids.every((k) => k.state !== 'living');
      if (all && n.kids.some((k) => k.state === 'gone')) { n.state = 'gone'; n.to = Math.min(...n.kids.map((k) => k.to)); n.gone = Math.max(...n.kids.map((k) => k.gone ?? 0)); n.fate = 'None of them are left'; }
    }
  }
  const count = (n) => { n.size = 1; n.alive = n.state === 'living' ? 1 : 0; for (const k of n.kids) { count(k); n.size += k.size; n.alive += k.alive; } n.kids.sort((a, b) => b.from - a.from || a.name.localeCompare(b.name)); };
  roots.forEach(count);
  return { nodes, roots, year, earth: isEarth, byKin: (i) => nodes[byKin.get(i)] };
}
