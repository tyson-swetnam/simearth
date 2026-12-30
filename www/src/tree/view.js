// The tree of life, over the whole screen: names on the left, and beside each a bar from its birth to its end.
import { date, h, icon, pct, short, svg } from '../dom.js';
import { beast } from './beast.js';
import { grow, inside } from './data.js';

const ROW = 38;
const PERIODS = [
  [4600, 4000, 'Hadean'], [4000, 2500, 'Archean'], [2500, 539, 'Proterozoic'], [539, 485, 'Cambrian'], [485, 444, 'Ordovician'], [444, 419, 'Silurian'], [419, 359, 'Devonian'],
  [359, 299, 'Carboniferous'], [299, 252, 'Permian'], [252, 201, 'Triassic'], [201, 145, 'Jurassic'], [145, 66, 'Cretaceous'], [66, 23, 'Palaeogene'], [23, 2.6, 'Neogene'], [2.6, 0, 'Quaternary'],
];
const DYINGS = [[445, 'Ordovician ice: about 85% of species lost'], [372, 'Late Devonian: about 75% of species lost'], [252, 'The Great Dying: about 90% of species lost'], [201, 'End of the Triassic: about 75% of species lost'], [66, 'The asteroid: about 75% of species lost']];
/** Branches worth a button of their own. On other worlds each clade gets one. */
const QUICK = ['Mammals', 'Marsupials', 'Monotremes', 'Elephants, mammoths and mastodons', 'Primates', 'Rodents', 'Bats', 'Carnivorans', 'Even-toed ungulates', 'Whales', 'Dinosaurs', 'Birds', 'Reptiles and birds', 'Amphibians', 'Insects', 'Cephalopods', 'Land plants'];
const INK = { living: '#1f9d74', past: '#757a85', gone: '#e8663f', fresh: '#7d8cf0' };

const years = (my) => (my >= 1000 ? `${short(my / 1000)} billion years` : my >= 1 ? `${short(my)} million years` : my >= 0.001 ? `${Number((my * 1e6).toPrecision(2)).toLocaleString('en-US')} years` : 'no time at all');
const weight = (kg) => (kg >= 1000 ? `${short(kg / 1000)} t` : kg >= 1 ? `${short(kg)} kg` : kg >= 1e-3 ? `${short(kg * 1e3)} g` : `${short(kg * 1e6)} mg`);
const face = (n, cls) => h('img', { className: `art ${cls}`, src: beast(n.look, n.climate ?? undefined), alt: '', loading: 'lazy', decoding: 'async', draggable: false });

export class TreeView {
  #get; #go; #cat; #text; #stats;
  #tree = null;
  #focus = null; #picked = null;
  #open = new Set();
  #living = false;
  #tick = -1; #timer = 0; #back = null; #busy = false; #world = null;

