import { KINDS } from '../src/culture.js';
import { drawTown } from '../src/cities.js';
const ask = new URLSearchParams(location.search);
const show = ask.get('show') ?? 'towns';
const flags = ['#e34948', '#2a78d6', '#1baf7a', '#eda100', '#8a5fc0', '#eb6834', '#4fb3bf', '#c94f8a', '#7f9f3f', '#b08a5a', '#5f6fc0', '#d9c04f'];
const c = document.getElementById('c');
const g = c.getContext('2d');
const dpr = devicePixelRatio;
const cell = +(ask.get('cell') ?? 96);
const sheet = (cols, rows, draw) => {
  c.width = cols * cell * dpr; c.height = rows * cell * dpr; c.style.width = `${cols * cell}px`;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { g.save(); g.scale(dpr, dpr); g.translate((x + 0.5) * cell, (y + 0.5) * cell); draw(x, y); g.restore(); }
};
const town = (o) => { g.scale(cell * 0.4, cell * 0.4); drawTown(g, { flag: flags[(o.nation ?? 0) % 12], ...o }); };
if (show === 'towns') sheet(12, 4, (x, y) => { const k = (y >> 1) * 12 + x; town({ clade: KINDS[k], nation: k % 4, n: y % 2 ? 38 : 20, band: y % 2 ? 3 : 1 }); });
if (show === 'nations') sheet(12, 5, (x, y) => town({ clade: +(ask.get('clade') ?? 11), nation: x, n: [6, 16, 26, 40, 48][y], band: y, capital: x % 3 === 0 }));
if (show === 'night') sheet(12, 2, (x, y) => town({ clade: KINDS[y * 12 + x], nation: x, n: 34, band: 3, night: 2 }));
if (show === 'space') { const { gallery } = await import('../src/hulls.js'); gallery(sheet, g, cell, flags, ask.get('part') ?? 'arks'); }
document.title = 'ready';
