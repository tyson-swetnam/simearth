// Runs the simulation off the main thread. Messages are handled strictly one at a
// time, because a GPU climate step suspends the simulation half way through a tick.
import init, { Sim, catalogue } from '../pkg/tellurion_web.js';

let sim = null;
let rate = 0; // ticks per second wanted; Infinity runs flat out
let layer = 0;
let flow = 0;
let flowDirty = true;
let waiting = false; // a frame is out and not yet acknowledged
let dirty = false;
let wantGpu = false;
let last = 0;
let owed = 0;
let tickMs = 0;
let flowAt = 0;
let townsAt = 0;
let pinsAt = 0;
let wildAt = 0;
let riversAt = 0;
let later = 0;
const queue = [];

const ready = init();
const post = (m, move = []) => postMessage(m, move);

function frame() {
  const now = performance.now();
  const f = {
    t: 'frame', ground: sim.pack_ground(), skin: sim.pack_skin(), env: sim.env(),
    stats: JSON.parse(sim.stats()), events: JSON.parse(sim.events()), moves: [], tickMs, gpu: sim.gpu_on(),
  };
  f.overlay = layer ? sim.pack_overlay(layer) : null;
  f.layer = layer;
  for (let i = 0; i < sim.move_count(); i++) f.moves.push({ rot: sim.move_rot(i), map: sim.move_map(i) });
  sim.clear_moves();
  if (flow && (flowDirty || now - flowAt > 600)) {
    f.flow = sim.flow(flow);
    f.flowKind = flow;
    flowDirty = false;
    flowAt = now;
  }
  if (now - townsAt > 900) {
    // Undefined when nothing about the towns has changed. When something has, there may be more roads still to survey.
    const t = sim.towns();
    townsAt = performance.now();
    if (t) {
      f.towns = JSON.parse(t);
      clearTimeout(later);
      later = setTimeout(() => { dirty = true; wake?.(); }, 1000);
    }
  }
  if (now - wildAt > 700) {
    const water = now - riversAt > 4000;
    const t = sim.wild(water);
    if (t) f.wild = JSON.parse(t);
    wildAt = now;
    if (water) riversAt = now;
  }
  if (now - pinsAt > 2500) {
    f.pins = JSON.parse(sim.pins());
    pinsAt = now;
  }
  const move = [f.ground.buffer, f.skin.buffer, ...f.moves.map((m) => m.map.buffer)];
  if (f.overlay) move.push(f.overlay.buffer);
  if (f.flow) move.push(f.flow.buffer);
  waiting = true;
  dirty = false;
  post(f, move);
}

async function setGpu(on) {
  wantGpu = on;
  try {
    await sim.use_gpu(on);
  } catch (e) {
    wantGpu = false;
    post({ t: 'toast', text: `GPU climate is not available here, so the CPU is doing it. (${e})` });
  }
}
function adopt(next, m) {
  sim?.free();
  sim = next;
  owed = 0;
  waiting = false;
  flowDirty = true;
  townsAt = pinsAt = wildAt = riversAt = -1e9;
  post({ t: 'planet', width: sim.width(), height: sim.height(), preset: sim.preset(), seed: sim.seed(), ticks: sim.ticks(), surveyed: sim.surveyed(), tag: m.tag });
}