  /**
   * @param get asks the simulation for its kinds
   * @param text gives the real tree
   * @param go shows a place on the map
   */
  constructor(cat, stats, get, text, go) {
    this.#cat = cat; this.#stats = stats; this.#get = get; this.#text = text; this.#go = go;
    this.title = h('div');
    this.chips = h('div.quick');
    this.found = h('ul.found', { hidden: true });
    this.search = h('input', { type: 'text', placeholder: 'Find a name', 'aria-label': 'Find a name in the tree', oninput: () => this.#find(), onkeydown: (e) => { if (e.key === 'Enter') this.found.querySelector('button')?.click(); } });
    this.only = h('button.chip', { 'aria-pressed': false, onclick: () => { this.#living = !this.#living; this.only.setAttribute('aria-pressed', this.#living); this.#draw(); } }, 'Only the living');
    this.all = h('button.chip', { onclick: () => this.#unfold() }, 'Open every branch');
    this.few = h('button.chip', { onclick: () => { this.#open.clear(); this.#settle(); this.#draw(); this.main.scrollTop = 0; } }, 'Fold');
    this.shut = h('button.icon', { 'aria-label': 'Close the tree of life', onclick: () => this.close() }, icon('close'));
    this.path = h('nav.path', { 'aria-label': 'Where this branch sits' });
    this.key = h('div.key');
    this.axis = h('div.axis');
    this.rows = h('div.rows');
    this.main = h('div.trunk', { tabIndex: -1 }, this.axis, this.rows);
    this.card = h('aside.leaf', { 'aria-label': 'The chosen branch' });
    this.root = h('section.treeview', { hidden: true, role: 'dialog', 'aria-label': 'Tree of life' },
      h('header', this.title, h('div.seek', this.search, this.found), this.only, this.all, this.few, this.shut), this.chips, h('div.under', this.path, this.key), h('div.split', this.main, this.card));
    this.root.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { if (this.found.hidden) this.close(); else this.found.hidden = true; } });
    document.body.append(this.root);
    new ResizeObserver(() => { if (!this.root.hidden && this.#tree) this.#draw(); }).observe(this.main);
  }
  get shown() { return !this.root.hidden; }

  /** Open it, on a kind of the simulation's if one is given, or on a branch of the real tree. */
  async show(at = {}) {
    if (!this.shown) this.#back = document.activeElement;
    this.root.hidden = false;
    if (!this.#tree) this.rows.replaceChildren(h('p.dim', 'Drawing the tree…'));
    this.search.value = '';
    this.found.hidden = true;
    this.shut.focus();
    await this.refresh(true);
    if (!this.#tree?.roots.length) return;
    const n = at.kin !== undefined ? this.#tree.byKin(at.kin) : at.name ? this.#tree.nodes.find((x) => x.name === at.name) : null;
    if (n) this.#reveal(n);
    clearInterval(this.#timer);
    this.#timer = setInterval(() => this.refresh(), 4000);
  }
  close() {
    clearInterval(this.#timer);
    this.root.hidden = true;
    this.#back?.focus?.();
  }
  forget() { this.#tree = null; this.#tick = -1; if (this.shown) this.close(); }

  async refresh(always = false) {
    const s = this.#stats();
    if (!s || this.#busy || !always && s.tick === this.#tick) return;
    this.#busy = true;
    try {
      const world = `${s.seed} ${s.preset}`;
      if (world !== this.#world) { this.#world = world; this.#focus = this.#picked = null; this.#open.clear(); }
      this.#tick = s.tick;
      const tree = grow(this.#cat, s, await this.#get(), this.#text());
      this.#tree = tree;
      if (!tree.roots.length) { this.#nothing(); return; }
      const same = (n) => n && tree.nodes.find((x) => x.id === n.id);
      const fresh = !this.#focus;
      // A world with more than one beginning, such as one with mirror life, is shown from all of them.
      this.#focus = same(this.#focus) ?? null;
      this.#picked = same(this.#picked) ?? null;
      if (fresh && !this.#open.size) this.#settle();
      this.#head();
      this.#draw();
    } finally { this.#busy = false; }
  }
  #nothing() {
    this.title.replaceChildren(h('h2', 'Tree of life'));
    for (const x of [this.chips, this.path, this.axis]) x.replaceChildren();
    this.rows.replaceChildren(h('p.none', 'Nothing lives here yet. The tree starts with the first cell.'));
    this.card.hidden = true;
  }
  #head() {
    const t = this.#tree;
    const alive = t.roots.reduce((a, r) => a + r.alive, 0);
    const lost = t.nodes.filter((n) => n.state === 'gone' && !n.kids.length).length;
    const news = t.nodes.filter((n) => n.fresh).length;
    this.title.replaceChildren(h('h2', t.earth ? 'Tree of life on Earth' : `Tree of life on ${this.#stats().name}`),
      h('small', `${t.nodes.length.toLocaleString('en-US')} branches, ${alive.toLocaleString('en-US')} living`, lost > 0 && `, ${lost} lost`, t.earth && (news ? `, ${news} new since the game opened` : ''), '.'));
    const quick = t.earth ? QUICK.map((q) => t.nodes.find((n) => n.name === q)).filter(Boolean)
      : this.#cat.clades.map((c, i) => i && t.nodes.find((n) => n.clade === i)).filter(Boolean);
    const extra = t.nodes.filter((n) => n.fresh && (n.made || n.how?.includes('mirror') || n.how?.includes('green')));
    this.chips.replaceChildren(this.#chip(null, 'Everything'), ...[...quick, ...extra].map((n) => this.#chip(n, t.earth ? n.name : this.#cat.clades[n.clade].name)));
    this.#marks();
  }
  #chip(n, name) {
    const b = h('button.chip', { onclick: () => this.#enter(n) }, n && face(n, 'dot'), name.replace('Elephants, mammoths and mastodons', 'Elephants').replace('Even-toed ungulates', 'Deer, cattle and whales'));
    b.dataset.id = n?.id ?? '';
    return b;
  }
  #marks() { for (const b of this.chips.children) b.setAttribute('aria-pressed', b.dataset.id === (this.#focus?.id ?? '')); }

  /** Look at one branch alone. */
  #enter(n) {
    this.#focus = n;
    this.#picked = n ?? null;
    this.#settle();
    this.#marks();
    this.#draw();
    this.main.scrollTop = 0;
  }
  /** Bring a branch into sight from wherever it is. */
  #reveal(n) {
    this.found.hidden = true;
    let inside = false;
    for (let u = n; u; u = u.up) if (u === this.#focus) inside = true;
    if (!inside) {
      // Its own part of the tree, large enough to see its cousins in.
      let u = n;
      while (u.up && u.size < 12) u = u.up;
      this.#focus = u;
      this.#open.clear();
      this.#settle();
    }
    for (let u = n.up; u; u = u.up) this.#open.add(u.id);
    if (this.#living && !n.alive) { this.#living = false; this.only.setAttribute('aria-pressed', false); }
    this.#picked = n;
    this.#marks();
    this.#draw();
    this.rows.querySelector('.row.on')?.scrollIntoView({ block: 'center' });
  }
  get #tops() { return this.#focus ? [this.#focus] : this.#tree.roots; }
  /** Open the widest branches until the page is comfortably full. */
  #settle() {
    let shown = [...this.#tops];
    let rows = shown.length;
    while (shown.length) {
      const next = shown.flatMap((n) => n.kids);
      if (rows > 1 && rows + next.length > 34) break;
      shown.forEach((n) => n.kids.length && this.#open.add(n.id));
      rows += next.length;
      shown = next;
    }
  }
  #unfold() {
    const walk = (n) => { if (n.kids.length) this.#open.add(n.id); n.kids.forEach(walk); };
    this.#tops.forEach(walk);
    this.#draw();
  }
  #find() {
    const q = this.search.value.trim().toLowerCase();
    this.found.hidden = q.length < 2;
    if (this.found.hidden) return;
    const rank = (n) => { const a = n.name.toLowerCase(); return a === q ? 0 : a.startsWith(q) ? 1 : a.includes(q) ? 2 : n.also?.toLowerCase().includes(q) ? 3 : 9; };
    const list = this.#tree.nodes.map((n) => [rank(n), n]).filter((x) => x[0] < 9).sort((a, b) => a[0] - b[0] || b[1].size - a[1].size).slice(0, 12);
    this.found.replaceChildren(...(list.length ? list.map(([, n]) => h('li', h('button', { onclick: () => this.#reveal(n) }, face(n, 'dot'), h('span', n.name), h('small', n.up?.name ?? '')))) : [h('li', h('p.dim', 'No branch is called that.'))]));
  }

  #draw() {
    const t = this.#tree;
    if (!t?.roots.length) return;
    const list = [];
    const walk = (n, depth, last) => {
      if (this.#living && !n.alive) return;
      list.push({ n, depth, last });
      if (this.#open.has(n.id)) n.kids.forEach((k) => walk(k, depth + 1));
    };
    this.#tops.forEach((n) => walk(n, 0));
    const top = Math.max(...this.#tops.map((n) => n.from), 1e-4) * 1.03;
    const bend = top / 60;
    // Time is squeezed the further back it goes, as memory squeezes it.
    const x = (my) => 100 * (1 - Math.log1p(Math.max(0, my) / bend) / Math.log1p(top / bend));
    const scroll = this.main.scrollTop;
    const wide = this.main.clientWidth;
    const left = wide < 700 ? Math.round(wide * 0.62) : Math.min(520, Math.round(wide * 0.46));
    const lane = Math.max(60, wide - left - 22);
    this.root.style.setProperty('--left', `${left}px`);
    const px = (my) => left + x(my) / 100 * lane;
    const at = new Map(list.map((r, i) => [r.n, i]));
    const mid = (i) => i * ROW + ROW / 2;
    const ink = (n) => (n.fresh && n.state === 'living' ? INK.fresh : INK[n.state]);
    const lines = [];
    const bars = [];
    if (t.earth) for (const [my, what] of DYINGS) if (my < top && my > bend / 8) lines.push(svg('line', { class: 'dying', x1: px(my), x2: px(my), y1: 0, y2: list.length * ROW }, svg('title', {}, what)));
    list.forEach(({ n }, i) => {
      const up = at.get(n.up);
      const a = px(n.from);
      if (up !== undefined) lines.push(svg('path', { class: 'branch', d: `M${a.toFixed(1)} ${mid(up)}V${mid(i)}`, stroke: ink(n) }));
      const b = Math.max(a + 3, px(n.to));
      bars.push(svg('line', { class: 'life', x1: a, x2: b, y1: mid(i), y2: mid(i), stroke: ink(n), 'stroke-dasharray': n.made ? '7 4' : null }));
      if (n.state === 'living') bars.push(svg('circle', { cx: b, cy: mid(i), r: 4, fill: ink(n) }));
      else bars.push(svg('path', { d: `M${b} ${mid(i) - 6}v12`, stroke: ink(n), 'stroke-width': 2.5 }));
    });
    const art = svg('svg', { class: 'limbs', width: wide, height: list.length * ROW, 'aria-hidden': 'true' }, lines, bars);
    this.rows.replaceChildren(art, ...list.map(({ n, depth }) => {
      const open = this.#open.has(n.id);
      const kids = this.#living ? n.kids.filter((k) => k.alive).length : n.kids.length;
      return h('div.row', { className: `row ${n.state}${n === this.#picked ? ' on' : ''}`, title: `${n.name}: ${this.#span(n)}`, style: { '--in': `${Math.min(depth, 14) * (wide < 700 ? 9 : 15)}px` } },
        kids ? h('button.fold', { 'aria-expanded': open, 'aria-label': `${open ? 'Fold' : 'Open'} ${n.name}`, onclick: () => { if (open) this.#open.delete(n.id); else this.#open.add(n.id); this.#draw(); } }, icon(open ? 'minus' : 'plus')) : h('span.fold'),
        h('button.name', { 'aria-pressed': n === this.#picked, onclick: () => { this.#picked = n; this.#draw(); }, ondblclick: () => n.kids.length && this.#enter(n) },
          face(n, 'leafy'), h('b', n.name), n.state !== 'living' && h('i', { title: n.state === 'gone' ? 'Died out during the game' : 'Extinct' }, '†'), n.fresh && h('em', 'new'), kids > 0 && !open && h('small', n.size - 1)));
    }));
    this.rows.style.height = `${list.length * ROW}px`;
    this.#scale(top, px, left, lane);
    this.path.replaceChildren(...this.#trail());
    const keys = [['living', 'living'], ['past', 'extinct'], ['gone', 'lost during the game'], ...(t.earth ? [['fresh', 'new since the game opened']] : [])].filter(([k]) => list.some(({ n }) => (k === 'fresh' ? n.fresh : n.state === k)));
    this.key.replaceChildren(...keys.map(([k, name]) => h('span', h('i', { style: { background: INK[k] } }), name)), list.some(({ n }) => n.made) ? h('span', h('i.made'), 'built or grown in vats') : '', t.earth ? h('span', h('i.dying'), 'great dyings') : '');
    this.#detail();
    this.main.scrollTop = scroll;
  }
  #scale(top, px, left, lane) {
    const steps = [4000, 3000, 2000, 1000, 500, 250, 100, 50, 20, 10, 5, 2, 1, 0.5, 0.2, 0.1, 0.05, 0.02, 0.01];
    let edge = Infinity;
    const ticks = [h('span', { style: { left: `${left + lane}px` }, className: 'now' }, 'now')];
    edge = left + lane - 34;
    for (const s of [...steps].reverse()) {
      if (s > top) break;
      const at = px(s);
      if (at < left + 14 || at > edge - 48) continue;
      edge = at;
      ticks.push(h('span', { style: { left: `${at}px` } }, s >= 1000 ? `${s / 1000} Gyr` : s >= 1 ? `${s} Myr` : `${s * 1000} kyr`));
    }
    const bands = this.#tree.earth ? PERIODS.filter((p) => p[1] < top).map(([a, b, name], i) => {
      const [l, r] = [Math.max(left, px(Math.min(a, top))), px(b)];
      return h('i', { className: i % 2 ? 'odd' : '', title: `${name}: ${a} to ${b} million years ago`, style: { left: `${l}px`, width: `${Math.max(0, r - l)}px` } }, r - l > name.length * 6.6 + 6 ? name : '');
    }) : [];
    this.axis.classList.toggle('bare', !bands.length);
    this.axis.replaceChildren(h('b', this.#tree.earth ? 'Real animals, real dates' : 'As this world has grown it'), ...bands, ...ticks);
  }
  #trail() {
    const out = [];
    for (let u = this.#picked ?? this.#focus; u; u = u.up) out.unshift(u);
    return out.map((n, i) => [i > 0 && h('span', { 'aria-hidden': 'true' }, '›'), h('button', { 'aria-current': n === this.#picked ? 'true' : null, onclick: () => this.#enter(n) }, n.name)]).flat().filter(Boolean);
  }
  /** Its lifetime in words. */
  #span(n) {
    const phase = this.#stats().phase;
    const since = n.fresh || !this.#tree.earth ? n.born !== undefined && phase >= 3 && n.from < 0.02 ? `since ${date(n.born, phase).toLowerCase()}` : `for ${years(n.from)}` : `for ${years(n.from)}`;
    if (n.state === 'living') return `alive, ${since}`;
    if (n.state === 'gone') return n.gone && phase >= 3 && n.to < 0.02 ? `lost in ${date(n.gone, phase).toLowerCase()}` : `lost ${years(n.to)} ago`;
    return `extinct, lived from ${years(n.from)} to ${years(n.to)} ago`;
  }
  #detail() {
    const n = this.#picked ?? this.#focus ?? this.#tree.roots[0];
    const { earth } = this.#tree;
    const parted = n.up && (n.made ? `${n.how === 'built, not born' ? 'Built' : 'Grown'} by ${inside(n.up.name)}` : `Parted from ${inside(n.up.name)} ${n.from < 0.001 ? 'just now' : `${years(n.from)} ago`}`);
    const c = n.climate;
    const spot = n.state === 'living' && n.share > 0 ? n.place : null;
    const rows = [
      ['Now', n.state === 'living' ? 'Alive' : n.state === 'gone' ? 'Lost during the game' : 'Extinct'],
      n.state !== 'living' && n.to > 0 && ['Last seen', n.gone && n.to < 0.02 && this.#stats().phase >= 3 ? date(n.gone, this.#stats().phase) : `${years(n.to)} ago`],
      n.fate && n.state !== 'living' && ['What happened', n.heir ? `${n.fate} by ${inside(n.heir.name)}` : n.fate],
      n.how && !n.made && ['Set apart', n.how[0].toUpperCase() + n.how.slice(1)],
      n.kg && ['Body', weight(n.kg)],
      c && Number.isFinite(c.t) && n.clade !== 0 && ['Used to', `${Math.round(c.t)} °C${c.wet > 1 ? `, ${short(Math.round(c.wet / 10) * 10)} mm of rain` : ''}`],
      n.share > 0 && ['Holds', n.share < 0.001 ? 'A corner of the globe' : `${pct(n.share, 1)} of the globe`],
      n.grade > 0 && n.share > 0 && ['Stage', this.#cat.grades[n.grade]],
      n.kids.length > 0 && ['Branches', `${n.size - 1}, of which ${n.alive - (n.state === 'living' ? 1 : 0)} live`],
    ].filter(Boolean);
    this.card.hidden = false;
    this.card.replaceChildren(
      face(n, 'portrait'), h('h3', n.name), n.also ? h('p.dim', n.also) : '', n.note ? h('p', n.note) : '', parted ? h('p', `${parted}.`) : '',
      h('dl.facts', rows.map(([k, v]) => h('div', h('dt', k), h('dd', v)))),
      h('div.do', spot && h('button.primary', { onclick: () => { this.close(); this.#go(...spot); } }, 'Show on the map'), n.kids.length > 0 && n !== this.#focus && h('button', { onclick: () => this.#enter(n) }, 'This branch alone')),
      n.kids.length ? h('section', h('h4', earth || n.clade ? 'What grew from it' : 'Next'), h('div.kids', n.kids.slice(0, 18).map((k) => h('button', { className: k.alive ? '' : 'dead', title: `${k.name}: ${this.#span(k)}`, onclick: () => this.#reveal(k) }, face(k, 'kid'), h('span', k.name)))), n.kids.length > 18 && h('p.dim', `and ${n.kids.length - 18} more`)) : '');
  }
}
