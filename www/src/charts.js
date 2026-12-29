// Line charts over history: one axis each, shared crosshair, a table twin.
import { h, svg, short, date } from './dom.js';

export const HUES = ['#338ced', '#e76624', '#00a888', '#d28e05'];
const W = 340;
const H = 118;
const L = 44;
const R = 10;
const T = 8;
const B = 20;

const nice = (lo, hi, n = 3) => {
  const raw = (hi - lo) / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  const s = [1, 2, 2.5, 5, 10].find((k) => k * p >= raw) * p;
  const out = [];
  for (let v = Math.ceil(lo / s) * s; v <= hi + s * 1e-6; v += s) out.push(Math.abs(v) < s * 1e-6 ? 0 : v);
  return out;
};

const all = new Set();
function point(frac) {
  for (const c of all) if (c.root.isConnected) c.at(frac); else all.delete(c);
}

/**
 * rows: [{tick, year, phase, v0…}]; series: [{name, key, hue?}]; fmt formats a value.
 * `log` draws a logarithmic axis, `zero` keeps the baseline at zero.
 */
export function lineChart({ title, unit, rows, series, fmt = short, log = false, zero = false, max = null }) {
  const root = h('figure.chart');
  const ends = series.map((s) => rows.at(-1)?.[s.key]);
  const single = series.length === 1;
  root.append(h('figcaption', h('span', title), h('small', unit ?? ''), single ? h('b', fmt(ends[0])) : null));
  if (!single) {
    root.append(h('div.legend', series.map((s, i) => h('span', h('i', { style: { background: HUES[s.hue ?? i] } }), s.name))));
  }
  const good = (v) => Number.isFinite(v) && (!log || v > 0);
  const vals = rows.flatMap((r) => series.map((s) => r[s.key])).filter(good);
  if (rows.length < 2 || !vals.length) {
    root.append(h('p.empty', rows.length < 2 ? 'Nothing recorded yet. Let time run.' : 'None so far.'));
    return root;
  }
  let [lo, hi] = [Math.min(...vals), Math.max(...vals)];
  if (log) [lo, hi] = [Math.log10(lo), Math.log10(hi)];
  if (zero) lo = Math.min(lo, 0);
  if (hi - lo < (log ? 0.2 : Math.max(Math.abs(hi) * 0.02, 1e-9))) {
    const pad = log ? 0.15 : Math.max(Math.abs(hi) * 0.05, 1e-6);
    [lo, hi] = [zero ? lo : lo - pad, hi + pad];
  }
  const pad = (hi - lo) * 0.06;
  [lo, hi] = [zero && lo === 0 ? 0 : lo - pad, hi + pad];
  if (max !== null) hi = Math.min(hi, max);
  const t0 = rows[0].tick;
  const span = Math.max(rows.at(-1).tick - t0, 1);
  const x = (t) => L + ((t - t0) / span) * (W - L - R);
  const y = (v) => T + (1 - ((log ? Math.log10(v) : v) - lo) / (hi - lo)) * (H - T - B);

  let ticks = log ? [] : nice(lo, hi);
  if (log) {
    for (let e = Math.ceil(lo); e <= hi; e++) ticks.push(10 ** e);
    if (ticks.length < 2) ticks = nice(10 ** lo, 10 ** hi, 2).filter((v) => v > 0);
    while (ticks.length > 4) ticks = ticks.filter((_, i) => i % 2 === 0);
  }
  const plot = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${title}: latest ${series.map((s, i) => `${s.name} ${fmt(ends[i])}`).join(', ')} ${unit ?? ''}` });
  for (const v of ticks) {
    plot.append(svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'grid' }),
      svg('text', { x: L - 6, y: y(v) + 3.5, 'text-anchor': 'end' }, fmt(v)));
  }
  const last = rows.at(-1);
  plot.append(svg('text', { x: L, y: H - 5 }, date(rows[0].year, rows[0].phase)), svg('text', { x: W - R, y: H - 5, 'text-anchor': 'end' }, date(last.year, last.phase)));
  series.forEach((s, i) => {
    let d = '';
    let pen = false;
    for (const r of rows) {
      const v = r[s.key];
      if (!good(v)) { pen = false; continue; }
      d += `${pen ? 'L' : 'M'}${x(r.tick).toFixed(1)} ${y(v).toFixed(1)}`;
      pen = true;
    }
    plot.append(svg('path', { d, fill: 'none', stroke: HUES[s.hue ?? i], 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  });
  const cross = svg('line', { y1: T, y2: H - B, class: 'cross' });
  const dots = series.map((s, i) => svg('circle', { r: 4, fill: HUES[s.hue ?? i], class: 'dot' }));
  const hover = svg('g', { visibility: 'hidden' }, cross, dots);
  plot.append(hover);
  const tip = h('div.tip', { hidden: true });
  const box = h('div.plot', plot, tip);

  const me = {
    root,
    at(frac) {
      if (frac === null) {
        hover.setAttribute('visibility', 'hidden');
        tip.hidden = true;
        return;
      }
      const want = t0 + frac * span;
      let k = rows.findIndex((r) => r.tick >= want);
      if (k < 0) k = rows.length - 1;
      if (k > 0 && want - rows[k - 1].tick < rows[k].tick - want) k--;
      const r = rows[k];
      hover.setAttribute('visibility', 'visible');
      cross.setAttribute('x1', x(r.tick));
      cross.setAttribute('x2', x(r.tick));
      dots.forEach((dot, i) => {
        const v = r[series[i].key];
        dot.setAttribute('visibility', good(v) ? 'inherit' : 'hidden');
        if (good(v)) { dot.setAttribute('cx', x(r.tick)); dot.setAttribute('cy', y(v)); }
      });
      tip.replaceChildren(h('small', date(r.year, r.phase)), ...series.map((s, i) =>
        h('div', h('i', { style: { background: HUES[s.hue ?? i] } }), h('b', fmt(r[s.key])), single ? unit ?? '' : s.name)));
      tip.hidden = false;
      const f = x(r.tick) / W;
      tip.style.left = `${f * 100}%`;
      tip.classList.toggle('flip', f > 0.55);
    },
  };
  all.add(me);
  const move = (e) => {
    const b = plot.getBoundingClientRect();
    point(Math.min(1, Math.max(0, ((e.clientX - b.left) / b.width * W - L) / (W - L - R))));
  };
  box.addEventListener('pointermove', move);
  box.addEventListener('pointerdown', move);
  box.addEventListener('pointerleave', () => point(null));
  root.append(box);
  return root;
}

export function table(names, rows) {
  return h('div.tablebox', h('table', h('thead', h('tr', names.map((n) => h('th', n)))),
    h('tbody', rows.map((r) => h('tr', r.map((v) => h('td', { className: typeof v === 'number' ? 'num' : '' }, typeof v === 'number' ? short(v, 4) : v === null ? '–' : Array.isArray(v) ? v.map((x) => short(x)).join(', ') : String(v))))))));
}

/** Labelled bars from one baseline, for a single measure. `items`: [{name, value, color?, title?}] */
export function bars(items, fmt = short, top = Math.max(...items.map((i) => i.value), 1e-12)) {
  return h('div.bars', items.map((i) => h('div', { title: i.title ?? `${i.name}: ${fmt(i.value)}` },
    h('span', i.color ? h('i', { style: { background: i.color } }) : null, i.name),
    h('div.bar', h('div', { style: { width: `${Math.max(0, Math.min(1, i.value / top)) * 100}%` } })),
    h('b', fmt(i.value)))));
}

/** A year in one place: temperature above, rain below, from midwinter to midwinter. Two strips, each with its own scale. */
export function zoneYear(temps, rains) {
  const W = 260;
  const x = (i) => 6 + (i * (W - 12)) / 11;
  const [lo, hi] = [Math.min(...temps), Math.max(...temps)];
  const span = Math.max(6, hi - lo);
  const y = (t) => 50 - ((t - (lo + hi - span) / 2) / span) * 30;
  const most = Math.max(20, ...rains);
  const total = rains.reduce((a, b) => a + b, 0);
  const text = (tx, ty, s, end) => svg('text', { x: tx, y: ty, 'text-anchor': end ? 'end' : null }, s);
  return svg('svg', { class: 'year', viewBox: `0 0 ${W} 132`, role: 'img', 'aria-label': `Coldest month ${lo.toFixed(0)} °C, warmest ${hi.toFixed(0)} °C, ${Math.round(total)} mm of rain a year` },
    text(0, 10, `Temperature, ${lo.toFixed(0)} to ${hi.toFixed(0)} °C`),
    lo < 0 && hi > 0 && svg('line', { x1: 0, x2: W, y1: y(0), y2: y(0), stroke: '#4a4f59', 'stroke-dasharray': '2 3' }),
    lo < 0 && hi > 0 && y(0) > 22 && y(0) < 48 ? text(W, y(0) - 3, 'freezing', true) : null,
    svg('path', { d: temps.map((t, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(t).toFixed(1)}`).join(''), fill: 'none', stroke: '#f0a24a', 'stroke-width': 2, 'stroke-linejoin': 'round' }),
    temps.map((t, i) => svg('circle', { cx: x(i), cy: y(t), r: 7, fill: 'transparent' }, svg('title', {}, `Month ${i + 1} after midwinter: ${t.toFixed(1)} °C`))),
    text(0, 74, `Rain, ${Math.round(Math.min(...rains))} to ${Math.round(Math.max(...rains))} mm a month`),
    rains.map((r, i) => { const t = Math.max(1, (r / most) * 34); return svg('rect', { x: x(i) - 6, y: 116 - t, width: 12, height: t, rx: 2, fill: '#6fa8dc' }, svg('title', {}, `Month ${i + 1} after midwinter: ${Math.round(r)} mm`)); }),
    text(0, 130, 'midwinter'), svg('text', { x: W / 2, y: 130, 'text-anchor': 'middle' }, 'midsummer'), text(W, 130, 'midwinter', true));
}