const handlers = {
  async new(m) {
    adopt(new Sim(m.preset, m.seed, m.width), m);
    sim.set_care(m.care ?? 1);
    sim.invite(m.company ?? 0);
    if (m.gpu) await setGpu(true);
    frame();
  },
  async load(m) {
    let next;
    try {
      next = Sim.load(m.bytes);
    } catch (e) {
      post({ t: 'failed', text: String(e), tag: m.tag });
      return;
    }
    adopt(next, m);
    if (m.gpu) await setGpu(true);
    frame();
  },
  gpu: (m) => setGpu(m.on),
  rate(m) { rate = m.rate; owed = 0; last = performance.now(); },
  async step(m) { for (let i = 0; i < (m.n ?? 1); i++) await sim.tick(); dirty = true; },
  layer(m) { layer = m.i; dirty = true; },
  flow(m) { flow = m.kind; flowDirty = true; dirty = true; },
  // `from` is where the lever stood before it was taken hold of; the difference is paid for.
  lever(m) {
    try {
      if (m.from === undefined) sim.set_lever(m.i, m.v);
      else { sim.settle_lever(m.i, m.from, m.v); post({ t: 'levered', i: m.i, v: m.v }); }
    } catch (e) {
      post({ t: 'refused', text: String(e) });
    }
    dirty = true;
  },
  invite(m) { sim.invite(m.who); dirty = true; },
  // Wick or Cinder does something, and is told whether it could be done.
  other(m) {
    const { lon, lat, tool, who, say, label } = m;
    try {
      if (m.stir) sim.other_stir(m.say);
      else sim.other_act(m.who, m.tool, sim.cell_at(m.lon, m.lat), 0.08, m.say);
      post({ t: 'acted', who, say, label, tool: m.stir ? null : tool, lon, lat });
      dirty = true;
    } catch (e) { post({ t: 'balked', who, label, why: String(e) }); }
  },
  share() { try { const n = Math.round(sim.other_share()); post({ t: 'acted', who: 0, gift: n }); dirty = true; } catch (e) { post({ t: 'balked', who: 0, label: 'give you Flux', why: String(e) }); } },
  peace() { try { sim.make_peace(); dirty = true; } catch (e) { post({ t: 'refused', text: String(e) }); } },
  face() { const data = sim.face(); post({ t: 'face', data, width: sim.face_width() }, [data.buffer]); },
  care(m) { sim.set_care(m.care); dirty = true; },
  wish(m) { sim.set_wish(m.i); dirty = true; },
  name(m) { sim.set_name(m.name); dirty = true; },
  apply(m) {
    try {
      sim.apply(m.tool, sim.cell_at(m.lon, m.lat), m.radius, m.arg);
      post({ t: 'applied', tool: m.tool, lon: m.lon, lat: m.lat });
    } catch (e) {
      post({ t: 'refused', tool: m.tool, text: String(e) });
    }
    dirty = true;
  },
  relocate(m) {
    try {
      sim.relocate(sim.cell_at(...m.from), sim.cell_at(...m.to));
      post({ t: 'applied', tool: m.tool, lon: m.to[0], lat: m.to[1] });
    } catch (e) {
      post({ t: 'refused', tool: m.tool, text: String(e) });
    }
    dirty = true;
  },
  listen(m) { const c = sim.cell_at(m.lon, m.lat); post({ t: 'place', id: m.id, data: { ...JSON.parse(sim.inspect(c)), ...JSON.parse(sim.surroundings(c)) } }); },
  inspect(m) { post({ t: 'place', id: m.id, data: JSON.parse(sim.inspect(sim.cell_at(m.lon, m.lat))) }); },
  kinds(m) { post({ t: 'place', id: m.id, data: JSON.parse(sim.kinds()) }); },
  biomes() { post({ t: 'biomes', data: JSON.parse(sim.biomes()) }); },
  save(m) {
    const stats = JSON.parse(sim.stats());
    const bytes = sim.save();
    post({ t: 'saved', id: m.id, bytes, stats }, [bytes.buffer]);
  },
  ack() { waiting = false; },
};

onmessage = (e) => {
  queue.push(e.data);
  wake?.();
};
let wake = null;
const channel = new MessageChannel();
const breathe = () => new Promise((r) => { channel.port1.onmessage = r; channel.port2.postMessage(0); });

(async () => {
  await ready;
  post({ t: 'catalogue', data: JSON.parse(catalogue()) });
  for (;;) {
    while (queue.length) {
      const m = queue.shift();
      try {
        await handlers[m.t](m);
      } catch (err) {
        post({ t: 'crash', text: String(err?.message ?? err) });
      }
    }
    if (sim && rate > 0) {
      const now = performance.now();
      owed = rate === Infinity ? 1e9 : Math.min(owed + ((now - last) / 1000) * rate, Math.max(4, rate * 0.25));
      last = now;
      const until = now + 40;
      while (owed >= 1 && !queue.length) {
        const t0 = performance.now();
        await sim.tick();
        const t1 = performance.now();
        tickMs = tickMs ? tickMs * 0.9 + (t1 - t0) * 0.1 : t1 - t0;
        owed -= 1;
        dirty = true;
        if (t1 > until) break;
      }
    }
    if (sim && dirty && !waiting) frame();
    if (sim && rate > 0 && (rate === Infinity || owed >= 1)) await breathe();
    else if (!queue.length) {
      await new Promise((r) => {
        wake = r;
        if (sim && rate > 0) setTimeout(r, Math.min(50, 1000 / rate));
      });
      wake = null;
    }
  }
})().catch((e) => post({ t: 'crash', text: `The simulation could not start: ${e?.message ?? e}` }));
