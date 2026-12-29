// Perform themes and effects into files, faster than real time, to listen to or measure.
//   node audio/render.mjs earth out.wav [seconds] ['{"flora":0.4}']
//   node audio/render.mjs stings/coal,actions/quake folder/      (or "stings", "actions", "touches", "calls")
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const [names, to, seconds = '60', state = '{}'] = process.argv.slice(2);
const root = fileURLToPath(new URL('../src/audio/', import.meta.url));
const server = createServer(async (q, r) => {
  if (q.url === '/') { r.setHeader('content-type', 'text/html'); r.end('<!doctype html><title>render</title>'); return; }
  try { const b = await readFile(root + q.url.replace(/[^\w.]/g, '')); r.setHeader('content-type', 'text/javascript'); r.end(b); } catch { r.statusCode = 404; r.end(); }
}).listen(0, '127.0.0.1');
await new Promise((ok) => server.once('listening', ok));
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch();
async function one(page, name, file) {
  const [pcm, took, long] = await page.evaluate(async ([name, seconds, state]) => {
    const { render } = await import('/render.js');
    const b = await render(name, seconds, state);
    const n = b.length;
    const out = new Int16Array(n * 2);
    const [l, r] = [b.getChannelData(0), b.getChannelData(1)];
    for (let i = 0; i < n; i++) { out[2 * i] = Math.max(-1, Math.min(1, l[i])) * 32767; out[2 * i + 1] = Math.max(-1, Math.min(1, r[i])) * 32767; }
    let s = '';
    const u = new Uint8Array(out.buffer);
    for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
    return [btoa(s), b.took, b.duration];
  }, [name, +seconds, JSON.parse(state)]);
  const data = Buffer.from(pcm, 'base64');
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22); head.writeUInt32LE(44100, 24); head.writeUInt32LE(176400, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34);
  head.write('data', 36); head.writeUInt32LE(data.length, 40);
  await writeFile(file, Buffer.concat([head, data]));
  console.log(`${name}: ${long.toFixed(1)} s of sound in ${took.toFixed(1)} s, ${Math.round(100 * took / long)}% of one core`);
}
try {
  const open = async () => {
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.error(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    return page;
  };
  const first = await open();
  const all = await first.evaluate(async () => (await import('/render.js')).everything());
  const queue = names.split(',').flatMap((n) => (all.includes(n) ? [n] : all.filter((x) => x.startsWith(`${n}/`))));
  if (!queue.length) throw new Error(`Nothing called ${names}. There are: ${all.join(' ')}`);
  const single = /\.wav$/.test(to);
  const work = async (page) => { for (let n; (n = queue.shift());) await one(page, n, single ? to : `${to.replace(/\/$/, '')}/${n.replace('/', '-')}.wav`); };
  await Promise.all([work(first), ...(queue.length > 3 ? [open().then(work), open().then(work)] : [])]);
} finally {
  await browser.close();
  server.close();
}
