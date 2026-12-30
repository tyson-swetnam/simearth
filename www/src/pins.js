// Pins over the map: who lives where. They are real buttons, so they can be reached from the keyboard.
import { h, people } from './dom.js';
import { creature, portrait } from './art.js';

const MOST = 26;
export class Pins {
  #box;
  #life = [];
  #folk = [];
  #open;
  #wheel;

  /** @param open called with a longitude and latitude when a pin is chosen */
  constructor(box, open, wheel) {
    this.#box = box;
    this.#open = open;
    box.addEventListener('wheel', wheel, { passive: false });
  }
  clear() { this.#life = []; this.#folk = []; this.#box.replaceChildren(); }

  /** Animals, from the simulation: [{ clade, grade, lon, lat }]. A pin whose animal is still there stays put. */
  life(cat, list, known) {
    for (const p of list) known(p.kind);
    const old = this.#life;
    this.#life = list.slice(0, 60).map((p) => {
      const near = old.find((o) => o.clade === p.clade && o.kind?.id === p.kind?.id && o.grade === p.grade && !o.kept && Math.abs(o.lon - p.lon) < 14 && Math.abs(o.lat - p.lat) < 10);
      if (near) { near.kept = true; return near; }
      const c = cat.clades[p.clade];
      const name = p.kind?.name ?? c.name;
      const el = h('button.pin.life', { 'aria-label': `${name}, ${cat.grades[p.grade]?.toLowerCase() ?? ''}. Go there`, style: { '--hue': c.color } },
        p.kind ? creature(cat, p.kind) : portrait(p.clade, p.grade), h('span', h('b', name), h('small', p.kind ? c.name : cat.grades[p.grade])));
      return this.#add({ ...p, el, wide: 40, high: 50 });
    });
    for (const o of old) if (!o.kept) o.el.remove();
    for (const p of this.#life) p.kept = false;
  }
  /** Nations, from the planet's own numbers. */
  folk(cat, list) {
    const old = new Map(this.#folk.map((p) => [p.key, p]));
    this.#folk = [...list].sort((a, b) => b.pop - a.pop).map((n) => {
      const age = Math.min(8, Math.floor(n.tech));
      const state = n.purge ? 'killing' : n.war ? 'at war' : n.want > 0.45 && n.lack ? `short of ${n.lack}` : '';
      const key = `${n.id} ${n.name} ${n.clade} ${age} ${state}`;
      const had = old.get(key);
      if (had) { old.delete(key); had.lon = n.lon; had.lat = n.lat; had.tip.textContent = `${cat.clades[n.clade].name}, ${people(n.pop)}`; return had; }
      const tip = h('small', `${cat.clades[n.clade].name}, ${people(n.pop)}`);
      const el = h('button.pin.folk', { className: `pin folk${n.war ? ' war' : ''}`, 'aria-label': `${n.name}, ${cat.clades[n.clade].name}, ${cat.ages[age]}${state && `, ${state}`}. Go there`, style: { '--hue': cat.nations[n.id % 12] } },
        portrait(n.clade, 6, n.tech), h('span', h('b', n.name), h('small', state || cat.ages[age]), tip));
      return this.#add({ key, el, tip, lon: n.lon, lat: n.lat, wide: 116, high: 52 });
    });
    for (const o of old.values()) o.el.remove();
  }
  #add(p) {
    p.el.addEventListener('click', () => this.#open(p.lon, p.lat));
    p.el.hidden = true;
    this.#box.append(p.el);
    return p;
  }

  /** Put every pin where its place is now, leaving out those that would cover another. */
  draw(view, ratio, show) {
    const all = [...(show.folk ? this.#folk : []), ...(show.life ? this.#life : [])];
    if (!show.folk) for (const p of this.#folk) p.el.hidden = true;
    if (!show.life) for (const p of this.#life) p.el.hidden = true;
    if (!all.length) return;
    const at = view.place(new Float32Array(all.flatMap((p) => [p.lon, p.lat])));
    const taken = [];
    let n = 0;
    all.forEach((p, i) => {
      const x = at[i * 2] / ratio;
      const y = at[i * 2 + 1] / ratio;
      const box = [x - 20, y - p.high, x - 20 + p.wide, y];
      // A pin already up gets a little leeway, so that two neighbours do not take turns blinking.
      const slack = p.el.hidden ? 0 : 7;
      const ok = Number.isFinite(x) && x > 0 && y > 40 && x < innerWidth && y < innerHeight && n < MOST
        && !taken.some((b) => b[0] < box[2] - slack && b[2] - slack > box[0] && b[1] < box[3] - slack && b[3] - slack > box[1]);
      p.el.hidden = !ok;
      if (!ok) return;
      n++;
      taken.push(box);
      p.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    });
  }
}
