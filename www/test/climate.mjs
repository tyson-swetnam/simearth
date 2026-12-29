// The climate is written twice: in Rust (crates/core/src/climate.rs) and as a compute shader
// (crates/web/src/climate.wgsl). This runs both from the same moment on every world and fails if
// they part. It uses the built www/pkg, so run `npm run wasm` first. No screen is needed.
//
//   node test/climate.mjs
//
// It runs on Chromium's software graphics card. A real one may round a little differently.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const { chromium } = createRequire(import.meta.url)('playwright');
const pkg = new URL('../pkg/', import.meta.url);
const server = createServer(async (q, r) => {
  if (q.url === '/') { r.setHeader('content-type', 'text/html'); r.end('<!doctype html><title>climate</title>'); return; }
  try {
    const body = await readFile(new URL(q.url.replace(/[^\w.]/g, ''), pkg));
    r.setHeader('content-type', q.url.endsWith('.wasm') ? 'application/wasm' : 'text/javascript');
    r.end(body);
  } catch { r.statusCode = 404; r.end(); }
}).listen(0, '127.0.0.1');
await new Promise((ok) => server.once('listening', ok));

// The largest gap allowed in any one cell: °C, °C, mbar, mm a year. The Rust side reads vapour
// pressure from a table and the shader works it out, so they agree closely but not to the last digit.
// These are three to ten times the worst gap seen, and far below anything a player could notice.
const ONE = { air: 0.006, sea: 0.005, vapour: 0.02, rain: 3 };
const MANY = { air: 0.06, sea: 0.06, vapour: 0.02, rain: 12 };
const TURNED = { greenhouse: 1.3, cloud_formation: 0.7, cloud_albedo: 1.25, rainfall: 1.6, sea_air: 0.6, surface_albedo: 0.9 };
const CASES = [
  ...['First Light', 'Earth', 'Mars', 'Venus', 'Sirocco', 'Rime', 'Petalworld'].map((name, preset) => ({ name, preset, width: 256, long: preset ? 40 : 10 })),
  // Steam over molten rock magnifies any difference, as weather does: nudge the Rust version by a
  // ten-thousandth of a degree and in forty steps it is a degree away from itself. So the young
  // world is compared over ten steps, before that says more than the arithmetic.
  // Most levers rest at 1, which would hide a mix-up between them.
  { name: 'Earth with its levers turned', preset: 1, width: 256, long: 40, levers: TURNED },
  { name: 'Earth on a 512 grid', preset: 1, width: 512, long: 40 },
];

let failed = 0;
const check = (name, ok, more = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${more && `  ${more}`}`);
};
const browser = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/favicon|404/.test(m.text()) && errors.push(m.text()));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.evaluate(async () => {
    window.game = await import('/tellurion_web.js');
    await game.default();
    window.levers = JSON.parse(game.catalogue()).levers.map((l) => l.key);
  });
  for (const c of CASES) {
    const [one, many] = await page.evaluate(async (c) => {
      const s = new game.Sim(c.preset, 5, c.width);
      for (const [k, v] of Object.entries(c.levers ?? {})) {
        if (!levers.includes(k)) throw new Error(`No lever called ${k}`);
        s.set_lever(levers.indexOf(k), v);
      }
      for (let i = 0; i < 3; i++) await s.tick();
      const out = [JSON.parse(await s.climate_gap(1)), JSON.parse(await s.climate_gap(c.long))];
      s.free();
      return out;
    }, c);
    for (const [gaps, limit, when] of [[one, ONE, 'after one step'], [many, MANY, `after ${c.long}`]]) {
      // A gap that is not a number arrives as null.
      const bad = gaps.filter((g) => g.max === null || !(g.max <= limit[g.name]));
      const tell = (g) => `${g.name} ${g.max === null ? 'is not a number' : +g.max.toPrecision(2)}`;
      check(`${c.name}, ${when}`, bad.length === 0, bad.length ? bad.map((g) => `${tell(g)} (at most ${limit[g.name]}) in row ${g.row}: processor ${g.cpu}, graphics card ${g.gpu}`).join('; ') : gaps.map(tell).join(', '));
      if (limit === MANY && !gaps.some((g) => g.moved > 0.1)) check(`${c.name} had weather to compare`, false);
    }
  }
  // The same thing the way the game does it, a whole tick at a time.
  const [cpu, gpu, on] = await page.evaluate(async () => {
    const [a, b] = [new game.Sim(1, 5, 256), new game.Sim(1, 5, 256)];
    await b.use_gpu(true);
    for (let i = 0; i < 8; i++) { await a.tick(); await b.tick(); }
    return [JSON.parse(a.stats()).temp, JSON.parse(b.stats()).temp, b.gpu_on()];
  });
  check('whole ticks stay on the graphics card', on);
  check('and give the same mean temperature', Math.abs(cpu - gpu) < 0.05, `${cpu.toFixed(3)} and ${gpu.toFixed(3)} °C`);
  check('no errors', errors.length === 0, errors.join('; '));
} catch (e) {
  check('ran to the end', false, e.message);
} finally {
  await browser.close();
  server.close();
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
