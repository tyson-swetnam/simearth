// Smoke test: plays the game in Chromium and checks the parts that only exist in a browser,
// WebGPU drawing, the DuckLake store, saving, branching, exporting. Needs Playwright.
//
//   npm run test                    (on a machine without a screen: xvfb-run npm run test)
//   npm run test -- map | store | voices | tree     (one part only; they can run side by side)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const half = process.argv[2];
const PORT = { map: 5378, voices: 5379, tree: 5380 }[half] ?? 5377;
const www = new URL('..', import.meta.url).pathname;
const bundled = existsSync(join(www, 'public/duckdb/index.json'));

const server = spawn('npx', ['vite', '--port', PORT, '--strictPort'], { cwd: www, detached: true, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((r) => { server.stdout.on('data', (d) => /Local/.test(d) && r()); setTimeout(r, 10000); });

let failed = 0;
const check = (name, ok, more = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `  ${JSON.stringify(more)}`}`);
};
const browser = await chromium.launch({
  channel: 'chromium', headless: false,
  args: ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan,VulkanFromANGLE,DefaultANGLEVulkan',
    '--use-angle=swiftshader', '--use-gl=angle', '--ignore-gpu-blocklist', '--disable-background-networking', '--disable-component-update'],
});
try {
  const page = await (await browser.newContext({ viewport: { width: 1000, height: 640 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(30000);
  await page.addInitScript(() => { window.calm = 2000; });
  let block = true;
  if (bundled) await page.route('**/*.duckdb_extension.wasm', (r) => (block ? r.abort() : r.continue()));

  const start = async () => { await page.goto(`http://localhost:${PORT}/`); await page.waitForSelector('.worlds .card'); };
  const begin = async (n) => { await page.click(`.card:nth-child(${n})`); await page.click('text=Begin'); await page.waitForFunction(() => window.game?.stats); await page.evaluate(() => game.send({ t: 'rate', rate: 0 })); };
  const step = async (n) => {
    const to = await page.evaluate(() => game.stats.tick) + n;
    await page.evaluate((n) => game.send({ t: 'step', n }), n);
    await page.waitForFunction((t) => game.stats.tick >= t, to);
  };
  // Buttons are pressed directly: Playwright waits for a still page, which software rendering is slow to give.
  const press = (sel, text) => page.evaluate(([s, t]) => [...document.querySelectorAll(s)].find((b) => b.textContent.includes(t)).click(), [sel, text]);

  if (!half || half === 'voices' || half === 'company') {
    // A stand-in for the browser's own model, which test browsers do not have: it remembers what it was asked and does as it is told.
    await page.addInitScript(() => {
      window.asked = [];
      window.answer = {};
      if (location.hash !== '#mind') { delete window.LanguageModel; return; }
      window.LanguageModel = {
        availability: async () => 'downloadable',
        create: async (o) => {
          const m = new EventTarget();
          o.monitor?.(m);
          m.dispatchEvent(Object.assign(new Event('downloadprogress'), { loaded: 0.5, total: 1 }));
          return { destroy() {}, clone: async () => ({ destroy() {}, promptStreaming: (text, { responseConstraint: shape, signal }) => new ReadableStream({ async start(out) {
            window.asked.push({ nature: o.initialPrompts[0].content, text, shape });
            if (window.answer === null) { out.error(new Error('no')); return; }
            const said = JSON.stringify({ say: 'I am <b>awake</b>.', ...Object.fromEntries(Object.entries(shape.properties).filter(([k]) => k !== 'say').map(([k, v]) => [k, v.enum ? v.enum[0] : true])), ...window.answer });
            // In pieces, as the real one does it. It can be told to stop half way and never go on.
            const half = said.length - 6;
            out.enqueue(said.slice(0, half));
            if (window.stuck) { signal.addEventListener('abort', () => { window.stopped = true; }); return; }
            out.enqueue(said.slice(half));
            out.close();
          } }) }) };
        },
      };
    });
    const panel = () => page.evaluate(() => game.voices.root.textContent);
    const tick = (n) => step(n).then(() => page.waitForTimeout(1500));
    const talk = () => page.evaluate(() => [...document.querySelectorAll('.talk li')].map((l) => `${l.className}: ${(l.querySelector('span') ?? l).textContent}`));
    const say = async (t) => {
      const before = (await talk()).length;
      await page.evaluate((t) => { const f = document.querySelector('.say'); f.querySelector('input').value = t; f.requestSubmit(); }, t);
      await page.waitForFunction((n) => document.querySelectorAll('.talk li').length >= n + 2, before);
    };
    const open = async (hash, who, world = 2) => {
      await page.goto('about:blank');
      await page.goto(`http://localhost:${PORT}/${hash}`);
      await page.waitForSelector('.worlds .card');
      await begin(world);
      await press('#tabs button', 'Voices');
      await press('.voices .chips button', who);
      await page.waitForFunction((w) => (w === 'Both' ? game.stats.others.every((o) => o.here) : game.stats.others[w === 'Wick' ? 0 : 1].here), who);
      await page.waitForTimeout(600);
    };
    if (half !== 'company') {
    await open('#mind', 'Both');
    check('a model is not fetched unasked', /22 GB/.test(await panel()) && !(await page.evaluate(() => asked.length)), await panel());
    await press('.voices button', 'Give them minds');
    await page.waitForFunction(() => asked.length && /is running here: 1 answer/.test(game.voices.root.textContent));
    check('a mind that wakes says something at once, and the panel counts it', await page.evaluate(() => /Gemini Nano/.test(document.querySelector('.talk li:last-child small')?.textContent)), await panel());
    await press('.face', 'Wick');
    await page.evaluate(() => { window.answer = { do: 'nothing' }; });
    await say('How are we doing?');
    const first = await page.evaluate(() => asked.find((a) => /How are we doing/.test(a.text)) ?? asked.at(-1));
    check('Wick is told the state of the planet and answers', (await talk()).at(-1) === 'wick: I am <b>awake</b>.' && /You are Wick/.test(first.nature) && /Mean temperature/.test(first.text) && /How are we doing/.test(first.text) && !/undefined|NaN|null/.test(first.text), [await talk(), first]);
    await page.evaluate(() => { window.answer = {}; });
    await say('Please plant some trees.');
    const told = await page.evaluate(() => asked.findLast((a) => /plant some trees\.\"/.test(a.text)));
    check('the model chooses before it speaks, and is told what it was asked to do', Object.keys(told.shape.properties).at(-1) === 'say' && told.shape.properties.do.enum.join() === 'plant a forest', told);
    const lines = () => page.evaluate(() => [...document.querySelectorAll('.talk li.wick:not(.deed):not(.musing), .talk li.cinder:not(.deed):not(.musing)')].map((l) => l.querySelector('small').textContent));
    let n = (await lines()).length;
    await press('.voices .chips button', 'Help me now');
    await page.waitForFunction((n) => document.querySelectorAll('.talk li.wick:not(.deed):not(.musing), .talk li.cinder:not(.deed):not(.musing)').length > n, n);
    check('the help button is answered by the model, not the script', /Gemini Nano/.test((await lines()).at(-1)), await lines());
    const comets = await page.evaluate(() => { window.answer = { do: 'nothing' }; return game.stats.others[0].acts; });
    await say('The ocean is lovely.');
    check('a word is not an order when there is a mind to understand it', await page.evaluate((c) => game.stats.others[0].acts === c && asked.at(-1).shape.properties.do.enum.length > 5, comets), await talk());
    await press('.tongue button', 'Test Gemini Nano').catch(async () => { await page.evaluate(() => { document.querySelector('.tongue details').open = true; }); await press('.tongue button', 'Test Gemini Nano'); });
    await page.waitForFunction(() => /Copy the report/.test(document.querySelector('.exam').textContent));
    const exam = await page.evaluate(() => document.querySelector('.exam pre').textContent);
    check('the model can be tested, and the report says what came of it', (exam.match(/^(PASS|FAIL)/gm) ?? []).length === 5 && /PASS {2}Wick returns a greeting/.test(exam) && /FAIL {2}Wick answers a question/.test(exam) && !/undefined|NaN/.test(exam), exam);
    await press('.exam button', 'Close');
    await press('.face', 'Cinder');
    await page.evaluate(() => { window.answer = { peace: true }; });
    await say('Nice weather.');
    await tick(1);
    const calm = await page.evaluate(() => game.stats.others[1].peace);
    const had = await page.evaluate(() => game.stats.flux);
    await say('I will pay you for peace.');
    await tick(1);
    check('Cinder can be talked into peace, for a price, and not by accident', calm === 0 && await page.evaluate((had) => game.stats.others[1].peace > 0 && game.stats.flux < had - 90, had), [calm, had]);
    await page.evaluate(() => { window.answer = {}; window.asked = []; });
    for (let i = 0; i < 14 && !(await page.evaluate(() => asked.some((a) => /your turn/.test(a.text)))); i++) await tick(20);
    const turn = await page.evaluate(() => asked.find((a) => /your turn/.test(a.text)));
    check('the model picks its move from a list the game wrote', turn?.shape.properties.move.enum.length > 1 && turn.shape.required.includes('move'), turn);
    // A turn of their own that never ends: its words show as they come, and the player can still speak.
    await page.evaluate(() => { window.stuck = true; window.asked = []; });
    for (let i = 0; i < 20 && !(await page.evaluate(() => asked.some((a) => /your turn/.test(a.text)))); i++) await tick(20);
    check('words show while they are being written', await page.evaluate(() => /^I am <b>awake/.test(document.querySelector('.talk li.musing span')?.textContent)), await talk());
    await press('.face', 'Wick');
    await page.evaluate(() => { window.stuck = false; window.answer = { do: 'nothing', say: 'I hear you.' }; });
    n = (await lines()).length;
    await page.evaluate(() => { const f = document.querySelector('.say'); f.querySelector('input').value = 'Good evening.'; f.requestSubmit(); });
    await page.waitForFunction(() => [...document.querySelectorAll('.talk li.wick:not(.musing) span')].some((x) => x.textContent === 'I hear you.'), null, { timeout: 8000 }).catch(() => {});
    check('the player is heard even while one of them is thinking', await page.evaluate(() => !!window.stopped && !document.querySelector('.musing')) && (await talk()).at(-1) === 'wick: I hear you.', await talk());
    await page.evaluate(() => { window.answer = null; });
    for (let i = 0; i < 3; i++) await say('Are you there?').catch(() => {});
    await page.waitForFunction(() => /Try again/.test(game.voices.root.textContent)).catch(() => {});
    check('a model that stops answering hands over to the script', /stopped answering/.test(await panel()) && (await talk()).some((t) => t.startsWith('wick: ')), await panel());
    }
    if (half !== 'voices') {
    await open('', 'Both');
    check('without a model the panel says so', /No language model/.test(await panel()) && /short script/.test(await panel()), await panel());
    await press('.voices .chips button', 'What should I do?');
    await page.waitForFunction(() => document.querySelector('.talk li.wick'));
    check('Wick still gives advice, marked as script', (await talk()).some((t) => t.startsWith('wick: ') && t.length > 20) && await page.evaluate(() => [...document.querySelectorAll('.talk li.wick small')].every((s) => s.textContent === 'script')), await talk());
    await press('.face', 'Wick');
    await say('Please plant some trees.');
    for (let i = 0; i < 8 && !(await page.evaluate(() => game.stats.others[0].acts)); i++) await tick(4);
    check('and does as it is asked, and shows where', await page.evaluate(() => game.stats.others[0].acts > 0 && !!document.querySelector('.talk li.deed.wick button')), await talk());
    for (let i = 0; i < 14 && !(await page.evaluate(() => game.stats.others[1].acts)); i++) await tick(20);
    check('Cinder makes trouble', await page.evaluate(() => game.stats.others[1].acts > 0) && (await talk()).some((t) => t.startsWith('cinder: ')), await talk());

    // Petalworld has no animals or forests, only two flowers, and the card for a place shows them.
    await page.goto('about:blank');
    await start();
    await begin(7);
    await step(120);
    const flowers = await page.evaluate(async () => {
      for (let lat = -60; lat <= 60; lat += 10) for (let lon = -180; lon < 180; lon += 20) {
        await game.look(lon, lat);
        const box = document.getElementById('place');
        if (/meadow/.test(box.querySelector('h3').textContent)) return { name: box.querySelector('h3').textContent, art: [...box.querySelectorAll('img')].map((i) => i.src.split('/').pop()), says: box.textContent };
      }
      return { name: 'no flowers anywhere', art: [], says: '' };
    });
    check('a flower on Petalworld has its picture', /meadow-/.test(flowers.art[0]) && flowers.art.includes('petal-dark.svg') && flowers.art.includes('petal-pale.svg') && !/undefined|NaN|Woodland/.test(flowers.says), flowers);

    // A world to be made over: a road of its own, moons that stay, and a friend who knows the way.
    await open('', 'Wick', 3);
    const flux = await page.evaluate(() => game.stats.flux);
    check('Mars has a goal of its own', await page.evaluate(() => /Thicken the air/.test(game.ui.aim.textContent) && /1 of 6/.test(game.ui.aim.textContent)), await page.evaluate(() => game.ui.aim.textContent));
    await step(30);
    check('Phobos is still there after a while', await page.evaluate(() => game.stats.moons.map((m) => m.name).join()) === 'Phobos,Deimos', await page.evaluate(() => game.stats.moons));
    await press('.voices .chips button', 'What should I do?');
    await page.waitForSelector('.talk .clue button');
    await press('.talk .clue button', 'Set these levers');
    await tick(1);
    check('Wick knows the guide, and its levers can be set from the card', await page.evaluate(() => game.stats.levers[game.cat.levers.findIndex((l) => l.key === 'greenhouse')]) > 1.5 && await page.evaluate(() => game.stats.flux) < flux, await talk());
    await press('.talk .clue button', 'Read the whole guide');
    check('the whole guide opens', await page.evaluate(() => { const d = document.getElementById('dialog'); const ok = d.open && /Mars/.test(d.textContent) && !/undefined|\*\*/.test(d.textContent); d.close(); return ok; }));
    }
  }

  if (!half || half === 'map') {
    block = false;
    await start();
    await begin(2);
    // Peoples show on the map, and what happens to them can be followed to where it happened.
    await page.evaluate(() => { new MutationObserver((l) => { for (const m of l) for (const t of m.addedNodes) if (t.matches?.('.goes')) window.told ??= t; }).observe(document.getElementById('toasts'), { childList: true }); });
    for (let i = 0; i < 8 && !(await page.evaluate(() => !!window.told)); i++) await step(12);
    const roads = () => page.evaluate(() => game.atlas.roads.length);
    for (let i = 0; i < 12 && (await roads()) < 4; i++) { await step(12); await page.waitForTimeout(1200); }
    check('towns are drawn with roads between them', await page.evaluate(() => game.atlas.towns.length > 5 && game.atlas.roads.length > 3), await page.evaluate(() => [game.atlas.towns.length, game.atlas.roads.length]));
    await page.evaluate(() => game.view.fly_to(40, 10, 0.8));
    const up = (kind) => page.waitForFunction((k) => document.querySelectorAll(`.pin.${k}:not([hidden]) .art`).length > 0, kind).then(() => true, () => false);
    check('rivers run and volcanoes stand', await page.evaluate(() => game.wild.rivers > 30 && game.wild.volcanoes.length > 10), await page.evaluate(() => [game.wild.rivers, game.wild.volcanoes.length]));
    await page.evaluate(() => { const t = (k) => game.cat.tools.findIndex((x) => x.key === k); game.send({ t: 'apply', tool: t('volcano'), lon: -68, lat: -17, radius: 1, arg: 0 }); game.send({ t: 'apply', tool: t('fire'), lon: -50, lat: -10, radius: 1, arg: 0 }); });
    check('an eruption has lava, a fire has flames', await page.waitForFunction(() => game.wild.volcanoes.some((v) => v.heat > 2 && v.flows.length) && game.wild.fires.length > 0).then(() => true, () => false));
    check('pins mark peoples', await up('folk'));
    check('pins mark animals', await up('life'));
    await press('#view .chip', 'People pins');
    check('pins can be put away', await page.waitForFunction(() => !document.querySelector('.pin.folk:not([hidden])')).then(() => true, () => false));
    await press('#view .chip', 'People pins');
    check('a message with a place is a button', await page.evaluate(() => window.told?.tagName) === 'BUTTON');
    check('and says where on the planet it is', /\d+° [NS], \d+° [EW]/.test(await page.evaluate(() => window.told?.textContent)));
    // The camera flies by the clock, a little each frame; frames are far apart here, so it is hurried along.
    await page.evaluate(async () => { window.told?.click(); let t = performance.now(); for (let i = 0; i < 14; i++) { game.view.render((t += 500)); await new Promise((r) => setTimeout(r, 400)); } });
    check('and leads there, close up', await page.waitForFunction(() => game.view.zoom() > 5 && !document.getElementById('place').hidden).then(() => true, () => false), await page.evaluate(() => game.view.zoom()));

    const kinds = await page.evaluate(() => {
      document.querySelectorAll('#rail button')[3].click();
      [...document.querySelectorAll('#flyout .tool')].find((b) => /Seed life/.test(b.textContent)).click();
      const all = document.querySelectorAll('.kinds button');
      const fish = game.cat.clades[4].name;
      document.querySelector(`.kinds button[aria-label="${fish}"]`).click();
      const seen = { fish, n: all.length, of: game.cat.clades.length - 1, art: [...all].every((b) => b.querySelector('img')), on: [...document.querySelectorAll('.kinds [aria-pressed=true]')].map((b) => b.textContent).join(), says: document.querySelector('.kinds small').textContent };
      document.querySelectorAll('#rail button')[0].click();
      return seen;
    });
    check('a kind to seed is chosen from pictures', kinds.n === kinds.of && kinds.art && kinds.on === kinds.fish && kinds.says.startsWith(kinds.fish), kinds);

    // Notices stand on the right, and fold down to an emoji each.
    const notices = await page.evaluate(() => {
      for (const [text, cue] of [['The first.', 'event.volcano'], ['The second.', 'civ.war']]) game.notices.add(text, { cue, ms: 30000, act: () => {} });
      const at = (sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return [r.left, r.width]; };
      const full = at('#toasts .toast:last-child');
      document.querySelector('.fold').click();
      const small = at('#toasts .toast:last-child');
      const kept = JSON.parse(localStorage.getItem('tellurion')).small;
      const faces = [...document.querySelectorAll('#toasts .emoji')].slice(-2).map((e) => e.textContent).join('');
      document.querySelector('.fold').click();
      return { right: full[0] > innerWidth / 2, full: full[1], small: small[1], kept, faces };
    });
    check('notices are on the right and shrink to emojis', notices.right && notices.full > 150 && notices.small < 45 && notices.kept && notices.faces === '🌋⚔️', notices);

    // The card for a place says only what there is to say, wherever it is.
    const cards = await page.evaluate(async () => {
      const said = [];
      let faces = 0;
      for (const [lon, lat] of [[0, 0], [-150, 0], [-150, -60], [10, 20], [100, 40], [0, -88], [-60, -5], [135, -25], [-40, 75]]) {
        document.getElementById('place').hidden = true;
        await game.look(lon, lat);
        const text = document.getElementById('place').textContent;
        if (!/Temperature/.test(text) || /undefined|null|NaN|false/.test(text)) said.push([lon, lat, text.slice(0, 200)]);
        const who = document.querySelector('#place .who');
        if (who) { faces++; const face = who.querySelector('img'); await face?.decode().catch(() => {}); if (!face?.naturalWidth || !/\.svg$|^data:image\/svg/.test(face.src)) said.push([lon, lat, 'no picture of the animal']); }
      }
      return faces ? said : ['no animals anywhere'];
    });
    check('the card for a place has no gaps', !cards.length, cards);
    const town = await page.evaluate(async () => {
      const t = game.atlas.towns.find((t) => t.capital) ?? game.atlas.towns[0];
      await game.look(t.lon, t.lat);
      const box = document.getElementById('place');
      return { says: box.querySelector('h3').textContent, art: box.querySelector('.banner')?.src ?? '', plan: !!box.querySelector('.plan canvas') };
    });
    check('a town has a picture of its state and its own plan', /squares\/(town|deep)-[1-8a-z]/.test(town.art) && town.plan, town);

    // Something goes wrong sooner or later, and the card for it offers tools that can be paid for.
    for (let i = 0; i < 25 && !(await page.evaluate(() => game.stats.trials.kind)); i++) await step(20);
    await page.waitForFunction(() => !document.getElementById('trial').hidden).catch(() => {});
    const trouble = await page.evaluate(() => { const b = document.getElementById('trial'); return { kind: game.stats.trials.kind, shown: !b.hidden, art: b.querySelector('.art')?.src ?? '', tools: b.querySelectorAll('.remedies button .cost').length, says: b.textContent }; });
    check('trouble comes, and says how to answer it', trouble.kind && trouble.shown && /troubles\//.test(trouble.art) && trouble.tools && !/undefined|NaN|null/.test(trouble.says), trouble);
    const dear = await page.evaluate(async () => {
      const el = document.querySelector('[aria-label="Greenhouse effect"]') ?? (game.ui.tabs[0].click(), document.querySelector('[aria-label="Greenhouse effect"]'));
      const i = game.cat.levers.findIndex((l) => l.key === 'greenhouse');
      const was = game.stats.flux;
      el.value = 3;
      el.dispatchEvent(new Event('input'));
      el.dispatchEvent(new Event('change'));
      await new Promise((r) => setTimeout(r, 2500));
      game.ui.tabs[0].click();
      return { lever: game.stats.levers[i], flux: game.stats.flux - was };
    });
    check('a lever that cannot be paid for stays where it was', dear.lever === 1 && dear.flux >= 0, dear);

    // Nothing touches a list while it stands open, or the browser builds it again under the pointer.
    const size = page.viewportSize();
    await page.setViewportSize({ width: 1500, height: 800 }); // the goal, and the list with it, is only there in a wide window
    const touched = await page.evaluate(async () => {
      const w = game.ui.wish;
      let n = 0;
      const watch = new MutationObserver((l) => { n += l.length; });
      watch.observe(w, { childList: true, subtree: true, attributes: true, characterData: true });
      // A world far enough along to have the list, whatever this one is up to.
      let reach = 0;
      const frame = game.on.frame;
      const late = (st) => Object.assign(st, { tech: 8, reach });
      game.on.frame = (m) => { late(m.stats); return frame(m); };
      const beat = async () => { n = 0; for (let i = 0; i < 6; i++) { reach = i % 3; late(game.stats); game.ui.dirty = true; await new Promise((r) => setTimeout(r, 400)); } return n; };
      const shut = await beat();
      w.focus();
      const open = document.activeElement === w ? await beat() : 'never opened';
      watch.disconnect();
      w.blur();
      game.on.frame = frame;
      return { shut, open };
    });
    check('an open list is left alone', touched.shut > 0 && touched.open === 0, touched);
    await page.setViewportSize(size);

    // Charts and questions work while time runs.
    await page.evaluate(() => game.send({ t: 'rate', rate: 8 }));
    await press('#tabs button', 'History');
    check('charts are up at once', await page.evaluate(() => document.querySelectorAll('#drawer .chart path').length) >= 4);
    await page.waitForTimeout(6000);
    check('and stay up while playing', await page.evaluate(() => document.querySelectorAll('#drawer .chart path').length) >= 4);
    await page.evaluate(() => { document.querySelector('details.sql').open = true; });
    await press('#drawer .chip', 'Warmest and coldest');
    // The answer takes a tenth of a second, but without a graphics card the page may be busy drawing for many more.
    check('SQL answers', await page.waitForFunction(() => /Earth/.test(document.querySelector('details.sql > div:last-child').textContent), null, { timeout: 90000 }).then(() => true, () => false), await page.evaluate(() => document.querySelector('details.sql > div:last-child').textContent));
    await press('#tabs button', 'History');
    await page.evaluate(() => game.send({ t: 'rate', rate: 0 }));
    await page.waitForTimeout(500);
    block = true;
  }
  if (!half || half === 'tree') {
    await start();
    await begin(2);
    const seen = () => page.evaluate(() => {
      const t = document.querySelector('.treeview');
      return { open: !t.hidden, rows: [...t.querySelectorAll('.row b')].map((b) => b.textContent), art: [...t.querySelectorAll('img')].every((i) => i.src.startsWith('data:image/svg')), bars: t.querySelectorAll('.life').length, card: t.querySelector('.leaf').textContent, all: t.textContent };
    });
    const shown = () => page.waitForFunction(() => document.querySelectorAll('.treeview .row').length > 5).then(() => true, () => false);
    await press('#tabs button', 'Tree');
    check('the tree of life opens', await shown());
    await press('.quick button', 'Elephants');
    let t = await seen();
    check('elephants, mastodons and mammoths are on one branch', ['American mastodon', 'Woolly mammoth', 'Asian elephant', 'Deinotheres'].every((n) => t.rows.includes(n)), t.rows);
    check('each with a picture and a bar', t.art && t.bars === t.rows.length, [t.bars, t.rows.length]);
    await page.fill('.seek input', 'platyp');
    await press('.found button', 'Platypus');
    t = await seen();
    check('a name can be found', /Platypus/.test(t.card) && /Parted from monotremes/.test(t.card) && t.rows.includes('Echidnas'), t.card);
    await press('.leaf button', 'Show on the map');
    await page.waitForFunction(() => /Family tree/.test(document.getElementById('place').textContent));
    let card = await page.evaluate(() => document.getElementById('place').textContent);
    check('and shown where it lives', !(await seen()).open && /Platypus/.test(card) && /Mammals/.test(card) && !/undefined/.test(card), card);
    // Nothing on Earth goes by a name from another world, but for what was never born there.
    const strange = /Furbearer|Finback|Siphonid|Plumewing|Skitterling|Scaleback|Elder /;
    check('Earth has real animals', !strange.test(await page.evaluate(() => JSON.stringify([game.cat.clades.map((c) => [c.name, c.from]), game.cat.layers.find((l) => l.key === 'clade').classes, [...document.querySelectorAll('.pin')].map((p) => p.textContent)]))));
    await start();
    await begin(5);
    await page.evaluate(() => game.tree.show());
    await shown();
    await press('.treeview .chip', 'Open every branch');
    t = await seen();
    check('another world has a tree of its own', /Sirocco/.test(t.all) && t.rows.length > 150 && t.rows.includes('First cells') && !t.rows.some((n) => /Mammals|Elephants|Birds|Platypus/.test(n)), t.rows.slice(0, 20));
    check('and nothing in it is undefined', !/undefined|NaN|Infinity/.test(t.all));
    await press('.treeview .chip', 'Only the living');
    const living = (await seen()).rows.length;
    check('the dead can be left out', living > 20 && living < t.rows.length, [living, t.rows.length]);
    await page.keyboard.press('Escape');
    check('Escape closes it', !(await seen()).open);
  }
  if (!half || half === 'store') await store();
  check('no page errors', errors.length === 0, errors);

  async function store() {
    // First visit, with the extension unreachable: a plain DuckDB file has to do.
    await start();
    if (bundled) {
      await begin(3);
      await step(12);
      await page.evaluate(() => game.store.flush());
      check('falls back to a DuckDB file', await page.evaluate(() => game.store.mode) === 'file', await page.evaluate(() => game.store.note));
      await page.keyboard.press('s');
      await page.fill('dialog input[type=text]', 'Before the lake');
      await press('dialog button', 'Save now');
      await page.waitForSelector('.saves >> text=Before the lake');
      block = false;
      await start();
    }
    // Second visit: the lake opens and takes the earlier save in.
    await begin(2);
    let saves = await page.evaluate(async () => (await game.store.saves()).map((s) => s.label));
    check('opens a DuckLake', await page.evaluate(() => game.store.mode) === 'lake', await page.evaluate(() => game.store.note));
    if (bundled) check('moves earlier saves into it', saves.includes('Before the lake'), saves);

    // Sound: the click that began the world lets it play, and it is really sounding.
    const loud = () => page.evaluate(async () => {
      const { ctx, master } = game.sound;
      const ear = ctx.createAnalyser();
      master.connect(ear);
      const d = new Float32Array(ear.fftSize);
      let top = 0;
      for (let i = 0; i < 40 && top < 0.001; i++) { await new Promise((r) => setTimeout(r, 250)); ear.getFloatTimeDomainData(d); top = Math.max(top, ...d.map(Math.abs)); }
      master.disconnect(ear);
      return [game.sound.playing, ctx.state, top];
    });
    const [theme, state, top] = await loud();
    check('the world has its theme', theme === 'earth' && state === 'running' && top > 0.001, [theme, state, top]);
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press('m');
    check('M silences it', await page.waitForFunction(() => game.sound.ctx.state === 'suspended').then(() => true, () => false));
    await page.keyboard.press('m');

    await step(10);
    const water = await page.evaluate(() => game.stats.water);
    await page.evaluate(() => game.send({ t: 'apply', tool: 8, lon: -150, lat: 5, radius: 1, arg: 0 }));
    await page.waitForTimeout(500);
    await step(1);
    const wet = await page.evaluate(() => game.stats.water);
    check('an ice comet brings water', wet > water + 5, [water, wet]);
    const heard = () => page.evaluate(() => ({ last: Object.keys(game.sound.last), layers: Object.keys(game.sound.nature.layers), facts: game.sound.nature.facts }));
    check('and is heard to fall', (await heard()).last.includes('actions/comet'), await heard());
    await page.evaluate(() => game.view.fly_to(-60, -4, 14));
    check('zoomed in, the land can be heard', await page.waitForFunction(() => game.sound.nature.facts?.close > 0.6 && Object.keys(game.sound.nature.layers).length > 0).then(() => true, () => false), await heard());
    await page.evaluate(() => { game.sound.sting.until = 0; game.sound.last = {}; game.sound.events([{ cue: 'civ.age.4', level: 3 }, { cue: 'clade.10', level: 2 }]); });
    check('a landmark takes the stage', (await heard()).last.join() === 'stings/age-turn', await heard());

    await page.keyboard.press('s');
    await page.fill('dialog input[type=text]', 'After the comet');
    await press('dialog button', 'Save now');
    await page.waitForSelector('.saves >> text=After the comet');
    const saved = await page.evaluate(() => game.stats.tick);
    await page.evaluate(() => document.querySelector('dialog').close());
    await step(15);
    const id = await page.evaluate(async () => (await game.store.saves()).find((s) => s.label === 'After the comet').id);
    await page.keyboard.press('s');
    await page.waitForSelector('.saves >> text=After the comet');
    await press('.saves button', 'Open');
    await page.waitForFunction((t) => game.stats.tick === t, saved);
    await page.evaluate(() => game.send({ t: 'rate', rate: 0 }));
    await step(6);
    const past = await page.evaluate(async () => ({ history: await game.store.history(['temp']), worlds: (await game.store.sql('SELECT parent, fork_tick FROM worlds WHERE parent IS NOT NULL')).rows }));
    check('opening a save starts a branch', past.worlds.length === 1 && past.worlds[0][1] === saved, past.worlds);
    check('the branch keeps the history before it', past.history[0].tick <= 1 && past.history.at(-1).tick === saved + 6, past.history.at(-1));
    const snaps = await page.evaluate(async () => (await game.store.snapshots()).map((s) => s.commit_message));
    check('every commit is a named snapshot', snaps.some((s) => s?.includes('branched')), snaps);

    const file = await page.evaluate(async () => [...await game.store.export()].slice(8, 12).map((c) => String.fromCharCode(c)).join('')).catch((e) => e.message);
    check('exports the history as a DuckDB file', file === 'DUCK', file);

    // A planet goes out as a file and comes back the same.
    const openSaves = async () => { await page.evaluate(() => { document.querySelector('dialog').close(); document.activeElement?.blur(); }); await page.keyboard.press('s'); };
    await openSaves();
    await page.waitForSelector('dialog >> text=Export this planet');
    const got = page.waitForEvent('download');
    await press('dialog button', 'Export this planet');
    const path = join(mkdtempSync(join(tmpdir(), 'tellurion-')), 'planet.tellurion');
    await (await got).saveAs(path);
    const at = await page.evaluate(() => [game.stats.tick, game.stats.temp]);
    await step(3);
    await openSaves();
    await page.waitForSelector('dialog >> text=Import a planet');
    const chooser = page.waitForEvent('filechooser');
    await press('dialog button', 'Import a planet');
    await (await chooser).setFiles(path);
    await page.waitForFunction((t) => game.stats.tick === t, at[0]).catch(() => {});
    check('a planet survives export and import', JSON.stringify(await page.evaluate(() => [game.stats.tick, game.stats.temp])) === JSON.stringify(at), at);

    // A lake from an earlier version gains the newer columns, and rows still land in the right ones.
    await page.evaluate(async () => { for (const q of ['ALTER TABLE telemetry DROP COLUMN worked', 'ALTER TABLE events DROP COLUMN cue']) await game.store.sql(q); });
    await start();
    saves = await page.evaluate(async () => { await new Promise((r) => setTimeout(r, 0)); return (await game.store.saves()).map((s) => s.id); });
    check('saves outlive a reload', saves.includes(id), saves);
    // Reloads come in rows: a log that is read back and then written over is only missed the time after.
    const count = async () => (await game.store.sql('SELECT (SELECT count(*) FROM telemetry), (SELECT count(*) FROM worlds), (SELECT count(*) FROM checkpoints), (SELECT count(*) FROM events)')).rows[0];
    const kept = [];
    for (let i = 0; i < 3; i++) {
      await page.evaluate(async () => {
        game.store.startWorld({ name: 'Again', preset: 1, seed: 1, width: 256 });
        game.store.event({ tick: 1, year: 1, kind: 0, level: 1, text: 'Something', cue: '' }, 1);
        await game.store.flush();
      });
      kept.push(await page.evaluate(count));
      await start();
      await page.evaluate(() => game.store.saves());
      kept.push(await page.evaluate(count));
    }
    check('and several in a row', kept[0][1] > 0 && kept.every((k, i) => !i || k.every((v, j) => v >= kept[i - 1][j])), kept);
    // Closing the browser ends a visit: only what was saved by name stays, for a week, within the limit.
    const cleared = await page.evaluate(async () => {
      const { store } = game;
      const bytes = new Uint8Array(3e6);
      for (let i = 0; i < bytes.length; i += 65536) crypto.getRandomValues(bytes.subarray(i, i + 65536));
      const put = (kind, label) => store.checkpoint(kind, label, bytes.slice(), { ...game.stats, name: 'Limit', tick: 5, preset: 1 });
      store.startWorld({ name: 'Limit', preset: 1, seed: 1, width: 256 });
      for (const [k, l] of [['auto', 'a1'], ['manual', 'm1'], ['auto', 'a2'], ['manual', 'm2'], ['manual', 'week']]) await put(k, l);
      await store.sql("UPDATE checkpoints SET created = created - INTERVAL 8 DAY WHERE label = 'week'");
      const labels = async () => (await store.saves()).map((s) => s.label).filter((l) => /^(a1|a2|m1|m2|m3|week)$/.test(l)).sort().join(' ');
      const before = await labels();
      const free = await store.usage();
      await store.setLimit(free - 4e6); // two saves have to go: first the oldest autosaves
      const after = await labels();
      const within = await store.usage() <= free - 4e6;
      store.limit = 250e6;
      await put('auto', 'a3');
      return { before, after, within };
    });
    check('keeps within its limit', cleared.within && cleared.before === 'a1 a2 m1 m2 week' && /m2/.test(cleared.after) && !/a1/.test(cleared.after), cleared);
    const visit = await page.evaluate(() => sessionStorage.getItem('tellurion'));
    await page.evaluate(() => sessionStorage.clear()); // what closing the tab does
    await start();
    const left = await page.evaluate(async () => ({ saves: (await game.store.saves()).map((s) => [s.kind, s.label]), stale: (await game.store.sql("SELECT (SELECT count(*) FROM worlds WHERE name = 'Again'), (SELECT count(*) FROM events WHERE text = 'Something')")).rows[0] }));
    check('forgets autosaves and old saves after closing', visit === 'here' && left.saves.some((s) => s[1] === 'm2') && !left.saves.some((s) => s[0] === 'auto' || s[1] === 'week') && left.stale.every((n) => n === 0), left);
    const hurt = await page.evaluate(async () => {
      const { store } = game;
      const rows = async () => (await store.sql('SELECT count(*) FROM telemetry')).rows[0][0];
      const before = await rows();
      // A save from before worlds had files of their own.
      await store.sql("INSERT INTO checkpoints SELECT 'old-one', world, tick, year, 'manual', 'Old', created, summary, 3, from_hex('4B0400') FROM checkpoints LIMIT 1");
      const old = (await store.restore('old-one')).bytes.length;
      await store.remove('old-one');
      // Run the database out of memory; it should start again by itself and lose nothing.
      const why = await store.sql("SET memory_limit = '1MB'").then(() => store.sql('SELECT count(*) FROM (SELECT list(i) FROM range(9000000) t(i) GROUP BY i % 7)')).then(() => '', (e) => e.message);
      return { before, after: await rows(), mode: store.mode, limit: (await store.sql("SELECT current_setting('memory_limit')")).rows[0][0], old, why, charts: (await store.history(['temp'])).length };
    });
    check('starts again when memory runs out', hurt.mode === 'lake' && hurt.after >= hurt.before && hurt.before > 0 && !/ 0 bytes|1000.0 KiB|976/.test(hurt.limit), hurt);
    check('opens saves kept inside the lake', hurt.old === 1, hurt);
    await begin(2);
    await step(6);
    const moved = await page.evaluate(async () => {
      await game.store.flush();
      const one = async (q) => (await game.store.sql(q)).rows[0];
      return { sim: [game.stats.worked, game.stats.dayLen], lake: await one(`SELECT worked, day_len FROM telemetry WHERE world = '${game.store.world}' ORDER BY tick DESC LIMIT 1`), cue: await one("SELECT cue, text FROM events WHERE cue = 'world.1' LIMIT 1") };
    });
    check('older lakes are brought up to date', Math.abs(moved.lake[1] - moved.sim[1]) < 1 && moved.lake[0] !== null && !!moved.cue, moved);
    const blank = await page.evaluate(async () => (await Promise.all(Object.values(game.pictures).map((src) => fetch(src).then((r) => (/svg|webp/.test(r.headers.get('content-type')) ? null : src))))).filter(Boolean));
    check('every picture loads', blank.length === 0, blank);
  }
} catch (e) {
  check('ran to the end', false, e.message);
} finally {
  await browser.close();
  process.kill(-server.pid);
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
