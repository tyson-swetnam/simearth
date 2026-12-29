// Plays the simulation without a page: that every move Wick and Cinder can choose is one the planet allows, and what
// company does to a player's chances.
//   node test/minds.mjs                      a short check
//   node test/minds.mjs <ticks> <seed> <company 0-3> <idle|busy>     one game, to see the balance
import { readFile } from 'node:fs/promises';
import init, { Sim, catalogue } from '../pkg/tellurion_web.js';
import { CINDER, WICK, advice, facts, line, moves, pick } from '../src/minds.js';

await init({ module_or_path: await readFile(new URL('../pkg/tellurion_web_bg.wasm', import.meta.url)) });
const cat = JSON.parse(catalogue());
const tool = (key) => cat.tools.findIndex((t) => t.key === key);
let seed = 5;
const roll = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

async function play(ticks, world, company, busy) {
  const sim = new Sim(1, world, 256);
  sim.set_care(1);
  sim.invite(company);
  const next = [40, 70];
  const made = {};
  let [refused, top, news, s] = [0, 0, [], null];
  const log = [];
  for (let n = 0; n < ticks; n++) {
    await sim.tick();
    if (n % 5) continue;
    s = JSON.parse(sim.stats());
    for (const e of JSON.parse(sim.events())) { if (e.level >= 2) news = [...news, e.text].slice(-6); if (/arks|event.toll|weathered|goal/.test(e.cue + e.text)) log.push(`${s.tick} ${e.text.slice(0, 60)}`); }
    top = Math.max(top, s.tech);
    if (s.won) break;
    for (const who of [CINDER, WICK]) {
      const o = s.others[who];
      if (!o.here || o.wait || o.peace || s.tick < next[who]) continue;
      next[who] = s.tick + (who === WICK ? (s.trials.kind ? 35 : 110) : 80 + 70 * roll());
      const all = moves(s, cat, who);
      if (/undefined|NaN|null/.test(facts(s, cat, who, news) + advice(s, cat) + all.map((m) => m.label + line(who, m, roll())).join())) throw new Error('a gap in what they know');
      const m = pick(all, roll());
      try {
        if (m.stir) sim.other_stir(line(who, m, roll()));
        else if (m.key) sim.other_act(who, tool(m.key), sim.cell_at(m.lon, m.lat), 0.08, line(who, m, roll()));
        else if (m.label.startsWith('give')) sim.other_share();
        made[`${who ? 'Cinder' : 'Wick'} ${m.key ?? m.label.split(' ')[0]}`] = (made[`${who ? 'Cinder' : 'Wick'} ${m.key ?? m.label.split(' ')[0]}`] ?? 0) + 1;
      } catch (e) { refused++; log.push(`${s.tick} refused ${m.label}: ${e}`); }
    }
    // A player who does what Wick would do, a little slower.
    if (busy && s.trials.kind && s.trials.age > 40 && n % 15 === 0) {
      const as = { ...s, others: s.others.map((o) => ({ ...o, flux: s.flux })) };
      const m = moves(as, cat, WICK).filter((x) => x.key && x.weight >= 6).sort((a, b) => b.weight - a.weight)[0];
      if (m) try { sim.apply(tool(m.key), sim.cell_at(m.lon, m.lat), 0.08, 0); } catch { /* cannot pay */ }
    }
  }
  return { made, refused, top, tick: s.tick, won: s.won, stood: s.trials.stood, fell: s.trials.fell, flux: Math.round(s.flux), log };
}
const [ticks, world, company, how] = process.argv.slice(2);
if (ticks) {
  const r = await play(+ticks, +world, +company, how === 'busy');
  console.log(process.argv.slice(2).join(' '), JSON.stringify({ ...r, log: r.log.slice(-6) }));
} else {
  const r = await play(700, 7, 3, false);
  const kinds = Object.keys(r.made);
  const ok = !r.refused && kinds.some((k) => k.startsWith('Wick')) && kinds.filter((k) => k.startsWith('Cinder')).length > 2;
  console.log(ok ? `ok   every move they chose could be made: ${JSON.stringify(r.made)}` : `FAIL ${JSON.stringify(r)}`);
  process.exitCode = ok ? 0 : 1;
}
