// Check the drawings against the manifest and the guide, and draw a contact sheet.
//   node art/check.mjs [set] [sheet.png]
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const { sets } = JSON.parse(readFileSync(here('manifest.json'), 'utf8'));
const inks = new Set(readFileSync(here('ART.md'), 'utf8').match(/#[0-9a-f]{6}/g));
const [only, sheet] = process.argv.slice(2);
let bad = 0;
const cards = [];
for (const s of sets) {
  if (only && s.key !== only) continue;
  const dir = here(`../public/art/${s.key}`);
  const known = new Set(s.items.map((x) => `${x.key}.svg`));
  for (const f of existsSync(dir) ? readdirSync(dir) : []) if (!known.has(f)) { bad++; console.log(`${s.key}/${f}: not in the manifest`); }
  for (const x of s.items) {
    const file = `${dir}/${x.key}.svg`;
    const no = (why) => { bad++; console.log(`${s.key}/${x.key}: ${why}`); };
    if (!existsSync(file)) { no('missing'); continue; }
    const t = readFileSync(file, 'utf8');
    if (t.length > 14 * 1024) no(`${(t.length / 1024).toFixed(1)} KB, over 14`);
    if (!t.includes(`viewBox="0 0 ${s.size.join(' ')}"`)) no(`viewBox should be 0 0 ${s.size.join(' ')}`);
    if (!/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(t)) no('should start with <svg xmlns="http://www.w3.org/2000/svg"');
    const tag = t.match(/<(text|image|filter|script|style|foreignObject|animate\w*|set)\b/);
    if (tag) no(`uses <${tag[1]}>`);
    if (/(href|src)="(?!#)|url\((?!#)|\son\w+=/.test(t)) no('links outside itself');
    const odd = [...new Set((t.replace(/url\(#[^)]*\)|href="#[^"]*"/g, '').match(/#[0-9a-fA-F]{3,8}\b/g) ?? []))].filter((c) => !inks.has(c.toLowerCase()));
    if (odd.length) no(`inks not in the guide: ${odd.join(' ')}`);
    const named = t.match(/(?:fill|stroke|stop-color)="(?!none|url|#)([^"]+)"/);
    if (named) no(`write inks as hex, not "${named[1]}"`);
    cards.push({ name: `${s.key}/${x.key}`, w: s.size[0], h: s.size[1], src: `data:image/svg+xml;base64,${Buffer.from(t).toString('base64')}` });
  }
}
let chromium = null;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
if (!chromium) console.log('Playwright is not here, so no contact sheet, and nobody has checked that every file parses.');
if (chromium && cards.length) {
  const out = sheet ?? `${tmpdir()}/art-${only ?? 'all'}.png`;
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1300, height: 600 } });
  await p.setContent(`<body style="margin:8px;background:#17191d;color:#ece7db;font:12px sans-serif;display:flex;flex-wrap:wrap;gap:10px">${cards.map((c) => {
    const w = c.w > 300 ? 312 : 178;
    return `<div style="width:${w}px"><img style="width:100%;display:block" src="${c.src}"><img style="width:${c.w > 300 ? 72 : 40}px;margin-top:4px" src="${c.src}"> ${c.name}</div>`;
  }).join('')}`);
  const broken = await p.evaluate(async () => { const im = [...document.images]; await Promise.all(im.map((i) => i.decode().catch(() => {}))); return im.filter((i) => !i.naturalWidth).map((i) => i.parentNode.textContent.trim()); });
  for (const n of new Set(broken)) { bad++; console.log(`${n}: does not parse as SVG`); }
  await p.screenshot({ path: out, fullPage: true });
  await b.close();
  console.log(`contact sheet: ${out}`);
}
console.log(bad ? `${bad} problems` : `${cards.length} pictures, all good`);
process.exitCode = bad ? 1 : 0;
