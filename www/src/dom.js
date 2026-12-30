/** Small helper: h('button.primary', { onclick }, 'Save', child, …). */
export function h(spec, attrs, ...kids) {
  const [tag, ...cls] = spec.split('.');
  const el = document.createElement(tag || 'div');
  if (cls.length) el.className = cls.join(' ');
  if (attrs && (attrs instanceof Node || typeof attrs !== 'object' || Array.isArray(attrs))) {
    kids.unshift(attrs);
    attrs = null;
  }
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (k.startsWith('aria-') && v !== null && v !== undefined) { el.setAttribute(k, String(v)); continue; }
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k in el && k !== 'list' && k !== 'form') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(3).filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}
/** Put these in a box in place of what it held, leaving out what is not there; the browser itself would write "undefined". */
export const fill = (box, ...kids) => box.replaceChildren(...kids.flat(3).filter((x) => x !== null && x !== undefined && x !== false));
const NS = 'http://www.w3.org/2000/svg';
export function svg(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) el.setAttribute(k, v);
  el.append(...kids.flat(2).filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}

const PATHS = {
  look: 'M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13ZM15.5 15.5 20 20',
  ground: 'M3 19 9 8l4 6 2.5-3.500L21 19ZM9 8l1.500-3',
  sky: 'M14 5a5 5 0 1 0 5 5M4 20 10.500 13.500M15 4l1 2.500L18.500 7.500 16 8.500 15 11l-1-2.500L11.500 7.500 14 6.500Z',
  life: 'M12 21V11M12 13C12 8 8 6 4 6c0 5 3 7 8 7M12 11c0-5 3.500-8 8-8 0 5.500-3 8-8 8',
  people: 'M4 20v-8l4-3v11M8 20V6l4-3 4 3v14M16 20v-9l4 3v6M3 20h18M11 9h2M11 13h2',
  works: 'M4 20h16M6 20V10h4v10M8 10V6M8 6c0-2 3-2 3-4M14 20v-7h5v7M16.500 13V9',
  play: 'M8 5v14l11-7Z',
  pause: 'M8 5v14M16 5v14',
  step: 'M6 5v14l9-7ZM18 5v14',
  layers: 'M12 3 3 8l9 5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5',
  sound: 'M4 10v4h3l5 4V6l-5 4ZM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11',
  mute: 'M4 10v4h3l5 4V6l-5 4ZM16 10l4 4M20 10l-4 4',
  save: 'M5 4h11l3 3v13H5ZM8 4v5h7V4M8 20v-6h8v6',
  planet: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM4 12h16M12 4c3 3 3 13 0 16M12 4c-3 3-3 13 0 16',
  close: 'M6 6l12 12M18 6 6 18',
  fold: 'M5 5l6 6M11 6v5H6M19 19l-6-6M13 18v-5h5',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  levers: 'M7 4v16M12 4v16M17 4v16M5 9h4M10 15h4M15 7h4',
  report: 'M5 4h14v16H5ZM8 8h8M8 12h8M8 16h5',
  history: 'M4 19h16M4 15l4-5 4 3 4-7 4 4',
  voices: 'M4 5h16v11h-9l-4 4v-4H4ZM8 9h8M8 12h5',
  tree: 'M12 21v-6M12 15c0-4-6-2-6-7M12 15c0-4 6-2 6-7M12 15V8M4 8a2 2 0 1 0 4 0 2 2 0 1 0-4 0M16 8a2 2 0 1 0 4 0 2 2 0 1 0-4 0M10 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  log: 'M5 6h14M5 11h14M5 16h9',
  tilt: 'M4 16l8-4 8 4-8 4ZM12 12V4M9 7l3-3 3 3',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M5.600 18.400l2.100-2.100M16.300 7.700l2.100-2.100',
  help: 'M9 9a3 3 0 1 1 4 2.800c-.8.4-1 1-1 2.200M12 17.500v.1',
};
export const icon = (name) =>
  svg('svg', { viewBox: '0 0 24 24', width: 20, height: 20, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' },
    svg('path', { d: PATHS[name] }));

// ---------- numbers ----------
/** A place on the globe in words: 30° N, 45° E. */
export const spot = (lon, lat) => `${Math.abs(Math.round(lat))}° ${lat < 0 ? 'S' : 'N'}, ${Math.abs(Math.round(lon))}° ${lon < 0 ? 'W' : 'E'}`;
const SI = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
export function short(v, digits = 3) {
  if (v === null || v === undefined || !Number.isFinite(v)) return '–';
  const a = Math.abs(v);
  if (a >= 10000) for (const [k, s] of SI) if (a >= k) return `${Number((v / k).toPrecision(digits))}${s}`;
  if (a !== 0 && a < 0.001) return v.toExponential(1).replace('e-', '×10⁻').replace(/⁻(\d+)/, (_, n) => `⁻${[...n].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]).join('')}`);
  return Number(v.toPrecision(digits)).toLocaleString('en-US', { maximumFractionDigits: 4 });
}
export const pct = (v, d = 0) => (Number.isFinite(v) ? `${(v * 100).toFixed(d)}%` : '–');
/** People are simulated in millions. */
export const people = (m) => (m > 0 ? short(m * 1e6) : 'none');

/** Phases three and up start on a whole half-million, so years count from there. Dates: ages of the planet while time runs in ages, then calendar years. */
/** Year from which human time is counted; set whenever the planet reports it. */
export const clock = { era: 0 };
export function date(year, phase, era = clock.era) {
  if (phase >= 3 && year >= era) return `Year ${Math.floor(year - era + 1e-3).toLocaleString('en-US')}`;
  const my = year / 1e6;
  return my < 1000 ? `${Math.round(my).toLocaleString('en-US')} million yr` : `${(my / 1000).toFixed(phase >= 3 ? 4 : 3)} billion yr`;
}
export const step = (years) => (years >= 1e6 ? `${short(years / 1e6)} million years` : years < 0.15 ? 'a month' : years < 1 ? `${Math.round(years * 12)} months` : years === 1 ? 'a year' : `${short(years)} years`);
